//! 姿態正規化第 7 步（Rust 版）：不需要 Python / PyTorch 的 AI 推論。
//!
//! 流程同 `pose-ai/infer.py`（第 6 步 hybrid）：
//! 1. 面積加權採樣 4096 點。
//! 2. TTA K 次：隨機取 2048 點 + 隨機旋轉，丟進內嵌的 ONNX 模型（`assets/pose.onnx`，由 `pose-ai/export_onnx.py` 匯出，
//!    tract 純 Rust 執行）→ 6D 旋轉 + 原點 + 每點牙齒機率；K 次用多執行緒平行。
//! 3. chordal 平均旋轉（SVD 投影），分散度 = 與平均旋轉的最大夾角（信心指標）。
//! 4. 全口 / 局部：TTA 原點與「預測牙齒點重心」距離 < 6 mm 視為全口。
//!    全口：把牙齒機率傳到網格頂點（最近採樣點），三頂點都在遮罩內的三角形做面積加權 PCA（軸的正負號由 TTA 決定）；
//!    局部：直接用 TTA。
//!
//! 隨機數與 Python 不同（自己的 SplitMix64），所以逐筆結果不會和 `infer.py` 完全相同，統計上一致。

use std::path::Path;
use std::sync::{Arc, OnceLock};

use serde_json::{Value, json};
use tract_onnx::prelude::*;

use crate::pose::{V3, eig_sym3, is_upper_q, tooth, wpca};

const ONNX: &[u8] = include_bytes!("../assets/pose.onnx");
const SCALE: f64 = 20.0;
const NPTS: usize = 2048;
const NSAMP: usize = 4096;
pub const FORMAT: &str = "lobj-pose/1";
/// 驗證集 TTA 分散度 p95：以上的樣本通過率只有 48%
pub const LOW_CONF_DEG: f64 = 12.4;

#[derive(Debug, Clone)]
pub struct Opts {
    pub k: usize,
    pub seed: u64,
    pub mask_thr: f32,
    pub full_mm: f64,
    /// 沒有 label、檔名也看不出來時使用
    pub jaw: Option<bool>, // Some(true) = 上顎
}
impl Default for Opts {
    fn default() -> Self {
        Opts { k: 16, seed: 0, mask_thr: 0.5, full_mm: 6.0, jaw: None }
    }
}

// ---------- 小工具 ----------

type M3 = [[f64; 3]; 3];

fn sub(a: V3, b: V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: V3, b: V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn norm(a: V3) -> f64 {
    dot(a, a).sqrt()
}
fn unit(a: V3) -> V3 {
    let n = norm(a).max(1e-12);
    [a[0] / n, a[1] / n, a[2] / n]
}
fn mat_mul(a: &M3, b: &M3) -> M3 {
    let mut r = [[0.0; 3]; 3];
    for i in 0..3 {
        for j in 0..3 {
            r[i][j] = (0..3).map(|k| a[i][k] * b[k][j]).sum();
        }
    }
    r
}
fn det3(m: &M3) -> f64 {
    dot(m[0], cross(m[1], m[2]))
}

/// 3×3 投影到最近的旋轉（polar；用 M^T M 的特徵分解，不需要 SVD）。特徵值升冪：最小的在最前面。
fn proj_so3(m: &M3) -> M3 {
    let mut mtm = [[0.0; 3]; 3];
    for i in 0..3 {
        for j in 0..3 {
            mtm[i][j] = (0..3).map(|k| m[k][i] * m[k][j]).sum();
        }
    }
    let (vals, vecs) = eig_sym3(mtm); // vecs[i] = 第 i 個特徵向量
    let d = if det3(m) < 0.0 { -1.0 } else { 1.0 };
    // R = M · V · diag(s^-1 · D) · V^T，D 把最小奇異值那一軸乘 d
    let mut inner = [[0.0; 3]; 3];
    for (i, vv) in vecs.iter().enumerate() {
        let s = vals[i].max(1e-18).sqrt();
        let f = if i == 0 { d } else { 1.0 } / s;
        for a in 0..3 {
            for b in 0..3 {
                inner[a][b] += f * vv[a] * vv[b];
            }
        }
    }
    mat_mul(m, &inner)
}

/// 兩組軸（列 = x, y, z）之間的旋轉角（度）
fn rot_angle(a: &M3, b: &M3) -> f64 {
    let tr: f64 = (0..3).map(|i| dot(a[i], b[i])).sum();
    ((tr - 1.0) / 2.0).clamp(-1.0, 1.0).acos().to_degrees()
}

struct Rng(u64);
impl Rng {
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    fn f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }
    fn below(&mut self, n: usize) -> usize {
        ((self.f64() * n as f64) as usize).min(n - 1)
    }
    fn normal(&mut self) -> f64 {
        let (u1, u2) = (self.f64().max(1e-300), self.f64());
        (-2.0 * u1.ln()).sqrt() * (std::f64::consts::TAU * u2).cos()
    }
    /// 均勻 SO(3)：Gaussian 四元數
    fn rot(&mut self) -> M3 {
        let q = [self.normal(), self.normal(), self.normal(), self.normal()];
        let n = q.iter().map(|x| x * x).sum::<f64>().sqrt().max(1e-12);
        let (w, x, y, z) = (q[0] / n, q[1] / n, q[2] / n, q[3] / n);
        [
            [1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y - z * w), 2.0 * (x * z + y * w)],
            [2.0 * (x * y + z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z - x * w)],
            [2.0 * (x * z - y * w), 2.0 * (y * z + x * w), 1.0 - 2.0 * (x * x + y * y)],
        ]
    }
}

