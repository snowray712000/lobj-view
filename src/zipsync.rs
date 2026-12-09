//! 把本機的 `.zip` 用 rsync（經 ssh）同步到另一台電腦，以及刪除 `.zip`。
//!
//! - `POST /api/remote-ls` `{ host, path }`：用 ssh 列出遠端資料夾（只列子資料夾），給前端的目錄選擇用。
//!   `path` 空字串＝遠端家目錄；回傳 `{ path, dirs }`，`path` 是遠端 `pwd` 的結果，`writable` 表示目前帳號能否寫入該資料夾。
//! - `POST /api/zip-sync` `{ path, host, dir, passphrase? }`：`rsync -a` 把該 zip 傳到 `host:dir/`，回應是 NDJSON 進度串流（見 `zip_sync`）。
//! - `zip-sync` 帶 `background: true`：改在本機的 detached tmux session 裡跑 rsync（見 `start_bg`），立刻回 `{ id, session }`；
//!   關掉 ssh / 重啟 lobj-view 都不會中斷。`GET /api/sync-jobs` 回傳 `{ tmux, jobs }`（進度與狀態由工作資料夾裡的 log / status 檔判斷），
//!   `POST /api/sync-job-stop { id }` 結束該 session。工作資料夾在 `data_local_dir/lobj-view/sync-jobs/<id>/`，金鑰密碼只暫存在其中權限 0600 的 `pass`，結束或中止即刪。
//! - `POST /api/sync-job-clear { id? }`：刪除已結束（完成 / 失敗 / 中止）的工作紀錄；省略 `id` 就清掉全部已結束的，執行中的不動。
//! - `POST /api/zip-delete` `{ path }`：刪除該 zip（只刪 `.zip` 檔）。
//!
//! 都只在伺服器監聽本機位址或以 --admin 啟動時開放，且需 `X-Lobj-Requested`。ssh 預設 `BatchMode=yes`：沒有可用的金鑰就直接失敗，
//! 不會等密碼輸入。金鑰有密碼（ssh-agent 沒載入）時，前端可附 `passphrase`，改由 `SSH_ASKPASS`（本執行檔）供應；第一次連線的主機金鑰用 `accept-new` 自動記下（之後金鑰變了會拒絕）。
//! `host` 嚴格檢查（不能以 `-` 開頭、只允許 `[user@]host`），避免被當成 ssh / rsync 的選項。
//! 前端中斷連線時，子行程會被 `kill_on_drop` 殺掉。

use std::path::PathBuf;
use std::process::Stdio;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;
use std::time::Duration;

use axum::{
    Json, Router,
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use tokio::process::Command;

use crate::instance::Shared;
use crate::lobj_api::{LineTx, json_string, line, ndjson_response, resolve_ex};

const REMOTE_MSG: &str = "同步、刪除、資料夾改名與拿掉一層只在伺服器監聽本機位址或以 --admin 啟動時開放";

/// ssh 的共用選項。沒給金鑰密碼：`BatchMode=yes`（沒有可用的金鑰就直接失敗，不等輸入）；
/// 有給：關掉 BatchMode，由 `SSH_ASKPASS` 回答 ssh 的詢問（金鑰密碼或登入密碼都用同一個字串），
/// 且只試一次（`NumberOfPasswordPrompts=1`），輸錯不會連續重試。
fn ssh_opts(pass: Option<&str>) -> String {
    let auth = if pass.is_some() { "-o NumberOfPasswordPrompts=1" } else { "-o BatchMode=yes" };
    format!("{auth} -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new")
}

const ASKPASS_FLAG: &str = "LOBJ_VIEW_ASKPASS";
const ASKPASS_PW: &str = "LOBJ_VIEW_PASSPHRASE";

/// 讓 ssh 透過「自己這個執行檔」取得金鑰密碼：密碼只放在子行程的環境變數，不進命令列、不寫檔、不存在伺服器。
fn apply_pass(cmd: &mut Command, pass: Option<&str>) {
    let Some(p) = pass else { return };
    if let Ok(exe) = std::env::current_exe() {
        cmd.env("SSH_ASKPASS", exe)
            .env("SSH_ASKPASS_REQUIRE", "force") // 沒有 DISPLAY / 沒有 tty 也照樣使用 SSH_ASKPASS
            .env(ASKPASS_FLAG, "1")
            .env(ASKPASS_PW, p);
    }
}

/// `main` 開頭呼叫：若是被 ssh 當 askpass 叫起來，印出金鑰密碼並回傳 true（呼叫端接著結束）。
pub fn askpass_mode() -> bool {
    if std::env::var_os(ASKPASS_FLAG).is_none() {
        return false;
    }
    if let Ok(p) = std::env::var(ASKPASS_PW) {
        println!("{p}");
    }
    true
}

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .route("/api/remote-ls", post(remote_ls))
        .route("/api/zip-sync", post(zip_sync))
        .route("/api/zip-delete", post(zip_delete))
        .route("/api/file-delete", post(file_delete))
        .route("/api/dir-rename", post(dir_rename))
        .route("/api/dir-create", post(dir_create))
        .route("/api/entries-paste", post(entries_paste))
        .route("/api/entries-delete", post(entries_delete))
        .route("/api/dir-flatten", post(dir_flatten))
        .route("/api/dir-mask", post(dir_mask))
        .route("/api/dir-times", post(dir_times))
        .route("/api/file-rule", post(file_rule))
        .route("/api/sync-jobs", get(sync_jobs))
        .route("/api/sync-job-stop", post(sync_job_stop))
        .route("/api/sync-job-clear", post(sync_job_clear))
        .with_state(shared)
}

type Fail = (StatusCode, String);

fn bad(m: impl Into<String>) -> Fail {
    (StatusCode::BAD_REQUEST, m.into())
}

/// `[user@]host`：英數與 `._-`，不能以 `-` 開頭（也不允許 `:`，連接埠請寫在 ~/.ssh/config）。
fn valid_host(h: &str) -> bool {
    let ok = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
    !h.starts_with('-')
        && match h.split_once('@') {
            Some((u, host)) => ok(u) && ok(host),
            None => ok(h),
        }
}

fn str_of(body: &serde_json::Value, key: &str) -> String {
    body.get(key).and_then(|v| v.as_str()).unwrap_or("").trim().to_owned()
}

/// 金鑰密碼（可省略）；不 trim，空字串視為沒給。
fn pass_of(body: &serde_json::Value) -> Option<String> {
    body.get("passphrase").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(str::to_owned)
}

fn host_of(body: &serde_json::Value) -> Result<String, Fail> {
    let h = str_of(body, "host");
    if valid_host(&h) { Ok(h) } else { Err(bad("主機格式不正確，請輸入 user@host")) }
}

fn dir_of(body: &serde_json::Value, key: &str) -> Result<String, Fail> {
    let d = str_of(body, key);
    if d.contains(['\0', '\n', '\r']) { Err(bad("路徑不可含換行")) } else { Ok(d) }
}

fn guard(shared: &Shared, headers: &HeaderMap) -> Result<(), Fail> {
    crate::assoc::guard_with(shared, headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))
}

fn respond(r: Result<String, Fail>) -> Response {
    match r {
        Ok(json) => ([(header::CONTENT_TYPE, "application/json")], json).into_response(),
        Err((c, m)) => (c, m).into_response(),
    }
}

/// 子行程的錯誤輸出取最後幾行，給使用者看。
fn tail(s: &[u8]) -> String {
    let s = String::from_utf8_lossy(s);
    let lines: Vec<&str> = s.lines().filter(|l| !l.trim().is_empty() && !l.starts_with("Warning: Permanently added")).collect();
    lines[lines.len().saturating_sub(5)..].join("\n")
}

