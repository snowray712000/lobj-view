//! 姿態正規化第 7 步：讀 / 審核 `pose-ai/infer.py` 產生的 sidecar（`<網格檔名>.pose.json`，放在網格旁邊）。
//!
//! `POST /api/pose-ai`（只限本機或 `--admin`）
//!   body：`{ "path": 相對 --dir 的網格檔 }`
//!   回應：sidecar 原文（JSON）；沒有 sidecar → 404。
//!   sidecar 的 `matrix` 與 `/api/pose` 相同（16 個數、column-major，原座標 → 標準座標），前端用同一套方式套用。
//!
//! `POST /api/pose-ai/review`（需 `X-Lobj-Requested`）
//!   body：`{ "path", "status": "accept" | "reject" | null, "note"?: 字串 }`
//!   只改 sidecar 的 `review` 欄（`{ status, note, at }`，null = 清除），其它欄位原樣保留；寫暫存檔再改名。
//!   回應：更新後的 sidecar。退回的檔之後由 `infer.py --reviews` 整理成 reviews.csv，拿去補訓練資料。

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use axum::{
    Json, Router,
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::post,
};
use serde_json::Value;

use crate::instance::Shared;
use crate::lobj_api::resolve_ex;

const REMOTE_MSG: &str = "AI 姿態只在伺服器監聽本機位址或以 --admin 啟動時開放";
pub const SIDECAR: &str = ".pose.json";

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .route("/api/pose-ai", post(get_sidecar))
        .route("/api/pose-ai/review", post(review))
        .route("/api/pose-ai/run", post(run))
        .with_state(shared)
}

pub fn sidecar_of(mesh: &Path) -> PathBuf {
    let mut name = mesh.file_name().unwrap_or_default().to_os_string();
    name.push(SIDECAR);
    mesh.with_file_name(name)
}

/// 本地時間 `YYYY-MM-DDTHH:MM:SS±HH:MM`
pub(crate) fn now_iso() -> String {
    let t = time::OffsetDateTime::now_local().unwrap_or_else(|_| time::OffsetDateTime::now_utc());
    let o = t.offset();
    let (oh, om) = (o.whole_hours(), o.minutes_past_hour().unsigned_abs());
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}{}{:02}:{:02}",
        t.year(),
        u8::from(t.month()),
        t.day(),
        t.hour(),
        t.minute(),
        t.second(),
        if o.is_negative() { '-' } else { '+' },
        oh.unsigned_abs(),
        om
    )
}

/// 套用審核：只改 `review` 欄
pub fn apply_review(doc: &mut Value, status: Option<&str>, note: &str, at: &str) -> Result<(), String> {
    let obj = doc.as_object_mut().ok_or("sidecar 不是 JSON 物件")?;
    let rv = match status {
        None => Value::Null,
        Some(s @ ("accept" | "reject")) => serde_json::json!({ "status": s, "note": note, "at": at }),
        Some(s) => return Err(format!("status 只能是 accept / reject / null：{s}")),
    };
    obj.insert("review".into(), rv);
    Ok(())
}

type Job = Result<Value, (StatusCode, String)>;

/// `pose`：自訓 DGCNN（TTA + 網格 PCA）；`normalizer`：IOS-Normalizer（PCA + 4 類 180° 分類）
fn run_model(model: &str, mesh: &Path, opts: &crate::pose_onnx::Opts) -> Result<Value, String> {
    match model {
        "pose" => crate::pose_onnx::run_file(mesh, opts),
        "normalizer" => crate::pose_norm::run_file(mesh, opts),
        x => Err(format!("model 只能是 pose / normalizer：{x}")),
    }
}

fn resolve_mesh(shared: &Shared, body: &Value) -> Result<PathBuf, (StatusCode, String)> {
    let path = body.get("path").and_then(|v| v.as_str()).ok_or((StatusCode::BAD_REQUEST, "缺少 path".to_string()))?;
    let r = resolve_ex(&shared.root(), path, &AtomicBool::new(false), shared.local_only()).map_err(|(c, m)| (c, m.to_string()))?;
    if r.in_zip {
        return Err((StatusCode::BAD_REQUEST, "zip 內的檔案沒有 sidecar".into()));
    }
    if !r.real.is_file() {
        return Err((StatusCode::BAD_REQUEST, "不是檔案".into()));
    }
    Ok(r.real)
}

