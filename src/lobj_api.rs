//! 後端的 lobj API。前後端之間的資料就是 `.lobj` 的二進位格式（binary stream）。
//!
//! - `GET /api/lobj[?path=...]`：列出 `--dir`（或其子資料夾）的內容
//!   （JSON：`{ path, parent, dirs: [name], zips: [name], files: [{ name, size }], selected }`）。
//!   `path` 可用 `/` 或 `\`，可以是相對 `--dir` 的路徑，也可以是 `--dir` 底下的絕對路徑；
//!   若指到檔案，則列出它所在的資料夾並以 `selected` 回報該檔名。
//! - `GET /api/lobj/{*path}[?jaw=upper|lower]`：回傳該檔的 `.lobj` 二進位串流
//!   （`application/octet-stream`，版面見 `lobj::format`），與磁碟檔案的差別：
//!     - labels 一律是 **FDI**（舊 `.lobj` 會在後端先換算，所以前端不需要知道 arch_index）；
//!     - 檔案沒有 colors 時，由後端依 labels 補上（`Palette::Unique`），調色盤只在 Rust 維護一份。
//!
//! - `GET /api/places`：資料夾選擇對話框左側的「常用位置」
//!   （JSON：`[{ kind, name, path }]`；`kind` 為 root / home / desktop / documents / downloads / drive）。
//!   只監聽本機位址時才列出家目錄、桌面、文件、下載與磁碟機；否則只有 `--dir` 本身。
//! - `POST /api/zip-dir`（只限本機、需 `X-Lobj-Requested`）：把資料夾（含子資料夾）壓成與它同層的 `<資料夾名>.zip`，
//!   用來把整個資料夾傳到另一台電腦（見 `zip_dir`）；回應是 NDJSON 進度串流。zip 內的路徑不能壓縮。
//! - `POST /api/lobj-convert`（只限本機、需 `X-Lobj-Requested`）：把舊 `.lobj` 依指定的 jaw 轉存成同資料夾的 `.lobj2`，
//!   新檔沿用舊檔的建立 / 修改 / 存取時間，可選擇刪除舊檔（見 `convert`）。
//!
//! 所有路徑都會 canonicalize 後確認仍在 `--dir` 之內（含 `..`、符號連結），超出一律拒絕。
//! 例外：伺服器只監聽本機位址（localhost）時不限制，可瀏覽整台電腦；`--dir` 之外的路徑以絕對路徑（`/` 分隔）表示。
//!
//! `.zip` 檔視為資料夾（`dirs` 內包含它，並在 `zips` 標出）：第一次進入時由 `zipfs` 解壓到快取，
//! 原 zip 不動；路徑可以穿過 zip（`a.zip/sub/x.stl`），內層 zip 也可以。解壓期間若前端中斷連線
//! （`AbortController`），handler 被丟棄，`CancelOnDrop` 會讓解壓停下來。

use ignore::gitignore::{Gitignore, GitignoreBuilder};
use std::collections::HashMap;
use std::convert::Infallible;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use axum::{
    Router,
    Json,
    extract::{ConnectInfo, Path as UrlPath, Query, State},
    http::{HeaderMap, HeaderName, StatusCode, header},
    response::{
        IntoResponse, Response,
        sse::{Event, KeepAlive, Sse},
    },
    routing::{get, post},
};
use lobj::colors::{self, Palette};
use lobj::{Jaw, LobjError};
use tokio_stream::{Stream, StreamExt, wrappers::WatchStream};

use crate::instance::Shared;
use crate::zipfs::{self, ZipError};

/// 根資料夾由 `Shared` 持有，執行中可被切換（見 `instance.rs`），所以每個請求都重新讀取。
pub fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .route("/api/lobj", get(list))
        .route("/api/lobj/{*path}", get(fetch))
        .route("/api/lobj-convert", post(convert))
        .route("/api/lobj-delete-old", post(delete_old))
        .route("/api/zip-dir", post(zip_dir))
        .route("/api/zip-extract", post(zip_extract))
        .route("/api/places", get(places))
        .route("/api/text", get(text))
        .route("/api/sheet", get(sheet))
        .route("/api/events", get(events))
        .route("/api/stats", get(stats))
        .with_state(shared)
}

/// SSE：連上時先送目前的開檔事件，之後每次有人用 `lobj-view <檔案>` 開檔就再送一次。
/// 連線存在即代表「有網頁開著」，此時就不會再自動開新的瀏覽器分頁。
async fn events(
    State(shared): State<Arc<Shared>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let guard = shared.tab_guard(peer.ip());
    let stream = WatchStream::new(shared.subscribe()).map(move |ev| {
        let _keep = &guard;
        Ok(Event::default().data(format!("{{\"seq\":{},\"path\":{}}}", ev.seq, json_string(&ev.path))))
    });
    Sse::new(stream).keep_alive(KeepAlive::default())
}

/// 左上角狀態列用：使用人數 / 分頁數 + 伺服器資源（取自背景取樣的快取，見 `stats.rs`）。
async fn stats(State(shared): State<Arc<Shared>>) -> Response {
    let (people, tabs) = shared.usage();
    let s = crate::stats::read();
    let gpu = match &s.gpu {
        Some(g) => format!(
            "{{\"name\":{},\"util\":{:.0},\"mem_used_mb\":{:.0},\"mem_total_mb\":{:.0}}}",
            json_string(&g.name),
            g.util,
            g.mem_used_mb,
            g.mem_total_mb
        ),
        None => "null".into(),
    };
    (
        [(header::CONTENT_TYPE, "application/json")],
        format!(
            "{{\"people\":{people},\"tabs\":{tabs},\"ready\":{},\"cpu\":{:.0},\"cores\":{},\"mem_used\":{},\"mem_total\":{},\"proc_cpu\":{:.0},\"proc_mem\":{},\"gpu\":{gpu}}}",
            s.ready, s.cpu, s.cores, s.mem_used, s.mem_total, s.proc_cpu, s.proc_mem
        ),
    )
        .into_response()
}

/// 常用位置：`--dir` 一定有；本機模式再加上使用者資料夾與（Windows）磁碟機。路徑格式同 `list` 的 `path`。
fn places_for(root: &Path, unrestricted: bool) -> Vec<(&'static str, String, String)> {
    let mut v = vec![("root", String::new(), String::new())];
    if !unrestricted {
        return v;
    }
    let known: [(&'static str, Option<PathBuf>); 4] = [
        ("home", dirs::home_dir()),
        ("desktop", dirs::desktop_dir()),
        ("documents", dirs::document_dir()),
        ("downloads", dirs::download_dir()),
    ];
    for (kind, p) in known {
        if let Some(real) = p.and_then(|p| std::fs::canonicalize(p).ok()) {
            if real.is_dir() {
                v.push((kind, String::new(), virt_of(root, &real)));
            }
        }
    }
    #[cfg(windows)]
    for c in b'A'..=b'Z' {
        let drive = format!("{}:/", c as char);
        if Path::new(&drive).exists() {
            v.push(("drive", format!("{}:", c as char), drive));
        }
    }
    v
}

async fn places(State(shared): State<Arc<Shared>>) -> Response {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let list = tokio::task::spawn_blocking(move || places_for(&root, unrestricted)).await.unwrap_or_default();
    let body = list
        .iter()
        .map(|(k, n, p)| format!("{{\"kind\":{},\"name\":{},\"path\":{}}}", json_string(k), json_string(n), json_string(p)))
        .collect::<Vec<_>>()
        .join(",");
    ([(header::CONTENT_TYPE, "application/json")], format!("[{body}]")).into_response()
}

pub fn is_lobj_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".lobj") || lower.ends_with(".lobj2") || lower.ends_with(".stl") || lower.ends_with(".obj") || lower.ends_with(".ply")
}

