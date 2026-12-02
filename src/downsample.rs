//! 採樣（downsample）試作的後端。
//!
//! `POST /api/downsample`（只限本機、需 `X-Lobj-Requested`）
//!   body：`{ "path": 相對 --dir 的檔案, "jaw": "upper"|"lower"|null, "method": "random-vertex"|"area-random"|"fps"|"area-fps"|"area-yuksel", "count": N, "seed": S, "oversample"?: K, "normal"?: 度 }`
//!   回應：`{ "indices": [每點的 label 來源頂點索引], "points"?: [x,y,z,...], "faces"?: [三角形索引],
//!           "ms": 取樣耗時, "nn_mean", "nn_var", "csv": 寫入的 CSV 路徑 }`
//!
//! `indices`：前端已經有該檔的頂點 / 顏色 / label（同一份 `lobj::load`，順序相同），用它取顏色與 label。
//! - random-vertex：點就是原始頂點，沒有 `points` / `faces`。
//! - area-random：點在三角形內部，另外回傳 `points`（座標）與 `faces`（落在哪個三角形）；
//!   `indices` 是該三角形 3 個頂點中重心座標最大者（label 只從自己所在三角形的頂點取，
//!   不做空間最近鄰，避免兩顆靠很近但不相連的牙互相誤判）。
//! - fps：在原始頂點上做最遠點採樣（起點由 seed 決定），受頂點密度影響（平坦處頂點少 → 點也少）。
//! - area-fps：先面積加權過採樣 count × oversample 個點，再在這些點上做 FPS；
//!   label 規則同 area-random（候選點本身就帶著所在三角形與 label 來源頂點）。
//! - area-yuksel：同樣先面積加權過採樣，再用 Yuksel 2015 加權樣本淘汰留下 count 個（Poisson-disk / blue noise）。
//! - `normal`（fps / area-fps / area-yuksel）：法向量夾角 ≥ 此角度的兩點互不排擠（0 = 不使用），
//!   避免牙縫兩側等「近但面對面」的曲面互相擠掉採樣點。頂點 FPS 用頂點法向量，其餘用所在三角形法向量。
//!
//! `POST /api/downsample/csv`（同上限制）body `{ "path" }`：下載該檔對應的 downsamples.csv（text/csv；沒有則 404）。
//! `DELETE /api/downsample/csv`（同上限制）body `{ "path" }`：清空測試結果（刪除該 CSV；下次採樣會重建表頭）。
//!
//! 每做一次就在 `downsamples.csv` 附加一列（沒有就建立並寫表頭，UTF-8 含 BOM）。
//! 一個資料夾 = 一個病例，所以 CSV 放在「病例資料夾的上一層」（資料集資料夾），`case` 欄是病例資料夾名。

use std::io::Write;
use std::path::Path;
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

const REMOTE_MSG: &str = "downsample 會寫入伺服器上的 downsamples.csv，只在伺服器監聽本機位址或以 --admin 啟動時開放";
const CSV_NAME: &str = "downsamples.csv";
const HEADER: &str = "case,filename,vertices,triangles,target_points,time_ms,nn_mean,nn_var,method,param1,param2,param3";

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .route("/api/downsample", post(downsample))
        .route("/api/downsample/csv", post(csv_download).delete(csv_clear))
        .with_state(shared)
}

/// 採樣方法與參數。新增方法時：加一個 variant、`run` 與 `params` 各補一支。
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Method {
    /// 隨機頂點：從原始頂點中不重複地抽 count 個
    RandomVertex { count: usize, seed: u64 },
    /// 面積加權隨機：依三角形面積比例選三角形，再在三角形內均勻取一點（可重複落在同一個三角形）
    AreaRandom { count: usize, seed: u64 },
    /// 頂點最遠點採樣：從原始頂點中以 FPS 選 count 個（seed 決定起點）
    Fps { count: usize, seed: u64, normal_deg: u32 },
    /// 面積+FPS：面積加權過採樣 count × oversample 個點，再 FPS 縮減到 count 個
    AreaFps { count: usize, seed: u64, oversample: usize, normal_deg: u32 },
    /// 面積+Yuksel：面積加權過採樣 count × oversample 個點，再以 Yuksel 加權樣本淘汰留下 count 個
    AreaYuksel { count: usize, seed: u64, oversample: usize, normal_deg: u32 },
}

/// 採樣結果
#[derive(Debug, Default)]
pub struct Samples {
    /// 每點的 label / 顏色來源頂點
    pub indices: Vec<u32>,
    /// 新產生的點座標（None = 點就是 `indices` 指的原始頂點）
    pub points: Option<Vec<[f32; 3]>>,
    /// 每點落在哪個三角形（只有在三角形內取點的方法才有）
    pub faces: Option<Vec<u32>>,
}

impl Method {
    fn name(&self) -> &'static str {
        match self {
            Method::RandomVertex { .. } => "random-vertex",
            Method::AreaRandom { .. } => "area-random",
            Method::Fps { .. } => "fps",
            Method::AreaFps { .. } => "area-fps",
            Method::AreaYuksel { .. } => "area-yuksel",
        }
    }
    fn target(&self) -> usize {
        match *self {
            Method::RandomVertex { count, .. }
            | Method::AreaRandom { count, .. }
            | Method::Fps { count, .. }
            | Method::AreaFps { count, .. }
            | Method::AreaYuksel { count, .. } => count,
        }
    }
    /// CSV 的 param1..3（`名稱=值`）
    fn params(&self) -> Vec<String> {
        match *self {
            Method::RandomVertex { seed, .. } | Method::AreaRandom { seed, .. } => vec![format!("seed={seed}")],
            Method::Fps { seed, normal_deg, .. } => vec![format!("seed={seed}"), format!("normal={normal_deg}")],
            Method::AreaFps { seed, oversample, normal_deg, .. } | Method::AreaYuksel { seed, oversample, normal_deg, .. } => {
                vec![format!("seed={seed}"), format!("oversample={oversample}"), format!("normal={normal_deg}")]
            }
        }
    }
    pub fn run(&self, obj: &lobj::LabeledObject) -> Samples {
        match *self {
            Method::RandomVertex { count, seed } => {
                Samples { indices: random_vertices(obj.vertices.len(), count, seed), ..Default::default() }
            }
            Method::AreaRandom { count, seed } => area_random(&obj.vertices, &obj.triangles, count, seed),
            Method::Fps { count, seed, normal_deg } => {
                let vn = (normal_deg > 0).then(|| vertex_normals(&obj.vertices, &obj.triangles));
                let gate = vn.as_deref().and_then(|n| Gate::new(n, normal_deg));
                Samples { indices: fps(&obj.vertices, count, seed, gate), ..Default::default() }
            }
            Method::AreaFps { count, seed, oversample, normal_deg } => {
                area_fps(&obj.vertices, &obj.triangles, count, seed, oversample, normal_deg)
            }
            Method::AreaYuksel { count, seed, oversample, normal_deg } => {
                area_yuksel(&obj.vertices, &obj.triangles, count, seed, oversample, normal_deg)
            }
        }
    }
}