fn read_doc(sc: &Path) -> Job {
    let text = match std::fs::read_to_string(sc) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            return Err((StatusCode::NOT_FOUND, format!("沒有 {}（按「計算 AI 姿態」，或用 lobj-view pose-ai / pose-ai/infer.py 批次產生）", sc.file_name().unwrap_or_default().to_string_lossy())));
        }
        Err(e) => return Err((StatusCode::INTERNAL_SERVER_ERROR, e.to_string())),
    };
    serde_json::from_str(text.trim_start_matches('\u{FEFF}')).map_err(|e| (StatusCode::UNPROCESSABLE_ENTITY, format!("sidecar 不是有效的 JSON：{e}")))
}

async fn finish(job: impl FnOnce() -> Job + Send + 'static) -> Response {
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(v)) => ([(header::CONTENT_TYPE, "application/json")], v.to_string()).into_response(),
        Ok(Err((c, m))) => (c, m).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

/// 寫暫存檔再改名
fn write_doc(sc: &Path, doc: &Value) -> Result<(), (StatusCode, String)> {
    let tmp = sc.with_extension("json.tmp");
    let text = serde_json::to_string_pretty(doc).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    std::fs::write(&tmp, text).and_then(|_| std::fs::rename(&tmp, sc)).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("寫入 sidecar 失敗：{e}")))
}

/// `POST /api/pose-ai/run`：在伺服器上用內嵌模型（tract）算 AI 姿態並寫 sidecar。
/// body：`{ path, jaw?: "upper"|"lower", overwrite?: bool }`；已有 sidecar 且沒有 overwrite → 直接回傳既有的（不蓋掉審核）。
async fn run(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG) {
        return e.into_response();
    }
    finish(move || {
        let mesh = resolve_mesh(&shared, &body)?;
        let sc = sidecar_of(&mesh);
        if sc.exists() && !body.get("overwrite").and_then(|v| v.as_bool()).unwrap_or(false) {
            return read_doc(&sc);
        }
        let jaw = match body.get("jaw").and_then(|v| v.as_str()) {
            Some("upper") => Some(true),
            Some("lower") => Some(false),
            _ => None,
        };
        let model = body.get("model").and_then(|v| v.as_str()).unwrap_or("pose");
        let doc = run_model(model, &mesh, &crate::pose_onnx::Opts { jaw, k: body.get("k").and_then(|v| v.as_u64()).map_or(16, |k| k.clamp(1, 64) as usize), ..Default::default() }).map_err(|m| (StatusCode::UNPROCESSABLE_ENTITY, m))?;
        write_doc(&sc, &doc)?;
        Ok(doc)
    })
    .await
}

async fn get_sidecar(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, false, REMOTE_MSG) {
        return e.into_response();
    }
    finish(move || read_doc(&sidecar_of(&resolve_mesh(&shared, &body)?))).await
}

