//! 管理者登入。
//!
//! 登入後的權限等同過去的 `--admin`：可以做更新、壓縮、同步、刪除、轉檔等原本只限本機的操作
//! （副檔名關聯仍只限本機，瀏覽範圍也仍限 `--dir`）。沒登入時，原本就能做的事照常能做。
//!
//! - 只有一組管理密碼，只存 argon2 雜湊（`dirs::config_dir()/lobj-view/admin.json`）。
//!   啟動時若有環境變數 [`PASSWORD_ENV`]（`start.sh` 用，不放命令列）就更新雜湊；沒有就沿用；都沒有則用預設密碼 `admin`。
//! - 瀏覽器：`POST /api/login` → session cookie（HttpOnly、SameSite=Strict、閒置逾時）。
//! - 非本機來源登入必須走 HTTPS（否則密碼與 cookie 會明文經過網路）。
//! - 連續失敗 5 次，該 IP 鎖 1 分鐘。
//! - 寫入操作仍要 `X-Lobj-Requested` 標頭（防 CSRF），見 [`crate::assoc::guard_with`]。

use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use anyhow::Context;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::SaltString};
use axum::{
    Json, Router,
    extract::ConnectInfo,
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde_json::{Value, json};

/// start.sh 用這個環境變數把新密碼交給 server（不放命令列，避免出現在 ps）。
pub const PASSWORD_ENV: &str = "LOBJ_VIEW_ADMIN_PASSWORD";
pub const DEFAULT_PASSWORD: &str = "admin";
const COOKIE: &str = "lobj_view_session";
const IDLE_TIMEOUT: Duration = Duration::from_secs(12 * 3600);
const MAX_FAILS: u32 = 5;
const LOCK_TIME: Duration = Duration::from_secs(60);

fn config_path() -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("lobj-view")
        .join("admin.json")
}

pub fn hash_password(pw: &str) -> anyhow::Result<String> {
    let mut salt = [0u8; 16];
    getrandom::fill(&mut salt).map_err(|e| anyhow::anyhow!("無法取得亂數: {e}"))?;
    let salt = SaltString::encode_b64(&salt).map_err(|e| anyhow::anyhow!("{e}"))?;
    Ok(Argon2::default()
        .hash_password(pw.as_bytes(), &salt)
        .map_err(|e| anyhow::anyhow!("雜湊失敗: {e}"))?
        .to_string())
}

pub fn verify_password(hash: &str, pw: &str) -> bool {
    PasswordHash::new(hash).is_ok_and(|h| Argon2::default().verify_password(pw.as_bytes(), &h).is_ok())
}

fn random_token() -> String {
    let mut b = [0u8; 32];
    getrandom::fill(&mut b).expect("無法取得亂數");
    b.iter().map(|x| format!("{x:02x}")).collect()
}

#[derive(Default)]
struct Fail {
    count: u32,
    locked_until: Option<Instant>,
}

struct Auth {
    hash: String,
    is_default: bool,
    https: bool,
    sessions: Mutex<HashMap<String, Instant>>,
    fails: Mutex<HashMap<IpAddr, Fail>>,
}

static AUTH: OnceLock<Auth> = OnceLock::new();

fn save_hash(path: &std::path::Path, hash: &str) -> anyhow::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).with_context(|| format!("無法建立 {}", dir.display()))?;
    }
    let body = serde_json::to_string_pretty(&json!({ "password_hash": hash }))?;
    std::fs::write(path, body).with_context(|| format!("無法寫入 {}", path.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

/// 啟動時呼叫一次。`https`：伺服器是否用 HTTPS（遠端登入的前提）。
pub fn init(https: bool) -> anyhow::Result<()> {
    let path = config_path();
    let hash = if let Some(pw) = std::env::var(PASSWORD_ENV).ok().filter(|s| !s.is_empty()) {
        // 不要讓之後（例如線上更新重啟）的子程序繼承明文
        // SAFETY: 啟動階段，尚未有其他執行緒讀環境變數
        unsafe { std::env::remove_var(PASSWORD_ENV) };
        let h = hash_password(&pw)?;
        save_hash(&path, &h)?;
        println!("已更新管理密碼（雜湊存於 {}）", path.display());
        h
    } else if let Some(h) = std::fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["password_hash"].as_str().map(String::from))
    {
        h
    } else {
        hash_password(DEFAULT_PASSWORD)?
    };
    let is_default = verify_password(&hash, DEFAULT_PASSWORD);
    let _ = AUTH.set(Auth {
        hash,
        is_default,
        https,
        sessions: Mutex::new(HashMap::new()),
        fails: Mutex::new(HashMap::new()),
    });
    Ok(())
}

pub fn is_default_password() -> bool {
    AUTH.get().is_some_and(|a| a.is_default)
}

fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|h| h.to_str().ok())
        .flat_map(|s| s.split(';'))
        .filter_map(|kv| kv.trim().split_once('='))
        .find(|(k, _)| *k == name)
        .map(|(_, v)| v.to_string())
}

/// 這個請求帶的 session cookie 是否為有效的登入（同時刷新閒置計時）。
pub fn logged_in(headers: &HeaderMap) -> bool {
    let Some(a) = AUTH.get() else { return false };
    let Some(tok) = cookie_value(headers, COOKIE) else { return false };
    let mut s = a.sessions.lock().unwrap();
    let now = Instant::now();
    s.retain(|_, t| now.duration_since(*t) < IDLE_TIMEOUT);
    match s.get_mut(&tok) {
        Some(t) => {
            *t = now;
            true
        }
        None => false,
    }
}

