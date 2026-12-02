//! 資料集統計頁（`/stat`）的後端：
//!   - `GET  /api/stat-case?path=<病例資料夾>`：讀該資料夾內所有 `.lobj2`，回傳有無上 / 下顎與出現過哪些 FDI。
//!   - `GET  /api/stat-csv?path=<資料集資料夾>`：回傳該資料夾裡既有的 `stat.csv` 原文（沒有就 404），讓前端直接載入而不必重算。
//!   - `POST /api/stat-save`：把前端組好的 CSV 寫成 `<資料集資料夾>/stat.csv`（UTF-8，含 BOM；只限本機）。
//!
//! 一個病例資料夾（例如 `sets141_001`）可能有 2 或 4 個檔（`1_lower` / `1_lower_study` …），仍算一個病例：
//! 上 / 下顎、FDI 都取聯集。
//!
//! 矯正 case（ortho）：同資料夾同一個顎有 2 個以上「非 study」檔（`lower_01`、`lower_14`…），或檔名含 `stage` / `step`。
//! 矯正過程可能拔牙，各階段 FDI 不一定相同，但統計只需第一個，所以每個顎只讀排序後的第一個檔，其餘略過（remark 註明）。
//! 區別：segment case 同顎有 2 檔時是「原檔 + `_study`」（有底 / 沒底），不算矯正。有異常（讀不到、檔名與 label 的上下顎矛盾、study 與原檔 FDI 不同）寫進 remark。

use std::collections::{BTreeSet, HashMap};
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use axum::{
    Json, Router,
    extract::{Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use lobj::Jaw;
use lobj::labels::{LabelKind, classify};

use crate::instance::Shared;
use crate::lobj_api::resolve_ex;

const REMOTE_MSG: &str = "統計輸出會寫入伺服器上的檔案，只在伺服器監聽本機位址或以 --admin 啟動時開放";

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .route("/api/stat-case", get(stat_case))
        .route("/api/stat-save", post(stat_save))
        .route("/api/stat-csv", get(stat_csv))
        .with_state(shared)
}

#[derive(Default, Debug, PartialEq)]
pub struct CaseStat {
    pub upper: bool,
    pub lower: bool,
    pub fdi: BTreeSet<i8>,
    pub remarks: Vec<String>,
    /// 是否判定為矯正 case（只讀每個顎的第一個檔）
    pub ortho: bool,
    /// 上 / 下顎的檔案數（含矯正 case 被略過的、study 檔；以檔名判斷，檔名無法判斷的再看 label）
    pub upper_files: usize,
    pub lower_files: usize,
}

fn jaw_name(j: Jaw) -> &'static str {
    match j {
        Jaw::Upper => "upper",
        Jaw::Lower => "lower",
    }
}

fn fname_lc(p: &Path) -> String {
    p.file_name().map(|n| n.to_string_lossy().to_ascii_lowercase()).unwrap_or_default()
}

/// 自然排序比較：連續數字當整數比，其餘逐字元比。
fn natural_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    let (mut i, mut j) = (0, 0);
    while i < a.len() && j < b.len() {
        if a[i].is_ascii_digit() && b[j].is_ascii_digit() {
            let (si, sj) = (i, j);
            while i < a.len() && a[i].is_ascii_digit() { i += 1 }
            while j < b.len() && b[j].is_ascii_digit() { j += 1 }
            let (da, db) = (std::str::from_utf8(&a[si..i]).unwrap().trim_start_matches('0'), std::str::from_utf8(&b[sj..j]).unwrap().trim_start_matches('0'));
            let o = da.len().cmp(&db.len()).then_with(|| da.cmp(db));
            if o != std::cmp::Ordering::Equal { return o }
        } else {
            if a[i] != b[j] { return a[i].cmp(&b[j]) }
            i += 1;
            j += 1;
        }
    }
    (a.len() - i).cmp(&(b.len() - j))
}