async fn review(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG) {
        return e.into_response();
    }
    finish(move || {
        let sc = sidecar_of(&resolve_mesh(&shared, &body)?);
        let mut doc = read_doc(&sc)?;
        let status = body.get("status").and_then(|v| v.as_str());
        let note = body.get("note").and_then(|v| v.as_str()).unwrap_or("");
        apply_review(&mut doc, status, note, &now_iso()).map_err(|m| (StatusCode::BAD_REQUEST, m))?;
        write_doc(&sc, &doc)?;
        Ok(doc)
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sidecar_name() {
        assert_eq!(sidecar_of(Path::new("/a/b/lower_01.lobj2")), PathBuf::from("/a/b/lower_01.lobj2.pose.json"));
        assert_eq!(sidecar_of(Path::new("x.stl")), PathBuf::from("x.stl.pose.json"));
    }

    #[test]
    fn review_keeps_other_fields() {
        let mut d = serde_json::json!({ "matrix": [1, 0], "scan": "full", "review": null });
        apply_review(&mut d, Some("reject"), "前後反了", "2026-12-03T10:00:00+08:00").unwrap();
        assert_eq!(d["scan"], "full");
        assert_eq!(d["matrix"], serde_json::json!([1, 0]));
        assert_eq!(d["review"]["status"], "reject");
        assert_eq!(d["review"]["note"], "前後反了");
        apply_review(&mut d, None, "", "").unwrap();
        assert!(d["review"].is_null());
        assert!(apply_review(&mut d, Some("maybe"), "", "").is_err());
        assert!(apply_review(&mut serde_json::json!([1]), Some("accept"), "", "").is_err());
    }

    #[test]
    fn iso_shape() {
        let s = now_iso();
        assert_eq!(s.len(), 25, "{s}");
        assert_eq!(&s[10..11], "T");
    }
}

// ---------- 批次：`lobj-view pose-ai` ----------

fn collect_meshes(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    let mut es: Vec<_> = rd.flatten().collect();
    es.sort_by_key(|e| e.file_name());
    for e in es {
        let p = e.path();
        let Ok(ft) = e.file_type() else { continue };
        if ft.is_dir() {
            collect_meshes(&p, out);
        } else if ft.is_file() && p.extension().is_some_and(|x| ["lobj2", "lobj", "stl", "obj", "ply"].iter().any(|k| x.eq_ignore_ascii_case(k))) {
            out.push(p);
        }
    }
}

/// `lobj-view pose-ai <檔案或資料夾…>`：同 `pose-ai/infer.py`，但用 Rust 內嵌模型。寫 sidecar 與 `poses_ai.csv`。
pub fn run_cli(inputs: &[PathBuf], list: Option<&Path>, root: Option<&Path>, out: Option<&Path>, jaw: Option<&str>, overwrite: bool, no_sidecar: bool, model: &str, k: usize) -> anyhow::Result<()> {
    let mut files = Vec::new();
    for i in inputs {
        if i.is_dir() {
            collect_meshes(i, &mut files);
        } else {
            files.push(i.clone());
        }
    }
    if let Some(l) = list {
        let base = root.map(Path::to_path_buf).unwrap_or_default();
        for ln in std::fs::read_to_string(l)?.lines().map(str::trim).filter(|s| !s.is_empty()) {
            files.push(base.join(ln));
        }
    }
    let base: PathBuf = root.map(Path::to_path_buf).or_else(|| inputs.iter().find(|p| p.is_dir()).cloned()).unwrap_or_default();
    let jaw = match jaw {
        Some("upper") => Some(true),
        Some("lower") => Some(false),
        None => None,
        Some(x) => anyhow::bail!("--jaw 只能是 upper / lower：{x}"),
    };
    let opts = crate::pose_onnx::Opts { k, jaw, ..Default::default() };
    println!("{} 個檔，模型 {}（tract）", files.len(), if model == "normalizer" { crate::pose_norm::model_sha() } else { crate::pose_onnx::model_sha() });
    let t0 = std::time::Instant::now();
    let mut rows = Vec::new();
    let (mut n_err, mut n_low) = (0, 0);
    for (i, f) in files.iter().enumerate() {
        let sc = sidecar_of(f);
        let doc = if sc.exists() && !overwrite && !no_sidecar {
            read_doc(&sc).map_err(|e| e.1)
        } else {
            run_model(model, f, &opts).inspect(|d| {
                if !no_sidecar {
                    let _ = write_doc(&sc, d);
                }
            })
        };
        let rel = f.strip_prefix(&base).unwrap_or(f).to_string_lossy().replace('\\', "/");
        match &doc {
            Ok(d) => n_low += d["low_conf"].as_bool().unwrap_or(false) as usize,
            Err(m) => {
                n_err += 1;
                eprintln!("{rel}：{m}");
            }
        }
        rows.push((rel, doc));
        if (i + 1) % 20 == 0 {
            println!("  {}/{}（{:.1}s）", i + 1, files.len(), t0.elapsed().as_secs_f64());
        }
    }
    let csv = out.map(Path::to_path_buf).unwrap_or_else(|| base.join("poses_ai.csv"));
    let mut w = String::from("path,ox,oy,oz,xx,xy,xz,yx,yy,yz,zx,zy,zz,jaw,jaw_from,scan,method,spread_deg,low_conf,review\n");
    for (rel, d) in &rows {
        w.push_str(&crate::pose_dir::csv_cell(rel));
        match d {
            Ok(d) => {
                for key in ["origin", "x", "y", "z"] {
                    for v in d[key].as_array().into_iter().flatten() {
                        w.push_str(&format!(",{:.6}", v.as_f64().unwrap_or(0.0)));
                    }
                }
                let s = |k: &str| d[k].as_str().unwrap_or("").to_string();
                w.push_str(&format!(",{},{},{},{},{},{},{}\n", s("jaw"), s("jaw_from"), s("scan"), s("method"), d["spread_deg"], d["low_conf"].as_bool().unwrap_or(false) as u8, d["review"]["status"].as_str().unwrap_or("")));
            }
            Err(_) => w.push_str(&format!(",error{}\n", ",".repeat(18))),
        }
    }
    std::fs::write(&csv, w)?;
    println!("完成 {} 個（失敗 {n_err}、低信心 {n_low}），{:.1}s → {}", rows.len() - n_err, t0.elapsed().as_secs_f64(), csv.display());
    Ok(())
}
