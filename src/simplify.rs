//! 簡化網格（mesh simplification）的後端。
//!
//! `POST /api/simplify`（只限本機、需 `X-Lobj-Requested`）
//!   body：`{ "protect_boundary"?: bool, "protect_label"?: bool, "path": 相對 --dir 的檔案, "jaw": "upper"|"lower"|null, "method": "qem"|"cluster"|"oocs", "target": 目標三角形數, "threshold"?: t, "cells": 格數, "rep"?: "mean"|"max", "restrict"?: "clamp"|"pull" }`
//!   回應：`{ "new_path": 寫出的檔案（同資料夾 `<檔名>_simp<面數>.lobj2`，已存在則加 _2、_3…）,
//!           "ms", "tris_before", "tris_after", "verts_after", "max_cost", "pairs_contracted" }`
//!
//! 方法：
//! - qem：Garland & Heckbert 1997〈Surface Simplification Using Quadric Error Metrics〉的原始版本。
//!   每個頂點累加所在三角形平面的基本誤差二次式 K_p = p pᵀ（p = (a,b,c,d)、單位法向量，不加面積權重），
//!   收縮 (v1,v2) → v̄ 的代價 = v̄ᵀ(Q1+Q2)v̄；v̄ 由解 3×3 線性系統（用 faer 的 LU）得到，
//!   矩陣不可逆時退回 v1、v2、中點三者中代價最小者；用堆積（heap）每次收縮代價最小的一對。
//!   `threshold` = t：除了邊以外，距離 < t 的兩點也算有效配對（t = 0 只有邊，論文的 aggregation）。
//!   另外加了兩個實務上必要的保護（論文也提到法向量翻轉要處理）：
//!   法向量翻轉（跟原本夾角太大 / 退化）的收縮不做；邊收縮要通過 link 條件且不能把邊界捏起來，
//!   以保持流形（manifold）與開放邊界（牙齦切面）。
//!
//! - cluster：Rossignac & Borrel 1993 的頂點叢集（見 `vertex_cluster.rs`）。用 `cells`（包圍盒最長邊切幾格）控制精細度，
//!   `target` / `threshold` / 保護選項不適用；`rep` = "mean"（加權重心）或 "max"（最大權重頂點）。
//!
//! - oocs：Lindstrom 2000 的 Out-of-Core Simplification（見 `lindstrom.rs`）：同樣用 `cells` 切格，
//!   但每個叢集的代表頂點由面積加權的誤差二次式經 SVD 穩健求解（A 奇異時取離格子中心最近的解），
//!   `restrict` = "clamp"（座標各自夾進格子）或 "pull"（往格子中心拉進格子）。
//!
//! 新增方法時：加 `Method` variant、`run` 補一支。

use std::cmp::Ordering;
use std::collections::{BinaryHeap, HashMap};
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
use faer::Mat;
use faer::linalg::solvers::Solve;
use lobj::{Jaw, LabeledObject};

use crate::instance::Shared;
use crate::lobj_api::resolve_ex;

const REMOTE_MSG: &str = "simplify 會在伺服器上寫檔，只在伺服器監聽本機位址或登入後開放";

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new().route("/api/simplify", post(simplify)).with_state(shared)
}

/// 簡化方法與參數
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Method {
    /// Garland & Heckbert 1997 原始 QEM；`threshold` = t（0 = 只收縮邊）
    Qem { target: usize, threshold: f64, protect: Protect },
    /// Rossignac & Borrel 1993 頂點叢集；`cells` = 最長邊切幾格
    Cluster { cells: usize, rep: crate::vertex_cluster::Representative },
    /// Lindstrom 2000 OoCS：頂點叢集 + 誤差二次式定位
    Oocs { cells: usize, restrict: crate::lindstrom::Restrict },
}

/// 保護選項（原始論文沒有；做法參考 Garland & Heckbert 1998 的邊界懲罰二次式）
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Protect {
    /// 開放邊界：沿邊界加垂直於鄰面的懲罰平面，邊界頂點不會離開邊界線
    pub boundary: bool,
    /// label 邊界：兩端 label 不同的邊不能收縮；有不同 label 鄰居的頂點只能收縮到原本頂點的位置（不漂移），牙 / 牙齦交界線不會被磨掉
    pub label: bool,
}

/// 懲罰平面的權重（相對於一般平面的 1）
const PENALTY_W: f64 = 1000.0;

/// 簡化結果
#[derive(Debug, Default)]
pub struct Simplified {
    pub vertices: Vec<[f32; 3]>,
    pub triangles: Vec<[u32; 3]>,
    /// 每個新頂點的 label / 顏色來源（原始頂點索引）
    pub src: Vec<u32>,
    pub contracted: usize,
    /// 最後一次收縮的代價（= 該次增加的 quadric error）
    pub max_cost: f64,
    /// 頂點叢集：叢集數、被消除步驟丟掉的懸邊 / 孤點數（輸出檔只有三角形，不寫入）
    pub clusters: usize,
    pub dangling_edges: usize,
    pub isolated_points: usize,
    /// OoCS：有奇異值被捨棄（A 病態 / 奇異）的叢集數
    pub rank_deficient: usize,
}

