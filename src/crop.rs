//! 局部掃描裁切（姿態正規化試作第 4 步）。
//!
//! 從全口、有 FDI label 的模型裁出「臨床常見的局部掃描」：依牙弓位置選一段牙齒，再加上沿網格與這些牙齒
//! 測地距離 ≤ `gum_mm` 的牙齦（只經過牙齦 / 未定 label，不會長進沒選到的鄰牙）。座標不動，所以
//! **局部掃描的正確座標系 = 整個牙弓的 GT 座標系**（原點仍是全牙弓中心，平移量本身就代表「這段在牙弓的哪裡」）。
//!
//! 裁切種類（[`Kind`]）：
//! - `full`：不裁（對照組）
//! - `ant`：前牙，兩側 1–3 號（犬齒到犬齒）
//! - `q-r` / `q-l`：病人右 / 左側整個象限
//! - `post-r` / `post-l`：病人右 / 左側後牙 4–8 號
//! - `rand<k>`：隨機連續 k 顆牙（依牙弓位置排序後連續，缺牙直接跳過），例如 `rand3`
//!
//! 少於 2 顆牙就略過（例如前牙全缺）。
//!
//! 命令列 `lobj-view crop-dir <資料夾> --out <資料夾>`：把裁切結果存成 `.lobj2`，並輸出 `crops.csv`
//! （每個裁切檔一列：來源、種類、保留的牙號、全牙弓 GT 座標系），給之後的 AI 對齊訓練用。

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

use lobj::Jaw;

use crate::pose::{Pose, geodesic_within, tooth};
use crate::pose_dir::{collect, csv_cell};
use crate::pose_eval::{Rng, gt_check, hash_str};

const CSV_NAME: &str = "crops.csv";
const HEADER: &str = "path,src,crop,jaw,teeth,n_teeth,verts,tris,gum_mm,ox,oy,oz,xx,xy,xz,yx,yy,yz,zx,zy,zz";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Full,
    Ant,
    Quad { left: bool },
    Post { left: bool },
    Rand(usize),
}

impl Kind {
    pub fn parse(s: &str) -> Result<Kind, String> {
        Ok(match s.trim() {
            "full" => Kind::Full,
            "ant" => Kind::Ant,
            "q-r" => Kind::Quad { left: false },
            "q-l" => Kind::Quad { left: true },
            "post-r" => Kind::Post { left: false },
            "post-l" => Kind::Post { left: true },
            o => match o.strip_prefix("rand").and_then(|k| k.parse::<usize>().ok()).filter(|k| *k >= 2) {
                Some(k) => Kind::Rand(k),
                None => return Err(format!("不認得的裁切種類 {o}（可用：full, ant, q-r, q-l, post-r, post-l, rand<k>，k ≥ 2）")),
            },
        })
    }
    pub fn name(&self) -> String {
        match self {
            Kind::Full => "full".into(),
            Kind::Ant => "ant".into(),
            Kind::Quad { left } => if *left { "q-l" } else { "q-r" }.into(),
            Kind::Post { left } => if *left { "post-l" } else { "post-r" }.into(),
            Kind::Rand(k) => format!("rand{k}"),
        }
    }
    pub fn is_random(&self) -> bool {
        matches!(self, Kind::Rand(_))
    }
}

pub fn parse_kinds(v: &[String]) -> anyhow::Result<Vec<Kind>> {
    let k: Vec<Kind> = v.iter().filter(|s| !s.trim().is_empty()).map(|s| Kind::parse(s)).collect::<Result<_, _>>().map_err(anyhow::Error::msg)?;
    if k.is_empty() {
        anyhow::bail!("沒有裁切種類");
    }
    Ok(k)
}

/// 牙弓位置：病人左側 +n、右側 −n（n = FDI 個位，乳牙同一套）
pub fn arch_pos(label: i32) -> Option<i32> {
    let (q, n) = tooth(label)?;
    Some(if matches!(q, 2 | 3 | 6 | 7) { n } else { -n })
}

/// 裁切用的亂數：只取決於 (路徑, 種類, 第幾個, seed)
pub fn crop_rng(path: &str, kind: Kind, idx: usize, seed: u64) -> Rng {
    Rng::new(hash_str(&format!("{path}#{}", kind.name())) ^ seed.wrapping_mul(0x2545_F491_4F6C_DD1D) ^ (idx as u64 + 1).wrapping_mul(0xD1B5_4A32_D192_ED03))
}