// ---------- 模型 ----------

type Plan = dyn Runnable;

#[cfg(feature = "cuda")]
extern crate tract_cuda;

/// 以 tract runtime 準備模型。環境變數 `LOBJ_TRACT_RUNTIME`：`default`（CPU，預設）或 `cuda`（需 `--features cuda`）。
pub fn prepare(m: TypedModel) -> TractResult<Arc<dyn Runnable>> {
    let name = std::env::var("LOBJ_TRACT_RUNTIME").unwrap_or_else(|_| "default".into());
    let rt = runtime_for_name(&name)?.ok_or_else(|| anyhow::anyhow!("找不到 tract runtime「{name}」（cuda 需要 --features cuda 且找得到 CUDA 13 函式庫）"))?;
    Ok(Arc::from(rt.prepare(m)?))
}

fn model() -> Result<&'static Arc<Plan>, String> {
    static M: OnceLock<Result<Arc<Plan>, String>> = OnceLock::new();
    M.get_or_init(|| {
        (|| -> TractResult<Arc<Plan>> {
            let m = tract_onnx::onnx()
                .model_for_read(&mut &ONNX[..])?
                .with_input_fact(0, f32::fact([1, 6, NPTS]).into())?
                .with_input_fact(1, f32::fact([1, 2]).into())?
                .into_typed()?;
            prepare(m)
        })()
        .map_err(|e| format!("載入 AI 模型失敗：{e}"))
    })
    .as_ref()
    .map_err(|e| e.clone())
}

pub fn model_sha() -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(ONNX).iter().take(6).map(|b| format!("{b:02x}")).collect()
}

// ---------- 取樣 ----------

/// 面積加權均勻取樣：回傳 (點, 面法向量)
fn sample_surface(v: &[[f32; 3]], tri: &[[u32; 3]], n: usize, rng: &mut Rng) -> Result<(Vec<V3>, Vec<V3>), String> {
    let p = |i: u32| -> V3 {
        let a = v[i as usize];
        [a[0] as f64, a[1] as f64, a[2] as f64]
    };
    let mut cum = Vec::with_capacity(tri.len());
    let mut tot = 0.0;
    for t in tri {
        let (a, b, c) = (p(t[0]), p(t[1]), p(t[2]));
        tot += norm(cross(sub(b, a), sub(c, a)));
        cum.push(tot);
    }
    if tot <= 0.0 {
        return Err("三角形面積為 0".into());
    }
    let (mut pts, mut nrm) = (Vec::with_capacity(n), Vec::with_capacity(n));
    for _ in 0..n {
        let r = rng.f64() * tot;
        let f = cum.partition_point(|&c| c <= r).min(tri.len() - 1);
        let t = tri[f];
        let (a, b, c) = (p(t[0]), p(t[1]), p(t[2]));
        let (r1, r2) = (rng.f64(), rng.f64());
        let s = r1.sqrt();
        let w = [1.0 - s, s * (1.0 - r2), s * r2];
        pts.push([0, 1, 2].map(|k| w[0] * a[k] + w[1] * b[k] + w[2] * c[k]));
        nrm.push(unit(cross(sub(b, a), sub(c, a))));
    }
    Ok((pts, nrm))
}

