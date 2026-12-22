// GPU marching cubes（WebGPU compute shader；Lorensen & Cline 1987，三角形查表取自 three.js / Paul Bourke）。
// GPU 做兩趟：第一趟只數三角形（決定輸出緩衝區大小），第二趟輸出頂點。
// 之後在 CPU 依「邊編號」合併重複頂點、轉成病人座標，可選只留最大連通塊。不碰 DOM。

import { triTable } from 'three/addons/objects/MarchingCubes.js';
import type { Volume } from './ct-volume';

// TypeScript 的 DOM 型別有 WebGPU 的介面，但沒有這兩個執行期常數
declare const GPUBufferUsage: Record<'MAP_READ' | 'COPY_SRC' | 'COPY_DST' | 'UNIFORM' | 'STORAGE', number>;
declare const GPUMapMode: { READ: number };

export interface Mesh3 {
  positions: Float32Array; // nV*3
  indices: Uint32Array; // nTri*3
}

export interface McResult extends Mesh3 {
  /** GPU 兩趟 + 讀回的時間（ms） */
  gpuMs: number;
  adapter: string;
  /** 瀏覽器給的是軟體模擬的 adapter（不是實體 GPU） */
  software: boolean;
}

export interface McGrid {
  dims: [number, number, number];
  data: Int16Array;
}

/** 超過這個數量，瀏覽器端合併頂點與顯示會吃掉太多記憶體 */
const MAX_TRIANGLES = 8_000_000;

export class TooManyTriangles extends Error {
  constructor(readonly count: number) {
    super(`too many triangles: ${count}`);
  }
}

/** 面內每 f×f 個體素取平均（切片方向不動：CT 的層距通常本來就比像素大） */
export function downsample(v: Volume, f: number): McGrid {
  if (f <= 1) return { dims: [v.nx, v.ny, v.nz], data: v.data };
  const nx = Math.floor(v.nx / f);
  const ny = Math.floor(v.ny / f);
  const data = new Int16Array(nx * ny * v.nz);
  for (let k = 0; k < v.nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let sum = 0;
        for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) sum += v.data[(k * v.ny + j * f + b) * v.nx + i * f + a];
        data[(k * ny + j) * nx + i] = Math.round(sum / (f * f));
      }
    }
  }
  return { dims: [nx, ny, v.nz], data };
}

const SHADER = /* wgsl */ `
struct Params { dims: vec3u, iso: f32 }
struct Vert { pos: vec3f, id: u32 }
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> voxels: array<u32>;   // 每個 u32 裝兩個 i16
@group(0) @binding(2) var<storage, read> cases: array<i32>;    // 256 × 16
@group(0) @binding(3) var<storage, read_write> counter: atomic<u32>;
@group(0) @binding(4) var<storage, read_write> verts: array<Vert>;

const CORNER = array<vec3u, 8>(
  vec3u(0,0,0), vec3u(1,0,0), vec3u(1,1,0), vec3u(0,1,0),
  vec3u(0,0,1), vec3u(1,0,1), vec3u(1,1,1), vec3u(0,1,1));
// 12 條邊：起點角（座標較小的那端）與方向軸
const EDGE_START = array<u32, 12>(0u, 1u, 3u, 0u, 4u, 5u, 7u, 4u, 0u, 1u, 2u, 3u);
const EDGE_AXIS = array<u32, 12>(0u, 1u, 0u, 1u, 0u, 1u, 0u, 1u, 2u, 2u, 2u, 2u);

fn linear(p: vec3u) -> u32 { return (p.z * P.dims.y + p.y) * P.dims.x + p.x; }
fn voxel(p: vec3u) -> f32 {
  let i = linear(p);
  return f32(extractBits(bitcast<i32>(voxels[i >> 1u]), (i & 1u) * 16u, 16u));
}
fn cube_case(c: vec3u, val: ptr<function, array<f32, 8>>) -> u32 {
  var bits = 0u;
  for (var n = 0u; n < 8u; n++) {
    (*val)[n] = voxel(c + CORNER[n]);
    if ((*val)[n] < P.iso) { bits |= 1u << n; }
  }
  return bits;
}
fn triangles_of(bits: u32) -> u32 {
  var n = 0u;
  while (n < 5u && cases[bits * 16u + n * 3u] >= 0) { n++; }
  return n;
}

@compute @workgroup_size(4, 4, 4)
fn count(@builtin(global_invocation_id) c: vec3u) {
  if (any(c >= P.dims - vec3u(1u))) { return; }
  var val: array<f32, 8>;
  let n = triangles_of(cube_case(c, &val));
  if (n > 0u) { atomicAdd(&counter, n); }
}

@compute @workgroup_size(4, 4, 4)
fn emit(@builtin(global_invocation_id) c: vec3u) {
  if (any(c >= P.dims - vec3u(1u))) { return; }
  var val: array<f32, 8>;
  let bits = cube_case(c, &val);
  let n = triangles_of(bits);
  if (n == 0u) { return; }
  let base = atomicAdd(&counter, n) * 3u;
  for (var t = 0u; t < n * 3u; t++) {
    let e = u32(cases[bits * 16u + t]);
    let p0 = c + CORNER[EDGE_START[e]];
    let axis = EDGE_AXIS[e];
    var p1 = p0;
    p1[axis] += 1u;
    let a = voxel(p0);
    var pos = vec3f(p0);
    pos[axis] += (P.iso - a) / (voxel(p1) - a);
    verts[base + t] = Vert(pos, linear(p0) * 3u + axis);
  }
}
`;

