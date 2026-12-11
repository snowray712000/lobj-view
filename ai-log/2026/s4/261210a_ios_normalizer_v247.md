# 2.4.7: IOS-Normalizer (Federico 2026) as a second pose model

Date: 2026-12-10. Project: `lobj-view`. Version 2.4.7.

## User request
- View tab, pose normalization: add the newest method from `papers/P2GW4MYK/ai-md/Federico_2026_RegTeeth.md`; if the authors released trained weights, download them and run inference in Rust with tract (ONNX).

## Findings
- Paper's IOS-Normalizer = PCA + small PointNet-style classifier over 4 classes (identity, 180° about x/y/z). Footnote 1 -> github.com/AImageLab-zip/IOS-Normalizer; README links the checkpoint (Google Drive, `best.pt`, 55.8 MB, `points: 16384`).
- Checkpoint is untrusted: loaded only with `torch.load(weights_only=True)` (a first attempt with `weights_only=False` was blocked, correctly).
- Exported with `pose-ai/export_normalizer_onnx.py` (re-declares the net; input 1x16384x3 -> logits 1x4); onnxruntime vs PyTorch max diff 7e-7.
- Frame relation to ours (60 labeled cases, Python prototype): lower identical; upper = x,z negated. All 60 consistent.

## Implementation
- `src/pose_norm.rs`: unit-sphere normalize, FPS 16384 (<=64000 random candidates, start index 0), PCA (descending, det fix), tract run, axes = B*F, project-frame map by jaw, origin = vertex mean. Same sidecar format (`method: "normalizer"`, `confidence` = softmax max).
- `pose_ai.rs`: `run_model(model, ..)`; `/api/pose-ai/run` takes `model`; CLI `pose-ai --model normalizer`.
- Web: model select next to the jaw select; info text shows class confidence instead of TTA spread (zh/en/vi).

## Result (val 373 full arches, pose-eval --pred)
- normalizer: pass 93.6%, rot median 2.90°, up-flip 2.4% (max 180°), origin 2.8 mm.
- own hybrid (k16): pass 94.4%, 2.55°, 0 flips, origin 0.83 mm.
- ~2.5 s/file (model ~46 GMAC, tract single thread); FPS is not the bottleneck.

## Open
- Embedded model adds ~56 MB to the exe (exceeds crates.io package limit). Browser UI not exercised, only curl + CLI. Possible combo: normalizer's 180° class as arbiter for the hybrid.