async fn run(mut cmd: Command, timeout: Duration, what: &str) -> Result<std::process::Output, Fail> {
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
    let child = cmd.spawn().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            (StatusCode::NOT_IMPLEMENTED, format!("找不到 {what}，請先安裝並放進 PATH"))
        } else {
            (StatusCode::INTERNAL_SERVER_ERROR, e.to_string())
        }
    })?;
    match tokio::time::timeout(timeout, child.wait_with_output()).await {
        Ok(Ok(o)) => Ok(o),
        Ok(Err(e)) => Err((StatusCode::INTERNAL_SERVER_ERROR, e.to_string())),
        Err(_) => Err((StatusCode::GATEWAY_TIMEOUT, format!("{what} 逾時"))),
    }
}

/// 單引號包起來給遠端 shell。
fn sh_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

async fn remote_ls(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        guard(&shared, &headers)?;
        let host = host_of(&body)?;
        let path = dir_of(&body, "path")?;
        let cd = if path.is_empty() { "cd".to_string() } else { format!("cd -- {}", sh_quote(&path)) };
        let pass = pass_of(&body);
        let mut cmd = Command::new("ssh");
        cmd.args(ssh_opts(pass.as_deref()).split(' ')).arg("--")
            .arg(&host)
            .arg(format!("{cd} && pwd && {{ test -w . && echo W || echo R; }} && ls -1Ap"));
        apply_pass(&mut cmd, pass.as_deref());
        let out = run(cmd, Duration::from_secs(30), "ssh").await?;
        if !out.status.success() {
            return Err((StatusCode::BAD_GATEWAY, tail(&out.stderr)));
        }
        let text = String::from_utf8_lossy(&out.stdout).into_owned();
        let mut lines = text.lines();
        let pwd = lines.next().unwrap_or("/").to_string();
        let writable = lines.next() == Some("W");
        let mut dirs: Vec<&str> = lines.filter_map(|l| l.strip_suffix('/')).collect();
        dirs.sort_unstable();
        let dirs = dirs.iter().map(|d| json_string(d)).collect::<Vec<_>>().join(",");
        Ok(format!("{{\"path\":{},\"writable\":{writable},\"dirs\":[{dirs}]}}", json_string(&pwd)))
    }
    .await)
}

/// 解析成「磁碟上真實存在、不在 zip 快取內的 .zip 檔」。
fn real_zip(shared: &Shared, input: &str) -> Result<PathBuf, Fail> {
    let r = resolve_ex(&shared.root(), input, &AtomicBool::new(false), shared.local_only()).map_err(|(c, m)| (c, m.to_string()))?;
    let is_zip = r.real.file_name().is_some_and(|n| crate::zipfs::is_zip_name(&n.to_string_lossy()));
    if r.in_zip || !r.real.is_file() || !is_zip {
        return Err(bad("只能操作磁碟上的 .zip 檔"));
    }
    Ok(r.real)
}

/// 解析成「磁碟上真實存在、不在 zip 快取內的資料夾」，且不是根資料夾、也不是根資料夾的上層
/// （改名或搬動它會讓伺服器的根資料夾失效）。
fn real_dir(shared: &Shared, input: &str) -> Result<PathBuf, Fail> {
    let root = shared.root();
    let r = resolve_ex(&root, input, &AtomicBool::new(false), shared.local_only()).map_err(|(c, m)| (c, m.to_string()))?;
    if r.in_zip || !r.real.is_dir() {
        return Err(bad("只能操作磁碟上的資料夾"));
    }
    if r.real.parent().is_none() || root.starts_with(&r.real) {
        return Err(bad("不能操作根資料夾（或它的上層）"));
    }
    Ok(r.real)
}

fn valid_dir_name(n: &str) -> bool {
    !n.is_empty()
        && n.len() <= 255
        && n != "."
        && n != ".."
        && !n.ends_with(['.', ' '])
        && !n.chars().any(|c| c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
}

/// 資料夾改名（同一層，不能搬動）。body：`{ "path": 資料夾, "name": 新名稱 }`；新名稱已存在回 409。
/// 回 `{ "path": 新的完整路徑 }`。
async fn dir_rename(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let dir = real_dir(&shared, &str_of(&body, "path"))?;
        let name = str_of(&body, "name");
        if !valid_dir_name(&name) {
            return Err(bad("名稱不正確（不可空白、含 / \\ : * ? \" < > |，或以 . 空白結尾）"));
        }
        let to = dir.with_file_name(&name);
        if to == dir {
            return Err(bad("名稱沒有改變"));
        }
        if to.exists() {
            return Err((StatusCode::CONFLICT, format!("{name} 已存在")));
        }
        let snap = snapshot_dir_times([dir.clone()].into_iter().chain(dir.parent().map(|p| p.to_path_buf())));
        std::fs::rename(&dir, &to).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let renames = std::collections::HashMap::from([(dir.clone(), to.file_name().unwrap_or_default().to_owned())]);
        restore_dir_times(&snap, &renames);
        Ok(format!("{{\"path\":{}}}", json_string(&to.to_string_lossy())))
    }
    .await)
}

/// 在 `path`（磁碟上的資料夾，可以是根資料夾）底下新增子資料夾。body：`{ "path": 父資料夾, "name": 名稱 }`；已存在回 409。
/// 回 `{ "path": 新的完整路徑 }`。
async fn dir_create(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let parent = any_dir(&shared, &str_of(&body, "path"))?;
        let name = str_of(&body, "name");
        if !valid_dir_name(&name) {
            return Err(bad("名稱不正確（不可空白、含 / \\ : * ? \" < > |，或以 . 空白結尾）"));
        }
        let to = parent.join(&name);
        if to.exists() {
            return Err((StatusCode::CONFLICT, format!("{name} 已存在")));
        }
        std::fs::create_dir(&to).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        Ok(format!("{{\"path\":{}}}", json_string(&to.to_string_lossy())))
    }
    .await)
}

/// 改名（檔名 / 資料夾名）只動名稱、不動內容，所以不該改變任何修改時間。
/// 檔案本身 rename 後 mtime 不變，但「所在資料夾」的 mtime 會被系統更新；這裡改名前先記下，改完還原。
fn snapshot_dir_times<I: IntoIterator<Item = PathBuf>>(dirs: I) -> Vec<(PathBuf, std::time::SystemTime)> {
    let set: std::collections::BTreeSet<PathBuf> = dirs.into_iter().collect();
    set.into_iter().filter_map(|d| std::fs::metadata(&d).and_then(|m| m.modified()).ok().map(|t| (d, t))).collect()
}

/// 還原 `snapshot_dir_times` 記下的時間。`renames`：原路徑 → 新名稱（本次有被改名的資料夾），
/// 用來把記下的原路徑換算成改名後的路徑。失敗（例如該資料夾已不存在）就略過。
fn restore_dir_times(snap: &[(PathBuf, std::time::SystemTime)], renames: &std::collections::HashMap<PathBuf, std::ffi::OsString>) {
    for (orig, t) in snap {
        let mut cur_orig = PathBuf::new();
        let mut cur = PathBuf::new();
        for c in orig.components() {
            cur_orig.push(c);
            match renames.get(&cur_orig) {
                Some(n) => cur.push(n),
                None => cur.push(c),
            }
        }
        let _ = set_dir_mtime(&cur, *t);
    }
}

/// 設定資料夾的修改時間（Windows 開資料夾要 FILE_FLAG_BACKUP_SEMANTICS）。
fn set_dir_mtime(dir: &std::path::Path, t: std::time::SystemTime) -> std::io::Result<()> {
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        std::fs::OpenOptions::new().write(true).custom_flags(0x0200_0000).open(dir)?.set_modified(t)
    }
    #[cfg(not(windows))]
    {
        std::fs::File::open(dir)?.set_modified(t)
    }
}