/// 判斷是否矯正 case；是的話每個顎只留第一個（非 study 優先）檔，jaw 無法由檔名判斷的檔照留。
fn select_files(files: Vec<std::path::PathBuf>, st: &mut CaseStat) -> Vec<std::path::PathBuf> {
    let info: Vec<(Option<Jaw>, bool)> = files.iter().map(|f| (Jaw::guess_from_path(f), fname_lc(f).contains("study"))).collect();
    let stage_step = files.iter().any(|f| {
        let n = fname_lc(f);
        n.contains("stage") || n.contains("step")
    });
    let multi = [Jaw::Upper, Jaw::Lower]
        .iter()
        .any(|&j| info.iter().filter(|(g, study)| *g == Some(j) && !study).count() >= 2);
    if !(stage_step || multi) {
        return files;
    }
    st.ortho = true;
    let mut seen: HashMap<Jaw, usize> = HashMap::new(); // 顎 → 已選檔的 index
    for (i, (g, study)) in info.iter().enumerate() {
        let Some(j) = *g else { continue };
        match seen.get(&j) {
            None => { seen.insert(j, i); }
            Some(&k) if info[k].1 && !study => { seen.insert(j, i); } // 之前選到 study，改選非 study
            _ => {}
        }
    }
    let mut kept = Vec::new();
    let mut skipped = 0;
    for (i, f) in files.into_iter().enumerate() {
        match info[i].0 {
            Some(j) if seen.get(&j) != Some(&i) => skipped += 1,
            _ => kept.push(f),
        }
    }
    st.remarks.push(format!("矯正 case：每個顎只讀第一個檔，略過 {skipped} 個"));
    kept
}

/// 統計一個病例資料夾（只看這一層的 `.lobj2`）。
pub fn stat_dir(dir: &Path) -> Result<CaseStat, String> {
    let mut files: Vec<_> = std::fs::read_dir(dir)
        .map_err(|e| format!("無法列出資料夾：{e}"))?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_file() && e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("lobj2")))
        .map(|e| e.path())
        .collect();
    // 自然排序：lower_2 排在 lower_10 之前
    files.sort_by(|a, b| natural_cmp(&fname_lc(a), &fname_lc(b)));
    let mut st = CaseStat::default();
    if files.is_empty() {
        st.remarks.push("沒有 .lobj2".into());
        return Ok(st);
    }
    for f in &files {
        match Jaw::guess_from_path(f) {
            Some(Jaw::Upper) => st.upper_files += 1,
            Some(Jaw::Lower) => st.lower_files += 1,
            None => {}
        }
    }
    let files = select_files(files, &mut st);
    // (顎, 是否 study) → 該組的 FDI，用來比對 study 與原檔
    let mut groups: HashMap<(Jaw, bool), BTreeSet<i8>> = HashMap::new();
    for f in &files {
        let name = f.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let obj = match lobj::load(f, None) {
            Ok(o) => o,
            Err(e) => {
                st.remarks.push(format!("{name} 讀取失敗：{e}"));
                continue;
            }
        };
        let Some(labels) = obj.labels.as_ref() else {
            st.remarks.push(format!("{name} 沒有 labels"));
            continue;
        };
        let mut set = BTreeSet::new();
        let (mut has_u, mut has_l) = (false, false);
        for &l in labels {
            match classify(l) {
                LabelKind::PermanentTooth { jaw } | LabelKind::PrimaryTooth { jaw } => {
                    set.insert(l);
                    if jaw == Jaw::Upper { has_u = true } else { has_l = true }
                }
                _ => {}
            }
        }
        // 上下顎：以 label 實際出現的牙為準；檔名若明確標示卻與 label 矛盾就註記
        let by_name = Jaw::guess_from_path(f);
        match by_name {
            Some(Jaw::Upper) if has_l => st.remarks.push(format!("{name} 檔名為 upper 但有下顎的牙")),
            Some(Jaw::Lower) if has_u => st.remarks.push(format!("{name} 檔名為 lower 但有上顎的牙")),
            _ => {}
        }
        if set.is_empty() {
            // 沒有任何牙：只能靠檔名判斷這個顎存在
            match by_name {
                Some(j) => {
                    if j == Jaw::Upper { st.upper = true } else { st.lower = true }
                    st.remarks.push(format!("{name} 沒有任何牙的 label"));
                }
                None => st.remarks.push(format!("{name} 沒有牙的 label，檔名也無法判斷上 / 下顎")),
            }
            continue;
        }
        if by_name.is_none() && has_u != has_l {
            if has_u { st.upper_files += 1 } else { st.lower_files += 1 }
        }
        st.upper |= has_u;
        st.lower |= has_l;
        if let Some(j) = by_name.or(if has_u != has_l { Some(if has_u { Jaw::Upper } else { Jaw::Lower }) } else { None }) {
            let study = name.to_ascii_lowercase().contains("study");
            groups.entry((j, study)).or_default().extend(set.iter().copied());
        }
        st.fdi.extend(set);
    }
    for j in [Jaw::Upper, Jaw::Lower] {
        if let (Some(a), Some(b)) = (groups.get(&(j, false)), groups.get(&(j, true))) {
            if a != b {
                st.remarks.push(format!("{} 的 study 與原檔 FDI 不同", jaw_name(j)));
            }
        }
    }
    Ok(st)
}

