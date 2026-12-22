// CT 體資料與切面 / 投影運算（不碰 DOM）。
// 體素索引 (i, j, k)：i 沿影像列方向 u、j 沿影像行方向 v、k = 第幾張切片（後端已排好：軸切面為頭 → 腳）。

/** 尚未下載的體素；視窗化後是黑色 */
export const EMPTY = -32768;

export interface Volume {
  nx: number;
  ny: number;
  nz: number;
  /** 影像內像素間距（mm） */
  sx: number;
  sy: number;
  /** 每張切片離第一張的距離（mm，遞增；間距不必相等） */
  z: Float64Array;
  data: Int16Array;
}

export function makeVolume(nx: number, ny: number, spacing: [number, number] | null, positions: (number | null)[], thickness: number | null): Volume {
  const nz = positions.length;
  const [sy, sx] = spacing ?? [1, 1];
  const z = new Float64Array(nz);
  const known = positions.every((p) => p !== null);
  for (let k = 1; k < nz; k++) z[k] = known ? Math.abs(positions[k]! - positions[0]!) : k * (thickness || 1);
  return { nx, ny, nz, sx, sy, z, data: new Int16Array(nx * ny * nz).fill(EMPTY) };
}

/** 固定哪一軸：0 = 固定 k（原始切面）、1 = 固定 j（u–k 重組面）、2 = 固定 i（v–k 重組面） */
export type Axis = 0 | 1 | 2;
export type Projection = 'none' | 'mip' | 'minip' | 'mean';

export interface Plane {
  w: number;
  h: number;
  /** 每個像素的實際大小（mm） */
  dx: number;
  dy: number;
  pix: Int16Array;
}

/** 最接近距離 mm 的切片 */
export function nearestSlice(z: Float64Array, mm: number): number {
  let lo = 0;
  let hi = z.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (z[m] < mm) lo = m + 1;
    else hi = m;
  }
  return lo > 0 && mm - z[lo - 1] <= z[lo] - mm ? lo - 1 : lo;
}

/** 以 c 為中心、厚 mm 的 slab 涵蓋的索引範圍 [a, b]（含兩端） */
export function slabRange(v: Volume, axis: Axis, c: number, mm: number): [number, number] {
  if (axis === 0) {
    let a = c;
    let b = c;
    while (a > 0 && v.z[c] - v.z[a - 1] <= mm / 2) a--;
    while (b < v.nz - 1 && v.z[b + 1] - v.z[c] <= mm / 2) b++;
    return [a, b];
  }
  const n = axis === 1 ? v.ny : v.nx;
  const half = Math.floor(mm / 2 / (axis === 1 ? v.sy : v.sx));
  return [Math.max(0, c - half), Math.min(n - 1, c + half)];
}

/** 沿固定軸把 [a, b] 投影成一張（原始格點）；a == b 就是單一切面 */
function project(v: Volume, axis: Axis, a: number, b: number, mode: Projection): { w: number; h: number; pix: Int16Array } {
  const { nx, ny, nz, data } = v;
  const w = axis === 2 ? ny : nx;
  const h = axis === 0 ? ny : nz;
  // 第 t 層的 (x, y) 像素在 data 裡的位置 = t * step + y * row + x * col
  const [step, row, col] = axis === 0 ? [nx * ny, nx, 1] : axis === 1 ? [nx, nx * ny, 1] : [1, nx * ny, nx];
  const pix = new Int16Array(w * h);
  const sum = mode === 'mean' && b > a ? new Float64Array(w * h) : null;
  const min = mode === 'minip';
  for (let t = a; t <= b; t++) {
    for (let y = 0; y < h; y++) {
      let s = t * step + y * row;
      for (let x = 0, o = y * w; x < w; x++, o++, s += col) {
        const d = data[s];
        if (sum) sum[o] += d;
        else if (t === a || (min ? d < pix[o] : d > pix[o])) pix[o] = d;
      }
    }
  }
  if (sum) for (let o = 0; o < pix.length; o++) pix[o] = Math.round(sum[o] / (b - a + 1));
  return { w, h, pix };
}

/** 取一個可顯示的平面。重組面沿 k 方向依實際距離線性內插成 sx（或 sy）一格。 */
export function plane(v: Volume, axis: Axis, c: number, mode: Projection, slabMm: number): Plane {
  const [a, b] = mode === 'none' ? [c, c] : slabRange(v, axis, c, slabMm);
  const src = project(v, axis, a, b, mode);
  if (axis === 0) return { ...src, dx: v.sx, dy: v.sy };
  const dx = axis === 1 ? v.sx : v.sy;
  const dy = dx;
  const h = Math.floor(v.z[v.nz - 1] / dy) + 1;
  const { w } = src;
  const pix = new Int16Array(w * h);
  let k = 0;
  for (let y = 0; y < h; y++) {
    const mm = y * dy;
    while (k < v.nz - 2 && v.z[k + 1] <= mm) k++;
    const k1 = Math.min(k + 1, v.nz - 1);
    const gap = v.z[k1] - v.z[k];
    const f = gap > 0 ? Math.min(1, Math.max(0, (mm - v.z[k]) / gap)) : 0;
    for (let x = 0; x < w; x++) {
      const p = src.pix[k * w + x];
      pix[y * w + x] = Math.round(p + (src.pix[k1 * w + x] - p) * f);
    }
  }
  return { w, h, dx, dy, pix };
}
