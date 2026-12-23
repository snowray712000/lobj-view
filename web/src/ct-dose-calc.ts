// 簡化光子劑量計算（WebGPU compute shader）。教學 / 研究用，不可用於臨床。
//
// 每一段（兩個控制點之間）：
//   劑量 = MU × 1 cGy/MU × 通量因子 × (1015 / r)² × 深度劑量(等效水深)
//   等效水深 = 沿射線累加 CT 密度。
//   基本模型：通量因子 = 葉片開口（含漏射）做 σ 3 mm 的高斯模糊。
//   含散射模型：通量因子 =（原射線 × 窄模糊 + 散射 × 寬模糊）/ 10×10 cm 水中的同一個值。
//     寬模糊在低密度處變寬（肺裡電子與散射光子走得遠），小開口的輸出因此下降。
//     另加葉片端等效縫隙（DLG）與很小的機頭散射因子。
//   Pencil beam：通量圖和隨深度變化的 pencil kernel 做 FFT 捲積（見 ct-dose-pencil.ts），
//     不含任何用 RTDOSE 擬合的係數；不均勻組織只用等效水深修正（側向不隨密度改變）。
// 仍然沒有做的：真正的 3D 能量傳遞（collapsed cone / Monte Carlo）、能譜硬化、離軸分布、舌槽效應。
// 射束參數是 6 MV FF 的概略值；唯一用 RTDOSE 擬合的是 calibration（只套在含散射模型）。

import { beamAxes, type Beam, type ControlPoint } from './ct-rt-geom';
import { nearestSlice, type Volume } from './ct-volume';
import { convolve, PENCIL, spectra, type Spectra } from './ct-dose-pencil';

export const MODEL = {
  /** 等效水每 mm 的衰減（約對應 TPR20/10 ≈ 0.665） */
  mu: 0.0041,
  dmax: 15,
  /** 表面劑量相對 dmax */
  surface: 0.35,
  /** 校正點到射源的距離（SSD 100 cm + dmax），該處 1 MU = 1 cGy */
  refDistance: 1015,
  mlcTransmission: 0.015,
  /** 半影高斯 σ（等中心平面，mm） */
  sigma: 3,
  // 以下只用於含散射模型
  /** 低密度處半影的上限 σ */
  sigmaLung: 8,
  /** 散射佔比：scatter × (1 − e^(−深度 / scatterDepth)) */
  scatter: 0.25,
  scatterDepth: 80,
  /** 水中側向散射的高斯 σ（mm）；密度 0.5、0.25 時為 2、4 倍 */
  scatterSigma: 30,
  /** 葉片端等效縫隙（mm，整對葉片合計） */
  dlg: 1.5,
  /** 機頭散射：(jaw 等效方野 / 100 mm) 的次方 */
  headScatter: 0.04,
  /** 輸出校正：整體係數，用 LUNG003 的 95% 劑量區平均對 RTDOSE 擬合（可在介面關掉） */
  calibration: 1.098,
};

export type DoseModel = 'basic' | 'scatter' | 'pencil' | 'pencil-rho' | 'ccc' | 'mc';

/** 病人座標中的規則格點：p = origin + i·x + j·y + k·z（x、y、z 含間距） */
export interface Grid {
  nx: number;
  ny: number;
  nz: number;
  origin: number[];
  x: number[];
  y: number[];
  z: number[];
}

/** 密度格點（相對水），x、y 為單位向量 */
export interface Density {
  grid: Grid;
  data: Float32Array;
}

export interface Segment {
  beam: Beam;
  from: ControlPoint;
  to: ControlPoint;
  mu: number;
}

export function segments(beam: Beam): Segment[] {
  const final = beam.cps[beam.cps.length - 1]?.w || 1;
  return beam.cps.slice(1).map((to, i) => ({ beam, from: beam.cps[i], to, mu: ((to.w - beam.cps[i].w) / final) * beam.mu }));
}

export const density = (hu: number) => Math.max(0, hu <= 0 ? 1 + hu / 1000 : 1 + hu * 0.0006);

