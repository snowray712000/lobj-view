// Collapsed cone convolution（WebGPU compute）。教學 / 研究用，不可用於臨床。
//
//   1. TERMA：每一段的通量 × 平方反比 × exp(−μ·等效水深)，依機架角分組累加。
//   2. 能量傳遞：點 kernel 併成 8 個極角 × 8 個方位角共 64 個錐，每個錐只沿自己的軸線傳（collapsed），
//      路徑長度用密度換算成等效水長度，所以肺裡能量會走得比較遠（含側向）。
//   kernel 每個極角擬合成兩個指數：累積能量 E(r) = wa(1−e^(−a r)) + wb(1−e^(−b r))。
//   射束能量用單一有效衰減係數 μ，由射束品質 TPR20/10 反推（不用 RTDOSE）。
//   絕對值：同一套程式在水假體算 10×10 cm、SSD 100、dmax，定為 1 MU = 1 cGy。
// 沒有做：能譜硬化、離軸分布、電子污染、kernel 隨射線發散傾斜。

import { beamAxes } from './ct-rt-geom';
import { MODEL, narrowMap, openings, type Density, type Grid, type Segment } from './ct-dose-calc';
import { ENERGY, RADII } from './ct-dose-kernel';
import { PENCIL } from './ct-dose-pencil';

export const CCC = {
  /** 極角分組的上界（度） */
  polar: [15, 30, 45, 60, 90, 120, 150, 180],
  azimuths: 8,
  /** 機架角每幾度合成一組（同組共用 kernel 軸向） */
  sector: 10,
  /** 有效衰減係數用這個射束品質反推 */
  tpr: PENCIL.tpr,
};

export interface Cone {
  /** 與射束前進方向的夾角（弧度，能量加權） */
  theta: number;
  a: number;
  b: number;
  wa: number;
  wb: number;
  /** 擬合的累積能量誤差（相對該組總能量的最大值） */
  error: number;
}

const TOTAL = ENERGY.flat().reduce((x, y) => x + y, 0);

/** 把 48 個錐角併成幾組，每組擬合兩個指數 */
export function cones(): Cone[] {
  let from = 0;
  return CCC.polar.map((to) => {
    const sum = RADII.map(() => 0);
    let weight = 0;
    let angle = 0;
    ENERGY.forEach((row, i) => {
      const deg = 3.75 * (i + 1);
      if (deg <= from || deg > to) return;
      const e = row.reduce((x, y) => x + y, 0);
      weight += e;
      angle += e * (deg - 1.875);
      row.forEach((v, r) => (sum[r] += v / TOTAL));
    });
    from = to;
    const cum = sum.map((_, i) => sum.slice(0, i + 1).reduce((x, y) => x + y, 0));
    const total = cum[cum.length - 1];
    // a、b 在對數格點上找，wa、wb 是線性最小平方
    let best = { a: 1, b: 0.1, wa: total, wb: 0, sse: Infinity };
    const basis = (k: number) => RADII.map((r) => 1 - Math.exp(-k * r));
    for (let i = 0; i <= 60; i++) {
      const a = 0.3 * 100 ** (i / 60);
      const f = basis(a);
      for (let j = 0; j <= 60; j++) {
        const b = 0.02 * 50 ** (j / 60);
        if (b >= a) continue;
        const g = basis(b);
        let ff = 0, gg = 0, fg = 0, fy = 0, gy = 0;
        for (let k = 0; k < RADII.length; k++) {
          ff += f[k] * f[k];
          gg += g[k] * g[k];
          fg += f[k] * g[k];
          fy += f[k] * cum[k];
          gy += g[k] * cum[k];
        }
        const det = ff * gg - fg * fg;
        let wa = (fy * gg - gy * fg) / det;
        let wb = (gy * ff - fy * fg) / det;
        if (wa < 0) [wa, wb] = [0, gy / gg];
        if (wb < 0) [wa, wb] = [fy / ff, 0];
        const sse = cum.reduce((s, y, k) => s + (wa * f[k] + wb * g[k] - y) ** 2, 0);
        if (sse < best.sse) best = { a, b, wa, wb, sse };
      }
    }
    const { a, b } = best;
    // 慢的那一項延伸到 60 cm 以外，所以 wa + wb 可以大於 60 cm 內的能量
    const { wa, wb } = best;
    const error = Math.max(...cum.map((y, k) => Math.abs(wa * (1 - Math.exp(-a * RADII[k])) + wb * (1 - Math.exp(-b * RADII[k])) - y))) / total;
    return { theta: (angle / weight) * (Math.PI / 180), a, b, wa, wb, error };
  });
}

