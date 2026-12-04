# Pose AI in Rust: ONNX + tract (2.0.11)

Date: 2026-12-04. Projects: `pose-ai` (`export_onnx.py`, `check_onnx.py`, `tract-spike/`) and `lobj-view` (`src/pose_onnx.rs`, `src/pose_ai.rs`, viewer button, `pose-ai` subcommand).

## User request
- Step 7 needed a Python/PyTorch install on every machine. User asked: could Rust just read the weights and run the model? Agreed plan: export to ONNX, try tract (pure Rust) first, then wire it into lobj-view ("接進 lobj-view").

## Decisions & rationale
- **tract over ort / hand-written candle**: pure Rust keeps the single-exe + musl cross-build story; ONNX keeps the model swappable. Hand-written inference would need our own optimized matmul; tract does that.
- **Model embedded** via `include_bytes!("../assets/pose.onnx")` (10 MB). Weights must be re-exported (`export_onnx.py`) and copied when retraining.
- **Export tweak**: tract's declutter failed on `gproj` → Expand → Concat → Conv1d. Rewrote the first seg layer as `W1·loc + W2·gp` (gp as per-sample bias, no expand). Math is identical; PyTorch outputs unchanged (`wrap vs model` diff 0).
- **Port, not bit-exact**: sampling/TTA/PCA reimplemented in Rust with SplitMix64. Eigen decomposition reuses `pose::eig_sym3`; polar projection of the TTA mean uses eig of MᵀM (no SVD crate). Vertex mask = brute-force nearest sample point, multi-threaded.
- **API**: `POST /api/pose-ai/run` writes the sidecar; existing sidecar returned unless `overwrite` (keeps reviews). UI re-run asks for confirmation when a review exists. Unknown jaw → 422 with message; UI has an auto/upper/lower selector.
- CLI `lobj-view pose-ai` mirrors `infer.py` (sidecar + `poses_ai.csv`), also handles .obj / .ply through `lobj::load`.

## Results
- 16 real samples: tract vs PyTorch fp32 max output diff 0.006, 0 seg flips; onnxruntime vs PyTorch rot diff ≤ 0.03° (random-noise inputs differ due to kNN near-ties, real clouds don't).
- Speed (28 cores, release): tract 1.4 s / forward vs PyTorch CPU 0.067 s (20 threads); K=16 in parallel 2.6 s; end-to-end ~2.7 s / file (~14 s CPU).
- 40 val full arches through `pose-eval --pred`: 97.5% pass, rot median 1.97°, p90 4.5°, origin 0.74 mm (Python, 373 files: 96.8 / 1.52 / 0.47) — small sample, within noise. Not run on the full 373.
- curl: 404 before compute, compute 2.7 s, second call returns existing (0.6 ms), review survives re-run, missing header 403, .stl without jaw 422, with jaw identical to same-name .lobj2.

## Not done / not verified
- Browser UI of the new button; low-core CPU timing; full val-set run of the Rust path; Windows/macOS/musl builds with tract; kd-tree for huge meshes.
