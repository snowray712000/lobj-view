# Ship start/stop scripts in release packages; embed them as `lobj-view --start` (2.5.2 / 2.5.3)

Date: 2026-12-18. Project: `lobj-view`. Follows [261217b](261217b_login_start_sh_v248.md) (start.sh / stop.sh).

## User request
1. Can the GitHub release packages also carry `start.sh`? 2. Write a Windows version too (.ps1 or .bat?). 3. Push tag v2.5.2 to test packaging. 4. Installed via `cargo binstall` (only the exe lands in `~/.cargo/bin`), so no start.sh: user proposed `lobj-view --get-start` (download from GitHub) + `lobj-view --start`. Agreed to embed the scripts instead; single saved-defaults file, no multi-instance support needed.

## Decisions & rationale
- **Release packages (2.5.2)**: `release.yml` copies `start.sh` / `stop.sh` (chmod +x) into Linux/macOS tar.gz; Windows zip gets `start.ps1` / `stop.ps1` + `start.bat` / `stop.bat`. `start.sh` now prefers `./lobj-view` (same folder) before `target/release/lobj-view`.
- **.ps1 over .bat**: needs hidden password prompt (`Read-Host -AsSecureString`), IP listing (`Get-NetIPAddress`), background process + PID (`Start-Process`/`Stop-Process`). The `.bat` files are only launchers (`-ExecutionPolicy Bypass`, because downloaded .ps1 is often blocked). `$Host` is reserved in PowerShell, so the parameter is `-BindHost`. No tmux on Windows: hidden window, `.<name>.pid`, `<name>.log` / `.err.log`; stop is `Stop-Process -Force` (no graceful Ctrl+C). Files need a UTF-8 BOM (Windows PowerShell 5.1) and `.bat` is ASCII + CRLF.
- **Embedded scripts (2.5.3)**: not a Rust rewrite — `src/launcher.rs` `include_str!`s the scripts, writes them to `config_dir/lobj-view/` (only if changed), then runs bash / `powershell.exe -File`. Script written to a file (not `bash -c` / stdin) so `$0`, `dirname`, interactive `read` and `--help` keep working. Args are forwarded untouched; `--start` / `--stop` / `--get-start` are intercepted in `main()` before clap. Env `LOBJ_VIEW_EXE` (from `current_exe()`) and `LOBJ_VIEW_STATE_DIR` tell the script which binary to run and where state lives.
- **Saved defaults**: `start.env` in the config dir (single copy); falls back to the old `.start.env` (script dir or exe dir) when the new file is missing. Embedded mode forces release mode and refuses `--dev` (needs cargo + sources). `--get-start [dir]` unpacks the scripts (refuses to overwrite changed files).
- Version bumped 2.5.1 → 2.5.2 (tag must match `Cargo.toml`) → 2.5.3 for the embedded launcher.

## Verification
- Release packaging: user pushed v2.5.2 themself (my SSH push failed: publickey); `lobj-view --version` showed 2.5.2 after install. Package contents not inspected by me.
- 2.5.3 on Linux with a scratch `XDG_CONFIG_HOME` and a different session name: `--start -y` (health check ok, `start.env` written), second `--start` reports already running with the right hint, `--stop`, `--get-start`, `--dev` rejected, legacy `.start.env` picked up. `bash -n` on both scripts.

## Not done
- Windows scripts (`start.ps1` / `stop.ps1` / `.bat`) were never run — no PowerShell here. Windows args are PowerShell style (`-y`, `-Port 8081`), not `--port`.
- macOS: `dirs::config_dir()` is `~/Library/Application Support`, while the script's own fallback (file mode) uses `~/.config`; embedded mode is unaffected.
- Release packages still ship the scripts although the embedded version makes them optional.

## Files
`src/launcher.rs` (new), `src/main.rs`, `start.sh`, `stop.sh`, `start.ps1`, `stop.ps1`, `start.bat`, `stop.bat`, `.github/workflows/release.yml`, `README.md`, `doc/Versions.md`, `Cargo.toml` / `Cargo.lock` 2.5.3.