// ---------- TTA ----------

struct Tta {
    ax: Vec<M3>,
    org: Vec<V3>,
    /// 每個取樣點的平均牙齒機率；沒被推論到 = −1
    prob: Vec<f32>,
}

fn run_tta(pts: &[V3], nrm: &[V3], upper: bool, opts: &Opts) -> Result<Tta, String> {
    let m = model()?.clone();
    let mut rng = Rng(opts.seed ^ 0xA5A5_1234_5678_9ABC);
    // 先把 K 組輸入備好（取點、置中、隨機旋轉）
    struct Job {
        sel: Vec<usize>,
        rr: M3,
        c: V3,
        x: Vec<f32>,
    }
    let mut jobs = Vec::with_capacity(opts.k);
    for _ in 0..opts.k {
        let mut idx: Vec<usize> = (0..NSAMP).collect();
        for i in 0..NPTS {
            let j = i + rng.below(NSAMP - i);
            idx.swap(i, j);
        }
        let sel = idx[..NPTS].to_vec();
        let mut c = [0.0; 3];
        for &i in &sel {
            for k in 0..3 {
                c[k] += pts[i][k] / NPTS as f64;
            }
        }
        let rr = rng.rot();
        let mut x = vec![0f32; 6 * NPTS];
        for (n, &i) in sel.iter().enumerate() {
            let d = sub(pts[i], c);
            for r in 0..3 {
                x[r * NPTS + n] = (dot(rr[r], d) / SCALE) as f32;
                x[(3 + r) * NPTS + n] = dot(rr[r], nrm[i]) as f32;
            }
        }
        jobs.push(Job { sel, rr, c, x });
    }
    let jaw = if upper { [0f32, 1.0] } else { [1f32, 0.0] };
    let nthreads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(1, opts.k.max(1));
    let outs: Vec<Result<(Vec<f32>, Vec<f32>), String>> = std::thread::scope(|s| {
        let hs: Vec<_> = (0..nthreads)
            .map(|t| {
                let (m, jobs) = (&m, &jobs);
                s.spawn(move || {
                    (t..jobs.len())
                        .step_by(nthreads)
                        .map(|i| {
                            let go = || -> TractResult<(Vec<f32>, Vec<f32>)> {
                                let x = tract_ndarray::Array3::from_shape_vec((1, 6, NPTS), jobs[i].x.clone())?;
                                let j = tract_ndarray::Array2::from_shape_vec((1, 2), jaw.to_vec())?;
                                let r = m.run(tvec!(x.into_tensor().into(), j.into_tensor().into()))?;
                                Ok((r[0].to_plain_array_view::<f32>()?.iter().copied().collect(), r[1].to_plain_array_view::<f32>()?.iter().copied().collect()))
                            };
                            (i, go().map_err(|e| format!("AI 推論失敗：{e}")))
                        })
                        .collect::<Vec<_>>()
                })
            })
            .collect();
        let mut all: Vec<(usize, Result<(Vec<f32>, Vec<f32>), String>)> = hs.into_iter().flat_map(|h| h.join().unwrap()).collect();
        all.sort_by_key(|(i, _)| *i);
        all.into_iter().map(|(_, r)| r).collect()
    });
    let (mut ax, mut org) = (Vec::new(), Vec::new());
    let (mut acc, mut cnt) = (vec![0f32; NSAMP], vec![0f32; NSAMP]);
    for (job, o) in jobs.iter().zip(outs) {
        let (out, seg) = o?;
        let o6: Vec<f64> = out.iter().map(|&v| v as f64).collect();
        // rot6d：z 優先，y 對 z 正交化，x = y × z（輸入座標，列 = 軸）
        let z = unit([o6[3], o6[4], o6[5]]);
        let y0 = [o6[0], o6[1], o6[2]];
        let y = unit(sub(y0, [z[0] * dot(y0, z), z[1] * dot(y0, z), z[2] * dot(y0, z)]));
        let x = cross(y, z);
        let r_in = [x, y, z];
        ax.push(mat_mul(&r_in, &job.rr)); // 軸（原座標）= R · rr
        let t = [o6[6] * SCALE, o6[7] * SCALE, o6[8] * SCALE];
        org.push([0, 1, 2].map(|j| (0..3).map(|i| t[i] * job.rr[i][j]).sum::<f64>() + job.c[j])); // t · rr + c
        for (n, &i) in job.sel.iter().enumerate() {
            acc[i] += 1.0 / (1.0 + (-seg[n]).exp());
            cnt[i] += 1.0;
        }
    }
    let prob = acc.iter().zip(&cnt).map(|(a, c)| if *c > 0.0 { a / c } else { -1.0 }).collect();
    Ok(Tta { ax, org, prob })
}

