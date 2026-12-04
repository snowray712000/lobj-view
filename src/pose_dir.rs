//! `lobj-view pose-dir <資料夾>`：對資料夾（含子資料夾）下所有 `.lobj2` 做姿態正規化，輸出 `<資料夾>/poses.csv`。
//!
//! 每個檔一列：上下顎、牙數、左右檢查（`lr_deg`）與判定、U 形擬合殘差比、平面度，以及標準座標系
//! （原點與 x / y / z 三軸，原座標下）——之後前處理可直接拿來轉換，不必重算。
//!
//! 判定（`verdict`，依 label 左右檢查）：
//! - `ok`：lr_deg < 30°，label 左右與幾何一致
//! - `swap`：lr_deg > 150°，label 左右相反（用左右交換工具處理）
//! - `check`：介於中間，需要人工看（單側缺很多牙、label 本身亂…）
//! - `no-lr`：沒有兩側的牙齒 label，無法檢查
//! - `error`：讀檔或正規化失敗（原因在 `error` 欄）
//!
//! `fit_warn` = 1：U 形擬合殘差比 > 0.7，前後方向不確定。

use std::collections::BTreeMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

const CSV_NAME: &str = "poses.csv";
const HEADER: &str = "path,jaw,used,teeth,verdict,lr_deg,fit_ratio,fit_warn,planarity,z_from,ms,\
ox,oy,oz,xx,xy,xz,yx,yy,yz,zx,zy,zz,error";

pub(crate) fn collect(dir: &Path, out: &mut Vec<PathBuf>) -> std::io::Result<()> {
    let mut entries: Vec<_> = std::fs::read_dir(dir)?.collect::<Result<_, _>>()?;
    entries.sort_by_key(|e| e.file_name());
    for e in entries {
        let ft = e.file_type()?;
        let p = e.path();
        if ft.is_dir() {
            collect(&p, out)?; // 符號連結的 is_dir() 為 false，不會跟進
        } else if ft.is_file() && p.extension().is_some_and(|x| x.eq_ignore_ascii_case("lobj2")) {
            out.push(p);
        }
    }
    Ok(())
}

pub fn verdict(lr_deg: Option<f64>) -> &'static str {
    match lr_deg {
        None => "no-lr",
        Some(d) if d < 30.0 => "ok",
        Some(d) if d > 150.0 => "swap",
        Some(_) => "check",
    }
}

pub(crate) fn csv_cell(s: &str) -> String {
    if s.contains([',', '"', '\n', '\r']) { format!("\"{}\"", s.replace('"', "\"\"")) } else { s.to_string() }
}

/// 一個檔的結果：(CSV 列, 第一層資料夾, jaw, verdict)
fn one(dir: &Path, f: &Path, teeth_only: bool) -> (Vec<String>, String, String, &'static str) {
    let rel = f.strip_prefix(dir).unwrap_or(f);
    let rel_s = rel.to_string_lossy().replace('\\', "/");
    let top = rel.components().next().filter(|_| rel.components().count() > 1).map(|c| c.as_os_str().to_string_lossy().into_owned()).unwrap_or_default();
    let fail = |m: String| {
        let mut row = vec![rel_s.clone(), String::new(), String::new(), String::new(), "error".into()];
        row.resize(23, String::new());
        row.push(m);
        (row, top.clone(), "?".to_string(), "error")
    };
    let obj = match lobj::load(f, lobj::Jaw::guess_from_path(f)) {
        Ok(o) => o,
        Err(e) => return fail(e.to_string()),
    };
    let t0 = Instant::now();
    let p = match crate::pose::normalize(&obj, lobj::Jaw::guess_from_path(f), teeth_only) {
        Ok(p) => p,
        Err(m) => return fail(m),
    };
    let ms = t0.elapsed().as_secs_f64() * 1000.0;
    let jaw = if p.jaw == lobj::Jaw::Upper { "upper" } else { "lower" };
    let v = verdict(p.lr_deg);
    let mut row = vec![
        rel_s,
        jaw.into(),
        p.used.into(),
        p.teeth.to_string(),
        v.into(),
        p.lr_deg.map(|d| format!("{d:.2}")).unwrap_or_default(),
        format!("{:.4}", p.fit_ratio),
        if p.fit_ratio > 0.7 { "1" } else { "0" }.into(),
        format!("{:.5}", p.planarity),
        p.z_from.into(),
        format!("{ms:.2}"),
    ];
    for a in [p.origin, p.x, p.y, p.z] {
        row.extend(a.iter().map(|c| format!("{c:.6}")));
    }
    row.push(String::new());
    (row, top, jaw.into(), v)
}

pub fn run(dir: &Path, whole_mesh: bool) -> anyhow::Result<()> {
    let mut files = Vec::new();
    collect(dir, &mut files)?;
    let n = files.len();
    println!("{n} 個 .lobj2，{}", if whole_mesh { "用全部網格" } else { "有牙齒 label 時只用牙齒" });
    let t0 = Instant::now();
    let next = AtomicUsize::new(0);
    let done = AtomicUsize::new(0);
    let results: Mutex<Vec<Option<(Vec<String>, String, String, &'static str)>>> = Mutex::new(vec![None; n]);
    let threads = std::thread::available_parallelism().map(|x| x.get()).unwrap_or(4).min(16);
    std::thread::scope(|s| {
        for _ in 0..threads {
            s.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= n {
                    break;
                }
                let r = one(dir, &files[i], !whole_mesh);
                results.lock().unwrap()[i] = Some(r);
                let d = done.fetch_add(1, Ordering::Relaxed) + 1;
                if d % 200 == 0 || d == n {
                    println!("  {d}/{n}（{:.0} 秒）", t0.elapsed().as_secs_f64());
                }
            });
        }
    });
    let results: Vec<_> = results.into_inner().unwrap().into_iter().flatten().collect();

    let out = dir.join(CSV_NAME);
    let mut text = String::from("\u{FEFF}"); // BOM：Excel 開啟才不會亂碼
    text.push_str(HEADER);
    text.push_str("\r\n");
    // 統計：第一層資料夾 × jaw → verdict 計數
    let mut stat: BTreeMap<(String, String), BTreeMap<&'static str, usize>> = BTreeMap::new();
    for (row, top, jaw, v) in &results {
        text.push_str(&row.iter().map(|c| csv_cell(c)).collect::<Vec<_>>().join(","));
        text.push_str("\r\n");
        *stat.entry((top.clone(), jaw.clone())).or_default().entry(v).or_default() += 1;
    }
    std::fs::File::create(&out)?.write_all(text.as_bytes())?;

    println!("\n{:<40} {:<6} {:>5} {:>5} {:>5} {:>5} {:>5}", "資料夾", "jaw", "ok", "swap", "check", "no-lr", "error");
    for ((top, jaw), m) in &stat {
        let g = |k| m.get(k).copied().unwrap_or(0);
        println!("{:<40} {:<6} {:>5} {:>5} {:>5} {:>5} {:>5}", top, jaw, g("ok"), g("swap"), g("check"), g("no-lr"), g("error"));
    }
    println!("\n已寫入 {}（{:.1} 秒）", out.display(), t0.elapsed().as_secs_f64());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verdict_thresholds() {
        assert_eq!(verdict(None), "no-lr");
        assert_eq!(verdict(Some(2.0)), "ok");
        assert_eq!(verdict(Some(90.0)), "check");
        assert_eq!(verdict(Some(179.0)), "swap");
    }
}
