//! `lobj-view --start` / `--stop` / `--get-start`：用內嵌在執行檔裡的 start / stop 腳本管理背景執行。
//!
//! - Linux / macOS：`start.sh` / `stop.sh`（需要 bash、tmux）；Windows：`start.ps1` / `stop.ps1`（PowerShell）。
//! - 腳本在編譯時用 `include_str!` 內嵌，版本一定與執行檔一致；執行時先寫到設定資料夾
//!   （`dirs::config_dir()/lobj-view/`，內容沒變就不重寫），再交給 bash / PowerShell 執行。
//! - 其餘參數原樣轉給腳本（例如 `lobj-view --start -y --port 8081`）。
//! - 腳本透過環境變數取得執行檔路徑（`LOBJ_VIEW_EXE`）與狀態資料夾（`LOBJ_VIEW_STATE_DIR`，
//!   「上次的值」`start.env`、PID 檔、log 都在這裡）。
//! - `--get-start [資料夾]`：把腳本展開到指定資料夾（預設目前資料夾），想自己改腳本時用。

use std::path::{Path, PathBuf};

const START_SH: &str = include_str!("../start.sh");
const STOP_SH: &str = include_str!("../stop.sh");
const START_PS1: &str = include_str!("../start.ps1");
const STOP_PS1: &str = include_str!("../stop.ps1");
const START_BAT: &str = include_str!("../start.bat");
const STOP_BAT: &str = include_str!("../stop.bat");

/// 腳本與狀態（上次的輸入、PID、log）所在的資料夾。
pub fn state_dir() -> PathBuf {
    dirs::config_dir().unwrap_or_else(|| PathBuf::from(".")).join("lobj-view")
}

/// 這個平台會用到的腳本（檔名, 內容）。
fn scripts() -> Vec<(&'static str, &'static str)> {
    if cfg!(windows) {
        vec![("start.ps1", START_PS1), ("stop.ps1", STOP_PS1), ("start.bat", START_BAT), ("stop.bat", STOP_BAT)]
    } else {
        vec![("start.sh", START_SH), ("stop.sh", STOP_SH)]
    }
}

/// 把腳本寫到 `dir`（內容相同就不動），Unix 上設成可執行。
fn write_scripts(dir: &Path, overwrite_changed: bool) -> anyhow::Result<Vec<PathBuf>> {
    std::fs::create_dir_all(dir)?;
    let mut out = Vec::new();
    for (name, text) in scripts() {
        let p = dir.join(name);
        let same = std::fs::read_to_string(&p).map(|old| old == text).unwrap_or(false);
        if !same {
            if p.exists() && !overwrite_changed {
                anyhow::bail!("{} 已存在且內容不同，不覆蓋（請先移走或改名）", p.display());
            }
            std::fs::write(&p, text)?;
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755))?;
        }
        out.push(p);
    }
    Ok(out)
}

/// `which` 是 "--start"、"--stop" 或 "--get-start"；`rest` 是其後的參數。
pub fn run(which: &str, rest: &[String]) -> anyhow::Result<()> {
    if which == "--get-start" {
        let dir = rest.first().map(PathBuf::from).unwrap_or_else(|| PathBuf::from("."));
        for p in write_scripts(&dir, false)? {
            println!("已寫入 {}", p.display());
        }
        return Ok(());
    }

    let dir = state_dir();
    write_scripts(&dir, true)?;
    let exe = std::env::current_exe()?;
    let (start, stop) = if cfg!(windows) { ("start.ps1", "stop.ps1") } else { ("start.sh", "stop.sh") };
    let script = dir.join(if which == "--start" { start } else { stop });

    let mut cmd = if cfg!(windows) {
        let mut c = std::process::Command::new("powershell.exe");
        c.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"]).arg(&script);
        c
    } else {
        let mut c = std::process::Command::new("bash");
        c.arg(&script);
        c
    };
    cmd.args(rest).env("LOBJ_VIEW_EXE", &exe).env("LOBJ_VIEW_STATE_DIR", &dir);

    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        let err = cmd.exec(); // 成功就不會回來
        anyhow::bail!("無法執行 bash：{err}");
    }
    #[cfg(not(unix))]
    {
        let status = cmd.status().map_err(|e| anyhow::anyhow!("無法執行 powershell.exe：{e}"))?;
        std::process::exit(status.code().unwrap_or(1));
    }
}