/// 由最裡層往外：資料夾的修改時間 ＝ 裡面所有檔案與子資料夾（子資料夾用它算好的時間）中最晚（`latest`）或最早的。
/// 沒有任何檔案的資料夾（含只有空資料夾的）不動、也不參與上層的計算。回傳這個資料夾算出的時間；`changed` 累計實際改過的資料夾數。
/// 符號連結略過。`apply` 為 false 時只算不改（預覽 / 計數用）。
fn fix_dir_times(dir: &std::path::Path, latest: bool, apply: bool, changed: &mut usize) -> std::io::Result<Option<std::time::SystemTime>> {
    let mut acc: Option<std::time::SystemTime> = None;
    let mut take = |t: std::time::SystemTime| {
        acc = Some(match acc {
            None => t,
            Some(a) => if latest { a.max(t) } else { a.min(t) },
        });
    };
    for e in std::fs::read_dir(dir)?.filter_map(Result::ok) {
        let Ok(ft) = e.file_type() else { continue };
        if ft.is_symlink() {
            continue;
        }
        if ft.is_dir() {
            if let Some(t) = fix_dir_times(&e.path(), latest, apply, changed)? {
                take(t);
            }
        } else if ft.is_file() {
            if let Ok(t) = e.metadata().and_then(|m| m.modified()) {
                take(t);
            }
        }
    }
    if let Some(t) = acc {
        let cur = std::fs::metadata(dir).and_then(|m| m.modified()).ok();
        if cur != Some(t) {
            if apply {
                set_dir_mtime(dir, t)?;
            }
            *changed += 1;
        }
    }
    Ok(acc)
}

/// 依裡面的內容校正資料夾的修改時間（遞迴，從最裡層開始）。body：`{ "path": 資料夾, "mode"?: "latest" | "earliest" }`，預設 `latest`。
/// `latest`：資料夾時間＝裡面最晚的修改時間；`earliest`：最早的。所選資料夾本身與底下所有子資料夾都會處理。
/// `dry_run: true` 只計算不修改。回 `{ "folders": 會改 / 改了幾個資料夾 }`。
async fn dir_times(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let latest = match str_of(&body, "mode").as_str() {
            "" | "latest" => true,
            "earliest" => false,
            _ => return Err(bad("mode 只能是 latest 或 earliest")),
        };
        let apply = !body.get("dry_run").and_then(|v| v.as_bool()).unwrap_or(false);
        let dir = real_dir(&shared, &str_of(&body, "path"))?;
        let n = tokio::task::spawn_blocking(move || {
            let mut changed = 0usize;
            fix_dir_times(&dir, latest, apply, &mut changed).map(|_| changed)
        })
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        Ok(format!("{{\"folders\":{n}}}"))
    }
    .await)
}

/// 遞迴複製（資料夾或檔案），保留修改時間（檔案與資料夾都是）。符號連結略過。
fn copy_tree(from: &std::path::Path, to: &std::path::Path) -> std::io::Result<()> {
    let meta = std::fs::symlink_metadata(from)?;
    if meta.file_type().is_symlink() {
        return Ok(());
    }
    if meta.is_dir() {
        std::fs::create_dir(to)?;
        for e in std::fs::read_dir(from)? {
            let e = e?;
            copy_tree(&e.path(), &to.join(e.file_name()))?;
        }
        std::fs::File::open(to)?.set_modified(meta.modified()?)?;
    } else {
        std::fs::copy(from, to)?; // 權限一起複製
        std::fs::File::options().write(true).open(to)?.set_modified(meta.modified()?)?;
    }
    Ok(())
}

/// 刪除資料夾（或 zip）。body：`{ "paths": [...], "recursive"?: bool }`。
/// 預設只刪**空資料夾**（`remove_dir`）；有任何一個不是空的就整批不動，回 409 與 `{ "not_empty": [路徑…] }`，
/// 由前端問過使用者後帶 `recursive: true` 再送一次（連同內容刪除，不跟著符號連結）。zip 檔直接刪。
/// 不能刪根資料夾或它的上層。回 `{ "count": N }`。
async fn entries_delete(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let recursive = body.get("recursive").and_then(|v| v.as_bool()).unwrap_or(false);
        let root = shared.root();
        let inputs: Vec<String> = body.get("paths").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_owned)).collect()).unwrap_or_default();
        if inputs.is_empty() {
            return Err(bad("沒有項目"));
        }
        let mut targets: Vec<(String, PathBuf)> = Vec::new();
        let mut not_empty: Vec<String> = Vec::new();
        for i in &inputs {
            let r = resolve_ex(&root, i, &AtomicBool::new(false), shared.local_only()).map_err(|(c, m)| (c, m.to_string()))?;
            let p = r.real;
            let is_zip = p.is_file() && p.file_name().is_some_and(|n| crate::zipfs::is_zip_name(&n.to_string_lossy()));
            if r.in_zip || !(p.is_dir() || is_zip) {
                return Err(bad("只能刪除磁碟上的資料夾或 .zip 檔"));
            }
            if p.parent().is_none() || root.starts_with(&p) {
                return Err(bad("不能刪除根資料夾（或它的上層）"));
            }
            if p.is_dir() && !recursive && std::fs::read_dir(&p).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?.next().is_some() {
                not_empty.push(i.clone());
            }
            targets.push((i.clone(), p));
        }
        if !not_empty.is_empty() {
            let list = not_empty.iter().map(|s| json_string(s)).collect::<Vec<_>>().join(",");
            return Err((StatusCode::CONFLICT, format!("{{\"not_empty\":[{list}]}}")));
        }
        for (_, p) in &targets {
            let r = if p.is_dir() { if recursive { std::fs::remove_dir_all(p) } else { std::fs::remove_dir(p) } } else { std::fs::remove_file(p) };
            r.map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("{}: {e}", p.display())))?;
        }
        Ok(format!("{{\"count\":{}}}", targets.len()))
    }
    .await)
}

/// 搬移：同一個檔案系統用 rename；跨磁碟（rename 失敗並回報 CrossesDevices）改成複製（保留時間）再刪除來源。
/// 複製途中失敗就清掉複製到一半的目的地，來源完整保留。
fn move_entry(src: &std::path::Path, to: &std::path::Path) -> std::io::Result<()> {
    match std::fs::rename(src, to) {
        Err(e) if e.kind() == std::io::ErrorKind::CrossesDevices => {
            if let Err(e) = copy_tree(src, to) {
                let _ = if to.is_dir() { std::fs::remove_dir_all(to) } else { std::fs::remove_file(to) };
                return Err(e);
            }
            if src.is_dir() { std::fs::remove_dir_all(src) } else { std::fs::remove_file(src) }
        }
        r => r,
    }
}

