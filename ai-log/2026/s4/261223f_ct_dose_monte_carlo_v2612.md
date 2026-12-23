# 2.6.12: Monte Carlo dose on the GPU

## Request
Try Monte Carlo, after the simplified, pencil beam and collapsed cone models.

## Done
- `web/src/ct-dose-mc.ts`: WebGPU compute. Source = sample jaw / leaf rectangles by MU x area, gantry angle uniform within the control-point arc, gaussian source size. Photons: Woodcock tracking, Klein-Nishina, pair, photoelectric. Electrons / positrons: ~1 mm water-equivalent condensed history, ESTAR stopping power, gaussian multiple scattering. Water with CT density; score energy / density. 20 batches give the statistical sigma.
- Spectrum E*exp(-E/0.86), 0.1-6 MeV; 0.86 set from water TPR20/10 (0.668) only.
- Fixed a 2.6.6 bug: `rtView` was declared after first use, so /ct threw in the vite dev server.

## Water phantom (SSD 100, 10x10)
dmax 1.5 cm, D10 65.8%; output at 10 cm relative to 10x10 (E0 = 0.78 run): 4x4 0.85, 20x20 1.11.

## Against RTDOSE (not fitted)
5e7 photons, 003 / 004 / 005: 95% region -0.8 / +0.9 / -0.5%; >= 50% region mean abs diff 2.1 / 2.4 / 2.6%, within 5% 93 / 89 / 89% (noise ~1.4%). LUNG003 at 2e8: 1.8%, 96%.
Not better than collapsed cone (97 / 94 / 96% within 5%) on these cases.

## Not done
Bremsstrahlung photons, delta rays, electron contamination, head-scatter source, off-axis softening, bone composition.

## Verified
Headless Chromium + SwiftShader (2e8 photons: 330 s); no real GPU.
