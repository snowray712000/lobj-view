//! CT 分頁（`/ct`）的後端：讀 DICOM（dicom-rs）。
//!   - `GET /api/ct-series?path=<資料夾>`：掃描資料夾（不含子資料夾）內的 DICOM 影像，依 series 分組、依空間位置排序。
//!   - `GET /api/ct-slice?path=<檔案>`：一張切片的像素，little-endian i16，已套用 rescale（CT 即 HU）。
//!   - `GET /api/ct-tags?path=<檔案>`：該檔的 DICOM tag 清單（不含像素）。
//!   - `.mha` 影像也列成序列（`scan_mha`；像素走 `/api/mha`，見 mha.rs）。
//!   - `POST /api/ct-mesh?path=<資料夾>&iso=<HU>`：把前端算好的等值面（binary PLY）存進該資料夾（只限本機或登入）。
//!
//! 只支援未壓縮、單一影格、單一通道、8 / 16 bits 的影像（CT / MR 常見格式）。
//! 路徑規則同其他分頁（`resolve_dir`：限制在 `--dir` 內，本機模式不限；可穿過 .zip）。

use std::collections::{BTreeMap, HashMap};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use dicom_core::Tag;
use dicom_core::dictionary::{DataDictionary, DataDictionaryEntry};
use dicom_core::header::Header;
use dicom_core::value::Value;
use dicom_dictionary_std::{StandardDataDictionary, tags};
use dicom_object::{DefaultDicomObject, InMemDicomObject, OpenFileOptions};
use serde_json::json;

use crate::instance::Shared;
use crate::lobj_api::resolve_dir;
use crate::mha;

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .route("/api/ct-series", get(series))
        .route("/api/ct-slice", get(slice))
        .route("/api/ct-tags", get(dicom_tags))
        .route("/api/ct-mesh", post(save_mesh).layer(DefaultBodyLimit::max(MAX_MESH_BYTES)))
        .with_state(shared)
}

pub(crate) type CtErr = (StatusCode, String);

const MAX_MESH_BYTES: usize = 512 << 20;
const REMOTE_MSG: &str = "儲存網格會寫入伺服器上的檔案，只在伺服器監聽本機位址或登入後開放";

pub(crate) fn bad(m: impl Into<String>) -> CtErr {
    (StatusCode::UNPROCESSABLE_ENTITY, m.into())
}

/// Part 10 檔案：128 bytes preamble 後是 "DICM"（副檔名不一定是 .dcm，所以看內容）。
pub(crate) fn is_dicom(p: &Path) -> bool {
    let mut head = [0u8; 132];
    std::fs::File::open(p).and_then(|mut f| f.read_exact(&mut head)).is_ok() && &head[128..] == b"DICM"
}

/// `header_only`：讀到 PixelData 之前就停（掃描整個資料夾時省下大部分 I/O）。
fn open(p: &Path, header_only: bool) -> Result<DefaultDicomObject, CtErr> {
    if !is_dicom(p) {
        return Err(bad("不是 DICOM 檔"));
    }
    let mut o = OpenFileOptions::new();
    if header_only {
        o = o.read_until(tags::PIXEL_DATA);
    }
    o.open_file(p).map_err(|e| bad(format!("DICOM 讀取失敗: {e}")))
}

pub(crate) fn text(o: &InMemDicomObject, t: Tag) -> String {
    o.element_opt(t)
        .ok()
        .flatten()
        .and_then(|e| e.to_str().ok())
        .map(|s| s.trim_matches(|c: char| c.is_whitespace() || c == '\0').to_owned())
        .unwrap_or_default()
}

pub(crate) fn floats(o: &InMemDicomObject, t: Tag) -> Vec<f64> {
    o.element_opt(t).ok().flatten().and_then(|e| e.to_multi_float64().ok()).unwrap_or_default()
}

pub(crate) fn float(o: &InMemDicomObject, t: Tag) -> Option<f64> {
    floats(o, t).first().copied()
}

pub(crate) fn int(o: &InMemDicomObject, t: Tag) -> Option<i64> {
    o.element_opt(t).ok().flatten().and_then(|e| e.to_int::<i64>().ok())
}