pub(crate) type ApiErr = (StatusCode, std::borrow::Cow<'static, str>);

fn err(code: StatusCode, m: &'static str) -> ApiErr {
    (code, m.into())
}

/// 前端中斷連線 → handler 被丟棄 → 通知背景的解壓停下來。
struct CancelOnDrop(Arc<AtomicBool>);

impl Drop for CancelOnDrop {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

fn zip_err(e: ZipError) -> ApiErr {
    match e {
        ZipError::Cancelled => (StatusCode::from_u16(499).unwrap(), "已取消".into()),
        ZipError::Msg(m) => (StatusCode::UNPROCESSABLE_ENTITY, m.into()),
    }
}

/// 解析結果：`real` 是磁碟上的真實路徑（可能在 zip 快取內），`virt` 是前端看到的路徑（`/` 分隔，
/// 相對 `--dir`，穿過 zip 時形如 `a.zip/sub`），`base` 是這個路徑所屬的限制範圍（`--dir` 或某個 zip 的快取）。
#[derive(Debug)]
pub(crate) struct Resolved {
    pub(crate) real: PathBuf,
    pub(crate) virt: String,
    base: PathBuf,
    /// 是否位於 zip 解壓快取內（zip 內的檔案不能轉檔）
    pub(crate) in_zip: bool,
}

/// 前端看到的路徑：在 `root` 之內是相對路徑，否則（只有不限制範圍時才會發生）是絕對路徑，一律 `/` 分隔。
pub(crate) fn virt_of(root: &Path, real: &Path) -> String {
    if real.starts_with(root) {
        return rel_string(root, real);
    }
    abs_string(real)
}

/// 絕對路徑一律用 `/`，並去掉 Windows 的 `\\?\` 前綴。
fn abs_string(real: &Path) -> String {
    let s = real.to_string_lossy().replace('\\', "/");
    if let Some(r) = s.strip_prefix("//?/UNC/") {
        format!("//{r}")
    } else if let Some(r) = s.strip_prefix("//?/") {
        r.to_string()
    } else {
        s
    }
}

/// 前端路徑的上一層（純字串）；已是檔案系統根目錄則為 `None`。相對路徑的最上層回傳 `Some("")`。
fn parent_virt(virt: &str) -> Option<String> {
    if virt.is_empty() {
        return None;
    }
    if Path::new(virt).is_absolute() && Path::new(virt).parent().is_none() {
        return None;
    }
    Some(match virt.trim_end_matches('/').rfind('/') {
        None => String::new(),
        Some(0) => "/".into(),
        Some(i) if virt[..i].ends_with(':') => format!("{}/", &virt[..i]),
        Some(i) => virt[..i].to_string(),
    })
}

fn virt_join(a: &str, rel: &Path) -> String {
    let mut out = a.to_string();
    for c in rel.components() {
        if let std::path::Component::Normal(n) = c {
            if !out.is_empty() {
                out.push('/');
            }
            out.push_str(&n.to_string_lossy());
        }
    }
    out
}

/// 只在字串層面處理 `.` 與 `..`（路徑穿過 zip 時磁碟上並不存在，無法 canonicalize）。
fn lexical_normalize(p: &Path) -> PathBuf {
    use std::path::Component::*;
    let mut out = PathBuf::new();
    for c in p.components() {
        match c {
            CurDir => {}
            ParentDir => {
                if !out.pop() {
                    out.push("..");
                }
            }
            other => out.push(other.as_os_str()),
        }
    }
    out
}

/// 進入 zip（必要時解壓），`inner` 是 zip 內的相對路徑；`inner` 中若又穿過內層 zip 就繼續往下。
fn descend(mut zip_real: PathBuf, mut zip_virt: String, mut inner: PathBuf, cancel: &AtomicBool) -> Result<Resolved, ApiErr> {
    loop {
        let dir = zipfs::ensure_extracted(&zip_real, cancel).map_err(zip_err)?;
        let base = std::fs::canonicalize(&dir).map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "解壓快取不可用"))?;
        let target = if inner.as_os_str().is_empty() { base.clone() } else { base.join(&inner) };
        if let Ok(real) = std::fs::canonicalize(&target) {
            if !real.starts_with(&base) {
                return Err(err(StatusCode::FORBIDDEN, "路徑不可超出 zip"));
            }
            let virt = virt_join(&zip_virt, &inner);
            return Ok(Resolved { real, virt, base, in_zip: true });
        }
        // 內層 zip？
        let mut next = None;
        for anc in target.ancestors().skip(1) {
            if !anc.starts_with(&base) || anc == base {
                break;
            }
            if anc.file_name().is_some_and(|n| zipfs::is_zip_name(&n.to_string_lossy())) && anc.is_file() {
                next = Some(anc.to_path_buf());
                break;
            }
        }
        let Some(anc) = next else { return Err(err(StatusCode::NOT_FOUND, "zip 內找不到路徑")) };
        let rel = anc.strip_prefix(&base).unwrap_or(&anc).to_path_buf();
        zip_virt = virt_join(&zip_virt, &rel);
        inner = target.strip_prefix(&anc).unwrap_or(Path::new("")).to_path_buf();
        zip_real = std::fs::canonicalize(&anc).map_err(|_| err(StatusCode::NOT_FOUND, "找不到路徑"))?;
    }
}

/// 把使用者輸入的路徑（`/` 或 `\`、相對或絕對）解析成 `root` 之內（或 zip 之內）的真實路徑。
#[cfg(test)]
fn resolve(root: &Path, input: &str, cancel: &AtomicBool) -> Result<Resolved, ApiErr> {
    resolve_ex(root, input, cancel, false)
}

/// `unrestricted`：不限制在 `root` 內（伺服器只監聽本機位址時）。
pub(crate) fn resolve_ex(root: &Path, input: &str, cancel: &AtomicBool, unrestricted: bool) -> Result<Resolved, ApiErr> {
    let s = input.trim().trim_matches('"').replace('\\', "/");
    let rel = s.trim_start_matches('/');
    let mut candidates = Vec::new();
    if Path::new(&s).is_absolute() {
        candidates.push(PathBuf::from(&s));
    }
    candidates.push(root.join(rel));

    let mut outside = false;
    for c in candidates {
        // 先照原樣 canonicalize（保留符號連結後接 `..` 的語意）；失敗再試字串層面處理過 `..` 的路徑：
        // Linux 上「檔案/..」（例如 `pack.zip/m/..`）會因 ENOTDIR 失敗，Windows 則會自行化簡
        let n = lexical_normalize(&c);
        if let Ok(real) = std::fs::canonicalize(&c).or_else(|e| if n != c { std::fs::canonicalize(&n) } else { Err(e) }) {
            if unrestricted {
                let virt = virt_of(root, &real);
                return Ok(Resolved { real, virt, base: PathBuf::new(), in_zip: false });
            }
            if real.starts_with(root) {
                let virt = rel_string(root, &real);
                return Ok(Resolved { real, virt, base: root.to_path_buf(), in_zip: false });
            }
            outside = true;
            continue;
        }
        // 磁碟上不存在：也許路徑穿過了某個 .zip
        for anc in n.ancestors().skip(1) {
            if !anc.file_name().is_some_and(|f| zipfs::is_zip_name(&f.to_string_lossy())) || !anc.is_file() {
                continue;
            }
            let Ok(zr) = std::fs::canonicalize(anc) else { continue };
            if !unrestricted && !zr.starts_with(root) {
                outside = true;
                break;
            }
            let inner = n.strip_prefix(anc).unwrap_or(Path::new("")).to_path_buf();
            let zv = virt_of(root, &zr);
            return descend(zr, zv, inner, cancel);
        }
    }
    if outside {
        Err(err(StatusCode::FORBIDDEN, "路徑不可超出 --dir"))
    } else {
        Err(err(StatusCode::NOT_FOUND, "找不到路徑"))
    }
}

/// 同 `resolve_ex`，但指到 `.zip` 本身時當成資料夾進入（解壓到快取）。
pub(crate) fn resolve_dir(root: &Path, input: &str, cancel: &AtomicBool, unrestricted: bool) -> Result<Resolved, ApiErr> {
    let r = resolve_ex(root, input, cancel, unrestricted)?;
    let is_zip = r.real.file_name().is_some_and(|n| zipfs::is_zip_name(&n.to_string_lossy()));
    if r.real.is_file() && is_zip {
        return descend(r.real, r.virt, PathBuf::new(), cancel);
    }
    Ok(r)
}

/// `root` 之下的相對路徑，一律用 `/` 分隔（根目錄為空字串）。
fn rel_string(root: &Path, p: &Path) -> String {
    p.strip_prefix(root)
        .map(|r| {
            r.components()
                .map(|c| c.as_os_str().to_string_lossy().into_owned())
                .collect::<Vec<_>>()
                .join("/")
        })
        .unwrap_or_default()
}