/// splitmix64：可重現的 PRNG（同 seed → 同結果）
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    /// [0, 1)
    fn unit(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }
    /// [0, n)
    fn below(&mut self, n: usize) -> usize {
        ((self.next() >> 11) as f64 / (1u64 << 53) as f64 * n as f64) as usize % n.max(1)
    }
}

/// 部分 Fisher–Yates：不重複抽 min(count, n) 個
pub fn random_vertices(n: usize, count: usize, seed: u64) -> Vec<u32> {
    let k = count.min(n);
    let mut idx: Vec<u32> = (0..n as u32).collect();
    let mut r = Rng(seed);
    for i in 0..k {
        let j = i + r.below(n - i);
        idx.swap(i, j);
    }
    idx.truncate(k);
    idx
}

fn tri_area(v: &[[f32; 3]], t: &[u32; 3]) -> f64 {
    let [a, b, c] = t.map(|i| v[i as usize].map(f64::from));
    let e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    let e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let x = e1[1] * e2[2] - e1[2] * e2[1];
    let y = e1[2] * e2[0] - e1[0] * e2[2];
    let z = e1[0] * e2[1] - e1[1] * e2[0];
    0.5 * (x * x + y * y + z * z).sqrt()
}

/// 面積加權隨機採樣（Osada et al. 2002）：
/// 1. 依面積累積和二分搜尋選三角形（面積為 0 的退化三角形不會被選到）；
/// 2. 三角形內均勻取點：`p = (1-√r1)A + √r1(1-r2)B + √r1·r2·C`；
/// 3. label 來源 = 該三角形 3 個頂點中重心座標最大者。
pub fn area_random(verts: &[[f32; 3]], tris: &[[u32; 3]], count: usize, seed: u64) -> Samples {
    let mut cum = Vec::with_capacity(tris.len());
    let mut total = 0.0f64;
    for t in tris {
        total += tri_area(verts, t);
        cum.push(total);
    }
    if total <= 0.0 || count == 0 {
        return Samples { indices: vec![], points: Some(vec![]), faces: Some(vec![]) };
    }
    let mut r = Rng(seed);
    let mut indices = Vec::with_capacity(count);
    let mut points = Vec::with_capacity(count);
    let mut faces = Vec::with_capacity(count);
    for _ in 0..count {
        let u = r.unit() * total;
        // 第一個 cum > u 的三角形（嚴格大於 → 面積 0 的三角形 cum 與前一個相同，不會被選到）
        let f = cum.partition_point(|&c| c <= u).min(tris.len() - 1);
        let t = tris[f];
        let s1 = r.unit().sqrt();
        let r2 = r.unit();
        let w = [1.0 - s1, s1 * (1.0 - r2), s1 * r2];
        let [a, b, c] = t.map(|i| verts[i as usize].map(f64::from));
        let p: [f32; 3] = std::array::from_fn(|k| (w[0] * a[k] + w[1] * b[k] + w[2] * c[k]) as f32);
        let best = (0..3).max_by(|&i, &j| w[i].total_cmp(&w[j])).unwrap();
        indices.push(t[best]);
        points.push(p);
        faces.push(f as u32);
    }
    Samples { indices, points: Some(points), faces: Some(faces) }
}

/// 法向量條件：兩點的（單位）法向量夾角 ≥ `normal_deg` 時視為「不同面」，互不排擠
/// （FPS 不互相縮短距離、Yuksel 權重為 0）。用來避免牙縫兩側、上下顎咬合面這類
/// 空間上很近但面對面的曲面互相擠掉採樣點。法向量為 0（退化）時一律視為相容。
#[derive(Clone, Copy)]
pub struct Gate<'a> {
    n: &'a [[f32; 3]],
    cos: f64,
}

impl<'a> Gate<'a> {
    /// `normal_deg` 為 0 或 ≥ 180 → 不使用（None）
    pub fn new(n: &'a [[f32; 3]], normal_deg: u32) -> Option<Self> {
        (normal_deg > 0 && normal_deg < 180).then(|| Gate { n, cos: (normal_deg as f64).to_radians().cos() })
    }
    /// 兩點是否會互相排擠
    fn ok(&self, i: usize, j: usize) -> bool {
        let (a, b) = (self.n[i], self.n[j]);
        let d = a[0] as f64 * b[0] as f64 + a[1] as f64 * b[1] as f64 + a[2] as f64 * b[2] as f64;
        d > self.cos || a == [0.0; 3] || b == [0.0; 3]
    }
}

fn normalize(v: [f64; 3]) -> [f32; 3] {
    let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    if l > 0.0 { v.map(|x| (x / l) as f32) } else { [0.0; 3] }
}

fn face_cross(v: &[[f32; 3]], t: &[u32; 3]) -> [f64; 3] {
    let [a, b, c] = t.map(|i| v[i as usize].map(f64::from));
    let e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    let e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
}

/// 三角形的單位法向量
pub fn face_normal(v: &[[f32; 3]], t: &[u32; 3]) -> [f32; 3] {
    normalize(face_cross(v, t))
}

/// 頂點法向量：相鄰三角形面積加權平均（未被三角形使用的頂點為 0）
pub fn vertex_normals(v: &[[f32; 3]], tris: &[[u32; 3]]) -> Vec<[f32; 3]> {
    let mut acc = vec![[0.0f64; 3]; v.len()];
    for t in tris {
        let c = face_cross(v, t);
        for &i in t {
            for a in 0..3 {
                acc[i as usize][a] += c[a];
            }
        }
    }
    acc.into_iter().map(normalize).collect()
}