/** 用原始 kernel 表算 10×10 cm 水中中心軸劑量（平行射束，深度 cm），只用來反推 μ */
function axisDose(mu: number, z: number): number {
  let sum = 0;
  ENERGY.forEach((row, i) => {
    const theta = ((3.75 * (i + 1) - 1.875) * Math.PI) / 180;
    row.forEach((e, j) => {
      const r = (RADII[j] + (j ? RADII[j - 1] : 0)) / 2;
      // 相互作用點在劑量點上游 r·cosθ、橫向 r·sinθ
      const depth = z - r * Math.cos(theta);
      if (depth < 0) return;
      const lateral = r * Math.sin(theta);
      // 方位角落在正方形 |x|,|y| < 5 cm 內的比例
      const inside = lateral <= 5 ? 1 : Math.max(0, 1 - (4 * Math.acos(5 / lateral)) / Math.PI);
      sum += e * inside * Math.exp(-mu * depth);
    });
  });
  return sum / TOTAL;
}

/** 有效衰減係數（1/cm），使 TPR20/10 等於射束品質 */
export function effectiveMu(tpr = CCC.tpr): number {
  let lo = 0.01;
  let hi = 0.1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (axisDose(mid, 20) / axisDose(mid, 10) > tpr) lo = mid;
    else hi = mid;
  }
  return lo;
}

const COMMON = /* wgsl */ `
struct Grid { n: vec3u, pad0: u32, origin: vec3f, pad1: f32, x: vec3f, pad2: f32, y: vec3f, pad3: f32, z: vec3f, pad4: f32 };
`;

const TERMA = /* wgsl */ `${COMMON}
struct Params {
  dose: Grid,
  ct: Grid,
  iso: vec3f, sad: f32,
  toSource: vec3f, weight: f32,
  bx: vec3f, half: f32,
  by: vec3f, mapOffset: u32,
  mapSize: u32, pixel: f32, mu: f32, refDistance: f32,
};
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> rho: array<f32>;
@group(0) @binding(2) var<storage, read> maps: array<f32>;
@group(0) @binding(3) var<storage, read_write> terma: array<f32>;

fn cell(p: vec3f) -> i32 {
  let q = p - P.ct.origin;
  let i = vec3i(round(vec3f(dot(q, P.ct.x) / dot(P.ct.x, P.ct.x), dot(q, P.ct.y) / dot(P.ct.y, P.ct.y), dot(q, P.ct.z) / dot(P.ct.z, P.ct.z))));
  if (any(i < vec3i(0)) || any(i >= vec3i(P.ct.n))) { return -1; }
  return i32((u32(i.z) * P.ct.n.y + u32(i.y)) * P.ct.n.x + u32(i.x));
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u, @builtin(num_workgroups) groups: vec3u) {
  let index = id.y * (groups.x * 64u) + id.x;
  let n = P.dose.n;
  if (index >= n.x * n.y * n.z) { return; }
  let c = vec3f(f32(index % n.x), f32((index / n.x) % n.y), f32(index / (n.x * n.y)));
  let p = P.dose.origin + c.x * P.dose.x + c.y * P.dose.y + c.z * P.dose.z;
  let d = p - P.iso;
  let k = P.sad / (P.sad - dot(d, P.toSource));
  let f = (vec2f(dot(d, P.bx), dot(d, P.by)) * k + P.half) / P.pixel - 0.5;
  let b = vec2i(floor(f));
  let size = i32(P.mapSize);
  if (any(b < vec2i(0)) || any(b >= vec2i(size - 1))) { return; }
  let t = f - vec2f(b);
  let at = P.mapOffset + u32(b.y * size + b.x);
  let fluence = mix(mix(maps[at], maps[at + 1u], t.x), mix(maps[at + P.mapSize], maps[at + P.mapSize + 1u], t.x), t.y);
  if (fluence < 1e-4) { return; }
  let ray = P.iso + P.toSource * P.sad - p;
  let r = length(ray);
  let dir = ray / r;
  var depth = 0.0;
  for (var s = 0; s < 250; s++) {
    let a = cell(p + dir * ((f32(s) + 0.5) * 4.0));
    if (a < 0) { break; }
    depth += rho[a] * 4.0;
  }
  let inv = P.refDistance / r;
  terma[index] += P.weight * fluence * inv * inv * exp(-P.mu * depth / 10.0);
}
`;