/// 貼上（剪下 / 複製）。body：`{ "paths": [資料夾或 zip…], "dest": 目的資料夾, "mode": "move" | "copy" }`。
/// 先檢查全部（來源存在、不在 zip 內、不是根資料夾或其上層、目的地不在來源裡面、目的地沒有同名項目、來源之間不同名），
/// 有問題就整批不動；搬移用 rename（內容與時間戳記都不變），跨磁碟則複製（保留修改時間）後刪除來源；複製同樣保留修改時間。
/// 回 `{ "count": N }`。
async fn entries_paste(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let copy = match str_of(&body, "mode").as_str() {
            "copy" => true,
            "move" => false,
            _ => return Err(bad("mode 必須是 move 或 copy")),
        };
        let dest = any_dir(&shared, &str_of(&body, "dest"))?;
        let root = shared.root();
        let inputs: Vec<String> = body.get("paths").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_owned)).collect()).unwrap_or_default();
        if inputs.is_empty() {
            return Err(bad("沒有項目"));
        }
        let mut jobs: Vec<(PathBuf, PathBuf)> = Vec::new();
        let mut names = std::collections::HashSet::new();
        for i in &inputs {
            let r = resolve_ex(&root, i, &AtomicBool::new(false), shared.local_only()).map_err(|(c, m)| (c, m.to_string()))?;
            let src = r.real;
            if r.in_zip || !src.exists() {
                return Err(bad("只能操作磁碟上的資料夾或 zip"));
            }
            if !copy && (src.parent().is_none() || root.starts_with(&src)) {
                return Err(bad("不能搬動根資料夾（或它的上層）"));
            }
            let Some(name) = src.file_name().map(|n| n.to_owned()) else { return Err(bad("路徑不正確")) };
            if src.is_dir() && dest.starts_with(&src) {
                return Err(bad(format!("不能把 {} 放進它自己裡面", name.to_string_lossy())));
            }
            let to = dest.join(&name);
            if !names.insert(name.clone()) {
                return Err((StatusCode::CONFLICT, format!("{} 重複", name.to_string_lossy())));
            }
            if to.exists() {
                if to == src && !copy {
                    return Err(bad("來源就在目的資料夾裡"));
                }
                return Err((StatusCode::CONFLICT, format!("{} 已存在", name.to_string_lossy())));
            }
            jobs.push((src, to));
        }
        for (src, to) in &jobs {
            let r = if copy {
                copy_tree(src, to)
            } else {
                move_entry(src, to)
            };
            r.map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("{}: {e}", src.display())))?;
        }
        Ok(format!("{{\"count\":{}}}", jobs.len()))
    }
    .await)
}

/// 解析成磁碟上的資料夾（不在 zip 內）；根資料夾與它的上層是否可用由呼叫端決定。
fn any_dir(shared: &Shared, input: &str) -> Result<PathBuf, Fail> {
    let r = resolve_ex(&shared.root(), input, &AtomicBool::new(false), shared.local_only()).map_err(|(c, m)| (c, m.to_string()))?;
    if r.in_zip || !r.real.is_dir() {
        return Err(bad("只能操作磁碟上的資料夾"));
    }
    Ok(r.real)
}

/// `dir` 底下的子資料夾（不含符號連結），依名稱排序。
fn sub_dirs(dir: &std::path::Path) -> std::io::Result<Vec<PathBuf>> {
    let mut v: Vec<PathBuf> = std::fs::read_dir(dir)?
        .filter_map(Result::ok)
        .filter(|e| e.file_type().is_ok_and(|t| t.is_dir()))
        .map(|e| e.path())
        .collect();
    v.sort();
    Ok(v)
}

/// 「拿掉這層」：把目標資料夾裡的項目全部移到它的上一層，再刪掉這個（已清空的）資料夾。
/// body：`{ "path": 資料夾, "level"?: N }`。`level` 省略或 0＝所選資料夾本身；
/// N ≥ 1＝所選資料夾底下第 N 層的每一個資料夾（1＝它的子資料夾，2＝孫資料夾…），一次全部處理
/// （例如在 R 選 2：`R/aa1/lobj`、`R/aa2/lobj` 都被拿掉，內容移到 `R/aa1`、`R/aa2`）。
/// 先檢查全部目標，上一層已有同名項目（含與目標自己同名、或同一層的兩個目標內容互相同名）就整個不動並回 409；
/// 最後用 `remove_dir`（只刪空資料夾）所以不會誤刪內容。回 `{ "moved": 搬了幾個項目, "folders": 處理幾個資料夾 }`。
/// `dry_run: true`：只預覽不動，回 `{ folders, moved, targets:[{path,items}], clashes, clash_list:[{from,to}] }`（清單最多各 300 筆）。
async fn dir_flatten(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let level = body.get("level").and_then(|v| v.as_u64()).unwrap_or(0);
        if level > 8 {
            return Err(bad("層數太大（最多 8）"));
        }
        let io = |e: std::io::Error| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
        let top = if level == 0 { real_dir(&shared, &str_of(&body, "path"))? } else { any_dir(&shared, &str_of(&body, "path"))? };
        let mut targets = vec![top.clone()];
        if level > 0 {
            for _ in 0..level {
                let mut next = Vec::new();
                for d in &targets {
                    next.extend(sub_dirs(d).map_err(io)?);
                }
                targets = next;
            }
            if targets.is_empty() {
                return Err(bad(format!("第 {level} 層沒有資料夾")));
            }
        }
        let root = shared.root();
        // (搬的來源, 目的地)
        let mut moves: Vec<(PathBuf, PathBuf)> = Vec::new();
        let mut planned: std::collections::HashSet<PathBuf> = std::collections::HashSet::new();
        let mut clash: Vec<(PathBuf, PathBuf)> = Vec::new();
        let mut per_target: Vec<(PathBuf, usize)> = Vec::new();
        for t in &targets {
            let Some(parent) = t.parent() else { return Err(bad("沒有上一層")) };
            if root.starts_with(t) {
                return Err(bad("不能操作根資料夾（或它的上層）"));
            }
            let mut n = 0;
            for e in std::fs::read_dir(t).map_err(io)?.filter_map(Result::ok) {
                let to = parent.join(e.file_name());
                if to.exists() || !planned.insert(to.clone()) {
                    clash.push((e.path(), to.clone()));
                }
                moves.push((e.path(), to));
                n += 1;
            }
            per_target.push((t.clone(), n));
        }
        if body.get("dry_run").and_then(|v| v.as_bool()).unwrap_or(false) {
            // 預覽：不動任何東西，列出會處理的資料夾（含各有幾個項目）與不符合（會衝突）的路徑
            let lim = 300;
            let ts = per_target
                .iter()
                .take(lim)
                .map(|(p, n)| format!("{{\"path\":{},\"items\":{n}}}", json_string(&p.to_string_lossy())))
                .collect::<Vec<_>>()
                .join(",");
            let cs = clash
                .iter()
                .take(lim)
                .map(|(f, t)| format!("{{\"from\":{},\"to\":{}}}", json_string(&f.to_string_lossy()), json_string(&t.to_string_lossy())))
                .collect::<Vec<_>>()
                .join(",");
            return Ok(format!(
                "{{\"folders\":{},\"moved\":{},\"targets\":[{ts}],\"clashes\":{},\"clash_list\":[{cs}]}}",
                targets.len(),
                moves.len(),
                clash.len()
            ));
        }
        if !clash.is_empty() {
            let shown = clash.iter().take(5).map(|(_, t)| t.to_string_lossy().into_owned()).collect::<Vec<_>>().join("、");
            let more = if clash.len() > 5 { format!(" 等 {} 項", clash.len()) } else { String::new() };
            return Err((StatusCode::CONFLICT, format!("已有同名項目：{shown}{more}，未做任何變更")));
        }
        for (from, to) in &moves {
            std::fs::rename(from, to).map_err(io)?;
        }
        for t in &targets {
            std::fs::remove_dir(t).map_err(io)?;
        }
        Ok(format!("{{\"moved\":{},\"folders\":{}}}", moves.len(), targets.len()))
    }
    .await)
}

