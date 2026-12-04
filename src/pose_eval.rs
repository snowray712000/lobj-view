//! `lobj-view pose-eval <資料夾>`：姿態正規化方法的誤差評估（試作第 2 步）。
//!
//! 正確答案（GT）：對每個有牙齒 label 的 `.lobj2`，用 `pose::normalize(teeth_only = true)`（第 1 步）算出
//! 標準座標系。只有 label 左右檢查 `ok`（lr_deg < 30°）且 U 形擬合不警告（fit_ratio ≤ 0.7）的檔才當 GT，
//! 其他檔記為 `gt_skip` 不列入統計。
//!
//! 受測方法（`--methods`，逗號分隔）：
//! - `pca-all`：拿掉 label，用全部網格做面積加權 PCA（Teeth3DS 式的基準線；上下顎由 GT 給）
//! - `pca-robust`：同 `pca-all`，加上穩健作法（封閉模型看平坦底座決定牙尖方向、去掉下半部重做 PCA；試作第 3b 步）
//! - `pca-teeth-d<mm>`：只用牙齒，再加上與牙齒測地距離 ≤ mm 的牙齦（例如 `pca-teeth-d1`）：模擬 AI 分割
//!   往牙齦多切一圈時 SVD 的誤差，回答「牙齒遮罩要多準才夠」（試作第 3c 步）
//! - `pca-teeth`：保留 label、只用牙齒（= GT 自己的算法）。在隨機旋轉下應該誤差 ≈ 0，用來檢查評估流程
//!   與方法的旋轉等變性；也是「AI 若能完美分出牙齒 / 牙齦，SVD 能做到多好」的上限
//! - 外部預測（`--pred <csv>`，可多個）：欄位同 `poses.csv`（`path`、`ox..zz`），座標系為原始檔案的座標，
//!   只和 trial 0（原姿態）比；方法名稱 = `pred:<csv 檔名>`。之後 AI（Python）輸出這個格式就能直接比較。
//!
//! 局部掃描（`--crops`，試作第 4 步，見 [`crate::crop`]）：每個檔再依裁切種類（前牙、象限、後牙、隨機連續 k 顆）
//! 裁出局部網格，受測方法在局部網格上算，GT 仍是整個牙弓的座標系（含原點：局部掃描要能「歸位」）。
//! 預設只有 `full`（不裁）。外部預測的 key：full 用 `path`，裁切用 `path#種類`。
//!
//! 每個檔做 `1 + --rot` 個 trial：trial 0 是原姿態，其餘是隨機旋轉（SO(3) 均勻）+ 隨機平移（±50 mm），
//! 由 (檔案路徑, trial, --seed) 決定，重跑結果相同。方法在轉過的網格上算出座標系，再轉回原座標和 GT 比。
//!
//! 指標（每列）：
//! - `up_deg` / `fwd_deg`：z（朝頭頂）/ y（朝前）軸與 GT 的夾角；> 90° 就是正負號翻轉（`flip` 欄）
//! - `up_axis_deg` / `fwd_axis_deg`：不管正負號的軸夾角 min(θ, 180−θ)，分開「軸算歪」與「方向選反」
//! - `rot_deg`：整個旋轉的測地距離 acos((tr(R_pred R_gtᵀ) − 1) / 2)
//! - `dx dy dz t_mm`：原點差（在 GT 座標系下，mm）。不同方法原點定義不同（全網格含牙齦），所以有系統偏差是正常的
//! - `pass`：rot_deg < `--tol-deg`（預設 10°）
//!
//! 輸出 `<資料夾>/pose_eval.csv`（每檔 × 方法 × trial 一列）與 `<資料夾>/pose_eval_summary.csv`
//! （方法 × 裁切 × 第一層資料夾 × 上下顎，另有 `*` 全部合計），終端機印出全部合計。

use std::collections::{BTreeMap, HashMap};
use std::io::Write;
use std::path::Path;
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

use lobj::Jaw;

use crate::crop::{self, Kind};
use crate::pose::{Pose, PoseOpts, normalize, normalize_opts};
use crate::pose_dir::{collect, csv_cell, verdict};

