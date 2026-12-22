# 2.6.2: CT tab MPR + MIP

## Request
Add MPR (three planes) and MIP to the CT tab.

## Done
- `web/src/ct-volume.ts`: Int16 volume, `plane()` for the three axes with mip / minip / mean slab, z resampled by real slice positions.
- `web/src/ct.ts`: three views (single mode shows only the native one), linked crosshair (click to locate, drag still does window/level), slices downloaded into the volume on demand, all of them when MPR or projection is on.

## Verified
Node tests of the volume math (transpiled with tsc; node 22 here has no type stripping), headless Chromium via CDP on LUNG004 / LUNG005.
Full-thickness MIP on 512x512x134: ~55 ms (k, j axes), ~280 ms (i axis).

## Not done
Gantry tilt correction, oblique planes, touch gestures on a real tablet.
