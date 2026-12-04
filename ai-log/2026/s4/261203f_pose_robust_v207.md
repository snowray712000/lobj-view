# 2.0.7: pose normalization step 3 — label-free SVD baseline

Date: 2026-12-03. Project: `lobj-view`. Version 2.0.7.

## User request
- Steps 1 and 2 were done in other sessions; "接著實作 3": the SVD baseline without labels (3a pca-all, 3b sign heuristics, 3c upper bound with a tooth mask).

## Findings before coding
- 3a (`pca-all`) and the trivial 3c (`pca-teeth` = GT algorithm, error 0) already existed in 2.0.6, so step 3 became: explain the failures, fix them (3b), and make 3c meaningful.
- All `pca-all` up-flips (70 rows, trial 0) were in 240703 BCom (+1 in 240306). Those files are closed meshes (0 boundary edges, with a base), so the area-weighted normal sum is exactly 0 and the fallback "sum of vertex normals" depends only on mesh density.
- Sampled 160 files (numpy via `uv run --with numpy`, scratch scripts) and compared cusp-direction cues against the label truth (tooth centroid vs gingiva centroid along n0):
  closed: flat base 75/75, vertex normals 69/75, height skew 37/75, curvature 36/75; open: area normals 80/85 (others fail on the cue's 0.05 threshold), flat base 5/85.
- Plane tilt: trimming to the cusp-side half and refitting helped closed/based models a lot (240306 BCom p90 8.6° → 2.6°), but on Teeth3DS upper (open, palate) the area-weighted trim feeds back and gets worse (9.7° → 19° on 01F6WV5D). First full run with trim everywhere: pass 80%; so trim is applied only when the cusp direction did not come from area normals (= closed model).

## Decisions & rationale
- `PoseOpts { teeth_only, robust, dilate_mm }` + `normalize_opts`; `normalize` unchanged so GT / `pose-dir` / 2.0.6 numbers stay identical (verified: pca-all summary unchanged).
- `robust` only acts on the whole mesh (never on the GT teeth-only path). Flat-base rule requires the bigger side > 2% of area and > 2× the other side, otherwise falls back to vertex normals.
- 3c became `pca-teeth-d<mm>`: teeth + gingiva within geodesic distance d (Dijkstra over mesh edges from tooth vertices) — answers "how good must an AI tooth mask be for SVD to work". It measures sensitivity to mask leakage, not absolute accuracy (GT is the same algorithm).
- Viewer gets a "robust" checkbox (default on) and `robust` in `POST /api/pose`.

## Result (/home/shared/訓練原始資料, 3532 files, --rot 1, 93 s release)
| method | pass% | up flip% | rot med | rot p90 |
|---|---|---|---|---|
| pca-all | 90.35 | 1.96 | 4.01 | 9.90 |
| pca-robust | 92.62 | 0.28 | 3.65 | 8.90 |
| pca-teeth-d0.5 / d1 / d2 / d4 | 100 / 100 / 100 / 99.94 | 0 | 0.20 / 0.40 / 0.71 / 1.22 | 0.44 / 0.86 / 1.50 / 2.80 |

- 240703 BCom lower flips 5.07% → 0, upper 12.66% → 2.92%. Remaining: 108266 / 108272 / 121488 upper (flat area on the cusp side, pos ≈ 300 vs neg ≈ 1 — needs a visual check), Template20_lower_Stage1_step20 in 240306 (PCA picks a wrong axis, ~80°, eigenvalues close).
- Remaining whole-mesh error is mostly the forward axis (fwd p90 8.8° vs up p90 5.0°): the U fit is pulled by gingiva.
- Implication for later steps: on full arches, "AI predicts a coarse tooth mask, SVD computes the frame" is already accurate (even 2 mm leakage gives p90 1.5°). Partial scans (step 4) are where this needs re-testing.

## Verification
cargo test 46 (new: closed model uses flat base for lower/upper, robust is a no-op on open scans, geodesic dilation), tsc, vite build, curl on 108408_upper_01 (robust off: vertex-normals, lr 177°; on: flat-base, lr 2.3°). Not clicked in a browser.