fn bbox(p: &[[f64; 3]]) -> ([f64; 3], [f64; 3]) {
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for q in p {
        for a in 0..3 {
            lo[a] = lo[a].min(q[a]);
            hi[a] = hi[a].max(q[a]);
        }
    }
    (lo, [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]])
}

/// 均勻格子（CSR：`start[c]..start[c+1]` 是格子 c 的點），供 FPS / 樣本淘汰查半徑內的點
struct Grid {
    lo: [f64; 3],
    cell: f64,
    dim: [usize; 3],
    start: Vec<u32>,
    items: Vec<u32>,
}

impl Grid {
    /// `cell` 為建議邊長；格子總數上限約 4M
    fn new(p: &[[f64; 3]], cell: f64) -> Grid {
        let (lo, ext) = bbox(p);
        let mx = ext[0].max(ext[1]).max(ext[2]);
        let vol = ext[0].max(1e-9) * ext[1].max(1e-9) * ext[2].max(1e-9);
        let cell = cell.max((vol / 4.0e6).cbrt()).max(mx / 1024.0).max(1e-9);
        let dim = ext.map(|e| ((e / cell) as usize + 1).max(1));
        let mut g = Grid { lo, cell, dim, start: vec![0; dim[0] * dim[1] * dim[2] + 1], items: vec![0; p.len()] };
        let cid: Vec<usize> = p.iter().map(|q| g.key(std::array::from_fn(|a| g.axis(q[a], a)))).collect();
        for &c in &cid {
            g.start[c + 1] += 1;
        }
        for c in 0..g.start.len() - 1 {
            g.start[c + 1] += g.start[c];
        }
        let mut fill = g.start.clone();
        for (i, &c) in cid.iter().enumerate() {
            g.items[fill[c] as usize] = i as u32;
            fill[c] += 1;
        }
        g
    }
    fn axis(&self, v: f64, a: usize) -> usize {
        (((v - self.lo[a]) / self.cell).floor().max(0.0) as usize).min(self.dim[a] - 1)
    }
    fn key(&self, c: [usize; 3]) -> usize {
        (c[2] * self.dim[1] + c[1]) * self.dim[0] + c[0]
    }
    /// 對「可能」在 `c` 半徑 `r` 內的點呼叫 `f`（涵蓋 c±r 的格子；r = ∞ → 全部）；呼叫端自行算距離
    fn for_each_near(&self, c: &[f64; 3], r: f64, mut f: impl FnMut(usize)) {
        let range = |a: usize| {
            if r.is_finite() { (self.axis(c[a] - r, a), self.axis(c[a] + r, a)) } else { (0, self.dim[a] - 1) }
        };
        let ((x0, x1), (y0, y1), (z0, z1)) = (range(0), range(1), range(2));
        for z in z0..=z1 {
            for y in y0..=y1 {
                let row = self.key([0, y, z]);
                for cell in row + x0..=row + x1 {
                    for &j in &self.items[self.start[cell] as usize..self.start[cell + 1] as usize] {
                        f(j as usize);
                    }
                }
            }
        }
    }
}

/// Yuksel 2015 加權樣本淘汰（Sample Elimination for Generating Poisson Disk Sample Sets），回傳留下的點索引。
/// - `area`：取樣曲面的總面積（點在 2D 流形上）；`r_max = sqrt(area / (2√3·k))`（六角最密排列的半徑）；
/// - 權重 `w_ij = (1 - d̂_ij / 2r_max)^8`，只算 `d_ij < 2r_max` 的鄰居；
///   weight limiting：`d̂ = max(d, r_min)`，`r_min = r_max · (1 - (k/n)^1.5) · 0.65`；
/// - 每個點的權重 = 對鄰居權重和；反覆移除權重最大者（最大堆 + lazy deletion），並從其鄰居扣回，直到剩 k 個。
/// 距離為歐氏距離；不給 `gate` 時兩個靠很近、面對面的面也會互相排擠，給了則夾角過大的點對權重為 0。
/// 完全確定性（同輸入同輸出）。
pub fn yuksel_eliminate(pts: &[[f32; 3]], area: f64, count: usize, gate: Option<Gate>) -> Vec<u32> {
    let n = pts.len();
    if count >= n {
        return (0..n as u32).collect();
    }
    if count == 0 {
        return vec![];
    }
    // 依格子順序重排點，讓同一格 / 相鄰格的點在記憶體中相鄰（快數倍）；最後再對回原索引
    let raw: Vec<[f64; 3]> = pts.iter().map(|p| p.map(f64::from)).collect();
    let r_max0 = (area / (2.0 * 3f64.sqrt() * count as f64)).sqrt().max(1e-12);
    let perm = Grid::new(&raw, 2.0 * r_max0).items;
    let p64: Vec<[f64; 3]> = perm.iter().map(|&i| raw[i as usize]).collect();
    let pn: Vec<[f32; 3]> = gate.map(|g| perm.iter().map(|&i| g.n[i as usize]).collect()).unwrap_or_default();
    let gate = gate.map(|g| Gate { n: &pn, cos: g.cos });
    let r_max = (area / (2.0 * 3f64.sqrt() * count as f64)).sqrt().max(1e-12);
    let r_min = r_max * (1.0 - (count as f64 / n as f64).powf(1.5)) * 0.65;
    let d_lim = 2.0 * r_max;
    let grid = Grid::new(&p64, d_lim);
    let weight = |i: usize, j: usize| -> f64 {
        let (a, b) = (&p64[i], &p64[j]);
        let d2 = (a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2);
        if d2 >= d_lim * d_lim || gate.is_some_and(|g| !g.ok(i, j)) {
            return 0.0;
        }
        (1.0 - d2.sqrt().max(r_min) / d_lim).powi(8)
    };
    let mut w = vec![0.0f64; n];
    for i in 0..n {
        grid.for_each_near(&p64[i], d_lim, |j| {
            if j != i {
                w[i] += weight(i, j);
            }
        });
    }
    let mut removed = vec![false; n];
    let mut heap = IndexedMaxHeap::new(w);
    let mut left = n;
    while left > count {
        let i = heap.pop();
        removed[i] = true;
        left -= 1;
        grid.for_each_near(&p64[i], d_lim, |j| {
            if j == i || removed[j] {
                return;
            }
            let wij = weight(i, j);
            if wij > 0.0 {
                let v = (heap.key[j] - wij).max(0.0);
                heap.decrease(j, v);
            }
        });
    }
    let mut keep: Vec<u32> = (0..n).filter(|&i| !removed[i]).map(|i| perm[i]).collect();
    keep.sort_unstable();
    keep
}

