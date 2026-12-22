//! CT 分頁「放療示意」的後端：RTPLAN / RTDOSE。
//!   - `GET /api/ct-rt?path=<CT 資料夾>&frame=<FrameOfReferenceUID>`：在該資料夾、上一層與上一層的子資料夾
//!     找同一座標系的治療計畫與劑量（常見配置 `病人/{CT,RTPLAN,RTDOSE}`）。
//!   - `GET /api/ct-dose?path=<RTDOSE 檔>`：劑量格點，little-endian i16，單位 cGy。
//!
//! 只讀光子 / 外照射常見欄位；不做任何劑量計算。

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use axum::{
    Json, Router,
    extract::{Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
    routing::get,
};
use dicom_core::Tag;
use dicom_core::value::Value;
use dicom_dictionary_std::tags;
use dicom_object::{InMemDicomObject, OpenFileOptions};
use serde_json::{Value as JsonValue, json};

use crate::ct::{float, floats, int, is_dicom, text};
use crate::instance::Shared;
use crate::lobj_api::resolve_dir;

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new().route("/api/ct-rt", get(find)).route("/api/ct-dose", get(dose)).with_state(shared)
}

type RtErr = (StatusCode, String);

fn bad(m: impl Into<String>) -> RtErr {
    (StatusCode::UNPROCESSABLE_ENTITY, m.into())
}

/// 最多檢查這麼多個檔（避免開在很大的資料夾時掃太久）
const MAX_FILES: usize = 4000;

fn items(o: &InMemDicomObject, t: Tag) -> &[InMemDicomObject] {
    o.element_opt(t).ok().flatten().and_then(|e| e.items()).unwrap_or(&[])
}

/// 控制點：沒寫出來的欄位沿用前一點（DICOM 只記有變的）
fn control_points(beam: &InMemDicomObject) -> Vec<JsonValue> {
    let (mut gantry, mut coll, mut couch, mut weight) = (0.0, 0.0, 0.0, 0.0);
    let (mut jx, mut jy, mut mlc) = (Vec::new(), Vec::new(), Vec::new());
    items(beam, tags::CONTROL_POINT_SEQUENCE)
        .iter()
        .map(|c| {
            gantry = float(c, tags::GANTRY_ANGLE).unwrap_or(gantry);
            coll = float(c, tags::BEAM_LIMITING_DEVICE_ANGLE).unwrap_or(coll);
            couch = float(c, tags::PATIENT_SUPPORT_ANGLE).unwrap_or(couch);
            weight = float(c, tags::CUMULATIVE_METERSET_WEIGHT).unwrap_or(weight);
            for d in items(c, tags::BEAM_LIMITING_DEVICE_POSITION_SEQUENCE) {
                let v = floats(d, tags::LEAF_JAW_POSITIONS);
                match text(d, tags::RT_BEAM_LIMITING_DEVICE_TYPE).as_str() {
                    "X" | "ASYMX" => jx = v,
                    "Y" | "ASYMY" => jy = v,
                    "MLCX" => mlc = v,
                    _ => {}
                }
            }
            json!({ "g": gantry, "c": coll, "t": couch, "w": weight, "jx": jx, "jy": jy, "mlc": mlc })
        })
        .collect()
}

