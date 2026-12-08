# 2.2.3: backend curvature (`curvature-dir`)

Date: 2026-12-08. Project: `lobj-view`. Version 2.2.3.

## Context
- Earlier question: is it worth precomputing per-vertex curvature before deciding on downsampling vs pose normalization? Answer given: yes for rigid pose normalization (curvature is invariant; a uniform scale `s` only rescales by 1/s), and for any downsample that picks a subset of original vertices (curvature is inherited). Only methods that create new vertices need interpolation / recompute.

## User request
- Compute the 凸凹 (signed) curvature on the backend, in tmux, with smoothing ×1 and clip p75. The user assumed the backend already had the algorithm.

## Findings before coding
- It did not: curvature existed only in the frontend (`web/src/curvature.ts`, `doc/curvature.md`). The backend had only `downsample::vertex_normals`. User chose "port to Rust", whole folder, sidecars in a separate output folder.

## Decisions & rationale
- `src/curvature.rs` is a line-by-line port of the frontend: `smooth_normals` (self + neighbours along triangle edges, renormalise, positions unchanged), `signed_curvature` (mean of κ_edge = Δn·e/|e|² over triangle edges), nearest-rank percentile. Normals: the file's own normals if present, otherwise area-weighted `vertex_normals` (same fallback as the viewer, which uses file normals or `computeVertexNormals`).
- Output per mesh: `<out>/<relative path>.curv.npy` (float32, length = vertex count, hand-written NPY v1.0 — no new dependency) plus `<out>/curvature.csv` (path, vertices, `clip_a`, ms, status, error).
- **The npy stores unclipped values.** Clip p75 only affects colouring (±a with a = p-th percentile of |κ|), so `clip_a` goes to the csv and `clamp(v, -a, a)` recovers the clipped values. Ask again if the clipped values should be stored instead.
- Resumable: existing sidecar is skipped unless `--overwrite`; written via temp file + rename. 16 threads, same pattern as `pose-dir`.
- Input folder `/home/shared/訓練原始資料` was my choice (user gave no path); the output folder `/home/shared/訓練原始資料_curv` is a sibling, so the source data is untouched. `_aligned`, `_crops`, `_lr_backup` were not processed.

## Verification
- 3 unit tests: sphere R = 5 gives 0.2 (= 1/R) with smoothing ×0 and ×10; npy header alignment; percentile nearest rank.
- `lower_00OMSZGW_.lobj2`, smoothing ×1: |κ| p50 0.293, p75 0.645, p90 1.281, p99 4.04, no NaN — p90 / p99 match the numbers in `doc/curvature.md` (1.28 / 4.0). Per-vertex frontend vs backend comparison was **not** done.
- Full run in tmux session `curv` (release build): 3532 .lobj2, 3532 ok, 0 error, 1.4 GB of npy, 4.3 s wall (avg 19 ms per file, 68 s CPU over 16 threads). Log: `/home/shared/curv_run.log`.

## Usage
```
lobj-view curvature-dir <dir> --out <out> [--smooth 1] [--clip 75] [--overwrite] [--limit N]
```