/** CT 面內縮成約 4 mm、切片方向重取樣成等距 */
export function densityFromCt(ct: Volume, frame: { origin: number[]; u: number[]; v: number[]; w: number[] }): Density {
  const f = Math.max(1, Math.round(4 / ct.sx));
  const nx = Math.floor(ct.nx / f);
  const ny = Math.floor(ct.ny / f);
  const depth = ct.z[ct.nz - 1];
  const dz = depth / Math.max(1, ct.nz - 1) || 1;
  const nz = ct.nz;
  const data = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const s = nearestSlice(ct.z, k * dz) * ct.nx * ct.ny;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let sum = 0;
        for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) sum += density(ct.data[s + (j * f + b) * ct.nx + i * f + a]);
        data[k * nx * ny + j * nx + i] = sum / (f * f);
      }
    }
  }
  // 縮小後第 0 格的中心，不是原本第 0 個像素的中心
  const c = (f - 1) / 2;
  const origin = frame.origin.map((o, a) => o + frame.u[a] * c * ct.sx + frame.v[a] * c * ct.sy);
  const scale = (v: number[], s: number) => v.map((x) => x * s);
  return { data, grid: { nx, ny, nz, origin, x: scale(frame.u, f * ct.sx), y: scale(frame.v, f * ct.sy), z: scale(frame.w, dz) } };
}

/** 通量圖的像素大小（mm）：窄的、寬的 */
const PIXEL = 2;
const WIDE_PIXEL = 8;
/** 寬通量圖比窄的多出這麼多（散射會跑出照野） */
const WIDE_MARGIN = 160;

/** [u0, u1, v0, v1, 權重] */
type Rect = [number, number, number, number, number];

/** 一段的開口：兩端控制點的葉片位置取平均 */
export function openings(seg: Segment, gap: number): { rects: Rect[]; jx: number[]; jy: number[] } {
  const { from, to, beam } = seg;
  const avg = (a: number[], b: number[]) => a.map((x, i) => (x + b[i]) / 2);
  const jx = from.jx.length === 2 ? avg(from.jx, to.jx) : [-200, 200];
  const jy = from.jy.length === 2 ? avg(from.jy, to.jy) : [-200, 200];
  const mlc = avg(from.mlc, to.mlc);
  const bounds = beam.leafBounds;
  const leaves = bounds.length - 1;
  if (leaves < 1 || mlc.length !== leaves * 2) return { rects: [[jx[0], jx[1], jy[0], jy[1], 1]], jx, jy };
  const rects: Rect[] = [[jx[0], jx[1], jy[0], jy[1], MODEL.mlcTransmission]];
  for (let l = 0; l < leaves; l++) {
    const r: Rect = [Math.max(mlc[l] - gap / 2, jx[0]), Math.min(mlc[l + leaves] + gap / 2, jx[1]), Math.max(bounds[l], jy[0]), Math.min(bounds[l + 1], jy[1]), 1 - MODEL.mlcTransmission];
    if (r[1] > r[0] && r[3] > r[2]) rects.push(r);
  }
  return { rects, jx, jy };
}

/** 窄通量圖（半影）：先照像素被蓋住的比例畫出開口，再做高斯模糊 */
export function narrowMap(rects: Rect[], sigma: number, half: number, n: number, pixel = PIXEL): Float32Array {
  const out = new Float32Array(n * n);
  const cover = (i: number, a: number, b: number) => {
    const lo = -half + i * pixel;
    return Math.max(0, Math.min(b, lo + pixel) - Math.max(a, lo)) / pixel;
  };
  const clip = (x: number) => Math.min(n - 1, Math.max(0, Math.floor((x + half) / pixel)));
  for (const [u0, u1, v0, v1, value] of rects) {
    for (let j = clip(v0); j <= clip(v1); j++) {
      const cv = cover(j, v0, v1) * value;
      if (cv) for (let i = clip(u0); i <= clip(u1); i++) out[j * n + i] += cover(i, u0, u1) * cv;
    }
  }
  if (!sigma) return out;
  const r = Math.ceil((3 * sigma) / pixel);
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * (((i - r) * pixel) / sigma) ** 2));
  const total = kernel.reduce((a, b) => a + b);
  const blur = (src: Float32Array, stride: number, line: number) => {
    const dst = new Float32Array(n * n);
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        const value = src[a * line + b * stride];
        if (!value) continue;
        for (let k = Math.max(-r, -b); k <= Math.min(r, n - 1 - b); k++) dst[a * line + (b + k) * stride] += (value * kernel[k + r]) / total;
      }
    }
    return dst;
  };
  return blur(blur(out, 1, n), n, 1);
}