const ROWS_CSV: &str = "pose_eval.csv";
const SUMMARY_CSV: &str = "pose_eval_summary.csv";
const ROW_HEADER: &str = "path,top,jaw,crop,crop_teeth,method,trial,status,pass,flip,up_deg,fwd_deg,up_axis_deg,fwd_axis_deg,rot_deg,dx,dy,dz,t_mm,ms,error";
const SUM_HEADER: &str = "method,crop,top,jaw,n,gt_skip,crop_skip,errors,pass_pct,up_flip_pct,fwd_flip_pct,\
up_deg_med,up_deg_p90,fwd_deg_med,fwd_deg_p90,rot_deg_med,rot_deg_p90,rot_deg_max,t_mm_med,t_mm_p90";

type V3 = [f64; 3];
fn dot(a: V3, b: V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn angle_deg(a: V3, b: V3) -> f64 {
    let n = (dot(a, a) * dot(b, b)).sqrt();
    if n <= 0.0 { 180.0 } else { (dot(a, b) / n).clamp(-1.0, 1.0).acos().to_degrees() }
}
/// 3×3 矩陣乘向量（m[row]）
fn mul(m: &[V3; 3], v: V3) -> V3 {
    [dot(m[0], v), dot(m[1], v), dot(m[2], v)]
}
/// mᵀ v
fn mul_t(m: &[V3; 3], v: V3) -> V3 {
    [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]]
}

/// 一個座標系（原座標下的三軸與原點）
#[derive(Debug, Clone, Copy)]
pub struct Frame {
    pub x: V3,
    pub y: V3,
    pub z: V3,
    pub origin: V3,
}
impl From<&Pose> for Frame {
    fn from(p: &Pose) -> Self {
        Frame { x: p.x, y: p.y, z: p.z, origin: p.origin }
    }
}

/// 一個 trial 的剛體變換：p' = R p + t
#[derive(Debug, Clone, Copy)]
pub struct Rigid {
    pub r: [V3; 3],
    pub t: V3,
}
impl Rigid {
    pub const IDENTITY: Rigid = Rigid { r: [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], t: [0.0; 3] };
    fn apply(&self, p: V3) -> V3 {
        let q = mul(&self.r, p);
        [q[0] + self.t[0], q[1] + self.t[1], q[2] + self.t[2]]
    }
    /// 轉過的網格上算出的座標系 → 原座標
    fn frame_back(&self, f: &Frame) -> Frame {
        let o = [f.origin[0] - self.t[0], f.origin[1] - self.t[1], f.origin[2] - self.t[2]];
        Frame { x: mul_t(&self.r, f.x), y: mul_t(&self.r, f.y), z: mul_t(&self.r, f.z), origin: mul_t(&self.r, o) }
    }
}

/// splitmix64：不加相依套件的可重現亂數
pub(crate) struct Rng(u64);
impl Rng {
    pub(crate) fn new(seed: u64) -> Self {
        Rng(seed)
    }
    pub(crate) fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    /// [0, 1)
    pub(crate) fn f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }
}
/// FNV-1a，讓每個檔的亂數只取決於路徑（和執行緒順序無關）
pub(crate) fn hash_str(s: &str) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in s.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100_0000_01b3);
    }
    h
}

/// trial 的剛體變換：trial 0 = 不動；其餘 = SO(3) 均勻旋轉（Shoemake 四元數）+ 每軸 ±50 mm 平移
pub fn trial_rigid(path: &str, trial: usize, seed: u64) -> Rigid {
    if trial == 0 {
        return Rigid::IDENTITY;
    }
    let mut rng = Rng::new(hash_str(path) ^ seed.wrapping_mul(0x2545_F491_4F6C_DD1D) ^ (trial as u64).wrapping_mul(0x9E37_79B9));
    let (u1, u2, u3) = (rng.f64(), rng.f64(), rng.f64());
    let tau = std::f64::consts::TAU;
    let (a, b) = ((1.0 - u1).sqrt(), u1.sqrt());
    let (x, y, z, w) = (a * (tau * u2).sin(), a * (tau * u2).cos(), b * (tau * u3).sin(), b * (tau * u3).cos());
    let r = [
        [1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y - z * w), 2.0 * (x * z + y * w)],
        [2.0 * (x * y + z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z - x * w)],
        [2.0 * (x * z - y * w), 2.0 * (y * z + x * w), 1.0 - 2.0 * (x * x + y * y)],
    ];
    let t = [(rng.f64() - 0.5) * 100.0, (rng.f64() - 0.5) * 100.0, (rng.f64() - 0.5) * 100.0];
    Rigid { r, t }
}

