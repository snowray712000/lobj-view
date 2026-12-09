//! Lindstrom 2000〈Out-of-Core Simplification of Large Polygonal Models〉（OoCS）。
//!
//! 在 Rossignac & Borrel 的頂點叢集上，用誤差二次式（quadric）決定每個叢集的代表頂點。照論文第 3 節：
//! - 3.2：單趟掃過三角形。每個頂點用所在格子查雜湊表（格子 → 輸出頂點編號，沒見過就新增、二次式歸零）；
//!   三角形有兩個以上頂點在同一格就丟掉（變成邊或點），否則加進輸出三角形。
//! - 3.1：未丟掉的三角形算 Q = n nᵀ，n = (x1×x2 + x2×x3 + x3×x1 ; −[x1,x2,x3])（面積加權法向量 + 純量三重積，式 1、2），
//!   加到它三個頂點所在叢集；Q 對稱且 c 用不到，每個叢集只存 9 個數（A 的 6 個 + b 的 3 個）。
//!   掃完後解 A x = b：x 使叢集內三角形與 x 形成的四面體體積平方和最小。
//! - 3.1.1：A 常常奇異或病態（平坦、零高斯曲率），改做 SVD A = U Σ Vᵀ，奇異值 σᵢ/σ₁ ≤ ε（ε = 10⁻³）的捨棄（式 3），
//!   x = x̂ + V Σ⁺ Uᵀ (b − A x̂)（式 4）：x̂ = 格子中心，x 是解空間中離中心最近的點；A 可逆時就是 A⁻¹b。
//! - 3.1：解可能跑到格子外（兩片近乎平行的面），所以限制位置：`Clamp` = 三個座標各自夾在格子範圍內，
//!   `Pull` = 往格子中心拉到剛好進入格子。
//!
//! 論文是 out-of-core（triangle soup 串流）；這裡網格本來就在記憶體，輸入是索引網格，掃描順序與結果和串流版相同，
//! 只是把「頂點 → 叢集」查詢快取起來。論文沒要求、本檔也沒做：輸出三角形只去除完全重複的（不論方向），不保留懸邊與孤點。
//! 矩陣以 faer 為核心：叢集二次式存成 k×9 的 `Mat<f64>`，每個叢集的 3×3 反解用 faer 的 SVD。

use std::collections::{HashMap, HashSet};

use faer::Mat;

use crate::simplify::Simplified;

/// 奇異值截斷門檻 ε（論文式 3）
pub const EPSILON: f64 = 1e-3;

/// 解落在格子外時的處理（論文 3.1）
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Restrict {
    /// 三個座標各自夾在格子範圍內
    Clamp,
    /// 往格子中心拉到進入格子
    Pull,
}

/// 3×3 的 Aʹ x = b（式 3、4）。回傳 (x, 是否有奇異值被捨棄)。`center` = x̂，皆為相對座標。
pub fn solve_robust(a: &Mat<f64>, b: [f64; 3], center: [f64; 3]) -> ([f64; 3], bool) {
    let svd = match a.svd() {
        Ok(s) => s,
        Err(_) => return (center, true),
    };
    let (u, v, s) = (svd.U(), svd.V(), svd.S().column_vector());
    let s1 = s[0].abs(); // faer 的奇異值由大到小
    if !(s1 > 0.0) || !s1.is_finite() {
        return (center, true); // A = 0：叢集內沒有任何約束，取格子中心
    }
    // r = b − A x̂
    let r: [f64; 3] = std::array::from_fn(|i| b[i] - (0..3).map(|j| a[(i, j)] * center[j]).sum::<f64>());
    // y = Σ⁺ Uᵀ r
    let mut truncated = false;
    let y: [f64; 3] = std::array::from_fn(|i| {
        let si = s[i].abs();
        if si / s1 > EPSILON {
            (0..3).map(|k| u[(k, i)] * r[k]).sum::<f64>() / si
        } else {
            truncated = true;
            0.0
        }
    });
    // x = x̂ + V y
    (std::array::from_fn(|i| center[i] + (0..3).map(|j| v[(i, j)] * y[j]).sum::<f64>()), truncated)
}

