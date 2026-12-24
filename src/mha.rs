//! MetaImage（`.mha`）讀取，給 CT 分頁用：影像當成一個序列開啟，劑量疊在影像上。
//!   - `GET /api/mha?path=<檔案>`：整個影像體，little-endian i16，切片順序同 DICOM（沿 u×v 由大到小）。
//!   - `GET /api/mha-doses?path=<資料夾>`：找這個資料夾、其下 `dose/`、旁邊 `../dose/` 裡的劑量檔。
//!   - `GET /api/mha-dose?path=<檔案>` 或 `?path=<資料夾>&group=<名稱>`：一個劑量檔，或一組（`名稱_CPnnn.mha`）相加；
//!     little-endian u16，實際值 = q × max / 65535，格點資訊在 `X-Mha-Info`（JSON）。
//!
//! 只支援 3D、單一通道、資料在同一個檔（`ElementDataFile = LOCAL`），可為 zlib 壓縮。
//! 劑量檔以檔名認定（含 `dose`，不分大小寫），因為影像和劑量常常都是 float，內容分不出來。

use std::collections::{BTreeMap, HashMap};
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use axum::{
    Json, Router,
    extract::{Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
    routing::get,
};
use serde_json::json;

use crate::ct::{CtErr, bad, with_path};
use crate::instance::Shared;

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .route("/api/mha", get(image))
        .route("/api/mha-doses", get(doses))
        .route("/api/mha-dose", get(dose))
        .with_state(shared)
}

/// 單一影像體的體素上限（解壓後以 f32 佔約 800 MB）
const MAX_VOXELS: usize = 200_000_000;
const MAX_SIDE: usize = 4096;

#[derive(Clone, PartialEq, Debug)]
pub(crate) struct Grid {
    /// 各索引軸的體素數
    dims: [usize; 3],
    spacing: [f64; 3],
    offset: [f64; 3],
    /// 各索引軸在病人座標（LPS）的單位方向
    dir: [[f64; 3]; 3],
}

pub(crate) struct Header {
    pub(crate) grid: Grid,
    element: String,
    big_endian: bool,
    compressed: bool,
    /// 原始標頭（給標籤清單顯示）
    pub(crate) fields: Vec<(String, String)>,
}

pub(crate) fn is_mha(name: &str) -> bool {
    name.to_ascii_lowercase().ends_with(".mha")
}

pub(crate) fn is_dose_name(name: &str) -> bool {
    is_mha(name) && name.to_ascii_lowercase().contains("dose")
}