/// K 次推論 → (chordal 平均旋轉, 平均原點, 與平均旋轉的最大夾角)
fn tta_mean(ax: &[M3], org: &[V3]) -> (M3, V3, f64) {
    let mut s = [[0.0; 3]; 3];
    for a in ax {
        for i in 0..3 {
            for j in 0..3 {
                s[i][j] += a[i][j];
            }
        }
    }
    let m = proj_so3(&s);
    let spread = ax.iter().map(|a| rot_angle(a, &m)).fold(0.0, f64::max);
    let mut o = [0.0; 3];
    for p in org {
        for k in 0..3 {
            o[k] += p[k] / org.len() as f64;
        }
    }
    (m, o, spread)
}

/// 由 PCA 的特徵向量（升冪）與 AI 的參考軸決定正負號 / 前後軸 → (軸, 原點)
fn frame_from_pca(vecs: &[V3; 3], o: V3, ai: &M3) -> (M3, V3) {
    let z0 = vecs[0];
    let z = if dot(z0, ai[2]) >= 0.0 { z0 } else { [-z0[0], -z0[1], -z0[2]] };
    let e = if dot(vecs[1], ai[1]).abs() >= dot(vecs[2], ai[1]).abs() { vecs[1] } else { vecs[2] };
    let y = if dot(e, ai[1]) >= 0.0 { e } else { [-e[0], -e[1], -e[2]] };
    ([cross(y, z), y, z], o)
}

/// 取樣點層級的牙齒遮罩 PCA（等權）
fn pca_points(p: &[V3], ai: &M3) -> Option<(M3, V3)> {
    if p.len() < 30 {
        return None;
    }
    let tc: Vec<(V3, f64)> = p.iter().map(|&q| (q, 1.0)).collect();
    let (o, _, vecs) = wpca(&tc, &vec![true; tc.len()])?;
    Some(frame_from_pca(&vecs, o, ai))
}

/// 每個頂點取最近採樣點的牙齒機率（只用有被推論到的採樣點），多執行緒暴力搜尋
fn vertex_mask(v: &[[f32; 3]], pts: &[V3], prob: &[f32], thr: f32) -> Vec<bool> {
    let (sp, spr): (Vec<[f32; 3]>, Vec<f32>) = pts.iter().zip(prob).filter(|(_, p)| **p >= 0.0).map(|(q, p)| ([q[0] as f32, q[1] as f32, q[2] as f32], *p)).unzip();
    let nt = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).max(1);
    let chunk = v.len().div_ceil(nt).max(1);
    let mut out = vec![false; v.len()];
    std::thread::scope(|s| {
        for (vc, oc) in v.chunks(chunk).zip(out.chunks_mut(chunk)) {
            let (sp, spr) = (&sp, &spr);
            s.spawn(move || {
                for (q, o) in vc.iter().zip(oc.iter_mut()) {
                    let mut best = (f32::INFINITY, 0usize);
                    for (i, c) in sp.iter().enumerate() {
                        let d = (q[0] - c[0]).powi(2) + (q[1] - c[1]).powi(2) + (q[2] - c[2]).powi(2);
                        if d < best.0 {
                            best = (d, i);
                        }
                    }
                    *o = spr[best.1] > thr;
                }
            });
        }
    });
    out
}