/// 選要保留的牙號（`present`：模型裡有的牙齒 label，不必排序）。不到 2 顆回傳 None。
pub fn select(kind: Kind, present: &[i32], rng: &mut Rng) -> Option<Vec<i32>> {
    let mut teeth: Vec<(i32, i32)> = present.iter().filter_map(|&l| arch_pos(l).map(|p| (p, l))).collect();
    teeth.sort();
    teeth.dedup();
    let pick: Vec<i32> = match kind {
        Kind::Full => teeth.iter().map(|t| t.1).collect(),
        Kind::Ant => teeth.iter().filter(|t| t.0.abs() <= 3).map(|t| t.1).collect(),
        Kind::Quad { left } => teeth.iter().filter(|t| (t.0 > 0) == left).map(|t| t.1).collect(),
        Kind::Post { left } => teeth.iter().filter(|t| (t.0 > 0) == left && t.0.abs() >= 4).map(|t| t.1).collect(),
        Kind::Rand(k) => {
            if teeth.len() < k {
                return None;
            }
            let start = (rng.next_u64() % (teeth.len() - k + 1) as u64) as usize;
            teeth[start..start + k].iter().map(|t| t.1).collect()
        }
    };
    (pick.len() >= 2).then_some(pick)
}

/// 只留 `keep` 這些牙號，加上測地距離 ≤ `gum_mm` 的牙齦（label 0 / -1）。座標不動。
pub fn crop_obj(obj: &lobj::LabeledObject, keep: &[i32], gum_mm: f64) -> Result<lobj::LabeledObject, String> {
    let labels: Vec<i32> = match &obj.labels {
        Some(l) if l.len() == obj.vertices.len() => l.iter().map(|&l| l as i32).collect(),
        _ => return Err("沒有 label，無法裁切".into()),
    };
    let v: Vec<[f64; 3]> = obj.vertices.iter().map(|p| [p[0] as f64, p[1] as f64, p[2] as f64]).collect();
    let seed: Vec<bool> = labels.iter().map(|l| keep.contains(l)).collect();
    let pass: Vec<bool> = labels.iter().zip(&seed).map(|(&l, &s)| s || l == 0 || l == -1).collect();
    let mask = if gum_mm > 0.0 { geodesic_within(&v, &obj.triangles, &seed, Some(&pass), gum_mm) } else { seed };
    let tris: Vec<[u32; 3]> = obj.triangles.iter().filter(|t| t.iter().all(|&i| mask[i as usize])).copied().collect();
    if tris.is_empty() {
        return Err("裁切後沒有三角形".into());
    }
    let mut map = vec![u32::MAX; v.len()];
    let mut order = Vec::new();
    for t in &tris {
        for &i in t {
            if map[i as usize] == u32::MAX {
                map[i as usize] = order.len() as u32;
                order.push(i as usize);
            }
        }
    }
    let sub = |a: &Option<Vec<[f32; 3]>>| a.as_ref().map(|a| order.iter().map(|&i| a[i]).collect());
    Ok(lobj::LabeledObject {
        vertices: order.iter().map(|&i| obj.vertices[i]).collect(),
        normals: sub(&obj.normals),
        colors: sub(&obj.colors),
        labels: obj.labels.as_ref().map(|l| order.iter().map(|&i| l[i]).collect()),
        tex2d: None,
        triangles: tris.iter().map(|t| t.map(|i| map[i as usize])).collect(),
        tex_id: None,
    })
}

/// 模型裡有的牙齒 label
pub fn present_teeth(obj: &lobj::LabeledObject) -> Vec<i32> {
    let mut seen = [false; 128];
    if let Some(l) = &obj.labels {
        for &x in l {
            if x >= 0 && tooth(x as i32).is_some() {
                seen[x as usize] = true;
            }
        }
    }
    (0..128).filter(|&i| seen[i as usize]).collect()
}

/// 依種類裁切。Err = 略過原因（牙不夠等）。回傳 (裁好的模型, 保留的牙號)。`Full` 不複製網格，回傳 None。
pub fn make(obj: &lobj::LabeledObject, kind: Kind, gum_mm: f64, rng: &mut Rng) -> Result<(Option<lobj::LabeledObject>, Vec<i32>), String> {
    let present = present_teeth(obj);
    let keep = select(kind, &present, rng).ok_or_else(|| format!("{} 少於 2 顆牙", kind.name()))?;
    if kind == Kind::Full {
        return Ok((None, keep));
    }
    Ok((Some(crop_obj(obj, &keep, gum_mm)?), keep))
}

pub struct DirOpts {
    pub out: PathBuf,
    pub kinds: Vec<Kind>,
    pub gum_mm: f64,
    pub seed: u64,
    /// rand<k> 每個檔裁幾份
    pub rand_n: usize,
}

