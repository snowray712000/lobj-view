//! 頂點曲率（凸凹 / signed）後端版：移植自 `web/src/curvature.ts`，數值與前端一致。
//!
//! `lobj-view curvature-dir <資料夾> --out <輸出資料夾> [--smooth 1] [--clip 75]`
//!
//! 每個網格檔輸出一個 sidecar：`<out>/<相對路徑>.curv.npy`（float32，長度 = 頂點數，
//! 每頂點相鄰邊 κ_edge 的平均，1/模型長度單位；法向量朝外時凸為正、凹為負），
//! 另寫 `<out>/curvature.csv`：每檔的截斷範圍 `a`（|κ| 的第 clip 百分位，前端凸凹模式以 ±a 上色）。
//! 截斷只影響上色，所以 npy 存的是未截斷的原值；要截斷後的值：clamp(v, -a, a)。
//!
//! 已有 sidecar 的檔案會略過（可中斷後續跑），`--overwrite` 重算。

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

pub const SIDECAR: &str = ".curv.npy";

/// 法向量平滑：自己 + 相鄰頂點（沿三角形的邊累加，內部邊走兩次）的平均再正規化，頂點位置不動。
pub fn smooth_normals(nor: &[[f32; 3]], tri: &[[u32; 3]], iters: usize) -> Vec<[f32; 3]> {
    let mut cur = nor.to_vec();
    for _ in 0..iters {
        let mut acc: Vec<[f64; 3]> = cur.iter().map(|v| [v[0] as f64, v[1] as f64, v[2] as f64]).collect();
        let mut add = |a: usize, b: usize| {
            for c in 0..3 {
                acc[a][c] += cur[b][c] as f64;
                acc[b][c] += cur[a][c] as f64;
            }
        };
        for t in tri {
            let (a, b, c) = (t[0] as usize, t[1] as usize, t[2] as usize);
            add(a, b);
            add(b, c);
            add(c, a);
        }
        cur = acc
            .iter()
            .map(|v| {
                let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
                let l = if l == 0.0 { 1.0 } else { l };
                [(v[0] / l) as f32, (v[1] / l) as f32, (v[2] / l) as f32]
            })
            .collect();
    }
    cur
}

/// 凸凹曲率（signed）：每頂點相鄰邊 κ_edge = (Δn·e)/|e|² 的平均。
pub fn signed_curvature(pos: &[[f32; 3]], nor: &[[f32; 3]], tri: &[[u32; 3]]) -> Vec<f32> {
    let n = pos.len();
    let un: Vec<[f32; 3]> = nor
        .iter()
        .map(|v| {
            let l = ((v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) as f64).sqrt() as f32;
            let l = if l == 0.0 { 1.0 } else { l };
            [v[0] / l, v[1] / l, v[2] / l]
        })
        .collect();
    let mut sum = vec![0f64; n];
    let mut cnt = vec![0u32; n];
    let mut edge = |a: usize, b: usize| {
        let e = [pos[b][0] - pos[a][0], pos[b][1] - pos[a][1], pos[b][2] - pos[a][2]];
        let d = [un[b][0] - un[a][0], un[b][1] - un[a][1], un[b][2] - un[a][2]];
        let k = (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2] + 1e-12);
        sum[a] += k as f64;
        sum[b] += k as f64;
        cnt[a] += 1;
        cnt[b] += 1;
    };
    for t in tri {
        let (a, b, c) = (t[0] as usize, t[1] as usize, t[2] as usize);
        edge(a, b);
        edge(b, c);
        edge(c, a);
    }
    (0..n).map(|i| if cnt[i] > 0 { (sum[i] / cnt[i] as f64) as f32 } else { 0.0 }).collect()
}

/// 已排序陣列的第 p 百分位（0–100，最近秩），同前端 `percentileSorted`。
pub fn percentile_sorted(s: &[f32], p: f64) -> f32 {
    if s.is_empty() {
        return 0.0;
    }
    let i = ((p / 100.0) * (s.len() - 1) as f64).round().clamp(0.0, (s.len() - 1) as f64) as usize;
    s[i]
}

/// 截斷範圍 `a`：|κ| 的第 clip 百分位。
pub fn clip_range(k: &[f32], clip: f64) -> f32 {
    let mut s: Vec<f32> = k.iter().map(|v| v.abs()).collect();
    s.sort_by(f32::total_cmp);
    percentile_sorted(&s, clip)
}