/// 遮蔽 / 還原資料夾名稱（病患姓名等），演算法見 `namemask`，與 `no_user_info.py` 相容。
/// body：`{ "path": 資料夾, "mode": "encode" | "decode", "password": 密碼, "files"?: ..., "dry_run"?: bool }`；
/// 只改所選資料夾底下第一層的子資料夾名稱（所選資料夾可以是根資料夾）。
/// 檔名處理 `files`（預設 `{"mode":"none"}`，不動檔名）：
/// - `{"mode":"encode"}`：檔名裡內嵌的資料夾名稱一併換成同一個編碼（還原時換回來）；
/// - `{"mode":"rule","rule":{"kind":"replace","pattern":re,"replacement":文字}}`：遮蔽時主檔名（不含副檔名）符合的部分換成文字（空白＝刪除）；
/// - `{"mode":"rule","rule":{"kind":"keep","pattern":re}}`：遮蔽時主檔名只留第一個符合的部分。
/// 規則不可逆（被刪掉的檔名不會回來）；還原時規則不作用。regex 為 Rust `regex` 語法（無 lookaround），不分大小寫。
/// `dry_run: true` 只回預覽 `{ folders, files:[{from,to,unmatched,leak}], unmatched, leaks, conflict }`（files 最多 300 筆）。
/// 先算好全部新名稱，任何一個失敗（例如還原時密碼錯誤）或新名稱衝突就整個不動。
/// 密碼只用來導出金鑰，不記錄、不儲存。回 `{ "count": 資料夾數, "files": 改了幾個檔 }`。
async fn dir_mask(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let encode = match str_of(&body, "mode").as_str() {
            "encode" => true,
            "decode" => false,
            _ => return Err(bad("mode 只能是 encode 或 decode")),
        };
        let password = body.get("password").and_then(|v| v.as_str()).unwrap_or("");
        if password.is_empty() {
            return Err(bad("請輸入密碼"));
        }
        let dry = body.get("dry_run").and_then(|v| v.as_bool()).unwrap_or(false);
        let fm = parse_file_mode(body.get("files"))?;
        let top = any_dir(&shared, &str_of(&body, "path"))?;
        let root = shared.root();
        let password = password.to_owned();
        let plan = tokio::task::spawn_blocking(move || mask_plan(&top, &root, &password, encode, &fm))
            .await
            .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))??;
        if dry {
            return Ok(preview_json(&plan));
        }
        if let Some(m) = &plan.conflict {
            return Err((StatusCode::CONFLICT, format!("{m}，未做任何變更")));
        }
        // 改名不該改變修改時間：先記下所有受影響資料夾的時間，改完還原
        let snap = snapshot_dir_times(
            std::iter::once(plan.top.clone())
                .chain(plan.dirs.iter().map(|(o, _)| o.clone()))
                .chain(plan.files.iter().filter(|f| f.from != f.to).filter_map(|f| f.from.parent().map(|p| p.to_path_buf()))),
        );
        let renames: std::collections::HashMap<PathBuf, std::ffi::OsString> =
            plan.dirs.iter().map(|(o, n)| (o.clone(), n.file_name().unwrap_or_default().to_owned())).collect();
        // 先改檔名（此時資料夾還在原路徑），再改資料夾名稱
        let mut nfiles = 0;
        for f in plan.files.iter().filter(|f| f.from != f.to) {
            std::fs::rename(&f.from, &f.to).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            nfiles += 1;
        }
        // 新名稱可能剛好是另一個要改名的舊名稱：先全部改成暫名再改成最終名稱，避免互相覆蓋
        let mut stage = Vec::new();
        for (i, (old, new)) in plan.dirs.iter().enumerate() {
            let tmp = old.with_file_name(format!(".lobj-mask-{}-{i}", std::process::id()));
            std::fs::rename(old, &tmp).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            stage.push((tmp, new.clone()));
        }
        for (tmp, new) in &stage {
            std::fs::rename(tmp, new).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        }
        restore_dir_times(&snap, &renames);
        Ok(format!("{{\"count\":{},\"files\":{nfiles}}}", plan.dirs.len()))
    }
    .await)
}

fn preview_json(plan: &MaskPlan) -> String {
    let rel = |p: &PathBuf| p.strip_prefix(&plan.top).unwrap_or(p).to_string_lossy().into_owned();
    let items: Vec<String> = plan
        .files
        .iter()
        .take(300)
        .map(|f| format!("{{\"from\":{},\"to\":{},\"unmatched\":{},\"leak\":{}}}", json_str(&rel(&f.from)), json_str(&rel(&f.to)), f.unmatched, f.leak))
        .collect();
    format!(
        "{{\"folders\":{},\"changed\":{},\"files\":[{}],\"unmatched\":{},\"leaks\":{},\"conflict\":{}}}",
        plan.dirs.len(),
        plan.files.iter().filter(|f| f.from != f.to).count(),
        items.join(","),
        plan.unmatched,
        plan.files.iter().filter(|f| f.leak).count(),
        plan.conflict.as_deref().map(json_str).unwrap_or_else(|| "null".into())
    )
}

/// 只處理檔名（不動資料夾名稱、不需要密碼）：把規則套在所選資料夾底下的檔案主檔名。
/// body：`{ "path": 資料夾, "rule": {kind, pattern, replacement}, "depth"?: N, "target"?: "files" | "dirs", "dry_run"?: bool }`；
/// `target: "dirs"` 改成處理子資料夾的名稱（整個名稱都算主檔名；由深到淺改名）。
/// `depth` 省略或 0＝底下所有檔案（遞迴）；N ≥ 1＝只處理第 N 層的檔案（1＝直接在所選資料夾裡）。
/// 預覽格式同 `/api/dir-mask`（`folders` 恆為 0、`leaks` 恆為 0）；有衝突就整批不動（409）。回 `{ "files": 改了幾個 }`。
async fn file_rule(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, true, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let dry = body.get("dry_run").and_then(|v| v.as_bool()).unwrap_or(false);
        let depth = body.get("depth").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
        let fm = parse_file_mode(Some(&serde_json::json!({ "mode": "rule", "rule": body.get("rule").cloned().unwrap_or_default() })))?;
        let top = any_dir(&shared, &str_of(&body, "path"))?;
        let dirs_mode = str_of(&body, "target") == "dirs";
        let root = shared.root();
        let plan = tokio::task::spawn_blocking(move || -> Result<MaskPlan, Fail> {
            let mut p = MaskPlan { top: top.clone(), dirs: Vec::new(), files: Vec::new(), unmatched: 0, conflict: None };
            let mut seen = std::collections::HashSet::new();
            let ise = |e: std::io::Error| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
            let mut all = if dirs_mode { dirs_under(&top).map_err(ise)? } else { files_under(&top).map_err(ise)? };
            // 資料夾由深到淺改名（子資料夾先改，父資料夾的路徑才不會失效）
            all.sort_by(|a, b| if dirs_mode { b.components().count().cmp(&a.components().count()).then(a.cmp(b)) } else { a.cmp(b) });
            for f in all {
                let comps = f.strip_prefix(&top).map(|r| r.components().count()).unwrap_or(0);
                if depth > 0 && comps != depth {
                    continue;
                }
                let fname = f.file_name().unwrap_or_default().to_string_lossy().into_owned();
                if dirs_mode && root.starts_with(&f) {
                    continue; // 根資料夾在裡面，不能改名
                }
                let (nf, matched) = apply_rule(&fname, &fm, dirs_mode);
                if nf.is_empty() || !valid_dir_name(&nf) {
                    return Err(bad(format!("{fname}: 換名後名稱不合法（空白或太長）")));
                }
                let to = f.with_file_name(&nf);
                if p.conflict.is_none() && (!seen.insert(to.clone()) || (to != f && to.exists())) {
                    p.conflict = Some(format!("檔名衝突：{nf}"));
                }
                if !matched {
                    p.unmatched += 1;
                }
                if nf != fname || !matched {
                    p.files.push(FileOp { from: f, to, unmatched: !matched, leak: false });
                }
            }
            Ok(p)
        })
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))??;
        if dry {
            return Ok(preview_json(&plan));
        }
        if let Some(m) = &plan.conflict {
            return Err((StatusCode::CONFLICT, format!("{m}，未做任何變更")));
        }
        let snap = snapshot_dir_times(
            std::iter::once(plan.top.clone()).chain(plan.files.iter().filter(|f| f.from != f.to).flat_map(|f| {
                let parent = f.from.parent().map(|p| p.to_path_buf());
                // 改資料夾名時，被改名的資料夾本身也記下來
                parent.into_iter().chain(dirs_mode.then(|| f.from.clone()))
            })),
        );
        let renames: std::collections::HashMap<PathBuf, std::ffi::OsString> = if dirs_mode {
            plan.files.iter().filter(|f| f.from != f.to).map(|f| (f.from.clone(), f.to.file_name().unwrap_or_default().to_owned())).collect()
        } else {
            Default::default()
        };
        let mut n = 0;
        for f in plan.files.iter().filter(|f| f.from != f.to) {
            std::fs::rename(&f.from, &f.to).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            n += 1;
        }
        restore_dir_times(&snap, &renames);
        Ok(format!("{{\"files\":{n}}}"))
    }
    .await)
}