/// 讀文字標頭，停在 `ElementDataFile` 那一行；之後的位元組就是像素資料。
fn read_header(r: &mut impl BufRead) -> Result<Header, CtErr> {
    let mut fields: Vec<(String, String)> = Vec::new();
    let mut total = 0;
    loop {
        let mut line = Vec::new();
        let n = r.by_ref().take(4096).read_until(b'\n', &mut line).map_err(|e| bad(format!("讀取失敗: {e}")))?;
        total += n;
        if n == 0 || total > 65536 {
            return Err(bad("不是 MetaImage 檔（找不到 ElementDataFile）"));
        }
        let text = String::from_utf8_lossy(&line);
        let Some((k, v)) = text.split_once('=') else { return Err(bad("不是 MetaImage 檔")) };
        fields.push((k.trim().to_owned(), v.trim().to_owned()));
        if k.trim() == "ElementDataFile" {
            break;
        }
    }
    let get = |keys: &[&str]| keys.iter().find_map(|k| fields.iter().find(|(f, _)| f == k).map(|(_, v)| v.as_str()));
    let numbers = |keys: &[&str], n: usize| -> Option<Vec<f64>> {
        let v: Vec<f64> = get(keys)?.split_whitespace().filter_map(|x| x.parse().ok()).filter(|x: &f64| x.is_finite()).collect();
        (v.len() == n).then_some(v)
    };
    let flag = |keys: &[&str]| get(keys).is_some_and(|v| v.eq_ignore_ascii_case("true"));
    if get(&["NDims"]) != Some("3") || get(&["ElementNumberOfChannels"]).is_some_and(|v| v != "1") {
        return Err(bad("只支援 3D、單一通道的 MetaImage"));
    }
    if get(&["ElementDataFile"]) != Some("LOCAL") {
        return Err(bad("只支援資料在同一個檔的 .mha（ElementDataFile = LOCAL）"));
    }
    let size = numbers(&["DimSize"], 3).ok_or_else(|| bad("缺少 DimSize"))?;
    let dims: [usize; 3] = std::array::from_fn(|i| size[i] as usize);
    if dims.iter().any(|&d| d == 0 || d > MAX_SIDE) || dims.iter().product::<usize>() > MAX_VOXELS {
        return Err(bad("影像尺寸不合理或太大"));
    }
    let spacing = numbers(&["ElementSpacing", "ElementSize"], 3).unwrap_or_else(|| vec![1.0; 3]);
    let offset = numbers(&["Offset", "Position", "Origin"], 3).unwrap_or_else(|| vec![0.0; 3]);
    let m = numbers(&["TransformMatrix", "Orientation", "Rotation"], 9).unwrap_or_else(|| vec![1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0]);
    if spacing.iter().any(|&s| s <= 0.0) {
        return Err(bad("ElementSpacing 不合理"));
    }
    let grid = Grid {
        dims,
        spacing: std::array::from_fn(|i| spacing[i]),
        offset: std::array::from_fn(|i| offset[i]),
        dir: std::array::from_fn(|a| std::array::from_fn(|i| m[a * 3 + i])),
    };
    let element = get(&["ElementType"]).unwrap_or_default().to_owned();
    let big_endian = flag(&["BinaryDataByteOrderMSB", "ElementByteOrderMSB"]);
    let compressed = flag(&["CompressedData"]);
    Ok(Header { grid, element, big_endian, compressed, fields })
}

pub(crate) fn open_header(p: &Path) -> Result<Header, CtErr> {
    let f = std::fs::File::open(p).map_err(|e| bad(format!("無法開啟: {e}")))?;
    read_header(&mut BufReader::new(f))
}

fn element_size(t: &str) -> Option<usize> {
    Some(match t {
        "MET_UCHAR" | "MET_CHAR" => 1,
        "MET_USHORT" | "MET_SHORT" => 2,
        "MET_UINT" | "MET_INT" | "MET_FLOAT" => 4,
        "MET_DOUBLE" => 8,
        _ => return None,
    })
}

/// 標頭之後的資料 → f32（索引順序同檔案：第一軸變化最快）。
fn read_data(mut r: impl Read, h: &Header) -> Result<Vec<f32>, CtErr> {
    let size = element_size(&h.element).ok_or_else(|| bad(format!("不支援的 ElementType {}", h.element)))?;
    let want = h.grid.dims.iter().product::<usize>() * size;
    let mut raw = Vec::with_capacity(want);
    let read = if h.compressed {
        flate2::read::ZlibDecoder::new(r).take(want as u64).read_to_end(&mut raw)
    } else {
        r.by_ref().take(want as u64).read_to_end(&mut raw)
    };
    read.map_err(|e| bad(format!("像素資料讀取失敗: {e}")))?;
    if raw.len() != want {
        return Err(bad("像素資料長度不足"));
    }
    macro_rules! convert {
        ($t:ty) => {
            raw.chunks_exact(size)
                .map(|c| {
                    let b = c.try_into().unwrap();
                    (if h.big_endian { <$t>::from_be_bytes(b) } else { <$t>::from_le_bytes(b) }) as f32
                })
                .collect()
        };
    }
    Ok(match h.element.as_str() {
        "MET_UCHAR" => convert!(u8),
        "MET_CHAR" => convert!(i8),
        "MET_USHORT" => convert!(u16),
        "MET_SHORT" => convert!(i16),
        "MET_UINT" => convert!(u32),
        "MET_INT" => convert!(i32),
        "MET_FLOAT" => convert!(f32),
        _ => convert!(f64),
    })
}

fn load(p: &Path) -> Result<(Header, Vec<f32>), CtErr> {
    let f = std::fs::File::open(p).map_err(|e| bad(format!("無法開啟: {e}")))?;
    let mut r = BufReader::new(f);
    let h = read_header(&mut r)?;
    let data = read_data(r, &h)?;
    Ok((h, data))
}