/// 可降低鍵值的最大堆（索引式，`pos[i]` 記元素 i 在堆中的位置），大小固定為 n、不會堆積過期項目。
/// 同鍵值時索引小者優先。
struct IndexedMaxHeap {
    key: Vec<f64>,
    heap: Vec<u32>,
    pos: Vec<u32>,
}

impl IndexedMaxHeap {
    fn new(key: Vec<f64>) -> Self {
        let n = key.len();
        let mut h = IndexedMaxHeap { key, heap: (0..n as u32).collect(), pos: (0..n as u32).collect() };
        for i in (0..n / 2).rev() {
            h.down(i);
        }
        h
    }
    fn above(&self, a: u32, b: u32) -> bool {
        let (ka, kb) = (self.key[a as usize], self.key[b as usize]);
        ka > kb || (ka == kb && a < b)
    }
    fn swap(&mut self, x: usize, y: usize) {
        self.heap.swap(x, y);
        self.pos[self.heap[x] as usize] = x as u32;
        self.pos[self.heap[y] as usize] = y as u32;
    }
    fn down(&mut self, mut x: usize) {
        let n = self.heap.len();
        loop {
            let (l, r) = (2 * x + 1, 2 * x + 2);
            let mut m = x;
            if l < n && self.above(self.heap[l], self.heap[m]) {
                m = l;
            }
            if r < n && self.above(self.heap[r], self.heap[m]) {
                m = r;
            }
            if m == x {
                return;
            }
            self.swap(x, m);
            x = m;
        }
    }
    fn pop(&mut self) -> usize {
        let top = self.heap[0] as usize;
        let last = self.heap.len() - 1;
        self.swap(0, last);
        self.heap.pop();
        self.down(0);
        top
    }
    /// 把 i 的鍵改小（只會變小）
    fn decrease(&mut self, i: usize, v: f64) {
        self.key[i] = v;
        self.down(self.pos[i] as usize);
    }
}

/// 面積+Yuksel：`area_random` 過採樣 count × oversample 個點，再用 Yuksel 樣本淘汰留下 count 個。
pub fn area_yuksel(verts: &[[f32; 3]], tris: &[[u32; 3]], count: usize, seed: u64, oversample: usize, normal_deg: u32) -> Samples {
    let area: f64 = tris.iter().map(|t| tri_area(verts, t)).sum();
    let dense = area_random(verts, tris, count.saturating_mul(oversample.max(1)), seed);
    let pts = dense.points.unwrap_or_default();
    let faces = dense.faces.unwrap_or_default();
    let fnorm = sample_normals(verts, tris, &faces, normal_deg);
    let keep = yuksel_eliminate(&pts, area, count, Gate::new(&fnorm, normal_deg));
    Samples {
        indices: keep.iter().map(|&i| dense.indices[i as usize]).collect(),
        points: Some(keep.iter().map(|&i| pts[i as usize]).collect()),
        faces: Some(keep.iter().map(|&i| faces[i as usize]).collect()),
    }
}

/// 最遠點採樣（FPS），回傳被選中的點索引（依選取順序）。結果與樸素 O(n·k) 版本完全相同
/// （同距離時取索引小者），但用均勻格子 + 最大堆加速：
/// - `dist[i]` = 點 i 到已選集合的距離平方，只會變小；
/// - 選到 s 時，它的 `dist[s]` 是當下最大值 D²，其他點的 `dist` 都 ≤ D²，
///   所以只有離 s 不到 D 的點可能被更新 → 只掃 s 周圍半徑 D 內的格子；
/// - 更新過的點重新推進最大堆，彈出時若值已過期就丟掉（lazy deletion）。
/// 起點 = `Rng(seed)` 抽一個。
/// `gate`：法向量夾角過大的點對互不縮短距離（仍只會變小，上述剪枝依然正確）；
/// 沒有相容已選點的點距離維持 ∞，會優先被選到（等於各自獨立的面各自 FPS）。
pub fn fps(pts: &[[f32; 3]], count: usize, seed: u64, gate: Option<Gate>) -> Vec<u32> {
    use std::cmp::Reverse;
    use std::collections::BinaryHeap;
    let n = pts.len();
    let k = count.min(n);
    if k == 0 {
        return vec![];
    }
    let p64: Vec<[f64; 3]> = pts.iter().map(|p| p.map(f64::from)).collect();
    // 格子邊長 ≈ 最後的取樣間距（點在曲面上，近似 2D）
    let (_, ext) = bbox(&p64);
    let mut s = ext;
    s.sort_by(|a, b| b.total_cmp(a));
    let grid = Grid::new(&p64, (s[0] * s[1] / k as f64).sqrt());

    let mut dist = vec![f64::INFINITY; n];
    let mut chosen = vec![false; n];
    let mut out = Vec::with_capacity(k);
    // 堆的鍵：(距離平方的位元, Reverse(索引))；非負 f64 的位元順序與數值順序相同
    // 一開始所有點都以 ∞ 入堆：有法向條件時，與所有已選點都不相容的點永遠不會被更新，仍要能被選到
    let mut heap: BinaryHeap<(u64, Reverse<u32>)> = (0..n as u32).map(|j| (f64::INFINITY.to_bits(), Reverse(j))).collect();
    let mut next = (Rng(seed).below(n), f64::INFINITY);
    loop {
        let (sidx, d2max) = next;
        chosen[sidx] = true;
        out.push(sidx as u32);
        if out.len() == k {
            break;
        }
        let sp = p64[sidx];
        grid.for_each_near(&sp, d2max.sqrt(), |j| {
            if chosen[j] || gate.is_some_and(|g| !g.ok(sidx, j)) {
                return;
            }
            let q = &p64[j];
            let d2 = (q[0] - sp[0]).powi(2) + (q[1] - sp[1]).powi(2) + (q[2] - sp[2]).powi(2);
            if d2 < dist[j] {
                dist[j] = d2;
                heap.push((d2.to_bits(), Reverse(j as u32)));
            }
        });
        // 彈出目前最大且未過期的
        loop {
            let (bits, Reverse(j)) = heap.pop().expect("FPS 堆不該提早空掉");
            let j = j as usize;
            if !chosen[j] && dist[j].to_bits() == bits {
                next = (j, dist[j]);
                break;
            }
        }
    }
    out
}