/// 起點是檔案自帶法向量（沒有就用面積加權頂點法向量），smooth > 0 時先平滑再算。
pub fn compute(obj: &lobj::LabeledObject, smooth: usize) -> Vec<f32> {
    let nor = match &obj.normals {
        Some(n) if n.len() == obj.vertices.len() => n.clone(),
        _ => crate::downsample::vertex_normals(&obj.vertices, &obj.triangles),
    };
    let nor = if smooth > 0 { smooth_normals(&nor, &obj.triangles, smooth) } else { nor };
    signed_curvature(&obj.vertices, &nor, &obj.triangles)
}

/// NumPy .npy v1.0：float32、一維、C order
pub fn npy_f32(v: &[f32]) -> Vec<u8> {
    let mut header = format!("{{'descr': '<f4', 'fortran_order': False, 'shape': ({},), }}", v.len());
    // 魔術字串 6 + 版本 2 + header 長度 2 = 10；header（含結尾換行）補空白到 64 的倍數
    while (10 + header.len() + 1) % 64 != 0 {
        header.push(' ');
    }
    header.push('\n');
    let mut out = Vec::with_capacity(10 + header.len() + v.len() * 4);
    out.extend_from_slice(b"\x93NUMPY\x01\x00");
    out.extend_from_slice(&(header.len() as u16).to_le_bytes());
    out.extend_from_slice(header.as_bytes());
    for x in v {
        out.extend_from_slice(&x.to_le_bytes());
    }
    out
}

fn is_mesh(p: &Path) -> bool {
    p.extension().is_some_and(|x| x.eq_ignore_ascii_case("lobj2"))
}

fn collect(dir: &Path, out: &mut Vec<PathBuf>) -> std::io::Result<()> {
    let mut entries: Vec<_> = std::fs::read_dir(dir)?.collect::<Result<_, _>>()?;
    entries.sort_by_key(|e| e.file_name());
    for e in entries {
        let ft = e.file_type()?;
        let p = e.path();
        if ft.is_dir() {
            collect(&p, out)?;
        } else if ft.is_file() && is_mesh(&p) {
            out.push(p);
        }
    }
    Ok(())
}

/// 一個檔的結果：CSV 列（rel, 頂點數, a, 毫秒, skipped, error）
fn one(dir: &Path, out_dir: &Path, f: &Path, smooth: usize, clip: f64, overwrite: bool) -> Vec<String> {
    let rel = f.strip_prefix(dir).unwrap_or(f).to_string_lossy().replace('\\', "/");
    let side = out_dir.join(format!("{rel}{SIDECAR}"));
    let row = |n: usize, a: String, ms: f64, status: &str, err: String| vec![rel.clone(), n.to_string(), a, format!("{ms:.1}"), status.into(), err];
    let t0 = Instant::now();
    let obj = match lobj::load(f, lobj::Jaw::guess_from_path(f)) {
        Ok(o) => o,
        Err(e) => return row(0, String::new(), 0.0, "error", e.to_string()),
    };
    let k = compute(&obj, smooth);
    let a = clip_range(&k, clip);
    if side.exists() && !overwrite {
        return row(k.len(), format!("{a:.6}"), t0.elapsed().as_secs_f64() * 1000.0, "skip", String::new());
    }
    let write = || -> std::io::Result<()> {
        if let Some(p) = side.parent() {
            std::fs::create_dir_all(p)?;
        }
        let tmp = side.with_extension("npy.tmp");
        std::fs::write(&tmp, npy_f32(&k))?;
        std::fs::rename(&tmp, &side)
    };
    match write() {
        Ok(()) => row(k.len(), format!("{a:.6}"), t0.elapsed().as_secs_f64() * 1000.0, "ok", String::new()),
        Err(e) => row(k.len(), String::new(), 0.0, "error", e.to_string()),
    }
}

