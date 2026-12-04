# 新專案起手式：「Rust 單一執行檔 + 內嵌網頁前端」架構

從 lobj-view 抽出來的通用架構。換個專案只要把 `<name>`、`<owner>`、API 換掉，其餘幾乎照抄。
適用：想做一個「裝了就能用、有畫面、可跨平台、可自己更新」的小工具（本機工具、區網工具、內部工具）。

## 一句話版本（對別人介紹時）

- 後端用 **Rust**（axum），前端用 **HTML + TypeScript + CSS**（Vite 建置），以 **rust-embed** 嵌進同一個執行檔。
- 用 **GitHub Actions cross-compile**，五個平台的預編譯檔發佈在 GitHub Release。
- 第一次安裝：Ubuntu / 有 cargo 的人用 **`cargo binstall`**；Windows 沒有 cargo 的人直接從 Release 下載（有畫面，不用先裝任何東西）。
- 之後更新：畫面上的「檢查更新」直接去 GitHub Release 抓新版、換掉自己、重啟。
- 需要 HTTPS（WebGPU 等 secure context API，非 localhost 時才有）：`trust --install` 與 `/trust` 頁面。

## 整體架構

```
<name>/
├─ Cargo.toml                 # 版本號唯一來源 + binstall 設定
├─ build.rs                   # 把 target 傳給程式（更新用）、Windows 嵌入圖示
├─ src/
│  ├─ main.rs                 # clap 參數 + 子命令、axum router、rust-embed 靜態檔
│  ├─ update.rs               # 線上更新（查 Release → 下載 → 驗證 → 換檔 → 重啟）
│  ├─ tls.rs                  # 本機 CA + 伺服器憑證、trust 子命令
│  └─ <feature>_api.rs        # 你自己的 API（每個功能一個 router，merge 進來）
├─ web/
│  ├─ package.json            # vite + typescript
│  ├─ vite.config.ts          # dev 時 /api 代理到 Rust
│  ├─ index.html
│  ├─ src/                    # main.ts、style.css、i18n.ts …
│  └─ dist/                   # ★ build 結果，要提交進 git（見下）
├─ assets/<name>.ico|png      # 圖示
├─ doc/Versions.md            # 版本紀錄（同時被 include_str! 嵌進程式，網頁可顯示）
├─ doc/github-cross-compile.md
├─ .github/workflows/release.yml
└─ README.md
```

## 1. Rust 後端 + 前端用 rust-embed 合成單一執行檔

```rust
#[derive(RustEmbed)]
#[folder = "web/dist/"]
#[allow_missing = true]      // 還沒 build 前端也能編譯
struct Assets;

let app = Router::new()
    .route("/api/health", get(|| async { "ok" }))
    .route("/api/version", get(|| async { env!("CARGO_PKG_VERSION") }))
    .route("/api/versions", get(|| async { include_str!("../doc/Versions.md") }))
    .merge(my_feature::router(shared.clone()))
    .fallback(static_handler);   // 其他路徑一律從 Assets 取檔（index.html、js、css）
```

- debug build 時 rust-embed 直接讀磁碟（改前端不必重編 Rust）；release 才真的嵌進去。
- **`web/dist` 要提交進 git**：這樣 CI 與 `cargo install` 的安裝端都不需要 Node.js。代價是「改了前端要先 `npm run build` 再 commit」。
- `Cargo.toml` 的 `include = [...]` 要列入 `web/dist/**`，否則 `cargo package` 會漏掉。
- port 被佔用就往上找（`PORT_SEARCH_RANGE`），都不行再讓 OS 分配，並把實際網址印出來。
- 預設只聽 `127.0.0.1`；`--host 0.0.0.0` 才對區網開放（並自動切成 HTTPS）。

### 前端開發流程

```bash
cargo run                      # 後端
cd web && npm run dev          # Vite（HMR），/api 由 vite.config.ts 代理給後端
cd web && npm run build        # 發佈前：tsc --noEmit && vite build → web/dist
```