/// 影像格式檢查；回傳 (rows, cols, bits_allocated)。
fn image_format(o: &DefaultDicomObject) -> Result<(usize, usize, i64), CtErr> {
    let (Some(rows), Some(cols)) = (int(o, tags::ROWS), int(o, tags::COLUMNS)) else { return Err(bad("不是影像")) };
    let bits = int(o, tags::BITS_ALLOCATED).unwrap_or(16);
    if int(o, tags::SAMPLES_PER_PIXEL).unwrap_or(1) != 1 || !(bits == 8 || bits == 16) || int(o, tags::NUMBER_OF_FRAMES).unwrap_or(1) > 1 {
        return Err(bad("不支援的影像格式（只支援單一影格、灰階、8 / 16 bits）"));
    }
    if rows <= 0 || cols <= 0 || rows > 8192 || cols > 8192 {
        return Err(bad("影像尺寸不合理"));
    }
    Ok((rows as usize, cols as usize, bits))
}

struct Slice {
    file: String,
    /// 沿切片法向量的位置（mm）；沒有 ImagePositionPatient 時為 None
    pos: Option<f64>,
    instance: i64,
    /// ImagePositionPatient（左上角體素的病人座標）
    origin: Option<[f64; 3]>,
}

struct Series {
    info: serde_json::Value,
    slices: Vec<Slice>,
}

/// ImagePositionPatient 投影到 ImageOrientationPatient 的法向量（沒有方向時用 z）。
fn slice_pos(ipp: &[f64], iop: &[f64]) -> Option<f64> {
    if ipp.len() < 3 {
        return None;
    }
    let n = if iop.len() >= 6 {
        [
            iop[1] * iop[5] - iop[2] * iop[4],
            iop[2] * iop[3] - iop[0] * iop[5],
            iop[0] * iop[4] - iop[1] * iop[3],
        ]
    } else {
        [0.0, 0.0, 1.0]
    };
    Some(ipp[0] * n[0] + ipp[1] * n[1] + ipp[2] * n[2])
}

/// 預設視窗（檔案裡的 WindowCenter / WindowWidth，可能有多組）。
fn windows(o: &DefaultDicomObject) -> Vec<serde_json::Value> {
    let names = text(o, tags::WINDOW_CENTER_WIDTH_EXPLANATION);
    let names: Vec<&str> = names.split('\\').collect();
    floats(o, tags::WINDOW_CENTER)
        .iter()
        .zip(floats(o, tags::WINDOW_WIDTH))
        .enumerate()
        .map(|(i, (c, w))| json!({ "c": c, "w": w, "name": names.get(i).copied().unwrap_or("") }))
        .collect()
}

/// 掃描 `dir` 內的檔案。`allowed`：canonicalize 後的路徑是否可讀（擋掉指到範圍外的符號連結）。
fn scan(dir: &Path, allowed: impl Fn(&Path) -> bool) -> Result<(Vec<Series>, usize), CtErr> {
    let rd = std::fs::read_dir(dir).map_err(|e| bad(format!("無法列出資料夾: {e}")))?;
    let mut files: Vec<(String, PathBuf)> = rd
        .flatten()
        .filter_map(|e| {
            let real = std::fs::canonicalize(e.path()).ok()?;
            (real.is_file() && allowed(&real)).then(|| (e.file_name().to_string_lossy().into_owned(), real))
        })
        .collect();
    files.sort();
    let mut map: BTreeMap<String, Series> = BTreeMap::new();
    let mut skipped = 0; // 是 DICOM 但不能顯示（RTPLAN、RTDOSE…）
    for (name, real) in files {
        if !is_dicom(&real) {
            continue;
        }
        let Ok(o) = open(&real, true) else {
            skipped += 1;
            continue;
        };
        let Ok((rows, cols, _)) = image_format(&o) else {
            skipped += 1;
            continue;
        };
        let iop = floats(&o, tags::IMAGE_ORIENTATION_PATIENT);
        let ipp = floats(&o, tags::IMAGE_POSITION_PATIENT);
        let pos = slice_pos(&ipp, &iop);
        // 同一個 series 裡尺寸或方向不同的影像（例如定位像）分開顯示
        let dirs: Vec<i64> = iop.iter().map(|v| (v * 1000.0).round() as i64).collect();
        let key = format!("{}|{rows}x{cols}|{dirs:?}", text(&o, tags::SERIES_INSTANCE_UID));
        let s = map.entry(key).or_insert_with(|| {
            let spacing = floats(&o, tags::PIXEL_SPACING);
            Series {
                info: json!({
                    "frame": text(&o, tags::FRAME_OF_REFERENCE_UID),
                    "description": ([text(&o, tags::SERIES_DESCRIPTION), text(&o, tags::PROTOCOL_NAME)].into_iter().find(|s| !s.is_empty()).unwrap_or_default()),
                    "number": text(&o, tags::SERIES_NUMBER),
                    "modality": text(&o, tags::MODALITY),
                    "patient_id": text(&o, tags::PATIENT_ID),
                    "study_date": text(&o, tags::STUDY_DATE),
                    "rows": rows,
                    "cols": cols,
                    // [列間距, 行間距]（mm）
                    "spacing": if spacing.len() >= 2 { json!([spacing[0], spacing[1]]) } else { json!(null) },
                    "thickness": float(&o, tags::SLICE_THICKNESS),
                    "orientation": iop,
                    "windows": windows(&o),
                }),
                slices: Vec::new(),
            }
        });
        let origin = <[f64; 3]>::try_from(ipp).ok();
        s.slices.push(Slice { file: name, pos, instance: int(&o, tags::INSTANCE_NUMBER).unwrap_or(0), origin });
    }
    let mut out: Vec<Series> = map.into_values().collect();
    for s in &mut out {
        sort_slices(&mut s.slices);
        s.info["origin"] = json!(s.slices.first().and_then(|x| x.origin));
    }
    // 張數多的（主要的掃描）排前面
    out.sort_by_key(|s| std::cmp::Reverse(s.slices.len()));
    Ok((out, skipped))
}