fn json_str(s: &str) -> String {
    serde_json::Value::String(s.to_owned()).to_string()
}

enum FileMode {
    None,
    Encode,
    Replace(regex::Regex, String),
    Keep(regex::Regex),
}

fn parse_file_mode(v: Option<&serde_json::Value>) -> Result<FileMode, Fail> {
    let Some(v) = v else { return Ok(FileMode::None) };
    match v.get("mode").and_then(|m| m.as_str()).unwrap_or("none") {
        "none" => Ok(FileMode::None),
        "encode" => Ok(FileMode::Encode),
        "rule" => {
            let r = v.get("rule").ok_or_else(|| bad("缺少規則"))?;
            let pat = r.get("pattern").and_then(|x| x.as_str()).unwrap_or("");
            if pat.is_empty() {
                return Err(bad("規則的 regex 不可為空"));
            }
            let re = regex::RegexBuilder::new(pat).case_insensitive(true).build().map_err(|e| bad(format!("regex 錯誤：{e}")))?;
            match r.get("kind").and_then(|x| x.as_str()).unwrap_or("") {
                "replace" => Ok(FileMode::Replace(re, r.get("replacement").and_then(|x| x.as_str()).unwrap_or("").to_owned())),
                "keep" => Ok(FileMode::Keep(re)),
                _ => Err(bad("規則的 kind 只能是 replace 或 keep")),
            }
        }
        _ => Err(bad("files.mode 只能是 none、encode 或 rule")),
    }
}

struct FileOp {
    from: PathBuf,
    to: PathBuf,
    /// 規則模式下完全沒符合
    unmatched: bool,
    /// 處理後檔名仍含原資料夾名稱
    leak: bool,
}

struct MaskPlan {
    top: PathBuf,
    dirs: Vec<(PathBuf, PathBuf)>,
    files: Vec<FileOp>,
    unmatched: usize,
    /// 有衝突時的說明（預覽照常回傳，實際執行回 409）
    conflict: Option<String>,
}

/// 規則套在主檔名（不含副檔名；資料夾名稱整個都算主檔名）；回 `(新檔名, 是否符合)`。
fn apply_rule(fname: &str, fm: &FileMode, is_dir: bool) -> (String, bool) {
    let (stem, ext) = match fname.rfind('.') {
        Some(i) if i > 0 && !is_dir => fname.split_at(i),
        _ => (fname, ""),
    };
    match fm {
        FileMode::Replace(re, rep) => {
            if !re.is_match(stem) {
                return (fname.to_owned(), false);
            }
            (format!("{}{ext}", re.replace_all(stem, rep.as_str())), true)
        }
        FileMode::Keep(re) => match re.find(stem) {
            Some(m) => (format!("{}{ext}", m.as_str()), true),
            None => (fname.to_owned(), false),
        },
        _ => (fname.to_owned(), true),
    }
}

fn mask_plan(top: &std::path::Path, root: &std::path::Path, password: &str, encode: bool, fm: &FileMode) -> Result<MaskPlan, Fail> {
    let ise = |e: std::io::Error| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
    let key = crate::namemask::derive_key(password);
    let mut p = MaskPlan { top: top.to_path_buf(), dirs: Vec::new(), files: Vec::new(), unmatched: 0, conflict: None };
    for d in sub_dirs(top).map_err(ise)? {
        if root.starts_with(&d) {
            return Err(bad("根資料夾在這些資料夾裡面，無法改名"));
        }
        let old = d.file_name().unwrap_or_default().to_string_lossy().into_owned();
        let new = if encode { crate::namemask::encode(&old, &key) } else { crate::namemask::decode(&old, &key).map_err(|m| bad(format!("{old}: {m}")))? };
        if !valid_dir_name(&new) {
            return Err(bad(format!("{old}: 換名後的名稱不合法")));
        }
        let mut seen = std::collections::HashSet::new();
        for f in files_under(&d).map_err(ise)? {
            let fname = f.file_name().unwrap_or_default().to_string_lossy().into_owned();
            let (nf, matched) = match fm {
                FileMode::None => (fname.clone(), true),
                // 只替換資料夾名稱那一段，其餘（upper/lower、step…）保持原樣，才不影響依檔名判斷上下顎
                FileMode::Encode => (fname.replace(&old, &new), true),
                _ if encode => apply_rule(&fname, fm, false),
                _ => (fname.clone(), true), // 規則不可逆，還原時不動檔名
            };
            let unmatched = !matched;
            if unmatched {
                p.unmatched += 1;
            }
            let leak = encode && nf.contains(&old);
            if nf.is_empty() || !valid_dir_name(&nf) {
                return Err(bad(format!("{fname}: 換名後檔名不合法（空白或太長）")));
            }
            let to = f.with_file_name(&nf);
            if p.conflict.is_none() && (!seen.insert(to.clone()) || (to != f && to.exists())) {
                p.conflict = Some(format!("檔名衝突：{old}/{nf}"));
            }
            if nf != fname || unmatched || leak {
                p.files.push(FileOp { from: f, to, unmatched, leak });
            }
        }
        p.dirs.push((d.clone(), d.with_file_name(new)));
    }
    let olds: std::collections::HashSet<&PathBuf> = p.dirs.iter().map(|(o, _)| o).collect();
    let news: std::collections::HashSet<&PathBuf> = p.dirs.iter().map(|(_, n)| n).collect();
    if p.conflict.is_none() && (news.len() != p.dirs.len() || p.dirs.iter().any(|(_, n)| n.exists() && !olds.contains(n))) {
        p.conflict = Some("名稱衝突".into());
    }
    Ok(p)
}

/// `dir` 底下所有子資料夾（遞迴，不含符號連結，不含 `dir` 自己）。
fn dirs_under(dir: &std::path::Path) -> std::io::Result<Vec<PathBuf>> {
    let mut out = Vec::new();
    for e in std::fs::read_dir(dir)?.filter_map(Result::ok) {
        if e.file_type()?.is_dir() {
            out.push(e.path());
            out.extend(dirs_under(&e.path())?);
        }
    }
    Ok(out)
}

/// `dir` 底下所有檔案（遞迴，不含符號連結）。
fn files_under(dir: &std::path::Path) -> std::io::Result<Vec<PathBuf>> {
    let mut out = Vec::new();
    for e in std::fs::read_dir(dir)?.filter_map(Result::ok) {
        let t = e.file_type()?;
        if t.is_dir() {
            out.extend(files_under(&e.path())?);
        } else if t.is_file() {
            out.push(e.path());
        }
    }
    Ok(out)
}