/// 一個來源檔的結果：(csv 列, 略過訊息)
fn one(dir: &Path, f: &Path, o: &DirOpts) -> (Vec<Vec<String>>, Vec<String>) {
    let rel = f.strip_prefix(dir).unwrap_or(f);
    let src = rel.to_string_lossy().replace('\\', "/");
    let mut rows = Vec::new();
    let mut skips = Vec::new();
    let obj = match lobj::load(f, Jaw::guess_from_path(f)) {
        Ok(x) => x,
        Err(e) => return (rows, vec![format!("{src}：讀檔失敗 {e}")]),
    };
    let gt: Pose = match gt_check(&obj, f) {
        Ok(p) => p,
        Err((_, m)) => return (rows, vec![format!("{src}：GT 不可用（{m}）")]),
    };
    let jaw = if gt.jaw == Jaw::Upper { "upper" } else { "lower" };
    let stem = src.strip_suffix(".lobj2").or_else(|| src.strip_suffix(".LOBJ2")).unwrap_or(&src).to_string();
    for &kind in &o.kinds {
        let n = if kind.is_random() { o.rand_n.max(1) } else { 1 };
        for i in 0..n {
            let name = if kind.is_random() && n > 1 { format!("{}-{i}", kind.name()) } else { kind.name() };
            let mut rng = crop_rng(&src, kind, i, o.seed);
            let (cobj, keep) = match make(&obj, kind, o.gum_mm, &mut rng) {
                Ok(x) => x,
                Err(m) => {
                    skips.push(format!("{src}：{m}"));
                    continue;
                }
            };
            let out_rel = format!("{stem}__{name}.lobj2");
            let out_path = o.out.join(&out_rel);
            let (verts, tris) = match &cobj {
                Some(c) => (c.vertices.len(), c.triangles.len()),
                None => (obj.vertices.len(), obj.triangles.len()),
            };
            let res = out_path.parent().map(std::fs::create_dir_all).transpose().map_err(|e| e.to_string()).and_then(|_| {
                lobj::save(&out_path, cobj.as_ref().unwrap_or(&obj)).map_err(|e| e.to_string())
            });
            if let Err(e) = res {
                skips.push(format!("{src}：寫入 {out_rel} 失敗 {e}"));
                continue;
            }
            let mut row = vec![
                out_rel,
                src.clone(),
                name,
                jaw.into(),
                keep.iter().map(|l| l.to_string()).collect::<Vec<_>>().join(" "),
                keep.len().to_string(),
                verts.to_string(),
                tris.to_string(),
                format!("{}", o.gum_mm),
            ];
            for a in [gt.origin, gt.x, gt.y, gt.z] {
                row.extend(a.iter().map(|c| format!("{c:.6}")));
            }
            rows.push(row);
        }
    }
    (rows, skips)
}