`vite.config.ts` 重點：`server.proxy: { '/api': 'http://127.0.0.1:8080' }`、`build.target: 'esnext'`（要用 top-level await 時）。
`package.json` 的 build 用 `tsc --noEmit && vite build`，型別錯誤就不會產出。

## 2. Cargo.toml：版本號與 binstall

```toml
[package]
name = "<name>"
version = "0.1.0"
edition = "2024"
repository = "https://github.com/<owner>/<name>"
include = ["src/**", "build.rs", "assets/<name>.ico", "web/dist/**", "Cargo.toml", "README.md", "doc/Versions.md"]

[package.metadata.binstall]
pkg-url = "{ repo }/releases/download/v{ version }/{ name }-v{ version }-{ target }.{ archive-format }"
bin-dir = "{ name }-v{ version }-{ target }/{ bin }{ binary-ext }"
pkg-fmt = "tgz"

[package.metadata.binstall.overrides.x86_64-pc-windows-msvc]
pkg-fmt = "zip"

[target."cfg(windows)".build-dependencies]
winresource = "0.1"
```

常用依賴：`axum`、`tokio`、`clap`（derive）、`rust-embed`、`anyhow`、`serde_json`、`mime_guess`、`open`（開瀏覽器）、`dirs`。
更新用：`ureq`、`self-replace`、`sha2`、`zip`、`tar`、`flate2`。HTTPS 用：`rcgen`、`rustls`（`ring`）、`axum-server`（`tls-rustls-ring`）、`local-ip-address`。

> **命名規則是三處共用的契約**：`release.yml` 打包檔名、`Cargo.toml` 的 binstall `pkg-url`、`update.rs` 找 asset 的比對，三者必須一致。改一處就要同步改另外兩處。

## 3. build.rs

```rust
fn main() {
    println!("cargo:rerun-if-changed=assets/<name>.ico");
    // 讓程式知道自己是哪個 target，線上更新才知道下載哪個檔
    println!("cargo:rustc-env=APP_TARGET={}", std::env::var("TARGET").unwrap_or_default());
    #[cfg(windows)]
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("assets/<name>.ico");
        if let Err(e) = res.compile() {
            println!("cargo:warning=無法嵌入圖示: {e}"); // 沒有 rc.exe 不要讓建置失敗
        }
    }
}
```

## 4. GitHub Actions cross-compile + Release

`.github/workflows/release.yml`（直接複製 lobj-view 的，改檔名中的 `lobj-view`）：

| 目標 | 方式 | 壓縮檔 |
|---|---|---|
| `x86_64-unknown-linux-musl` | `cross`（Docker 內含 C 編譯器，`ring` 需要） | `.tar.gz` |
| `aarch64-unknown-linux-musl` | `cross` | `.tar.gz` |
| `x86_64-pc-windows-msvc` | windows-latest 原生 | `.zip` |
| `x86_64-apple-darwin` / `aarch64-apple-darwin` | macos-latest 原生 | `.tar.gz` |

- 觸發：推 `v*` tag 才建置並發佈；`workflow_dispatch` 手動觸發只建置不發佈（拿來試 CI）。
- Linux 選 **musl**：靜態連結，不依賴系統 glibc 版本，到哪都能跑。
- 套件結構：`<name>-v<版本>-<target>/` 資料夾，裡面放執行檔與 README。
- 發佈 job：`actions/download-artifact` → `softprops/action-gh-release`（`generate_release_notes: true`）。
- 需要 `permissions: contents: write`。

### 發版流程

1. 改 `Cargo.toml` 版本、`cargo build`（讓 `Cargo.lock` 更新）、更新 `doc/Versions.md`。
2. 前端有改就先 `npm run build`，**把 `web/dist` 一起 commit**。
3. commit、push，**之後才**打 tag（binstall 讀的是該 tag 當下的 `Cargo.toml`）：
   ```bash
   git tag v0.1.1 && git push origin v0.1.1
   ```
