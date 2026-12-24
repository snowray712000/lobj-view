# ai-log index

One entry per session log. Paths are relative to this file.

- [2026/s4/261118a_lobj_view_scaffold.md](2026/s4/261118a_lobj_view_scaffold.md) — Initial scaffold of lobj-view: an axum + rust-embed server (auto port fallback, SPA fallback, `/api/health`) and a Vite + three.js WebGPURenderer frontend with a fake per-vertex-label demo. Also the design advice on secure context, cargo install + dist, and lobj format alignment.
  Keywords: lobj, lobj-view, scaffold, axum, rust-embed, allow_missing, clap, port fallback, AddrInUse, SPA fallback, Cache-Control, Vite proxy, LOBJ_API, three/webgpu, WebGPURenderer, WebGL2 fallback, TSL, secure context, ssh -L, cargo install include web/dist, ResizeObserver, "texture size … is empty", depthBuffer, swapchain size 0, tsc process @types/node, Windows
- [2026/s4/261118b_release_build_and_linux_cross.md](2026/s4/261118b_release_build_and_linux_cross.md) — Built the single-exe release (rust-embed, no code change) and cross-compiled a static Linux musl binary from Windows with rust-lld; verified on Windows and WSL Ubuntu. Discussed GitHub Actions as an alternative (not implemented).
  Keywords: release build, single exe, rust-embed, x86_64-unknown-linux-musl, rust-lld, CARGO_TARGET_*_LINKER, static-pie, cross compile, WSL Ubuntu, GitHub Actions, --host 0.0.0.0, WebGPU secure context, ssh -L, Windows
- [2026/s4/261118c_https_local_ca.md](2026/s4/261118c_https_local_ca.md) — Added HTTPS so `--host 0.0.0.0` gets a secure context: auto local CA + leaf cert (rcgen, rustls/ring, axum-server), `trust [--install]` subcommand, `/ca.crt` and `/trust` routes. Side effect: musl cross-compile from Windows now fails (ring needs a C compiler).
  Keywords: https, tls, rustls, ring, rcgen, local CA, trust --install, certutil, security add-trusted-cert, SAN, /ca.crt, /trust, --host 0.0.0.0, WebGPU secure context, axum-server, musl cross-compile, ToolNotFound, schannel --ssl-no-revoke, Windows
- [2026/s4/261118d_readme_and_v002.md](2026/s4/261118d_readme_and_v002.md) — User verified HTTPS on Windows and a LAN Mac mini; added macOS "系統 keychain" tip and browser-restart gotcha, wrote README.md, bumped to 0.0.2. Ubuntu-as-server test deferred.
  Keywords: README.md, 0.0.2, macOS keychain 系統, restart browser, trust --install, ca.crt, /trust, Mac mini, Ubuntu server deferred, Cargo.toml readme include
- [2026/s4/261118e_github_actions_release_and_binstall.md](2026/s4/261118e_github_actions_release_and_binstall.md) — Added a GitHub Actions release workflow (cross for Linux musl x86_64/aarch64, native Windows/macOS), cargo-binstall metadata, docs (cross-compile guide, Ubuntu rustup+binstall tutorial), README install section, bumped to 0.0.3. User confirmed install on Ubuntu and HTTPS use from Win/Mac browsers.
  Keywords: GitHub Actions, release.yml, cross, taiki-e/install-action, softprops/action-gh-release, cargo binstall, package.metadata.binstall, pkg-url, bin-dir, repository, v tag, 0.0.3, rustup, apt install cargo, ~/.cargo/bin PATH, ring C compiler, aarch64-unknown-linux-musl, apple-darwin, Ubuntu server HTTPS
- [2026/s4/261119a_lobj_integration_and_v004.md](2026/s4/261119a_lobj_integration_and_v004.md) — Integrated .lobj reading: shared std-only `lobj` crate (ported from tech-rust), backend `/api/lobj` endpoints streaming .lobj binary (labels normalized to FDI, colors filled), frontend `lobj.ts` parser + file/jaw selects; fixed dropdown dead by `pointer-events: none`; released 0.0.4.
  Keywords: lobj, .lobj2, FDI, arch_index, jaw, --dir, /api/lobj, binary stream, lobj_api.rs, lobj.ts, parseLobj, path dependency, pointer-events, #hud, edition 2024 closure pattern, case-test, 0.0.4, CI path dependency issue, Windows