function erf(x: number): number {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

/** 寬通量圖（散射）：矩形和高斯的捲積有解析解，x、y 可分開算 */
function wideMap(out: Float32Array, rects: Rect[], sigma: number, half: number, n: number): void {
  const k = 1 / (Math.SQRT2 * sigma);
  const ex = new Float64Array(n);
  const ey = new Float64Array(n);
  for (const [u0, u1, v0, v1, value] of rects) {
    for (let i = 0; i < n; i++) {
      const x = -half + (i + 0.5) * WIDE_PIXEL;
      ex[i] = 0.5 * (erf((x - u0) * k) - erf((x - u1) * k));
      ey[i] = 0.5 * (erf((x - v0) * k) - erf((x - v1) * k));
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] += value * ex[i] * ey[j];
  }
}

/** 平滑過的密度（邊長約 3 cm 的平均），決定散射要擴多寬 */
function smoothDensity({ data, grid }: Density): Float32Array {
  const size = [grid.nx, grid.ny, grid.nz];
  const stride = [1, grid.nx, grid.nx * grid.ny];
  let src = data;
  for (let a = 0; a < 3; a++) {
    const v = [grid.x, grid.y, grid.z][a];
    const r = Math.max(1, Math.round(15 / Math.hypot(v[0], v[1], v[2])));
    const dst = new Float32Array(src.length);
    for (let at = 0; at < src.length; at++) {
      const i = Math.floor(at / stride[a]) % size[a];
      let sum = 0;
      let n = 0;
      for (let k = Math.max(-r, -i); k <= Math.min(r, size[a] - 1 - i); k++, n++) sum += src[at + k * stride[a]];
      dst[at] = sum / n;
    }
    src = dst;
  }
  return src;
}

/** Pencil beam 一次準備幾段的圖（控制記憶體用量） */
const BATCH = 8;
const cached: Partial<Record<DoseModel, Spectra>> = {};

const SHADER = /* wgsl */ `
struct Grid { n: vec3u, pad0: u32, origin: vec3f, pad1: f32, x: vec3f, pad2: f32, y: vec3f, pad3: f32, z: vec3f, pad4: f32 };
struct Params {
  dose: Grid,
  ct: Grid,
  iso: vec3f, sad: f32,
  toSource: vec3f, weight: f32,
  bx: vec3f, half: f32,
  by: vec3f, mapOffset: u32,
  mapSize: u32, pixel: f32, mu: f32, dmax: f32,
  surface: f32, refDistance: f32, scatter: f32, scatterDepth: f32,
  wideHalf: f32, widePixel: f32, wideSize: u32, reference: f32,
};
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> rho: array<f32>;
@group(0) @binding(2) var<storage, read> maps: array<f32>;
@group(0) @binding(3) var<storage, read_write> dose: array<f32>;
@group(0) @binding(4) var<storage, read> smoothed: array<f32>;

// CT 密度格點的索引；超出範圍回傳 -1
fn cell(p: vec3f) -> i32 {
  let q = p - P.ct.origin;
  let i = vec3i(round(vec3f(dot(q, P.ct.x) / dot(P.ct.x, P.ct.x), dot(q, P.ct.y) / dot(P.ct.y, P.ct.y), dot(q, P.ct.z) / dot(P.ct.z, P.ct.z))));
  if (any(i < vec3i(0)) || any(i >= vec3i(P.ct.n))) { return -1; }
  return i32((u32(i.z) * P.ct.n.y + u32(i.y)) * P.ct.n.x + u32(i.x));
}

// 通量圖的雙線性取樣
fn sample(offset: u32, size: u32, half: f32, pixel: f32, uv: vec2f) -> f32 {
  let f = (uv + half) / pixel - 0.5;
  let b = vec2i(floor(f));
  let n = i32(size);
  if (any(b < vec2i(0)) || any(b >= vec2i(n - 1))) { return 0.0; }
  let t = f - vec2f(b);
  let at = offset + u32(b.y * n + b.x);
  return mix(mix(maps[at], maps[at + 1u], t.x), mix(maps[at + size], maps[at + size + 1u], t.x), t.y);
}

var<private> DEPTHS: array<f32, ${PENCIL.depths.length}> = array<f32, ${PENCIL.depths.length}>(${PENCIL.depths.map((d) => d.toFixed(2)).join(', ')});

// Pencil beam 在這一點的值（相對 10×10 cm、dmax）；depth 是等效水深（mm）
fn pencil(uv: vec2f, depth: f32, around: f32) -> f32 {
  let z = depth / 10.0;
  var i = 0u;
  while (i < ${PENCIL.depths.length - 2}u && DEPTHS[i + 1u] < z) { i++; }
  let t = clamp((z - DEPTHS[i]) / (DEPTHS[i + 1u] - DEPTHS[i]), 0.0, 1.0);
  let area = P.mapSize * P.mapSize;
  var ratio = 0.0;
  if (P.scatter < -1.5) {
    // 依周圍密度在三組橫向放大倍數之間內插
    let level = clamp(log2(1.0 / around), 0.0, 2.0);
    let low = u32(min(floor(level), 1.0));
    let a = P.mapOffset + (low * ${PENCIL.depths.length}u + i) * area;
    let b = a + ${PENCIL.depths.length}u * area;
    ratio = mix(
      mix(sample(a, P.mapSize, P.half, P.pixel, uv), sample(a + area, P.mapSize, P.half, P.pixel, uv), t),
      mix(sample(b, P.mapSize, P.half, P.pixel, uv), sample(b + area, P.mapSize, P.half, P.pixel, uv), t),
      level - f32(low));
  } else {
    ratio = mix(
      sample(P.mapOffset + i * area, P.mapSize, P.half, P.pixel, uv),
      sample(P.mapOffset + (i + 1u) * area, P.mapSize, P.half, P.pixel, uv),
      t);
  }
  // 中心軸深度曲線放在 maps 最前面
  let x = clamp(z / ${PENCIL.tableStep}, 0.0, ${PENCIL.tableSize - 1.001});
  let n = u32(x);
  return mix(maps[n], maps[n + 1u], x - f32(n)) * max(ratio, 0.0);
}

// 往射源走，累加等效水深；走出 CT 範圍就停
fn waterDepth(p: vec3f, dir: vec3f) -> f32 {
  let step = 4.0;
  var depth = 0.0;
  for (var s = 0; s < 250; s++) {
    let at = cell(p + dir * ((f32(s) + 0.5) * step));
    if (at < 0) { break; }
    depth += rho[at] * step;
  }
  return depth;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u, @builtin(num_workgroups) groups: vec3u) {
  let index = id.y * (groups.x * 64u) + id.x;
  let n = P.dose.n;
  if (index >= n.x * n.y * n.z) { return; }
  let c = vec3f(f32(index % n.x), f32((index / n.x) % n.y), f32(index / (n.x * n.y)));
  let p = P.dose.origin + c.x * P.dose.x + c.y * P.dose.y + c.z * P.dose.z;
  let here = cell(p);
  if (here < 0 || rho[here] < 0.05) { return; }
  let d = p - P.iso;
  let k = P.sad / (P.sad - dot(d, P.toSource));
  let uv = vec2f(dot(d, P.bx), dot(d, P.by)) * k;
  let ray = P.iso + P.toSource * P.sad - p;
  let r = length(ray);
  let inv = P.refDistance / r;
  // scatter < 0 代表 pencil beam（-2 = 橫向依密度縮放）
  if (P.scatter < 0.0) {
    // 先用中段深度的圖排除離照野很遠的點，省下射線追蹤
    let area = P.mapSize * P.mapSize;
    var probe = sample(P.mapOffset + 4u * area, P.mapSize, P.half, P.pixel, uv);
    if (P.scatter < -1.5) { probe = max(probe, sample(P.mapOffset + ${2 * PENCIL.depths.length + 4}u * area, P.mapSize, P.half, P.pixel, uv)); }
    if (probe < 2e-3) { return; }
    dose[index] += P.weight * inv * inv * pencil(uv, waterDepth(p, ray / r), clamp(smoothed[here], 0.25, 1.0));
    return;
  }
  // 這一點周圍的密度：越低，半影和散射越寬
  let around = clamp(smoothed[here], 0.25, 1.0);
  let area = P.mapSize * P.mapSize;
  let narrow = mix(
    sample(P.mapOffset, P.mapSize, P.half, P.pixel, uv),
    sample(P.mapOffset + area, P.mapSize, P.half, P.pixel, uv),
    clamp((1.0 / around - 1.0) * 0.6, 0.0, 1.0));
  var wide = 0.0;
  if (P.scatter > 0.0) {
    let level = clamp(log2(1.0 / around), 0.0, 2.0);
    let low = u32(min(floor(level), 1.0));
    let first = P.mapOffset + 2u * area + low * P.wideSize * P.wideSize;
    wide = mix(
      sample(first, P.wideSize, P.wideHalf, P.widePixel, uv),
      sample(first + P.wideSize * P.wideSize, P.wideSize, P.wideHalf, P.widePixel, uv),
      level - f32(low));
  }
  if (narrow + P.scatter * wide < 2e-4) { return; }
  let depth = waterDepth(p, ray / r);
  var dd = exp(-P.mu * (depth - P.dmax));
  if (depth < P.dmax) {
    let t = 1.0 - depth / P.dmax;
    dd = 1.0 - (1.0 - P.surface) * t * t;
  }
  // 以 10×10 cm、水中的值為 1
  let share = P.scatter * (1.0 - exp(-depth / P.scatterDepth));
  let factor = ((1.0 - share) * narrow + share * wide) / (1.0 - share + share * P.reference);
  dose[index] += P.weight * factor * inv * inv * dd;
}
`;

const WORKGROUPS_X = 256;

/** 回傳每個格點的 cGy（這些段一次療程的總和）；`cancelled` 成立時回傳 null */
export async function computeDose(
  device: GPUDevice,
  ct: Density,
  grid: Grid,
  segs: Segment[],
  model: DoseModel,
  onProgress: (done: number) => void,
  cancelled: () => boolean,
): Promise<Float32Array | null> {
  const field = Math.max(60, ...segs.flatMap((s) => [s.from, s.to].flatMap((c) => [...c.jx, ...c.jy].map(Math.abs))));
  const pencil = model === 'pencil' || model === 'pencil-rho';
  const stretch = model === 'pencil-rho' ? PENCIL.stretch : [1];
  // pencil beam 的圖要比照野多出 8 cm（散射尾巴）
  const mapSize = pencil ? Math.min(PENCIL.n, 2 * Math.ceil((field + 80) / PENCIL.pixel)) : Math.ceil((2 * Math.ceil(field + 20)) / PIXEL);
  const pixel = pencil ? PENCIL.pixel : PIXEL;
  const half = pencil ? (mapSize * pixel) / 2 : Math.ceil(field + 20);
  const scatter = model === 'scatter';
  const wideHalf = half + WIDE_MARGIN;
  const wideSize = Math.ceil((2 * wideHalf) / WIDE_PIXEL);
  const area = mapSize * mapSize;
  const stride = pencil ? stretch.length * PENCIL.depths.length * area : 2 * area + 3 * wideSize * wideSize; // 每段：窄 ×2、寬 ×3
  const table = pencil ? PENCIL.tableSize : 0;
  const slot = (i: number) => (pencil ? i % BATCH : i);
  // 10×10 cm 照野中心的寬通量（正規化用）
  const reference = erf(50 / (Math.SQRT2 * MODEL.scatterSigma)) ** 2;
  const voxels = grid.nx * grid.ny * grid.nz;
  const STORAGE = 0x80, COPY_DST = 0x8, COPY_SRC = 0x4, UNIFORM = 0x40, MAP_READ = 0x1;
  const made: GPUBuffer[] = [];
  const buffer = (size: number, usage: number) => {
    const b = device.createBuffer({ size, usage });
    made.push(b);
    return b;
  };
  try {
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    const uniform = buffer(272, UNIFORM | COPY_DST);
    const rho = buffer(ct.data.byteLength, STORAGE | COPY_DST);
    device.queue.writeBuffer(rho, 0, ct.data as Float32Array<ArrayBuffer>);
    const maps = buffer((table + (pencil ? Math.min(BATCH, segs.length) : segs.length) * stride) * 4, STORAGE | COPY_DST);
    if (pencil) {
      cached[model] ??= spectra(stretch);
      device.queue.writeBuffer(maps, 0, cached[model]!.table as Float32Array<ArrayBuffer>);
    }
    const headScatter = segs.map(({ from, to }) => {
      const size = (p: number[], q: number[]) => (p.length === 2 ? (p[1] + q[1] - p[0] - q[0]) / 2 : 400);
      const [a, b] = [size(from.jx, to.jx), size(from.jy, to.jy)];
      return model !== 'basic' && a + b > 0 ? ((2 * a * b) / (a + b) / 100) ** MODEL.headScatter : 1;
    });
    /** 算出第 i 段的通量圖並上傳 */
    const prepare = (i: number) => {
      const { rects } = openings(segs[i], model === 'basic' ? 0 : MODEL.dlg);
      const map = new Float32Array(stride);
      if (pencil) {
        convolve(cached[model]!, narrowMap(rects, 0, (PENCIL.n * pixel) / 2, PENCIL.n, pixel), mapSize, map);
      } else {
        map.set(narrowMap(rects, MODEL.sigma, half, mapSize), 0);
        if (scatter) {
          map.set(narrowMap(rects, MODEL.sigmaLung, half, mapSize), area);
          for (let l = 0; l < 3; l++) {
            const at = 2 * area + l * wideSize * wideSize;
            wideMap(map.subarray(at, at + wideSize * wideSize), rects, MODEL.scatterSigma * 2 ** l, wideHalf, wideSize);
          }
        }
      }
      device.queue.writeBuffer(maps, (table + slot(i) * stride) * 4, map as Float32Array<ArrayBuffer>);
    };
    if (!pencil) segs.forEach((_, i) => prepare(i));
    // 基本模型當作到處都是水（不展寬）
    const smooth = buffer(ct.data.byteLength, STORAGE | COPY_DST);
    device.queue.writeBuffer(smooth, 0, (scatter || model === 'pencil-rho' ? smoothDensity(ct) : new Float32Array(ct.data.length).fill(1)) as Float32Array<ArrayBuffer>);
    const out = buffer(voxels * 4, STORAGE | COPY_SRC);
    const read = buffer(voxels * 4, MAP_READ | COPY_DST);
    const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: SHADER }), entryPoint: 'main' } });
    const bind = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [uniform, rho, maps, out, smooth].map((b, binding) => ({ binding, resource: { buffer: b } })),
    });

    const params = new ArrayBuffer(272);
    const f32 = new Float32Array(params);
    const u32 = new Uint32Array(params);
    const putGrid = (at: number, g: Grid) => {
      u32.set([g.nx, g.ny, g.nz], at);
      [g.origin, g.x, g.y, g.z].forEach((v, i) => f32.set(v, at + 4 + i * 4));
    };
    putGrid(0, grid);
    putGrid(20, ct.grid);
    const groups = Math.ceil(voxels / 64);
    for (const [i, s] of segs.entries()) {
      // pencil beam 一批一批準備（上一批已經送出並做完）
      if (pencil && i % BATCH === 0) for (let j = i; j < Math.min(i + BATCH, segs.length); j++) prepare(j);
      // 段中點的機架 / 準直儀角度
      const mid = (a: number, b: number) => a + (((b - a + 540) % 360) - 180) / 2;
      const ax = beamAxes(mid(s.from.g, s.to.g), mid(s.from.c, s.to.c));
      f32.set([...s.beam.iso, s.beam.sad, ...ax.toSource, s.mu * headScatter[i], ...ax.x, half, ...ax.y], 40);
      u32[55] = table + slot(i) * stride;
      u32[56] = mapSize;
      f32.set([pixel, MODEL.mu, MODEL.dmax, MODEL.surface, MODEL.refDistance, model === 'pencil-rho' ? -2 : pencil ? -1 : scatter ? MODEL.scatter : 0, MODEL.scatterDepth, wideHalf, WIDE_PIXEL], 57);
      u32[66] = wideSize;
      f32[67] = reference;
      device.queue.writeBuffer(uniform, 0, params);
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bind);
      pass.dispatchWorkgroups(Math.min(groups, WORKGROUPS_X), Math.ceil(groups / WORKGROUPS_X));
      pass.end();
      device.queue.submit([enc.finish()]);
      // 分批等 GPU 做完，畫面才能更新、也能中途取消
      if (i % 8 === 7 || i === segs.length - 1) {
        await device.queue.onSubmittedWorkDone();
        if (cancelled()) return null;
        onProgress(i + 1);
      }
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