/// 轉成 CT 分頁的切片順序：第三軸沿 u×v 遞減（軸切面即頭 → 腳），和 DICOM 序列一致。
pub(crate) struct Layout {
    pub(crate) cols: usize,
    pub(crate) rows: usize,
    pub(crate) n: usize,
    /// [列間距, 行間距]（mm），同 DICOM PixelSpacing
    pub(crate) spacing: [f64; 2],
    pub(crate) slice_spacing: f64,
    /// 同 DICOM ImageOrientationPatient
    pub(crate) orientation: [f64; 6],
    /// 第一張切片左上角體素
    pub(crate) origin: [f64; 3],
    /// 各切片沿 u×v 的位置（mm，遞減）
    pub(crate) positions: Vec<f64>,
    flip: bool,
}

pub(crate) fn layout(g: &Grid) -> Result<Layout, CtErr> {
    let [u, v, k] = g.dir;
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let dot = |a: [f64; 3], b: [f64; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let along = dot(n, k);
    if (along.abs() - 1.0).abs() > 1e-3 {
        return Err(bad("不支援傾斜（非直角）的影像格點"));
    }
    let flip = along > 0.0;
    let count = g.dims[2];
    let step = g.spacing[2];
    let origin: [f64; 3] = std::array::from_fn(|i| g.offset[i] + if flip { k[i] * step * (count - 1) as f64 } else { 0.0 });
    let first = dot(origin, n);
    Ok(Layout {
        cols: g.dims[0],
        rows: g.dims[1],
        n: count,
        spacing: [g.spacing[1], g.spacing[0]],
        slice_spacing: step,
        orientation: [u[0], u[1], u[2], v[0], v[1], v[2]],
        origin,
        positions: (0..count).map(|i| first - step * i as f64).collect(),
        flip,
    })
}

/// 依 `Layout` 的切片順序重排。
fn reorder<T: Copy>(data: Vec<T>, l: &Layout) -> Vec<T> {
    if !l.flip {
        return data;
    }
    data.chunks_exact(l.cols * l.rows).rev().flatten().copied().collect()
}

fn image_bytes(p: &Path) -> Result<Vec<u8>, CtErr> {
    let (h, data) = load(p)?;
    let l = layout(&h.grid)?;
    Ok(reorder(data, &l).into_iter().flat_map(|v| (v.round().clamp(-32767.0, 32767.0) as i16).to_le_bytes()).collect())
}

/// `Dose_B0_CP012.mha` → (`Dose_B0`, 12)；沒有 `_CPnnn` 的自成一組。
fn split_cp(name: &str) -> (&str, Option<u32>) {
    let stem = &name[..name.len() - 4];
    match stem.rsplit_once("_CP") {
        Some((g, n)) if !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()) => (g, n.parse().ok()),
        _ => (stem, None),
    }
}

/// 資料夾裡的劑量檔：(檔名, 真實路徑)，依檔名排序。
fn dose_files(dir: &Path, allowed: &dyn Fn(&Path) -> bool) -> Vec<(String, PathBuf)> {
    let Ok(rd) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut files: Vec<(String, PathBuf)> = rd
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            if !is_dose_name(&name) {
                return None;
            }
            let real = std::fs::canonicalize(e.path()).ok()?;
            (real.is_file() && allowed(&real)).then_some((name, real))
        })
        .collect();
    files.sort();
    files
}

/// 要找劑量的三個位置：自己、`dose/`、`../dose/`
fn dose_candidates(path: &str) -> Vec<String> {
    let base = path.trim_end_matches('/');
    let child = if path.is_empty() { "dose".to_owned() } else { format!("{base}/dose") };
    let mut out = vec![path.to_owned(), child];
    if !base.is_empty() {
        out.push(match base.rsplit_once('/') {
            Some(("", _)) => "/dose".to_owned(),
            Some((parent, _)) => format!("{parent}/dose"),
            None => "dose".to_owned(),
        });
    }
    out.dedup();
    out
}

