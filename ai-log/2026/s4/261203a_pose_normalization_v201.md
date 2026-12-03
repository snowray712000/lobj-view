# 2.0.1: pose normalization prototype (label-based GT frame)

Date: 2026-12-03. Project: `lobj-view`. Version 2.0.1.

## User request
- Step 1 of the pose-normalization plan (SVD vs AI; AI later for partial scans): compute the canonical frame from FDI labels.
- UI named 「姿態正規化」, in the right panel like downsample, acting on the active object and producing a new object.
- Computed in the Rust backend, not the frontend.
- Upper occlusal faces down, lower faces up — "其實都一樣": one definition for both jaws.

## Decisions & rationale
- Frame: z = occlusal normal toward cusps for both jaws (upper ends up cusps-up too); y = forward; x = y × z (rotation only, never mirror), so +x = patient right (lower) / patient left (upper). Origin = mean of tooth centroids.
- Occlusal plane = PCA of per-tooth centroids (not all vertices) so gingiva / study-model base do not bias it.
- z sign: tooth-vertex mean must be on +z side of gingiva (label 0) mean; fallback area-weighted tooth triangle normals.
- First version used y = anterior(1–3) − posterior(4–8). On case-test upper_00OMSZGW_ (missing 26, 27) its left/right check was 39° off. Switched to left/right tooth pairs (same number both sides): sum of unit(left − right) → lateral axis, y = z × x. Upper and lower y axes of the same patient now agree. Anterior−posterior kept as `check_deg` (tens of degrees normal with asymmetric gaps; > 90° flagged as flipped). Used as y only when there are no pairs (one side only).
- Backend returns a column-major 4×4 matrix; frontend clones the source geometry and applies it (same vertex order from `lobj::load`). No CSV / file written (can add later for step 7: store per-file transform).
- Pose-derived objects get `poseFrom`; the pose box is hidden on derived objects.

## Verification
- cargo test: synthetic upper / lower arches under a rigid transform, asymmetric missing teeth (26, 27) keep y, eigen decomposition, both-jaws / too-few-teeth errors.
- curl on case-test: lower 14 teeth 7 pairs check 2.6°; upper 12 teeth 5 pairs check 25.3° (expected from missing 26/27); .stl / unlabeled → 422 message; missing header → 403.
- tsc, vite build. Not tested in the browser.