let device: Promise<{ device: GPUDevice; adapter: string; software: boolean }> | null = null;

export function getDevice() {
  device ??= (async () => {
    if (!navigator.gpu) throw new Error('no-webgpu');
    const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!a) throw new Error('no-webgpu');
    const d = await a.requestDevice({
      requiredLimits: { maxStorageBufferBindingSize: a.limits.maxStorageBufferBindingSize, maxBufferSize: a.limits.maxBufferSize },
    });
    void d.lost.then(() => (device = null));
    const info = a.info;
    const adapter = info.description || [info.vendor, info.architecture].filter(Boolean).join(' ');
    return { device: d, adapter, software: /swiftshader|llvmpipe|software/i.test(`${adapter} ${info.architecture}`) };
  })();
  device.catch(() => (device = null));
  return device;
}

/** GPU 部分：回傳每個頂點的 [x, y, z（f32，索引座標）, 邊編號（u32）]，每 3 個頂點一個三角形 */
async function runGpu(grid: McGrid, iso: number) {
  const { device: d, adapter, software } = await getDevice();
  const t0 = performance.now();
  const max = Math.min(d.limits.maxStorageBufferBindingSize, d.limits.maxBufferSize);
  const voxelBytes = Math.ceil(grid.data.length / 2) * 4;
  if (voxelBytes > max) throw new TooManyTriangles(0);
  const made: GPUBuffer[] = [];
  const buffer = (size: number, usage: GPUBufferUsageFlags) => {
    const b = d.createBuffer({ size, usage });
    made.push(b);
    return b;
  };
  try {
    d.pushErrorScope('out-of-memory');
    d.pushErrorScope('validation');
    const params = buffer(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const u = new ArrayBuffer(16);
    new Uint32Array(u, 0, 3).set(grid.dims);
    // 體素是整數，閾值取 −0.5 讓頂點不會剛好落在體素上（避免退化三角形）
    new Float32Array(u, 12, 1)[0] = iso - 0.5;
    d.queue.writeBuffer(params, 0, u);
    const voxels = buffer(voxelBytes, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const whole = grid.data.length & ~1;
    d.queue.writeBuffer(voxels, 0, grid.data.buffer as ArrayBuffer, grid.data.byteOffset, whole * 2);
    if (grid.data.length & 1) d.queue.writeBuffer(voxels, whole * 2, new Int16Array([grid.data[whole], 0]));
    const table = buffer(triTable.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    d.queue.writeBuffer(table, 0, triTable.buffer as ArrayBuffer, triTable.byteOffset, triTable.byteLength);
    const counter = buffer(4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST);

    const module = d.createShaderModule({ code: SHADER });
    const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error');
    if (errors.length) throw new Error(`WGSL ${errors[0].lineNum}:${errors[0].linePos} ${errors[0].message}`);
    const groups = grid.dims.map((n) => Math.ceil(Math.max(0, n - 1) / 4));

    /** 跑一趟，把 src 前 size bytes 讀回來 */
    const pass = async (entryPoint: 'count' | 'emit', extra: GPUBindGroupEntry[], src: GPUBuffer, size: number) => {
      const pipeline = await d.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint } });
      const bind = d.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [params, voxels, table, counter].map((b, binding) => ({ binding, resource: { buffer: b } })).concat(extra as never),
      });
      const read = buffer(size, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
      d.queue.writeBuffer(counter, 0, new Uint32Array([0]));
      const enc = d.createCommandEncoder();
      const cp = enc.beginComputePass();
      cp.setPipeline(pipeline);
      cp.setBindGroup(0, bind);
      cp.dispatchWorkgroups(groups[0], groups[1], groups[2]);
      cp.end();
      enc.copyBufferToBuffer(src, 0, read, 0, size);
      d.queue.submit([enc.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      return read.getMappedRange().slice(0);
    };

    const count = new Uint32Array(await pass('count', [], counter, 4))[0];
    let out = new ArrayBuffer(0);
    if (count > MAX_TRIANGLES || count * 48 > max) throw new TooManyTriangles(count);
    if (count) {
      const verts = buffer(count * 48, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      out = await pass('emit', [{ binding: 4, resource: { buffer: verts } }], verts, count * 48);
    }
    const bad = (await d.popErrorScope()) ?? (await d.popErrorScope());
    if (bad) throw new Error(`WebGPU: ${bad.message}`);
    return { out, adapter, software, gpuMs: performance.now() - t0 };
  } finally {
    made.forEach((b) => b.destroy());
  }
}

/** 依邊編號合併重複頂點（開放定址雜湊；頂點數以百萬計，不用 Map） */
export function weld(out: ArrayBuffer): Mesh3 {
  const f = new Float32Array(out);
  const u = new Uint32Array(out);
  const n = u.length / 4;
  let bits = 4;
  while (1 << bits < n) bits++;
  const slots = new Int32Array(1 << bits).fill(-1); // 存新的頂點序號
  const ids = new Uint32Array(n);
  const positions = new Float32Array(n * 3);
  const indices = new Uint32Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const id = u[i * 4 + 3];
    let h = Math.imul(id, 0x9e3779b1) >>> (32 - bits);
    while (slots[h] >= 0 && ids[slots[h]] !== id) h = (h + 1) & ((1 << bits) - 1);
    if (slots[h] < 0) {
      slots[h] = count;
      ids[count] = id;
      positions.set(f.subarray(i * 4, i * 4 + 3), count * 3);
      count++;
    }
    indices[i] = slots[h];
  }
  return { positions: positions.slice(0, count * 3), indices };
}

/** 只留三角形最多的那一個連通塊（去掉床板、雜訊小碎片） */
export function largestComponent(m: Mesh3): Mesh3 {
  const nv = m.positions.length / 3;
  const parent = new Uint32Array(nv);
  for (let i = 0; i < nv; i++) parent[i] = i;
  const find = (x: number) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  const idx = m.indices;
  for (let t = 0; t < idx.length; t += 3) {
    const a = find(idx[t]);
    parent[find(idx[t + 1])] = a;
    parent[find(idx[t + 2])] = a;
  }
  const size = new Uint32Array(nv);
  let best = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const r = find(idx[t]);
    if (++size[r] > size[best]) best = r;
  }
  const map = new Int32Array(nv).fill(-1);
  const positions = new Float32Array(nv * 3);
  const indices = new Uint32Array(size[best] * 3);
  let count = 0;
  let at = 0;
  for (let t = 0; t < idx.length; t += 3) {
    if (find(idx[t]) !== best) continue;
    for (let c = 0; c < 3; c++) {
      const v = idx[t + c];
      if (map[v] < 0) {
        positions.set(m.positions.subarray(v * 3, v * 3 + 3), count * 3);
        map[v] = count++;
      }
      indices[at++] = map[v];
    }
  }
  return { positions: positions.slice(0, count * 3), indices };
}