async fn doses(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let path = q.get("path").cloned().unwrap_or_default();
    for candidate in dose_candidates(&path) {
        let q = HashMap::from([("path".to_owned(), candidate)]);
        let found = with_path(shared.clone(), q, |dir, virt, allowed| {
            let mut groups: BTreeMap<String, Vec<String>> = BTreeMap::new();
            for (name, _) in dose_files(&dir, allowed) {
                groups.entry(split_cp(&name).0.to_owned()).or_default().push(name);
            }
            Ok((virt, groups))
        })
        .await;
        if let Ok((dir, groups)) = found
            && !groups.is_empty()
        {
            let groups: Vec<_> = groups.into_iter().map(|(name, files)| json!({ "name": name, "files": files })).collect();
            return Json(json!({ "dir": dir, "groups": groups })).into_response();
        }
    }
    Json(json!({ "dir": "", "groups": [] })).into_response()
}

/// 多個同格點的劑量檔相加（分給幾個執行緒解壓）。
fn sum(files: &[PathBuf]) -> Result<(Grid, Vec<f32>), CtErr> {
    let Some(first) = files.first() else { return Err((StatusCode::NOT_FOUND, "沒有劑量檔".into())) };
    let grid = open_header(first)?.grid;
    let threads = std::thread::available_parallelism().map_or(4, usize::from).clamp(1, 8);
    let chunk = files.len().div_ceil(threads);
    let parts: Vec<Result<Vec<f32>, CtErr>> = std::thread::scope(|s| {
        let jobs: Vec<_> = files
            .chunks(chunk)
            .map(|c| {
                let grid = &grid;
                s.spawn(move || {
                    let mut acc = vec![0f32; grid.dims.iter().product()];
                    for p in c {
                        let (h, data) = load(p)?;
                        if h.grid != *grid {
                            return Err(bad("這一組劑量檔的格點不一致，無法相加"));
                        }
                        acc.iter_mut().zip(data).for_each(|(a, v)| *a += v);
                    }
                    Ok(acc)
                })
            })
            .collect();
        jobs.into_iter().map(|j| j.join().unwrap_or_else(|_| Err(bad("加總失敗")))).collect()
    });
    let mut total: Option<Vec<f32>> = None;
    for part in parts {
        let part = part?;
        match &mut total {
            Some(t) => t.iter_mut().zip(part).for_each(|(a, v)| *a += v),
            None => total = Some(part),
        }
    }
    Ok((grid, total.unwrap_or_default()))
}

/// 量化成 u16（傳輸量是 f32 的一半）；負值與非數值當 0。
fn quantize(data: &[f32]) -> (f32, Vec<u8>) {
    let max = data.iter().copied().filter(|v| v.is_finite()).fold(0f32, f32::max);
    let k = if max > 0.0 { 65535.0 / f64::from(max) } else { 0.0 };
    let q = |v: f32| if v.is_finite() { (f64::from(v) * k).round().clamp(0.0, 65535.0) as u16 } else { 0 };
    (max, data.iter().flat_map(|&v| q(v).to_le_bytes()).collect())
}

async fn dose(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let group = q.get("group").cloned();
    let r = with_path(shared, q, move |p, _, allowed| {
        let files = match &group {
            Some(g) => dose_files(&p, allowed).into_iter().filter(|(n, _)| split_cp(n).0 == g).map(|(_, p)| p).collect(),
            None => vec![p],
        };
        let (grid, data) = sum(&files)?;
        let l = layout(&grid)?;
        let (max, bytes) = quantize(&reorder(data, &l));
        let [u, v] = [&l.orientation[..3], &l.orientation[3..]];
        // 第三軸：−(u × v)
        let w = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]];
        let info = json!({
            "dims": [l.cols, l.rows, l.n],
            "spacing": [l.spacing[1], l.spacing[0], l.slice_spacing],
            "origin": l.origin, "u": u, "v": v, "w": w,
            "max": max, "files": files.len(),
        });
        Ok((info.to_string(), bytes))
    })
    .await;
    match r {
        Ok((info, bytes)) => (
            [(header::CONTENT_TYPE, "application/octet-stream".to_owned()), (header::HeaderName::from_static("x-mha-info"), info)],
            bytes,
        )
            .into_response(),
        Err(e) => e.into_response(),
    }
}

