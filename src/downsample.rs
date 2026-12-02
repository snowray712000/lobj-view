//! 採樣（downsample）試作的後端。
//!
//! `POST /api/downsample`（只限本機、需 `X-Lobj-Requested`）
//!   body：`{ "path": 相對 --dir 的檔案, "jaw": "upper"|"lower"|null, "method": "random-vertex"|"area-random", "count": N, "seed": S }`
//!   回應：`{ "indices": [每點的 label 來源頂點索引], "points"?: [x,y,z,...], "faces"?: [三角形索引],
//!           "ms": 取樣耗時, "nn_mean", "nn_var", "csv": 寫入的 CSV 路徑 }`
//!
//! `indices`：前端已經有該檔的頂點 / 顏色 / label（同一份 `lobj::load`，順序相同），用它取顏色與 label。
//! - random-vertex：點就是原始頂點，沒有 `points` / `faces`。
//! - area-random：點在三角形內部，另外回傳 `points`（座標）與 `faces`（落在哪個三角形）；
//!   `indices` 是該三角形 3 個頂點中重心座標最大者（label 只從自己所在三角形的頂點取，
//!   不做空間最近鄰，避免兩顆靠很近但不相連的牙互相誤判）。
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
    Router::new().route("/api/downsample", post(downsample)).with_state(shared)
}

/// 採樣方法與參數。新增方法時：加一個 variant、`run` 與 `params` 各補一支。
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Method {
    /// 隨機頂點：從原始頂點中不重複地抽 count 個
    RandomVertex { count: usize, seed: u64 },
    /// 面積加權隨機：依三角形面積比例選三角形，再在三角形內均勻取一點（可重複落在同一個三角形）
    AreaRandom { count: usize, seed: u64 },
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
        }
    }
    fn target(&self) -> usize {
        match *self {
            Method::RandomVertex { count, .. } | Method::AreaRandom { count, .. } => count,
        }
    }
    /// CSV 的 param1..3（`名稱=值`）
    fn params(&self) -> Vec<String> {
        match *self {
            Method::RandomVertex { seed, .. } | Method::AreaRandom { seed, .. } => vec![format!("seed={seed}")],
        }
    }
    pub fn run(&self, obj: &lobj::LabeledObject) -> Samples {
        match *self {
            Method::RandomVertex { count, seed } => {
                Samples { indices: random_vertices(obj.vertices.len(), count, seed), ..Default::default() }
            }
            Method::AreaRandom { count, seed } => area_random(&obj.vertices, &obj.triangles, count, seed),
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

/// 附加一列到 `<file 的病例資料夾的上一層>/downsamples.csv`；回傳 CSV 路徑。
fn append_csv(file: &Path, row: &[String]) -> std::io::Result<std::path::PathBuf> {
    let case_dir = file.parent().unwrap_or(Path::new("."));
    let out_dir = case_dir.parent().unwrap_or(case_dir);
    let out = out_dir.join(CSV_NAME);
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

fn parse_method(body: &serde_json::Value) -> Result<Method, &'static str> {
    let count = body.get("count").and_then(|v| v.as_u64()).filter(|&c| c > 0).ok_or("count 必須是正整數")? as usize;
    match body.get("method").and_then(|v| v.as_str()) {
        Some("random-vertex") => Ok(Method::RandomVertex { count, seed: body.get("seed").and_then(|v| v.as_u64()).unwrap_or(0) }),
        Some("area-random") => Ok(Method::AreaRandom { count, seed: body.get("seed").and_then(|v| v.as_u64()).unwrap_or(0) }),
        _ => Err("不支援的 method"),
    }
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
