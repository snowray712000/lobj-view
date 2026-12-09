//! Rossignac & Borrel 1993〈Multi-resolution 3D approximations for rendering complex scenes〉的頂點叢集（vertex clustering）簡化。
//!
//! 論文的流程（第 3 節），本檔照順序實作：
//! 1. Grading（3.1）：每個頂點一個權重 W，代表視覺重要性。論文：(1) 越可能在輪廓線上越重要，
//!    用「該頂點所有相接邊兩兩夾角的最大值」的倒數估計；(2) 靠近大面越重要，用「相接邊中最長的長度」估計。
//!    論文沒寫兩者怎麼合併，這裡取乘積 W = L_max / θ_max（θ_max ∈ (0, π]）。
//! 2. Triangulation（3.2）：lobj 本來就是三角形網格，不需要。
//! 3. Clustering（3.3）：包圍盒以均勻格子切開，最長邊切成 `cells` 格（格子是正立方體），
//!    落在同一格的頂點成一個叢集；叢集依「第一個頂點出現的順序」編號（R 表、C 表）。
//! 4. Synthesis（3.4）：每個叢集一個代表頂點 SV：`WeightedMean` = 以 W 加權的重心（資料平滑）、
//!    `MaxWeight` = 取 W 最大的那個原頂點（不擾動保留下來的面，去細節）。
//! 5. Elimination（3.5）：三角形的三個頂點經 R 換成叢集後：三者相同 → 退化成點、兩個相同 → 退化成邊；
//!    去掉重複三角形（不論方向）、去掉被三角形包住的邊、去掉被邊 / 三角形包住的點，
//!    得到 ST（三角形）、SE（懸邊）、SP（孤點）。
//! 6. 法向量（3.6）只供繪圖，由檢視端自行計算，這裡不處理。
//!
//! 限制：輸出是 .lobj2（只有三角形），SE / SP 只回報數量、不寫入檔案。
//! 矩陣以 faer 為核心：頂點座標存成 n×3 的 `Mat<f64>`，叢集加總存成 k×3 的 `Mat<f64>`。

use std::collections::{HashMap, HashSet};

use faer::Mat;

use crate::simplify::Simplified;

/// 代表頂點的選法（論文 3.4）
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Representative {
    /// 以 W 加權的重心
    WeightedMean,
    /// W 最大的原頂點
    MaxWeight,
}

/// 3.1 Grading：每個頂點的權重。沒被任何三角形用到的頂點權重為 0（之後不參與叢集）。
pub fn grade(pos: &Mat<f64>, tris: &[[u32; 3]]) -> Vec<f64> {
    let n = pos.nrows();
    let mut nb: Vec<Vec<u32>> = vec![Vec::new(); n];
    for t in tris {
        for k in 0..3 {
            let (a, b) = (t[k], t[(k + 1) % 3]);
            if !nb[a as usize].contains(&b) {
                nb[a as usize].push(b);
            }
            if !nb[b as usize].contains(&a) {
                nb[b as usize].push(a);
            }
        }
    }
    let p = |i: usize| [pos[(i, 0)], pos[(i, 1)], pos[(i, 2)]];
    (0..n)
        .map(|v| {
            if nb[v].is_empty() {
                return 0.0;
            }
            let pv = p(v);
            // 相接邊的單位向量與最長邊
            let mut dirs: Vec<[f64; 3]> = Vec::with_capacity(nb[v].len());
            let mut lmax = 0.0f64;
            for &w in &nb[v] {
                let pw = p(w as usize);
                let d = [pw[0] - pv[0], pw[1] - pv[1], pw[2] - pv[2]];
                let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
                if l > 0.0 {
                    dirs.push([d[0] / l, d[1] / l, d[2] / l]);
                    lmax = lmax.max(l);
                }
            }
            // 兩兩夾角的最大值 = cos 的最小值對應的角度
            let mut min_cos = 1.0f64;
            for i in 0..dirs.len() {
                for j in i + 1..dirs.len() {
                    let c = dirs[i][0] * dirs[j][0] + dirs[i][1] * dirs[j][1] + dirs[i][2] * dirs[j][2];
                    min_cos = min_cos.min(c);
                }
            }
            let theta = min_cos.clamp(-1.0, 1.0).acos().max(1e-3); // 只有 1 條邊或全部同向時避免除以 0
            // 長度 0 的邊（重複點）也要給正的權重，加權重心才不會 0/0
            (lmax / theta).max(1e-12)
        })
        .collect()
}

