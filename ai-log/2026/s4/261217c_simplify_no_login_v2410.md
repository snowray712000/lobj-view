# Simplify mesh without login: in-memory result, no file (2.4.10)

Date: 2026-12-17. Project: `lobj-view`, 檢視 tab. Follows [261217b](261217b_login_start_sh_v248.md) (login).

## User request
Simplify (簡化網格) was refused when not logged in because it writes a `.lobj2`. Make it still work without login, just without writing a file.

## Decisions & rationale
- `POST /api/simplify` no longer 403s on `guard_with`; it computes `can_write` instead. Without write rights it still requires `X-Lobj-Requested`, runs the simplifier, and returns `saved:false` plus `vertices` / `triangles` / `src` (source vertex index per new vertex) as JSON. With rights it behaves as before (`saved:true`, `new_path`).
- Frontend `addSimplified` builds the mesh in memory (like `addPosed`), tagged `simpFrom`, so the simplify panel is hidden on it. Labels/colors are taken from the source vertices via `src`.
- Bug found in user testing: first version passed `colors: null` when `fileHasColors` was false, giving a grey mesh (label colors "gone"). For files without vertex colors the backend already fills label colors into `orig`, so colors are now always copied from `src.orig`.
- Follow-up: after simplify / downsample / pose-normalize, `active` (the object the right panel edits) now switches to the newly created object instead of staying on the source (4 sites in `main.ts`, was `active = activeFile()`).

## Verification
- `cargo check`, `npm run build` (tsc + vite) pass. User tested in the browser: simplify works without login, label colors correct after the fix; the active-object switch to the newly created object was also confirmed correct by the user.

## Not done
- `downsample` still uses the same guard (writes `downsamples.csv`); not changed.
- Result vanishes on reload; JSON transport is slower than binary for very large meshes.

## Files
`src/simplify.rs`, `web/src/main.ts`, `web/src/i18n.ts` (`smNotSaved`), `web/dist`, `README.md`, `doc/Versions.md`, `Cargo.toml` 2.4.10.