/// 面積+FPS：`area_random` 過採樣 count × oversample 個點（各自帶著三角形與 label 來源頂點），
/// 再對這些點做 FPS 取 count 個。過採樣點的密度已與頂點密度無關，FPS 就不會偏向頂點密的地方。
pub fn area_fps(verts: &[[f32; 3]], tris: &[[u32; 3]], count: usize, seed: u64, oversample: usize, normal_deg: u32) -> Samples {
    let dense = area_random(verts, tris, count.saturating_mul(oversample.max(1)), seed);
    let pts = dense.points.unwrap_or_default();
    let faces = dense.faces.unwrap_or_default();
    // FPS 的起點用另一個 seed 流，避免與過採樣的亂數相關
    let fnorm = sample_normals(verts, tris, &faces, normal_deg);
    let pick = fps(&pts, count, seed ^ 0xA5A5_5A5A_F0F0_0F0F, Gate::new(&fnorm, normal_deg));
    Samples {
        indices: pick.iter().map(|&i| dense.indices[i as usize]).collect(),
        points: Some(pick.iter().map(|&i| pts[i as usize]).collect()),
        faces: Some(pick.iter().map(|&i| faces[i as usize]).collect()),
    }
}

/// 過採樣點的法向量 = 所在三角形的法向量（不使用法向量條件時回傳空陣列，不浪費時間）
fn sample_normals(verts: &[[f32; 3]], tris: &[[u32; 3]], faces: &[u32], normal_deg: u32) -> Vec<[f32; 3]> {
    if normal_deg == 0 || normal_deg >= 180 {
        return vec![];
    }
    let fnorm: Vec<[f32; 3]> = tris.iter().map(|t| face_normal(verts, t)).collect();
    faces.iter().map(|&f| fnorm[f as usize]).collect()
}

/// 每點到最近鄰（歐氏）距離的平均值與母體變異數。
/// 均勻格子加速：點在曲面上（近似 2D），格子邊長取 sqrt(最大兩軸面積 / 點數)，由內往外一圈圈搜，
/// 找到的距離 ≤ 已搜尋半徑即停。
pub fn nn_stats(pts: &[[f32; 3]]) -> (f64, f64) {
    let n = pts.len();
    if n < 2 {
        return (0.0, 0.0);
    }
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for p in pts {
        for a in 0..3 {
            lo[a] = lo[a].min(p[a] as f64);
            hi[a] = hi[a].max(p[a] as f64);
        }
    }
    let ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    let mut s = ext;
    s.sort_by(|a, b| b.total_cmp(a));
    let cell = (s[0] * s[1] / n as f64).sqrt().max(s[0] / 1024.0).max(1e-9);
    let dim = ext.map(|e| (e / cell) as i64 + 1);
    let cell_of = |p: &[f32; 3]| -> [i64; 3] {
        let mut c = [0i64; 3];
        for a in 0..3 {
            c[a] = (((p[a] as f64 - lo[a]) / cell) as i64).min(dim[a] - 1);
        }
        c
    };
    let key = |c: [i64; 3]| (c[2] * dim[1] + c[1]) * dim[0] + c[0];
    let mut grid: std::collections::HashMap<i64, Vec<u32>> = std::collections::HashMap::new();
    for (i, p) in pts.iter().enumerate() {
        grid.entry(key(cell_of(p))).or_default().push(i as u32);
    }
    let max_ring = *dim.iter().max().unwrap();
    let (mut sum, mut sum2) = (0.0f64, 0.0f64);
    for (i, p) in pts.iter().enumerate() {
        let g = cell_of(p);
        let mut best = f64::INFINITY;
        for r in 0..=max_ring {
            for dz in -r..=r {
                let z = g[2] + dz;
                if z < 0 || z >= dim[2] {
                    continue;
                }
                for dy in -r..=r {
                    let y = g[1] + dy;
                    if y < 0 || y >= dim[1] {
                        continue;
                    }
                    let shell = dz.abs() == r || dy.abs() == r;
                    let step = if shell || r == 0 { 1 } else { 2 * r };
                    let mut dx = -r;
                    while dx <= r {
                        let x = g[0] + dx;
                        dx += step;
                        if x < 0 || x >= dim[0] {
                            continue;
                        }
                        let Some(list) = grid.get(&key([x, y, z])) else { continue };
                        for &j in list {
                            if j as usize == i {
                                continue;
                            }
                            let q = &pts[j as usize];
                            let d2: f64 = (0..3).map(|a| (q[a] as f64 - p[a] as f64).powi(2)).sum();
                            best = best.min(d2);
                        }
                    }
                }
            }
            // 第 r 圈搜完，r*cell 以內的點都看過了
            if best <= (r as f64 * cell).powi(2) {
                break;
            }
        }
        let d = best.sqrt();
        sum += d;
        sum2 += d * d;
    }
    let mean = sum / n as f64;
    (mean, (sum2 / n as f64 - mean * mean).max(0.0))
}

fn csv_cell(s: &str) -> String {
    if s.contains([',', '"', '\n', '\r']) { format!("\"{}\"", s.replace('"', "\"\"")) } else { s.to_string() }
}

/// `<file 的病例資料夾的上一層>/downsamples.csv`
fn csv_path(file: &Path) -> std::path::PathBuf {
    let case_dir = file.parent().unwrap_or(Path::new("."));
    case_dir.parent().unwrap_or(case_dir).join(CSV_NAME)
}

/// 附加一列到 `csv_path(file)`；回傳 CSV 路徑。
fn append_csv(file: &Path, row: &[String]) -> std::io::Result<std::path::PathBuf> {
    let out = csv_path(file);
    let fresh = !out.exists();
    let mut f = std::fs::OpenOptions::new().create(true).append(true).open(&out)?;
    let mut text = String::new();
    if fresh {
        text.push('\u{FEFF}'); // BOM：Excel 開啟才不會亂碼
        text.push_str(HEADER);
        text.push_str("\r\n");
    }
    text.push_str(&row.iter().map(|c| csv_cell(c)).collect::<Vec<_>>().join(","));
    text.push_str("\r\n");
    f.write_all(text.as_bytes())?;
    Ok(out)
}

/// `normal`：法向量條件的角度（度），0 = 不使用；預設 0（舊的請求不受影響）
fn normal_deg(body: &serde_json::Value) -> Result<u32, &'static str> {
    let d = body.get("normal").and_then(|v| v.as_u64()).unwrap_or(0);
    if d > 180 {
        return Err("normal 必須在 0–180");
    }
    Ok(d as u32)
}

