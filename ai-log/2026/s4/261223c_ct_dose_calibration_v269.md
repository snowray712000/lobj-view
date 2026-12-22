# 2.6.9: output calibration for the simplified dose

## Request
Fit the output factor on one case and validate on the other two.

## Done
- `MODEL.calibration = 1.098` (LUNG003, chosen before the run), checkbox in the RT panel, scatter model only.

## Results (scatter model, region RTDOSE >= 50%, % of prescription)
| case | role | 95% region mean | mean abs diff | within 5% |
|---|---|---|---|---|
| LUNG003 | fit | -0.0 | 1.9 | 95% |
| LUNG004 | validation | +3.7 | 3.3 | 82% |
| LUNG005 | validation | +1.3 | 1.9 | 96% |

Basic model on 004 / 005: mean diff 4.6 / 4.9, within 5% 57 / 49%.

## Caveat
All three cases come from one dataset and planning system; not evidence the factor transfers elsewhere.

## Verified
Headless Chromium + SwiftShader; no real GPU.