/// 依空間位置由大到小（軸切面即頭 → 腳）；沒有位置資訊就依 InstanceNumber、檔名。
fn sort_slices(v: &mut [Slice]) {
    if v.iter().all(|s| s.pos.is_some()) {
        v.sort_by(|a, b| b.pos.unwrap().total_cmp(&a.pos.unwrap()).then(a.instance.cmp(&b.instance)));
    } else {
        v.sort_by(|a, b| a.instance.cmp(&b.instance).then_with(|| a.file.cmp(&b.file)));
    }
}

/// 儲存值 → 實際值（CT 即 HU）：取 bits_stored 個低位、有號時做符號延伸，再套 rescale。
fn rescale(raw: u16, bits_stored: u32, signed: bool, slope: f64, intercept: f64) -> i16 {
    let bits = bits_stored.clamp(1, 16);
    let mut v = (u32::from(raw) & ((1u32 << bits) - 1)) as i32;
    if signed && v & (1 << (bits - 1)) != 0 {
        v -= 1 << bits;
    }
    (f64::from(v) * slope + intercept).round().clamp(f64::from(i16::MIN), f64::from(i16::MAX)) as i16
}

/// 回傳 (rows, cols, little-endian i16 像素)。
fn decode(p: &Path) -> Result<(usize, usize, Vec<u8>), CtErr> {
    let o = open(p, false)?;
    let (rows, cols, bits) = image_format(&o)?;
    let px = o.element(tags::PIXEL_DATA).map_err(|_| bad("沒有像素資料"))?;
    let data = match px.value() {
        Value::Primitive(v) => v.to_bytes(),
        _ => return Err(bad(format!("不支援壓縮的影像（transfer syntax {}）", o.meta().transfer_syntax()))),
    };
    let n = rows * cols;
    if data.len() < n * (bits as usize / 8) {
        return Err(bad("像素資料長度不足"));
    }
    let bits_stored = int(&o, tags::BITS_STORED).unwrap_or(bits) as u32;
    let signed = int(&o, tags::PIXEL_REPRESENTATION) == Some(1);
    let slope = float(&o, tags::RESCALE_SLOPE).unwrap_or(1.0);
    let intercept = float(&o, tags::RESCALE_INTERCEPT).unwrap_or(0.0);
    let invert = text(&o, tags::PHOTOMETRIC_INTERPRETATION) == "MONOCHROME1";
    let mut out = Vec::with_capacity(n * 2);
    for i in 0..n {
        let raw = if bits == 16 { u16::from_ne_bytes([data[2 * i], data[2 * i + 1]]) } else { u16::from(data[i]) };
        let mut v = rescale(raw, bits_stored, signed, slope, intercept);
        // MONOCHROME1（值越大越暗）不常見於 CT，反相後前端可一律當 MONOCHROME2
        if invert {
            v = v.saturating_neg();
        }
        out.extend_from_slice(&v.to_le_bytes());
    }
    Ok((rows, cols, out))
}