fn parse_method(body: &serde_json::Value) -> Result<Method, &'static str> {
    let count = body.get("count").and_then(|v| v.as_u64()).filter(|&c| c > 0).ok_or("count 必須是正整數")? as usize;
    let seed = body.get("seed").and_then(|v| v.as_u64()).unwrap_or(0);
    match body.get("method").and_then(|v| v.as_str()) {
        Some("random-vertex") => Ok(Method::RandomVertex { count, seed }),
        Some("area-random") => Ok(Method::AreaRandom { count, seed }),
        Some("fps") => Ok(Method::Fps { count, seed, normal_deg: normal_deg(body)? }),
        Some(m @ ("area-fps" | "area-yuksel")) => {
            let oversample = body.get("oversample").and_then(|v| v.as_u64()).unwrap_or(10);
            if !(1..=100).contains(&oversample) {
                return Err("oversample 必須在 1–100");
            }
            if count.saturating_mul(oversample as usize) > 20_000_000 {
                return Err("count × oversample 不可超過 2000 萬");
            }
            let oversample = oversample as usize;
            let normal_deg = normal_deg(body)?;
            Ok(if m == "area-fps" {
                Method::AreaFps { count, seed, oversample, normal_deg }
            } else {
                Method::AreaYuksel { count, seed, oversample, normal_deg }
            })
        }
        _ => Err("不支援的 method"),
    }
}

/// 由 body 的 `path`（相對 --dir 的模型檔）找出對應的 downsamples.csv。
fn csv_of_body(shared: &Shared, body: &serde_json::Value) -> Result<std::path::PathBuf, (StatusCode, String)> {
    let path = body.get("path").and_then(|v| v.as_str()).ok_or((StatusCode::BAD_REQUEST, "缺少 path".to_string()))?;
    let r = resolve_ex(&shared.root(), path, &AtomicBool::new(false), shared.local_only()).map_err(|(c, m)| (c, m.to_string()))?;
    if r.in_zip {
        return Err((StatusCode::BAD_REQUEST, "zip 內的檔案沒有 downsamples.csv".into()));
    }
    Ok(csv_path(&r.real))
}

async fn csv_download(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG) {
        return e.into_response();
    }
    let out = match csv_of_body(&shared, &body) {
        Ok(p) => p,
        Err(e) => return e.into_response(),
    };
    match tokio::fs::read(&out).await {
        Ok(bytes) => ([(header::CONTENT_TYPE, "text/csv; charset=utf-8")], bytes).into_response(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => (StatusCode::NOT_FOUND, format!("還沒有 {CSV_NAME}")).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("讀 {CSV_NAME} 失敗：{e}")).into_response(),
    }
}

async fn csv_clear(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG) {
        return e.into_response();
    }
    let out = match csv_of_body(&shared, &body) {
        Ok(p) => p,
        Err(e) => return e.into_response(),
    };
    let existed = match tokio::fs::remove_file(&out).await {
        Ok(()) => true,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("刪除 {CSV_NAME} 失敗：{e}")).into_response(),
    };
    let v = serde_json::json!({ "cleared": existed, "csv": out.to_string_lossy() });
    ([(header::CONTENT_TYPE, "application/json")], v.to_string()).into_response()
}

