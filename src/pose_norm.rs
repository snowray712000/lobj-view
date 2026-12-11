//! 姿態正規化（IOS-Normalizer）：Federico 2026《RegTeeth》的方法，權重為作者公開的 checkpoint
//! （<https://github.com/AImageLab-zip/IOS-Normalizer>），已用 `pose-ai/export_normalizer_onnx.py` 轉成 ONNX（`assets/normalizer.onnx`），
//! 由 tract 純 Rust 推論。
//!
//! 流程（與官方 `scan_inference.py` 相同）：
//! 1. 頂點置中、除以最大半徑（單位球）。
//! 2. 最遠點取樣（FPS）16384 點（頂點超過 64000 時先隨機取 64000 個候選）。
//! 3. 對取樣點做 PCA（特徵值降冪、det < 0 就反轉最後一軸）→ 基底 B。
//! 4. PointNet 式分類器吃 `points · B`，輸出 4 類：恆等、繞 x / y / z 轉 180°（對角 ±1 矩陣）。
//! 5. 新座標軸 = B · F 的各欄（原座標）。
//!
//! 官方座標系與本專案（z = 頭頂、y = 朝前、x = y × z）的關係用 60 檔有 GT 的病例實測：
//! 下顎完全相同；上顎 x、z 反號（繞 y 轉 180°）。原點取全部頂點的平均（官方只有置中，沒有牙齒遮罩，
//! 所以原點會被牙齦帶偏，與 `pose_onnx` 的牙齒重心不同）。

use std::path::Path;
use std::sync::{Arc, OnceLock};

use serde_json::{Value, json};
use tract_onnx::prelude::*;

use crate::pose::{V3, eig_sym3};
use crate::pose_onnx::{Opts, jaw_of, matrix_of};

const ONNX: &[u8] = include_bytes!("../assets/normalizer.onnx");
const NPTS: usize = 16384;
const MAX_CAND: usize = 64000;
const FLIPS: [[f64; 3]; 4] = [[1.0, 1.0, 1.0], [1.0, -1.0, -1.0], [-1.0, 1.0, -1.0], [-1.0, -1.0, 1.0]];

type Plan = dyn Runnable;

fn model() -> Result<&'static Arc<Plan>, String> {
    static M: OnceLock<Result<Arc<Plan>, String>> = OnceLock::new();
    M.get_or_init(|| {
        (|| -> TractResult<Arc<Plan>> {
            let m = tract_onnx::onnx().model_for_read(&mut &ONNX[..])?.with_input_fact(0, f32::fact([1, NPTS, 3]).into())?.into_typed()?;
            crate::pose_onnx::prepare(m)
        })()
        .map_err(|e| format!("載入 IOS-Normalizer 模型失敗：{e}"))
    })
    .as_ref()
    .map_err(|e| e.clone())
}

pub fn model_sha() -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(ONNX).iter().take(6).map(|b| format!("{b:02x}")).collect()
}

/// 最遠點取樣（起點 = 索引 0，結果可重現）；點數不足時重複補滿（官方是隨機補，這裡循環補）
fn fps(p: &[[f32; 3]], n: usize) -> Vec<usize> {
    let m = p.len();
    let take = n.min(m);
    let mut d = vec![f32::INFINITY; m];
    let mut out = Vec::with_capacity(n);
    let mut cur = 0usize;
    for _ in 0..take {
        out.push(cur);
        let c = p[cur];
        // 兩段式：更新距離（可向量化）與找最大值分開
        for (dd, q) in d.iter_mut().zip(p) {
            let e = (q[0] - c[0]).powi(2) + (q[1] - c[1]).powi(2) + (q[2] - c[2]).powi(2);
            *dd = dd.min(e);
        }
        let mut best = -1.0f32;
        let mut bi = 0usize;
        for (i, &x) in d.iter().enumerate() {
            if x > best {
                best = x;
                bi = i;
            }
        }
        cur = bi;
    }
    let k = out.len();
    for i in 0..n.saturating_sub(k) {
        out.push(out[i % k]);
    }
    out
}