fn transformed(obj: &lobj::LabeledObject, rig: &Rigid, keep_labels: bool) -> lobj::LabeledObject {
    let f = |p: &[f32; 3]| [p[0] as f64, p[1] as f64, p[2] as f64];
    let g = |q: V3| [q[0] as f32, q[1] as f32, q[2] as f32];
    let mut o = obj.clone();
    o.vertices = obj.vertices.iter().map(|p| g(rig.apply(f(p)))).collect();
    if let Some(ns) = &obj.normals {
        o.normals = Some(ns.iter().map(|n| g(mul(&rig.r, f(n)))).collect());
    }
    if !keep_labels {
        o.labels = None;
    }
    o
}

/// 預測與 GT 的誤差
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Errors {
    pub up_deg: f64,
    pub fwd_deg: f64,
    pub up_axis_deg: f64,
    pub fwd_axis_deg: f64,
    pub rot_deg: f64,
    /// 原點差（GT 座標系下）
    pub d: V3,
}
impl Errors {
    pub fn t_mm(&self) -> f64 {
        dot(self.d, self.d).sqrt()
    }
    pub fn flip(&self) -> &'static str {
        match (self.up_deg > 90.0, self.fwd_deg > 90.0) {
            (false, false) => "",
            (true, false) => "up",
            (false, true) => "fwd",
            (true, true) => "both",
        }
    }
}

pub fn compare(pred: &Frame, gt: &Frame) -> Errors {
    let up_deg = angle_deg(pred.z, gt.z);
    let fwd_deg = angle_deg(pred.y, gt.y);
    // tr(R_p R_gᵀ) = Σ_k <pred 第 k 軸, gt 第 k 軸>
    let tr = dot(pred.x, gt.x) + dot(pred.y, gt.y) + dot(pred.z, gt.z);
    let rot_deg = ((tr - 1.0) / 2.0).clamp(-1.0, 1.0).acos().to_degrees();
    let o = [pred.origin[0] - gt.origin[0], pred.origin[1] - gt.origin[1], pred.origin[2] - gt.origin[2]];
    Errors {
        up_deg,
        fwd_deg,
        up_axis_deg: up_deg.min(180.0 - up_deg),
        fwd_axis_deg: fwd_deg.min(180.0 - fwd_deg),
        rot_deg,
        d: [dot(o, gt.x), dot(o, gt.y), dot(o, gt.z)],
    }
}

#[derive(Debug, Clone)]
struct Method {
    name: String,
    /// 保留 label（只用牙齒）
    keep_labels: bool,
    opts: PoseOpts,
}
impl Method {
    fn parse(s: &str) -> anyhow::Result<Method> {
        let s = s.trim();
        let m = |keep_labels, opts| Ok(Method { name: s.to_string(), keep_labels, opts });
        match s {
            "pca-all" => m(false, PoseOpts::default()),
            "pca-robust" => m(false, PoseOpts { robust: true, ..Default::default() }),
            "pca-teeth" => m(true, PoseOpts { teeth_only: true, ..Default::default() }),
            o => match o.strip_prefix("pca-teeth-d").and_then(|d| d.parse::<f64>().ok()).filter(|d| *d >= 0.0) {
                Some(d) => m(true, PoseOpts { teeth_only: true, dilate_mm: Some(d), ..Default::default() }),
                None => anyhow::bail!("不認得的方法 {o}（可用：pca-all, pca-robust, pca-teeth, pca-teeth-d<mm>）"),
            },
        }
    }
    fn name(&self) -> &str {
        &self.name
    }
    fn run(&self, obj: &lobj::LabeledObject, rig: &Rigid, jaw: Jaw) -> Result<Frame, String> {
        let o = transformed(obj, rig, self.keep_labels);
        normalize_opts(&o, Some(jaw), self.opts).map(|p| rig.frame_back(&Frame::from(&p)))
    }
}

/// 一列結果
#[derive(Debug, Clone)]
struct Row {
    path: String,
    top: String,
    jaw: String,
    /// 裁切種類（`full` = 不裁）
    crop: String,
    /// 裁切後保留的牙數
    crop_teeth: usize,
    method: String,
    trial: usize,
    /// "ok" | "error" | "gt_skip" | "crop_skip" | "no_pred"
    status: &'static str,
    err: Option<Errors>,
    ms: f64,
    msg: String,
}

