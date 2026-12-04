//! 姿態正規化（pose normalization）試作的後端：算出牙弓的「標準座標系」。
//!
//! `POST /api/pose`（只限本機、需 `X-Lobj-Requested`）
//!   body：`{ "path": 相對 --dir 的檔案, "jaw": "upper"|"lower"|null, "teeth_only"?: bool（預設 true）,
//!           "robust"?: bool（預設 false，見下面「穩健選項」） }`
//!   （有牙齒 label 時以 label 判斷上下顎）
//!   回應：`{ "matrix": [16 個數，column-major，原座標 → 標準座標], "jaw", "used", "teeth", "z_from",
//!           "planarity", "fit_ratio", "lr_deg", "ms" }`
//!
//! 前端已經有該檔的頂點（同一份 `lobj::load`），拿 matrix 複製一份網格套上去，產生新的物件。
//!
//! 標準座標系（解剖方向，上下顎合在一起時就是咬合的樣子）：
//! - z：朝病人頭頂。下顎咬合面朝 +z，上顎咬合面朝 −z。
//! - y：朝前（牙弓 U 形的頂點 = 門牙那一側）。
//! - x = y × z：病人右側（右手系，只旋轉不鏡射）。
//! - 原點：所用表面的面積加權質心。
//!
//! 作法（沿用使用者以前的流程，有 label 時只看牙齒）：
//! 1. 用哪些三角形：有牙齒 label → 三個頂點都是牙的三角形；沒有 → 全部三角形。
//! 2. PCA：以三角形面積為權重、三角形重心為點（等同在表面上均勻取點，不受網格疏密影響，
//!    取代以前「先簡化成約 2000 頂點」的用意）。最短的主軸 = 咬合面法向。
//! 3. 法向朝哪邊（朝牙尖）：所選三角形的面積加權法向量總和。牙冠是開口朝牙根的殼，總和指向牙尖；
//!    但整個模型若是封閉的（有底座），總和會接近 0，此時改用「頂點法向量直接加總」
//!    （牙齒網格較密，總和偏向牙尖，即以前的作法）。
//! 4. 前後：投影到咬合平面上，在兩個主軸方向各試一次二次曲線擬合（v = a·u² + b·u + c 與反過來），
//!    殘差小的那個是 U 形；U 的開口朝後，所以「朝前」= −sign(a) × 擬合的應變數軸。
//! 5. 上下顎：下顎 z = 朝牙尖；上顎 z = 朝牙尖的反方向。y 再與 z 正交化，x = y × z。
//! 穩健選項（`PoseOpts::robust`，試作第 3 步；只在用全部網格時生效，GT 的「只用牙齒」不受影響）：
//! - 封閉模型（有補底，面積加權法向量總和 ≈ 0）改用「平坦底座」判斷牙尖方向：法向量與咬合面法向
//!   幾乎平行（|cos| > 0.95）的面積，兩側比較，平坦面積多的那側是底座 = 牙根側。
//!   以前的「頂點法向量直接加總」只取決於網格疏密，在 240703 BCom 的封閉模型上約 5–13% 選反。
//! - 去底座修正（只對封閉模型）：決定牙尖方向後，只保留朝牙尖那側上半部（面積加權高度中位數以上）的
//!   三角形重做 PCA，疊代 3 次；原點、U 形擬合也改用保留的三角形。開口掃描不做：切掉下半部後
//!   留下的牙齦 / 上顎腭兩側不對稱，疊代反而越修越歪（Teeth3DS 上顎實測 9.7° → 19°）。
//!
//! 6. 檢查值 `lr_deg`（有 label 才有）：病人右側牙（1、4、5、8 象限）重心 − 左側牙重心，投影後與 +x 的夾角。
//!    接近 0 正常；接近 180 表示幾何與 label 的左右相反（label 左右標反，或模型本身是鏡像）。

use std::sync::Arc;
use std::sync::atomic::AtomicBool;
use std::time::Instant;

use axum::{
    Json, Router,
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::post,
};
use lobj::Jaw;

use crate::instance::Shared;
use crate::lobj_api::resolve_ex;

const REMOTE_MSG: &str = "姿態正規化只在伺服器監聽本機位址或以 --admin 啟動時開放";

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new().route("/api/pose", post(pose)).with_state(shared)
}