async fn image(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    match with_path(shared, q, |p, _, _| image_bytes(&p)).await {
        Ok(data) => ([(header::CONTENT_TYPE, "application/octet-stream")], data).into_response(),
        Err(e) => e.into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn file(extra: &str, data: &[u8]) -> Vec<u8> {
        let mut f = format!("ObjectType = Image\nNDims = 3\nDimSize = 2 1 2\nElementSpacing = 2 3 5\nOffset = 10 20 30\n{extra}ElementDataFile = LOCAL\n")
            .into_bytes();
        f.extend_from_slice(data);
        f
    }

    fn parse(bytes: &[u8]) -> (Header, Vec<f32>) {
        let mut r = bytes;
        let h = read_header(&mut r).unwrap();
        let d = read_data(r, &h).unwrap();
        (h, d)
    }

    #[test]
    fn reads_raw_and_zlib() {
        let raw: Vec<u8> = [1.0f32, 2.0, 3.0, 4.0].iter().flat_map(|v| v.to_le_bytes()).collect();
        assert_eq!(parse(&file("ElementType = MET_FLOAT\n", &raw)).1, [1.0, 2.0, 3.0, 4.0]);
        let mut z = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::default());
        z.write_all(&raw).unwrap();
        let z = z.finish().unwrap();
        assert_eq!(parse(&file("ElementType = MET_FLOAT\nCompressedData = True\n", &z)).1, [1.0, 2.0, 3.0, 4.0]);
        let be = [0xff, 0xfe, 0, 1, 0, 2, 0, 3];
        assert_eq!(parse(&file("ElementType = MET_SHORT\nBinaryDataByteOrderMSB = True\n", &be)).1, [-2.0, 1.0, 2.0, 3.0]);
    }

    #[test]
    fn rejects_short_data_and_external_file() {
        let mut r: &[u8] = &file("ElementType = MET_SHORT\n", &[0, 0]);
        let h = read_header(&mut r).unwrap();
        assert!(read_data(r, &h).is_err());
        let mut r: &[u8] = b"NDims = 3\nDimSize = 1 1 1\nElementDataFile = ../secret.raw\n";
        assert!(read_header(&mut r).is_err());
    }

    #[test]
    fn slices_reordered_head_first() {
        let (h, d) = parse(&file("ElementType = MET_UCHAR\n", &[1, 2, 3, 4]));
        let l = layout(&h.grid).unwrap();
        // z 遞增的檔案：第一張改成最上面那張
        assert_eq!(l.origin, [10.0, 20.0, 35.0]);
        assert_eq!(l.positions, [35.0, 30.0]);
        assert_eq!(l.spacing, [3.0, 2.0]);
        assert_eq!(reorder(d, &l), [3.0, 4.0, 1.0, 2.0]);
        // z 遞減（方向矩陣第三軸為 -z）：順序不變
        let (h, d) = parse(&file("ElementType = MET_UCHAR\nTransformMatrix = 1 0 0 0 1 0 0 0 -1\n", &[1, 2, 3, 4]));
        let l = layout(&h.grid).unwrap();
        assert_eq!((l.origin, reorder(d, &l)), ([10.0, 20.0, 30.0], vec![1.0, 2.0, 3.0, 4.0]));
    }

    #[test]
    fn dose_names_groups_and_folders() {
        assert!(is_dose_name("Dose_B0_CP000.mha") && !is_dose_name("ct.mha") && !is_dose_name("dose.json"));
        assert_eq!(split_cp("Dose_B0_CP012.mha"), ("Dose_B0", Some(12)));
        assert_eq!(split_cp("plan_dose.mha"), ("plan_dose", None));
        assert_eq!(dose_candidates("a/b/image"), ["a/b/image", "a/b/image/dose", "a/b/dose"]);
        assert_eq!(dose_candidates("/image"), ["/image", "/image/dose", "/dose"]);
        assert_eq!(dose_candidates(""), ["", "dose"]);
    }

    #[test]
    fn quantized_to_u16() {
        let (max, b) = quantize(&[0.0, 1.0, 0.25, -1.0, f32::NAN]);
        assert_eq!(max, 1.0);
        assert_eq!(b, [0, 0, 0xff, 0xff, 0x00, 0x40, 0, 0, 0, 0]);
    }
}