pub fn run_dir(dir: &Path, out_dir: &Path, smooth: usize, clip: f64, overwrite: bool, limit: Option<usize>) -> anyhow::Result<()> {
    let mut files = Vec::new();
    collect(dir, &mut files)?;
    if let Some(l) = limit {
        files.truncate(l);
    }
    let n = files.len();
    println!("{n} 個 .lobj2，凸凹（signed），平滑 ×{smooth}，截斷 p{clip}，輸出 {}", out_dir.display());
    std::fs::create_dir_all(out_dir)?;
    let t0 = Instant::now();
    let next = AtomicUsize::new(0);
    let done = AtomicUsize::new(0);
    let results: Mutex<Vec<Vec<String>>> = Mutex::new(vec![Vec::new(); n]);
    let threads = std::thread::available_parallelism().map(|x| x.get()).unwrap_or(4).min(16);
    std::thread::scope(|s| {
        for _ in 0..threads {
            s.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= n {
                    break;
                }
                let r = one(dir, out_dir, &files[i], smooth, clip, overwrite);
                results.lock().unwrap()[i] = r;
                let d = done.fetch_add(1, Ordering::Relaxed) + 1;
                if d % 200 == 0 || d == n {
                    println!("  {d}/{n}（{:.0} 秒）", t0.elapsed().as_secs_f64());
                }
            });
        }
    });
    let rows = results.into_inner().unwrap();
    let mut text = String::from("\u{FEFF}path,vertices,clip_a,ms,status,error\r\n");
    let (mut ok, mut skip, mut err) = (0, 0, 0);
    for r in &rows {
        match r[4].as_str() {
            "ok" => ok += 1,
            "skip" => skip += 1,
            _ => err += 1,
        }
        text.push_str(&r.iter().map(|c| crate::pose_dir::csv_cell(c)).collect::<Vec<_>>().join(","));
        text.push_str("\r\n");
    }
    let csv = out_dir.join("curvature.csv");
    std::fs::File::create(&csv)?.write_all(text.as_bytes())?;
    println!("\nok {ok}、skip {skip}、error {err}；已寫入 {}（{:.1} 秒）", csv.display(), t0.elapsed().as_secs_f64());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 半徑 R 的經緯球：每條邊都得到 1/R（同前端驗算），平滑 ×10 後仍是 1/R
    fn sphere(r: f32) -> (Vec<[f32; 3]>, Vec<[f32; 3]>, Vec<[u32; 3]>) {
        let (nu, nv) = (24usize, 12usize);
        let mut p = vec![[0.0, 0.0, r]];
        for j in 1..nv {
            let th = std::f32::consts::PI * j as f32 / nv as f32;
            for i in 0..nu {
                let ph = 2.0 * std::f32::consts::PI * i as f32 / nu as f32;
                p.push([r * th.sin() * ph.cos(), r * th.sin() * ph.sin(), r * th.cos()]);
            }
        }
        p.push([0.0, 0.0, -r]);
        let last = (p.len() - 1) as u32;
        let ring = |j: usize, i: usize| (1 + (j - 1) * nu + i % nu) as u32;
        let mut t = Vec::new();
        for i in 0..nu {
            t.push([0, ring(1, i), ring(1, i + 1)]);
            t.push([last, ring(nv - 1, i + 1), ring(nv - 1, i)]);
        }
        for j in 1..nv - 1 {
            for i in 0..nu {
                t.push([ring(j, i), ring(j + 1, i), ring(j + 1, i + 1)]);
                t.push([ring(j, i), ring(j + 1, i + 1), ring(j, i + 1)]);
            }
        }
        let n = p.iter().map(|v| [v[0] / r, v[1] / r, v[2] / r]).collect();
        (p, n, t)
    }

    #[test]
    fn sphere_is_one_over_r() {
        let (p, n, t) = sphere(5.0);
        for it in [0usize, 10] {
            let nn = if it > 0 { smooth_normals(&n, &t, it) } else { n.clone() };
            let k = signed_curvature(&p, &nn, &t);
            let mid = k[k.len() / 2];
            assert!((mid - 0.2).abs() < 0.02, "iters {it}: {mid}");
        }
    }

    #[test]
    fn npy_header_aligned() {
        let b = npy_f32(&[1.0, 2.0, 3.0]);
        assert_eq!(&b[..6], b"\x93NUMPY");
        let hl = u16::from_le_bytes([b[8], b[9]]) as usize;
        assert_eq!((10 + hl) % 64, 0);
        assert_eq!(b.len(), 10 + hl + 12);
    }

    #[test]
    fn percentile_nearest_rank() {
        let s = [0.0, 1.0, 2.0, 3.0, 4.0];
        assert_eq!(percentile_sorted(&s, 75.0), 3.0);
        assert_eq!(percentile_sorted(&s, 100.0), 4.0);
    }
}