async fn downsample(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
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
    let method = match parse_method(&body) {
        Ok(m) => m,
        Err(m) => return (StatusCode::BAD_REQUEST, m).into_response(),
    };
    let root = shared.root();
    let unrestricted = shared.local_only();
    let job = move || -> Result<serde_json::Value, (StatusCode, String)> {
        let r = resolve_ex(&root, &path, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip {
            return Err((StatusCode::BAD_REQUEST, "zip 內的檔案無法寫 downsamples.csv（請先解壓縮）".into()));
        }
        if !r.real.is_file() {
            return Err((StatusCode::BAD_REQUEST, "不是檔案".into()));
        }
        let obj = lobj::load(&r.real, jaw).map_err(|e| (StatusCode::UNPROCESSABLE_ENTITY, e.to_string()))?;

        let t0 = Instant::now();
        let samples = method.run(&obj);
        let ms = t0.elapsed().as_secs_f64() * 1000.0;

        let pts: Vec<[f32; 3]> = match &samples.points {
            Some(p) => p.clone(),
            None => samples.indices.iter().map(|&i| obj.vertices[i as usize]).collect(),
        };
        let (nn_mean, nn_var) = nn_stats(&pts);

        let name = |p: Option<&Path>| p.and_then(|p| p.file_name()).map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
        let mut row = vec![
            name(r.real.parent()),
            name(Some(&r.real)),
            obj.vertices.len().to_string(),
            obj.triangles.len().to_string(),
            method.target().to_string(),
            format!("{ms:.3}"),
            format!("{nn_mean:.6}"),
            format!("{nn_var:.8}"),
            method.name().to_string(),
        ];
        let mut params = method.params();
        params.resize(3, String::new());
        row.extend(params);
        let csv = append_csv(&r.real, &row).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("寫 {CSV_NAME} 失敗：{e}")))?;
        let mut out = serde_json::json!({
            "indices": samples.indices,
            "ms": ms,
            "nn_mean": nn_mean,
            "nn_var": nn_var,
            "csv": csv.to_string_lossy(),
        });
        if let Some(p) = &samples.points {
            out["points"] = p.iter().flatten().copied().collect::<Vec<f32>>().into();
        }
        if let Some(f) = samples.faces {
            out["faces"] = f.into();
        }
        Ok(out)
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

    #[test]
    fn random_vertices_unique_and_reproducible() {
        let a = random_vertices(1000, 100, 7);
        assert_eq!(a.len(), 100);
        let mut s = a.clone();
        s.sort();
        s.dedup();
        assert_eq!(s.len(), 100);
        assert_eq!(a, random_vertices(1000, 100, 7));
        assert_ne!(a, random_vertices(1000, 100, 8));
        assert_eq!(random_vertices(10, 50, 1).len(), 10);
    }

    #[test]
    fn area_random_weights_by_area_and_labels_from_own_triangle() {
        // 兩個不相連的三角形：大的面積是小的 9 倍，且彼此很近（模擬兩顆牙）
        let verts = vec![
            [0.0, 0.0, 0.0], [3.0, 0.0, 0.0], [0.0, 3.0, 0.0], // 大三角形 0：頂點 0,1,2
            [3.05, 0.0, 0.0], [4.05, 0.0, 0.0], [3.05, 1.0, 0.0], // 小三角形 1：頂點 3,4,5
            [9.0, 9.0, 9.0], // 退化三角形用
        ];
        let tris = vec![[0, 1, 2], [3, 4, 5], [6, 6, 6]];
        let s = area_random(&verts, &tris, 10000, 5);
        let faces = s.faces.as_ref().unwrap();
        let pts = s.points.as_ref().unwrap();
        assert_eq!(faces.len(), 10000);
        assert!(faces.iter().all(|&f| f != 2), "退化三角形不該被選到");
        let small = faces.iter().filter(|&&f| f == 1).count() as f64 / 10000.0;
        assert!((small - 0.1).abs() < 0.015, "{small}");
        for ((&f, &v), p) in faces.iter().zip(&s.indices).zip(pts) {
            // label 來源頂點必在自己的三角形（大三角形的點不會拿到小三角形的頂點，反之亦然）
            assert!(tris[f as usize].contains(&v));
            assert_eq!(p[2], 0.0);
        }
        // 可重現
        assert_eq!(area_random(&verts, &tris, 100, 5).indices, area_random(&verts, &tris, 100, 5).indices);
    }

    /// 樸素 O(n·k) FPS，用來對照
    fn fps_naive(pts: &[[f32; 3]], count: usize, seed: u64, gate: Option<Gate>) -> Vec<u32> {
        let n = pts.len();
        let k = count.min(n);
        let mut dist = vec![f64::INFINITY; n];
        let mut out = vec![];
        let mut s = Rng(seed).below(n);
        while out.len() < k {
            out.push(s as u32);
            dist[s] = -1.0;
            let p = pts[s].map(f64::from);
            let mut best = (f64::NEG_INFINITY, 0);
            for j in 0..n {
                if dist[j] >= 0.0 {
                    if gate.is_some_and(|g| !g.ok(s, j)) {
                        if dist[j] > best.0 {
                            best = (dist[j], j);
                        }
                        continue;
                    }
                    let q = pts[j].map(f64::from);
                    let d2 = (q[0] - p[0]).powi(2) + (q[1] - p[1]).powi(2) + (q[2] - p[2]).powi(2);
                    dist[j] = dist[j].min(d2);
                    if dist[j] > best.0 {
                        best = (dist[j], j);
                    }
                }
            }
            s = best.1;
        }
        out
    }

    #[test]
    fn fps_matches_naive() {
        let mut r = Rng(11);
        // 不均勻：一半的點擠在小區域
        let pts: Vec<[f32; 3]> = (0..3000)
            .map(|i| {
                let s = if i % 2 == 0 { 1.0 } else { 20.0 };
                [r.unit() as f32 * s, r.unit() as f32 * s * 0.7, r.unit() as f32 * 0.3]
            })
            .collect();
        for (k, seed) in [(1, 0), (50, 1), (400, 2), (3000, 3), (5000, 4)] {
            assert_eq!(fps(&pts, k, seed, None), fps_naive(&pts, k, seed, None), "k={k}");
        }
        // 有重複點也不出錯
        let dup = vec![[1.0f32, 2.0, 3.0]; 20];
        assert_eq!(fps(&dup, 20, 0, None).len(), 20);
    }

    #[test]
    fn area_fps_more_uniform_and_labels_from_own_triangle() {
        // 一個 10×10 正方形，左半切得很細（頂點密）、右半只有 2 個三角形
        let mut verts = vec![];
        let mut tris = vec![];
        let m = 40;
        for j in 0..=m {
            for i in 0..=m {
                verts.push([i as f32 * 5.0 / m as f32, j as f32 * 10.0 / m as f32, 0.0]);
            }
        }
        let id = |i: usize, j: usize| (j * (m + 1) + i) as u32;
        for j in 0..m {
            for i in 0..m {
                tris.push([id(i, j), id(i + 1, j), id(i + 1, j + 1)]);
                tris.push([id(i, j), id(i + 1, j + 1), id(i, j + 1)]);
            }
        }
        let b = verts.len() as u32;
        verts.extend([[10.0, 0.0, 0.0], [10.0, 10.0, 0.0]]);
        tris.push([id(m, 0), b, b + 1]);
        tris.push([id(m, 0), b + 1, id(m, m)]);

        let s = area_fps(&verts, &tris, 400, 3, 10, 0);
        let pts = s.points.as_ref().unwrap();
        let right = pts.iter().filter(|p| p[0] > 5.0).count() as f64 / pts.len() as f64;
        assert!((right - 0.5).abs() < 0.08, "area-fps 右半比例 {right}");
        for ((&f, &v), _) in s.faces.as_ref().unwrap().iter().zip(&s.indices).zip(pts) {
            assert!(tris[f as usize].contains(&v));
        }
        // 頂點 FPS：右半只有 2 個頂點可選
        let v = fps(&verts, 400, 3, None);
        assert!(v.iter().filter(|&&i| verts[i as usize][0] > 5.0).count() <= 2);
        // area-fps 的最近鄰變異應小於 area-random
        let (_, var_fps) = nn_stats(pts);
        let (_, var_rand) = nn_stats(area_random(&verts, &tris, 400, 3).points.as_ref().unwrap());
        assert!(var_fps < var_rand * 0.5, "{var_fps} vs {var_rand}");
    }

    #[test]
    fn yuksel_uniform_exact_count_and_deterministic() {
        // 10×10 正方形兩個三角形，過採樣 10 倍
        let verts = vec![[0.0, 0.0, 0.0], [10.0, 0.0, 0.0], [10.0, 10.0, 0.0], [0.0, 10.0, 0.0]];
        let tris = vec![[0, 1, 2], [0, 2, 3]];
        let s = area_yuksel(&verts, &tris, 500, 4, 10, 0);
        let pts = s.points.as_ref().unwrap();
        assert_eq!(pts.len(), 500);
        for (&f, &v) in s.faces.as_ref().unwrap().iter().zip(&s.indices) {
            assert!(tris[f as usize].contains(&v));
        }
        let (m_y, v_y) = nn_stats(pts);
        let (m_f, v_f) = nn_stats(area_fps(&verts, &tris, 500, 4, 10, 0).points.as_ref().unwrap());
        let (m_r, v_r) = nn_stats(area_random(&verts, &tris, 500, 4).points.as_ref().unwrap());
        let cv = |m: f64, v: f64| v.sqrt() / m;
        assert!(cv(m_y, v_y) < cv(m_r, v_r) * 0.5, "yuksel {} random {}", cv(m_y, v_y), cv(m_r, v_r));
        // blue noise 的最近鄰距平均約為 r_max 的 1.5 倍以上（隨機只有約 0.5·sqrt(A/n)）
        assert!(m_y > m_r * 1.4, "{m_y} vs {m_r} (fps {m_f} {v_f})");
        assert_eq!(area_yuksel(&verts, &tris, 500, 4, 10, 0).indices, s.indices);
        // count ≥ 候選數 → 全留
        assert_eq!(yuksel_eliminate(&[[0.0; 3]; 5], 1.0, 9, None).len(), 5);
    }

    /// 兩片 10×10 的平板面對面、相距 0.1（模擬牙縫兩側），網格切得很細
    fn facing_plates() -> (Vec<[f32; 3]>, Vec<[u32; 3]>) {
        let (mut v, mut t) = (vec![], vec![]);
        let m = 20;
        for (z, flip) in [(0.0f32, false), (0.1, true)] {
            let b = v.len() as u32;
            for j in 0..=m {
                for i in 0..=m {
                    v.push([i as f32 * 10.0 / m as f32, j as f32 * 10.0 / m as f32, z]);
                }
            }
            let id = |i: usize, j: usize| b + (j * (m + 1) + i) as u32;
            for j in 0..m {
                for i in 0..m {
                    let (a, b2, c, d) = (id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
                    if flip {
                        t.push([a, c, b2]);
                        t.push([a, d, c]);
                    } else {
                        t.push([a, b2, c]);
                        t.push([a, c, d]);
                    }
                }
            }
        }
        (v, t)
    }

    /// 每片平板各自的最近鄰 CV（只在同一片上找最近鄰），取兩片中較大者
    fn per_plate_cv(pts: &[[f32; 3]]) -> (f64, usize) {
        let lo: Vec<[f32; 3]> = pts.iter().copied().filter(|p| p[2] < 0.05).collect();
        let hi: Vec<[f32; 3]> = pts.iter().copied().filter(|p| p[2] >= 0.05).collect();
        let cv = |p: &[[f32; 3]]| {
            let (m, v) = nn_stats(p);
            v.sqrt() / m
        };
        (cv(&lo).max(cv(&hi)), lo.len())
    }

    #[test]
    fn normal_gate_keeps_facing_surfaces_independent() {
        let (v, t) = facing_plates();
        // 法向量：下板 +z、上板 -z
        assert!(face_normal(&v, &t[0])[2] > 0.99 && face_normal(&v, &t[t.len() - 1])[2] < -0.99);
        for (name, off, on) in [
            ("area-yuksel", area_yuksel(&v, &t, 400, 2, 10, 0), area_yuksel(&v, &t, 400, 2, 10, 90)),
            ("area-fps", area_fps(&v, &t, 400, 2, 10, 0), area_fps(&v, &t, 400, 2, 10, 90)),
        ] {
            let (cv_off, _) = per_plate_cv(off.points.as_ref().unwrap());
            let (cv_on, n_lo) = per_plate_cv(on.points.as_ref().unwrap());
            assert!((n_lo as i64 - 200).abs() <= 10, "{name} 下板 {n_lo} 點");
            assert!(cv_on < cv_off * 0.7, "{name}: 有法向條件 {cv_on} vs 無 {cv_off}");
        }
        // 頂點 FPS + 法向條件：仍與樸素版一致
        let vn = vertex_normals(&v, &t);
        let g = Gate::new(&vn, 90);
        for k in [10, 300, 800] {
            assert_eq!(fps(&v, k, 5, g), fps_naive(&v, k, 5, g), "k={k}");
        }
        // 0 / 180 = 不使用
        assert!(Gate::new(&vn, 0).is_none() && Gate::new(&vn, 180).is_none());
    }

    #[test]
    fn nn_stats_regular_grid() {
        // 10×10 平面格點，間距 0.5：每點最近鄰都是 0.5，變異數 0
        let pts: Vec<[f32; 3]> = (0..100).map(|i| [(i % 10) as f32 * 0.5, (i / 10) as f32 * 0.5, 0.0]).collect();
        let (m, v) = nn_stats(&pts);
        assert!((m - 0.5).abs() < 1e-6, "{m}");
        assert!(v < 1e-9);
    }

    #[test]
    fn nn_stats_matches_brute_force() {
        let mut r = Rng(3);
        let pts: Vec<[f32; 3]> =
            (0..500).map(|_| [r.below(10000) as f32 / 100.0, r.below(10000) as f32 / 300.0, r.below(100) as f32 / 50.0]).collect();
        let brute: Vec<f64> = pts
            .iter()
            .enumerate()
            .map(|(i, p)| {
                pts.iter()
                    .enumerate()
                    .filter(|&(j, _)| j != i)
                    .map(|(_, q)| (0..3).map(|a| (q[a] as f64 - p[a] as f64).powi(2)).sum::<f64>().sqrt())
                    .fold(f64::INFINITY, f64::min)
            })
            .collect();
        let bm = brute.iter().sum::<f64>() / brute.len() as f64;
        let (m, _) = nn_stats(&pts);
        assert!((m - bm).abs() < 1e-9, "{m} vs {bm}");
    }

    #[test]
    fn csv_append_header_once() {
        let dir = std::env::temp_dir().join(format!("lobj-ds-test-{}", std::process::id()));
        let case = dir.join("case01");
        std::fs::create_dir_all(&case).unwrap();
        let f = case.join("lower.lobj2");
        let row: Vec<String> = ["case01", "lower.lobj2", "1", "2", "3", "0.1", "0.2", "0.3", "random-vertex", "seed=1", "", ""]
            .map(String::from)
            .to_vec();
        let out = append_csv(&f, &row).unwrap();
        append_csv(&f, &row).unwrap();
        let text = std::fs::read_to_string(&out).unwrap();
        assert_eq!(out, dir.join(CSV_NAME));
        assert_eq!(text.matches("case,filename").count(), 1);
        assert_eq!(text.lines().count(), 3);
        std::fs::remove_dir_all(&dir).ok();
    }
}