/// 3.3 Clustering：回傳 R（每個頂點的叢集編號，未使用的頂點為 u32::MAX）與叢集數。
pub fn cluster(pos: &Mat<f64>, used: &[bool], cells: usize) -> (Vec<u32>, usize) {
    let n = pos.nrows();
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for i in (0..n).filter(|&i| used[i]) {
        for k in 0..3 {
            lo[k] = lo[k].min(pos[(i, k)]);
            hi[k] = hi[k].max(pos[(i, k)]);
        }
    }
    let mut r = vec![u32::MAX; n];
    if !lo[0].is_finite() {
        return (r, 0);
    }
    let ext = (0..3).map(|k| hi[k] - lo[k]).fold(0.0, f64::max);
    let size = if ext > 0.0 { ext / cells as f64 } else { 1.0 };
    let mut ids: HashMap<[u32; 3], u32> = HashMap::new();
    for i in (0..n).filter(|&i| used[i]) {
        let key = [0, 1, 2].map(|k| (((pos[(i, k)] - lo[k]) / size).floor().max(0.0) as u32).min(cells as u32 - 1));
        let next = ids.len() as u32;
        r[i] = *ids.entry(key).or_insert(next);
    }
    let k = ids.len();
    (r, k)
}

/// 完整流程。`cells` = 最長那一邊切幾格（≥ 1）。
pub fn vertex_cluster(verts: &[[f32; 3]], tris: &[[u32; 3]], cells: usize, rep: Representative) -> Simplified {
    let n = verts.len();
    let cells = cells.max(1);
    let pos = Mat::<f64>::from_fn(n, 3, |i, j| verts[i][j] as f64);
    // 略過越界 / 重複頂點的三角形
    let tris: Vec<[u32; 3]> = tris
        .iter()
        .copied()
        .filter(|t| t.iter().all(|&i| (i as usize) < n) && t[0] != t[1] && t[1] != t[2] && t[0] != t[2])
        .collect();

    let w = grade(&pos, &tris);
    let used: Vec<bool> = w.iter().map(|&x| x > 0.0).collect();
    let (r, k) = cluster(&pos, &used, cells);

    // 3.4 Synthesis
    let mut sv = Mat::<f64>::zeros(k, 3);
    let mut src = vec![u32::MAX; k]; // 代表頂點對應的原頂點（label / 顏色來源）
    match rep {
        Representative::WeightedMean => {
            let mut wsum = vec![0.0f64; k];
            for i in (0..n).filter(|&i| used[i]) {
                let c = r[i] as usize;
                wsum[c] += w[i];
                for j in 0..3 {
                    sv[(c, j)] += w[i] * pos[(i, j)];
                }
            }
            for c in 0..k {
                for j in 0..3 {
                    sv[(c, j)] /= wsum[c];
                }
            }
            // label / 顏色取離代表點最近的原頂點
            let mut best = vec![f64::INFINITY; k];
            for i in (0..n).filter(|&i| used[i]) {
                let c = r[i] as usize;
                let d: f64 = (0..3).map(|j| (pos[(i, j)] - sv[(c, j)]).powi(2)).sum();
                if d < best[c] {
                    best[c] = d;
                    src[c] = i as u32;
                }
            }
        }
        Representative::MaxWeight => {
            let mut best = vec![f64::NEG_INFINITY; k];
            for i in (0..n).filter(|&i| used[i]) {
                let c = r[i] as usize;
                if w[i] > best[c] {
                    best[c] = w[i];
                    src[c] = i as u32;
                }
            }
            for c in 0..k {
                for j in 0..3 {
                    sv[(c, j)] = pos[(src[c] as usize, j)];
                }
            }
        }
    }

    // 3.5 Elimination
    let mut seen_tri: HashSet<[u32; 3]> = HashSet::new();
    let mut st: Vec<[u32; 3]> = Vec::new();
    let mut edges: HashSet<(u32, u32)> = HashSet::new();
    let mut points: HashSet<u32> = HashSet::new();
    for t in &tris {
        let c = t.map(|v| r[v as usize]);
        if c[0] == c[1] && c[1] == c[2] {
            points.insert(c[0]);
        } else if c[0] == c[1] || c[1] == c[2] || c[0] == c[2] {
            let (a, b) = if c[0] == c[1] { (c[0], c[2]) } else if c[1] == c[2] { (c[0], c[1]) } else { (c[0], c[1]) };
            edges.insert((a.min(b), a.max(b)));
        } else {
            let mut key = c;
            key.sort_unstable();
            if seen_tri.insert(key) {
                st.push(c);
            }
        }
    }
    // 被三角形包住的邊不是懸邊；被邊或三角形用到的點不是孤點
    let mut tri_edges: HashSet<(u32, u32)> = HashSet::new();
    let mut in_tri = vec![false; k];
    for t in &st {
        for q in 0..3 {
            let (a, b) = (t[q], t[(q + 1) % 3]);
            tri_edges.insert((a.min(b), a.max(b)));
            in_tri[a as usize] = true;
        }
    }
    edges.retain(|e| !tri_edges.contains(e));
    let mut in_edge = vec![false; k];
    for &(a, b) in &edges {
        in_edge[a as usize] = true;
        in_edge[b as usize] = true;
    }
    points.retain(|&p| !in_tri[p as usize] && !in_edge[p as usize]);

    // 輸出：只留下 ST 用到的叢集頂點
    let mut remap = vec![u32::MAX; k];
    let mut out = Simplified { dangling_edges: edges.len(), isolated_points: points.len(), clusters: k, ..Default::default() };
    for t in &st {
        let mut nt = [0u32; 3];
        for q in 0..3 {
            let c = t[q] as usize;
            if remap[c] == u32::MAX {
                remap[c] = out.vertices.len() as u32;
                out.vertices.push([sv[(c, 0)] as f32, sv[(c, 1)] as f32, sv[(c, 2)] as f32]);
                out.src.push(src[c]);
            }
            nt[q] = remap[c];
        }
        out.triangles.push(nt);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// n×n 格點平面（z = 0）
    fn plane(n: usize) -> (Vec<[f32; 3]>, Vec<[u32; 3]>) {
        let mut v = Vec::new();
        for y in 0..=n {
            for x in 0..=n {
                v.push([x as f32, y as f32, 0.0]);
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

    #[test]
    fn grade_prefers_sharp_vertices() {
        // 四面體尖端：頂點 0 在 (0,0,10)，底面 3 點；尖端的相接邊夾角小 → 權重（含長邊）大於底面頂點
        let v = vec![[0., 0., 10.], [1., 0., 0.], [-0.5, 0.87, 0.], [-0.5, -0.87, 0.]];
        let t = vec![[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 3, 2]];
        let pos = Mat::<f64>::from_fn(4, 3, |i, j| v[i][j] as f64);
        let w = grade(&pos, &t);
        assert!(w.iter().all(|&x| x > 0.0));
        assert!(w[0] > w[1] && w[0] > w[2] && w[0] > w[3], "{w:?}");
    }

    #[test]
    fn unused_vertices_are_ignored() {
        let (mut v, t) = plane(2);
        v.push([100., 100., 100.]); // 沒被任何三角形使用，不該撐大包圍盒
        let s = vertex_cluster(&v, &t, 2, Representative::WeightedMean);
        assert!(s.vertices.iter().all(|p| p[0] <= 2.0 && p[1] <= 2.0));
    }

    #[test]
    fn plane_clusters_into_grid_cells() {
        let (v, t) = plane(8); // 9×9 頂點，範圍 0..8
        let s = vertex_cluster(&v, &t, 4, Representative::WeightedMean); // 每格 2 單位
        assert!(s.clusters <= 5 * 5, "最長邊切 4 格，頂點座標 0..8 最多落在 5 個格（含邊界）：{}", s.clusters);
        assert!(s.triangles.len() < t.len());
        assert!(s.vertices.iter().all(|p| p[2].abs() < 1e-6));
        no_degenerate_or_duplicate(&s);
    }

    fn no_degenerate_or_duplicate(s: &Simplified) {
        let mut seen = HashSet::new();
        for t in &s.triangles {
            assert!(t[0] != t[1] && t[1] != t[2] && t[0] != t[2], "退化三角形 {t:?}");
            assert!(t.iter().all(|&i| (i as usize) < s.vertices.len()));
            let mut k = *t;
            k.sort_unstable();
            assert!(seen.insert(k), "重複三角形 {t:?}");
        }
        assert_eq!(s.src.len(), s.vertices.len());
    }

    #[test]
    fn fine_grid_keeps_everything() {
        let (v, t) = plane(5);
        let s = vertex_cluster(&v, &t, 1000, Representative::MaxWeight);
        assert_eq!(s.triangles.len(), t.len());
        assert_eq!(s.vertices.len(), v.len());
        assert_eq!(s.dangling_edges + s.isolated_points, 0);
    }

    #[test]
    fn one_cell_collapses_to_nothing_but_a_point() {
        let (v, t) = plane(5);
        let s = vertex_cluster(&v, &t, 1, Representative::WeightedMean);
        assert!(s.triangles.is_empty());
        assert_eq!(s.isolated_points, 1);
        assert_eq!(s.clusters, 1);
    }

    #[test]
    fn thin_sheet_becomes_dangling_edge() {
        // 一個又細又長的三角形條：y 方向落在同一格 → 退化成邊，且沒有三角形包住它
        let v = vec![[0., 0., 0.], [10., 0., 0.], [0., 0.1, 0.], [10., 0.1, 0.]];
        let t = vec![[0, 1, 3], [0, 3, 2]];
        let s = vertex_cluster(&v, &t, 2, Representative::MaxWeight);
        assert!(s.triangles.is_empty());
        assert_eq!(s.dangling_edges, 1);
        assert_eq!(s.isolated_points, 0);
    }

    #[test]
    fn max_weight_keeps_original_positions_and_mean_stays_in_cell() {
        let (v, t) = plane(6);
        let a = vertex_cluster(&v, &t, 3, Representative::MaxWeight);
        for p in &a.vertices {
            assert!(v.contains(p), "MaxWeight 的代表點必須是原頂點：{p:?}");
        }
        let b = vertex_cluster(&v, &t, 3, Representative::WeightedMean);
        assert!(b.vertices.iter().all(|p| (0.0..=6.0).contains(&p[0]) && (0.0..=6.0).contains(&p[1])));
    }

    #[test]
    fn more_cells_means_more_faces_and_deterministic() {
        let (v, t) = plane(20);
        let counts: Vec<usize> = [2, 4, 8, 16].iter().map(|&c| vertex_cluster(&v, &t, c, Representative::WeightedMean).triangles.len()).collect();
        assert!(counts.windows(2).all(|w| w[0] <= w[1]), "{counts:?}");
        let a = vertex_cluster(&v, &t, 6, Representative::WeightedMean);
        let b = vertex_cluster(&v, &t, 6, Representative::WeightedMean);
        assert_eq!(a.triangles, b.triangles);
        assert_eq!(a.vertices, b.vertices);
    }

    /// 手動：`LOBJ_SIMPLIFY_FILE=檔案 cargo test --release real_file -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn real_file() {
        let Ok(path) = std::env::var("LOBJ_SIMPLIFY_FILE") else { return };
        let obj = lobj::load(std::path::Path::new(&path), None).unwrap();
        println!("原始：{} 頂點 {} 面", obj.vertices.len(), obj.triangles.len());
        for cells in [20, 40, 80, 160] {
            for rep in [Representative::WeightedMean, Representative::MaxWeight] {
                let t0 = std::time::Instant::now();
                let s = vertex_cluster(&obj.vertices, &obj.triangles, cells, rep);
                no_degenerate_or_duplicate(&s);
                println!("cells {cells} {rep:?}: {} 面 {} 頂點，叢集 {}，懸邊 {} 孤點 {}，{:.0} ms", s.triangles.len(), s.vertices.len(), s.clusters, s.dangling_edges, s.isolated_points, t0.elapsed().as_secs_f64() * 1000.0);
            }
        }
    }
}