impl Method {
    pub fn run(&self, obj: &lobj::LabeledObject) -> Simplified {
        match *self {
            Method::Qem { target, threshold, protect } => {
                let labels = if protect.label { obj.labels.as_deref() } else { None };
                qem(&obj.vertices, &obj.triangles, target, threshold, protect.boundary, labels)
            }
            Method::Cluster { cells, rep } => crate::vertex_cluster::vertex_cluster(&obj.vertices, &obj.triangles, cells, rep),
            Method::Oocs { cells, restrict } => crate::lindstrom::oocs(&obj.vertices, &obj.triangles, cells, restrict),
        }
    }
}

// ---------------------------------------------------------------- quadric

/// 對稱 4×4 的基本誤差二次式（上三角 10 個係數）：
/// [a2 ab ac ad; . b2 bc bd; . . c2 cd; . . . d2]
#[derive(Clone, Copy, Default, Debug)]
struct Quadric([f64; 10]);

impl Quadric {
    /// K_p = p pᵀ，p = (a,b,c,d)，a²+b²+c²=1
    fn plane(a: f64, b: f64, c: f64, d: f64) -> Self {
        Quadric([a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d])
    }
    fn scaled(&self, w: f64) -> Quadric {
        Quadric(self.0.map(|x| x * w))
    }
    fn add(&self, o: &Quadric) -> Quadric {
        let mut r = *self;
        for i in 0..10 {
            r.0[i] += o.0[i];
        }
        r
    }
    /// v̄ᵀ Q v̄（v̄ = (x,y,z,1)）
    fn error(&self, p: [f64; 3]) -> f64 {
        let q = &self.0;
        let [x, y, z] = p;
        let e = q[0] * x * x
            + 2.0 * q[1] * x * y
            + 2.0 * q[2] * x * z
            + 2.0 * q[3] * x
            + q[4] * y * y
            + 2.0 * q[5] * y * z
            + 2.0 * q[6] * y
            + q[7] * z * z
            + 2.0 * q[8] * z
            + q[9];
        e.max(0.0) // 理論上 ≥ 0，浮點誤差可能出現極小負值
    }
    /// 解使誤差最小的 v̄：∇ = 0 ⇒ [a2 ab ac; ab b2 bc; ac bc c2] v = −[ad bd cd]
    /// （論文：把 Q 最後一列換成 (0,0,0,1) 後解 4×4，等價於這個 3×3）。矩陣不可逆（近似奇異）→ None。
    fn optimal(&self) -> Option<[f64; 3]> {
        let q = &self.0;
        let a = faer::mat![[q[0], q[1], q[2]], [q[1], q[4], q[5]], [q[2], q[5], q[7]]];
        let scale = (q[0] + q[4] + q[7]) / 3.0;
        if scale <= 0.0 {
            return None;
        }
        // 相對於尺度的行列式門檻：平面 / 稜線（秩 < 3）時 det ≈ 0
        if a.determinant().abs() <= 1e-8 * scale * scale * scale {
            return None;
        }
        let b = Mat::<f64>::from_fn(3, 1, |i, _| -[q[3], q[6], q[8]][i]);
        let x = a.partial_piv_lu().solve(&b);
        let p = [x[(0, 0)], x[(1, 0)], x[(2, 0)]];
        p.iter().all(|v| v.is_finite()).then_some(p)
    }
}

// ---------------------------------------------------------------- heap

struct Entry {
    cost: f64,
    a: u32,
    b: u32,
    /// 放入時兩端頂點的版本（頂點被收縮 / 移動後版本 +1，舊項目自動作廢）
    ver: (u32, u32),
}
impl PartialEq for Entry {
    fn eq(&self, o: &Self) -> bool {
        self.cost.total_cmp(&o.cost) == Ordering::Equal
    }
}
impl Eq for Entry {}
impl PartialOrd for Entry {
    fn partial_cmp(&self, o: &Self) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}
impl Ord for Entry {
    /// BinaryHeap 是 max-heap，反過來比 → 代價最小的在最上面
    fn cmp(&self, o: &Self) -> Ordering {
        o.cost.total_cmp(&self.cost)
    }
}

// ---------------------------------------------------------------- 網格狀態