/// 資料夾裡的 `.mha` 影像：一個檔一個序列。劑量檔不列，只回傳個數（前端提示用）。
fn scan_mha(dir: &Path, allowed: &dyn Fn(&Path) -> bool) -> (Vec<serde_json::Value>, usize) {
    let Ok(rd) = std::fs::read_dir(dir) else { return (Vec::new(), 0) };
    let mut names: Vec<String> = rd.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| mha::is_mha(n)).collect();
    names.sort();
    let doses = names.iter().filter(|n| mha::is_dose_name(n)).count();
    let list = names
        .into_iter()
        .filter(|n| !mha::is_dose_name(n))
        .filter_map(|name| {
            let real = std::fs::canonicalize(dir.join(&name)).ok().filter(|p| p.is_file() && allowed(p))?;
            let l = mha::layout(&mha::open_header(&real).ok()?.grid).ok()?;
            let stem = name[..name.len() - 4].to_ascii_lowercase();
            // MetaImage 沒有模態欄位，只能看檔名
            let modality = ["CT", "MR"].into_iter().find(|m| stem.starts_with(&m.to_ascii_lowercase())).unwrap_or("");
            Some(json!({
                "mha": name, "description": name, "number": "", "modality": modality, "patient_id": "", "study_date": "", "frame": "",
                "rows": l.rows, "cols": l.cols, "spacing": l.spacing, "thickness": l.slice_spacing,
                "orientation": l.orientation, "origin": l.origin, "windows": [],
                "slices": l.positions.iter().map(|p| json!({ "file": name, "pos": p })).collect::<Vec<_>>(),
            }))
        })
        .collect();
    (list, doses)
}

fn tag_list(p: &Path) -> Result<Vec<serde_json::Value>, CtErr> {
    if p.file_name().is_some_and(|n| mha::is_mha(&n.to_string_lossy())) {
        let fields = mha::open_header(p)?.fields;
        return Ok(fields.into_iter().map(|(k, v)| json!({ "tag": "", "vr": "MetaImage", "name": k, "value": v })).collect());
    }
    let o = open(p, true)?;
    Ok(o.iter()
        .map(|e| {
            let tag = e.tag();
            let name = StandardDataDictionary.by_tag(tag).map(|d| d.alias()).unwrap_or("");
            let value = match e.value() {
                Value::Sequence(s) => format!("（sequence，{} 項）", s.items().len()),
                Value::PixelSequence(_) => "（像素資料）".into(),
                Value::Primitive(v) if v.calculate_byte_len() > 256 => format!("（{} bytes）", v.calculate_byte_len()),
                Value::Primitive(v) => v.to_str().trim_end_matches('\0').to_owned(),
            };
            json!({ "tag": format!("{:04X},{:04X}", tag.0, tag.1), "vr": e.vr().to_string(), "name": name, "value": value })
        })
        .collect())
}

/// 解析路徑後在背景執行緒跑 `job(真實路徑, 允許讀取的判斷)`。
pub(crate) async fn with_path<T: Send + 'static>(
    shared: Arc<Shared>,
    q: HashMap<String, String>,
    job: impl FnOnce(PathBuf, String, &dyn Fn(&Path) -> bool) -> Result<T, CtErr> + Send + 'static,
) -> Result<T, CtErr> {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let input = q.get("path").cloned().unwrap_or_default();
    tokio::task::spawn_blocking(move || {
        let r = resolve_dir(&root, &input, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.into_owned()))?;
        let base = r.real.clone();
        job(r.real, r.virt, &|p| unrestricted || p.starts_with(&root) || p.starts_with(&base))
    })
    .await
    .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
}

async fn series(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let r = with_path(shared, q, |dir, virt, allowed| {
        if !dir.is_dir() {
            return Err((StatusCode::BAD_REQUEST, "不是資料夾".into()));
        }
        let (list, skipped) = scan(&dir, allowed)?;
        let mut list: Vec<_> = list
            .into_iter()
            .map(|s| {
                let mut info = s.info;
                info["slices"] = s.slices.iter().map(|x| json!({ "file": x.file, "pos": x.pos })).collect();
                info
            })
            .collect();
        let (mha, doses) = scan_mha(&dir, allowed);
        list.extend(mha);
        Ok(json!({ "path": virt, "series": list, "skipped": skipped, "doses": doses }))
    })
    .await;
    match r {
        Ok(j) => Json(j).into_response(),
        Err(e) => e.into_response(),
    }
}

