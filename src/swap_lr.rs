//! `lobj-view swap-lr`：把 `.lobj2` 的 FDI label 左右對換（1x↔2x、3x↔4x，乳牙 5x↔6x、7x↔8x）。
//!
//! 兩種輸入：
//! - `poses.csv`（`pose-dir` 的輸出）：只處理 `verdict = swap` 的列。動手前會**重新檢查**一次，
//!   現在不是 swap 的（例如已經換過）就跳過，所以重跑不會換回去。
//! - `.lobj2` 檔：不檢查，直接對換。
//!
//! 只改 label 那一段 bytes，頂點、三角形等其它內容原封不動。先寫暫存檔再改名，中途失敗不會留下半個檔。
//! 有 `--backup <資料夾>` 時，先把原檔複製過去（保留相對路徑；備份已存在就不覆蓋，留住最原始的版本）。
//! 用 csv 時預設備份到 csv 所在資料夾旁的 `<資料夾名>_lr_backup`。

use std::path::{Path, PathBuf};

/// 一個 FDI label 左右對換後的值；不是牙齒（牙齦 0、-1、其它物體）就原樣回傳。
pub fn swap_label(l: i8) -> i8 {
    let (q, u) = (l / 10, l % 10);
    let ok = match q {
        1..=4 => (1..=8).contains(&u),
        5..=8 => (1..=5).contains(&u),
        _ => false,
    };
    if !ok {
        return l;
    }
    // 1↔2、3↔4、5↔6、7↔8：奇數 +1、偶數 -1
    let q2 = if q % 2 == 1 { q + 1 } else { q - 1 };
    q2 * 10 + u
}

/// 在 `.lobj2` 的 bytes 裡就地對換 label，回傳改了幾個頂點。
pub fn swap_bytes(data: &mut [u8]) -> Result<usize, String> {
    // 先完整解析一次，確定檔案沒壞、版面正確
    lobj::format::read_from_bytes(data).map_err(|e| e.to_string())?;
    let c = |i: usize| i32::from_le_bytes(data[i * 4..i * 4 + 4].try_into().unwrap()) as usize;
    let (nv, nn, nc, nl) = (c(0), c(1), c(2), c(3));
    if nl == 0 {
        return Err("沒有 label".into());
    }
    let start = lobj::format::HEADER_LEN + (nv + nn + nc) * 12;
    let mut n = 0;
    for b in &mut data[start..start + nl] {
        let l = *b as i8;
        let s = swap_label(l);
        if s != l {
            *b = s as u8;
            n += 1;
        }
    }
    Ok(n)
}

fn swap_file(f: &Path, backup: Option<&Path>) -> Result<usize, String> {
    let mut data = std::fs::read(f).map_err(|e| e.to_string())?;
    let n = swap_bytes(&mut data)?;
    if let Some(b) = backup {
        if !b.exists() {
            if let Some(p) = b.parent() {
                std::fs::create_dir_all(p).map_err(|e| format!("備份資料夾：{e}"))?;
            }
            std::fs::copy(f, b).map_err(|e| format!("備份：{e}"))?;
        }
    }
    let tmp = f.with_extension("lobj2.swap-tmp");
    std::fs::write(&tmp, &data).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, f).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e.to_string()
    })?;
    Ok(n)
}

/// 讀 poses.csv，回傳 verdict = swap 的相對路徑。
fn swap_rows(csv: &Path) -> anyhow::Result<Vec<String>> {
    let text = std::fs::read_to_string(csv)?;
    let mut lines = text.trim_start_matches('\u{FEFF}').lines();
    let head: Vec<&str> = lines.next().unwrap_or("").split(',').collect();
    let col = |name: &str| head.iter().position(|h| *h == name).ok_or_else(|| anyhow::anyhow!("csv 沒有 {name} 欄"));
    let (ip, iv) = (col("path")?, col("verdict")?);
    let mut out = Vec::new();
    for line in lines {
        // pose-dir 的路徑若含逗號會加引號；這裡只處理沒有引號的列，有引號的報錯
        if line.contains('"') {
            anyhow::bail!("不支援含引號的列：{line}");
        }
        let cells: Vec<&str> = line.split(',').collect();
        if cells.get(iv) == Some(&"swap") {
            out.push(cells[ip].to_string());
        }
    }
    Ok(out)
}