/** 影像的 u、v、切片方向與原點（病人座標 LPS，mm）；沒有資訊時用單位方向 */
export interface Frame {
  origin: number[];
  u: number[];
  v: number[];
  w: number[];
}

/** 索引座標（downsample 後）→ 病人座標（mm），就地改寫；座標系是鏡像時把三角形繞向反過來 */
export function toPatient(m: Mesh3, vol: Volume, f: number, frame: Frame): void {
  const { origin: o, u, v, w } = frame;
  const p = m.positions;
  for (let i = 0; i < p.length; i += 3) {
    const x = (p[i] * f + (f - 1) / 2) * vol.sx;
    const y = (p[i + 1] * f + (f - 1) / 2) * vol.sy;
    const k = Math.min(Math.floor(p[i + 2]), vol.nz - 2);
    const z = vol.z[k] + (vol.z[k + 1] - vol.z[k]) * (p[i + 2] - k);
    for (let a = 0; a < 3; a++) p[i + a] = o[a] + u[a] * x + v[a] * y + w[a] * z;
  }
  const det = u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
  // 查表的繞向在右手索引座標下是法向量朝外（值 >= iso 那側為內）
  if (det < 0) {
    const t = m.indices;
    for (let i = 0; i < t.length; i += 3) [t[i + 1], t[i + 2]] = [t[i + 2], t[i + 1]];
  }
}

export async function marchingCubes(vol: Volume, iso: number, opts: { step: number; largest: boolean; frame: Frame }): Promise<McResult> {
  const grid = downsample(vol, opts.step);
  const { out, ...gpu } = await runGpu(grid, iso);
  let mesh = weld(out);
  if (opts.largest && mesh.indices.length) mesh = largestComponent(mesh);
  toPatient(mesh, vol, opts.step, opts.frame);
  return { ...mesh, ...gpu };
}

/** binary little-endian PLY（檢視分頁可直接開） */
export function toPly(m: Mesh3): Uint8Array {
  const nv = m.positions.length / 3;
  const nt = m.indices.length / 3;
  const head = new TextEncoder().encode(
    `ply\nformat binary_little_endian 1.0\nelement vertex ${nv}\nproperty float x\nproperty float y\nproperty float z\nelement face ${nt}\nproperty list uchar uint vertex_indices\nend_header\n`,
  );
  const out = new Uint8Array(head.length + nv * 12 + nt * 13);
  out.set(head);
  out.set(new Uint8Array(m.positions.buffer, m.positions.byteOffset, nv * 12), head.length);
  const view = new DataView(out.buffer);
  let at = head.length + nv * 12;
  for (let t = 0; t < nt; t++, at += 13) {
    out[at] = 3;
    for (let c = 0; c < 3; c++) view.setUint32(at + 1 + c * 4, m.indices[t * 3 + c], true);
  }
  return out;
}
