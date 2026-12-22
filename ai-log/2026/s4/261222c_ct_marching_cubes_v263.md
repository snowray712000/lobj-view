# 2.6.3: CT isosurface with GPU marching cubes

## Request
Marching cubes on the CT tab, GPU version (user believed one already existed; none found in the workspace, three.js `MarchingCubes` is CPU only).

## Done
- `web/src/ct-mc.ts`: WebGPU compute, two passes (count, emit); triTable imported from three.js; CPU welds by edge id, optional largest component, converts to patient LPS mm (flips winding for a mirrored frame).
- `web/src/ct-3d.ts` preview, `POST /api/ct-mesh` (guarded, never overwrites), viewer `/?open=`.

## Verified (SwiftShader WebGPU, not a real GPU)
Sphere volume 33479 vs 33510, watertight; random noise watertight and same triangle count as a CPU count; LUNG004 bone 179,914 (1/2) and 632,326 (full) triangles, equal to CPU count.

## Findings
- `from` / `to` are reserved words in WGSL.
- TS DOM types lack `GPUBufferUsage` / `GPUMapMode` constants; `@webgpu/types` is not installed.
- On this server `nvidia-smi` cannot reach the driver and `/dev/dri` is missing.
- Headless SwiftShader makes the viewer's WebGPU renderer throw "Instance dropped" for any mesh; WebGL2 path is clean.
