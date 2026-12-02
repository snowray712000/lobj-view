# 1.30.1: downsample "area + random"

Date: 2026-12-02. Project: `lobj-view`. Version 1.30.1.

## User request
- Implement the second sampling method, area-weighted random ("面積+隨機"), as version 1.30.1 (UI already planned in 1.28.5).

## Decisions & rationale
- Triangle chosen by binary search on cumulative area (zero-area triangles never picked); point inside by `(1-√r1)A + √r1(1-r2)B + √r1·r2·C`.
- Label / colour source = vertex of the sample's own triangle with the largest barycentric weight — no spatial nearest neighbour, so close-but-disconnected teeth cannot leak labels.
- `Method::run` now returns `Samples { indices, points?, faces? }`; API adds `points` (flat xyz) and `faces` only for in-triangle methods. Frontend uses `points` for coordinates when present, `indices` for colour / label. Ready for later FPS / Poisson-elimination on an area-oversampled set.

## Verification
cargo test (new area test: area proportion, degenerate excluded, label vertex in own triangle, reproducible), tsc, vite build, curl on a 180k-vertex lower jaw, 10k points: random-vertex nn_var 0.0369 vs area-random 0.0297. Not yet tested in the browser.