/// 外部預測：path → Frame
fn load_pred(csv: &Path) -> anyhow::Result<HashMap<String, Frame>> {
    let text = std::fs::read_to_string(csv)?;
    let text = text.trim_start_matches('\u{FEFF}');
    let mut lines = text.lines();
    let head: Vec<&str> = lines.next().unwrap_or("").split(',').map(str::trim).collect();
    let col = |n: &str| head.iter().position(|h| *h == n).ok_or_else(|| anyhow::anyhow!("{} 缺少欄位 {n}", csv.display()));
    let ip = col("path")?;
    let names = ["ox", "oy", "oz", "xx", "xy", "xz", "yx", "yy", "yz", "zx", "zy", "zz"];
    let ix: Vec<usize> = names.iter().map(|n| col(n)).collect::<Result<_, _>>()?;
    let mut out = HashMap::new();
    for line in lines {
        // path 可能有逗號（被引號包住）：只處理最簡單的引號情況
        let cells = split_csv(line);
        let Some(p) = cells.get(ip) else { continue };
        let v: Option<Vec<f64>> = ix.iter().map(|&i| cells.get(i).and_then(|c| c.trim().parse().ok())).collect();
        let Some(v) = v else { continue }; // 該列失敗（error）就略過，評估時記為 no_pred
        out.insert(p.replace('\\', "/"), Frame { origin: [v[0], v[1], v[2]], x: [v[3], v[4], v[5]], y: [v[6], v[7], v[8]], z: [v[9], v[10], v[11]] });
    }
    Ok(out)
}
fn split_csv(line: &str) -> Vec<String> {
    let mut out = vec![String::new()];
    let mut q = false;
    let mut chars = line.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '"' if q && chars.peek() == Some(&'"') => {
                chars.next();
                out.last_mut().unwrap().push('"');
            }
            '"' => q = !q,
            ',' if !q => out.push(String::new()),
            c => out.last_mut().unwrap().push(c),
        }
    }
    out
}

pub struct Opts {
    pub methods: Vec<String>,
    pub preds: Vec<std::path::PathBuf>,
    pub rot: usize,
    pub seed: u64,
    pub tol_deg: f64,
    /// 裁切種類（預設只有 `full`）
    pub crops: Vec<Kind>,
    /// 裁切時保留的牙齦（測地距離 mm）
    pub gum_mm: f64,
    /// 只評估這些檔（相對路徑清單，一行一個；例如 AI 的驗證集）
    pub subset: Option<std::path::PathBuf>,
    /// 輸出資料夾（預設 = 評估的資料夾）
    pub out: Option<std::path::PathBuf>,
}

/// GT 檢查：有牙齒 label、label 左右 ok、U 形擬合不警告。Err = (jaw, 原因)
pub(crate) fn gt_check(obj: &lobj::LabeledObject, f: &Path) -> Result<Pose, (String, String)> {
    let gt = normalize(obj, Jaw::guess_from_path(f), true).map_err(|m| ("?".to_string(), format!("GT 失敗：{m}")))?;
    let jaw_s = if gt.jaw == Jaw::Upper { "upper" } else { "lower" }.to_string();
    if gt.used != "teeth" {
        return Err((jaw_s, "沒有牙齒 label".into()));
    }
    let v = verdict(gt.lr_deg);
    if v != "ok" {
        return Err((jaw_s, format!("label 左右檢查 {v}")));
    }
    if gt.fit_ratio > 0.7 {
        return Err((jaw_s, format!("U 形擬合不確定 fit_ratio={:.3}", gt.fit_ratio)));
    }
    Ok(gt)
}

