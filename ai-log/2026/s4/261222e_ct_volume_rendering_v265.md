# 2.6.5: CT volume rendering (trial)

## Request
Try item 5 of the suggested list: volume rendering on the CT tab.

## Done
- `web/src/ct-vr.ts`: WebGPU 3D texture (r16float) + fragment-shader ray marching, transfer-function presets (bone / skin / lung / see-through), HU shift, opacity, headlight shading, MIP, crop from three sides, table removal (per-slice largest region > -300 HU), half-resolution preview then a full render in 16 strips to an offscreen texture.
- First version used WebGL2; the user has a WebGPU client and saw the view go black on every parameter change. Likely (not reproduced): canvas resized on every draw plus one heavy full-resolution frame. Rewritten in WebGPU; canvas is only resized on layout changes.

## Verified
Headless Chromium with SwiftShader on LUNG004 / LUNG005, desktop and 400 px width; isosurface triangle count unchanged (179,914). Frame rate on a real GPU and on a tablet not measured.

## Notes
- Headless SwiftShader: WebGPU canvas screenshots are unreliable and `onSubmittedWorkDone` rejects. To verify, shim `getContext("webgpu")` to render into an own texture and read it back with `mapAsync`.
- Table removal also drops body parts detached from the trunk (raised arms).
