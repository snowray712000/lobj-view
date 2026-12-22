# 2.6.10: pencil beam dose model

## Request
Try a pencil beam on top of the existing simplified models.

## Done
- `web/src/ct-dose-pencil.ts`: Nyholm et al. 2006 kernel (A, a, B, b from TPR20/10), exact pixel integrals, FFT convolution of each segment's fluence at 8 depths.
- `ct-dose-calc.ts`: model `pencil` (default); dose = MU x inverse square x central-axis 10x10 curve x convolved ratio at radiological depth.
- Coefficients copied from the MIT-licensed github.com/ringholz-j/equivalent-square-calculator; the 2011 corrigendum was not checked. TPR20/10 computed back from the kernel: 0.657 for input 0.667.
- TPR 0.667, source sigma 2 mm: chosen beforehand, not adjusted after seeing results.

## Results (region RTDOSE >= 50%, % of prescription)
| case | 95% region mean | mean abs diff | within 5% | lung | soft tissue + bone | within 5% after global scaling |
|---|---|---|---|---|---|---|
| LUNG003 | +4.7 | 3.5 | 77% | 55% | 96% | 88% |
| LUNG004 | +4.0 | 3.3 | 81% | 49% | 95% | 91% |
| LUNG005 | +3.8 | 3.2 | 81% | 52% | 96% | 89% |

Unfitted scatter model (2.6.8) was -9.0 / -5.6 / -7.8 at 95%; the fitted one (2.6.9) is still closer overall on 003 and 005.

## Next candidate
Lateral density scaling of the kernel in lung, or collapsed cone.

## Verified
Headless Chromium + SwiftShader (10-15 s per plan); no real GPU.
