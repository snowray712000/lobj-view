# 2.6.11: density-scaled pencil beam and collapsed cone

## Request
Try both fixes for the lung error and compare.

## Done
- `ct-dose-pencil.ts` / `ct-dose-calc.ts`: model `pencil-rho` — kernel stretched 1x/2x/4x (O'Connor), interpolated by local smoothed density.
- `ct-dose-ccc.ts`: model `ccc` (default). Point kernel `ct-dose-kernel.ts` transcribed from MIT-licensed samuelpeet/conehead `kerneldata/varian_6.csv` (EDKnrc, Varian 6 MV; units not stated, normalised by the total). Columns are smooth across angles except next to 180 deg.
- 8 polar bins x 8 azimuths, two exponentials per bin (fit error 1-6% of cumulative). TERMA grouped per 10 deg gantry. Single effective mu = 0.050 /cm from TPR20/10 = 0.667; absolute scale from a water phantom run (1 cGy/MU).

## Results (region RTDOSE >= 50%, % of prescription; 003 / 004 / 005)
| model | 95% region mean | mean abs diff | within 5% | lung within 5% | time (SwiftShader) |
|---|---|---|---|---|---|
| pencil | +4.7 / +4.0 / +3.8 | 3.5 / 3.3 / 3.2 | 77 / 81 / 81 | 55 / 49 / 52 | 10-16 s |
| pencil-rho | -0.2 / +1.6 / +0.4 | 1.7 / 1.6 / 1.7 | 99 / 96 / 98 | 98 / 91 / 94 | 17-26 s |
| ccc | -1.0 / +1.8 / +1.6 | 1.5 / 2.4 / 2.0 | 97 / 94 / 96 | 99 / 98 / 98 | 8-12 s |

Water phantom (CCC, SSD 100, 10x10): depth dose 69.5% at 10 cm, 40% at 20 cm (rel. 1.5 cm).

## Not done
Spectral hardening, off-axis softening, electron contamination, kernel tilt with ray divergence.

## Verified
Headless Chromium + SwiftShader; no real GPU.