fn eval_file(dir: &Path, f: &Path, methods: &[Method], preds: &[(String, HashMap<String, Frame>)], o: &Opts) -> Vec<Row> {
    let rel = f.strip_prefix(dir).unwrap_or(f);
    let path = rel.to_string_lossy().replace('\\', "/");
    let top = rel.components().next().filter(|_| rel.components().count() > 1).map(|c| c.as_os_str().to_string_lossy().into_owned()).unwrap_or_default();
    let names: Vec<String> = methods.iter().map(|m| m.name().to_string()).chain(preds.iter().map(|(n, _)| n.clone())).collect();
    let blank = |jaw: &str, crop: String, status: &'static str, msg: &str| -> Vec<Row> {
        names
            .iter()
            .map(|m| Row { path: path.clone(), top: top.clone(), jaw: jaw.into(), crop: crop.clone(), crop_teeth: 0, method: m.clone(), trial: 0, status, err: None, ms: 0.0, msg: msg.into() })
            .collect()
    };
    let all = |jaw: &str, status: &'static str, msg: &str| -> Vec<Row> { o.crops.iter().flat_map(|k| blank(jaw, k.name(), status, msg)).collect() };
    let obj = match lobj::load(f, Jaw::guess_from_path(f)) {
        Ok(x) => x,
        Err(e) => return all("?", "gt_skip", &format!("讀檔失敗：{e}")),
    };
    let gt = match gt_check(&obj, f) {
        Ok(p) => p,
        Err((jaw, m)) => return all(&jaw, "gt_skip", &m),
    };
    let jaw = gt.jaw;
    let jaw_s = if jaw == Jaw::Upper { "upper" } else { "lower" };
    // 局部掃描的 GT = 整個牙弓的 GT（座標不動）
    let gt = Frame::from(&gt);
    let mut rows = Vec::new();
    for &kind in &o.crops {
        let kname = kind.name();
        // 預測 csv 的 key：full 用 path，裁切用 path#種類
        let key = if kind == Kind::Full { path.clone() } else { format!("{path}#{kname}") };
        let row = |method: &str, trial: usize, teeth: usize, r: Result<Frame, String>, ms: f64| {
            let (status, err, msg) = match r {
                Ok(p) => ("ok", Some(compare(&p, &gt)), String::new()),
                Err(m) => ("error", None, m),
            };
            Row { path: path.clone(), top: top.clone(), jaw: jaw_s.into(), crop: kname.clone(), crop_teeth: teeth, method: method.into(), trial, status, err, ms, msg }
        };
        // 隨機裁切每個 trial 換一段牙；固定種類每個 trial 同一段
        let mut cache: Option<(lobj::LabeledObject, usize)> = None;
        let mut skipped = false;
        for trial in 0..=o.rot {
            if trial == 0 || kind.is_random() {
                let mut rng = crop::crop_rng(&path, kind, trial, o.seed);
                match crop::make(&obj, kind, o.gum_mm, &mut rng) {
                    Ok((c, keep)) => cache = Some((c.unwrap_or_else(|| obj.clone()), keep.len())),
                    Err(m) => {
                        if trial == 0 {
                            rows.extend(blank(jaw_s, kname.clone(), "crop_skip", &m));
                            skipped = true;
                            break;
                        }
                        continue;
                    }
                }
            }
            let (cobj, nt) = cache.as_ref().unwrap();
            let rig = trial_rigid(&key, trial, o.seed);
            for m in methods {
                let t0 = Instant::now();
                let r = m.run(cobj, &rig, jaw);
                rows.push(row(m.name(), trial, *nt, r, t0.elapsed().as_secs_f64() * 1000.0));
            }
        }
        if skipped {
            continue;
        }
        let nt = cache.as_ref().map(|c| c.1).unwrap_or(0);
        for (name, map) in preds {
            match map.get(&key) {
                Some(p) => rows.push(row(name, 0, nt, Ok(*p), 0.0)),
                None => rows.push(Row {
                    path: path.clone(),
                    top: top.clone(),
                    jaw: jaw_s.into(),
                    crop: kname.clone(),
                    crop_teeth: nt,
                    method: name.clone(),
                    trial: 0,
                    status: "no_pred",
                    err: None,
                    ms: 0.0,
                    msg: "預測 csv 沒有這個檔".into(),
                }),
            }
        }
    }
    rows
}

fn pct(xs: &mut [f64], p: f64) -> f64 {
    if xs.is_empty() {
        return f64::NAN;
    }
    xs.sort_by(f64::total_cmp);
    let i = ((xs.len() - 1) as f64 * p).round() as usize;
    xs[i]
}

