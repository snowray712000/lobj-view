# 2.0.6: `pose-eval` error metrics for pose normalization

Date: 2026-12-03. Project: `lobj-view`. Version 2.0.6.

## User request
- Step 1 (label-based canonical frame, `pose-dir`) was done in another session; "接著規畫並實作第2步": error metrics and an evaluation tool.

## Decisions & rationale
- GT = `pose::normalize(teeth_only = true)`; only files with label left/right verdict `ok` and fit_ratio ≤ 0.7 count (others `gt_skip`).
- Trials: trial 0 = original pose, then `--rot` random rigid motions (uniform SO(3) + ±50 mm). Deterministic from (path hash, seed, trial) so results are reproducible and thread-order independent. Methods run on the moved mesh; the result is moved back and compared in original coordinates. SVD methods are equivariant so this mostly matters for AI later, but it also verifies that.
- Metrics: up/fwd axis angles (>90° = sign flip), sign-agnostic axis angles (separate "axis tilted" from "direction chosen wrong"), geodesic rotation error, origin offset in the GT frame (method origins differ by definition, so a systematic offset is expected), pass = rot < tol (10°).
- Built-in methods `pca-all` (labels stripped, whole mesh — the Teeth3DS-style baseline, step 3a) and `pca-teeth` (= GT algorithm, sanity check / upper bound for "perfect tooth mask"). External predictions via `--pred` in poses.csv format (original coordinates, trial 0 only) so the Python AI can be scored by the same tool.
- Outputs `pose_eval.csv` (one row per file × method × trial) and `pose_eval_summary.csv` (method × top folder × jaw, plus `*` totals).

## Result (/home/shared/訓練原始資料, 3532 files, --rot 3, 29 s release)
- gt_skip 9 (all fit_ratio > 0.7). pca-teeth: 0 error under rotation. pred:poses: ≤ 0.07° (csv rounding). pca-all trial differences ≤ 0.001° (equivariant).
- pca-all overall: pass 90.4%, up flip 1.96%, fwd flip 0.03%, rot median 4.0°, p90 9.9°.
- Teeth3DS: pass 87–89%, no up flips — the whole mesh (gingiva) tilts the plane ~5°.
- 240703_241018_229_BCom: up flips upper 12.7%, lower 5.1% — to investigate in step 3 (suspect closed models with a base defeating the normal-sum cusp direction).

## Verification
cargo test (5 new: deterministic rotations, frame_back inverse, flip detection, csv split, percentile), release build, real run above. No UI.