pub fn run_dir(dir: &Path, o: DirOpts) -> anyhow::Result<()> {
    let dir_c = dir.canonicalize()?;
    std::fs::create_dir_all(&o.out)?;
    if o.out.canonicalize()?.starts_with(&dir_c) {
        anyhow::bail!("--out 不能在來源資料夾裡面（下次 collect 會把裁切檔當成全口）");
    }
    let mut files = Vec::new();
    collect(dir, &mut files)?;
    let n = files.len();
    println!(
        "{n} 個 .lobj2；裁切：{}；牙齦 {} mm；rand 每檔 {} 份；seed {}；輸出到 {}",
        o.kinds.iter().map(|k| k.name()).collect::<Vec<_>>().join(", "),
        o.gum_mm,
        o.rand_n,
        o.seed,
        o.out.display()
    );
    let t0 = Instant::now();
    let next = AtomicUsize::new(0);
    let done = AtomicUsize::new(0);
    let results: Mutex<Vec<(Vec<Vec<String>>, Vec<String>)>> = Mutex::new(vec![(Vec::new(), Vec::new()); n]);
    let threads = std::thread::available_parallelism().map(|x| x.get()).unwrap_or(4).min(16);
    std::thread::scope(|s| {
        for _ in 0..threads {
            s.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= n {
                    break;
                }
                let r = one(dir, &files[i], &o);
                results.lock().unwrap()[i] = r;
                let d = done.fetch_add(1, Ordering::Relaxed) + 1;
                if d % 200 == 0 || d == n {
                    println!("  {d}/{n}（{:.0} 秒）", t0.elapsed().as_secs_f64());
                }
            });
        }
    });
    let results = results.into_inner().unwrap();
    let mut text = String::from("\u{FEFF}");
    text.push_str(HEADER);
    text.push_str("\r\n");
    let mut count: std::collections::BTreeMap<String, usize> = Default::default();
    let mut skips = Vec::new();
    for (rows, sk) in results {
        for r in rows {
            *count.entry(r[2].split('-').take(if r[2].starts_with("rand") { 1 } else { 2 }).collect::<Vec<_>>().join("-")).or_default() += 1;
            text.push_str(&r.iter().map(|s| csv_cell(s)).collect::<Vec<_>>().join(","));
            text.push_str("\r\n");
        }
        skips.extend(sk);
    }
    let out_csv = o.out.join(CSV_NAME);
    std::fs::File::create(&out_csv)?.write_all(text.as_bytes())?;
    println!("\n各種類產生數：");
    for (k, c) in &count {
        println!("  {k:<8} {c}");
    }
    println!("略過 {} 項{}", skips.len(), if skips.is_empty() { "" } else { "（前 10 項）：" });
    for s in skips.iter().take(10) {
        println!("  {s}");
    }
    println!("已寫入 {}（{:.1} 秒）", out_csv.display(), t0.elapsed().as_secs_f64());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_and_name_roundtrip() {
        for s in ["full", "ant", "q-r", "q-l", "post-r", "post-l", "rand3", "rand6"] {
            assert_eq!(Kind::parse(s).unwrap().name(), s);
        }
        assert!(Kind::parse("rand1").is_err());
        assert!(Kind::parse("x").is_err());
    }

    #[test]
    fn select_by_arch_position() {
        // 下顎缺 36：31–37、41–47
        let present: Vec<i32> = (31..=37).filter(|&l| l != 36).chain(41..=47).collect();
        let mut rng = Rng::new(1);
        let mut s = |k| {
            let mut v = select(k, &present, &mut rng).unwrap();
            v.sort();
            v
        };
        assert_eq!(s(Kind::Ant), vec![31, 32, 33, 41, 42, 43]);
        assert_eq!(s(Kind::Quad { left: true }), vec![31, 32, 33, 34, 35, 37]);
        assert_eq!(s(Kind::Post { left: false }), vec![44, 45, 46, 47]);
        assert_eq!(s(Kind::Post { left: true }), vec![34, 35, 37]);
        for _ in 0..50 {
            let v = select(Kind::Rand(3), &present, &mut rng).unwrap();
            let mut p: Vec<i32> = v.iter().map(|&l| arch_pos(l).unwrap()).collect();
            p.sort();
            // 連續：在排序後的 present 位置中相鄰
            let mut all: Vec<i32> = present.iter().map(|&l| arch_pos(l).unwrap()).collect();
            all.sort();
            let i = all.iter().position(|&x| x == p[0]).unwrap();
            assert_eq!(&all[i..i + 3], &p[..]);
        }
        assert!(select(Kind::Ant, &[36, 37], &mut rng).is_none());
        assert!(select(Kind::Rand(5), &[31, 32, 33], &mut rng).is_none());
    }

    /// 一排頂點：牙 31（0..3）– 牙齦（3..6）– 牙 32（6..9），三角形連成一條帶
    #[test]
    fn crop_does_not_grow_into_other_teeth() {
        let mut vertices = Vec::new();
        let mut labels = Vec::new();
        for i in 0..9 {
            for y in [0.0, 1.0] {
                vertices.push([i as f32, y, 0.0]);
                labels.push(match i {
                    0..=2 => 31,
                    3..=5 => 0,
                    _ => 32,
                });
            }
        }
        let mut triangles = Vec::new();
        for i in 0..8u32 {
            let (a, b, c, d) = (2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3);
            triangles.push([a, c, b]);
            triangles.push([b, c, d]);
        }
        let obj = lobj::LabeledObject { vertices, normals: None, colors: None, labels: Some(labels), tex2d: None, triangles, tex_id: None };
        // 牙齦 1.5 mm：留 31 + x=3 的牙齦
        let c = crop_obj(&obj, &[31], 1.5).unwrap();
        let xs: Vec<f32> = c.vertices.iter().map(|p| p[0]).collect();
        assert!(xs.iter().all(|&x| x <= 3.0) && xs.contains(&3.0), "{xs:?}");
        // 牙齦 100 mm：會走到 x=5 的牙齦，但不會長進 32
        let c = crop_obj(&obj, &[31], 100.0).unwrap();
        assert!(c.labels.as_ref().unwrap().iter().all(|&l| l != 32));
        assert!(c.vertices.iter().any(|p| p[0] == 5.0));
        // 三角形索引有效
        assert!(c.triangles.iter().flatten().all(|&i| (i as usize) < c.vertices.len()));
    }
}