/// 一組（方法 × 資料夾 × 顎）的統計
#[derive(Default)]
struct Agg {
    n: usize,
    gt_skip: usize,
    crop_skip: usize,
    errors: usize,
    pass: usize,
    up_flip: usize,
    fwd_flip: usize,
    up: Vec<f64>,
    fwd: Vec<f64>,
    rot: Vec<f64>,
    t: Vec<f64>,
}
impl Agg {
    fn add(&mut self, r: &Row, tol: f64) {
        match r.status {
            "gt_skip" => self.gt_skip += 1,
            "crop_skip" => self.crop_skip += 1,
            "ok" => {
                let e = r.err.unwrap();
                self.n += 1;
                self.pass += (e.rot_deg < tol) as usize;
                self.up_flip += (e.up_deg > 90.0) as usize;
                self.fwd_flip += (e.fwd_deg > 90.0) as usize;
                self.up.push(e.up_deg);
                self.fwd.push(e.fwd_deg);
                self.rot.push(e.rot_deg);
                self.t.push(e.t_mm());
            }
            _ => {
                self.n += 1; // 方法失敗或沒有預測：算進分母，不算通過
                self.errors += 1;
            }
        }
    }
    fn cells(&mut self) -> Vec<String> {
        let p = |k: usize, n: usize| if n == 0 { String::new() } else { format!("{:.2}", 100.0 * k as f64 / n as f64) };
        let f = |x: f64| if x.is_nan() { String::new() } else { format!("{x:.2}") };
        let n = self.n;
        vec![
            n.to_string(),
            self.gt_skip.to_string(),
            self.crop_skip.to_string(),
            self.errors.to_string(),
            p(self.pass, n),
            p(self.up_flip, n),
            p(self.fwd_flip, n),
            f(pct(&mut self.up, 0.5)),
            f(pct(&mut self.up, 0.9)),
            f(pct(&mut self.fwd, 0.5)),
            f(pct(&mut self.fwd, 0.9)),
            f(pct(&mut self.rot, 0.5)),
            f(pct(&mut self.rot, 0.9)),
            f(pct(&mut self.rot, 1.0)),
            f(pct(&mut self.t, 0.5)),
            f(pct(&mut self.t, 0.9)),
        ]
    }
}

