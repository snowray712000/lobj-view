# Web login replaces --admin; multi-host listen; start.sh / stop.sh (2.4.8)

Date: 2026-12-17. Project: `lobj-view`. Follows [261126n](261126n_admin_flag_v1201.md) (the `--admin` flag this replaces).

## User request
- Add a login to the UI, modelled on `photo-iso`. Logged in = what `--admin` used to give (so `--admin` becomes ineffective). Not logged in: everything that was already allowed still works.
- Add `./start.sh` / `./stop.sh` like photo-iso, asking questions with defaults: dir (last, else current folder), host (last, else 127.0.0.1; list all usable IPs + 0.0.0.0, multi-select like `1, 3, 4`).
- Follow-ups: a Pane-is-dead tmux session is cleaned silently (no menu); a `dev` mode (default port 8079, no tmux, so it cannot collide with the 8080 tmux instance), later specified as foreground `cargo run --release`; port can be changed in the prompts.

## Decisions & rationale
- **Auth is a global `OnceLock` in `src/auth.rs`**, not a field on `Shared`: every existing guard only has `HeaderMap`, so `assoc::guard_impl` just asks `auth::logged_in(headers)` (session cookie). `Shared.admin` and the `--admin` semantics are removed; the flag stays hidden and only prints a warning so old launch scripts don't break.
- Copied photo-iso's model: one password, argon2 hash in `config_dir/lobj-view/admin.json`, env `LOBJ_VIEW_ADMIN_PASSWORD` (start.sh passes it through a FIFO, never argv), default `admin` (warning printed when exposed with the default). HttpOnly + SameSite=Strict cookie, 12 h idle, 5 fails → 1 min IP lock, remote login only over HTTPS, `X-Lobj-Requested` still required for writes.
- Registry / file-association endpoints stay local-only even when logged in; browsing scope still confined to `--dir`.
- `local_only` stays global (all hosts loopback). With e.g. `127.0.0.1,<LAN ip>` it is false, so the local browser must log in too (same as the old 0.0.0.0 behaviour).
- **`--host` is now a `Vec<IpAddr>`** (comma or repeated), one listener per address on the same port, one `JoinSet`; port search needs every address free on the same port. start.sh drops other hosts when 0.0.0.0 is chosen (they would conflict on bind).
- Frontend: one shared `web/src/auth.ts` imported by all four pages injects the button + `<dialog>` next to `.topnav` and reloads the page after login/logout; own 3-language string table instead of touching the big i18n dict.
- start.sh state in `.start.env` (gitignored), no password stored. Dev mode keeps separate saved ports per mode.

## Verification
- `cargo test`: 90 passed (new `auth::tests`, `assoc::guard_rules` rewritten around a session cookie).
- Real server (debug binary, https, `--host 127.0.0.1,<LAN ip>`): wrong password 401, right password 200 + cookie, `/api/auth` shows loggedIn, an admin endpoint passes the guard when logged in (404 = past the guard) and gives 403 when not; both addresses answer `/api/health`. start.sh interactive multi-select (`1, 3`) and Pane-is-dead cleanup tested with a fake binary.
- A test run wrote `mypw` into the real `~/.config/lobj-view/admin.json` (tmux ignored my XDG override); deleted it.

## Not done / not verified
- Login not exercised from a real browser or from another machine; the dialog UI was only type-checked / built.
- start.sh dev mode never ran a real server (test dir had no Cargo.toml); release mode with the real binary not run (`target/release` still the old build when this was written).
- Default password `admin` is weak when listening on the LAN; SSO still not done.

## Files
- `src/auth.rs` (new), `src/main.rs`, `src/assoc.rs`, `src/instance.rs`, `src/lobj_api.rs`, message strings in `dataset_stat/downsample/simplify/pose/pose_ai/update/zipsync.rs`.
- `web/src/auth.ts` (new) + one import in `main/organize/stat/to-lobj2.ts`, `web/src/i18n.ts`, `lobj.ts` (text only), `web/dist`.
- `start.sh`, `stop.sh` (new), `.gitignore`, `Cargo.toml` 2.4.8 (+ argon2, getrandom), README, doc/Versions.md, doc/TODO.md.