pub(crate) type V3 = [f64; 3];
fn sub(a: V3, b: V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: V3, b: V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn scale(a: V3, s: f64) -> V3 {
    [a[0] * s, a[1] * s, a[2] * s]
}
fn norm(a: V3) -> f64 {
    dot(a, a).sqrt()
}
fn unit(a: V3) -> Option<V3> {
    let n = norm(a);
    (n > 1e-12).then(|| scale(a, 1.0 / n))
}
/// 去掉 a 在單位向量 n 方向的分量
fn reject(a: V3, n: V3) -> V3 {
    sub(a, scale(n, dot(a, n)))
}
fn mean(pts: &[V3]) -> Option<V3> {
    if pts.is_empty() {
        return None;
    }
    let mut s = [0.0; 3];
    for p in pts {
        for k in 0..3 {
            s[k] += p[k];
        }
    }
    Some(scale(s, 1.0 / pts.len() as f64))
}

/// FDI 牙號 → (象限, 個位)；不是牙（牙齦 0、-1、bracket 100 …）回傳 None
pub fn tooth(label: i32) -> Option<(i32, i32)> {
    let (q, t) = (label / 10, label % 10);
    if !(11..=85).contains(&label) || !(1..=8).contains(&q) || !(1..=8).contains(&t) || (q >= 5 && t > 5) {
        return None;
    }
    Some((q, t))
}
pub(crate) fn is_upper_q(q: i32) -> bool {
    matches!(q, 1 | 2 | 5 | 6)
}
fn is_left_q(q: i32) -> bool {
    matches!(q, 2 | 3 | 6 | 7)
}

/// 3×3 對稱矩陣的特徵分解（Jacobi）：回傳 (特徵值, 特徵向量)，依特徵值由小到大排序。
pub fn eig_sym3(m: [[f64; 3]; 3]) -> ([f64; 3], [V3; 3]) {
    let mut a = m;
    let mut v = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]; // v[行][列]，第 j 欄是特徵向量
    for _ in 0..50 {
        let off = a[0][1].powi(2) + a[0][2].powi(2) + a[1][2].powi(2);
        if off < 1e-30 {
            break;
        }
        for (p, q) in [(0, 1), (0, 2), (1, 2)] {
            if a[p][q].abs() < 1e-300 {
                continue;
            }
            let theta = (a[q][q] - a[p][p]) / (2.0 * a[p][q]);
            let t = theta.signum() / (theta.abs() + (theta * theta + 1.0).sqrt());
            let t = if theta == 0.0 { 1.0 } else { t };
            let c = 1.0 / (t * t + 1.0).sqrt();
            let s = t * c;
            for k in 0..3 {
                let (akp, akq) = (a[k][p], a[k][q]);
                a[k][p] = c * akp - s * akq;
                a[k][q] = s * akp + c * akq;
            }
            for k in 0..3 {
                let (apk, aqk) = (a[p][k], a[q][k]);
                a[p][k] = c * apk - s * aqk;
                a[q][k] = s * apk + c * aqk;
            }
            for k in 0..3 {
                let (vkp, vkq) = (v[k][p], v[k][q]);
                v[k][p] = c * vkp - s * vkq;
                v[k][q] = s * vkp + c * vkq;
            }
        }
    }
    let mut idx = [0usize, 1, 2];
    idx.sort_by(|&i, &j| a[i][i].total_cmp(&a[j][j]));
    let vals = idx.map(|i| a[i][i]);
    let vecs = idx.map(|i| [v[0][i], v[1][i], v[2][i]]);
    (vals, vecs)
}

/// 姿態正規化的結果
#[derive(Debug, Clone)]
pub struct Pose {
    /// 標準座標系的三軸（原座標下的單位向量）與原點
    pub x: V3,
    pub y: V3,
    pub z: V3,
    pub origin: V3,
    pub jaw: Jaw,
    /// 用了哪些三角形："teeth"（只有牙齒）| "teeth+gum"（牙齒 + 膨脹的牙齦）| "all"（全部網格）| "all-robust"（全部網格 + 穩健作法）
    pub used: &'static str,
    /// 牙齒 label 的種類數（沒有 label 為 0；`used` 為 all 時也照算）
    pub teeth: usize,
    /// 朝牙尖方向怎麼決定的："area-normals" | "flat-base" | "vertex-normals"
    pub z_from: &'static str,
    /// λ最小 / λ中間：越小越像平面（咬合面法向越可靠）
    pub planarity: f64,
    /// 二次曲線擬合殘差：選中的方向 ÷ 另一個方向（越小越確定 U 形的方向）
    pub fit_ratio: f64,
    /// 左右檢查（度），有左右兩側牙齒 label 才有
    pub lr_deg: Option<f64>,
}