pub fn run(dir: &Path, o: Opts) -> anyhow::Result<()> {
    let methods: Vec<Method> = o.methods.iter().filter(|s| !s.trim().is_empty()).map(|s| Method::parse(s)).collect::<Result<_, _>>()?;
    let mut preds = Vec::new();
    for p in &o.preds {
        let name = format!("pred:{}", p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default());
        preds.push((name, load_pred(p)?));
    }
    if methods.is_empty() && preds.is_empty() {
        anyhow::bail!("沒有要評估的方法（--methods 或 --pred）");
    }
    let mut files = Vec::new();
    collect(dir, &mut files)?;
    if let Some(sub) = &o.subset {
        let text = std::fs::read_to_string(sub)?;
        let keep: std::collections::HashSet<String> = text.trim_start_matches('\u{FEFF}').lines().map(|l| l.trim().replace('\\', "/")).filter(|l| !l.is_empty()).collect();
        files.retain(|f| keep.contains(&f.strip_prefix(dir).unwrap_or(f).to_string_lossy().replace('\\', "/")));
        println!("--subset {}：{} 個檔在清單中（清單 {} 行）", sub.display(), files.len(), keep.len());
    }
    let n = files.len();
    println!(
        "{n} 個 .lobj2；方法：{}；裁切：{}（牙齦 {} mm）；每檔 trial 0（原姿態）+ {} 個隨機旋轉（seed {}）；pass = rot_deg < {}°",
        methods.iter().map(|m| m.name().to_string()).chain(preds.iter().map(|(n, _)| n.clone())).collect::<Vec<_>>().join(", "),
        o.crops.iter().map(|k| k.name()).collect::<Vec<_>>().join(", "),
        o.gum_mm,
        o.rot,
        o.seed,
        o.tol_deg
    );
    let t0 = Instant::now();
    let next = AtomicUsize::new(0);
    let done = AtomicUsize::new(0);
    let results: Mutex<Vec<Vec<Row>>> = Mutex::new(vec![Vec::new(); n]);
    let threads = std::thread::available_parallelism().map(|x| x.get()).unwrap_or(4).min(16);
    std::thread::scope(|s| {
        for _ in 0..threads {
            s.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= n {
                    break;
                }
                let r = eval_file(dir, &files[i], &methods, &preds, &o);
                results.lock().unwrap()[i] = r;
                let d = done.fetch_add(1, Ordering::Relaxed) + 1;
                if d % 200 == 0 || d == n {
                    println!("  {d}/{n}（{:.0} 秒）", t0.elapsed().as_secs_f64());
                }
            });
        }
    });
    let rows: Vec<Row> = results.into_inner().unwrap().into_iter().flatten().collect();

    // 每列
    let mut text = String::from("\u{FEFF}");
    text.push_str(ROW_HEADER);
    text.push_str("\r\n");
    let f2 = |x: f64| format!("{x:.3}");
    for r in &rows {
        let mut c = vec![r.path.clone(), r.top.clone(), r.jaw.clone(), r.crop.clone(), r.crop_teeth.to_string(), r.method.clone(), r.trial.to_string(), r.status.into()];
        match &r.err {
            Some(e) => {
                c.push(if e.rot_deg < o.tol_deg { "1" } else { "0" }.into());
                c.push(e.flip().into());
                for x in [e.up_deg, e.fwd_deg, e.up_axis_deg, e.fwd_axis_deg, e.rot_deg, e.d[0], e.d[1], e.d[2], e.t_mm()] {
                    c.push(f2(x));
                }
            }
            None => c.extend(std::iter::repeat_n(String::new(), 11)),
        }
        c.push(format!("{:.2}", r.ms));
        c.push(r.msg.clone());
        text.push_str(&c.iter().map(|s| csv_cell(s)).collect::<Vec<_>>().join(","));
        text.push_str("\r\n");
    }
    let out_dir = o.out.clone().unwrap_or_else(|| dir.to_path_buf());
    std::fs::create_dir_all(&out_dir)?;
    let out_rows = out_dir.join(ROWS_CSV);
    std::fs::File::create(&out_rows)?.write_all(text.as_bytes())?;

    // 統計：gt_skip 每個檔每個方法只算一次（只有 trial 0 那列）
    let mut agg: BTreeMap<(String, String, String, String), Agg> = BTreeMap::new();
    let crop_order = |c: &str| o.crops.iter().position(|k| k.name() == c).unwrap_or(usize::MAX);
    for r in &rows {
        let (m, c) = (r.method.clone(), format!("{:03}{}", crop_order(&r.crop), r.crop)); // 依 --crops 順序排
        for key in [(m.clone(), c.clone(), r.top.clone(), r.jaw.clone()), (m.clone(), c.clone(), "*".into(), r.jaw.clone()), (m.clone(), c.clone(), "*".into(), "*".into())] {
            agg.entry(key).or_default().add(r, o.tol_deg);
        }
    }
    let mut text = String::from("\u{FEFF}");
    text.push_str(SUM_HEADER);
    text.push_str("\r\n");
    let mut summary_print = Vec::new();
    for ((m, crop, top, jaw), a) in agg.iter_mut() {
        let crop = &crop[3..];
        let cells = a.cells();
        if top == "*" {
            summary_print.push((m.clone(), crop.to_string(), jaw.clone(), cells.clone()));
        }
        let mut c = vec![m.clone(), crop.to_string(), top.clone(), jaw.clone()];
        c.extend(cells);
        text.push_str(&c.iter().map(|s| csv_cell(s)).collect::<Vec<_>>().join(","));
        text.push_str("\r\n");
    }
    let out_sum = out_dir.join(SUMMARY_CSV);
    std::fs::File::create(&out_sum)?.write_all(text.as_bytes())?;

    println!("\n{:<16} {:<7} {:<6} {:>6} {:>5} {:>5} {:>5} {:>7} {:>7} {:>7} {:>8} {:>8} {:>8} {:>7}", "方法", "裁切", "jaw", "n", "略過", "牙少", "失敗", "pass%", "up翻%", "fwd翻%", "rot中位", "rot p90", "rot max", "t中位");
    for (m, crop, jaw, c) in &summary_print {
        println!("{:<16} {:<7} {:<6} {:>6} {:>5} {:>5} {:>5} {:>7} {:>7} {:>7} {:>8} {:>8} {:>8} {:>7}", m, crop, jaw, c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[11], c[12], c[13], c[14]);
    }
    println!("\n（略過 = GT 不可靠；牙少 = 裁切後少於 2 顆牙；rot 單位度、t 單位 mm）");
    println!("已寫入 {} 與 {}（{:.1} 秒）", out_rows.display(), out_sum.display(), t0.elapsed().as_secs_f64());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn is_rotation(r: &[V3; 3]) -> bool {
        for i in 0..3 {
            for j in 0..3 {
                let d = dot(r[i], r[j]);
                if (d - if i == j { 1.0 } else { 0.0 }).abs() > 1e-9 {
                    return false;
                }
            }
        }
        let det = dot(r[0], [r[1][1] * r[2][2] - r[1][2] * r[2][1], r[1][2] * r[2][0] - r[1][0] * r[2][2], r[1][0] * r[2][1] - r[1][1] * r[2][0]]);
        (det - 1.0).abs() < 1e-9
    }

    #[test]
    fn trial_rigid_is_deterministic_rotation() {
        assert!(is_rotation(&trial_rigid("a/b.lobj2", 0, 1).r));
        for t in 1..20 {
            let a = trial_rigid("a/b.lobj2", t, 7);
            assert!(is_rotation(&a.r));
            let b = trial_rigid("a/b.lobj2", t, 7);
            assert_eq!(a.r, b.r);
            assert_eq!(a.t, b.t);
        }
        assert_ne!(trial_rigid("a/b.lobj2", 1, 7).r, trial_rigid("a/c.lobj2", 1, 7).r);
        assert_ne!(trial_rigid("a/b.lobj2", 1, 7).r, trial_rigid("a/b.lobj2", 1, 8).r);
    }

    #[test]
    fn frame_back_inverts_rigid() {
        let rig = trial_rigid("x", 3, 0);
        let gt = Frame { x: [1.0, 0.0, 0.0], y: [0.0, 1.0, 0.0], z: [0.0, 0.0, 1.0], origin: [1.0, 2.0, 3.0] };
        let moved = Frame { x: mul(&rig.r, gt.x), y: mul(&rig.r, gt.y), z: mul(&rig.r, gt.z), origin: rig.apply(gt.origin) };
        let e = compare(&rig.frame_back(&moved), &gt);
        assert!(e.rot_deg < 1e-6 && e.t_mm() < 1e-9, "{e:?}");
    }

    #[test]
    fn compare_detects_flips() {
        let gt = Frame { x: [1.0, 0.0, 0.0], y: [0.0, 1.0, 0.0], z: [0.0, 0.0, 1.0], origin: [0.0; 3] };
        // 前後選反：繞 z 轉 180°
        let p = Frame { x: [-1.0, 0.0, 0.0], y: [0.0, -1.0, 0.0], z: [0.0, 0.0, 1.0], origin: [0.0, 1.0, 0.0] };
        let e = compare(&p, &gt);
        assert_eq!(e.flip(), "fwd");
        assert!((e.rot_deg - 180.0).abs() < 1e-6 && e.fwd_axis_deg < 1e-6 && e.up_deg < 1e-6);
        assert!((e.d[1] - 1.0).abs() < 1e-12);
        // 上下選反：繞 y 轉 180°
        let p = Frame { x: [-1.0, 0.0, 0.0], y: [0.0, 1.0, 0.0], z: [0.0, 0.0, -1.0], origin: [0.0; 3] };
        assert_eq!(compare(&p, &gt).flip(), "up");
        // 繞 z 小角度 5°
        let (c, s) = (5f64.to_radians().cos(), 5f64.to_radians().sin());
        let p = Frame { x: [c, s, 0.0], y: [-s, c, 0.0], z: [0.0, 0.0, 1.0], origin: [0.0; 3] };
        let e = compare(&p, &gt);
        assert!((e.rot_deg - 5.0).abs() < 1e-6 && (e.fwd_deg - 5.0).abs() < 1e-6 && e.up_deg < 1e-6 && e.flip().is_empty());
    }

    #[test]
    fn split_csv_quotes() {
        assert_eq!(split_csv(r#"a,"b,c","d""e",f"#), vec!["a", "b,c", "d\"e", "f"]);
    }

    #[test]
    fn pct_basic() {
        let mut v = vec![3.0, 1.0, 2.0, 5.0, 4.0];
        assert_eq!(pct(&mut v, 0.5), 3.0);
        assert_eq!(pct(&mut v, 1.0), 5.0);
        assert!(pct(&mut [], 0.5).is_nan());
    }
}