4. tag 一定是 `v` + `Cargo.toml` 版本。要重發同一版：先刪遠端 tag 與 GitHub 上的 Release 再重推。

版本號慣例（可選）：第 2 碼奇數 = 發佈、偶數 = 開發中，介面預設只顯示「概要」。

## 5. 第一次安裝（三條路）

| 使用者 | 做法 |
|---|---|
| Ubuntu / 已有 Rust | `cargo binstall <name> --git https://github.com/<owner>/<name>`（下載預編譯檔，免編譯）。沒有 cargo：用 rustup 裝（不要 `apt install cargo`），再裝 cargo-binstall。 |
| Windows（有畫面，不想裝開發工具） | 到 GitHub Release 下載 `.zip`，解壓縮後直接執行；不需要 cargo、MSVC、管理員權限。 |
| 想從原始碼編 | `cargo install --git https://github.com/<owner>/<name>`（需 C 編譯器；不需 Node.js，因為 `web/dist` 已提交） |

> 因為有 GUI（網頁），Windows 使用者完全不必碰命令列與 Rust 工具鏈 —— 這是這個架構最大的甜蜜點。
> 把 Ubuntu / Windows 的「從零開始裝 rustup + cargo-binstall」各寫成一份短文件放 `doc/`，README 連過去即可。

## 6. 畫面上的「檢查更新」（`update.rs`）

流程：查 GitHub → 下載對應平台檔 → 驗證 → 換掉自己 → 重啟。

1. **查**：`GET https://api.github.com/repos/<owner>/<name>/releases/latest`；結果快取約 10 分鐘（未登入每小時只有 60 次）；403/429、404 給友善訊息。
2. **選檔**：用 `build.rs` 傳進來的 `TARGET` 對映到 Release 檔名（本機自己編的 linux-gnu 也用 musl 版）。
3. **下載驗證**：限制大小上限；比對 `size`；GitHub 有提供 `digest`（sha256）就驗證；換檔前先跑一次 `新檔 --version` 確認可執行且版本正確。
4. **換檔**：`self_replace`（Windows 不能直接覆蓋執行中的 exe，它會處理）。
5. **重啟**：舊程序先放掉 port，再用相同參數啟動新版，以環境變數告訴新程序「沿用同一 port、不要開瀏覽器、等舊程序結束」；Unix 用 `exec`（pid 不變、Ctrl+C 照常），Windows 啟動子程序後舊程序結束。網頁偵測到伺服器回來就自動重新整理。
6. **安全**：網頁觸發的更新預設只允許本機（`--host` 為 loopback）；要在區網開放需明確加 `--allow-remote-update`；會改系統狀態的 POST 一律要自訂標頭（如 `X-<Name>-Requested`）防 CSRF。
7. CLI 也要有：`<name> update --check` / `<name> update`。

## 7. HTTPS：`trust --install` 與 `/trust`

為什麼需要：WebGPU、剪貼簿、相機等 API 只在 **secure context**（`localhost` 或 https）可用。`http://192.168.x.x` 不行。

做法（`tls.rs`）：
- 程式自己產生一個**本機 CA**，再用它簽發伺服器憑證（不是單純自簽）。這樣使用者**只要匯入 CA 一次**，之後 IP 變了、憑證重簽都不必再處理。
- 憑證放使用者資料目錄（`dirs::data_local_dir()/<name>/tls/`）；CA 私鑰不離開本機，只有 `ca.crt` 公開下載。
- 伺服器憑證效期 365 天（Apple 拒絕 >398 天），超過 300 天或 IP / `--san` 名稱變動時自動重簽。
- `--host` 非本機位址時自動啟用 HTTPS（`--http` 可強制關閉，`--cert/--key` 可自備憑證）。