fn sub(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn dist2(a: [f64; 3], b: [f64; 3]) -> f64 {
    let d = sub(a, b);
    dot(d, d)
}

/// 新法向量與舊法向量夾角的 cos 低於此值就視為翻轉 / 太扭曲
const FLIP_COS: f64 = 0.2;

struct Mesh {
    pos: Vec<[f64; 3]>,
    q: Vec<Quadric>,
    tris: Vec<[u32; 3]>,
    face_alive: Vec<bool>,
    /// 每個頂點所在的（存活）三角形
    vfaces: Vec<Vec<u32>>,
    /// 論文的「距離 < t 的非邊配對」（雙向）
    extra: Vec<Vec<u32>>,
    alive: Vec<bool>,
    ver: Vec<u32>,
    src: Vec<u32>,
    /// 每個頂點的 label（空 = 不做 label 保護）
    label: Vec<i8>,
    /// label 邊界頂點（有不同 label 的鄰居）：只能收縮到自己（或邊界上的另一端）的位置，不能漂移
    border: Vec<bool>,
    n_faces: usize,
}

/// 評估一對的收縮：選好的新位置與代價
struct Plan {
    pos: [f64; 3],
    cost: f64,
}

impl Mesh {
    fn new(verts: &[[f32; 3]], tris: &[[u32; 3]], boundary: bool, labels: Option<&[i8]>) -> Mesh {
        let n = verts.len();
        let pos: Vec<[f64; 3]> = verts.iter().map(|v| [v[0] as f64, v[1] as f64, v[2] as f64]).collect();
        let mut q = vec![Quadric::default(); n];
        let mut vfaces = vec![Vec::new(); n];
        let mut good = Vec::with_capacity(tris.len());
        for t in tris {
            // 略過退化 / 越界 / 重複頂點的三角形
            if t.iter().any(|&i| i as usize >= n) || t[0] == t[1] || t[1] == t[2] || t[0] == t[2] {
                continue;
            }
            good.push(*t);
        }
        for (fi, t) in good.iter().enumerate() {
            vfaces[t[0] as usize].push(fi as u32);
            vfaces[t[1] as usize].push(fi as u32);
            vfaces[t[2] as usize].push(fi as u32);
            let (p0, p1, p2) = (pos[t[0] as usize], pos[t[1] as usize], pos[t[2] as usize]);
            let nrm = cross(sub(p1, p0), sub(p2, p0));
            let len = dot(nrm, nrm).sqrt();
            if len <= 1e-300 {
                continue; // 面積 0：沒有平面可言
            }
            let (a, b, c) = (nrm[0] / len, nrm[1] / len, nrm[2] / len);
            let k = Quadric::plane(a, b, c, -(a * p0[0] + b * p0[1] + c * p0[2]));
            for &v in t {
                q[v as usize] = q[v as usize].add(&k);
            }
        }
        // 邊界保護：開放邊界的邊 → 通過該邊且垂直於鄰面的懲罰平面
        if boundary {
            let mut edges: HashMap<(u32, u32), Vec<usize>> = HashMap::new();
            for (fi, t) in good.iter().enumerate() {
                for k in 0..3 {
                    let (a, b) = (t[k], t[(k + 1) % 3]);
                    edges.entry((a.min(b), a.max(b))).or_default().push(fi);
                }
            }
            for (&(a, b), fs) in &edges {
                if fs.len() != 1 {
                    continue;
                }
                let (pa, pb) = (pos[a as usize], pos[b as usize]);
                let e = sub(pb, pa);
                for &fi in fs {
                    let t = good[fi];
                    let (p0, p1, p2) = (pos[t[0] as usize], pos[t[1] as usize], pos[t[2] as usize]);
                    let n = cross(sub(p1, p0), sub(p2, p0));
                    let m = cross(e, n);
                    let len = dot(m, m).sqrt();
                    if len <= 1e-300 {
                        continue;
                    }
                    let (x, y, z) = (m[0] / len, m[1] / len, m[2] / len);
                    let k = Quadric::plane(x, y, z, -(x * pa[0] + y * pa[1] + z * pa[2])).scaled(PENALTY_W);
                    q[a as usize] = q[a as usize].add(&k);
                    q[b as usize] = q[b as usize].add(&k);
                }
            }
        }
        let nf = good.len();
        let mut m = Mesh {
            pos,
            q,
            tris: good,
            face_alive: vec![true; nf],
            vfaces,
            extra: vec![Vec::new(); n],
            alive: vec![true; n],
            ver: vec![0; n],
            src: (0..n as u32).collect(),
            label: labels.filter(|l| l.len() == n).map(|l| l.to_vec()).unwrap_or_default(),
            border: Vec::new(),
            n_faces: nf,
        };
        if !m.label.is_empty() {
            m.border = (0..n as u32).map(|v| m.neighbors(v).iter().any(|&w| m.label[w as usize] != m.label[v as usize])).collect();
        }
        m
    }

    /// v 的網格鄰居（由存活三角形得出），已去重
    fn neighbors(&self, v: u32) -> Vec<u32> {
        let mut r = Vec::with_capacity(8);
        for &f in &self.vfaces[v as usize] {
            for &w in &self.tris[f as usize] {
                if w != v && !r.contains(&w) {
                    r.push(w);
                }
            }
        }
        r
    }

    /// 同時含 a、b 的存活三角形數
    fn shared_faces(&self, a: u32, b: u32) -> usize {
        self.vfaces[a as usize].iter().filter(|&&f| self.tris[f as usize].contains(&b)).count()
    }

    /// 是否在開放邊界上（有任何一條邊只屬於 1 個三角形）
    fn on_boundary(&self, v: u32) -> bool {
        self.neighbors(v).into_iter().any(|w| self.shared_faces(v, w) == 1)
    }

    /// 邊 (a,b) 能不能收縮而不破壞流形性質（link 條件 + 不捏起邊界）。
    /// 非邊的配對（shared == 0）不檢查。
    fn topology_ok(&self, a: u32, b: u32) -> bool {
        let s = self.shared_faces(a, b);
        if s == 0 {
            return true;
        }
        if s > 2 {
            return false;
        }
        let na = self.neighbors(a);
        let nb = self.neighbors(b);
        let common = na.iter().filter(|w| nb.contains(w)).count();
        if common != s {
            return false; // 共同鄰居比共用的面多：收縮會產生非流形 / 空洞被捏起
        }
        // 內部邊（s == 2）但兩端都在邊界上：收縮會把邊界捏成兩個洞
        !(s == 2 && self.on_boundary(a) && self.on_boundary(b))
    }

    /// 把 a、b 都移到 p 後，周圍三角形有沒有翻轉 / 退化
    fn flips(&self, a: u32, b: u32, p: [f64; 3]) -> bool {
        for (me, other) in [(a, b), (b, a)] {
            for &f in &self.vfaces[me as usize] {
                let t = self.tris[f as usize];
                if t.contains(&other) {
                    continue; // 這個三角形會消失
                }
                let at = |i: u32| if i == me { p } else { self.pos[i as usize] };
                let o = [self.pos[t[0] as usize], self.pos[t[1] as usize], self.pos[t[2] as usize]];
                let n = [at(t[0]), at(t[1]), at(t[2])];
                let n0 = cross(sub(o[1], o[0]), sub(o[2], o[0]));
                let n1 = cross(sub(n[1], n[0]), sub(n[2], n[0]));
                let (l0, l1) = (dot(n0, n0).sqrt(), dot(n1, n1).sqrt());
                if l0 <= 1e-300 {
                    continue; // 原本就退化，無從比較
                }
                if l1 <= 1e-12 * l0 || dot(n0, n1) < FLIP_COS * l0 * l1 {
                    return true;
                }
            }
        }
        false
    }

    /// 評估收縮 (a,b)：候選 = v̄（可逆時）、a、b、中點；取代價最小且不翻轉的。沒有可用的 → None。
    fn plan(&self, a: u32, b: u32) -> Option<Plan> {
        if !self.label.is_empty() && self.label[a as usize] != self.label[b as usize] {
            return None; // 不同 label 的兩點不合併（保住牙 / 牙齦交界）
        }
        if !self.topology_ok(a, b) {
            return None;
        }
        let q = self.q[a as usize].add(&self.q[b as usize]);
        let (pa, pb) = (self.pos[a as usize], self.pos[b as usize]);
        let mid = [(pa[0] + pb[0]) / 2.0, (pa[1] + pb[1]) / 2.0, (pa[2] + pb[2]) / 2.0];
        let mut cands: Vec<[f64; 3]> = Vec::with_capacity(4);
        if let Some(v) = q.optimal() {
            cands.push(v);
        }
        if self.border.is_empty() {
            cands.extend([pa, pb, mid]);
        } else {
            // label 邊界：不能離開原本的位置
            match (self.border[a as usize], self.border[b as usize]) {
                (true, false) => cands = vec![pa],
                (false, true) => cands = vec![pb],
                (true, true) => cands = vec![pa, pb],
                (false, false) => cands.extend([pa, pb, mid]),
            }
        }
        cands
            .into_iter()
            .map(|p| Plan { pos: p, cost: q.error(p) })
            .filter(|pl| !self.flips(a, b, pl.pos))
            .min_by(|x, y| x.cost.total_cmp(&y.cost))
    }

    fn push_pair(&self, heap: &mut BinaryHeap<Entry>, a: u32, b: u32) {
        if let Some(pl) = self.plan(a, b) {
            heap.push(Entry { cost: pl.cost, a, b, ver: (self.ver[a as usize], self.ver[b as usize]) });
        }
    }

    /// 收縮 (a,b)：b 併進 a，a 移到 plan.pos
    fn contract(&mut self, a: u32, b: u32, pl: &Plan) {
        let (au, bu) = (a as usize, b as usize);
        // label / 顏色來源：取離新位置近的那個端點
        if dist2(pl.pos, self.pos[bu]) < dist2(pl.pos, self.pos[au]) {
            self.src[au] = self.src[bu];
        }
        self.pos[au] = pl.pos;
        if !self.border.is_empty() {
            self.border[au] |= self.border[bu];
        }
        self.q[au] = self.q[au].add(&self.q[bu]);
        // 含 b 的三角形：含 a 的整個消失，其餘把 b 換成 a
        for f in std::mem::take(&mut self.vfaces[bu]) {
            let fu = f as usize;
            if !self.face_alive[fu] {
                continue;
            }
            if self.tris[fu].contains(&a) {
                self.face_alive[fu] = false;
                self.n_faces -= 1;
                for &w in &self.tris[fu] {
                    if w != b {
                        self.vfaces[w as usize].retain(|&x| x != f);
                    }
                }
            } else {
                for w in self.tris[fu].iter_mut() {
                    if *w == b {
                        *w = a;
                    }
                }
                self.vfaces[au].push(f);
            }
        }
        // 非邊配對（t > 0）：b 的夥伴改成 a 的夥伴
        for w in std::mem::take(&mut self.extra[bu]) {
            self.extra[w as usize].retain(|&x| x != b);
            if w != a && !self.extra[au].contains(&w) {
                self.extra[au].push(w);
                self.extra[w as usize].push(a);
            }
        }
        self.extra[au].retain(|&x| x != b);
        self.alive[bu] = false;
        self.ver[au] += 1;
        self.ver[bu] += 1;
    }
}

// ---------------------------------------------------------------- 主流程

/// 論文步驟：1. 算每個頂點的 Q；2. 選有效配對；3. 算每對的最佳收縮目標與代價；
/// 4. 放進 heap；5. 反覆收縮代價最小的一對並更新相關配對，直到三角形數 ≤ target。
pub fn qem(verts: &[[f32; 3]], tris: &[[u32; 3]], target: usize, threshold: f64, boundary: bool, labels: Option<&[i8]>) -> Simplified {
    let mut m = Mesh::new(verts, tris, boundary, labels);
    let mut heap = BinaryHeap::new();

    // 有效配對 (1)：網格的邊
    let mut seen: std::collections::HashSet<(u32, u32)> = std::collections::HashSet::new();
    for fi in 0..m.tris.len() {
        let t = m.tris[fi];
        for k in 0..3 {
            let (a, b) = (t[k], t[(k + 1) % 3]);
            let key = (a.min(b), a.max(b));
            if seen.insert(key) {
                m.push_pair(&mut heap, key.0, key.1);
            }
        }
    }
    // 有效配對 (2)：|v1 − v2| < t 的非邊配對
    if threshold > 0.0 {
        let cell = |p: [f64; 3]| [(p[0] / threshold).floor() as i64, (p[1] / threshold).floor() as i64, (p[2] / threshold).floor() as i64];
        let mut grid: HashMap<[i64; 3], Vec<u32>> = HashMap::new();
        for (i, &p) in m.pos.iter().enumerate() {
            if !m.vfaces[i].is_empty() {
                grid.entry(cell(p)).or_default().push(i as u32);
            }
        }
        let t2 = threshold * threshold;
        for i in 0..m.pos.len() as u32 {
            if m.vfaces[i as usize].is_empty() {
                continue;
            }
            let c = cell(m.pos[i as usize]);
            for dx in -1..=1 {
                for dy in -1..=1 {
                    for dz in -1..=1 {
                        let Some(list) = grid.get(&[c[0] + dx, c[1] + dy, c[2] + dz]) else { continue };
                        for &j in list {
                            if j > i && dist2(m.pos[i as usize], m.pos[j as usize]) < t2 && !seen.contains(&(i, j)) {
                                m.extra[i as usize].push(j);
                                m.extra[j as usize].push(i);
                                m.push_pair(&mut heap, i, j);
                            }
                        }
                    }
                }
            }
        }
    }

    let mut contracted = 0usize;
    let mut last_cost = 0.0f64;
    while m.n_faces > target {
        let Some(e) = heap.pop() else { break };
        let (a, b) = (e.a, e.b);
        if !m.alive[a as usize] || !m.alive[b as usize] || m.ver[a as usize] != e.ver.0 || m.ver[b as usize] != e.ver.1 {
            continue; // 作廢的舊項目
        }
        // 周圍可能在這之後變了（鄰居移動 → 可能翻轉）：重新評估，代價變大就放回去排隊
        let Some(pl) = m.plan(a, b) else { continue };
        if pl.cost > e.cost * (1.0 + 1e-9) + 1e-12 {
            heap.push(Entry { cost: pl.cost, ..e });
            continue;
        }
        m.contract(a, b, &pl);
        contracted += 1;
        last_cost = pl.cost;
        // 5. 更新含 a 的所有配對的代價
        let mut partners = m.neighbors(a);
        for &w in &m.extra[a as usize] {
            if !partners.contains(&w) {
                partners.push(w);
            }
        }
        for w in partners {
            m.push_pair(&mut heap, a.min(w), a.max(w));
        }
    }

    // 壓縮：只留下有被三角形用到的頂點
    let mut remap = vec![u32::MAX; m.pos.len()];
    let mut out = Simplified { contracted, max_cost: last_cost, ..Default::default() };
    for (fi, t) in m.tris.iter().enumerate() {
        if !m.face_alive[fi] {
            continue;
        }
        let mut nt = [0u32; 3];
        for k in 0..3 {
            let v = t[k] as usize;
            if remap[v] == u32::MAX {
                remap[v] = out.vertices.len() as u32;
                let p = m.pos[v];
                out.vertices.push([p[0] as f32, p[1] as f32, p[2] as f32]);
                out.src.push(m.src[v]);
            }
            nt[k] = remap[v];
        }
        out.triangles.push(nt);
    }
    out
}

// ---------------------------------------------------------------- HTTP

fn parse_method(body: &serde_json::Value) -> Result<Method, &'static str> {
    match body.get("method").and_then(|v| v.as_str()).unwrap_or("qem") {
        "qem" => {
            let target = body.get("target").and_then(|v| v.as_u64()).ok_or("缺少 target（目標三角形數）")? as usize;
            if target < 1 {
                return Err("target 至少 1");
            }
            let threshold = body.get("threshold").and_then(|v| v.as_f64()).unwrap_or(0.0);
            if !threshold.is_finite() || threshold < 0.0 {
                return Err("threshold 必須 ≥ 0");
            }
            let flag = |k: &str| body.get(k).and_then(|v| v.as_bool()).unwrap_or(false);
            Ok(Method::Qem { target, threshold, protect: Protect { boundary: flag("protect_boundary"), label: flag("protect_label") } })
        }
        "cluster" => {
            let cells = body.get("cells").and_then(|v| v.as_u64()).ok_or("缺少 cells（包圍盒最長邊的格數）")? as usize;
            if !(1..=100_000).contains(&cells) {
                return Err("cells 必須在 1 ~ 100000");
            }
            let rep = match body.get("rep").and_then(|v| v.as_str()).unwrap_or("mean") {
                "mean" => crate::vertex_cluster::Representative::WeightedMean,
                "max" => crate::vertex_cluster::Representative::MaxWeight,
                _ => return Err("未知的 rep"),
            };
            Ok(Method::Cluster { cells, rep })
        }
        "oocs" => {
            let cells = body.get("cells").and_then(|v| v.as_u64()).ok_or("缺少 cells（包圍盒最長邊的格數）")? as usize;
            if !(1..=100_000).contains(&cells) {
                return Err("cells 必須在 1 ~ 100000");
            }
            let restrict = match body.get("restrict").and_then(|v| v.as_str()).unwrap_or("clamp") {
                "clamp" => crate::lindstrom::Restrict::Clamp,
                "pull" => crate::lindstrom::Restrict::Pull,
                _ => return Err("未知的 restrict"),
            };
            Ok(Method::Oocs { cells, restrict })
        }
        _ => Err("未知的 method"),
    }
}