impl Pose {
    /// 4×4 齊次矩陣（column-major，給 three.js `Matrix4.fromArray`）：p' = R (p − origin)，R 的列為 x、y、z。
    pub fn matrix(&self) -> [f64; 16] {
        let r = [self.x, self.y, self.z];
        let t = [-dot(self.x, self.origin), -dot(self.y, self.origin), -dot(self.z, self.origin)];
        let mut m = [0.0; 16];
        for row in 0..3 {
            for col in 0..3 {
                m[col * 4 + row] = r[row][col];
            }
            m[12 + row] = t[row];
        }
        m[15] = 1.0;
        m
    }
    #[cfg(test)]
    pub fn apply(&self, p: V3) -> V3 {
        let d = sub(p, self.origin);
        [dot(self.x, d), dot(self.y, d), dot(self.z, d)]
    }
}

/// 加權二次擬合 v = a·u² + b·u + c，回傳 (a, 加權 RMS 殘差)
fn quad_fit(uv: &[(f64, f64, f64)]) -> Option<(f64, f64)> {
    // 正規方程 [Σw u⁴ Σw u³ Σw u²; Σw u³ Σw u² Σw u; Σw u² Σw u Σw] · [a b c] = [Σw u² v; Σw u v; Σw v]
    let mut m = [[0.0; 3]; 3];
    let mut r = [0.0; 3];
    let mut wsum = 0.0;
    for &(u, v, w) in uv {
        let f = [u * u, u, 1.0];
        for i in 0..3 {
            for j in 0..3 {
                m[i][j] += w * f[i] * f[j];
            }
            r[i] += w * f[i] * v;
        }
        wsum += w;
    }
    let det = |m: &[[f64; 3]; 3]| {
        m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
            + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
    };
    let d = det(&m);
    if d.abs() < 1e-300 || wsum <= 0.0 {
        return None;
    }
    let mut coef = [0.0; 3];
    for k in 0..3 {
        let mut mk = m;
        for i in 0..3 {
            mk[i][k] = r[i];
        }
        coef[k] = det(&mk) / d;
    }
    let mut res = 0.0;
    for &(u, v, w) in uv {
        let e = v - (coef[0] * u * u + coef[1] * u + coef[2]);
        res += w * e * e;
    }
    Some((coef[0], (res / wsum).sqrt()))
}

/// 姿態正規化的選項
#[derive(Debug, Clone, Copy, Default)]
pub struct PoseOpts {
    /// 有牙齒 label 時只用牙齒的三角形（false = 一律用全部網格，label 只拿來判斷上下顎與左右檢查）
    pub teeth_only: bool,
    /// 穩健作法（平坦底座判斷牙尖方向 + 去牙齦修正），只在用全部網格時生效
    pub robust: bool,
    /// 只用牙齒時，再加上與牙齒測地距離 ≤ 此值（mm）的牙齦：模擬不完美的牙齒遮罩（AI 分割往牙齦多切一圈）
    pub dilate_mm: Option<f64>,
}

/// 算出標準座標系。`jaw_hint`：沒有牙齒 label 時用來決定上 / 下顎。
/// `teeth_only`：有牙齒 label 時只用牙齒的三角形（false = 一律用全部網格，label 只拿來判斷上下顎與左右檢查）。
pub fn normalize(obj: &lobj::LabeledObject, jaw_hint: Option<Jaw>, teeth_only: bool) -> Result<Pose, String> {
    normalize_opts(obj, jaw_hint, PoseOpts { teeth_only, ..Default::default() })
}

/// 從所有牙齒頂點沿網格邊做 Dijkstra，回傳測地距離 ≤ `max` 的頂點（含牙齒本身）
fn dilate(v: &[V3], tris: &[[u32; 3]], seed: &[bool], max: f64) -> Vec<bool> {
    geodesic_within(v, tris, seed, None, max)
}

/// 從 `seed` 頂點沿網格邊做 Dijkstra，回傳測地距離 ≤ `max` 的頂點（含 seed）。
/// `pass`：只能經過（並納入）這些頂點；None = 全部可經過。
pub(crate) fn geodesic_within(v: &[V3], tris: &[[u32; 3]], seed: &[bool], pass: Option<&[bool]>, max: f64) -> Vec<bool> {
    use std::cmp::Reverse;
    use std::collections::BinaryHeap;
    let n = v.len();
    let mut deg = vec![0u32; n + 1];
    for t in tris {
        for k in 0..3 {
            deg[t[k] as usize + 1] += 2;
        }
    }
    for i in 0..n {
        deg[i + 1] += deg[i];
    }
    let mut adj = vec![0u32; deg[n] as usize];
    let mut fill = deg.clone();
    for t in tris {
        for k in 0..3 {
            let (a, b, c) = (t[k] as usize, t[(k + 1) % 3], t[(k + 2) % 3]);
            adj[fill[a] as usize] = b;
            adj[fill[a] as usize + 1] = c;
            fill[a] += 2;
        }
    }
    let mut dist = vec![f64::INFINITY; n];
    let mut heap = BinaryHeap::new();
    for i in 0..n {
        if seed[i] {
            dist[i] = 0.0;
            heap.push((Reverse(0u64), i));
        }
    }
    while let Some((Reverse(dk), i)) = heap.pop() {
        let d = f64::from_bits(dk);
        if d > dist[i] {
            continue;
        }
        for &j in &adj[deg[i] as usize..deg[i + 1] as usize] {
            let j = j as usize;
            if pass.is_some_and(|p| !p[j]) {
                continue;
            }
            let nd = d + norm(sub(v[i], v[j]));
            if nd <= max && nd < dist[j] {
                dist[j] = nd;
                heap.push((Reverse(nd.to_bits()), j)); // 非負 f64 的位元順序 = 數值順序
            }
        }
    }
    dist.iter().map(|d| d.is_finite()).collect()
}

