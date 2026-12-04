# Pose normalization step 7 — production inference + review (2.0.10)

Date: 2026-12-03. Projects: `pose-ai` (new `infer.py`; `refine.py` 1-line fix) and `lobj-view` (new `src/pose_ai.rs`, viewer panel).

## User request
- "在其它 session 已作完 實作6了，請接著作 step 7": hook pose normalization into the real preprocessing — per-file 4×4 transform without changing the mesh, viewer display, accept / reject to collect bad cases for retraining.

## Decisions & rationale
- **Sidecar, not a rewritten mesh**: `<mesh>.pose.json` next to the mesh. Original stays untouched; downstream (segmentation prep) applies `matrix`. Same `matrix` convention as `/api/pose` (column-major, original → canonical, p' = R (p − origin)) so the viewer reuses one code path (`addPosed`). Checked numerically: matrix·origin = 0, matrix·(origin + y) = (0,1,0).
- **One json per file** (not one csv per folder) so the viewer can read / write a single file and reviews survive reruns. `poses_ai.csv` is also written (poses.csv columns + jaw / scan / method / spread / low_conf / review) so `pose-eval --pred` works directly.
- **Rerun safety**: files with a sidecar are skipped by default (keeps human review); `--overwrite` recomputes and clears `review`.
- **Review API only edits `review`** (`{status, note, at}` or null), keeps every other field, writes tmp + rename. Read endpoint uses the same guard as `/api/pose` (local or `--admin`); write additionally needs `X-Lobj-Requested`.
- **Low confidence** = TTA spread ≥ 12.4° (step-6 val p95; that bin passes only 48%).
- **Jaw**: tooth labels > file name (upper/lower/maxill/mandib/上顎/下顎) > `--jaw`; otherwise error. Tried "infer both jaws, keep the lower TTA spread": full 71/120, partial 75/150 correct (partial pass 34%) → no better than chance, the model trusts its jaw input. Kept only as `--guess-jaw` (always low_conf).
- Formats: .lobj2, .lobj (same binary layout; old labels not used for jaw), .stl (binary/ASCII, vertices merged with np.unique). .ply / .obj not supported (convert first).

## Results
- Val 373 full arches (fresh sampling, independent of the step-6 npz), `pose-eval --pred poses_ai.csv`: **96.8% / rot median 1.52° / p90 5.81° / origin 0.47 mm**, flips 0% (lower 94.4%, upper 99.4%); step 6 was 96.2 / 1.62 / 0.51. 36 s for 373 files (~0.1 s each on RTX 4070 SUPER).
- 600 random val crops: ant 82%, q 76–84%, post 82–86%, rand3 64%, rand5 76%; misdetected as full ≤ 0.8% — consistent with step 6.
- case-test: .stl and the same-name .lobj2 give identical poses. lower_00OMSZGW_ is 19° off (up 8°); pca-all on it is also bad (up 9.5°) — odd file, not investigated.
- curl on a debug server (port 8177, copy of case-test in scratchpad): read ok, missing sidecar 404 with hint, reject with note, missing header 403, `../` path 404; `.pose.json` does not show in the file list; `infer.py --reviews` → reviews.csv (accept 1, reject 1, unreviewed 3); rerun skips all 5.
- cargo test 52 (new: sidecar name, review keeps fields / rejects bad status, ISO time shape); tsc + vite build ok.

## Files
- `pose-ai/infer.py` (new), `pose-ai/README.md` (step 7 section), `pose-ai/refine.py` (copy mesh vertices before torch: read-only numpy warning).
- `lobj-view/src/pose_ai.rs` (new), `src/main.rs` (mod + router), `web/src/main.ts` (`buildPoseAi`, `addPosed`), `web/src/i18n.ts` (zh/en/vi `poseAi*`), `web/src/style.css`, `Cargo.toml` 2.0.10, README, doc/Versions.md, doc/TODO.md.

## Not done / not verified
- Viewer "AI pose" block not operated in a real browser (only API via curl, tsc / build).
- No "export canonical .lobj2"; no jaw classifier; rejected files only listed (no automatic retraining path); review state not shown in the file list.