/// 對一組頂點做官方流程，回傳 (新座標軸〔列 = x, y, z，原座標〕, 中心, logits, 類別)
pub fn orient(v: &[[f32; 3]], seed: u64) -> Result<([V3; 3], V3, [f32; 4], usize), String> {
    if v.is_empty() {
        return Err("沒有頂點".into());
    }
    let mut c = [0f64; 3];
    for q in v {
        for k in 0..3 {
            c[k] += q[k] as f64 / v.len() as f64;
        }
    }
    let scale = v.iter().map(|q| ((q[0] as f64 - c[0]).powi(2) + (q[1] as f64 - c[1]).powi(2) + (q[2] as f64 - c[2]).powi(2)).sqrt()).fold(1e-8, f64::max);
    let mut cand: Vec<[f32; 3]> = v.iter().map(|q| [0, 1, 2].map(|k| ((q[k] as f64 - c[k]) / scale) as f32)).collect();
    if cand.len() > MAX_CAND {
        // 決定性的隨機子集（SplitMix64 部分洗牌）
        let mut s = seed ^ 0x5DEE_CE66_D1CE_4E5B;
        let mut next = || {
            s = s.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut z = s;
            z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            z ^ (z >> 31)
        };
        for i in 0..MAX_CAND {
            let j = i + (next() % (cand.len() - i) as u64) as usize;
            cand.swap(i, j);
        }
        cand.truncate(MAX_CAND);
    }
    let pts: Vec<[f32; 3]> = fps(&cand, NPTS).into_iter().map(|i| cand[i]).collect();

    // PCA（降冪；det < 0 反轉最後一軸）
    let mut m = [0f64; 3];
    for q in &pts {
        for k in 0..3 {
            m[k] += q[k] as f64 / NPTS as f64;
        }
    }
    let mut cov = [[0f64; 3]; 3];
    for q in &pts {
        let d = [0, 1, 2].map(|k| q[k] as f64 - m[k]);
        for i in 0..3 {
            for j in 0..3 {
                cov[i][j] += d[i] * d[j] / (NPTS - 1) as f64;
            }
        }
    }
    let (_, vecs) = eig_sym3(cov); // 升冪；vecs[i] = 第 i 個特徵向量
    let mut b = [vecs[2], vecs[1], vecs[0]]; // 降冪，b[i] = 第 i 個基底向量
    let det = b[0][0] * (b[1][1] * b[2][2] - b[1][2] * b[2][1]) - b[0][1] * (b[1][0] * b[2][2] - b[1][2] * b[2][0]) + b[0][2] * (b[1][0] * b[2][1] - b[1][1] * b[2][0]);
    if det < 0.0 {
        b[2] = [-b[2][0], -b[2][1], -b[2][2]];
    }
    let mut x = vec![0f32; NPTS * 3];
    for (n, q) in pts.iter().enumerate() {
        for i in 0..3 {
            x[n * 3 + i] = (0..3).map(|k| q[k] as f64 * b[i][k]).sum::<f64>() as f32;
        }
    }
    let t = tract_ndarray::Array3::from_shape_vec((1, NPTS, 3), x).map_err(|e| e.to_string())?;
    let r = model()?.run(tvec!(t.into_tensor().into())).map_err(|e| format!("IOS-Normalizer 推論失敗：{e}"))?;
    let lg: Vec<f32> = r[0].to_plain_array_view::<f32>().map_err(|e| e.to_string())?.iter().copied().collect();
    if lg.len() != 4 {
        return Err(format!("模型輸出長度 {} ≠ 4", lg.len()));
    }
    let cls = (0..4).fold(0, |a, i| if lg[i] > lg[a] { i } else { a });
    // 新軸 i = B 的各欄乘上 F[i]：axes[i] = b[i] * FLIPS[cls][i]（b[i] 已是原座標的向量）
    let axes = [0, 1, 2].map(|i| b[i].map(|e| e * FLIPS[cls][i]));
    Ok((axes, c, [lg[0], lg[1], lg[2], lg[3]], cls))
}