使用者面：
```bash
<name> trust --install        # 產生憑證，並把 CA 匯入「這台機器」的信任清單（Windows / macOS）
<name> --host 0.0.0.0         # 區網開放，自動 https
```
其他裝置：瀏覽器開 `https://<伺服器IP>:<port>/trust`（第一次會警告，選擇繼續）→ 下載 `/ca.crt` → 依系統指示匯入為受信任的根憑證 → **完全重開瀏覽器**。`/trust` 頁面上直接印出各系統（Windows / macOS / Linux / Android / iOS）的步驟。

替代方案：不想匯憑證，就用 `ssh -L 8080:localhost:8080 <伺服器>`，在本機開 `http://localhost:8080`（localhost 本身是 secure context）。

踩過的坑（建議寫進 README「常見坑」）：匯入後要完全重開瀏覽器；macOS 鑰匙圈要選「系統」；Firefox 若勾了「自動信任第三方根憑證」，Windows 憑證庫裡留有同名舊 CA 會讓 `/trust` 打不開；CA 重新產生後所有裝置要重新匯入。

## 8. 其他好用的小設計（可選）

- **單一實例**：`<name> <檔案>` 若已有實例在跑，經 `127.0.0.1` IPC + token 交給它，不經 HTTP（區網上的人無法操控）；`--new` 另起實例。
- **背景取樣的資源統計**：背景執行緒每幾秒取樣，API 只讀快取，不管多少人輪詢都不增加負擔。
- **i18n**：`zh` 當基準字典，其他語言型別為 `Dict`，缺 key 會編譯失敗；靜態 HTML 用 `data-i18n`。
- **Windows 副檔名關聯**：`register` / `unregister` / `status` 子命令，只寫 `HKCU`，不需管理員，並備份原狀以便還原。
- **版本紀錄**：`doc/Versions.md` 用 `include_str!` 嵌進程式，網頁點版本號即可看，不必另外維護。

## 新專案 Checklist

1. [ ] `cargo new <name>`；加上 `[package.metadata.binstall]`、`include`、`repository`。
2. [ ] `web/` 用 Vite + TS 建好，`build` 輸出到 `web/dist`；**`.gitignore` 不要忽略 `web/dist`**（只忽略 `/target`、`/web/node_modules`）。
3. [ ] `main.rs`：clap（`--host`、`--port`、子命令）+ axum + `RustEmbed` fallback；`/api/health`、`/api/version`。
4. [ ] 複製 `update.rs`、`tls.rs`，改 `REPO`、檔名前綴、環境變數名稱；`build.rs` 傳 `TARGET`。
5. [ ] 複製 `release.yml`，改檔名前綴；先用 `workflow_dispatch` 跑一次確認五個平台都能建。
6. [ ] 推 `v0.1.0` tag，確認 Release 出現五個檔；在乾淨的 Ubuntu 試 `cargo binstall`、在 Windows 試下載 zip。
7. [ ] 畫面上驗證「檢查更新」：發 `v0.1.1` 後，舊版能一鍵更新並重啟。
8. [ ] 需要 secure context 時：驗證 `trust --install`、`--host 0.0.0.0`、另一台裝置 `/trust`。
9. [ ] README 寫：安裝三條路、更新、快速開始、HTTPS 區網步驟與常見坑；`doc/` 放各系統從零安裝 rustup + binstall 的短文件。

## 取捨與限制（先講清楚）

- `web/dist` 進版控 → diff 會有 build 產物雜訊，且容易忘記重 build 就發版（可在 CI 加一步檢查 dist 是否最新）。
- Linux 用 musl，若依賴大量 C 函式庫（例如需要動態載入 GPU / 顯示驅動）可能不適合。
- 預設沒有任何驗證；`--host 0.0.0.0` 只適合可信任網路，需要時再自行加 token / 登入。
- Windows 執行檔未簽章，SmartScreen 可能出現警告（有簽章憑證時可在 CI 加簽章步驟）。