const SWEEP = /* wgsl */ `
struct Line {
  n: vec3u, axis: u32,       // 主軸
  count: vec2u, lo: vec2i,   // 另外兩軸的起點範圍
  slope: vec2f, step: f32, reverse: u32,
  a: f32, b: f32, wa: f32, wb: f32,
};
@group(0) @binding(0) var<uniform> L: Line;
@group(0) @binding(1) var<storage, read> density: array<f32>;
@group(0) @binding(2) var<storage, read> terma: array<f32>;
@group(0) @binding(3) var<storage, read_write> dose: array<f32>;

// 每個執行緒走一條線；同一個方向裡每個格點恰好被一條線走到
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= L.count.x || id.y >= L.count.y) { return; }
  let j = L.axis;
  let s = (L.axis + 1u) % 3u;
  let t = (L.axis + 2u) % 3u;
  let start = L.lo + vec2i(id.xy);
  let decay = vec2f(L.a, L.b);
  let share = vec2f(L.wa, L.wb);
  var carry = vec2f(0.0);
  for (var k = 0u; k < L.n[j]; k++) {
    let q = start + vec2i(floor(f32(k) * L.slope + 0.5));
    if (q.x < 0 || q.y < 0 || q.x >= i32(L.n[s]) || q.y >= i32(L.n[t])) { continue; }
    var c = vec3u(0u);
    c[j] = select(k, L.n[j] - 1u - k, L.reverse == 1u);
    c[s] = u32(q.x);
    c[t] = u32(q.y);
    let at = (c.z * L.n.y + c.y) * L.n.x + c.x;
    let x = decay * (density[at] * L.step);
    let e = exp(-x);
    let mean = select((1.0 - e) / x, 1.0 - 0.5 * x, x < vec2f(1e-3));
    let source = terma[at] * share;
    let out = source + (carry - source) * mean;
    dose[at] += out.x + out.y;
    carry = carry * e + source * (1.0 - e);
  }
}
`;

const STORAGE = 0x80, COPY_DST = 0x8, COPY_SRC = 0x4, UNIFORM = 0x40, MAP_READ = 0x1;
const len = (v: number[]) => Math.hypot(v[0], v[1], v[2]);
const add = (...v: number[][]) => [0, 1, 2].map((i) => v.reduce((s, x) => s + x[i], 0));
const mul = (v: number[], s: number) => v.map((x) => x * s);

/** 一個錐方向的掃線參數（64 bytes） */
function line(grid: Grid, direction: number[], cone: Cone): { data: ArrayBuffer; groups: [number, number] } {
  const size = [grid.nx, grid.ny, grid.nz];
  // 每 mm 前進幾格
  const rate = [grid.x, grid.y, grid.z].map((v) => (direction[0] * v[0] + direction[1] * v[1] + direction[2] * v[2]) / len(v) ** 2);
  const axis = [1, 2].reduce((m, i) => (Math.abs(rate[i]) > Math.abs(rate[m]) ? i : m), 0);
  const others = [(axis + 1) % 3, (axis + 2) % 3];
  const slope = others.map((o) => rate[o] / Math.abs(rate[axis]));
  const offsets = slope.map((m) => [0, Math.floor((size[axis] - 1) * m + 0.5)]);
  const lo = offsets.map((o) => -Math.max(...o));
  const count = others.map((o, i) => size[o] + Math.max(...offsets[i]) - Math.min(...offsets[i]));
  const data = new ArrayBuffer(64);
  const u = new Uint32Array(data);
  const i = new Int32Array(data);
  const f = new Float32Array(data);
  u.set([...size, axis, count[0], count[1]]);
  i.set(lo, 6);
  f.set([slope[0], slope[1], 1 / Math.abs(rate[axis]) / 10], 8); // step：公分
  u[11] = rate[axis] < 0 ? 1 : 0;
  f.set([cone.a, cone.b, cone.wa / CCC.azimuths, cone.wb / CCC.azimuths], 12);
  return { data, groups: [Math.ceil(count[0] / 8), Math.ceil(count[1] / 8)] };
}