fn beam(b: &InMemDicomObject, meterset: &HashMap<i64, (f64, f64)>) -> JsonValue {
    let number = int(b, tags::BEAM_NUMBER).unwrap_or(0);
    let first = items(b, tags::CONTROL_POINT_SEQUENCE).first();
    let bounds = items(b, tags::BEAM_LIMITING_DEVICE_SEQUENCE)
        .iter()
        .find(|d| text(d, tags::RT_BEAM_LIMITING_DEVICE_TYPE) == "MLCX")
        .map(|d| floats(d, tags::LEAF_POSITION_BOUNDARIES))
        .unwrap_or_default();
    // STANDARD = 有均整濾器（FF）；NON_STANDARD 時 FluenceModeID 寫明種類（例如 FFF）
    let fluence = items(b, tags::PRIMARY_FLUENCE_MODE_SEQUENCE)
        .first()
        .map(|f| match text(f, tags::FLUENCE_MODE).as_str() {
            "STANDARD" => "FF".to_owned(),
            _ => text(f, tags::FLUENCE_MODE_ID),
        })
        .unwrap_or_default();
    let (mu, gy) = meterset.get(&number).copied().unwrap_or((0.0, 0.0));
    json!({
        "number": number,
        "name": text(b, tags::BEAM_NAME),
        "machine": text(b, tags::TREATMENT_MACHINE_NAME),
        "model": text(b, tags::MANUFACTURER_MODEL_NAME),
        "manufacturer": text(b, tags::MANUFACTURER),
        "type": text(b, tags::BEAM_TYPE),
        "radiation": text(b, tags::RADIATION_TYPE),
        "delivery": text(b, tags::TREATMENT_DELIVERY_TYPE),
        "energy": first.and_then(|c| float(c, tags::NOMINAL_BEAM_ENERGY)),
        "doseRate": first.and_then(|c| float(c, tags::DOSE_RATE_SET)),
        "rotation": first.map(|c| text(c, tags::GANTRY_ROTATION_DIRECTION)).unwrap_or_default(),
        "iso": first.map(|c| floats(c, tags::ISOCENTER_POSITION)).unwrap_or_default(),
        "sad": float(b, tags::SOURCE_AXIS_DISTANCE).unwrap_or(1000.0),
        "fluence": fluence,
        "leafBounds": bounds,
        "mu": mu,
        "gy": gy,
        "cps": control_points(b),
    })
}

fn plan(o: &InMemDicomObject) -> JsonValue {
    let group = items(o, tags::FRACTION_GROUP_SEQUENCE).first();
    let meterset: HashMap<i64, (f64, f64)> = group
        .map(|g| items(g, tags::REFERENCED_BEAM_SEQUENCE))
        .unwrap_or(&[])
        .iter()
        .map(|r| {
            (
                int(r, tags::REFERENCED_BEAM_NUMBER).unwrap_or(0),
                (float(r, tags::BEAM_METERSET).unwrap_or(0.0), float(r, tags::BEAM_DOSE).unwrap_or(0.0)),
            )
        })
        .collect();
    let beams: Vec<JsonValue> = items(o, tags::BEAM_SEQUENCE)
        .iter()
        // 定位用的射野（SETUP）不是治療射束
        .filter(|b| text(b, tags::TREATMENT_DELIVERY_TYPE) != "SETUP")
        .map(|b| beam(b, &meterset))
        .collect();
    json!({
        "label": text(o, tags::RT_PLAN_LABEL),
        "approval": text(o, tags::APPROVAL_STATUS),
        "fractions": group.and_then(|g| int(g, tags::NUMBER_OF_FRACTIONS_PLANNED)),
        "prescription": items(o, tags::DOSE_REFERENCE_SEQUENCE).iter().find_map(|d| float(d, tags::TARGET_PRESCRIPTION_DOSE)),
        "position": items(o, tags::PATIENT_SETUP_SEQUENCE).first().map(|p| text(p, tags::PATIENT_POSITION)).unwrap_or_default(),
        "beams": beams,
    })
}

/// 劑量格點的幾何（不含像素）
fn dose_info(o: &InMemDicomObject) -> Option<JsonValue> {
    let origin = floats(o, tags::IMAGE_POSITION_PATIENT);
    let orientation = floats(o, tags::IMAGE_ORIENTATION_PATIENT);
    let spacing = floats(o, tags::PIXEL_SPACING);
    let offsets = floats(o, tags::GRID_FRAME_OFFSET_VECTOR);
    let (rows, cols) = (int(o, tags::ROWS)?, int(o, tags::COLUMNS)?);
    (origin.len() == 3 && orientation.len() == 6 && spacing.len() == 2 && offsets.len() > 1).then(|| {
        json!({
            "rows": rows, "cols": cols, "origin": origin, "orientation": orientation, "spacing": spacing, "offsets": offsets,
            "units": text(o, tags::DOSE_UNITS),
        })
    })
}