/// 三個頂點都在遮罩內的三角形 → 面積加權 PCA（三角形重心）
fn mesh_pca(v: &[[f32; 3]], tri: &[[u32; 3]], vmask: &[bool], ai: &M3) -> Option<(M3, V3)> {
    let p = |i: u32| -> V3 {
        let a = v[i as usize];
        [a[0] as f64, a[1] as f64, a[2] as f64]
    };
    let mut tc = Vec::new();
    for t in tri.iter().filter(|t| t.iter().all(|&i| vmask[i as usize])) {
        let (a, b, c) = (p(t[0]), p(t[1]), p(t[2]));
        let w = norm(cross(sub(b, a), sub(c, a))) * 0.5;
        tc.push(([0, 1, 2].map(|k| (a[k] + b[k] + c[k]) / 3.0), w));
    }
    if tc.len() < 30 {
        return None;
    }
    let (o, _, vecs) = wpca(&tc, &vec![true; tc.len()])?;
    Some(frame_from_pca(&vecs, o, ai))
}

pub fn matrix_of(ax: &M3, o: V3) -> [f64; 16] {
    let mut m = [0.0; 16];
    for row in 0..3 {
        for col in 0..3 {
            m[col * 4 + row] = ax[row][col];
        }
        m[12 + row] = -dot(ax[row], o);
    }
    m[15] = 1.0;
    m
}

// ---------- 上下顎 ----------

pub(crate) fn jaw_of(path: &Path, labels: Option<&[i8]>, arg: Option<bool>) -> Result<(bool, &'static str), String> {
    if let Some(l) = labels {
        let (mut up, mut lo) = (0usize, 0usize);
        for &x in l {
            if let Some((q, _)) = tooth(x as i32) {
                if is_upper_q(q) { up += 1 } else { lo += 1 }
            }
        }
        if up + lo > 0 {
            return Ok((up >= lo, "label"));
        }
    }
    let name = path.file_name().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default();
    let u = ["upper", "maxill", "上顎"].iter().any(|k| name.contains(k));
    let l = ["lower", "mandib", "下顎"].iter().any(|k| name.contains(k));
    match (u, l) {
        (true, false) => return Ok((true, "name")),
        (false, true) => return Ok((false, "name")),
        _ => {}
    }
    arg.map(|j| (j, "arg")).ok_or_else(|| "看不出上 / 下顎（沒有牙齒 label、檔名沒有 upper / lower）：請指定上顎或下顎".to_string())
}

// ---------- 主入口 ----------