async fn slice(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    match with_path(shared, q, |p, _, _| decode(&p)).await {
        Ok((rows, cols, data)) => (
            [
                (header::CONTENT_TYPE, "application/octet-stream".to_owned()),
                (header::HeaderName::from_static("x-ct-rows"), rows.to_string()),
                (header::HeaderName::from_static("x-ct-cols"), cols.to_string()),
            ],
            data,
        )
            .into_response(),
        Err(e) => e.into_response(),
    }
}

async fn dicom_tags(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    match with_path(shared, q, |p, _, _| tag_list(&p)).await {
        Ok(v) => Json(v).into_response(),
        Err(e) => e.into_response(),
    }
}

/// 寫到 `dir/iso_<HU>HU.ply`，已存在就加 `_2`、`_3`…（不覆蓋）；回傳檔名。
fn write_new(dir: &Path, iso: i32, data: &[u8]) -> std::io::Result<String> {
    for n in 1.. {
        let name = if n == 1 { format!("iso_{iso}HU.ply") } else { format!("iso_{iso}HU_{n}.ply") };
        match std::fs::File::create_new(dir.join(&name)) {
            Ok(mut f) => return std::io::Write::write_all(&mut f, data).map(|()| name),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    unreachable!()
}

async fn save_mesh(State(shared): State<Arc<Shared>>, headers: HeaderMap, Query(q): Query<HashMap<String, String>>, body: Bytes) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG) {
        return e.into_response();
    }
    let Some(iso) = q.get("iso").and_then(|v| v.parse::<i32>().ok()) else {
        return (StatusCode::BAD_REQUEST, "缺少 iso").into_response();
    };
    if !body.starts_with(b"ply\n") {
        return (StatusCode::BAD_REQUEST, "不是 PLY").into_response();
    }
    let r = with_path(shared, q, move |dir, virt, _| {
        // zip 內的路徑解析到快取資料夾，寫在那裡會不見
        if !dir.is_dir() || virt.to_ascii_lowercase().contains(".zip") {
            return Err(bad("只能存到一般資料夾（zip 內不行，請改用下載）"));
        }
        let name = write_new(&dir, iso, &body).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("寫檔失敗: {e}")))?;
        let path = if virt.is_empty() { name } else { format!("{}/{name}", virt.trim_end_matches('/')) };
        Ok(json!({ "path": path }))
    })
    .await;
    match r {
        Ok(j) => Json(j).into_response(),
        Err(e) => e.into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rescale_signed_and_unsigned() {
        // LUNG004 型：unsigned，intercept -1024
        assert_eq!(rescale(0, 16, false, 1.0, -1024.0), -1024);
        assert_eq!(rescale(1064, 16, false, 1.0, -1024.0), 40);
        // LUNG005 型：signed，intercept 0
        assert_eq!(rescale(0xfc00, 16, true, 1.0, 0.0), -1024);
        // 12 bits 有號：符號延伸，高位的雜訊忽略
        assert_eq!(rescale(0xfc00, 12, true, 1.0, 0.0), -1024);
        assert_eq!(rescale(0xf001, 12, false, 1.0, 0.0), 1);
    }

    #[test]
    fn slices_ordered_by_position_then_instance() {
        let s = |f: &str, pos, instance| Slice { file: f.into(), pos, instance, origin: None };
        let mut v = vec![s("b", Some(-649.0), 3), s("c", Some(-310.0), 1), s("a", Some(-400.0), 2)];
        sort_slices(&mut v);
        assert_eq!(v.iter().map(|x| x.file.as_str()).collect::<Vec<_>>(), ["c", "a", "b"]);
        let mut v = vec![s("a", None, 2), s("b", Some(1.0), 1)];
        sort_slices(&mut v);
        assert_eq!(v[0].file, "b");
    }

    #[test]
    fn position_along_normal() {
        assert_eq!(slice_pos(&[1.0, 2.0, 3.0], &[1.0, 0.0, 0.0, 0.0, 1.0, 0.0]), Some(3.0));
        assert_eq!(slice_pos(&[], &[]), None);
    }
}