/// 虛擬路徑的上一層；`.zip` 本身不能再往上（快取資料夾的上一層是別的 zip）
fn parent_virt(virt: &str) -> Option<String> {
    let v = virt.trim_end_matches('/');
    if v.is_empty() || v.to_ascii_lowercase().ends_with(".zip") {
        return None;
    }
    Some(v.rsplit_once('/').map_or(String::new(), |(p, _)| p.to_owned()))
}

fn join(dir: &str, name: &str) -> String {
    if dir.is_empty() { name.to_owned() } else { format!("{}/{name}", dir.trim_end_matches('/')) }
}

/// 資料夾內的檔案（名稱排序）
fn entries(dir: &Path, want_dirs: bool) -> Vec<(String, PathBuf)> {
    let mut v: Vec<_> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let real = std::fs::canonicalize(e.path()).ok()?;
            (real.is_dir() == want_dirs).then(|| (e.file_name().to_string_lossy().into_owned(), real))
        })
        .collect();
    v.sort();
    v
}

/// `dirs`：(虛擬路徑, 真實路徑)。回傳 `{ plan, dose, plans }`。
fn scan(dirs: &[(String, PathBuf)], frame: &str, allowed: impl Fn(&Path) -> bool) -> JsonValue {
    let mut plans: Vec<(String, JsonValue)> = Vec::new();
    let mut doses: Vec<(String, String, JsonValue)> = Vec::new(); // (路徑, 參照的計畫 UID, 幾何)
    let mut seen = 0;
    for (virt, dir) in dirs {
        for (name, real) in entries(dir, false) {
            if seen >= MAX_FILES || !allowed(&real) || !is_dicom(&real) {
                continue;
            }
            seen += 1;
            let Ok(o) = OpenFileOptions::new().read_until(tags::PIXEL_DATA).open_file(&real) else { continue };
            if !frame.is_empty() && text(&o, tags::FRAME_OF_REFERENCE_UID) != frame {
                continue;
            }
            let path = join(virt, &name);
            match text(&o, tags::MODALITY).as_str() {
                "RTPLAN" => {
                    let mut p = plan(&o);
                    p["file"] = json!(name);
                    plans.push((text(&o, tags::SOP_INSTANCE_UID), p));
                }
                "RTDOSE" => {
                    if let Some(mut d) = dose_info(&o) {
                        d["file"] = json!(path);
                        // 整個計畫的劑量排在單一射束劑量前面
                        d["summation"] = json!(text(&o, tags::DOSE_SUMMATION_TYPE));
                        let of = items(&o, tags::REFERENCED_RT_PLAN_SEQUENCE).first().map(|r| text(r, tags::REFERENCED_SOP_INSTANCE_UID));
                        doses.push((path, of.unwrap_or_default(), d));
                    }
                }
                _ => {}
            }
        }
    }
    let count = plans.len();
    let Some((uid, plan)) = plans.into_iter().next() else { return json!({ "plan": null, "dose": null, "plans": 0 }) };
    let dose = doses
        .into_iter()
        .filter(|d| d.1 == uid && d.2["summation"] == "PLAN")
        .map(|d| d.2)
        .next();
    json!({ "plan": plan, "dose": dose, "plans": count })
}

