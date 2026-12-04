# Pose normalization step 6 — hybrid refine (`pose-ai/refine.py`)

Date: 2026-12-03. Project: `pose-ai` only (lobj-view code unchanged, version stays 2.0.9).

## User request
- "從別的 session 已完成 5 之前的步驟了，請進行 step 6": AI coarse alignment + geometric (SVD / ICP) refinement.

## Decisions & rationale
- GT (pose.rs) = area-weighted PCA on tooth triangles, origin = tooth centroid, z = smallest axis, y = in-plane axis from the U fit. So for full arches, refinement = repeat that PCA on the AI-predicted tooth mask, and let the AI choose the signs and which in-plane axis is forward (gPCA: network before PCA, no 180° flips).
- For partial scans the partial's own PCA is not the arch frame (pca-gt on partials: 0–48% pass), so a different refiner is needed → tried multi-atlas ICP.
- TTA: K random subsets × random SO(3), chordal mean via SVD projection; tooth probability accumulated over all 4096 points (each pass sees 2048).
- Full/partial detection: |TTA origin − predicted tooth centroid|. Full: median 1.6 mm (p90 2.8); partial: 14–24 mm. Threshold 6 mm → full recall 99.5%, partial misdetected 0.03%.
- Atlas ICP: 64 training full arches per jaw (GT mask, GT frame, 3000 pts), query = predicted tooth points (1500) in TTA frame, 30 iters trimmed (80%) Umeyama with scale clamp 0.85–1.15, top-8 by residual averaged. GPU, torch only (no scipy).

## Results (val 3728 samples / 373 files; pass% / rot median / origin median mm)
| crop | AI single | TTA K=16 | atlas (K=8 init) | **hybrid (full pca + partial tta)** |
|---|---|---|---|---|
| full | 82.6 / 6.12 / 2.2 | 88.2 / 3.82 / 1.6 | — | **94.4 / 2.55 / 0.83** |
| ant | 71.3 / 7.42 | 76.7 / 6.04 | 72.1 / 6.21 | 76.7 / 6.04 / 2.2 |
| q-r | 74.3 / 6.95 | 82.0 / 5.62 | 80.7 / 5.87 | 82.0 / 5.62 / 2.2 |
| q-l | 74.8 / 6.84 | 79.6 / 5.76 | 79.1 / 6.25 | 79.6 / 5.76 / 2.3 |
| post-r | 71.8 / 7.48 | 77.7 / 6.40 | 72.7 / 6.97 | 77.7 / 6.40 / 2.6 |
| post-l | 74.1 / 7.47 | 78.4 / 6.51 | 70.6 / 6.75 | 78.4 / 6.51 / 2.7 |
| rand3 | 54.7 / 9.32 | 64.7 / 8.05 | 55.1 / 9.27 | 64.7 / 8.05 / 3.2 |
| rand5 | 69.4 / 7.45 | 77.1 / 6.68 | 72.0 / 6.97 | 77.1 / 6.68 / 2.5 |

- Same val files, SVD full mesh: full 88.7 / 4.35 / 8.7, partial 0–33%.
- Flips 0% everywhere (post-r AI single 0.3%).
- `pose-eval --pred refine-k16/pred_val_hybrid.csv` (on the original meshes) matches the Python numbers (full 94.4 / 2.55 / 0.83, rand3 trial-0 64.6 / 8.00).
- Full pca error is almost all forward (up median 0.36°). pca-gt on the same 4096 samples: 99.7% / 1.65° → ~1.6° is sampling noise of the in-plane eigenvectors, not the mask.
- Not an eigenvalue-ratio problem: failures (5.6%) spread over λ2/λ1 0.5–0.75 (median 0.51).
- Gate "fall back to TTA if pca–tta angle > g" lowers pass for every g (6°: 89.0%, 15°: 92.0%, none: 94.4%) → not used.
- Atlas ICP with GT init: 83% / 5.56° on 200 samples (rand3 7.3°, post 6–7°) → template shape variance alone costs ~5°; atlas cannot beat TTA. blend (TTA + atlas mean) K=8: 76.0% vs TTA K=8 75.8%, +35 min → not used.
- TTA spread (max angle of a pass to the mean) as confidence: top 5% spread → 48% pass vs ~80% otherwise.
- Cost: TTA K=16 454 s for 3728 samples (~0.12 s each, CPU-side index sampling dominates); atlas ICP ~0.6 s/sample.

## Files
- `pose-ai/refine.py` (new): methods ai / tta / pca / pca-gt / atlas / blend / hybrid; defaults K=16, atlas off, hybrid partial = tta; `--atlas-init-gt` diagnostic.
- `pose-ai/README.md`: step 6 section.
- Runs: `pose-ai/runs/v2-2048/refine-k16/` (default config, + `eval/` from pose-eval), `refine-k8-atlas/` (atlas experiment); logs `refine-k16.log`, `refine-k8-atlas.log`.
- `lobj-view/doc/TODO.md`, `ai-log/index.md`.

## Not done / not verified
- Full-arch PCA on full mesh vertices (expected to remove most of the 1.6° sampling floor).
- No real partial IOS / unlabeled .stl tested; inference still Python only (step 7).
- Single model / seed; rand3 still 65% pass.

## Follow-up: full-arch PCA on mesh vertices (`pca-mesh`, now the hybrid default)
- User request: "改用網格頂點".
- Method:
  - Map each sample key to its mesh with the same key rule as prep.py (crops.csv; `--src` / `--crops`).
  - Give each mesh vertex the tooth probability of its nearest inferred sample point (GPU cdist in chunks).
  - Keep the triangles whose three vertices are all tooth, then run area-weighted PCA on the triangle centroids, exactly like pose.rs `wpca`.
  - Signs and the forward axis still come from the TTA axes.
  - This runs only for samples detected as full (372 meshes, 15 s).
- Check: pca-mesh-gt (GT label mask) = 0.00° on all 371 detected full arches. The 2 full arches not detected as full fall back to TTA, which gives 99.5%. So the pipeline reproduces GT exactly.
- Result on full arches:
  - pca (4096 samples): 94.4% / 2.55° / p90 7.6° / 0.83 mm.
  - **pca-mesh: 96.2% / 1.62° / p90 5.9° / 0.51 mm**. <5°: 76.7% → 86.6%. up median 0.27°.
  - pose-eval cross-check (`refine-mesh/eval`) matches: 96.25 / 1.63 / 0.51 mm. Lower 93.4% / 1.99°, upper 99.4% / 1.22°, max 19.9°.
- Partial rows are unchanged, because partials use TTA.
- Run: `pose-ai/runs/v2-2048/refine-mesh/` (default config) and `refine-mesh.log`.
