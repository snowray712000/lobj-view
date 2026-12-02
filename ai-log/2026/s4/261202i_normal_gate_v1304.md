# 1.30.4: downsample normal condition

Date: 2026-12-02. Project: `lobj-view`. Version 1.30.4.

## User request
- Add the normal-vector condition so close but facing surfaces (interdental gaps) do not suppress each other, as 1.30.4.

## Decisions & rationale
- `Gate { normals, cos }`: points i, j interact only if n_i·n_j > cos(normal_deg); zero normals always interact. 0 or ≥180 = off. API `normal` (default 0 so old requests are unchanged); UI default 90; CSV `normal=`.
- Vertex FPS uses area-weighted vertex normals; area-fps / area-yuksel use the face normal of each oversampled point (computed only when the gate is on).
- FPS: incompatible pairs skip the distance update (pruning stays valid since dist only decreases). Bug found by the facing-plates test: the heap must start with every point at ∞, otherwise points incompatible with all chosen points were never pushed and never picked. Gated FPS still equals the naive version (tested).
- Yuksel: incompatible pairs get weight 0; normals permuted along with the grid-ordered points.

## Findings
- Coverage metric (200k reference points, distance to nearest same-side sample, normals within 90°), 10k points ×10: p99.9 0.84–0.94 → 0.57–0.62 with the gate; 2048 points 1.95–2.70 → 1.27–1.41; means unchanged. 3D NN CV rises from ~0.11 to 0.17–0.21 (samples on both sides of gaps / thin edges sit close in 3D) — expected, so CSV nn_var is not comparable between gate on and off. Time +5–30%.

## Verification
cargo test 28/28 (new facing-plates test: per-plate CV with gate < 0.7× without, 200/200 split, gated FPS == naive), tsc, vite build, curl (normal accepted, 200 rejected, CSV logs normal=). Not tested in the browser.
