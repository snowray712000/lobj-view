# 1.28.5: downsample (sampling trial) in the viewer

Date: 2026-12-02. Project: `lobj-view`. Version 1.28.5.

## User request
- Discussed mesh-based uniform downsampling for point-cloud segmentation training (area-weighted oversampling + FPS / Yuksel sample elimination; label transfer via the sample's own triangle vertices, not spatial nearest, to avoid cross-tooth errors).
- Right panel: downsample operation for the active object (method, point count, ≥2 params) → new point-cloud object; active object unchanged. Log each run to `downsamples.csv` (append, create if missing). Start with "random vertex". Must be implemented in the Rust backend, not the frontend.

## Decisions & rationale
- `POST /api/downsample` (src/downsample.rs) loads the file, samples, computes nearest-neighbour distance mean / variance (uniform grid), appends CSV, returns vertex indices; frontend reuses already-loaded positions / colors / labels.
- `downsamples.csv` lives one level above the case folder (it has a `case` column, so one file per dataset). UTF-8 BOM, params as `name=value` in param1–3.
- Point clouds render as InstancedMesh octahedra (WebGPU points are 1px), radius 0.3 × NN mean.
- Future area/FPS/Poisson methods will need to return coordinates + (face_id, barycentric).

## Verification
cargo test (4 new tests), tsc, vite build, curl end-to-end; user tested in browser OK.