async fn find(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let input = q.get("path").cloned().unwrap_or_default();
    let frame = q.get("frame").cloned().unwrap_or_default();
    let job = move || -> Result<JsonValue, RtErr> {
        let r = resolve_dir(&root, &input, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.into_owned()))?;
        if !r.real.is_dir() {
            return Err((StatusCode::BAD_REQUEST, "不是資料夾".into()));
        }
        let mut dirs = vec![(r.virt.clone(), r.real.clone())];
        let in_zip = r.virt.to_ascii_lowercase().contains(".zip");
        // 上一層與兄弟資料夾：不能超出 --dir（zip 內則不能超出該 zip）
        let up = parent_virt(&r.virt).zip(r.real.parent().map(Path::to_path_buf));
        if let Some((pv, parent)) = up.filter(|(_, p)| unrestricted || in_zip || p.starts_with(&root)) {
            dirs.push((pv.clone(), parent.clone()));
            dirs.extend(entries(&parent, true).into_iter().filter(|(_, d)| *d != r.real).map(|(n, d)| (join(&pv, &n), d)));
        }
        let base = r.real.parent().map(Path::to_path_buf).unwrap_or_else(|| r.real.clone());
        Ok(scan(&dirs, &frame, |p| unrestricted || p.starts_with(&root) || (in_zip && p.starts_with(&base))))
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(j)) => Json(j).into_response(),
        Ok(Err(e)) => e.into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

/// 回傳 cGy（i16，最大 327 Gy）的 little-endian bytes
fn decode_dose(p: &Path) -> Result<Vec<u8>, RtErr> {
    if !is_dicom(p) {
        return Err(bad("不是 DICOM 檔"));
    }
    let o = OpenFileOptions::new().open_file(p).map_err(|e| bad(format!("DICOM 讀取失敗: {e}")))?;
    if text(&o, tags::MODALITY) != "RTDOSE" || text(&o, tags::DOSE_UNITS) != "GY" {
        return Err(bad("只支援單位為 Gy 的 RTDOSE"));
    }
    let bits = int(&o, tags::BITS_ALLOCATED).unwrap_or(0);
    let n = [tags::ROWS, tags::COLUMNS, tags::NUMBER_OF_FRAMES].iter().map(|t| int(&o, *t).unwrap_or(0).max(0) as usize).try_fold(1usize, |a, b| a.checked_mul(b));
    let (Some(n), 16 | 32) = (n.filter(|&n| n > 0 && n <= 1 << 27), bits) else { return Err(bad("不支援的劑量格式")) };
    let px = o.element(tags::PIXEL_DATA).map_err(|_| bad("沒有劑量資料"))?;
    let Value::Primitive(v) = px.value() else { return Err(bad("不支援壓縮的劑量檔")) };
    let data = v.to_bytes();
    let size = bits as usize / 8;
    if data.len() < n * size {
        return Err(bad("劑量資料長度不足"));
    }
    let scale = float(&o, tags::DOSE_GRID_SCALING).ok_or_else(|| bad("缺少 DoseGridScaling"))? * 100.0;
    Ok(data[..n * size]
        .chunks_exact(size)
        .flat_map(|c| {
            let raw = if size == 4 { u32::from_ne_bytes([c[0], c[1], c[2], c[3]]) } else { u32::from(u16::from_ne_bytes([c[0], c[1]])) };
            ((f64::from(raw) * scale).round().clamp(0.0, f64::from(i16::MAX)) as i16).to_le_bytes()
        })
        .collect())
}

async fn dose(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let input = q.get("path").cloned().unwrap_or_default();
    let job = move || -> Result<Vec<u8>, RtErr> {
        let r = resolve_dir(&root, &input, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.into_owned()))?;
        decode_dose(&r.real)
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(d)) => ([(header::CONTENT_TYPE, "application/octet-stream")], d).into_response(),
        Ok(Err(e)) => e.into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parent_stops_at_zip_and_root() {
        assert_eq!(parent_virt("LUNG003/CT"), Some("LUNG003".into()));
        assert_eq!(parent_virt("LUNG003"), Some(String::new()));
        assert_eq!(parent_virt(""), None);
        assert_eq!(parent_virt("a/x.zip"), None);
        assert_eq!(parent_virt("a/x.zip/CT"), Some("a/x.zip".into()));
    }
}