/// 把 x 限制在以 `center` 為中心、半邊長 `half` 的立方體內。
pub fn restrict(x: [f64; 3], center: [f64; 3], half: f64, mode: Restrict) -> [f64; 3] {
    match mode {
        Restrict::Clamp => std::array::from_fn(|i| x[i].clamp(center[i] - half, center[i] + half)),
        Restrict::Pull => {
            let m = (0..3).map(|i| (x[i] - center[i]).abs()).fold(0.0, f64::max);
            if m <= half {
                x
            } else {
                let t = half / m;
                std::array::from_fn(|i| center[i] + (x[i] - center[i]) * t)
            }
        }
    }
}

/// 完整流程。`cells` = 包圍盒最長邊切幾格（格子是正立方體，≥ 1）。
pub fn oocs(verts: &[[f32; 3]], tris: &[[u32; 3]], cells: usize, mode: Restrict) -> Simplified {
    let n = verts.len();
    let cells = cells.max(1);
    let valid = |t: &&[u32; 3]| t.iter().all(|&i| (i as usize) < n);

    // 包圍盒（只算有被三角形用到的頂點）
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for t in tris.iter().filter(valid) {
        for &i in t {
            for k in 0..3 {
                let c = verts[i as usize][k] as f64;
                lo[k] = lo[k].min(c);
                hi[k] = hi[k].max(c);
            }
        }
    }
    if !lo[0].is_finite() {
        return Simplified::default();
    }
    let ext = (0..3).map(|k| hi[k] - lo[k]).fold(0.0, f64::max);
    let size = if ext > 0.0 { ext / cells as f64 } else { 1.0 };
    // 二次式以包圍盒中心為原點累加：與原座標等價，但三重積不會因座標很大而損失精度
    let mid: [f64; 3] = std::array::from_fn(|k| (lo[k] + hi[k]) / 2.0);
    let p = |i: u32| -> [f64; 3] { std::array::from_fn(|k| verts[i as usize][k] as f64 - mid[k]) };

    // 3.2：單趟掃描。clusters[id] = (格子索引, 二次式列)
    let mut ids: HashMap<[u32; 3], u32> = HashMap::new();
    let mut keys: Vec<[u32; 3]> = Vec::new();
    let mut quad: Vec<[f64; 9]> = Vec::new(); // [a00 a01 a02 a11 a12 a22 b0 b1 b2]
    let mut vc = vec![u32::MAX; n]; // 頂點 → 叢集（快取）
    let mut cluster_of = |i: u32, keys: &mut Vec<[u32; 3]>, quad: &mut Vec<[f64; 9]>| -> u32 {
        let c = vc[i as usize];
        if c != u32::MAX {
            return c;
        }
        let key: [u32; 3] = std::array::from_fn(|k| (((verts[i as usize][k] as f64 - lo[k]) / size).floor().max(0.0) as u32).min(cells as u32 - 1));
        let next = ids.len() as u32;
        let c = *ids.entry(key).or_insert_with(|| {
            keys.push(key);
            quad.push([0.0; 9]);
            next
        });
        vc[i as usize] = c;
        c
    };
    let mut out_tris: Vec<[u32; 3]> = Vec::new(); // 叢集編號
    for t in tris.iter().filter(valid) {
        let c = t.map(|i| cluster_of(i, &mut keys, &mut quad));
        if c[0] == c[1] || c[1] == c[2] || c[0] == c[2] {
            continue; // 退化成邊或點
        }
        // 式 2：n = (x1×x2 + x2×x3 + x3×x1 ; −[x1,x2,x3])
        let (x1, x2, x3) = (p(t[0]), p(t[1]), p(t[2]));
        let cr = |a: [f64; 3], b: [f64; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let (c12, c23, c31) = (cr(x1, x2), cr(x2, x3), cr(x3, x1));
        let nv: [f64; 3] = std::array::from_fn(|k| c12[k] + c23[k] + c31[k]);
        let triple = x1[0] * c23[0] + x1[1] * c23[1] + x1[2] * c23[2]; // [x1,x2,x3] = x1·(x2×x3)
        // Q = n nᵀ（n = (nv, −triple)）：A = nv nvᵀ，−b = −triple·nv → b = triple·nv
        let q = [nv[0] * nv[0], nv[0] * nv[1], nv[0] * nv[2], nv[1] * nv[1], nv[1] * nv[2], nv[2] * nv[2], triple * nv[0], triple * nv[1], triple * nv[2]];
        for &ci in &c {
            for (s, d) in quad[ci as usize].iter_mut().zip(q) {
                *s += d;
            }
        }
        out_tris.push(c);
    }

    // 二次式集中成 k×9 的 faer 矩陣（每列一個叢集）
    let k = quad.len();
    let qm = Mat::<f64>::from_fn(k, 9, |r, c| quad[r][c]);

    // 3.1：每個叢集求代表頂點（只算有被輸出三角形用到的）
    let mut used = vec![false; k];
    for t in &out_tris {
        for &c in t {
            used[c as usize] = true;
        }
    }
    let half = size / 2.0;
    let mut rep = vec![[0.0f64; 3]; k];
    let mut rank_deficient = 0usize;
    for c in (0..k).filter(|&c| used[c]) {
        let center: [f64; 3] = std::array::from_fn(|j| lo[j] + (keys[c][j] as f64 + 0.5) * size - mid[j]);
        let a = Mat::<f64>::from_fn(3, 3, |i, j| {
            let (i, j) = (i.min(j), i.max(j));
            qm[(c, [[0, 1, 2], [0, 3, 4], [0, 0, 5]][i][j])]
        });
        let b = [qm[(c, 6)], qm[(c, 7)], qm[(c, 8)]];
        let (x, trunc) = solve_robust(&a, b, center);
        rank_deficient += trunc as usize;
        rep[c] = restrict(x, center, half, mode);
    }

    // 輸出：去除完全重複的三角形，只留下用到的叢集
    let mut seen: HashSet<[u32; 3]> = HashSet::new();
    let mut remap = vec![u32::MAX; k];
    let mut out = Simplified { clusters: k, rank_deficient, ..Default::default() };
    for t in &out_tris {
        let mut key = *t;
        key.sort_unstable();
        if !seen.insert(key) {
            continue;
        }
        let mut nt = [0u32; 3];
        for q in 0..3 {
            let c = t[q] as usize;
            if remap[c] == u32::MAX {
                remap[c] = out.vertices.len() as u32;
                out.vertices.push(std::array::from_fn(|j| (rep[c][j] + mid[j]) as f32));
                out.src.push(u32::MAX);
            }
            nt[q] = remap[c];
        }
        out.triangles.push(nt);
    }
    // label / 顏色來源：叢集內離代表點最近的原頂點
    let mut best = vec![f64::INFINITY; k];
    let mut src = vec![u32::MAX; k];
    for i in 0..n {
        let c = vc[i];
        if c == u32::MAX || !used[c as usize] || remap[c as usize] == u32::MAX {
            continue;
        }
        let pi = p(i as u32);
        let d: f64 = (0..3).map(|j| (pi[j] - rep[c as usize][j]).powi(2)).sum();
        if d < best[c as usize] {
            best[c as usize] = d;
            src[c as usize] = i as u32;
        }
    }
    for c in 0..k {
        if remap[c] != u32::MAX {
            out.src[remap[c] as usize] = src[c];
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plane(n: usize, z: f32) -> (Vec<[f32; 3]>, Vec<[u32; 3]>) {
        let mut v = Vec::new();
        for y in 0..=n {
            for x in 0..=n {
                v.push([x as f32, y as f32, z]);
            }
        }
        let id = |x: usize, y: usize| (y * (n + 1) + x) as u32;
        let mut t = Vec::new();
        for y in 0..n {
            for x in 0..n {
                t.push([id(x, y), id(x + 1, y), id(x + 1, y + 1)]);
                t.push([id(x, y), id(x + 1, y + 1), id(x, y + 1)]);
            }
        }
        (v, t)
    }

    fn valid(s: &Simplified) {
        let mut seen = HashSet::new();
        for t in &s.triangles {
            assert!(t[0] != t[1] && t[1] != t[2] && t[0] != t[2]);
            assert!(t.iter().all(|&i| (i as usize) < s.vertices.len()));
            let mut k = *t;
            k.sort_unstable();
            assert!(seen.insert(k));
        }
        assert_eq!(s.src.len(), s.vertices.len());
        assert!(s.vertices.iter().all(|p| p.iter().all(|c| c.is_finite())));
    }

    #[test]
    fn solve_invertible_matches_inverse() {
        // A = diag(2,4,8)，解 (1,1,1)
        let a = Mat::<f64>::from_fn(3, 3, |i, j| if i == j { [2.0, 4.0, 8.0][i] } else { 0.0 });
        let (x, trunc) = solve_robust(&a, [2.0, 4.0, 8.0], [0.3, -0.2, 0.9]);
        assert!(!trunc);
        for c in x {
            assert!((c - 1.0).abs() < 1e-9, "{x:?}");
        }
    }

    #[test]
    fn solve_rank_one_projects_center_onto_solution_set() {
        // 平面 z = 3：A = e3 e3ᵀ，b = 3 e3。中心 (5,6,0) → 最近點 (5,6,3)
        let a = Mat::<f64>::from_fn(3, 3, |i, j| (i == 2 && j == 2) as u8 as f64);
        let (x, trunc) = solve_robust(&a, [0.0, 0.0, 3.0], [5.0, 6.0, 0.0]);
        assert!(trunc);
        assert!((x[0] - 5.0).abs() < 1e-9 && (x[1] - 6.0).abs() < 1e-9 && (x[2] - 3.0).abs() < 1e-9, "{x:?}");
    }

    #[test]
    fn solve_zero_matrix_returns_center() {
        let a = Mat::<f64>::zeros(3, 3);
        let (x, trunc) = solve_robust(&a, [0.0; 3], [1.0, 2.0, 3.0]);
        assert!(trunc);
        assert_eq!(x, [1.0, 2.0, 3.0]);
    }

    #[test]
    fn restrict_modes() {
        let c = [0.0; 3];
        assert_eq!(restrict([5.0, 0.5, -9.0], c, 1.0, Restrict::Clamp), [1.0, 0.5, -1.0]);
        let p = restrict([4.0, 2.0, 0.0], c, 1.0, Restrict::Pull);
        assert_eq!(p, [1.0, 0.5, 0.0]); // 方向不變、剛好碰到格子邊
        assert_eq!(restrict([0.2, 0.1, 0.0], c, 1.0, Restrict::Pull), [0.2, 0.1, 0.0]);
    }

    #[test]
    fn flat_plane_stays_on_plane_for_any_cells() {
        // 平面：A 秩 1，代表點應該落在 z = 7 上（離格子中心最近的點，再夾進格子）
        let (v, t) = plane(12, 7.0);
        for cells in [1, 2, 3, 4, 6] {
            for mode in [Restrict::Clamp, Restrict::Pull] {
                let s = oocs(&v, &t, cells, mode);
                valid(&s);
                assert!(s.vertices.iter().all(|p| (p[2] - 7.0).abs() < 1e-4), "cells {cells}: {:?}", s.vertices);
            }
        }
    }

    #[test]
    fn quadric_keeps_flat_region_exact_and_reduces() {
        let (v, t) = plane(12, 0.0);
        let s = oocs(&v, &t, 4, Restrict::Clamp);
        valid(&s);
        assert!(s.triangles.len() < t.len());
        assert!(s.vertices.iter().all(|p| p[2].abs() < 1e-5));
        assert!(s.rank_deficient > 0, "平面的 A 秩 1，應偵測到奇異值被捨棄");
    }

    #[test]
    fn corner_of_box_is_recovered() {
        // 三個互相垂直的平面在 (1,2,3) 相交的角：用很粗的格子，二次式應解出角點（A 滿秩）
        let c = [1.0f32, 2.0, 3.0];
        let v = vec![
            c,
            [c[0] + 4.0, c[1], c[2]],
            [c[0], c[1] + 4.0, c[2]],
            [c[0], c[1], c[2] + 4.0],
            [c[0] + 4.0, c[1] + 4.0, c[2]],
            [c[0] + 4.0, c[1], c[2] + 4.0],
            [c[0], c[1] + 4.0, c[2] + 4.0],
        ];
        let t = vec![[0, 1, 4], [0, 4, 2], [0, 5, 1], [0, 3, 5], [0, 2, 6], [0, 6, 3]];
        // 格子大到把角附近全放同一格會讓角不是頂點；這裡 cells = 1 時只有一個叢集，三角形全丟掉。
        // 改用 cells = 4：角頂點 0 與其他點分屬不同格，輸出頂點 0 所在叢集的代表點應是角本身
        let s = oocs(&v, &t, 4, Restrict::Clamp);
        valid(&s);
        assert!(!s.triangles.is_empty());
        let near = s.vertices.iter().any(|p| (p[0] - c[0]).abs() < 1e-3 && (p[1] - c[1]).abs() < 1e-3 && (p[2] - c[2]).abs() < 1e-3);
        assert!(near, "{:?}", s.vertices);
    }

    #[test]
    fn solution_stays_inside_cell() {
        // 兩片幾乎平行的面使解跑到很遠；限制後每個代表點仍在其格子內（以輸出頂點落在包圍盒內檢查）
        let (mut v, mut t) = plane(6, 0.0);
        let base = v.len() as u32;
        let (v2, t2) = plane(6, 0.02);
        v.extend(v2);
        t.extend(t2.iter().map(|q| [q[0] + base, q[1] + base, q[2] + base]));
        for mode in [Restrict::Clamp, Restrict::Pull] {
            let s = oocs(&v, &t, 3, mode);
            valid(&s);
            assert!(s.vertices.iter().all(|p| (-1e-4..=6.0001).contains(&p[0]) && (-1e-4..=6.0001).contains(&p[1]) && (-1e-4..=0.0201).contains(&p[2])), "{mode:?} {:?}", s.vertices);
        }
    }

    #[test]
    fn fine_grid_keeps_everything_and_deterministic() {
        let (v, t) = plane(5, 0.0);
        let s = oocs(&v, &t, 1000, Restrict::Clamp);
        assert_eq!(s.triangles.len(), t.len());
        assert_eq!(s.vertices.len(), v.len());
        let (a, b) = (oocs(&v, &t, 3, Restrict::Pull), oocs(&v, &t, 3, Restrict::Pull));
        assert_eq!(a.triangles, b.triangles);
        assert_eq!(a.vertices, b.vertices);
    }

    #[test]
    fn one_cell_gives_nothing() {
        let (v, t) = plane(5, 0.0);
        let s = oocs(&v, &t, 1, Restrict::Clamp);
        assert!(s.triangles.is_empty() && s.vertices.is_empty());
    }

    #[test]
    fn translation_invariant() {
        // 加上很大的平移：二次式以包圍盒中心為原點，結果（相對平移量）不變
        let (v, t) = plane(10, 0.0);
        let off = 1000.0f32;
        let v2: Vec<[f32; 3]> = v.iter().map(|p| [p[0] + off, p[1] - off, p[2] + off]).collect();
        let a = oocs(&v, &t, 4, Restrict::Clamp);
        let b = oocs(&v2, &t, 4, Restrict::Clamp);
        assert_eq!(a.triangles.len(), b.triangles.len());
        assert_eq!(a.vertices.len(), b.vertices.len());
    }

    /// 手動：`LOBJ_SIMPLIFY_FILE=檔案 cargo test --release real_file -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn real_file() {
        let Ok(path) = std::env::var("LOBJ_SIMPLIFY_FILE") else { return };
        let obj = lobj::load(std::path::Path::new(&path), None).unwrap();
        println!("原始：{} 頂點 {} 面", obj.vertices.len(), obj.triangles.len());
        for cells in [20, 40, 80, 160] {
            for mode in [Restrict::Clamp, Restrict::Pull] {
                let t0 = std::time::Instant::now();
                let s = oocs(&obj.vertices, &obj.triangles, cells, mode);
                valid(&s);
                println!("cells {cells} {mode:?}: {} 面 {} 頂點，叢集 {}，秩不足 {}，{:.0} ms", s.triangles.len(), s.vertices.len(), s.clusters, s.rank_deficient, t0.elapsed().as_secs_f64() * 1000.0);
            }
        }
    }
}
