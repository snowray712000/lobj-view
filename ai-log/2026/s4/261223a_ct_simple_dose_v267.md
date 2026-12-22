# 2.6.7: simplified photon dose on the CT tab (trial)

## Request
Simplified version first: show the dose of a chosen control point, then compare with RTDOSE.

## Done
- `web/src/ct-dose-calc.ts`: WebGPU compute. Per segment between control points: blurred MLC fluence map (3 mm sigma, 1.5% leakage) x inverse square x depth dose by radiological depth; 1 cGy/MU at 101.5 cm. Grid = every 2nd RTDOSE node.
- `web/src/ct-dose-view.ts`: slice overlay (axial / coronal / sagittal), simplified / RTDOSE / difference, stats.
- Parameters are textbook-like 6 MV FF values, not fitted to any RTDOSE.

## Results (difference as % of prescription, region RTDOSE >= 50%)
| case | 95% region mean | mean abs diff | within 5% |
|---|---|---|---|
| LUNG003 | +0.7% | 3.8 | 74% |
| LUNG004 | -2.9% | 4.6 | 57% |
| LUNG005 | -2.5% | 4.9 | 49% |

## Verified
Headless Chromium, SwiftShader WebGPU (whole plan about 3 s); not tried on a real GPU. Canvas presentation of three.js shimmed as in 261222f.

## Next candidates
Output factors, lateral scatter (pencil beam / collapsed cone), couch handling.