/// 面積加權 PCA：回傳 (原點, 特徵值, 特徵向量)，由小到大
pub(crate) fn wpca(tc: &[(V3, f64)], keep: &[bool]) -> Option<(V3, [f64; 3], [V3; 3])> {
    let mut wsum = 0.0;
    let mut o = [0.0; 3];
    for ((g, w), &k) in tc.iter().zip(keep) {
        if k {
            wsum += w;
            for i in 0..3 {
                o[i] += w * g[i];
            }
        }
    }
    if wsum <= 0.0 {
        return None;
    }
    o = scale(o, 1.0 / wsum);
    let mut cov = [[0.0; 3]; 3];
    for ((g, w), &k) in tc.iter().zip(keep) {
        if k {
            let d = sub(*g, o);
            for i in 0..3 {
                for j in 0..3 {
                    cov[i][j] += w * d[i] * d[j];
                }
            }
        }
    }
    let (vals, vecs) = eig_sym3(cov);
    Some((o, vals, vecs))
}

/// 同 [`normalize`]，可指定選項
pub fn normalize_opts(obj: &lobj::LabeledObject, jaw_hint: Option<Jaw>, opts: PoseOpts) -> Result<Pose, String> {
    let teeth_only = opts.teeth_only;
    let v: Vec<V3> = obj.vertices.iter().map(|p| [p[0] as f64, p[1] as f64, p[2] as f64]).collect();
    let labels: Vec<i32> = match &obj.labels {
        Some(l) if l.len() == v.len() => l.iter().map(|&l| l as i32).collect(),
        _ => vec![-1; v.len()],
    };
    let is_tooth: Vec<bool> = labels.iter().map(|&l| tooth(l).is_some()).collect();

    // 上下顎與牙齒重心（label）
    let mut sums: std::collections::BTreeMap<i32, (V3, usize)> = Default::default();
    for (p, &l) in v.iter().zip(&labels) {
        if tooth(l).is_some() {
            let e = sums.entry(l).or_insert(([0.0; 3], 0));
            for k in 0..3 {
                e.0[k] += p[k];
            }
            e.1 += 1;
        }
    }
    let up = sums.keys().any(|&l| is_upper_q(l / 10));
    let lo = sums.keys().any(|&l| !is_upper_q(l / 10));
    if up && lo {
        return Err("同一個檔案同時有上顎與下顎的牙，無法判斷是哪一顎".into());
    }
    let jaw = if up {
        Jaw::Upper
    } else if lo {
        Jaw::Lower
    } else {
        jaw_hint.ok_or("沒有牙齒 label，需要指定上顎或下顎")?
    };

    // 1. 選三角形
    let use_teeth = teeth_only && !sums.is_empty();
    let robust = opts.robust && !use_teeth;
    let mask: Vec<bool> = match opts.dilate_mm {
        Some(d) if use_teeth && d > 0.0 => dilate(&v, &obj.triangles, &is_tooth, d),
        _ => is_tooth.clone(),
    };
    let tris: Vec<&[u32; 3]> = obj
        .triangles
        .iter()
        .filter(|t| !use_teeth || t.iter().all(|&i| mask[i as usize]))
        .collect();
    if tris.is_empty() {
        return Err("沒有可用的三角形".into());
    }

    // 2. 面積加權 PCA
    let mut area_sum = 0.0;
    let mut nsum = [0.0; 3]; // 面積加權法向量總和（×2）
    let mut tc: Vec<(V3, f64)> = Vec::with_capacity(tris.len());
    for t in &tris {
        let (a, b, c) = (v[t[0] as usize], v[t[1] as usize], v[t[2] as usize]);
        let n = cross(sub(b, a), sub(c, a));
        let w = norm(n) * 0.5;
        let g = scale([a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]], 1.0 / 3.0);
        for k in 0..3 {
            nsum[k] += n[k];
        }
        area_sum += w;
        tc.push((g, w));
    }
    if area_sum <= 0.0 {
        return Err("三角形面積為 0".into());
    }
    let mut keep = vec![true; tc.len()];
    let (mut origin, mut vals, mut vecs) = wpca(&tc, &keep).ok_or("三角形面積為 0")?;
    let n0 = unit(vecs[0]).ok_or("咬合面法向退化")?;

    // 3. 朝牙尖方向
    // 平坦底座：法向量幾乎平行 n0 的面積，兩側各算
    let flat = || {
        let (mut pos, mut neg) = (0.0, 0.0);
        for t in &tris {
            let (a, b, c) = (v[t[0] as usize], v[t[1] as usize], v[t[2] as usize]);
            let n = cross(sub(b, a), sub(c, a));
            let l = norm(n);
            if l <= 0.0 {
                continue;
            }
            let cs = dot(n, n0) / l;
            if cs > 0.95 {
                pos += l * 0.5;
            } else if cs < -0.95 {
                neg += l * 0.5;
            }
        }
        // 底座要夠大且明顯偏一側才採用
        (pos.max(neg) > 0.02 * area_sum && pos.max(neg) > 2.0 * pos.min(neg)).then(|| if neg > pos { n0 } else { scale(n0, -1.0) })
    };
    let (occl, z_from) = if norm(nsum) * 0.5 > 0.05 * area_sum {
        (if dot(nsum, n0) >= 0.0 { n0 } else { scale(n0, -1.0) }, "area-normals")
    } else if let Some(o) = robust.then(flat).flatten() {
        (o, "flat-base")
    } else {
        let vn = crate::downsample::vertex_normals(&obj.vertices, &obj.triangles);
        let mut s = [0.0; 3];
        let mut used = vec![false; v.len()];
        for t in &tris {
            for &i in t.iter() {
                used[i as usize] = true;
            }
        }
        for (i, n) in vn.iter().enumerate() {
            if used[i] {
                for k in 0..3 {
                    s[k] += n[k] as f64;
                }
            }
        }
        (if dot(s, n0) >= 0.0 { n0 } else { scale(n0, -1.0) }, "vertex-normals")
    };

    // 3b. 去底座修正（只對封閉模型）：只留朝牙尖那側上半部重做 PCA。
    //     開口掃描（Teeth3DS）不做：切掉下半部後留下的牙齦 / 上顎腭兩側不對稱，疊代會越修越歪（實測 9.7° → 19°）
    let mut occl = occl;
    if robust && z_from != "area-normals" {
        for _ in 0..3 {
            let mut hs: Vec<(f64, f64)> = tc.iter().map(|(g, w)| (dot(sub(*g, origin), occl), *w)).collect();
            let mut sorted = hs.clone();
            sorted.sort_by(|a, b| a.0.total_cmp(&b.0));
            let half = sorted.iter().map(|x| x.1).sum::<f64>() * 0.5;
            let mut acc = 0.0;
            let mut thr = f64::NEG_INFINITY;
            for (h, w) in &sorted {
                acc += w;
                if acc >= half {
                    thr = *h;
                    break;
                }
            }
            for (k, (h, _)) in keep.iter_mut().zip(hs.drain(..)) {
                *k = h >= thr;
            }
            let Some((o, va, ve)) = wpca(&tc, &keep) else { break };
            let Some(z) = unit(ve[0]) else { break };
            occl = if dot(z, occl) >= 0.0 { z } else { scale(z, -1.0) };
            (origin, vals, vecs) = (o, va, ve);
        }
    }
    let planarity = if vals[1] > 1e-12 { vals[0].max(0.0) / vals[1] } else { f64::INFINITY };

    // 4. 前後：咬合平面上兩個方向各做一次二次擬合
    let (e1, e2) = (vecs[2], vecs[1]); // 最長、次長
    let uv: Vec<(f64, f64, f64)> = tc.iter().zip(&keep).filter(|(_, k)| **k).map(|((g, w), _)| {
        let d = sub(*g, origin);
        (dot(d, e1), dot(d, e2), *w)
    }).collect();
    let vu: Vec<(f64, f64, f64)> = uv.iter().map(|&(a, b, w)| (b, a, w)).collect();
    let f1 = quad_fit(&uv).ok_or("二次曲線擬合失敗")?;
    let f2 = quad_fit(&vu).ok_or("二次曲線擬合失敗")?;
    let (a, axis, fit_ratio) = if f1.1 <= f2.1 { (f1.0, e2, f1.1 / f2.1.max(1e-12)) } else { (f2.0, e1, f2.1 / f1.1.max(1e-12)) };
    if a.abs() < 1e-12 {
        return Err("擬合不出 U 形（二次項為 0），無法判斷前後".into());
    }
    let fwd = scale(axis, -a.signum());

    // 5. 上下顎
    let z = if jaw == Jaw::Upper { scale(occl, -1.0) } else { occl };
    let y = unit(reject(fwd, z)).ok_or("前後方向與法向平行")?;
    let x = cross(y, z);

    // 6. 左右檢查（label）
    let side_mean = |right: bool| {
        mean(&sums.iter().filter(|(l, _)| is_left_q(*l / 10) != right).map(|(_, (s, n))| scale(*s, 1.0 / *n as f64)).collect::<Vec<_>>())
    };
    let lr_deg = match (side_mean(true), side_mean(false)) {
        (Some(r), Some(l)) => unit(reject(sub(r, l), z)).map(|d| dot(d, x).clamp(-1.0, 1.0).acos().to_degrees()),
        _ => None,
    };

    let used = match (use_teeth, robust, opts.dilate_mm.is_some_and(|d| d > 0.0)) {
        (true, _, true) => "teeth+gum",
        (true, _, false) => "teeth",
        (false, true, _) => "all-robust",
        (false, false, _) => "all",
    };
    Ok(Pose { x, y, z, origin, jaw, used, teeth: sums.len(), z_from, planarity, fit_ratio, lr_deg })
}