/** 每個劑量格點上的密度（取最近的 CT 密度格） */
function sampleDensity(ct: Density, grid: Grid): Float32Array {
  const out = new Float32Array(grid.nx * grid.ny * grid.nz);
  const c = ct.grid;
  const axes = [c.x, c.y, c.z];
  const limit = [c.nx, c.ny, c.nz];
  for (let k = 0, at = 0; k < grid.nz; k++) {
    for (let j = 0; j < grid.ny; j++) {
      for (let i = 0; i < grid.nx; i++, at++) {
        const d = add(grid.origin, mul(grid.x, i), mul(grid.y, j), mul(grid.z, k), mul(c.origin, -1));
        const q = axes.map((v) => Math.round((d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / len(v) ** 2));
        if (q.every((x, a) => x >= 0 && x < limit[a])) out[at] = ct.data[(q[2] * c.ny + q[1]) * c.nx + q[0]];
      }
    }
  }
  return out;
}

/** 依機架角分組的卷積；回傳每格的相對劑量（還沒做絕對值校正） */
async function convolveDose(device: GPUDevice, ct: Density, grid: Grid, segs: Segment[], mu: number, onProgress: (done: number) => void, cancelled: () => boolean): Promise<Float32Array | null> {
  const made: GPUBuffer[] = [];
  const buffer = (size: number, usage: number) => {
    const b = device.createBuffer({ size, usage });
    made.push(b);
    return b;
  };
  try {
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    const voxels = grid.nx * grid.ny * grid.nz;
    const field = Math.max(60, ...segs.flatMap((s) => [s.from, s.to].flatMap((c) => [...c.jx, ...c.jy].map(Math.abs))));
    const pixel = 2;
    const mapSize = Math.ceil((2 * (field + 20)) / pixel);
    const half = (mapSize * pixel) / 2;

    const rho = buffer(ct.data.byteLength, STORAGE | COPY_DST);
    device.queue.writeBuffer(rho, 0, ct.data as Float32Array<ArrayBuffer>);
    const local = buffer(voxels * 4, STORAGE | COPY_DST);
    device.queue.writeBuffer(local, 0, sampleDensity(ct, grid) as Float32Array<ArrayBuffer>);
    const terma = buffer(voxels * 4, STORAGE | COPY_DST);
    const out = buffer(voxels * 4, STORAGE | COPY_SRC);
    const read = buffer(voxels * 4, MAP_READ | COPY_DST);
    const mid = (a: number, b: number) => a + (((b - a + 540) % 360) - 180) / 2;
    const sectors = new Map<number, Segment[]>();
    for (const s of segs) {
      const g = (mid(s.from.g, s.to.g) + 360) % 360;
      const key = Math.floor(g / CCC.sector);
      sectors.set(key, [...(sectors.get(key) ?? []), s]);
    }
    const most = Math.max(...[...sectors.values()].map((s) => s.length));
    const maps = buffer(most * mapSize * mapSize * 4, STORAGE | COPY_DST);
    const uniforms = Array.from({ length: most }, () => buffer(240, UNIFORM | COPY_DST));
    const list = cones();
    const directions = list.length * CCC.azimuths;
    const lines = Array.from({ length: directions }, () => buffer(64, UNIFORM | COPY_DST));

    const pipeline = (code: string) => device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const release = pipeline(TERMA);
    const sweep = pipeline(SWEEP);
    const bind = (p: GPUComputePipeline, buffers: GPUBuffer[]) =>
      device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: buffers.map((b, binding) => ({ binding, resource: { buffer: b } })) });
    const termaBinds = uniforms.map((u) => bind(release, [u, rho, maps, terma]));
    const sweepBinds = lines.map((l) => bind(sweep, [l, local, terma, out]));

    const groups = Math.ceil(voxels / 64);
    let done = 0;
    for (const [key, list_] of sectors) {
      list_.forEach((s, i) => {
        const { rects, jx, jy } = openings(s, MODEL.dlg);
        device.queue.writeBuffer(maps, i * mapSize * mapSize * 4, narrowMap(rects, PENCIL.sourceSigma, half, mapSize, pixel) as Float32Array<ArrayBuffer>);
        const [w, h] = [jx[1] - jx[0], jy[1] - jy[0]];
        const headScatter = w + h > 0 ? ((2 * w * h) / (w + h) / 100) ** MODEL.headScatter : 1;
        const ax = beamAxes(mid(s.from.g, s.to.g), mid(s.from.c, s.to.c));
        const params = new ArrayBuffer(240);
        const f32 = new Float32Array(params);
        const u32 = new Uint32Array(params);
        [grid, ct.grid].forEach((g, n) => {
          u32.set([g.nx, g.ny, g.nz], n * 20);
          [g.origin, g.x, g.y, g.z].forEach((v, a) => f32.set(v, n * 20 + 4 + a * 4));
        });
        f32.set([...s.beam.iso, s.beam.sad, ...ax.toSource, s.mu * headScatter, ...ax.x, half, ...ax.y], 40);
        u32[55] = i * mapSize * mapSize;
        u32[56] = mapSize;
        f32.set([pixel, mu, MODEL.refDistance], 57);
        device.queue.writeBuffer(uniforms[i], 0, params);
      });
      // 這一組的 kernel 軸 = 組中央角度的射束前進方向
      const forward = mul(beamAxes((key + 0.5) * CCC.sector, 0).toSource, -1);
      const side = [-forward[1], forward[0], 0];
      const up = [0, 0, 1];
      const work: [number, number][] = [];
      list.forEach((cone, p) => {
        for (let q = 0; q < CCC.azimuths; q++) {
          const phi = ((q + 0.5) / CCC.azimuths) * 2 * Math.PI;
          const direction = add(mul(forward, Math.cos(cone.theta)), mul(side, Math.sin(cone.theta) * Math.cos(phi)), mul(up, Math.sin(cone.theta) * Math.sin(phi)));
          const l = line(grid, direction, cone);
          device.queue.writeBuffer(lines[p * CCC.azimuths + q], 0, l.data);
          work.push(l.groups);
        }
      });
      const enc = device.createCommandEncoder();
      enc.clearBuffer(terma);
      const pass = enc.beginComputePass();
      pass.setPipeline(release);
      list_.forEach((_, i) => {
        pass.setBindGroup(0, termaBinds[i]);
        pass.dispatchWorkgroups(Math.min(groups, 256), Math.ceil(groups / 256));
      });
      pass.setPipeline(sweep);
      work.forEach(([x, y], i) => {
        pass.setBindGroup(0, sweepBinds[i]);
        pass.dispatchWorkgroups(x, y);
      });
      pass.end();
      device.queue.submit([enc.finish()]);
      await device.queue.onSubmittedWorkDone();
      if (cancelled()) return null;
      onProgress((done += list_.length));
    }
    const enc = device.createCommandEncoder();
    enc.copyBufferToBuffer(out, 0, read, 0, voxels * 4);
    device.queue.submit([enc.finish()]);
    await read.mapAsync(0x1);
    const result = new Float32Array(read.getMappedRange().slice(0));
    const bad = (await device.popErrorScope()) ?? (await device.popErrorScope());
    if (bad) throw new Error(bad.message);
    return result;
  } finally {
    made.forEach((b) => b.destroy());
  }
}