pub fn run(inputs: &[PathBuf], backup: Option<PathBuf>, dry_run: bool) -> anyhow::Result<()> {
    // (檔案, 備份路徑, 要不要先重新檢查)
    let mut jobs: Vec<(PathBuf, Option<PathBuf>, bool)> = Vec::new();
    for inp in inputs {
        if inp.extension().is_some_and(|e| e.eq_ignore_ascii_case("csv")) {
            let base = inp.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new("."));
            let bdir = backup.clone().unwrap_or_else(|| {
                let abs = std::fs::canonicalize(base).unwrap_or(base.to_path_buf());
                let name = abs.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or("data".into());
                abs.with_file_name(format!("{name}_lr_backup"))
            });
            let rows = swap_rows(inp)?;
            println!("{}：{} 個 swap，備份到 {}", inp.display(), rows.len(), bdir.display());
            for r in rows {
                jobs.push((base.join(&r), Some(bdir.join(&r)), true));
            }
        } else {
            let b = backup.as_ref().map(|d| d.join(inp.file_name().unwrap_or_default()));
            jobs.push((inp.clone(), b, false));
        }
    }

    let (mut done, mut skipped, mut failed) = (0, 0, 0);
    for (f, b, recheck) in &jobs {
        if *recheck {
            let v = lobj::load(f, lobj::Jaw::guess_from_path(f))
                .map_err(|e| e.to_string())
                .and_then(|o| crate::pose::normalize(&o, lobj::Jaw::guess_from_path(f), true))
                .map(|p| crate::pose_dir::verdict(p.lr_deg));
            match v {
                Ok("swap") => {}
                Ok(v) => {
                    println!("  跳過（現在是 {v}）：{}", f.display());
                    skipped += 1;
                    continue;
                }
                Err(e) => {
                    println!("  失敗：{}：{e}", f.display());
                    failed += 1;
                    continue;
                }
            }
        }
        if dry_run {
            println!("  會對換：{}", f.display());
            done += 1;
            continue;
        }
        match swap_file(f, b.as_deref()) {
            Ok(n) => {
                done += 1;
                if done % 100 == 0 {
                    println!("  {done}/{}", jobs.len());
                }
                if n == 0 {
                    println!("  注意：沒有可對換的牙齒 label：{}", f.display());
                }
            }
            Err(e) => {
                println!("  失敗：{}：{e}", f.display());
                failed += 1;
            }
        }
    }
    println!("\n{}{done}，跳過 {skipped}，失敗 {failed}", if dry_run { "會對換 " } else { "已對換 " });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels() {
        assert_eq!(swap_label(11), 21);
        assert_eq!(swap_label(28), 18);
        assert_eq!(swap_label(36), 46);
        assert_eq!(swap_label(47), 37);
        assert_eq!(swap_label(55), 65);
        assert_eq!(swap_label(71), 81);
        for l in [0, -1, 10, 19, 56, 90, 100, 127] {
            assert_eq!(swap_label(l), l, "{l}");
        }
        for l in -128..=127i8 {
            assert_eq!(swap_label(swap_label(l)), l);
        }
    }

    #[test]
    fn bytes_only_labels_change() {
        let obj = lobj::LabeledObject {
            vertices: vec![[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [1.0, 1.0, 0.0]],
            normals: Some(vec![[0.0, 0.0, 1.0]; 4]),
            colors: Some(vec![[0.5, 0.5, 0.5]; 4]),
            labels: Some(vec![0, 11, 26, 47]),
            triangles: vec![[0, 1, 2], [1, 3, 2]],
            ..Default::default()
        };
        let mut data = lobj::format::to_bytes(&obj).unwrap();
        assert_eq!(swap_bytes(&mut data).unwrap(), 3);
        let got = lobj::format::read_from_bytes(&data).unwrap();
        assert_eq!(got.labels, Some(vec![0, 21, 16, 37]));
        assert_eq!(got, lobj::LabeledObject { labels: got.labels.clone(), ..obj });
    }
}
