# 2.6.8: lateral scatter in the simplified dose model

## Request
Improve the model (lateral scatter, field output factor).

## Done
- `ct-dose-calc.ts`: double-Gaussian pencil-beam style fluence factor (narrow + density-widened scatter), DLG 1.5 mm, small head scatter factor, normalised to 10x10 cm in water. Old model kept as "basic".
- Parameters fixed beforehand from typical magnitudes; not adjusted after seeing results.

## Results (basic -> scatter; region RTDOSE >= 50%, % of prescription)
| case | 95% region mean | mean abs diff | within 5% | within 5% after global scaling | scale |
|---|---|---|---|---|---|
| LUNG003 | +0.7 -> -9.0 | 3.8 -> 6.9 | 74 -> 27 | 68 -> 95 | 1.098 |
| LUNG004 | -2.9 -> -5.6 | 4.6 -> 4.3 | 57 -> 65 | 84 -> 96 | 1.059 |
| LUNG005 | -2.5 -> -7.8 | 4.9 -> 6.2 | 49 -> 34 | 75 -> 97 | 1.084 |

Shape improved in all three; absolute level got worse (LUNG004 mean diff slightly better). The basic model's good level was partly cancelling errors.

## Next candidate
One output calibration factor fitted on one case, validated on the other two (user's decision).

## Verified
Headless Chromium + SwiftShader (5-8 s per plan); no real GPU.