/** 水假體：10×10 cm、SSD 100、機架 0°。回傳中心軸上指定深度（mm）的相對值 */
export async function waterPhantom(device: GPUDevice, mu: number, depths: number[]): Promise<number[]> {
  const grid: Grid = { nx: 61, ny: 61, nz: 61, origin: [-150, 0, -150], x: [5, 0, 0], y: [0, 5, 0], z: [0, 0, 5] };
  const ct: Density = { grid, data: new Float32Array(61 * 61 * 61).fill(1) };
  // 水面在 y = 0，射源在 y = −1000（機架 0° 的射源在 −y），等中心就在水面
  const cp = { g: 0, c: 0, t: 0, w: 0, jx: [-50, 50], jy: [-50, 50], mlc: [] };
  const beam = { number: 0, name: '', machine: '', model: '', manufacturer: '', type: '', radiation: '', energy: null, doseRate: null, rotation: '', iso: [0, 0, 0], sad: 1000, fluence: '', leafBounds: [], mu: 1, gy: 0, cps: [cp, cp] };
  const raw = await convolveDose(device, ct, grid, [{ beam, from: cp, to: cp, mu: 1 }], mu, () => {}, () => false);
  return depths.map((d) => {
    const y = d / 5;
    const j = Math.floor(y);
    const at = (row: number) => raw![(30 * 61 + row) * 61 + 30];
    return at(j) + (at(j + 1) - at(j)) * (y - j);
  });
}

/** 回傳每個格點的 cGy（這些段一次療程的總和） */
export async function computeCcc(device: GPUDevice, ct: Density, grid: Grid, segs: Segment[], onProgress: (done: number) => void, cancelled: () => boolean): Promise<Float32Array | null> {
  const mu = effectiveMu();
  // 水面到射源 1000 mm，dmax 處的距離就是 refDistance = 1015
  const [reference] = await waterPhantom(device, mu, [MODEL.dmax]);
  const out = await convolveDose(device, ct, grid, segs, mu, onProgress, cancelled);
  if (!out) return null;
  const local = sampleDensity(ct, grid);
  for (let i = 0; i < out.length; i++) out[i] = local[i] < 0.05 ? 0 : out[i] / reference;
  return out;
}