/// rsync 的 `--info=progress2` 輸出形如 `  12,345,678  37%   10.50MB/s    0:00:05`（以 `\r` 更新同一行）。
fn parse_progress(seg: &str) -> Option<(u32, String)> {
    let mut pct = None;
    let mut speed = String::new();
    for tok in seg.split_whitespace() {
        if let Some(n) = tok.strip_suffix('%') {
            pct = n.parse().ok();
        } else if tok.ends_with("/s") {
            speed = tok.to_string();
        }
    }
    pct.map(|p| (p, speed))
}

/// 執行 rsync 並把進度寫進 `tx`。`tx` 送不出去（前端中斷）就直接返回，`kill_on_drop` 會殺掉 rsync。
async fn rsync_run(mut cmd: Command, tx: &LineTx) -> Result<(), String> {
    use tokio::io::AsyncReadExt;
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
    let mut child = cmd.spawn().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound { "找不到 rsync，請先安裝並放進 PATH".to_string() } else { e.to_string() }
    })?;
    let mut stderr = child.stderr.take().ok_or("無法讀取 rsync 輸出")?;
    let err_task = tokio::spawn(async move {
        let mut v = Vec::new();
        let mut buf = [0u8; 4096];
        while let Ok(n) = stderr.read(&mut buf).await {
            if n == 0 || v.len() > 64 * 1024 {
                break;
            }
            v.extend_from_slice(&buf[..n]);
        }
        v
    });
    let mut stdout = child.stdout.take().ok_or("無法讀取 rsync 輸出")?;
    let (mut buf, mut acc, mut last) = ([0u8; 4096], String::new(), None);
    loop {
        let n = stdout.read(&mut buf).await.map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        acc.push_str(&String::from_utf8_lossy(&buf[..n]));
        // 以 \r / \n 切段，最後一段可能還沒寫完，留到下次
        while let Some(i) = acc.find(['\r', '\n']) {
            let seg: String = acc.drain(..=i).collect();
            if let Some((p, speed)) = parse_progress(&seg) {
                if last != Some(p) {
                    last = Some(p);
                    let l = format!("{{\"progress\":{p},\"speed\":{}}}", json_string(&speed));
                    if tx.send(line(l)).await.is_err() {
                        return Err("連線已中斷".into());
                    }
                }
            }
        }
    }
    let status = child.wait().await.map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err(tail(&err_task.await.unwrap_or_default()))
    }
}

/// 同步成功前的檢查失敗回一般 HTTP 錯誤；開始傳輸後回 NDJSON：`{"progress":0-100,"speed":".."}`…，最後 `{"done":{"dest"}}` 或 `{"error":".."}`。
async fn zip_sync(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    let prep = (|| -> Result<(String, String, PathBuf, Option<String>), Fail> {
        guard(&shared, &headers)?;
        Ok((host_of(&body)?, dir_of(&body, "dir")?, real_zip(&shared, &str_of(&body, "path"))?, pass_of(&body)))
    })();
    let (host, dir, zip, pass) = match prep {
        Ok(p) => p,
        Err((c, m)) => return (c, m).into_response(),
    };
    let name = zip.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let dest = format!("{host}:{}", if dir.is_empty() { String::new() } else { format!("{}/", dir.trim_end_matches('/')) });
    if body.get("background").and_then(|v| v.as_bool()).unwrap_or(false) {
        return respond(start_bg(&zip, &dest, &name, pass.as_deref()).await);
    }
    let mut cmd = Command::new("rsync");
    // -s：遠端路徑不經遠端 shell 解析（空白、特殊字元安全）
    cmd.args(["-a", "-s", "--partial", "--info=progress2", "-e", &format!("ssh {}", ssh_opts(pass.as_deref())), "--"]).arg(&zip).arg(&dest);
    apply_pass(&mut cmd, pass.as_deref());
    let (tx, rx) = tokio::sync::mpsc::channel(16);
    tokio::spawn(async move {
        let res = match tokio::time::timeout(Duration::from_secs(6 * 3600), rsync_run(cmd, &tx)).await {
            Ok(r) => r,
            Err(_) => Err("rsync 逾時".into()),
        };
        let last = match res {
            Ok(()) => format!("{{\"done\":{{\"dest\":{}}}}}", json_string(&format!("{dest}{name}"))),
            Err(e) => format!("{{\"error\":{}}}", json_string(&e)),
        };
        tx.send(line(last)).await.ok();
    });
    ndjson_response(rx)
}

async fn zip_delete(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        guard(&shared, &headers)?;
        let zip = real_zip(&shared, &str_of(&body, "path"))?;
        std::fs::remove_file(&zip).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        Ok("{}".to_string())
    }
    .await)
}


/// 刪除磁碟上的單一檔案（長按選單的「刪除檔案」）。body：`{ "path": 相對 --dir 的檔案 }`。
/// 不能刪資料夾、不能刪 zip 內的檔案（zip 請用 zip 的刪除）。
async fn file_delete(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        guard(&shared, &headers)?;
        let input = str_of(&body, "path");
        let r = resolve_ex(&shared.root(), &input, &AtomicBool::new(false), shared.local_only()).map_err(|(c, m)| (c, m.to_string()))?;
        if r.in_zip || !r.real.is_file() {
            return Err(bad("只能刪除磁碟上的檔案"));
        }
        std::fs::remove_file(&r.real).map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        Ok("{}".to_string())
    }
    .await)
}

// ---------------------------------------------------------------------------------------------
// 背景執行（tmux）
// ---------------------------------------------------------------------------------------------

fn jobs_dir() -> Option<PathBuf> {
    dirs::data_local_dir().map(|d| d.join("lobj-view").join("sync-jobs"))
}

/// 工作 id 只允許數字（毫秒時間戳），同時也是資料夾名與 tmux session 名（`lobj-sync-<id>`）的一部分。
fn valid_job_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 20 && id.chars().all(|c| c.is_ascii_digit())
}

fn session_of(id: &str) -> String {
    format!("lobj-sync-{id}")
}

async fn tmux_available() -> bool {
    let mut cmd = Command::new("tmux");
    cmd.arg("-V");
    run(cmd, Duration::from_secs(5), "tmux").await.is_ok_and(|o| o.status.success())
}