#[derive(Debug)]
struct Listing {
    path: String,
    dirs: Vec<String>,
    /// dirs 之中其實是 .zip 檔的名稱
    zips: Vec<String>,
    files: Vec<(String, u64)>,
    /// 各項目（資料夾 / zip / 檔案）的最後修改時間，Unix 毫秒；前端用來依日期排序
    mtimes: Vec<(String, i64)>,
    selected: Option<String>,
    /// 「..」要去的路徑；`None` 表示沒有上一層
    up: Option<String>,
}

#[cfg(test)]
fn list_dir(root: &Path, input: &str, cancel: &AtomicBool) -> Result<Listing, ApiErr> {
    list_dir_ex(root, input, cancel, false, false)
}

/// `all`：檔案不限副檔名都列出（整理頁用）；否則只列支援的 .lobj / .lobj2 / .stl / .obj / .ply。
fn list_dir_ex(root: &Path, input: &str, cancel: &AtomicBool, unrestricted: bool, all: bool) -> Result<Listing, ApiErr> {
    let mut r = resolve_ex(root, input, cancel, unrestricted)?;
    let fname = r.real.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    if r.real.is_file() && zipfs::is_zip_name(&fname) {
        // 指到 .zip 本身 → 當成資料夾進入
        r = descend(r.real.clone(), r.virt.clone(), PathBuf::new(), cancel)?;
    }
    let (dir, dir_virt, selected) = if r.real.is_file() {
        if !all && !is_lobj_name(&fname) {
            return Err(err(StatusCode::BAD_REQUEST, "不是 .lobj / .lobj2 / .stl / .obj / .ply 檔"));
        }
        let pv = parent_virt(&r.virt).unwrap_or_default();
        (r.real.parent().unwrap_or(&r.base).to_path_buf(), pv, Some(fname))
    } else {
        (r.real.clone(), r.virt.clone(), None)
    };
    let io = |_| err(StatusCode::INTERNAL_SERVER_ERROR, "無法列出資料夾");
    let mut dirs = Vec::new();
    let mut zips = Vec::new();
    let mut files = Vec::new();
    let mut mtimes = Vec::new();
    for entry in std::fs::read_dir(&dir).map_err(io)? {
        let Ok(entry) = entry else { continue };
        let name = entry.file_name().to_string_lossy().into_owned();
        // 以 canonicalize 後仍在範圍內為準（符號連結指到外面的就不列出）
        let Ok(real) = std::fs::canonicalize(entry.path()) else { continue };
        if !real.starts_with(&r.base) {
            continue;
        }
        let meta = real.metadata().ok();
        let mut push_mtime = |n: &str| {
            let ms = meta
                .as_ref()
                .and_then(|m| m.modified().ok())
                .map(|t| match t.duration_since(std::time::UNIX_EPOCH) {
                    Ok(d) => d.as_millis() as i64,
                    Err(e) => -(e.duration().as_millis() as i64),
                })
                .unwrap_or(0);
            mtimes.push((n.to_owned(), ms));
        };
        if real.is_dir() {
            push_mtime(&name);
            dirs.push(name);
        } else if zipfs::is_zip_name(&name) {
            push_mtime(&name);
            zips.push(name.clone());
            dirs.push(name);
        } else if all || is_lobj_name(&name) {
            push_mtime(&name);
            files.push((name, meta.as_ref().map(|m| m.len()).unwrap_or(0)));
        }
    }
    dirs.sort_by_key(|n| n.to_lowercase());
    files.sort_by_key(|(n, _)| n.to_lowercase());
    // 本機模式下，--dir 的最上層也能再往上（到磁碟上的上一層）
    let up = match parent_virt(&dir_virt) {
        Some(u) => Some(u),
        None if unrestricted && !r.in_zip => dir.parent().map(|p| virt_of(root, p)),
        None => None,
    };
    Ok(Listing { path: dir_virt, dirs, zips, files, mtimes, selected, up })
}

