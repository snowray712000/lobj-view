# 2.6.6: CT radiotherapy schematic (trial)

## Request
Make a radiation delivery schematic from the RTPLAN (LUNG003); user asked about machine model, beam type, VMAT, FF vs FFF.

## Done
- `src/rt.rs`: `/api/ct-rt` finds RTPLAN + plan RTDOSE with the CT's FrameOfReferenceUID in the folder, its parent and siblings; `/api/ct-dose` returns the grid as i16 cGy.
- `web/src/ct-rt.ts`, `ct-rt-geom.ts`: arc colored by MU/degree, MLC beam, skin and 95/80/50% dose isosurfaces (ct-mc marching cubes), beam's eye view, playback.

## Data (LUNG003)
Varian TrueBeam, VMAT, 2 arcs, 6 MV FF (PrimaryFluenceMode STANDARD), 600 MU/min, 60 Gy / 30 fx, 544.4 MU/fx, plan UNAPPROVED.

## Verified
- Angle convention: 98.7% of open MLC area falls inside the 95% dose projection; gantry and/or collimator sign flipped gives 77-88%.
- Headless Chromium UI test on LUNG003. Not tried on a real GPU.

## Notes
- Only HFS with couch 0 is handled; other plans show a warning.
- Under SwiftShader, three.js WebGPURenderer loses the device when presenting to a canvas; shim `getContext("webgpu")` (see 261222e) or use forceWebGL to test.