/// 對一個網格檔（.lobj2 / .lobj / .stl / .obj / .ply）推論，回傳 sidecar JSON（`review` 為 null）
pub fn run_file(path: &Path, opts: &Opts) -> Result<Value, String> {
    let is_lobj2 = path.extension().is_some_and(|e| e.eq_ignore_ascii_case("lobj2"));
    let hint = lobj::Jaw::guess_from_path(path).or(opts.jaw.map(|u| if u { lobj::Jaw::Upper } else { lobj::Jaw::Lower }));
    let obj = lobj::load(path, hint).map_err(|e| e.to_string())?;
    if obj.triangles.is_empty() {
        return Err("沒有三角形".into());
    }
    let labels = if is_lobj2 { obj.labels.as_deref() } else { None };
    let (upper, jaw_from) = jaw_of(path, labels, opts.jaw)?;

    let mut rng = Rng(opts.seed);
    let (pts, nrm) = sample_surface(&obj.vertices, &obj.triangles, NSAMP, &mut rng)?;
    let tta = run_tta(&pts, &nrm, upper, opts)?;
    let (ax_tta, o_tta, spread) = tta_mean(&tta.ax, &tta.org);

    // 全口 / 局部
    let tooth_pts: Vec<V3> = pts.iter().zip(&tta.prob).filter(|(_, p)| **p > opts.mask_thr).map(|(q, _)| *q).collect();
    let f = pca_points(&tooth_pts, &ax_tta);
    let dist_c = f.as_ref().map(|(_, o)| norm(sub(o_tta, *o)));
    let full = dist_c.is_some_and(|d| d < opts.full_mm);
    let (mut ax, mut o, mut method) = (ax_tta, o_tta, "tta");
    if full {
        let vm = vertex_mask(&obj.vertices, &pts, &tta.prob, opts.mask_thr);
        if let Some((a, p)) = mesh_pca(&obj.vertices, &obj.triangles, &vm, &ax_tta) {
            (ax, o, method) = (a, p, "pca-mesh");
        } else if let Some((a, p)) = f {
            (ax, o, method) = (a, p, "pca");
        }
    }
    let valid = tta.prob.iter().filter(|p| **p >= 0.0).count().max(1);
    let tooth_frac = tta.prob.iter().filter(|p| **p > opts.mask_thr).count() as f64 / valid as f64;
    let r4 = |x: f64| (x * 10000.0).round() / 10000.0;
    Ok(json!({
        "format": FORMAT,
        "matrix": matrix_of(&ax, o).to_vec(),
        "origin": o, "x": ax[0], "y": ax[1], "z": ax[2],
        "jaw": if upper { "upper" } else { "lower" },
        "jaw_from": jaw_from,
        "scan": if full { "full" } else { "partial" },
        "method": method,
        "spread_deg": (spread * 1000.0).round() / 1000.0,
        "low_conf": spread >= LOW_CONF_DEG,
        "dist_c_mm": dist_c.map(|d| (d * 1000.0).round() / 1000.0),
        "tooth_frac": r4(tooth_frac),
        "K": opts.k,
        "model": "v2-2048/pose.onnx",
        "model_sha": model_sha(),
        "engine": "tract",
        "created": crate::pose_ai::now_iso(),
        "review": Value::Null,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn proj_so3_recovers_rotation() {
        let mut rng = Rng(7);
        let r = rng.rot();
        let noisy = [[r[0][0] * 3.0 + 0.01, r[0][1] * 3.0, r[0][2] * 3.0], [r[1][0] * 3.0, r[1][1] * 3.0, r[1][2] * 3.0], [r[2][0] * 3.0, r[2][1] * 3.0, r[2][2] * 3.0]];
        let p = proj_so3(&noisy);
        assert!(rot_angle(&p, &r) < 0.5);
        assert!((det3(&p) - 1.0).abs() < 1e-9);
    }

    #[test]
    fn rng_rot_is_rotation() {
        let mut rng = Rng(1);
        for _ in 0..20 {
            let r = rng.rot();
            assert!((det3(&r) - 1.0).abs() < 1e-9);
            assert!(dot(r[0], r[1]).abs() < 1e-9);
        }
    }

    #[test]
    fn matrix_maps_origin_to_zero() {
        let ax = [[0.0, 1.0, 0.0], [0.0, 0.0, 1.0], [1.0, 0.0, 0.0]];
        let o = [1.0, 2.0, 3.0];
        let m = matrix_of(&ax, o);
        // column-major：第 12..15 欄 = 平移；矩陣 · o = 0
        let p: Vec<f64> = (0..3).map(|r| (0..3).map(|c| m[c * 4 + r] * o[c]).sum::<f64>() + m[12 + r]).collect();
        assert!(p.iter().all(|x| x.abs() < 1e-12));
    }

    #[test]
    fn model_loads_and_runs() {
        // 全零點雲也要能跑完（只檢查流程不 panic、輸出形狀正確）
        let pts: Vec<V3> = (0..NSAMP).map(|i| [(i % 64) as f64 * 0.5, (i / 64) as f64 * 0.5, 0.0]).collect();
        let nrm = vec![[0.0, 0.0, 1.0]; NSAMP];
        let t = run_tta(&pts, &nrm, false, &Opts { k: 2, ..Default::default() }).unwrap();
        assert_eq!((t.ax.len(), t.org.len(), t.prob.len()), (2, 2, NSAMP));
    }
}
