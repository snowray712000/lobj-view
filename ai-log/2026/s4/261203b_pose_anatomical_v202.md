# 2.0.2: pose normalization → anatomical frame, user's PCA / normals / U-fit pipeline

Date: 2026-12-03. Project: `lobj-view`. Version 2.0.2.

## User request
- 2.0.1 looked wrong on `訓練原始資料/240703_241018_229_BCom/120984/` (has upper + lower).
- User's earlier method (reference, not mandatory): simplify mesh to ~2000 vertices (curvature-adaptive) → SVD/PCA, shortest axis = z → sum of vertex normals decides cusp direction (teeth are denser) → 2nd-order fit of the U decides front/back → upper/lower decides the final unique rotation. Whole mesh used before; teeth only will be more accurate later.

## Diagnosis
- 120984 is already anatomical: lower crowns above gingiva (+Z), upper crowns below (−Z), incisors +Y. But lower right (4x) is at +X while upper right (1x) is at −X: upper labels vs geometry are left/right opposite.
- 2.0.1 flipped the upper to cusps-up and derived x from label left/right pairs, so the upper came out front/back reversed (check 180°).
- Misread of "上顎咬合面朝下，下顎咬合面朝上…其實都一樣": the intended final frame is anatomical (upper cusps down), same procedure for both.

## Decisions & rationale
- Frame: z = head, lower occlusal +z, upper −z; y = forward; x = y × z = patient right; origin = area-weighted centroid.
- Area-weighted PCA on triangle centroids instead of simplification: same goal (density independence), simpler.
- Cusp direction: area-weighted normal sum (open crown shell points to cusps); if |sum| < 5% of area (closed model with base — 120984 whole mesh sums to 0) fall back to plain vertex-normal sum (user's density argument).
- Front/back: weighted quadratic fit in both principal-axis orientations, the lower residual wins; forward = −sign(a) along the dependent axis. `fit_ratio` reported.
- Labels no longer drive orientation; they only choose triangles (teeth only, toggle) and jaw, and give `lr_deg` (right teeth − left teeth vs +x) as a data QA check.
- Unlabeled files work; jaw from the card / filename regex sent by the frontend.

## Verification
- cargo test 7 pose tests (synthetic upper/lower × labeled/unlabeled with outward normals, whole mesh ≈ teeth only, eig, errors).
- curl: 120984 six files → near-identity rotations, upper lr ≈ 179°; whole mesh vs teeth < 4°.
- Sample of 32 files: Teeth3DS upper/lower lr 1–4°; ACom / BCom lower 0–15°, upper 168–179° → systematic label/geometry left-right mismatch in those uppers (reported to user, not fixed).
- tsc, vite build. Not tested in the browser.