- [2026/s4/261119b_folder_browser_and_v005.md](2026/s4/261119b_folder_browser_and_v005.md) — File picker became a folder browser (`..`, click into folders, paste path with `/` or `\`), confined to `--dir` by canonicalize+starts_with in the backend; `/api/lobj?path=` listing and `/api/lobj/{*path}`; released 0.0.5.
  Keywords: folder browser, path traversal, canonicalize, resolve, --dir confinement, 403, /api/lobj?path, {*path}, browse(), #path input, symlink, 0.0.5, Windows
- [2026/s4/261119c_stl_reader_and_v006.md](2026/s4/261119c_stl_reader_and_v006.md) — Added `.stl` reading (binary + ASCII, auto-detected, vertices merged, all labels -1 so unknown colour) to the `lobj` crate and the viewer file list; released 0.0.6.
  Keywords: stl, binary stl, ascii stl, stl.rs, MeshBuilder, vertex merge, 84+50n detection, solid header, BadStl, label -1 unknown, is_lobj_name, lobj::load, 0.0.6, Windows
- [2026/s4/261119d_obj_ply_readers_and_v007.md](2026/s4/261119d_obj_ply_readers_and_v007.md) — Added `.obj` (ASCII, fan triangulation, negative indices, optional vertex colours) and `.ply` (ASCII + binary LE/BE, generic element skipping, vertex colours) readers to the `lobj` crate and the viewer file list; labels all -1; released 0.0.7.
  Keywords: obj, ply, obj.rs, ply.rs, BadObj, BadPly, fan triangulation, negative index, vertex colors, binary_little_endian, binary_big_endian, end_header, property list, is_lobj_name, lobj::load, 0.0.7, Windows
- [2026/s4/261119e_object_panel_theme_and_v009.md](2026/s4/261119e_object_panel_theme_and_v009.md) — 0.0.9 UI overhaul: right-side per-object panel (alpha, colour with mix, vertex/triangle info), left side split into a status line (version dialog, theme select) and a collapsible translucent file browser, Apple colour CSS variables + 5-way theme, bbox-scaled grid/axes, z-up world.
  Keywords: props.ts, applyProps, resolveCssColor, apple-color-ios.css, FHLNUI theme, data-theme, prefers-color-scheme, alpha, depthWrite, transparent, colour mix, orig colors, version dialog, /api/version, /api/versions, include_str, niceCeil, updateWorld, GridHelper, z-up, camera.up, OrbitControls, localStorage lobj-view-theme, 0.0.9, Windows
- [2026/s4/261119f_light_modes_grid_toggle_and_v0010.md](2026/s4/261119f_light_modes_grid_toggle_and_v0010.md) — 0.0.10: status bar gets a second row with a light-mode select (fixed / headlight following the eye / three lights) and a default-off grid checkbox next to the theme select; follow lights are camera-basis DirectionalLights updated per frame.
  Keywords: headlight, DirectionalLight, updateLights, extractBasis, OrbitControls target, HemisphereLight intensity, light mode, grid checkbox, gridVisible, buildGrid, localStorage, tsc never narrowing, status2
- [2026/s4/261119g_single_instance_file_assoc_icon_v124.md](2026/s4/261119g_single_instance_file_assoc_icon_v124.md) — 1.2.2–1.2.4: `lobj-view <path>` hands the file to a running instance over a loopback+token IPC (SSE tells the page), Windows file association via CLI and a web dialog (HKCU, never steals existing defaults), embedded exe icon and favicon.
  Keywords: single instance, IPC, instance.txt, instance.lock, SSE, /api/events, register, unregister, OpenWithProgids, UserChoice, ms-settings:defaultapps, winreg, X-Lobj-Requested, DNS rebinding, CSRF, build.rs, winresource, ico, favicon, args_conflicts_with_subcommands, Windows
- [2026/s4/261119h_assoc_backup_restore_v125.md](2026/s4/261119h_assoc_backup_restore_v125.md) — 1.2.5: before registering a file association, the original state is saved under `HKCU\Software\lobj-view\AssocBackup`; `unregister` restores it (UserChoice can only be reported, not restored).
  Keywords: AssocBackup, restore, unregister, OpenWithProgids, UserChoice, ExtKeyExisted, PrevEffective, Status.notes, reg.exe MSYS path conversion, PowerShell HKCU:, locked exe, Windows
- [2026/s4/261119i_open_with_list_v126.md](2026/s4/261119i_open_with_list_v126.md) — 1.2.6: lobj-view now appears (with a friendly name and icon) in Explorer's right-click "Open with" list for all five extensions via an `Applications` key and per-extension `OpenWithList`; verified through `SHAssocEnumHandlers`.
  Keywords: Open with, SHAssocEnumHandlers, IAssocHandler, Applications, FriendlyAppName, SupportedTypes, OpenWithList, OpenWithProgids, HadOpenWithList, register all extensions, PowerShell string interpolation, Windows
- [2026/s4/261119j_auto_color_and_wire_v141_v142.md](2026/s4/261119j_auto_color_and_wire_v141_v142.md) — 1.4.1–1.4.2: unlabeled meshes get an unused auto color (mix 0.2 if the file has its own colors, else 0.6; backend sends `X-Lobj-File-Colors`), plus a per-object wire checkbox drawing black mesh edges.
  Keywords: auto color, pickAutoColor, AUTO_PALETTE, unlabeled, X-Lobj-File-Colors, fileHasColors, mix, wire, WireframeGeometry, LineSegments, polygonOffset, z-fighting
- [2026/s4/261119k_normal_checkbox_v143.md](2026/s4/261119k_normal_checkbox_v143.md) — 1.4.3: per-object normal checkbox drawing a short blue line per vertex (length 3% of bounding-sphere radius), lazily built like the wire.
  Keywords: normal, vertex normals, buildNormalLines, LineSegments, computeVertexNormals, userData.normals
- [2026/s4/261119l_curvature_v144.md](2026/s4/261119l_curvature_v144.md) — 1.4.4: per-object curv checkbox colouring vertices by Normal Variation curvature (ported from AppLabelTooth Python, verified 1/R on a sphere); modes signed (red convex / blue concave, default), max |κ|, min |κ|, with a legend in 1/mm; 1.4.5 adds a per-mode clip-percentile slider; 1.4.6 adds normal smoothing before computing (position smoothing rejected: slivers).
  Keywords: curvature, curvature.ts, clip slider, curvClip, DEFAULT_CLIP, smoothNormals, curvSmooth, curvBySmooth, Taubin, Laplacian, normal variation, κ_edge, Δn·e/|e|², signed curvature, percentile clip, viridis, diverging, legend, curvatureColoring, userData.curv, AppLabelTooth
- [2026/s4/261119m_zip_as_folder_v161.md](2026/s4/261119m_zip_as_folder_v161.md) — 1.6.1: `.zip` shown as a 📦 folder; backend lazily extracts (only model files) into a cache without touching the zip, paths may pass through (nested) zips; slow extraction shows a busy tip with a cancel button, cancel = fetch abort → handler dropped → CancelOnDrop flag stops extraction and removes `.partial`.
  Keywords: zip, zipfs.rs, zipcache, .partial, CancelOnDrop, AbortController, withBusy, spawn_blocking, descend, Resolved, enclosed_name, lexical_normalize, nested zip, zips, 取消, 處理中
- [2026/s4/261119n_server_status_v162.md](2026/s4/261119n_server_status_v162.md) — 1.6.2: new "伺服器" status row (people/tabs by peer IP, CPU, memory, optional nvidia-smi GPU) from a cached 3 s background sampler read via `/api/stats`.
  Keywords: stats.rs, sysinfo, /api/stats, ConnectInfo, peers, tab_guard, nvidia-smi, CREATE_NO_WINDOW, status3
- [2026/s4/261119o_self_update_v181.md](2026/s4/261119o_self_update_v181.md) — 1.8.1: self-update — UI "檢查更新" button / `lobj-view update` fetch the latest GitHub Release, verify (size, sha256 digest, `--version`), `self_replace` the exe, and restart on the same port (Unix exec, Windows spawn + wait-for-parent-pid).
  Keywords: update, self_replace, ureq, /api/update, releases/latest, digest, LOBJ_VIEW_TARGET, LOBJ_VIEW_RESTART, restart_requested, relaunch, bind_retry, remember_exe, guard_with, --allow-remote-update, ALLOW_REMOTE, 檢查更新
- [2026/s4/261119p_orthographic_v182.md](2026/s4/261119p_orthographic_v182.md) — 1.8.2: "正交投影" checkbox in the top-left status box (default off); swaps between perspective and orthographic cameras keeping apparent size.
  Keywords: orthographic, OrthographicCamera, OrbitControls, zoom, updateOrthoFrustum, setOrthographic, 1.8.2
- [2026/s4/261119q_single_side_v183.md](2026/s4/261119q_single_side_v183.md) — 1.8.3: "單面" checkbox (default off) switching mesh material between DoubleSide and FrontSide.
  Keywords: single-sided, FrontSide, DoubleSide, backface culling, material.side, winding, 1.8.3
- [2026/s4/261120a_per_file_jaw_v184.md](2026/s4/261120a_per_file_jaw_v184.md) — 1.8.4: per-file jaw select on object cards for legacy `.lobj` (card > global select > filename guess), so one upper and one lower file can be loaded together.
  Keywords: jaw, per-file, jawOf, effectiveJaw, reloadFiles, arch_index, upper, lower, 1.8.4
- [2026/s4/261120b_convert_lobj2_v185.md](2026/s4/261120b_convert_lobj2_v185.md) — 1.8.5: "轉 lobj2" card button + dialog (delete old by default / keep) converting a legacy `.lobj` with known jaw to `.lobj2`, preserving file times, via `POST /api/lobj-convert`.
  Keywords: convert, lobj2, lobj-convert, FileTimes, set_times, set_created, dialog, delete old, 1.8.5, 1.8.9, 1.8.10, stl, ply, obj, extension-only
- [2026/s4/261120c_jaw_regex_v186.md](2026/s4/261120c_jaw_regex_v186.md) — 1.8.6: jaw decided by a `;`-separated case-insensitive regex list (match = upper, else lower) replacing the global jaw dropdown; `up`/`lo` badge before each `.lobj` in the file list.
  Keywords: jaw, regex, jaw-re, regexJaw, updateJawBadges, parseJawRegexes, badge, up, lo, 1.8.6
- [2026/s4/261120d_jaw_all_formats_v187.md](2026/s4/261120d_jaw_all_formats_v187.md) — 1.8.7: jaw regex verdict also for .stl/.ply/.obj; badge writes both `up lo`, verdict green, filename-contradiction red.
  Keywords: jaw, badge, systemGreen, systemRed, jawConflict, isJawFile, stl, ply, obj, 1.8.7, 1.8.11, jawFromLabels, lobj2, labelJaw
- [2026/s4/261120e_local_unrestricted_hud_resize_v1102.md](2026/s4/261120e_local_unrestricted_hud_resize_v1102.md) — 1.10.1: on localhost the browser/open/convert are no longer confined to `--dir` (absolute paths, `up` field); 1.10.2: left HUD width draggable, content wraps.
  Keywords: unrestricted, local_only, resolve_ex, list_dir_ex, virt_of, parent_virt, up, --hud-w, hud-resize, localStorage, flex-wrap, Cargo.lock httparse, 1.10.1, 1.10.2
- [2026/s4/261120f_i18n_lang_v1103.md](2026/s4/261120f_i18n_lang_v1103.md) — 1.10.3: multilingual UI — `web/src/i18n.ts` dictionaries (zh default, en), `data-i18n*` attributes on static HTML, live re-render via `onLangChange`; status-bar button always labelled `lang` opens a language menu; choice saved in localStorage.
  Keywords: i18n, lang, lang-btn, lang-menu, t(), Dict, applyStatic, onLangChange, setLang, data-i18n, localStorage lobj-view-lang, English, Vietnamese, 1.10.3
- [2026/s4/261120g_i18n_vietnamese_v1104.md](2026/s4/261120g_i18n_vietnamese_v1104.md) — 1.10.4: Vietnamese (`vi`, Tiếng Việt) dictionary added to `i18n.ts`; lang menu now 中文 / English / Tiếng Việt.
  Keywords: i18n, vi, Vietnamese, Tiếng Việt, Dict, LANGS, DICTS, hàm trên, hàm dưới, 1.10.4
- [2026/s4/261120h_collapsible_labels_v1105.md](2026/s4/261120h_collapsible_labels_v1105.md) — 1.10.5: object-card label list is a collapsed `<details>` showing "N 種label" (en/vi translated); open state kept across re-render.
  Keywords: details, summary, card-labels, labelsOpen, labelKinds, renderInfo, labelCounts, collapse, i18n, 1.10.5
- [2026/s4/261120i_common_settings_hide_solo_v1121.md](2026/s4/261120i_common_settings_hide_solo_v1121.md) — 1.12.1: right panel becomes one shared settings block (alpha/wire/normal/curv/color incl. custom colour, plus info/jaw/convert/legend of the "active" object) and an object list with h (hide) / s (solo, others capped at alpha 0.5); click filename flashes AABB 2 s.
  Keywords: common settings, effProps, hiddenSet, soloSet, solo, hide, active object, Box3Helper, AABB, custom color, conic-gradient, input type=color, buildSettings, buildRow, buildDetail, 1.12.1
- [2026/s4/261124a_click_import_dblclick_open_v1122.md](2026/s4/261124a_click_import_dblclick_open_v1122.md) — 1.12.2: file list plain click now adds/removes (old Ctrl-click), Shift/Ctrl unchanged, double-click opens only that file; hint text updated in zh/en/vi. Gotcha: web/dist is embedded by rust-embed, so rebuild npm + cargo or the change is invisible.
  Keywords: clickFile, openOnly, dblclick, e.detail, selectHint, toggle select, rust-embed, web/dist rebuild, 1.12.2
- [2026/s4/261124b_folder_picker_dialog_v1123.md](2026/s4/261124b_folder_picker_dialog_v1123.md) — 1.12.3: "Browse…" button opens a non-modal, draggable, resizable, adjustable-opacity folder picker (left: places from new /api/places, pinned, recent; right: folder listing); click/dblclick/Ctrl/Shift share main list selection; "Open" switches main folder. Gotcha: web/dist must be rebuilt (rust-embed).
  Keywords: picker.ts, initPicker, /api/places, places_for, pins, recent, localStorage, resize, ResizeObserver, --pk-alpha, color-mix, box-sizing, 1.12.3
- [2026/s4/261126b_zip_folder_button_v1141.md](2026/s4/261126b_zip_folder_button_v1141.md) — 1.14.1: "Zip folder" button; `POST /api/zip-dir` writes `<folder>.zip` beside the folder (no download, local-only, 409 + overwrite confirm, zips all files). rsync-to-another-machine button is the next step.
  Keywords: zip-dir, zip_dir, zip_add_dir, ZipWriter, .partial, overwrite, 409, guard_with, X-Lobj-Requested, zipDir, rsync, ssh, 1.14.1
- [2026/s4/261126c_zip_sync_rsync_v1142.md](2026/s4/261126c_zip_sync_rsync_v1142.md) — 1.14.2: click selects / double-click enters folders and .zip; selected .zip gets "sync to…" (rsync over ssh with remote folder browser, optional passphrase/password via SSH_ASKPASS = own exe) and "delete".
  Keywords: zipsync.rs, remote-ls, zip-sync, zip-delete, rsync, ssh, BatchMode, SSH_ASKPASS, SSH_ASKPASS_REQUIRE, askpass_mode, passphrase, accept-new, selectDir, writable, test -w, 1.14.2
- [2026/s4/261126d_progress_bars_v1143.md](2026/s4/261126d_progress_bars_v1143.md) — 1.14.3: progress bars for zip-folder and rsync sync; endpoints stream NDJSON (progress lines, final done/error), rsync `--info=progress2` parsed.
  Keywords: NDJSON, progress, ZipProgress, dir_bytes, rsync_run, parse_progress, --info=progress2, readStream, op-progress, sync-bar, kill_on_drop, 1.14.3
- [2026/s4/261126e_tmux_background_sync_v1144.md](2026/s4/261126e_tmux_background_sync_v1144.md) — 1.14.4: rsync can run in a detached local tmux session (survives closing ssh / restarting lobj-view); job folder with run.sh/log/status, jobs list + stop in the sync dialog.
  Keywords: tmux, new-session, has-session, kill-session, sync-jobs, sync-job-stop, start_bg, run.sh, tee, status, rc, askpass.sh, pass 0600, parse_progress, loadJobs, 1.14.4
- [2026/s4/261126f_convert_dir_cli_v1161.md](2026/s4/261126f_convert_dir_cli_v1161.md) — 1.16.1: `lobj-view convert-dir` batch-converts upper/lower-named .lobj to .lobj2 (recursive, keep-old default, --dry-run/--delete-old); shared `convert_real`; trial on sets_141 converted 434/434.
  Keywords: convert-dir, convert_real, batch convert, lobj2, guess_from_path, sets_141, 1.16.1
- [2026/s4/261126g_to_lobj2_page_v1162.md](2026/s4/261126g_to_lobj2_page_v1162.md) — 1.16.2: standalone `/to-lobj2` page (static HTML, not part of the viewer SPA) for browsing a folder and batch-converting .lobj → .lobj2 via existing APIs.
  Keywords: to-lobj2, web/public, static_handler, lobj-convert, batch UI, 1.16.2
- [2026/s4/261126h_to_lobj2_vite_v1163.md](2026/s4/261126h_to_lobj2_vite_v1163.md) — 1.16.3: `/to-lobj2` rewritten as a second Vite entry sharing picker, i18n, theme and styles with the viewer; static page removed.
  Keywords: vite multi-page, rollupOptions.input, to-lobj2.ts, initPicker, l2 i18n keys, 1.16.3
- [2026/s4/261126i_delete_old_lobj_v1164.md](2026/s4/261126i_delete_old_lobj_v1164.md) — 1.16.4: `/to-lobj2` button + `POST /api/lobj-delete-old` deleting .lobj whose .lobj2 already exists (counts verified first).
  Keywords: lobj-delete-old, delete_old, to-lobj2, 1.16.4
- [2026/s4/261126j_to_lobj2_recursive_v1165.md](2026/s4/261126j_to_lobj2_recursive_v1165.md) — 1.16.5: `/to-lobj2` "include subfolders" checkbox; client-side recursive listing via /api/lobj.
  Keywords: recursive scan, scanAll, to-lobj2, include subfolders, 1.16.5
- [2026/s4/261126k_stat_page_v1172.md](2026/s4/261126k_stat_page_v1172.md) — 1.17.2: `/stat` page + `/api/stat-case`, `/api/stat-save`; per-case upper/lower + FDI 0/1 matrix to stat.csv (UTF-8 BOM) in the dataset folder.
  Keywords: stat, dataset_stat.rs, stat.csv, FDI, stat-case, stat-save, 1.17.2
- [2026/s4/261126l_stat_view_load_v1182.md](2026/s4/261126l_stat_view_load_v1182.md) — 1.18.2: `/stat` shows per-item counts/% (vertical, transposable), loads existing stat.csv via `/api/stat-csv`, button becomes "regenerate".
  Keywords: stat, stat-csv, parseCsv, transpose, regenerate, 1.18.2
- [2026/s4/261126m_stat_download_v1183.md](2026/s4/261126m_stat_download_v1183.md) — 1.18.3: `/stat` "download .csv" button (client-side Blob, `stat-{dataset_name}.csv`).
  Keywords: stat, download, Blob, buildCsv, 1.18.3
- [2026/s4/261127d_organize_cut_copy_paste_v1221.md](2026/s4/261127d_organize_cut_copy_paste_v1221.md) — 1.22.1: organize page multi-select + Ctrl+X/C/V via `POST /api/entries-paste`; move keeps attributes (rename, or copy+delete across disks preserving mtime).
  Keywords: cut, copy, paste, multi-select, entries-paste, CrossesDevices, cross-disk move, mtime, organize, 1.22.1

- [2026/s4/261130a_organize_delete_v1222.md](2026/s4/261130a_organize_delete_v1222.md) — 1.22.2: organize page Delete (button + Delete key) via `POST /api/entries-delete`; empty folders go directly, non-empty need confirmation.
  Keywords: delete, entries-delete, remove_dir, not_empty, organize, 1.22.2

- [2026/s4/261201a_preserve_mtime_on_rename_v1261.md](2026/s4/261201a_preserve_mtime_on_rename_v1261.md) — 1.26.1: renaming files/folders (rule, mask, dir rename) restores affected folders' mtime.
  Keywords: mtime, lastwritetime, rename, set_modified, snapshot_dir_times, organize, 1.26.1

- [2026/s4/261201b_sort_by_name_or_mtime_v1262.md](2026/s4/261201b_sort_by_name_or_mtime_v1262.md) — 1.26.2: view/organize file list sortable by name or modified date, asc/desc; `/api/lobj` returns `mtimes`.
  Keywords: sort, mtime, name, asc, desc, mtimes, sort.ts, organize, view, 1.26.2

- [2026/s4/261201c_dir_times_v1263.md](2026/s4/261201c_dir_times_v1263.md) — 1.26.3: organize page "fix dates": recompute folder mtime from contents (latest/earliest), innermost first, via `POST /api/dir-times`.
  Keywords: dir-times, fix_dir_times, mtime, latest, earliest, set_dir_mtime, organize, 1.26.3

- [2026/s4/261202a_stat_ortho_v1281.md](2026/s4/261202a_stat_ortho_v1281.md) — 1.28.1: `/stat` detects ortho (矯正) cases (several non-study lower/upper, or stage/step in names), reads only the first file per jaw, adds `ortho` to table/CSV, and auto-saves stat.csv after computing.
  Keywords: stat, ortho, 矯正, segment, study, select_files, natural_cmp, ortho column, auto-save, stat.csv, 1.28.1

- [2026/s4/261202b_stat_file_counts_v1282.md](2026/s4/261202b_stat_file_counts_v1282.md) — 1.28.2: `/stat` counts files (upper_files / lower_files, in table and CSV after `lower`) and hides primary-tooth FDI rows with 0 cases.
  Keywords: stat, file count, upper_files, lower_files, primary teeth, [5-8][1-8], hide zero, csv column order, 1.28.2

- [2026/s4/261202c_stat_merge_v1283.md](2026/s4/261202c_stat_merge_v1283.md) — 1.28.3: `/stat` merges sub-folders' existing stat.csv (per-row dataset_name, multi-level), and the manual save button is removed.
  Keywords: stat, merge, stat.csv, dataset_name, loadCsv, remove save button, 1.28.3

- [2026/s4/261202d_stat_help_v1284.md](2026/s4/261202d_stat_help_v1284.md) — 1.28.4: stat page gets a `?` help dialog (zh/en/vi); shared help CSS moved to `help.css`.
  Keywords: stat, help dialog, intro-help, help.css, i18n, stHelpBody, 1.28.4
- [2026/s4/261202e_downsample_v1285.md](2026/s4/261202e_downsample_v1285.md) — 1.28.5: viewer right-panel downsample trial (random vertex) implemented in Rust `POST /api/downsample`, point-cloud object via InstancedMesh, results appended to `downsamples.csv`; plus discussion of mesh-based uniform sampling and label transfer.
  Keywords: downsample, point cloud, random vertex, FPS, Poisson disk, Yuksel sample elimination, nearest neighbour, downsamples.csv, InstancedMesh, 1.28.5
- [2026/s4/261202f_area_random_v1301.md](2026/s4/261202f_area_random_v1301.md) — 1.30.1: downsample method "area + random" (area-weighted triangle pick, uniform point in triangle, label from max-barycentric vertex of own triangle); API returns points/faces.
  Keywords: downsample, area-random, area-weighted, barycentric, Osada, label transfer, Samples, points, faces, 1.30.1
- [2026/s4/261202g_fps_v1302.md](2026/s4/261202g_fps_v1302.md) — 1.30.2: downsample methods "vertex FPS" and "area + FPS" (exact grid+heap FPS, oversample param); measured NN CV on a 180k lower jaw.
  Keywords: downsample, FPS, farthest point sampling, area-fps, oversample, BinaryHeap, lazy deletion, uniform grid, CSR, nn CV, 1.30.2
- [2026/s4/261202h_yuksel_v1303.md](2026/s4/261202h_yuksel_v1303.md) — 1.30.3: downsample method "area + Yuksel" (weighted sample elimination on area-oversampled points, indexed max-heap); measured vs area-FPS.
  Keywords: downsample, Yuksel, sample elimination, Poisson disk, blue noise, weight limiting, indexed heap, decrease-key, area-yuksel, oversample, 1.30.3
- [2026/s4/261202i_normal_gate_v1304.md](2026/s4/261202i_normal_gate_v1304.md) — 1.30.4: downsample normal-angle condition so facing surfaces (interdental gaps) don't suppress each other in FPS / Yuksel; same-side coverage metric.
  Keywords: downsample, normal gate, normal angle, interdental gap, FPS, Yuksel, vertex normals, face normal, coverage, p99.9, 1.30.4
- [2026/s4/261202j_ds_csv_v1305.md](2026/s4/261202j_ds_csv_v1305.md) — 1.30.5: download / clear downsamples.csv buttons; downsample section appears when the first model finishes loading.
  Keywords: downsample, downsamples.csv, download, clear, DELETE, blob, renderPanel, activeFile, first load, 1.30.5
- [2026/s4/261202k_ds_help_v1306.md](2026/s4/261202k_ds_help_v1306.md) — 1.30.6: downsample help icons (method scenarios overview + per-algorithm sources / usage), zh / en / vi.
  Keywords: downsample, help, intro-help, help-dlg, Osada, FPS, PointNet++, Yuksel, Poisson disk, Open3D, 1.30.6
- [2026/s4/261202l_curv_help_v1307.md](2026/s4/261202l_curv_help_v1307.md) — 1.30.7: curv help icon (formula, sources, modes, smoothing, clip), zh / en / vi.
  Keywords: curvature, curv, help, normal variation, Rusinkiewicz, Taubin, Meyer, mini-help, 1.30.7
- [2026/s4/261203a_pose_normalization_v201.md](2026/s4/261203a_pose_normalization_v201.md) — 2.0.1: 「姿態正規化」 prototype: backend computes the canonical frame from FDI labels (tooth-centroid PCA, gingiva sign, left/right tooth pairs), frontend adds the transformed copy.
  Keywords: pose normalization, canonical frame, occlusal plane, PCA, SVD, Jacobi, FDI, gingiva, tooth pairs, missing teeth, /api/pose, pose.rs, poseFrom, 2.0.1
- [2026/s4/261203b_pose_anatomical_v202.md](2026/s4/261203b_pose_anatomical_v202.md) — 2.0.2: pose normalization switched to anatomical frame (upper cusps down) and the user's pipeline (area-weighted PCA, normal-sum cusp direction, quadratic U fit); teeth-only toggle; found ACom/BCom upper labels left/right opposite to geometry.
  Keywords: pose normalization, anatomical frame, area-weighted PCA, vertex normals, quadratic fit, U shape, teeth_only, lr_deg, mirrored labels, ACom, BCom, Teeth3DS, 2.0.2
- [2026/s4/261203c_pose_dir_v203.md](2026/s4/261203c_pose_dir_v203.md) — 2.0.3: `lobj-view pose-dir` batch pose normalization → poses.csv with label left/right verdict (ok / swap / check) and canonical axes; found 741 swapped files in ACom / BCom.
  Keywords: pose-dir, poses.csv, batch, verdict, swap, lr_deg, fit_warn, canonical axes, ACom, BCom, Teeth3DS, 2.0.3
- [2026/s4/261203d_swap_lr_v204.md](2026/s4/261203d_swap_lr_v204.md) — 2.0.4: `lobj-view swap-lr` FDI label left/right swap (byte-level, label section only); applied to the 741 swap files from poses.csv with backup; re-run pose-dir all ok.
  Keywords: swap-lr, label swap, FDI, left right, poses.csv, backup, _lr_backup, idempotent recheck, pose-dir, 2.0.4
- [2026/s4/261203e_pose_eval_v206.md](2026/s4/261203e_pose_eval_v206.md) — 2.0.6: `lobj-view pose-eval` error metrics for pose normalization (step 2): label-based GT, reproducible random SO(3) trials, built-in pca-all / pca-teeth, external `--pred` csv; first baseline numbers on the training set.
  Keywords: pose-eval, pose_eval.csv, pose_eval_summary.csv, GT, rot_deg, up_deg, fwd_deg, flip, axis angle ignoring sign, Shoemake quaternion, splitmix64, equivariance, pca-all, pca-teeth, --pred, Teeth3DS, BCom, 2.0.6
- [2026/s4/261203f_pose_robust_v207.md](2026/s4/261203f_pose_robust_v207.md) — 2.0.7: pose normalization step 3: label-free SVD baseline; closed models use the flat base for cusp direction + base-trim refit (`pca-robust`), mask-leakage sensitivity `pca-teeth-d<mm>`, viewer "robust" checkbox.
  Keywords: pose normalization, pca-robust, flat base, closed mesh, boundary edges, vertex normals, trim, palate, Teeth3DS, BCom, pca-teeth-d, dilate, geodesic, Dijkstra, PoseOpts, normalize_opts, 2.0.7
- [2026/s4/261203g_crop_dir_v208.md](2026/s4/261203g_crop_dir_v208.md) — 2.0.8: pose normalization step 4: partial-scan generator `crop-dir` (ant / quadrant / posterior / rand-k + geodesic gum band, full-arch GT) and `pose-eval --crops`; SVD collapses on partial scans, mostly in the forward axis.
  Keywords: crop-dir, crops.csv, partial scan, partial IOS, crop, quadrant, anterior, posterior, rand, gum_mm, geodesic_within, gt_check, pose-eval --crops, path#kind, 2.0.8
- [2026/s4/261203h_pose_ai_v209.md](2026/s4/261203h_pose_ai_v209.md) — 2.0.9: pose normalization step 5: AI aligner `pose-ai/` (DGCNN, 6D rotation + full-arch origin + tooth/gum head, patient-split val) and `pose-eval --subset / --out`; AI fixes flips and placement on partial scans but is coarse (median 6–9°), motivating step 6 refine.
  Keywords: pose-ai, DGCNN, EdgeConv, 6D rotation, Gram-Schmidt, translation head, tooth segmentation auxiliary, SO(3) augmentation, bf16, OneCycle, prep.py, train.py, pred_val.csv, val_files.txt, --subset, --out, partial scan, 2.0.9
- [2026/s4/261203i_pose_refine.md](2026/s4/261203i_pose_refine.md) — pose normalization step 6: hybrid refine `pose-ai/refine.py` (TTA rotation averaging, full/partial detection by origin–tooth-centroid distance, AI-mask PCA with AI-chosen signs for full arches, on mesh vertices: 96.2% / 1.62°); multi-atlas ICP tried and rejected (~5° individual-arch ceiling).
  Keywords: refine.py, pca-mesh, vertex mask transfer, TTA, chordal mean, SO(3) projection, gPCA, mask PCA, full arch detection, atlas ICP, Umeyama, trimmed ICP, blend, TTA spread confidence, hybrid, pose-eval cross-check
- [2026/s4/261203j_pose_infer_v2010.md](2026/s4/261203j_pose_infer_v2010.md) — 2.0.10: pose normalization step 7: `pose-ai/infer.py` production inference (any .lobj2/.lobj/.stl, sidecar `<file>.pose.json` + poses_ai.csv, no mesh change) and viewer "AI pose" apply / accept / reject written back to the sidecar; jaw guessing by TTA spread rejected (~55%).
  Keywords: infer.py, sidecar, .pose.json, poses_ai.csv, review, accept, reject, reviews.csv, /api/pose-ai, pose_ai.rs, addPosed, low_conf, TTA spread, jaw guess, --jaw, STL reader, 2.0.10
- [2026/s4/261204a_pose_ai_rust_tract_v2011.md](2026/s4/261204a_pose_ai_rust_tract_v2011.md) — Ran the pose AI inside lobj-view without Python: exported the AlignNet to ONNX, ran it with tract (pure Rust), ported TTA / mesh PCA, added a compute button, `/api/pose-ai/run` and a `pose-ai` batch subcommand (2.0.11).
  Keywords: pose normalization, ONNX, tract, onnxruntime, DGCNN, TTA, include_bytes, pose_onnx, pose-ai subcommand, sidecar, Expand Concat declutter
- [2026/s4/261208a_curvature_dir_v223.md](2026/s4/261208a_curvature_dir_v223.md) — 2.2.3: ported the frontend signed (凸凹) curvature to a Rust backend subcommand `curvature-dir` (smooth normals ×N, clip percentile), wrote per-mesh `.curv.npy` sidecars + `curvature.csv`, ran 3532 files in tmux (4.3 s); sphere = 1/R test, p90/p99 match doc.
  Keywords: curvature, curvature-dir, signed, 凸凹, smooth normals, clip p75, npy, sidecar, curvature.csv, clip_a, tmux, vertex_normals, normal variation, 2.2.3
- [2026/s4/261210a_ios_normalizer_v247.md](2026/s4/261210a_ios_normalizer_v247.md) — 2.4.7: added Federico 2026's public IOS-Normalizer (PCA + 4-class 180° classifier) as a second pose model: checkpoint -> ONNX -> tract, `pose-ai --model normalizer`, model select in the View tab. Val 373: 93.6% / 2.9° but 2.4% 180° flips, origin 2.8 mm (own hybrid 94.4% / 0 flips / 0.83 mm).
  Keywords: IOS-Normalizer, RegTeeth, Federico, normalizer.onnx, pose_norm, export_normalizer_onnx, weights_only, Google Drive checkpoint, tract, FPS 16384, 4-class rotation, upper x z negated, 2.4.7
- [2026/s4/261217a_organize_multiselect_v249.md](2026/s4/261217a_organize_multiselect_v249.md) — 2.4.9: Organize tab files (.lobj2) are now selectable and mixable with folders in multi-select; `entries-delete` accepts regular files; right-click on a multi-selection shows "Delete N selected" instead of deleting just the clicked file.
  Keywords: organize, multi-select, .lobj2, entries-delete, ctxmenu, showItemsMenu, multiMenu, contextmenu, selDelete, file-delete, 2.4.9
- [2026/s4/261217b_login_start_sh_v248.md](2026/s4/261217b_login_start_sh_v248.md) — 2.4.8: web login (single argon2 password, session cookie) replaces `--admin`; `--host` accepts several addresses on one port; new `start.sh` / `stop.sh` (tmux, prompts with last-used defaults, multi-select host list, dev foreground mode, dead-pane cleanup).
  Keywords: login, auth, argon2, session cookie, --admin removed, LOBJ_VIEW_ADMIN_PASSWORD, guard_with, multi-host, JoinSet, start.sh, stop.sh, tmux, dev mode, FIFO password, 2.4.8
- [2026/s4/261218a_release_scripts_embedded_start_v253.md](2026/s4/261218a_release_scripts_embedded_start_v253.md) — 2.5.2 / 2.5.3: release packages ship start/stop scripts (Windows: .ps1 + .bat launchers); scripts are then embedded in the exe (`include_str!`) and run with `lobj-view --start` / `--stop` / `--get-start`, saved defaults moved to `config_dir/lobj-view/start.env`.
  Keywords: start.sh, stop.sh, start.ps1, release.yml, launcher.rs, include_str, --start, --stop, --get-start, LOBJ_VIEW_EXE, LOBJ_VIEW_STATE_DIR, start.env, cargo binstall, ExecutionPolicy, UTF-8 BOM, 2.5.2, 2.5.3
- [2026/s4/261222a_ct_tab_v261.md](2026/s4/261222a_ct_tab_v261.md) — 2.6.1: new CT tab (`/ct`) showing DICOM series (dicom-rs, window/level, HU readout, tags; zip .dcm).
  Keywords: CT, DICOM, dicom-rs, ct.rs, ct.ts, window level, HU, ImagePositionPatient, zipfs, LUNG004, NSCLC-Radiomics, 2.6.1
- [2026/s4/261222b_ct_mpr_mip_v262.md](2026/s4/261222b_ct_mpr_mip_v262.md) — 2.6.2: CT tab MPR three planes with linked crosshair, MIP / MinIP / mean slab projection, client-side volume.
  Keywords: CT, MPR, MIP, MinIP, slab, coronal, sagittal, crosshair, ct-volume.ts, ct.ts, CDP, 2.6.2
- [2026/s4/261222c_ct_marching_cubes_v263.md](2026/s4/261222c_ct_marching_cubes_v263.md) — 2.6.3: CT tab 3D isosurface by WebGPU compute marching cubes, PLY export / save / open in viewer.
  Keywords: marching cubes, GPU, WebGPU, WGSL, isosurface, ct-mc.ts, ct-3d.ts, ct-mesh, PLY, SwiftShader, 2.6.3
- [2026/s4/261222d_ct_beginner_help_v264.md](2026/s4/261222d_ct_beginner_help_v264.md) — 2.6.4: CT tab beginner help dialogs (what / when / how) on every control group, three languages.
  Keywords: CT, help, beginner, tutorial, ct-help.ts, help.css, intro-help, 2.6.4
- [2026/s4/261222e_ct_volume_rendering_v265.md](2026/s4/261222e_ct_volume_rendering_v265.md) — 2.6.5: CT tab 3D volume rendering (WebGL2 ray marching, transfer presets, MIP, crop, table removal).
  Keywords: CT, volume rendering, ray marching, DVR, transfer function, WebGL2, 3D texture, MIP, ct-vr.ts, 2.6.5
- [2026/s4/261222f_ct_rt_schematic_v266.md](2026/s4/261222f_ct_rt_schematic_v266.md) — 2.6.6: CT tab radiotherapy schematic from RTPLAN / RTDOSE (VMAT arcs, MLC beam, BEV, dose isosurfaces).
  Keywords: CT, RTPLAN, RTDOSE, radiotherapy, VMAT, MLC, BEV, TrueBeam, IEC 61217, ct-rt.ts, rt.rs, 2.6.6
- [2026/s4/261223a_ct_simple_dose_v267.md](2026/s4/261223a_ct_simple_dose_v267.md) — 2.6.7: simplified photon dose (WebGPU) for one control point or whole plan, compared with RTDOSE on LUNG003-005.
  Keywords: CT, dose calculation, MU, MLC fluence, radiological depth, RTDOSE, ct-dose-calc.ts, ct-dose-view.ts, 2.6.7
- [2026/s4/261223b_ct_dose_scatter_v268.md](2026/s4/261223b_ct_dose_scatter_v268.md) — 2.6.8: lateral scatter model for the simplified dose; better shape, lower absolute level; table on LUNG003-005.
  Keywords: CT, dose, lateral scatter, pencil beam, output factor, DLG, calibration, ct-dose-calc.ts, 2.6.8
- [2026/s4/261223c_ct_dose_calibration_v269.md](2026/s4/261223c_ct_dose_calibration_v269.md) — 2.6.9: output calibration fitted on LUNG003, validated on LUNG004/005.
  Keywords: CT, dose, calibration, validation, output factor, LUNG003, 2.6.9
- [2026/s4/261223d_ct_dose_pencil_beam_v2610.md](2026/s4/261223d_ct_dose_pencil_beam_v2610.md) — 2.6.10: pencil beam dose model (Nyholm kernel, FFT convolution), compared with RTDOSE on LUNG003/004/005.
  Keywords: CT, dose, pencil beam, kernel, Nyholm, Ahnesjo, TPR20/10, FFT, ct-dose-pencil.ts, 2.6.10
- [2026/s4/261223e_ct_dose_ccc_v2611.md](2026/s4/261223e_ct_dose_ccc_v2611.md) — 2.6.11: collapsed cone convolution and density-scaled pencil beam, compared with RTDOSE.
  Keywords: CT, dose, collapsed cone, CCC, point kernel, TERMA, O'Connor, lung, ct-dose-ccc.ts, 2.6.11
- [2026/s4/261223f_ct_dose_monte_carlo_v2612.md](2026/s4/261223f_ct_dose_monte_carlo_v2612.md) — 2.6.12: CT tab Monte Carlo photon / electron dose on WebGPU, compared with RTDOSE.
  Keywords: CT, Monte Carlo, dose, WebGPU, Woodcock, Klein-Nishina, condensed history, ct-dose-mc.ts, 2.6.12
- [2026/s4/261223g_zip_exclude_rules_v2613.md](2026/s4/261223g_zip_exclude_rules_v2613.md) — 2.6.13: gitignore-style exclude rules (with an ignore-case checkbox) for "Zip folder" on the organize page.
  Keywords: zip-dir, exclude, gitignore, ignore crate, GitignoreBuilder, case_insensitive, ignore_case, organize page, pydosert, 壓縮排除規則, 2.6.13
- [2026/s4/261223h_organize_long_name_v2614.md](2026/s4/261223h_organize_long_name_v2614.md) — 2.6.14: long folder names wrapped the organize page's action rows and broke double-click; names are now middle-truncated and the rows fixed to one line.
  Keywords: organize page, double-click, dblclick, layout shift, long folder name, showName, truncate, ellipsis, zip-actions, dir-actions, hidden vs display flex, 2.6.14
- [2026/s4/261224a_organize_file_preview_v281.md](2026/s4/261224a_organize_file_preview_v281.md) — 2.8.1: double-click preview of md / txt / json / csv / xlsx on the organize page, listed without "All files"; action rows really hidden without moving the list.
  Keywords: organize page, preview, dialog, markdown, marked, DOMPurify, calamine, xlsx, sheet, csv, Big5, /api/text, /api/sheet, preview.ts, visibility hidden, zip-actions, 2.8.1
- [2026/s4/261224b_ct_mha_dose_overlay_v282.md](2026/s4/261224b_ct_mha_dose_overlay_v282.md) — CT tab opens MetaImage (.mha) volumes and overlays dose .mha files (single segment or group sum) on slice/MPR views; released as dev 2.8.2.
  Keywords: mha, MetaImage, dose overlay, ct-overlay.ts, mha.rs, DoseRAD2026, /api/mha-dose, u16 quantize, zlib