fn header_is_local(headers: &HeaderMap) -> bool {
    let host = headers.get(header::HOST).and_then(|h| h.to_str().ok()).unwrap_or("");
    let name = host.rsplit_once(':').map_or(host, |(h, p)| if p.chars().all(|c| c.is_ascii_digit()) { h } else { host });
    matches!(name, "localhost" | "127.0.0.1" | "[::1]")
}

pub fn router() -> Router {
    Router::new()
        .route("/api/auth", get(get_auth))
        .route("/api/login", post(post_login))
        .route("/api/logout", post(post_logout))
}

async fn get_auth(headers: HeaderMap) -> Response {
    let li = logged_in(&headers);
    Json(json!({
        "loggedIn": li,
        "https": AUTH.get().is_some_and(|a| a.https),
        "defaultPassword": li && is_default_password(),
    }))
    .into_response()
}

fn requested(headers: &HeaderMap) -> bool {
    headers.get("x-lobj-requested").and_then(|h| h.to_str().ok()) == Some("1")
}

async fn post_login(ConnectInfo(peer): ConnectInfo<SocketAddr>, headers: HeaderMap, Json(body): Json<Value>) -> Response {
    let Some(a) = AUTH.get() else {
        return (StatusCode::SERVICE_UNAVAILABLE, "尚未初始化").into_response();
    };
    if !requested(&headers) {
        return (StatusCode::FORBIDDEN, "缺少 X-Lobj-Requested 標頭").into_response();
    }
    let ip = peer.ip().to_canonical();
    let local = ip.is_loopback() && header_is_local(&headers);
    if !local && !a.https {
        return (StatusCode::FORBIDDEN, "遠端登入必須使用 HTTPS（目前以 --http 啟動）").into_response();
    }
    {
        let f = a.fails.lock().unwrap();
        if let Some(until) = f.get(&ip).and_then(|f| f.locked_until)
            && until > Instant::now()
        {
            let secs = until.duration_since(Instant::now()).as_secs() + 1;
            return (StatusCode::TOO_MANY_REQUESTS, format!("密碼錯誤次數過多，請 {secs} 秒後再試")).into_response();
        }
    }
    // argon2 很花 CPU，放在 blocking 執行緒
    let pw = body["password"].as_str().unwrap_or("").to_string();
    let ok = tokio::task::spawn_blocking(move || verify_password(&AUTH.get().unwrap().hash, &pw))
        .await
        .unwrap_or(false);
    {
        let mut f = a.fails.lock().unwrap();
        if ok {
            f.remove(&ip);
        } else {
            let e = f.entry(ip).or_default();
            if e.locked_until.is_some_and(|t| t <= Instant::now()) {
                *e = Fail::default();
            }
            e.count += 1;
            if e.count >= MAX_FAILS {
                e.locked_until = Some(Instant::now() + LOCK_TIME);
                e.count = 0;
            }
        }
    }
    if !ok {
        return (StatusCode::UNAUTHORIZED, "密碼錯誤").into_response();
    }
    let tok = random_token();
    a.sessions.lock().unwrap().insert(tok.clone(), Instant::now());
    let secure = if a.https { "; Secure" } else { "" };
    let cookie = format!("{COOKIE}={tok}; Path=/; HttpOnly; SameSite=Strict{secure}");
    let mut resp = Json(json!({ "ok": true })).into_response();
    if let Ok(v) = HeaderValue::from_str(&cookie) {
        resp.headers_mut().insert(header::SET_COOKIE, v);
    }
    resp
}

async fn post_logout(headers: HeaderMap) -> Response {
    if !requested(&headers) {
        return (StatusCode::FORBIDDEN, "缺少 X-Lobj-Requested 標頭").into_response();
    }
    if let (Some(a), Some(tok)) = (AUTH.get(), cookie_value(&headers, COOKIE)) {
        a.sessions.lock().unwrap().remove(&tok);
    }
    let mut resp = Json(json!({ "ok": true })).into_response();
    resp.headers_mut().insert(
        header::SET_COOKIE,
        HeaderValue::from_static("lobj_view_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"),
    );
    resp
}

/// 測試用：建立（或沿用）一個已登入的 session，回傳要放進 `Cookie` 標頭的字串。
#[cfg(test)]
pub fn test_session_cookie() -> String {
    let a = AUTH.get_or_init(|| Auth {
        hash: String::new(),
        is_default: false,
        https: true,
        sessions: Mutex::new(HashMap::new()),
        fails: Mutex::new(HashMap::new()),
    });
    let tok = random_token();
    a.sessions.lock().unwrap().insert(tok.clone(), Instant::now());
    format!("{COOKIE}={tok}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_hash_roundtrip() {
        let h = hash_password("s3cret").unwrap();
        assert!(!h.contains("s3cret"));
        assert!(verify_password(&h, "s3cret"));
        assert!(!verify_password(&h, "wrong"));
    }

    #[test]
    fn cookie_parse() {
        let mut h = HeaderMap::new();
        h.insert(header::COOKIE, "a=1; lobj_view_session=abc; b=2".parse().unwrap());
        assert_eq!(cookie_value(&h, COOKIE).as_deref(), Some("abc"));
        assert_eq!(cookie_value(&h, "zzz"), None);
        assert!(!logged_in(&h));
    }
}