/// 官方座標系 → 本專案座標系：下顎相同；上顎 x、z 反號
pub fn to_project_frame(ax: [V3; 3], upper: bool) -> [V3; 3] {
    if upper { [ax[0].map(|e| -e), ax[1], ax[2].map(|e| -e)] } else { ax }
}

/// 對一個網格檔推論，回傳 sidecar JSON（格式同 `pose_onnx::run_file`，`method` = "normalizer"）
pub fn run_file(path: &Path, opts: &Opts) -> Result<Value, String> {
    let is_lobj2 = path.extension().is_some_and(|e| e.eq_ignore_ascii_case("lobj2"));
    let hint = lobj::Jaw::guess_from_path(path).or(opts.jaw.map(|u| if u { lobj::Jaw::Upper } else { lobj::Jaw::Lower }));
    let obj = lobj::load(path, hint).map_err(|e| e.to_string())?;
    let labels = if is_lobj2 { obj.labels.as_deref() } else { None };
    let (upper, jaw_from) = jaw_of(path, labels, opts.jaw)?;
    let (ax, c, lg, cls) = orient(&obj.vertices, opts.seed)?;
    let ax = to_project_frame(ax, upper);
    // 信心：softmax 最大值
    let mx = lg.iter().cloned().fold(f32::MIN, f32::max);
    let den: f32 = lg.iter().map(|l| (l - mx).exp()).sum();
    let conf = 1.0 / den;
    Ok(json!({
        "format": crate::pose_onnx::FORMAT,
        "matrix": matrix_of(&ax, c).to_vec(),
        "origin": c, "x": ax[0], "y": ax[1], "z": ax[2],
        "jaw": if upper { "upper" } else { "lower" },
        "jaw_from": jaw_from,
        "scan": "unknown",
        "method": "normalizer",
        "rot_class": cls,
        "logits": lg,
        "confidence": (conf * 10000.0).round() / 10000.0,
        "spread_deg": 0.0,
        "low_conf": conf < 0.6,
        "K": 1,
        "model": "IOS-Normalizer/best.pt (Federico 2026)",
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
    fn fps_pads_and_is_unique_when_enough() {
        let p: Vec<[f32; 3]> = (0..10).map(|i| [i as f32, 0.0, 0.0]).collect();
        let s = fps(&p, 10);
        let mut u = s.clone();
        u.sort();
        u.dedup();
        assert_eq!(u.len(), 10);
        assert_eq!(fps(&p, 15).len(), 15);
    }

    #[test]
    fn upper_frame_is_proper_rotation() {
        let ax = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
        let u = to_project_frame(ax, true);
        let det = u[0][0] * (u[1][1] * u[2][2] - u[1][2] * u[2][1]);
        assert!((det - 1.0).abs() < 1e-12);
    }

    #[test]
    fn model_runs() {
        // 馬蹄形點雲：只檢查流程與輸出形狀
        let v: Vec<[f32; 3]> = (0..3000).map(|i| { let a = i as f32 / 3000.0 * 3.14; [20.0 * a.cos(), 15.0 * a.sin(), (i % 7) as f32 * 0.3] }).collect();
        let (ax, _, lg, cls) = orient(&v, 0).unwrap();
        assert!(cls < 4 && lg.iter().all(|x| x.is_finite()));
        let d = ax[0][0] * (ax[1][1] * ax[2][2] - ax[1][2] * ax[2][1]) - ax[0][1] * (ax[1][0] * ax[2][2] - ax[1][2] * ax[2][0]) + ax[0][2] * (ax[1][0] * ax[2][1] - ax[1][1] * ax[2][0]);
        assert!((d - 1.0).abs() < 1e-6);
    }
}