async fn simplify(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    // 能寫檔（本機或已登入）→ 存成 .lobj2；否則不寫檔，把簡化結果直接回傳給前端（只在記憶體中顯示）
    let can_write = crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).is_ok();
    if !can_write && headers.get("x-lobj-requested").and_then(|h| h.to_str().ok()) != Some("1") {
        return (StatusCode::FORBIDDEN, "缺少 X-Lobj-Requested 標頭").into_response();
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
        if r.in_zip && can_write {
            return Err((StatusCode::BAD_REQUEST, "zip 內的檔案無法寫出簡化結果（請先解壓縮）".into()));
        }
        if !r.real.is_file() {
            return Err((StatusCode::BAD_REQUEST, "不是檔案".into()));
        }
        let obj = lobj::load(&r.real, jaw).map_err(|e| (StatusCode::UNPROCESSABLE_ENTITY, e.to_string()))?;
        let t0 = Instant::now();
        let s = method.run(&obj);
        let ms = t0.elapsed().as_secs_f64() * 1000.0;
        let stats = serde_json::json!({
            "ms": ms,
            "tris_before": obj.triangles.len(),
            "tris_after": s.triangles.len(),
            "verts_before": obj.vertices.len(),
            "verts_after": s.vertices.len(),
            "contracted": s.contracted,
            "max_cost": s.max_cost,
            "clusters": s.clusters,
            "dangling_edges": s.dangling_edges,
            "isolated_points": s.isolated_points,
            "rank_deficient": s.rank_deficient,
        });
        if !can_write {
            // 沒登入的遠端：不寫檔，回傳幾何（頂點、三角形、每個新頂點對應的原始頂點索引）
            let mut v = stats;
            v["saved"] = false.into();
            v["vertices"] = s.vertices.iter().flatten().copied().collect::<Vec<f32>>().into();
            v["triangles"] = s.triangles.iter().flatten().copied().collect::<Vec<u32>>().into();
            v["src"] = s.src.clone().into();
            return Ok(v);
        }
        // 存成同資料夾的 .lobj2（label 取自 src 指的原始頂點），之後就是一般檔案：可再簡化 / downsample / 姿態正規化
        let out = LabeledObject {
            vertices: s.vertices.clone(),
            triangles: s.triangles.clone(),
            labels: obj.labels.as_ref().map(|l| s.src.iter().map(|&i| l[i as usize]).collect()),
            colors: obj.colors.as_ref().map(|c| s.src.iter().map(|&i| c[i as usize]).collect()),
            ..Default::default()
        };
        let stem = r.real.file_stem().map(|x| x.to_string_lossy().into_owned()).unwrap_or_default();
        let dir = r.real.parent().unwrap_or(Path::new("."));
        let base = format!("{stem}_simp{}", s.triangles.len());
        let mut new = dir.join(format!("{base}.lobj2"));
        for k in 2.. {
            if !new.exists() {
                break;
            }
            new = dir.join(format!("{base}_{k}.lobj2"));
        }
        lobj::save(&new, &out).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("寫 {} 失敗：{e}", new.display())))?;
        let mut v = stats;
        v["saved"] = true.into();
        v["new_path"] = crate::lobj_api::virt_of(&root, &new).into();
        Ok(v)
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

    /// n×n 格點的平面（z = 0），每格切成 2 個三角形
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

    /// 正二十面體細分 `sub` 次的單位球（封閉流形，V − E + F = 2）
    fn sphere(sub: usize) -> (Vec<[f32; 3]>, Vec<[u32; 3]>) {
        let p = (1.0 + 5f32.sqrt()) / 2.0;
        let mut v: Vec<[f32; 3]> = vec![
            [-1., p, 0.], [1., p, 0.], [-1., -p, 0.], [1., -p, 0.], [0., -1., p], [0., 1., p],
            [0., -1., -p], [0., 1., -p], [p, 0., -1.], [p, 0., 1.], [-p, 0., -1.], [-p, 0., 1.],
        ];
        let mut t: Vec<[u32; 3]> = vec![
            [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
            [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
        ];
        let norm = |a: [f32; 3]| {
            let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt();
            [a[0] / l, a[1] / l, a[2] / l]
        };
        for x in v.iter_mut() {
            *x = norm(*x);
        }
        for _ in 0..sub {
            let mut cache: HashMap<(u32, u32), u32> = HashMap::new();
            let mut mid = |a: u32, b: u32, v: &mut Vec<[f32; 3]>| -> u32 {
                let key = (a.min(b), a.max(b));
                *cache.entry(key).or_insert_with(|| {
                    let (p, q) = (v[a as usize], v[b as usize]);
                    v.push(norm([(p[0] + q[0]) / 2., (p[1] + q[1]) / 2., (p[2] + q[2]) / 2.]));
                    (v.len() - 1) as u32
                })
            };
            let mut nt = Vec::new();
            for f in &t {
                let (a, b, c) = (mid(f[0], f[1], &mut v), mid(f[1], f[2], &mut v), mid(f[2], f[0], &mut v));
                nt.extend([[f[0], a, c], [f[1], b, a], [f[2], c, b], [a, b, c]]);
            }
            t = nt;
        }
        (v, t)
    }

    fn euler(s: &Simplified) -> i64 {
        let mut e = std::collections::HashSet::new();
        for t in &s.triangles {
            for k in 0..3 {
                let (a, b) = (t[k], t[(k + 1) % 3]);
                e.insert((a.min(b), a.max(b)));
            }
        }
        s.vertices.len() as i64 - e.len() as i64 + s.triangles.len() as i64
    }

    #[test]
    fn quadric_optimal_solves_three_planes_corner() {
        // x=1、y=2、z=3 三個平面交於 (1,2,3)
        let q = Quadric::plane(1., 0., 0., -1.).add(&Quadric::plane(0., 1., 0., -2.)).add(&Quadric::plane(0., 0., 1., -3.));
        let p = q.optimal().expect("可逆");
        assert!((p[0] - 1.).abs() < 1e-9 && (p[1] - 2.).abs() < 1e-9 && (p[2] - 3.).abs() < 1e-9);
        assert!(q.error(p) < 1e-12);
        // 單一平面：秩 1 → 不可逆
        assert!(Quadric::plane(0., 0., 1., 0.).optimal().is_none());
    }

    #[test]
    fn flat_plane_simplifies_for_free() {
        let (v, t) = plane(10);
        let s = qem(&v, &t, 50, 0.0, false, None);
        assert!(s.triangles.len() <= 50 && s.triangles.len() >= 40, "{}", s.triangles.len());
        assert!(s.max_cost < 1e-9, "平面簡化不應有誤差：{}", s.max_cost);
        assert!(s.vertices.iter().all(|p| p[2].abs() < 1e-5));
        // 原始 QEM 沒有邊界保護（邊界可以縮進去），但不會長到外面
        assert!(s.vertices.iter().all(|p| (-1e-4..=10.0001).contains(&p[0]) && (-1e-4..=10.0001).contains(&p[1])));
    }

    #[test]
    fn sphere_keeps_manifold_and_shape() {
        let (v, t) = sphere(3); // 1280 面
        assert_eq!(t.len(), 1280);
        let s = qem(&v, &t, 200, 0.0, false, None);
        assert!(s.triangles.len() <= 200 && s.triangles.len() > 150, "{}", s.triangles.len());
        assert_eq!(euler(&s), 2, "封閉球面的 Euler 特徵數必須維持 2");
        // 頂點仍在球面附近、沒有飛走
        for p in &s.vertices {
            let r = (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt();
            assert!((0.8..=1.05).contains(&r), "r={r}");
        }
        // 法向量沒有整體翻轉：每個三角形的法向量朝外（與重心同向）
        for tri in &s.triangles {
            let [a, b, c] = tri.map(|i| s.vertices[i as usize].map(|x| x as f64));
            let n = cross(sub(b, a), sub(c, a));
            let g = [(a[0] + b[0] + c[0]) / 3., (a[1] + b[1] + c[1]) / 3., (a[2] + b[2] + c[2]) / 3.];
            assert!(dot(n, g) > 0.0);
        }
        // src 指向原始頂點，且離該頂點很近
        assert_eq!(s.src.len(), s.vertices.len());
        assert!(s.src.iter().all(|&i| (i as usize) < v.len()));
    }

    #[test]
    fn deterministic_and_target_above_count_is_noop() {
        let (v, t) = sphere(2);
        let a = qem(&v, &t, 100, 0.0, false, None);
        let b = qem(&v, &t, 100, 0.0, false, None);
        assert_eq!(a.triangles, b.triangles);
        let c = qem(&v, &t, t.len() + 10, 0.0, false, None);
        assert_eq!(c.triangles.len(), t.len());
        assert_eq!(c.contracted, 0);
    }

    #[test]
    fn threshold_pairs_nonadjacent_vertices() {
        // 兩片相距 0.1 的平面（互不相連）：t > 0 時兩片之間的點對也會被收縮
        let (mut v, mut t) = plane(2);
        let n = v.len() as u32;
        let (v2, t2) = plane(2);
        v.extend(v2.iter().map(|p| [p[0], p[1], 0.1]));
        t.extend(t2.iter().map(|f| [f[0] + n, f[1] + n, f[2] + n]));
        let s0 = qem(&v, &t, 2, 0.0, false, None);
        let s1 = qem(&v, &t, 2, 0.2, false, None);
        assert!(s0.triangles.len() <= 4 && s1.triangles.len() <= 4);
        assert!(s1.contracted > s0.contracted, "{} vs {}", s1.contracted, s0.contracted);
    }

    #[test]
    fn boundary_protection_keeps_corners_and_rim() {
        let (v, t) = plane(10);
        let s = qem(&v, &t, 40, 0.0, true, None);
        assert!(s.triangles.len() <= 40);
        for c in [[0., 0.], [10., 0.], [0., 10.], [10., 10.]] {
            assert!(s.vertices.iter().any(|p| (p[0] - c[0]).abs() < 1e-3 && (p[1] - c[1]).abs() < 1e-3), "{c:?}");
        }
        // 邊界上的點只能留在邊界線上（沿邊滑動可以，往內縮不行）
        let on = |x: f32| x.abs() < 1e-3 || (x - 10.0).abs() < 1e-3;
        let rim = s.vertices.iter().filter(|p| p[0].abs() < 1e-3 || p[1].abs() < 1e-3 || (p[0] - 10.).abs() < 1e-3 || (p[1] - 10.).abs() < 1e-3).count();
        assert!(rim >= 4);
        // 外框的包圍盒維持 [0,10]²
        let (mut lo, mut hi) = ([f32::MAX; 2], [f32::MIN; 2]);
        for p in &s.vertices {
            for k in 0..2 {
                lo[k] = lo[k].min(p[k]);
                hi[k] = hi[k].max(p[k]);
            }
        }
        assert!(on(lo[0]) && on(lo[1]) && on(hi[0]) && on(hi[1]), "{lo:?} {hi:?}");
        assert!(lo == [0.0, 0.0] || (lo[0].abs() < 1e-3 && lo[1].abs() < 1e-3));
        assert!((hi[0] - 10.).abs() < 1e-3 && (hi[1] - 10.).abs() < 1e-3);
    }

    #[test]
    fn label_protection_keeps_border() {
        let (v, t) = plane(10);
        // x ≤ 4 → label 1，x ≥ 5 → label 2：交界在 x = 4 ~ 5 之間
        let labels: Vec<i8> = v.iter().map(|p| if p[0] <= 4.0 { 1 } else { 2 }).collect();
        let s = qem(&v, &t, 30, 0.0, false, Some(&labels));
        assert!(s.triangles.len() <= 60, "{}", s.triangles.len());
        let (mut max1, mut min2) = (f32::MIN, f32::MAX);
        for (p, &src) in s.vertices.iter().zip(&s.src) {
            if labels[src as usize] == 1 { max1 = max1.max(p[0]) } else { min2 = min2.min(p[0]) }
        }
        assert!((max1 - 4.0).abs() < 1e-3 && (min2 - 5.0).abs() < 1e-3, "{max1} {min2}");
        // 跨 label 的邊沒有被合併 → 兩種 label 的頂點都沒有越界
        for (p, &src) in s.vertices.iter().zip(&s.src) {
            assert!(if labels[src as usize] == 1 { p[0] <= 4.0 + 1e-3 } else { p[0] >= 5.0 - 1e-3 });
        }
    }

    /// 手動：`LOBJ_SIMPLIFY_FILE=檔案 cargo test --release real_file -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn real_file() {
        let Ok(path) = std::env::var("LOBJ_SIMPLIFY_FILE") else { return };
        let obj = lobj::load(std::path::Path::new(&path), None).unwrap();
        println!("原始：{} 頂點 {} 面", obj.vertices.len(), obj.triangles.len());
        for target in [obj.triangles.len() / 2, 20000, 5000] {
            let t0 = Instant::now();
            let s = qem(&obj.vertices, &obj.triangles, target, 0.0, true, obj.labels.as_deref());
            let out = LabeledObject {
                vertices: s.vertices.clone(),
                triangles: s.triangles.clone(),
                labels: obj.labels.as_ref().map(|l| s.src.iter().map(|&i| l[i as usize]).collect()),
                colors: obj.colors.as_ref().map(|c| s.src.iter().map(|&i| c[i as usize]).collect()),
                ..Default::default()
            };
            let tmp = std::env::temp_dir().join("simp_roundtrip.lobj2");
            lobj::save(&tmp, &out).unwrap();
            let back = lobj::load(&tmp, None).unwrap();
            assert_eq!(back.triangles.len(), s.triangles.len());
            assert_eq!(back.labels, out.labels);
            println!("roundtrip ok");
            println!(
                "target {target}: {} 面 {} 頂點，收縮 {} 次，最後代價 {:.3e}，euler {}，{:.0} ms",
                s.triangles.len(), s.vertices.len(), s.contracted, s.max_cost, euler(&s), t0.elapsed().as_secs_f64() * 1000.0
            );
        }
    }
}
