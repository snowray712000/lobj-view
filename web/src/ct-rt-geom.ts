// 放療示意的幾何（不碰 DOM）。座標是 DICOM 病人座標 LPS（mm）：+x 病人左、+y 後、+z 頭。
// 機器角度是 IEC 61217；這裡只處理頭先進、仰臥（HFS），治療床角度 0。

export interface ControlPoint {
  g: number; // gantry（度）
  c: number; // collimator
  t: number; // couch
  w: number; // 累積 meterset 權重
  jx: number[];
  jy: number[];
  mlc: number[]; // 前半 = X1 側葉片，後半 = X2 側
}

export interface Beam {
  number: number;
  name: string;
  machine: string;
  model: string;
  manufacturer: string;
  type: string;
  radiation: string;
  energy: number | null;
  doseRate: number | null;
  rotation: string;
  iso: number[];
  sad: number;
  fluence: string;
  leafBounds: number[];
  mu: number;
  gy: number;
  cps: ControlPoint[];
}

export interface Plan {
  file: string;
  label: string;
  approval: string;
  fractions: number | null;
  prescription: number | null;
  position: string;
  beams: Beam[];
}

export type Vec3 = [number, number, number];

/** 射束座標軸：toSource = 等中心指向射源；x、y = 準直儀平面（MLC 沿 x 移動） */
export function beamAxes(gantry: number, collimator: number): { toSource: Vec3; x: Vec3; y: Vec3 } {
  const g = (gantry * Math.PI) / 180;
  const c = (collimator * Math.PI) / 180;
  // 0° 由正前方（−y）打入，90° 由病人左側（+x）
  const toSource: Vec3 = [Math.sin(g), -Math.cos(g), 0];
  const gx: Vec3 = [Math.cos(g), Math.sin(g), 0];
  const gy: Vec3 = [0, 0, 1];
  const mix = (a: number, b: number): Vec3 => [a * gx[0] + b * gy[0], a * gx[1] + b * gy[1], a * gx[2] + b * gy[2]];
  return { toSource, x: mix(Math.cos(c), Math.sin(c)), y: mix(-Math.sin(c), Math.cos(c)) };
}

/** 等中心平面上的開口矩形 [u0, v0, u1, v1]（MLC 與 jaw 的交集） */
export function aperture(cp: ControlPoint, bounds: number[]): [number, number, number, number][] {
  const n = bounds.length - 1;
  const [x0, x1] = cp.jx.length === 2 ? cp.jx : [-200, 200];
  const [y0, y1] = cp.jy.length === 2 ? cp.jy : [-200, 200];
  if (n < 1 || cp.mlc.length !== n * 2) return [[x0, y0, x1, y1]];
  const out: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u0 = Math.max(cp.mlc[i], x0);
    const u1 = Math.min(cp.mlc[i + n], x1);
    const v0 = Math.max(bounds[i], y0);
    const v1 = Math.min(bounds[i + 1], y1);
    if (u1 > u0 && v1 > v0) out.push([u0, v0, u1, v1]);
  }
  return out;
}

/** 病人座標的點投影到等中心平面（從射源看）的 (u, v) */
export function project(p: ArrayLike<number>, at: number, iso: number[], sad: number, ax: ReturnType<typeof beamAxes>): [number, number] {
  const d = [p[at] - iso[0], p[at + 1] - iso[1], p[at + 2] - iso[2]];
  const dot = (a: Vec3) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
  const k = sad / (sad - dot(ax.toSource));
  return [dot(ax.x) * k, dot(ax.y) * k];
}

/** 每個控制點區間的 MU / 度（最後一點沿用前一段） */
export function muPerDegree(beam: Beam): number[] {
  const final = beam.cps[beam.cps.length - 1]?.w || 1;
  const out = beam.cps.slice(1).map((c, i) => {
    const prev = beam.cps[i];
    const deg = Math.abs(((c.g - prev.g + 540) % 360) - 180);
    return deg > 0 ? (((c.w - prev.w) / final) * beam.mu) / deg : 0;
  });
  return [...out, out[out.length - 1] ?? 0];
}

/** 照射技術（依射束類型與角度、葉片是否在動） */
export function technique(plan: Plan): 'vmat' | 'arc' | 'imrt' | 'static' {
  const moving = (b: Beam, key: (c: ControlPoint) => string) => b.cps.some((c) => key(c) !== key(b.cps[0]));
  const rotating = plan.beams.some((b) => moving(b, (c) => String(c.g)));
  const modulated = plan.beams.some((b) => b.type === 'DYNAMIC' && moving(b, (c) => c.mlc.join()));
  return rotating ? (modulated ? 'vmat' : 'arc') : modulated ? 'imrt' : 'static';
}