async fn stat_case(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let input = q.get("path").cloned().unwrap_or_default();
    let job = move || -> Result<String, (StatusCode, String)> {
        let r = resolve_ex(&root, &input, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip {
            return Err((StatusCode::BAD_REQUEST, "zip 內的資料夾不能統計（請先解壓縮）".into()));
        }
        if !r.real.is_dir() {
            return Err((StatusCode::BAD_REQUEST, "不是資料夾".into()));
        }
        let st = stat_dir(&r.real).map_err(|m| (StatusCode::INTERNAL_SERVER_ERROR, m))?;
        Ok(serde_json::json!({
            "upper": st.upper,
            "lower": st.lower,
            "fdi": st.fdi.iter().collect::<Vec<_>>(),
            "ortho": st.ortho,
            "upper_files": st.upper_files,
            "lower_files": st.lower_files,
            "remark": st.remarks.join("; "),
        })
        .to_string())
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(body)) => ([(header::CONTENT_TYPE, "application/json")], body).into_response(),
        Ok(Err((c, m))) => (c, m).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

/// body：`{ "path": 資料集資料夾, "csv": 完整 CSV 文字 }`。固定寫成 `<path>/stat.csv`，已存在就覆蓋。
async fn stat_save(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG) {
        return e.into_response();
    }
    let (Some(path), Some(csv)) = (
        body.get("path").and_then(|v| v.as_str()).map(str::to_owned),
        body.get("csv").and_then(|v| v.as_str()).map(str::to_owned),
    ) else {
        return (StatusCode::BAD_REQUEST, "缺少 path 或 csv").into_response();
    };
    let root = shared.root();
    let unrestricted = shared.local_only();
    let job = move || -> Result<String, (StatusCode, String)> {
        let r = resolve_ex(&root, &path, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip || !r.real.is_dir() {
            return Err((StatusCode::BAD_REQUEST, "必須是磁碟上的資料夾".into()));
        }
        let out = r.real.join("stat.csv");
        // UTF-8 + BOM：Excel 開啟才不會把各國文字當成 ANSI 而亂碼；Python / pandas 用 utf-8-sig 或 utf-8 都能讀
        let mut bytes = vec![0xEF, 0xBB, 0xBF];
        bytes.extend_from_slice(csv.as_bytes());
        std::fs::write(&out, bytes).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        Ok(out.to_string_lossy().into_owned())
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(p)) => ([(header::CONTENT_TYPE, "application/json")], serde_json::json!({ "path": p }).to_string()).into_response(),
        Ok(Err((c, m))) => (c, m).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

async fn stat_csv(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let input = q.get("path").cloned().unwrap_or_default();
    let job = move || -> Result<String, (StatusCode, String)> {
        let r = resolve_ex(&root, &input, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip || !r.real.is_dir() {
            return Err((StatusCode::BAD_REQUEST, "必須是磁碟上的資料夾".into()));
        }
        let f = r.real.join("stat.csv");
        match std::fs::read(&f) {
            Ok(b) => Ok(String::from_utf8_lossy(&b).into_owned()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err((StatusCode::NOT_FOUND, "沒有 stat.csv".into())),
            Err(e) => Err((StatusCode::INTERNAL_SERVER_ERROR, e.to_string())),
        }
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(t)) => ([(header::CONTENT_TYPE, "text/csv; charset=utf-8")], t).into_response(),
        Ok(Err((c, m))) => (c, m).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn sel(names: &[&str]) -> (Vec<String>, bool) {
        let mut files: Vec<PathBuf> = names.iter().map(PathBuf::from).collect();
        files.sort_by(|a, b| natural_cmp(&fname_lc(a), &fname_lc(b)));
        let mut st = CaseStat::default();
        let out = select_files(files, &mut st);
        (out.iter().map(|p| p.to_string_lossy().into_owned()).collect(), st.ortho)
    }

    #[test]
    fn segment_lower_and_study_is_not_ortho() {
        let (v, o) = sel(&["1_lower.lobj2", "1_lower_study.lobj2", "1_upper.lobj2", "1_upper_study.lobj2"]);
        assert!(!o);
        assert_eq!(v.len(), 4);
    }

    #[test]
    fn multiple_lowers_is_ortho_first_only() {
        let (v, o) = sel(&["lower_14.lobj2", "lower_01.lobj2", "upper_01.lobj2", "upper_02.lobj2"]);
        assert!(o);
        assert_eq!(v, ["lower_01.lobj2", "upper_01.lobj2"]);
    }

    #[test]
    fn step_keyword_is_ortho() {
        let (v, o) = sel(&["step1_lower.lobj2", "step1_upper.lobj2"]);
        assert!(o);
        assert_eq!(v.len(), 2);
    }

    #[test]
    fn natural_order() {
        assert_eq!(natural_cmp("lower_2", "lower_10"), std::cmp::Ordering::Less);
    }
}