/// 在 detached tmux session 裡執行 rsync。回傳 `{ id, session }`。
async fn start_bg(zip: &std::path::Path, dest: &str, name: &str, pass: Option<&str>) -> Result<String, Fail> {
    if cfg!(not(unix)) {
        return Err((StatusCode::NOT_IMPLEMENTED, "背景執行（tmux）只支援 Linux / macOS".into()));
    }
    if !tmux_available().await {
        return Err((StatusCode::NOT_IMPLEMENTED, "找不到 tmux，請先安裝（或取消勾選「背景執行」）".into()));
    }
    let io = |e: std::io::Error| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
    let id = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0).to_string();
    let dir = jobs_dir().ok_or((StatusCode::INTERNAL_SERVER_ERROR, "找不到資料夾可存放工作紀錄".to_string()))?.join(&id);
    std::fs::create_dir_all(&dir).map_err(io)?;
    let write = |file: &str, text: &str, mode: u32| -> std::io::Result<()> {
        use std::io::Write;
        let mut o = std::fs::OpenOptions::new();
        o.write(true).create_new(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut o, mode);
        let _ = mode;
        o.open(dir.join(file))?.write_all(text.as_bytes())
    };
    let q = |p: &std::path::Path| sh_quote(&p.to_string_lossy());
    let mut script = format!("#!/bin/sh\ncd {}\n", q(&dir));
    if let Ok(sock) = std::env::var("SSH_AUTH_SOCK") {
        script += &format!("export SSH_AUTH_SOCK={}\n", sh_quote(&sock));
    }
    if let Some(p) = pass {
        write("pass", &format!("{p}\n"), 0o600).map_err(io)?;
        write("askpass.sh", &format!("#!/bin/sh\ncat {}\n", q(&dir.join("pass"))), 0o700).map_err(io)?;
        script += &format!("export SSH_ASKPASS={} SSH_ASKPASS_REQUIRE=force\n", q(&dir.join("askpass.sh")));
    }
    // tee：tmux 畫面看得到 rsync 輸出（可 attach），同時存成 log 給 UI 解析；退出碼先寫 rc 再改名 status（避免讀到寫一半的檔）
    script += &format!(
        "{{ rsync -a -s --partial --info=progress2 -e {} -- {} {}; echo $? > rc; }} 2>&1 | tee log\nmv rc status\nrm -f pass askpass.sh\n",
        sh_quote(&format!("ssh {}", ssh_opts(pass))),
        q(zip),
        sh_quote(dest)
    );
    write("run.sh", &script, 0o700).map_err(io)?;
    let meta = serde_json::json!({ "zip": zip.to_string_lossy(), "dest": format!("{dest}{name}"), "started": id });
    write("job.json", &meta.to_string(), 0o600).map_err(io)?;

    let mut cmd = Command::new("tmux");
    cmd.args(["new-session", "-d", "-s", &session_of(&id), &format!("sh {}", q(&dir.join("run.sh")))]);
    match run(cmd, Duration::from_secs(10), "tmux").await {
        Ok(o) if o.status.success() => Ok(format!("{{\"id\":\"{id}\",\"session\":{}}}", json_string(&session_of(&id)))),
        Ok(o) => {
            std::fs::remove_dir_all(&dir).ok();
            Err((StatusCode::BAD_GATEWAY, tail(&o.stderr)))
        }
        Err(e) => {
            std::fs::remove_dir_all(&dir).ok();
            Err(e)
        }
    }
}

/// log 最後幾段中，把 rsync 的進度行（`37%`）去掉，剩下的當錯誤訊息。
fn log_error(log: &[u8]) -> String {
    let s = String::from_utf8_lossy(log);
    let lines: Vec<&str> = s.split(['\r', '\n']).filter(|l| !l.trim().is_empty() && parse_progress(l).is_none()).collect();
    lines[lines.len().saturating_sub(5)..].join("\n")
}

fn read_tail(path: &std::path::Path, max: u64) -> Vec<u8> {
    use std::io::{Read, Seek, SeekFrom};
    let Ok(mut f) = std::fs::File::open(path) else { return Vec::new() };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    f.seek(SeekFrom::Start(len.saturating_sub(max))).ok();
    let mut v = Vec::new();
    f.read_to_end(&mut v).ok();
    v
}

async fn session_alive(id: &str) -> bool {
    let mut cmd = Command::new("tmux");
    cmd.args(["has-session", "-t", &format!("={}", session_of(id))]);
    run(cmd, Duration::from_secs(5), "tmux").await.is_ok_and(|o| o.status.success())
}

/// 工作結束或中止後不再需要密碼：刪掉暫存的 pass / askpass.sh。
fn drop_secrets(dir: &std::path::Path) {
    std::fs::remove_file(dir.join("pass")).ok();
    std::fs::remove_file(dir.join("askpass.sh")).ok();
}

async fn sync_jobs(State(shared): State<Arc<Shared>>, headers: HeaderMap) -> Response {
    respond(async {
        crate::assoc::guard_with(&shared, &headers, false, REMOTE_MSG).map_err(|(c, m)| (c, m.to_string()))?;
        let tmux = tmux_available().await;
        let mut jobs = Vec::new();
        let Some(root) = jobs_dir() else { return Ok("{\"tmux\":false,\"jobs\":[]}".to_string()) };
        let mut ids: Vec<String> =
            std::fs::read_dir(&root).map(|rd| rd.filter_map(Result::ok).map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default();
        ids.retain(|i| valid_job_id(i));
        ids.sort_by(|a, b| b.cmp(a)); // 新的在前
        let week_ms = 7u128 * 24 * 3600 * 1000;
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        for id in ids {
            let dir = root.join(&id);
            let meta: serde_json::Value = std::fs::read_to_string(dir.join("job.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
            let status = std::fs::read_to_string(dir.join("status")).ok().map(|t| t.trim().to_string());
            let log = read_tail(&dir.join("log"), 8192);
            let (state, error) = match status.as_deref() {
                Some("0") => ("done", String::new()),
                Some("stopped") => ("stopped", String::new()),
                Some(_) => ("failed", log_error(&log)),
                None if tmux && session_alive(&id).await => ("running", String::new()),
                None => {
                    drop_secrets(&dir);
                    ("stopped", String::new()) // session 不見了又沒有 status：被手動結束或機器重開
                }
            };
            // 超過 7 天的已結束工作順手清掉
            if state != "running" && id.parse::<u128>().is_ok_and(|t| now.saturating_sub(t) > week_ms) {
                std::fs::remove_dir_all(&dir).ok();
                continue;
            }
            let (pct, speed) = if state == "done" {
                (100, String::new())
            } else {
                String::from_utf8_lossy(&log).split(['\r', '\n']).rev().find_map(parse_progress).unwrap_or((0, String::new()))
            };
            jobs.push(serde_json::json!({
                "id": id, "session": session_of(&id), "zip": meta["zip"], "dest": meta["dest"],
                "state": state, "progress": pct, "speed": speed, "error": error,
            }));
        }
        Ok(serde_json::json!({ "tmux": tmux, "jobs": jobs }).to_string())
    }
    .await)
}

async fn sync_job_stop(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        guard(&shared, &headers)?;
        let id = str_of(&body, "id");
        if !valid_job_id(&id) {
            return Err(bad("工作 id 不正確"));
        }
        let mut cmd = Command::new("tmux");
        cmd.args(["kill-session", "-t", &format!("={}", session_of(&id))]);
        run(cmd, Duration::from_secs(10), "tmux").await?; // session 已經不在也無妨，結果不檢查
        if let Some(dir) = jobs_dir().map(|d| d.join(&id)) {
            drop_secrets(&dir);
            if !dir.join("status").exists() {
                std::fs::write(dir.join("status"), "stopped").ok();
            }
        }
        Ok("{}".to_string())
    }
    .await)
}

/// 清除已結束的工作紀錄（`id` 省略＝全部）。執行中的（沒有 status 檔且 tmux session 還在）一律保留。
async fn sync_job_clear(State(shared): State<Arc<Shared>>, headers: HeaderMap, Json(body): Json<serde_json::Value>) -> Response {
    respond(async {
        guard(&shared, &headers)?;
        let Some(root) = jobs_dir() else { return Ok("{\"removed\":0}".to_string()) };
        let one = str_of(&body, "id");
        let ids: Vec<String> = if one.is_empty() {
            std::fs::read_dir(&root).map(|rd| rd.filter_map(Result::ok).map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default()
        } else if valid_job_id(&one) {
            vec![one]
        } else {
            return Err(bad("工作 id 不正確"));
        };
        let mut removed = 0;
        for id in ids.into_iter().filter(|i| valid_job_id(i)) {
            let dir = root.join(&id);
            if !dir.join("status").exists() && session_alive(&id).await {
                continue;
            }
            drop_secrets(&dir);
            if std::fs::remove_dir_all(&dir).is_ok() {
                removed += 1;
            }
        }
        Ok(format!("{{\"removed\":{removed}}}"))
    }
    .await)
}