async fn pose(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG) {
        return e.into_response();
    }
    let Some(path) = body.get("path").and_then(|v| v.as_str()).map(str::to_owned) else {
        return (StatusCode::BAD_REQUEST, "缺少 path").into_response();
    };
    let jaw = match body.get("jaw").and_then(|v| v.as_str()) {
        Some("upper") => Some(Jaw::Upper),
        Some("lower") => Some(Jaw::Lower),
        _ => None,
    };
    let teeth_only = body.get("teeth_only").and_then(|v| v.as_bool()).unwrap_or(true);
    let robust = body.get("robust").and_then(|v| v.as_bool()).unwrap_or(false);
    let root = shared.root();
    let unrestricted = shared.local_only();
    let job = move || -> Result<serde_json::Value, (StatusCode, String)> {
        let r = resolve_ex(&root, &path, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        let obj = if r.in_zip {
            return Err((StatusCode::BAD_REQUEST, "zip 內的檔案請先解壓縮".into()));
        } else {
            if !r.real.is_file() {
                return Err((StatusCode::BAD_REQUEST, "不是檔案".into()));
            }
            lobj::load(&r.real, jaw).map_err(|e| (StatusCode::UNPROCESSABLE_ENTITY, e.to_string()))?
        };
        let t0 = Instant::now();
        let p = normalize_opts(&obj, jaw, PoseOpts { teeth_only, robust, ..Default::default() }).map_err(|m| (StatusCode::UNPROCESSABLE_ENTITY, m))?;
        let ms = t0.elapsed().as_secs_f64() * 1000.0;
        Ok(serde_json::json!({
            "matrix": p.matrix().to_vec(),
            "jaw": if p.jaw == Jaw::Upper { "upper" } else { "lower" },
            "used": p.used,
            "teeth": p.teeth,
            "z_from": p.z_from,
            "planarity": p.planarity,
            "fit_ratio": p.fit_ratio,
            "lr_deg": p.lr_deg,
            "ms": ms,
        }))
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(v)) => ([(header::CONTENT_TYPE, "application/json")], v.to_string()).into_response(),
        Ok(Err((c, m))) => (c, m).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 任意旋轉 + 平移
    fn rigid(p: V3) -> V3 {
        let (a, b) = (0.7_f64, -1.1_f64);
        let q = [p[0], p[1] * a.cos() - p[2] * a.sin(), p[1] * a.sin() + p[2] * a.cos()];
        let q = [q[0] * b.cos() - q[1] * b.sin(), q[0] * b.sin() + q[1] * b.cos(), q[2]];
        [q[0] + 5.0, q[1] - 3.0, q[2] + 12.0]
    }

    /// 合成牙弓（解剖座標：+x 病人右、+y 前、+z 頭頂）。每顆牙是開口朝牙根的四角錐殼（法向朝外），
    /// 下顎牙尖朝 +z、上顎朝 −z；底下另有一圈牙齦（label 0）。
    fn arch(lower: bool, with_labels: bool) -> lobj::LabeledObject {
        let s = if lower { 1.0 } else { -1.0 };
        let mut verts: Vec<V3> = Vec::new();
        let mut labels = Vec::new();
        let mut tris: Vec<[u32; 3]> = Vec::new();
        for right in [true, false] {
            for t in 1..=7 {
                let ang = (t as f64 - 0.5) / 7.0 * 1.4; // 0 = 正前方
                let side = if right { 1.0 } else { -1.0 };
                let (cx, cy) = (side * 25.0 * ang.sin(), 25.0 * ang.cos());
                let q = match (lower, right) {
                    (true, true) => 4,
                    (true, false) => 3,
                    (false, true) => 1,
                    (false, false) => 2,
                };
                let b = verts.len() as u32;
                for (dx, dy) in [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
                    verts.push([cx + dx, cy + dy, 0.0]);
                    labels.push((q * 10 + t) as i8);
                }
                verts.push([cx, cy, 2.0 * s]); // 牙尖
                labels.push((q * 10 + t) as i8);
                for k in 0..4u32 {
                    let (i, j) = (b + k, b + (k + 1) % 4);
                    tris.push(if lower { [i, j, b + 4] } else { [j, i, b + 4] });
                }
                // 牙齦：牙根側的一片小方塊（掃描面朝外，法向與牙尖同側；模型底部是開口）
                let g = verts.len() as u32;
                for (dx, dy) in [(-2.0, -2.0), (2.0, -2.0), (2.0, 2.0), (-2.0, 2.0)] {
                    verts.push([cx + dx, cy + dy, -2.0 * s]);
                    labels.push(0);
                }
                tris.push(if lower { [g, g + 1, g + 2] } else { [g, g + 2, g + 1] });
                tris.push(if lower { [g, g + 2, g + 3] } else { [g, g + 3, g + 2] });
            }
        }
        let verts = verts.into_iter().map(|p| { let p = rigid(p); [p[0] as f32, p[1] as f32, p[2] as f32] }).collect();
        let labels = if with_labels { labels } else { vec![-1; labels.len()] };
        lobj::LabeledObject { vertices: verts, labels: Some(labels), triangles: tris, ..Default::default() }
    }

    fn check(lower: bool, with_labels: bool) {
        let obj = arch(lower, with_labels);
        let hint = Some(if lower { Jaw::Lower } else { Jaw::Upper });
        let p = normalize(&obj, if with_labels { None } else { hint }, true).unwrap();
        assert_eq!(p.jaw, hint.unwrap());
        // 合成資料本來就是解剖座標，轉回去後應該就是 rigid 的反變換：門牙在 +y、牙尖方向正確、右側牙在 +x
        let back = |i: usize| { let v = obj.vertices[i]; p.apply([v[0] as f64, v[1] as f64, v[2] as f64]) };
        let src = arch(lower, true);
        let lab = src.labels.as_ref().unwrap();
        for i in 0..obj.vertices.len() {
            let c = back(i);
            let l = lab[i] as i32;
            if l > 0 && l % 10 == 1 && !is_left_q(l / 10) { assert!(c[1] > 0.0 && c[0] > 0.0) } // 右側門牙：前、右
            if l > 0 && l % 10 == 7 && is_left_q(l / 10) { assert!(c[1] < 0.0 && c[0] < 0.0) } // 左側最後一顆：後、左
        }
        // 牙尖（每顆牙第 5 個點）的 z：下顎高於牙冠底、上顎低於
        let apex = back(4)[2];
        let base = back(0)[2];
        assert!(if lower { apex > base } else { apex < base });
        assert!((dot(cross(p.x, p.y), p.z) - 1.0).abs() < 1e-9);
        if with_labels {
            assert_eq!(p.used, "teeth");
            assert!(p.lr_deg.unwrap() < 1.0, "lr_deg = {:?}", p.lr_deg);
        } else {
            assert_eq!(p.used, "all");
            assert!(p.lr_deg.is_none());
        }
        assert!(p.fit_ratio < 0.5, "fit_ratio = {}", p.fit_ratio);
    }

    #[test]
    fn lower_labeled() {
        check(true, true);
    }
    #[test]
    fn upper_labeled() {
        check(false, true);
    }
    #[test]
    fn lower_unlabeled() {
        check(true, false);
    }
    #[test]
    fn upper_unlabeled() {
        check(false, false);
    }

    #[test]
    fn whole_mesh_matches_teeth_only() {
        let o = arch(false, true);
        let a = normalize(&o, None, true).unwrap();
        let b = normalize(&o, None, false).unwrap();
        assert_eq!(b.used, "all");
        assert!(dot(a.y, b.y) > 0.99 && dot(a.z, b.z) > 0.99);
    }

    /// 封閉模型：牙齒 + 牙齦的法向量總和被一塊朝牙根的平坦底座抵銷（總和 = 0），要靠底座判斷牙尖方向
    fn closed(lower: bool) -> lobj::LabeledObject {
        let mut o = arch(lower, false);
        // 拿掉牙齦小方塊（完全平坦、朝牙尖，真實牙齦不會這樣）
        let gum: Vec<bool> = arch(lower, true).labels.unwrap().iter().map(|&l| l == 0).collect();
        o.triangles.retain(|t| !t.iter().all(|&i| gum[i as usize]));
        let s = if lower { 1.0 } else { -1.0 };
        // 每顆牙投影面積 4，共 14 顆 → 56；底座 14 × 4，放在牙根側 z = −4
        let b = o.vertices.len() as u32;
        for (x, y) in [(-7.0, 8.0), (7.0, 8.0), (7.0, 12.0), (-7.0, 12.0)] {
            let p = rigid([x, y, -4.0 * s]);
            o.vertices.push([p[0] as f32, p[1] as f32, p[2] as f32]);
        }
        o.labels.as_mut().unwrap().extend([-1i8; 4]);
        // 法向朝牙根（下顎 −z、上顎 +z）
        o.triangles.extend(if lower { [[b, b + 2, b + 1], [b, b + 3, b + 2]] } else { [[b, b + 1, b + 2], [b, b + 2, b + 3]] });
        o
    }

    #[test]
    fn closed_model_uses_flat_base() {
        for lower in [true, false] {
            let o = closed(lower);
            let jaw = Some(if lower { Jaw::Lower } else { Jaw::Upper });
            let p = normalize_opts(&o, jaw, PoseOpts { robust: true, ..Default::default() }).unwrap();
            assert_eq!(p.z_from, "flat-base");
            assert_eq!(p.used, "all-robust");
            // 解剖座標 z 軸 = rigid 的 z 軸
            let ez = sub(rigid([0.0, 0.0, 1.0]), rigid([0.0; 3]));
            assert!(dot(p.z, ez) > 0.99, "lower={lower} z·ez = {}", dot(p.z, ez));
            let ey = sub(rigid([0.0, 1.0, 0.0]), rigid([0.0; 3]));
            assert!(dot(p.y, ey) > 0.95, "lower={lower} y·ey = {}", dot(p.y, ey));
            // 沒勾穩健：不會用底座
            let q = normalize_opts(&o, jaw, PoseOpts::default()).unwrap();
            assert_eq!(q.z_from, "vertex-normals");
        }
    }

    #[test]
    fn robust_is_noop_on_open_scans() {
        let o = arch(true, false);
        let a = normalize_opts(&o, Some(Jaw::Lower), PoseOpts::default()).unwrap();
        let b = normalize_opts(&o, Some(Jaw::Lower), PoseOpts { robust: true, ..Default::default() }).unwrap();
        assert_eq!(b.z_from, "area-normals");
        assert!(dot(a.z, b.z) > 1.0 - 1e-12 && dot(a.y, b.y) > 1.0 - 1e-12);
    }

    #[test]
    fn dilate_follows_mesh_distance() {
        // 一條 1 mm 間隔的折線帶（兩排頂點），只有第 0 欄是種子
        let mut v = Vec::new();
        for i in 0..10 {
            v.push([i as f64, 0.0, 0.0]);
            v.push([i as f64, 1.0, 0.0]);
        }
        let mut t = Vec::new();
        for i in 0..9u32 {
            let (a, b, c, d) = (2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3);
            t.push([a, c, b]);
            t.push([b, c, d]);
        }
        let seed: Vec<bool> = (0..20).map(|k| k < 2).collect();
        let m = dilate(&v, &t, &seed, 2.5);
        let cols: Vec<usize> = (0..10).filter(|&i| m[2 * i] && m[2 * i + 1]).collect();
        assert_eq!(cols, vec![0, 1, 2]);
        // 遮罩膨脹後 GT 只能變一點點
        let o = arch(true, true);
        let g = normalize(&o, None, true).unwrap();
        let d = normalize_opts(&o, None, PoseOpts { teeth_only: true, dilate_mm: Some(1.0), ..Default::default() }).unwrap();
        assert_eq!(d.used, "teeth+gum");
        assert!(dot(g.z, d.z) > 0.99);
    }

    #[test]
    fn eig_sorted_and_orthonormal() {
        let (vals, vecs) = eig_sym3([[4.0, 1.0, 0.5], [1.0, 3.0, 0.2], [0.5, 0.2, 1.0]]);
        assert!(vals[0] <= vals[1] && vals[1] <= vals[2]);
        for i in 0..3 {
            assert!((norm(vecs[i]) - 1.0).abs() < 1e-9);
            for j in 0..i {
                assert!(dot(vecs[i], vecs[j]).abs() < 1e-9);
            }
        }
    }

    #[test]
    fn rejects_both_jaws_and_missing_jaw() {
        let mut o = arch(true, true);
        o.labels.as_mut().unwrap()[0] = 11;
        assert!(normalize(&o, None, true).is_err());
        assert!(normalize(&arch(true, false), None, true).is_err());
    }
}