async fn list(State(shared): State<Arc<Shared>>, headers: HeaderMap, Query(q): Query<HashMap<String, String>>) -> Response {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let input = q.get("path").cloned().unwrap_or_default();
    let all = q.get("all").is_some_and(|v| v == "1");
    // 伺服器上的絕對根目錄：只給本機或已登入的使用者（前端「複製完整路徑」用）；其他人看不到
    let abs_root = (unrestricted || crate::auth::logged_in(&headers)).then(|| abs_string(&root));
    // 前端中斷連線時這個 future 會被丟棄，guard 隨之讓背景的解壓停下來
    let cancel = Arc::new(AtomicBool::new(false));
    let _guard = CancelOnDrop(cancel.clone());
    match tokio::task::spawn_blocking(move || list_dir_ex(&root, &input, &cancel, unrestricted, all)).await {
        Ok(Ok(l)) => {
            let names = |v: &[String]| v.iter().map(|d| json_string(d)).collect::<Vec<_>>().join(",");
            let (dirs, zips) = (names(&l.dirs), names(&l.zips));
            let files = l
                .files
                .iter()
                .map(|(n, s)| format!("{{\"name\":{},\"size\":{s}}}", json_string(n)))
                .collect::<Vec<_>>()
                .join(",");
            let selected = l.selected.as_deref().map(json_string).unwrap_or_else(|| "null".into());
            let mtimes = l.mtimes.iter().map(|(n, t)| format!("{}:{t}", json_string(n))).collect::<Vec<_>>().join(",");
            (
                [(header::CONTENT_TYPE, "application/json")],
                format!(
                    "{{\"path\":{},\"parent\":{},\"up\":{},\"dirs\":[{dirs}],\"zips\":[{zips}],\"files\":[{files}],\"mtimes\":{{{mtimes}}},\"selected\":{selected},\"root\":{root}}}",
                    json_string(&l.path),
                    l.up.is_some(),
                    l.up.as_deref().map(json_string).unwrap_or_else(|| "null".into()),
                    root = abs_root.as_deref().map(json_string).unwrap_or_else(|| "null".into())
                ),
            )
                .into_response()
        }
        Ok(Err(e)) => e.into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

async fn fetch(
    State(shared): State<Arc<Shared>>,
    UrlPath(name): UrlPath<String>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    if !is_lobj_name(&name) {
        return (StatusCode::BAD_REQUEST, "檔名不合法").into_response();
    }
    let jaw = match q.get("jaw").map(String::as_str) {
        Some("upper") => Some(Jaw::Upper),
        Some("lower") => Some(Jaw::Lower),
        Some(_) => return (StatusCode::BAD_REQUEST, "jaw 只能是 upper 或 lower").into_response(),
        None => None,
    };
    let root = shared.root();
    let unrestricted = shared.local_only();
    let cancel = Arc::new(AtomicBool::new(false));
    let _guard = CancelOnDrop(cancel.clone());
    // 路徑可能穿過 .zip（需要解壓），所以解析也在背景執行緒做
    let job = move || -> Result<Result<(Vec<u8>, bool), LobjError>, ApiErr> {
        let r = resolve_ex(&root, &name, &cancel, unrestricted)?;
        if !r.real.is_file() {
            return Err(err(StatusCode::BAD_REQUEST, "不是檔案"));
        }
        Ok(encode(&r.real, jaw))
    };
    let result = match tokio::task::spawn_blocking(job).await {
        Ok(Ok(r)) => r,
        Ok(Err(e)) => return e.into_response(),
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };

    match result {
        Ok((bytes, file_has_colors)) => (
            [
                (header::CONTENT_TYPE, "application/octet-stream"),
                // 檔案本身是否帶有顏色（後端補的不算），前端據此決定自動配色的預設疊加比例
                (HeaderName::from_static("x-lobj-file-colors"), if file_has_colors { "1" } else { "0" }),
            ],
            bytes,
        )
            .into_response(),
        Err(LobjError::Io(e)) if e.kind() == std::io::ErrorKind::NotFound => {
            (StatusCode::NOT_FOUND, "找不到檔案").into_response()
        }
        Err(e) => (StatusCode::UNPROCESSABLE_ENTITY, e.to_string()).into_response(),
    }
}

/// 整理頁雙擊預覽文字檔（.md / .txt / .json / .csv）：`?path=` 同 `/api/lobj`。回原始 bytes，編碼與排版由前端處理。
async fn text(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let path = q.get("path").cloned().unwrap_or_default();
    let cancel = Arc::new(AtomicBool::new(false));
    let _guard = CancelOnDrop(cancel.clone());
    match tokio::task::spawn_blocking(move || read_text(&root, &path, &cancel, unrestricted)).await {
        Ok(Ok(bytes)) => ([(header::CONTENT_TYPE, "application/octet-stream")], bytes).into_response(),
        Ok(Err(e)) => e.into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

/// 整理頁雙擊 .xlsx：`?path=&sheet=`。回工作表清單；指定了 `sheet`（或只有一個）就附上該表內容。
async fn sheet(State(shared): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>) -> Response {
    let root = shared.root();
    let unrestricted = shared.local_only();
    let path = q.get("path").cloned().unwrap_or_default();
    let name = q.get("sheet").cloned();
    let cancel = Arc::new(AtomicBool::new(false));
    let _guard = CancelOnDrop(cancel.clone());
    let job = move || -> Result<serde_json::Value, ApiErr> {
        let real = preview_file(&root, &path, &cancel, unrestricted, &["xlsx"], XLSX_MAX)?;
        read_sheet(&real, name.as_deref())
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(v)) => ([(header::CONTENT_TYPE, "application/json")], v.to_string()).into_response(),
        Ok(Err(e)) => e.into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

const TEXT_MAX: u64 = 5 * 1024 * 1024;
const XLSX_MAX: u64 = 20 * 1024 * 1024;
/// 一張工作表最多回傳的列、欄數
const SHEET_ROWS: usize = 2000;
const SHEET_COLS: usize = 200;

/// 解析路徑並確認是可預覽的檔案：副檔名看解析後的實際檔名（名為 *.md 的符號連結指到別種檔案時不給讀）。
fn preview_file(root: &Path, input: &str, cancel: &AtomicBool, unrestricted: bool, exts: &[&str], max: u64) -> Result<PathBuf, ApiErr> {
    let r = resolve_ex(root, input, cancel, unrestricted)?;
    let ext = r.real.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    if !r.real.is_file() || !exts.contains(&ext.as_str()) {
        return Err(err(StatusCode::BAD_REQUEST, "不支援預覽這種檔案"));
    }
    if r.real.metadata().map_or(0, |m| m.len()) > max {
        return Err(err(StatusCode::PAYLOAD_TOO_LARGE, "檔案太大，無法預覽"));
    }
    Ok(r.real)
}

fn read_text(root: &Path, input: &str, cancel: &AtomicBool, unrestricted: bool) -> Result<Vec<u8>, ApiErr> {
    let real = preview_file(root, input, cancel, unrestricted, &["md", "markdown", "txt", "json", "csv"], TEXT_MAX)?;
    std::fs::read(real).map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "讀取失敗"))
}

fn read_sheet(path: &Path, name: Option<&str>) -> Result<serde_json::Value, ApiErr> {
    use calamine::{Reader, Xlsx, open_workbook};
    let bad = |e: calamine::XlsxError| (StatusCode::UNPROCESSABLE_ENTITY, format!("無法讀取 xlsx：{e}").into());
    let mut wb: Xlsx<_> = open_workbook(path).map_err(bad)?;
    let sheets = wb.sheet_names();
    let picked = match name {
        Some(n) if sheets.iter().any(|s| s == n) => n.to_owned(),
        Some(_) => return Err(err(StatusCode::NOT_FOUND, "找不到工作表")),
        None if sheets.len() == 1 => sheets[0].clone(),
        None => return Ok(serde_json::json!({ "sheets": sheets })),
    };
    let range = wb.worksheet_range(&picked).map_err(bad)?;
    let (row0, col0) = range.start().unwrap_or((0, 0));
    let (total_rows, total_cols) = range.get_size();
    let rows: Vec<Vec<String>> = range.rows().take(SHEET_ROWS).map(|r| r.iter().take(SHEET_COLS).map(cell_text).collect()).collect();
    Ok(serde_json::json!({
        "sheets": sheets, "sheet": picked, "row0": row0, "col0": col0,
        "rows": rows, "total_rows": total_rows, "total_cols": total_cols,
    }))
}

/// 儲存格轉成顯示文字。不套用 Excel 的數字格式（百分比、小數位數等顯示原始值）。
fn cell_text(c: &calamine::Data) -> String {
    use calamine::Data;
    match c {
        Data::Empty => String::new(),
        // 跟 Excel 一樣取 15 位有效數字，免得出現 0.30000000000000004
        Data::Float(f) => format!("{f:.14e}").parse::<f64>().unwrap_or(*f).to_string(),
        Data::DateTime(d) if d.is_duration() => match d.as_duration() {
            Some(t) => format!("{}:{:02}:{:02}", t.num_hours(), t.num_minutes() % 60, t.num_seconds() % 60),
            None => d.as_f64().to_string(),
        },
        Data::DateTime(d) => match d.as_datetime() {
            Some(t) => {
                let s = t.format("%Y-%m-%d %H:%M:%S").to_string();
                match () {
                    _ if d.as_f64() < 1.0 => s[11..].to_owned(),
                    _ => s.trim_end_matches(" 00:00:00").to_owned(),
                }
            }
            None => d.as_f64().to_string(),
        },
        other => other.to_string(),
    }
}

const CONVERT_REMOTE_MSG: &str = "轉檔會寫入並可能刪除伺服器上的檔案，只在伺服器監聽本機位址或登入後開放";

/// 把新檔的時間設成與舊檔相同（Windows 連建立時間一起）。
fn copy_times(from: &std::fs::Metadata, to: &Path) -> std::io::Result<()> {
    let mut t = std::fs::FileTimes::new();
    if let Ok(a) = from.accessed() {
        t = t.set_accessed(a);
    }
    if let Ok(m) = from.modified() {
        t = t.set_modified(m);
    }
    #[cfg(windows)]
    if let Ok(c) = from.created() {
        use std::os::windows::fs::FileTimesExt;
        t = t.set_created(c);
    }
    std::fs::OpenOptions::new().write(true).open(to)?.set_times(t)
}

/// 把一個實體檔案（`.lobj` / `.stl` / `.ply` / `.obj`）轉成同資料夾、同主檔名的 `.lobj2`；回傳新檔路徑。
/// 供 `/api/lobj-convert` 與命令列 `convert-dir` 共用。
pub(crate) fn convert_real(real: &Path, jaw: Option<Jaw>, delete_old: bool) -> Result<PathBuf, (StatusCode, String)> {
    let r_real = real;
    // 只換副檔名，不改檔名（.stl / .ply / .obj 沒有 label，轉出的 .lobj2 labels 全是 -1）
    let new = r_real.with_extension("lobj2");
    if new.exists() {
        return Err((StatusCode::CONFLICT, "同名的 .lobj2 已存在，未轉檔".to_string()));
    }
    let io = |e: std::io::Error| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
    let le = |e: LobjError| (StatusCode::UNPROCESSABLE_ENTITY, e.to_string());
    let meta = std::fs::metadata(&r_real).map_err(io)?; // 先取時間：讀檔會更動存取時間
    let obj = lobj::load(&r_real, jaw).map_err(le)?;
    let (nv, nt) = (obj.vertices.len(), obj.triangles.len());
    let cleanup = |m: (StatusCode, String)| {
        std::fs::remove_file(&new).ok();
        m
    };
    lobj::save(&new, &obj).map_err(|e| cleanup(le(e)))?;
    copy_times(&meta, &new).map_err(|e| cleanup(io(e)))?;
    let back = lobj::load(&new, None).map_err(|e| cleanup(le(e)))?;
    if back.vertices.len() != nv || back.triangles.len() != nt || back.labels != obj.labels {
        return Err(cleanup((StatusCode::INTERNAL_SERVER_ERROR, "轉出的檔案與原檔不一致，已放棄".into())));
    }
    if delete_old {
        std::fs::remove_file(&r_real).map_err(io)?;
    }
    Ok(new)
}

/// 舊 `.lobj`（或 `.stl` / `.ply` / `.obj`）→ 同資料夾、同主檔名的 `.lobj2`。body：`{ "path": 相對 --dir 的路徑, "jaw": "upper"|"lower"|null, "delete_old": bool }`。
/// 新檔已存在就拒絕（不覆蓋）；寫完會重新讀回比對頂點 / 三角形數，確認無誤才依 `delete_old` 刪舊檔。
async fn convert(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, CONVERT_REMOTE_MSG) {
        return e.into_response();
    }
    let Some(path) = body.get("path").and_then(|v| v.as_str()).map(str::to_owned) else {
        return (StatusCode::BAD_REQUEST, "缺少 path").into_response();
    };
    let jaw = match body.get("jaw").and_then(|v| v.as_str()) {
        Some("upper") => Some(Jaw::Upper),
        Some("lower") => Some(Jaw::Lower),
        Some(_) => return (StatusCode::BAD_REQUEST, "jaw 只能是 upper 或 lower").into_response(),
        None => None,
    };
    let delete_old = body.get("delete_old").and_then(|v| v.as_bool()).unwrap_or(false);
    let root = shared.root();
    let unrestricted = shared.local_only();
    let job = move || -> Result<String, (StatusCode, String)> {
        let bad = |c: StatusCode, m: &str| (c, m.to_string());
        let r = resolve_ex(&root, &path, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip {
            return Err(bad(StatusCode::BAD_REQUEST, "zip 內的檔案不能轉檔（請先解壓縮）"));
        }
        let ext = r.real.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
        if !r.real.is_file() || !matches!(ext.as_str(), "lobj" | "stl" | "ply" | "obj") {
            return Err(bad(StatusCode::BAD_REQUEST, "只能轉換 .lobj / .stl / .ply / .obj 檔案"));
        }
        let new = convert_real(&r.real, jaw, delete_old)?;
        Ok(virt_of(&root, &new))
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(new_path)) => (
            [(header::CONTENT_TYPE, "application/json")],
            format!("{{\"new_path\":{},\"deleted\":{delete_old}}}", json_string(&new_path)),
        )
            .into_response(),
        Ok(Err((c, m))) => (c, m).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

/// 刪除「同名 `.lobj2` 已存在」的舊 `.lobj`（先前已轉過、現在只想清掉舊檔的情境）。body：`{ "path": 相對 --dir 的 .lobj 路徑 }`。
/// 刪之前會讀回兩個檔案，頂點數與三角形數都一致才刪，避免 `.lobj2` 壞掉或不是同一份資料時誤刪。
async fn delete_old(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, CONVERT_REMOTE_MSG) {
        return e.into_response();
    }
    let Some(path) = body.get("path").and_then(|v| v.as_str()).map(str::to_owned) else {
        return (StatusCode::BAD_REQUEST, "缺少 path").into_response();
    };
    let root = shared.root();
    let unrestricted = shared.local_only();
    let job = move || -> Result<(), (StatusCode, String)> {
        let bad = |c: StatusCode, m: &str| (c, m.to_string());
        let r = resolve_ex(&root, &path, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip {
            return Err(bad(StatusCode::BAD_REQUEST, "zip 內的檔案不能刪除"));
        }
        let is_lobj = r.real.extension().is_some_and(|e| e.eq_ignore_ascii_case("lobj"));
        if !r.real.is_file() || !is_lobj {
            return Err(bad(StatusCode::BAD_REQUEST, "只能刪除 .lobj 檔案"));
        }
        let new = r.real.with_extension("lobj2");
        if !new.is_file() {
            return Err(bad(StatusCode::CONFLICT, "找不到同名的 .lobj2，未刪除"));
        }
        let le = |e: LobjError| (StatusCode::UNPROCESSABLE_ENTITY, e.to_string());
        let jaw = Jaw::guess_from_path(&r.real);
        let old = lobj::load(&r.real, jaw).map_err(le)?;
        let new_obj = lobj::load(&new, None).map_err(le)?;
        if old.vertices.len() != new_obj.vertices.len() || old.triangles.len() != new_obj.triangles.len() {
            return Err(bad(StatusCode::CONFLICT, ".lobj2 與 .lobj 的頂點 / 三角形數不一致，未刪除"));
        }
        std::fs::remove_file(&r.real).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))
    };
    match tokio::task::spawn_blocking(job).await {
        Ok(Ok(())) => (StatusCode::OK, "ok").into_response(),
        Ok(Err((c, m))) => (c, m).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

/// 讀檔 → labels 轉 FDI → 補 colors → 編成 `.lobj` 二進位。
fn encode(path: &Path, jaw: Option<Jaw>) -> Result<(Vec<u8>, bool), LobjError> {
    let mut obj = lobj::load(path, jaw)?;
    let file_has_colors = obj.colors.is_some();
    if obj.colors.is_none() {
        if let Some(labels) = &obj.labels {
            obj.colors = Some(colors::labels_to_colors(labels, Palette::Unique));
        }
    }
    Ok((lobj::format::to_bytes(&obj)?, file_has_colors))
}

pub(crate) fn json_string(s: &str) -> String {
    let mut out = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write as _;

    #[test]
    fn zip_exclude_rules() {
        let base = std::env::temp_dir().join(format!("lobj_view_zipex_{}", std::process::id()));
        let dir = base.join("data");
        for f in ["lung01/pydosert/a.bin", "lung01/keep.txt", "lung02/sub/pydosert/b.bin", "lung02/x.tmp", "lung02/keep.tmp", "lung03/pydosert"] {
            let p = dir.join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, b"1234").unwrap();
        }
        let skip = zip_excludes(&dir, "# 註解\n\n**/pydosert/\n*.tmp\n!keep.tmp\n", false).unwrap();
        let hit = |ignore_case| zip_excludes(&dir, "**/PyDosert/", ignore_case).unwrap().matched(dir.join("lung01/pydosert"), true).is_ignore();
        assert!(hit(true) && !hit(false));
        // 同名的「檔案」lung03/pydosert 不受資料夾規則影響
        assert_eq!(dir_bytes(&dir, &skip), 12);

        let (tx, _rx) = tokio::sync::mpsc::channel(16);
        let mut prog = ZipProgress { tx: &tx, done: 0, total: 0, last_pct: 0, last: std::time::Instant::now() };
        let mut zw = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        let (mut excluded, mut count) = (Vec::new(), 0);
        zip_add_dir(&mut zw, &base, &dir, zip::write::SimpleFileOptions::default(), &skip, &mut excluded, &mut count, &mut prog).unwrap();
        let z = zip::ZipArchive::new(zw.finish().unwrap()).unwrap();
        let mut files: Vec<_> = z.file_names().filter_map(Result::ok).filter(|n| !n.ends_with('/')).collect();
        files.sort();
        assert_eq!(files, ["data/lung01/keep.txt", "data/lung02/keep.tmp", "data/lung03/pydosert"]);
        assert_eq!(excluded, ["data/lung01/pydosert/", "data/lung02/sub/pydosert/", "data/lung02/x.tmp"]);
        assert_eq!(count, 3);
        std::fs::remove_dir_all(&base).ok();
    }

    fn no() -> AtomicBool {
        AtomicBool::new(false)
    }

    #[test]
    fn json_escape() {
        assert_eq!(json_string("a\"b\\c"), "\"a\\\"b\\\\c\"");
    }

    #[test]
    fn preview_text_only() {
        let d = std::env::temp_dir().join(format!("lobj-view-pv-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("A.MD"), "# hi").unwrap();
        std::fs::write(d.join("a.bin"), "x").unwrap();
        std::fs::File::create(d.join("big.csv")).unwrap().set_len(TEXT_MAX + 1).unwrap();
        let root = std::fs::canonicalize(&d).unwrap();
        let c = AtomicBool::new(false);
        assert_eq!(read_text(&root, "A.MD", &c, false).unwrap(), b"# hi");
        assert_eq!(read_text(&root, "a.bin", &c, false).unwrap_err().0, StatusCode::BAD_REQUEST);
        assert_eq!(read_text(&root, "big.csv", &c, false).unwrap_err().0, StatusCode::PAYLOAD_TOO_LARGE);
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn resolve_confined() {
        let base = std::env::temp_dir().join(format!("lobj_view_test_{}", std::process::id()));
        let root = base.join("root");
        std::fs::create_dir_all(root.join("sub")).unwrap();
        std::fs::write(base.join("secret.lobj"), b"x").unwrap();
        std::fs::write(root.join("sub").join("a.lobj"), b"x").unwrap();
        let root = std::fs::canonicalize(&root).unwrap();

        assert_eq!(resolve(&root, "", &no()).unwrap().real, root);
        assert!(resolve(&root, "sub\\a.lobj", &no()).unwrap().real.ends_with("a.lobj"));
        assert!(resolve(&root, "sub/../sub", &no()).is_ok());
        assert_eq!(resolve(&root, "..", &no()).unwrap_err().0, StatusCode::FORBIDDEN);
        assert_eq!(resolve(&root, "sub/../../secret.lobj", &no()).unwrap_err().0, StatusCode::FORBIDDEN);
        let abs = root.join("sub").join("a.lobj");
        assert!(resolve(&root, abs.to_str().unwrap(), &no()).is_ok());
        assert!(resolve(&root, base.to_str().unwrap(), &no()).is_err());
        let l = list_dir(&root, "sub/a.lobj", &no()).unwrap();
        assert_eq!((l.path.as_str(), l.selected.as_deref()), ("sub", Some("a.lobj")));
        std::fs::remove_dir_all(&base).ok();
    }

    #[test]
    fn unrestricted_local() {
        let base = std::env::temp_dir().join(format!("lobj_view_unres_{}", std::process::id()));
        let root = base.join("root");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(base.join("out.lobj"), b"x").unwrap();
        let root = std::fs::canonicalize(&root).unwrap();
        let l = list_dir_ex(&root, "", &no(), true, false).unwrap();
        assert!(l.up.is_some());
        let up = l.up.unwrap();
        let l = list_dir_ex(&root, &up, &no(), true, false).unwrap();
        assert!(l.files.iter().any(|f| f.0 == "out.lobj"));
        assert!(l.dirs.contains(&"root".to_string()));
        assert!(resolve_ex(&root, "../out.lobj", &no(), true).is_ok());
        assert!(resolve_ex(&root, "../out.lobj", &no(), false).is_err());
        assert_eq!(parent_virt("D:/a"), Some("D:/".into()));
        assert_eq!(parent_virt("a"), Some(String::new()));
        std::fs::remove_dir_all(&base).ok();
    }

    fn make_zip(path: &Path, entries: &[(&str, Vec<u8>)]) {
        let mut w = zip::ZipWriter::new(std::fs::File::create(path).unwrap());
        for (n, d) in entries {
            w.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap();
            w.write_all(d).unwrap();
        }
        w.finish().unwrap();
    }

    #[test]
    fn zip_as_folder() {
        let base = std::env::temp_dir().join(format!("lobj_view_ziptest_{}", std::process::id()));
        let root = base.join("root");
        std::fs::create_dir_all(root.join("d")).unwrap();
        let root = std::fs::canonicalize(&root).unwrap();
        let inner = base.join("inner.zip");
        make_zip(&inner, &[("deep/c.stl", b"solid x".to_vec())]);
        let inner_bytes = std::fs::read(&inner).unwrap();
        make_zip(&root.join("d").join("pack.ZIP"), &[("m/a.stl", b"solid a".to_vec()), ("b.ply", b"ply".to_vec()), ("in.zip", inner_bytes)]);
        let before = std::fs::read(root.join("d").join("pack.ZIP")).unwrap();

        // 資料夾列表：zip 出現在 dirs 與 zips
        let l = list_dir(&root, "d", &no()).unwrap();
        assert_eq!((l.dirs.as_slice(), l.zips.as_slice()), (&["pack.ZIP".to_string()][..], &["pack.ZIP".to_string()][..]));
        // 進入 zip，看到內容
        let l = list_dir(&root, "d/pack.ZIP", &no()).unwrap();
        assert_eq!(l.path, "d/pack.ZIP");
        assert_eq!(l.dirs, vec!["in.zip".to_string(), "m".to_string()]);
        assert_eq!(l.files[0].0, "b.ply");
        // 穿過 zip 的子資料夾與檔案
        let l = list_dir(&root, "d/pack.ZIP/m", &no()).unwrap();
        assert_eq!((l.path.as_str(), l.files[0].0.as_str()), ("d/pack.ZIP/m", "a.stl"));
        let l = list_dir(&root, "d/pack.ZIP/m/a.stl", &no()).unwrap();
        assert_eq!((l.path.as_str(), l.selected.as_deref()), ("d/pack.ZIP/m", Some("a.stl")));
        assert!(resolve(&root, "d/pack.ZIP/m/a.stl", &no()).unwrap().real.is_file());
        // zip 內的 .. 回到 zip 根；跳出 zip 根則回到 zip 所在資料夾（把 zip 當資料夾的自然結果）
        assert_eq!(list_dir(&root, "d/pack.ZIP/m/..", &no()).unwrap().path, "d/pack.ZIP");
        assert_eq!(list_dir(&root, "d/pack.ZIP/..", &no()).unwrap().path, "d");
        // 內層 zip
        let l = list_dir(&root, "d/pack.ZIP/in.zip/deep", &no()).unwrap();
        assert_eq!((l.path.as_str(), l.files[0].0.as_str()), ("d/pack.ZIP/in.zip/deep", "c.stl"));
        // 不存在、穿越
        assert!(resolve(&root, "d/pack.ZIP/none.stl", &no()).is_err());
        assert!(resolve(&root, "d/pack.ZIP/../../../x", &no()).is_err());
        // 取消：新的 zip 一開始就取消 → 不留下快取
        make_zip(&root.join("d").join("other.zip"), &[("z.stl", b"solid".to_vec())]);
        let yes = AtomicBool::new(true);
        assert_eq!(list_dir(&root, "d/other.zip", &yes).unwrap_err().0.as_u16(), 499);
        assert!(zipfs::cached_dir(&std::fs::canonicalize(root.join("d").join("other.zip")).unwrap()).is_none());
        // 原 zip 沒有被改
        assert_eq!(before, std::fs::read(root.join("d").join("pack.ZIP")).unwrap());
        std::fs::remove_dir_all(&base).ok();
    }

    #[test]
    fn name_filter() {
        assert!(is_lobj_name("x.LOBJ2"));
        assert!(is_lobj_name("x.STL"));
        assert!(is_lobj_name("x.OBJ"));
        assert!(is_lobj_name("x.ply"));
        assert!(!is_lobj_name("x.txt"));
    }
}


/// NDJSON 串流（一行一個 JSON）：`{"progress":..}` 若干行，最後一行是 `{"done":..}` 或 `{"error":".."}`。
/// 開始串流之後 HTTP 狀態碼已是 200，所以失敗要靠最後一行的 `error` 表達；開始之前的錯誤仍用一般的狀態碼。
pub(crate) type LineTx = tokio::sync::mpsc::Sender<Result<Vec<u8>, std::io::Error>>;

pub(crate) fn line(json: String) -> Result<Vec<u8>, std::io::Error> {
    Ok(format!("{json}\n").into_bytes())
}

pub(crate) fn ndjson_response(rx: tokio::sync::mpsc::Receiver<Result<Vec<u8>, std::io::Error>>) -> Response {
    (
        [(header::CONTENT_TYPE, "application/x-ndjson"), (header::CACHE_CONTROL, "no-store")],
        axum::body::Body::from_stream(tokio_stream::wrappers::ReceiverStream::new(rx)),
    )
        .into_response()
}

/// 壓縮進度：以「已處理位元組 / 總位元組」換算百分比，百分比改變且距上次回報 ≥ 200ms 才送；
/// 送不出去（前端已中斷連線）就回傳錯誤，讓壓縮停下來。
struct ZipProgress<'a> {
    tx: &'a LineTx,
    done: u64,
    total: u64,
    last_pct: u64,
    last: std::time::Instant,
}

impl ZipProgress<'_> {
    fn add(&mut self, n: u64) -> anyhow::Result<()> {
        self.done += n;
        let pct = if self.total == 0 { 0 } else { (self.done * 100 / self.total).min(100) };
        if pct != self.last_pct && self.last.elapsed() >= Duration::from_millis(200) {
            self.last_pct = pct;
            self.last = std::time::Instant::now();
            self.tx.blocking_send(line(format!("{{\"progress\":{pct}}}"))).map_err(|_| anyhow::anyhow!("連線已中斷"))?;
        }
        Ok(())
    }
}

/// 壓縮的排除規則：語法同 `.gitignore`，相對於被壓縮的資料夾（`**/name/`、`*.ext`、`/開頭固定在最上層`、`!` 反向、`#` 註解）。
/// 被排除的資料夾整個不進去，所以和 git 一樣無法用 `!` 把裡面的檔案加回來。
fn zip_excludes(dir: &Path, rules: &str, ignore_case: bool) -> Result<Gitignore, String> {
    let mut b = GitignoreBuilder::new(dir);
    // 要在 add_line 之前設定才有作用
    b.case_insensitive(ignore_case).map_err(|e| format!("排除規則錯誤：{e}"))?;
    for l in rules.lines() {
        b.add_line(None, l).map_err(|e| format!("排除規則錯誤：{e}"))?;
    }
    b.build().map_err(|e| format!("排除規則錯誤：{e}"))
}

/// `dir` 底下會被壓縮的一般檔案位元組總和（略過符號連結與排除項目），當作進度的分母。
fn dir_bytes(dir: &Path, skip: &Gitignore) -> u64 {
    let Ok(rd) = std::fs::read_dir(dir) else { return 0 };
    rd.filter_map(Result::ok)
        .map(|e| match e.file_type() {
            Ok(ft) if skip.matched(e.path(), ft.is_dir()).is_ignore() => 0,
            Ok(ft) if ft.is_dir() => dir_bytes(&e.path(), skip),
            Ok(ft) if ft.is_file() => e.metadata().map(|m| m.len()).unwrap_or(0),
            _ => 0,
        })
        .sum()
}

/// 壓縮 / 解壓縮用的修改時間處理。
/// 寫入：同時寫 DOS 時間（本機時區的牆上時間；取不到時區就用 UTC）與 Extended Timestamp（0x5455，UTC 秒數，準確）。
/// 讀取：優先用 Extended Timestamp；沒有才用 DOS 時間；DOS 時間為 1980-01-01 00:00:00（舊版本壓縮的預設值＝其實沒記）視為未知。
fn zip_local_offset() -> time::UtcOffset {
    time::UtcOffset::current_local_offset().unwrap_or(time::UtcOffset::UTC)
}

fn zip_entry_opt(base: zip::write::SimpleFileOptions, mtime: Option<std::time::SystemTime>) -> zip::write::FullFileOptions<'static, 'static> {
    let secs = mtime.and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).and_then(|d| u32::try_from(d.as_secs()).ok());
    let Some(secs) = secs else { return base.into_full_options() };
    let mut o = base;
    if let Ok(dt) = time::OffsetDateTime::from_unix_timestamp(secs as i64).map(|d| d.to_offset(zip_local_offset())) {
        if let Ok(d) = zip::DateTime::from_date_and_time(dt.year().clamp(0, u16::MAX as i32) as u16, dt.month() as u8, dt.day(), dt.hour(), dt.minute(), dt.second()) {
            o = o.last_modified_time(d);
        }
    }
    o.with_extended_timestamp(Some(secs), None, None).unwrap_or_else(|_| base.into_full_options())
}

fn zip_entry_mtime<R: std::io::Read>(f: &zip::read::ZipFile<'_, R>) -> Option<std::time::SystemTime> {
    use std::time::{Duration, UNIX_EPOCH};
    for x in f.extra_data_fields() {
        if let zip::ExtraField::ExtendedTimestamp(t) = x {
            if let Some(s) = t.mod_time() {
                return Some(UNIX_EPOCH + Duration::from_secs(s as u64));
            }
        }
    }
    let d = f.last_modified()?;
    if (d.year(), d.month(), d.day(), d.hour(), d.minute(), d.second()) == (1980, 1, 1, 0, 0, 0) {
        return None;
    }
    let date = time::Date::from_calendar_date(d.year() as i32, time::Month::try_from(d.month()).ok()?, d.day()).ok()?;
    let tm = time::Time::from_hms(d.hour(), d.minute(), d.second()).ok()?;
    let secs = time::PrimitiveDateTime::new(date, tm).assume_offset(zip_local_offset()).unix_timestamp();
    u64::try_from(secs).ok().map(|s| UNIX_EPOCH + Duration::from_secs(s))
}

/// 遞迴把 `dir` 寫進 zip，entry 名稱是相對 `base` 的 `/` 路徑（含最上層資料夾名）；略過符號連結。
/// 符合 `skip` 的項目不寫入，名稱記到 `excluded`（資料夾結尾加 `/`，只記資料夾本身）。
fn zip_add_dir<W: std::io::Write + std::io::Seek>(
    zw: &mut zip::ZipWriter<W>,
    base: &Path,
    dir: &Path,
    opt: zip::write::SimpleFileOptions,
    skip: &Gitignore,
    excluded: &mut Vec<String>,
    count: &mut usize,
    prog: &mut ZipProgress,
) -> anyhow::Result<()> {
    use std::io::{Read, Write};
    let mut entries: Vec<_> = std::fs::read_dir(dir)?.filter_map(Result::ok).collect();
    entries.sort_by_key(|e| e.file_name());
    for e in entries {
        let path = e.path();
        let Ok(ft) = e.file_type() else { continue };
        if ft.is_symlink() {
            continue;
        }
        let name = path.strip_prefix(base)?.components().map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/");
        if skip.matched(&path, ft.is_dir()).is_ignore() {
            excluded.push(if ft.is_dir() { format!("{name}/") } else { name });
            continue;
        }
        if ft.is_dir() {
            zw.add_directory(format!("{name}/"), zip_entry_opt(opt, e.metadata().ok().and_then(|m| m.modified().ok())))?;
            zip_add_dir(zw, base, &path, opt, skip, excluded, count, prog)?;
        } else if ft.is_file() {
            // 檔案被占用 / 無權限就略過，不讓整包失敗
            let Ok(mut f) = std::fs::File::open(&path) else { continue };
            let meta = e.metadata().ok();
            let big = meta.as_ref().map(|m| m.len() > u32::MAX as u64).unwrap_or(false);
            zw.start_file(name, zip_entry_opt(opt.large_file(big), meta.and_then(|m| m.modified().ok())))?;
            let mut buf = vec![0u8; 256 * 1024];
            loop {
                let n = f.read(&mut buf)?;
                if n == 0 {
                    break;
                }
                zw.write_all(&buf[..n])?;
                prog.add(n as u64)?;
            }
            *count += 1;
        }
    }
    Ok(())
}

const ZIP_REMOTE_MSG: &str = "壓縮會在伺服器上寫入檔案，只在伺服器監聽本機位址或登入後開放";

/// 壓縮前的檢查結果（這段失敗時還能回一般的 HTTP 錯誤）。
struct ZipPlan {
    dir: PathBuf,
    base: PathBuf,
    name: String,
    out: PathBuf,
    tmp: PathBuf,
    total: u64,
    skip: Gitignore,
}

/// 把資料夾壓成與它同層的 `<資料夾名>.zip`（用來傳到別台電腦）。body：`{ "path": 資料夾, "overwrite": bool, "exclude": 規則文字, "ignore_case": bool }`（後兩項見 `zip_excludes`，可省略）。
/// 先寫 `.partial` 完成才改名；同名檔已存在且未指定 overwrite 回 409。
/// 檢查通過後回傳 NDJSON 串流：`{"progress":0-100}`…，最後 `{"done":{"zip_path","size","files","excluded"}}`（`excluded` 是被排除的項目名稱陣列）或 `{"error":".."}`；前端中斷連線會停止壓縮並刪掉 `.partial`。
async fn zip_dir(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, ZIP_REMOTE_MSG) {
        return e.into_response();
    }
    let input = body.get("path").and_then(|v| v.as_str()).unwrap_or("").to_owned();
    let overwrite = body.get("overwrite").and_then(|v| v.as_bool()).unwrap_or(false);
    let exclude = body.get("exclude").and_then(|v| v.as_str()).unwrap_or("").to_owned();
    let ignore_case = body.get("ignore_case").and_then(|v| v.as_bool()).unwrap_or(false);
    let root = shared.root();
    let unrestricted = shared.local_only();
    let plan = move || -> Result<ZipPlan, (StatusCode, String)> {
        let r = resolve_ex(&root, &input, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip {
            return Err((StatusCode::BAD_REQUEST, "zip 內的資料夾不能壓縮".into()));
        }
        if !r.real.is_dir() {
            return Err((StatusCode::BAD_REQUEST, "不是資料夾".into()));
        }
        let (Some(name), Some(base)) = (r.real.file_name().map(|n| n.to_string_lossy().into_owned()), r.real.parent()) else {
            return Err((StatusCode::BAD_REQUEST, "根目錄無法壓縮（沒有上一層可放 zip）".into()));
        };
        let out = base.join(format!("{name}.zip"));
        if out.exists() && !overwrite {
            return Err((StatusCode::CONFLICT, format!("{} 已存在", out.display())));
        }
        let skip = zip_excludes(&r.real, &exclude, ignore_case).map_err(|m| (StatusCode::BAD_REQUEST, m))?;
        Ok(ZipPlan { tmp: base.join(format!("{name}.zip.partial")), base: base.to_path_buf(), total: dir_bytes(&r.real, &skip), dir: r.real, name, out, skip })
    };
    let plan = match tokio::task::spawn_blocking(plan).await {
        Ok(Ok(p)) => p,
        Ok(Err((c, m))) => return (c, m).into_response(),
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };
    let (tx, rx) = tokio::sync::mpsc::channel(16);
    tokio::task::spawn_blocking(move || {
        let work = || -> anyhow::Result<(u64, usize, Vec<String>)> {
            let file = std::fs::File::create(&plan.tmp)?;
            let mut zw = zip::ZipWriter::new(std::io::BufWriter::new(file));
            let opt = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
            zw.add_directory(format!("{}/", plan.name), zip_entry_opt(opt, std::fs::metadata(&plan.dir).and_then(|m| m.modified()).ok()))?;
            let mut count = 0usize;
            let mut prog = ZipProgress { tx: &tx, done: 0, total: plan.total, last_pct: 0, last: std::time::Instant::now() };
            let mut excluded = Vec::new();
            zip_add_dir(&mut zw, &plan.base, &plan.dir, opt, &plan.skip, &mut excluded, &mut count, &mut prog)?;
            zw.finish()?;
            std::fs::rename(&plan.tmp, &plan.out)?;
            Ok((std::fs::metadata(&plan.out).map(|m| m.len()).unwrap_or(0), count, excluded))
        };
        let last = match work() {
            Ok((size, files, excluded)) => {
                serde_json::json!({ "done": { "zip_path": plan.out.to_string_lossy(), "size": size, "files": files, "excluded": excluded } }).to_string()
            }
            Err(e) => {
                std::fs::remove_file(&plan.tmp).ok();
                format!("{{\"error\":{}}}", json_string(&e.to_string()))
            }
        };
        tx.blocking_send(line(last)).ok();
    });
    ndjson_response(rx)
}

const UNZIP_REMOTE_MSG: &str = "解壓縮會在伺服器上寫入檔案，只在伺服器監聽本機位址或登入後開放";

/// 解壓縮前的檢查結果。
struct UnzipPlan {
    zip: PathBuf,
    /// 實際解壓到的資料夾（entry 路徑相對於它）
    into: PathBuf,
    /// 解完後使用者要看的資料夾
    shown: PathBuf,
    total: u64,
}

/// 把磁碟上的 `.zip` 解壓到與它同層的位置。body：`{ "path": zip, "overwrite": bool }`。
/// - zip 內全部在同一個最上層資料夾（例如本程式「壓縮資料夾」產生的）→ 解到 zip 所在資料夾，結果就是該資料夾；
/// - 否則解到同層的「zip 檔名（去掉 .zip）」資料夾。
///
/// 結果資料夾已存在且未指定 overwrite 回 409（指定時，同名檔會被覆蓋、其他檔保留）。
/// 路徑含 `..` / 絕對路徑的 entry 一律略過（zip-slip）；符號連結 entry 當一般檔案寫出，不會建立連結。
/// 回 NDJSON 串流，格式同 `/api/zip-dir`：最後 `{"done":{"dir","files","size"}}`；
/// 前端中斷連線會停止解壓（已寫出的檔案保留）。
async fn zip_extract(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    if let Err(e) = crate::assoc::guard_with(&shared, &headers, true, UNZIP_REMOTE_MSG) {
        return e.into_response();
    }
    let input = body.get("path").and_then(|v| v.as_str()).unwrap_or("").to_owned();
    let overwrite = body.get("overwrite").and_then(|v| v.as_bool()).unwrap_or(false);
    let root = shared.root();
    let unrestricted = shared.local_only();
    let plan = move || -> Result<UnzipPlan, (StatusCode, String)> {
        let bad = |m: String| (StatusCode::BAD_REQUEST, m);
        let r = resolve_ex(&root, &input, &AtomicBool::new(false), unrestricted).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip {
            return Err(bad("zip 內的檔案不能解壓縮".into()));
        }
        if !r.real.is_file() || !r.real.extension().is_some_and(|e| e.eq_ignore_ascii_case("zip")) {
            return Err(bad("不是 .zip 檔".into()));
        }
        let Some(base) = r.real.parent().map(Path::to_path_buf) else {
            return Err(bad("找不到 zip 所在的資料夾".into()));
        };
        let file = std::fs::File::open(&r.real).map_err(|e| bad(e.to_string()))?;
        let mut za = zip::ZipArchive::new(std::io::BufReader::new(file)).map_err(|e| bad(format!("不是有效的 zip：{e}")))?;
        let mut tops = std::collections::BTreeSet::new();
        let mut loose_file = false;
        let mut total = 0u64;
        for i in 0..za.len() {
            let Ok(f) = za.by_index_raw(i) else { continue };
            total += f.size();
            let Some(p) = f.enclosed_name() else { continue };
            let mut comps = p.components();
            let Some(first) = comps.next() else { continue };
            tops.insert(first.as_os_str().to_string_lossy().into_owned());
            if comps.next().is_none() && !f.is_dir() {
                loose_file = true;
            }
        }
        let (into, shown) = match tops.iter().next() {
            Some(top) if tops.len() == 1 && !loose_file => (base.clone(), base.join(top)),
            _ => {
                let d = base.join(r.real.file_stem().unwrap_or_default());
                (d.clone(), d)
            }
        };
        if shown.exists() && !overwrite {
            return Err((StatusCode::CONFLICT, format!("{} 已存在", shown.display())));
        }
        Ok(UnzipPlan { zip: r.real, into, shown, total })
    };
    let plan = match tokio::task::spawn_blocking(plan).await {
        Ok(Ok(p)) => p,
        Ok(Err((c, m))) => return (c, m).into_response(),
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };
    let (tx, rx) = tokio::sync::mpsc::channel(16);
    tokio::task::spawn_blocking(move || {
        let work = || -> anyhow::Result<(u64, usize)> {
            let mut za = zip::ZipArchive::new(std::io::BufReader::new(std::fs::File::open(&plan.zip)?))?;
            let mut prog = ZipProgress { tx: &tx, done: 0, total: plan.total, last_pct: 0, last: std::time::Instant::now() };
            let (mut count, mut size) = (0usize, 0u64);
            // 資料夾的修改時間要等裡面都寫完才設（寫入子項目會再更新它），所以先收集起來
            let mut dir_times: Vec<(PathBuf, std::time::SystemTime)> = Vec::new();
            for i in 0..za.len() {
                let mut f = za.by_index(i)?;
                let Some(rel) = f.enclosed_name() else { continue };
                let out = plan.into.join(rel);
                let mtime = zip_entry_mtime(&f);
                if f.is_dir() {
                    std::fs::create_dir_all(&out)?;
                    dir_times.extend(mtime.map(|t| (out, t)));
                    continue;
                }
                if let Some(parent) = out.parent() {
                    std::fs::create_dir_all(parent)?;
                }
                let mut w = std::fs::File::create(&out)?;
                let mut buf = vec![0u8; 256 * 1024];
                loop {
                    let n = std::io::Read::read(&mut f, &mut buf)?;
                    if n == 0 {
                        break;
                    }
                    std::io::Write::write_all(&mut w, &buf[..n])?;
                    prog.add(n as u64)?;
                }
                drop(w);
                if let Some(t) = mtime {
                    // 還原 zip 裡記的修改時間；失敗（例如檔案系統不支援）不影響解壓結果
                    let _ = std::fs::File::options().write(true).open(&out).and_then(|h| h.set_modified(t));
                }
                count += 1;
                size += f.size();
            }
            // 由深到淺設資料夾時間
            dir_times.sort_by(|a, b| b.0.components().count().cmp(&a.0.components().count()));
            for (d, t) in &dir_times {
                let _ = std::fs::File::open(d).and_then(|h| h.set_modified(*t));
            }
            Ok((size, count))
        };
        let last = match work() {
            Ok((size, files)) => format!("{{\"done\":{{\"dir\":{},\"size\":{size},\"files\":{files}}}}}", json_string(&plan.shown.to_string_lossy())),
            Err(e) => format!("{{\"error\":{}}}", json_string(&e.to_string())),
        };
        tx.blocking_send(line(last)).ok();
    });
    ndjson_response(rx)
}
