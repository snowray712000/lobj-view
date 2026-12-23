// Monte Carlo 光子 / 電子傳輸（WebGPU compute）。教學 / 研究用，不可用於臨床。
//
// 每個「歷史」是一顆從射源射出的光子：
//   1. 依 MU × 開口面積抽一塊開口（jaw 漏射或葉片開口），在上面均勻取點；機架角在該段弧內均勻取。
//   2. 光子：Woodcock 追蹤；康普吞（Klein–Nishina）、成對產生、光電效應。
//   3. 電子 / 正子：縮合歷史，每步約 1 mm 水等效，沿途依阻擋本領損失能量並做多重散射。
// 所有物質當成「密度不同的水」。劑量 = 沉積能量 / 密度，記在劑量格點上。
// 絕對值：同一套程式在水假體算 10×10 cm、SSD 100、dmax，定為 1 MU = 1 cGy。
// 能譜是簡化式 E·exp(−E/E0)（0.1–6 MeV），E0 只用射束品質（TPR20/10）決定，沒有用 RTDOSE 調過。
// 沒有做：制動輻射光子（能量直接丟掉）、δ 射線、電子污染、機頭散射光子、骨頭的原子序差異。

import { MODEL, openings, type Density, type Grid, type Segment } from './ct-dose-calc';
import { PENCIL } from './ct-dose-pencil';

export const MC = {
  /** 能譜參數（MeV） */
  e0: 0.86,
  emin: 0.1,
  emax: 6,
  /** 低於這個能量就地沉積（MeV） */
  photonCut: 0.05,
  electronCut: 0.1,
  /** 分幾批估統計誤差 */
  batches: 20,
  /** 定絕對值的水假體用多少歷史 */
  phantomHistories: 8_000_000,
};

/** 水的成對產生衰減係數（cm²/g，NIST XCOM 概略值），能量 MeV */
export const PAIR: [number, number][] = [[1.022, 0], [2, 0.0004], [3, 0.0012], [4, 0.002], [5, 0.0028], [6, 0.0035]];
/** 水的電子碰撞阻擋本領（MeV cm²/g，NIST ESTAR） */
export const STOPPING: [number, number][] = [[0.1, 4.115], [0.2, 2.793], [0.5, 2.034], [1, 1.849], [2, 1.824], [3, 1.846], [4, 1.87], [5, 1.892], [6, 1.911]];
/** 輻射（制動）阻擋本領 */
export const RADIATIVE: [number, number][] = [[0.1, 0.0032], [0.5, 0.0075], [1, 0.0128], [2, 0.029], [4, 0.073], [6, 0.12]];

const table = (name: string, t: [number, number][]) => `fn ${name}(e: f32) -> f32 {
${t.slice(1).map(([x, y], i) => `  if (e < ${x.toFixed(4)}) { return mix(${t[i][1].toFixed(6)}, ${y.toFixed(6)}, clamp((e - ${t[i][0].toFixed(4)}) / ${(x - t[i][0]).toFixed(4)}, 0.0, 1.0)); }`).join('\n')}
  return ${t[t.length - 1][1].toFixed(6)};
}`;

const THREADS = 64 * 256;
const STEPS = 4000;

const SHADER = /* wgsl */ `
struct Params {
  doseX: vec4f, doseY: vec4f, doseZ: vec4f,   // 劑量格點索引 = (dot(q, xyz) + w)
  cx: vec4f, cy: vec4f, cz: vec4f,            // 病人座標 → CT 局部座標（mm，原點在第一格的角）
  ctN: vec3u, histories: u32,
  spacing: vec3f, rhoMax: f32,
  doseN: vec3u, rects: u32,
  seed: u32, total: f32, sigma: f32, pad: f32,
};
struct Rect { box: vec4f, cdf: f32, seg: u32, pad0: u32, pad1: u32 };
struct Seg { iso: vec3f, g: f32, dg: f32, c: f32, sad: f32, pad: f32 };
struct Particle { p: vec3f, e: f32, d: vec3f, kind: u32 };   // 0 光子、1 電子、2 正子

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> rho: array<f32>;
@group(0) @binding(2) var<storage, read> rects: array<Rect>;
@group(0) @binding(3) var<storage, read> segs: array<Seg>;
@group(0) @binding(4) var<storage, read_write> score: array<atomic<u32>>;

const ME = 0.510999;
const PI = 3.14159265;

var<private> state: u32;
fn rand() -> f32 {
  state = state * 747796405u + 2891336453u;
  let w = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return f32(((w >> 22u) ^ w) >> 8u) * (1.0 / 16777216.0);
}
fn hash(x: u32) -> u32 {
  var h = x * 747796405u + 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return (h >> 22u) ^ h;
}

${table('pairMu', PAIR)}
${table('stopping', STOPPING)}
${table('radiative', RADIATIVE)}

// Klein–Nishina 總截面（每電子，10⁻²⁴ cm²）
fn kleinNishina(e: f32) -> f32 {
  let k = e / ME;
  let a = 1.0 + 2.0 * k;
  let l = log(a);
  return 0.499 * ((1.0 + k) / (k * k) * (2.0 * (1.0 + k) / a - l / k) + l / (2.0 * k) - (1.0 + 3.0 * k) / (a * a));
}

fn inside(p: vec3f) -> bool {
  return all(p >= vec3f(0.0)) && all(p < vec3f(P.ctN) * P.spacing);
}
fn density(p: vec3f) -> f32 {
  let i = min(vec3u(p / P.spacing), P.ctN - 1u);
  return rho[(i.z * P.ctN.y + i.y) * P.ctN.x + i.x];
}

// 沉積 mev 在 p；記 keV / 密度（正比於劑量）
fn deposit(p: vec3f, mev: f32) {
  if (!inside(p)) { return; }
  let r = density(p);
  if (r < 0.05) { return; }
  let q = vec3f(dot(P.doseX.xyz, p) + P.doseX.w, dot(P.doseY.xyz, p) + P.doseY.w, dot(P.doseZ.xyz, p) + P.doseZ.w);
  let i = vec3i(floor(q + 0.5));
  if (any(i < vec3i(0)) || any(i >= vec3i(P.doseN))) { return; }
  let at = (u32(i.z) * P.doseN.y + u32(i.y)) * P.doseN.x + u32(i.x);
  atomicAdd(&score[at], u32(mev * 1000.0 / r + rand()));
}

// 把方向 d 偏轉 θ（cos）、方位角 φ
fn turn(d: vec3f, cosT: f32, phi: f32) -> vec3f {
  let sinT = sqrt(max(0.0, 1.0 - cosT * cosT));
  let helper = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), abs(d.z) < 0.9);
  let a = normalize(cross(helper, d));
  let b = cross(d, a);
  return normalize(d * cosT + (a * cos(phi) + b * sin(phi)) * sinT);
}

// 抽一顆射源光子；沒打到 CT 範圍回傳能量 0
fn source() -> Particle {
  var none: Particle;
  let pick = rand() * P.total;
  var lo = 0u;
  var hi = P.rects - 1u;
  while (lo < hi) {
    let mid = (lo + hi) / 2u;
    if (rects[mid].cdf <= pick) { lo = mid + 1u; } else { hi = mid; }
  }
  let rect = rects[lo];
  let seg = segs[rect.seg];
  let g = seg.g + rand() * seg.dg;
  let toSource = vec3f(sin(g), -cos(g), 0.0);
  let gx = vec3f(cos(g), sin(g), 0.0);
  let gy = vec3f(0.0, 0.0, 1.0);
  let bx = gx * cos(seg.c) + gy * sin(seg.c);
  let by = gy * cos(seg.c) - gx * sin(seg.c);
  // 射源大小造成的半影
  let r = P.sigma * sqrt(-2.0 * log(1.0 - rand()));
  let a = 2.0 * PI * rand();
  let uv = mix(rect.box.xz, rect.box.yw, vec2f(rand(), rand())) + r * vec2f(cos(a), sin(a));
  let src = seg.iso + toSource * seg.sad;
  let dir = normalize(seg.iso + bx * uv.x + by * uv.y - src);
  // 能譜 E·exp(−E/E0)
  var e = 0.0;
  for (var t = 0; t < 16; t++) {
    e = -${MC.e0} * log((1.0 - rand()) * (1.0 - rand()));
    if (e >= ${MC.emin} && e <= ${MC.emax}.0) { break; }
  }
  e = clamp(e, ${MC.emin}, ${MC.emax}.0);
  // 換到 CT 局部座標，走到外框
  let p = vec3f(dot(P.cx.xyz, src) + P.cx.w, dot(P.cy.xyz, src) + P.cy.w, dot(P.cz.xyz, src) + P.cz.w);
  let d = vec3f(dot(P.cx.xyz, dir), dot(P.cy.xyz, dir), dot(P.cz.xyz, dir));
  let inv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9));
  let t0 = -p * inv;
  let t1 = (vec3f(P.ctN) * P.spacing - p) * inv;
  let near = min(t0, t1);
  let far = max(t0, t1);
  let enter = max(max(near.x, near.y), max(near.z, 0.0));
  if (enter >= min(far.x, min(far.y, far.z))) { return none; }
  return Particle(p + d * (enter + 1e-3), e, d, 0u);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  state = hash(id.x + hash(P.seed));
  var stack: array<Particle, 8>;
  for (var h = 0u; h < P.histories; h++) {
    var top = 0u;
    var cur = source();
    for (var step = 0; step < ${STEPS}; step++) {
      var dead = cur.e <= 0.0;
      if (!dead && cur.kind == 0u) {
        // 光子：衰減係數（cm²/g）
        let compton = 0.3343 * kleinNishina(cur.e);
        var pair = 0.0;
        if (cur.e > 1.022) { pair = pairMu(cur.e); }
        let photo = 0.0028 * pow(0.1 / cur.e, 3.0);
        let mu = compton + pair + photo;
        cur.p += cur.d * (-log(1.0 - rand()) / (mu * P.rhoMax) * 10.0);
        if (!inside(cur.p)) {
          dead = true;
        } else if (rand() * P.rhoMax < density(cur.p)) {
          let which = rand() * mu;
          if (which < compton) {
            let k = cur.e / ME;
            let e0 = 1.0 / (1.0 + 2.0 * k);
            let a1 = -log(e0);
            let a2 = 0.5 * (1.0 - e0 * e0);
            var eps = 1.0;
            var oneMinus = 0.0;
            for (var t = 0; t < 32; t++) {
              if (rand() * (a1 + a2) < a1) { eps = exp(-a1 * rand()); } else { eps = sqrt(e0 * e0 + (1.0 - e0 * e0) * rand()); }
              oneMinus = (1.0 - eps) / (k * eps);
              let sin2 = oneMinus * (2.0 - oneMinus);
              if (rand() <= 1.0 - eps * sin2 / (1.0 + eps * eps)) { break; }
            }
            let out = cur.e * eps;
            let scattered = turn(cur.d, clamp(1.0 - oneMinus, -1.0, 1.0), 2.0 * PI * rand());
            let kinetic = cur.e - out;
            // 電子方向由動量守恆決定
            let momentum = cur.d * cur.e - scattered * out;
            var alive = out >= ${MC.photonCut};
            if (!alive) { deposit(cur.p, out); }
            if (kinetic < ${MC.electronCut}) {
              deposit(cur.p, kinetic);
              cur.e = out;
              cur.d = scattered;
              dead = !alive;
            } else {
              // 先追電子，散射光子放進堆疊
              if (alive && top < 8u) { stack[top] = Particle(cur.p, out, scattered, 0u); top++; }
              cur = Particle(cur.p, kinetic, normalize(momentum), 1u);
            }
          } else if (which < compton + pair) {
            let kinetic = cur.e - 2.0 * ME;
            let share = rand();
            if (top < 8u) {
              stack[top] = Particle(cur.p, kinetic * (1.0 - share), turn(cur.d, cos(ME / cur.e), 2.0 * PI * rand()), 2u);
              top++;
            }
            cur = Particle(cur.p, kinetic * share, turn(cur.d, cos(ME / cur.e), 2.0 * PI * rand()), 1u);
          } else {
            cur.kind = 1u;
          }
        }
      } else if (!dead) {
        var stop = cur.e < ${MC.electronCut};
        if (stop) {
          deposit(cur.p, max(cur.e, 0.0));
        } else {
          let r = max(density(cur.p), 0.001);
          // 步長：約 0.1 g/cm²（水中 1 mm），低密度最多 5 mm
          let ds = min(1.0 / r, 5.0);
          var thickness = r * ds / 10.0;                 // g/cm²
          let collision = stopping(cur.e);
          let total = collision + radiative(cur.e);
          var loss = total * thickness;
          var length = ds;
          if (cur.e - loss < ${MC.electronCut}) {
            let part = (cur.e - ${MC.electronCut}) / loss;
            loss *= part;
            thickness *= part;
            length *= part;
          }
          let hinge = rand();
          cur.p += cur.d * (length * hinge);
          deposit(cur.p, loss * collision / total);
          cur.e -= loss;
          let pv = cur.e * (cur.e + 2.0 * ME) / (cur.e + ME);
          let theta0 = 13.6 / pv * sqrt(thickness / 36.08);
          let theta = min(theta0 * sqrt(-2.0 * log(1.0 - rand())), PI);
          cur.d = turn(cur.d, cos(theta), 2.0 * PI * rand());
          cur.p += cur.d * (length * (1.0 - hinge));
          if (!inside(cur.p)) {
            dead = true;
          } else if (cur.e <= ${MC.electronCut} + 1e-4) {
            stop = true;
            deposit(cur.p, cur.e);
          }
        }
        if (stop) {
          dead = true;
          // 正子停下後湮滅：兩顆反向的 511 keV 光子
          if (cur.kind == 2u) {
            let dir = turn(vec3f(0.0, 0.0, 1.0), 2.0 * rand() - 1.0, 2.0 * PI * rand());
            if (top < 8u) { stack[top] = Particle(cur.p, ME, -dir, 0u); top++; }
            cur = Particle(cur.p, ME, dir, 0u);
            dead = false;
          }
        }
      }
      if (dead) {
        if (top == 0u) { break; }
        top--;
        cur = stack[top];
      }
    }
  }
}
`;

const STORAGE = 0x80, COPY_DST = 0x8, COPY_SRC = 0x4, UNIFORM = 0x40, MAP_READ = 0x1;
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (v: number[]) => Math.hypot(v[0], v[1], v[2]);
const rad = Math.PI / 180;

export interface McResult {
  /** 每格的相對劑量（還沒做絕對值校正） */
  mean: Float32Array;
  /** 每格平均值的標準差（同單位） */
  sigma: Float32Array;
  histories: number;
}

/** 傳輸本體；回傳 null = 取消 */
async function transport(
  device: GPUDevice,
  ct: Density,
  grid: Grid,
  segs: Segment[],
  histories: number,
  onProgress: (fraction: number) => void,
  cancelled: () => boolean,
): Promise<McResult | null> {
  // 開口清單（累積權重 = MU × 面積）
  const rects: { box: number[]; cdf: number; seg: number }[] = [];
  const segData = new Float32Array(segs.length * 8);
  let total = 0;
  segs.forEach((s, i) => {
    const { rects: list, jx, jy } = openings(s, MODEL.dlg);
    const [w, h] = [jx[1] - jx[0], jy[1] - jy[0]];
    const headScatter = w + h > 0 ? ((2 * w * h) / (w + h) / 100) ** MODEL.headScatter : 1;
    for (const [u0, u1, v0, v1, value] of list) {
      const weight = s.mu * headScatter * value * Math.max(0, u1 - u0) * Math.max(0, v1 - v0);
      if (weight <= 0) continue;
      total += weight;
      rects.push({ box: [u0, u1, v0, v1], cdf: total, seg: i });
    }
    const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180;
    segData.set([...s.beam.iso, s.from.g * rad, turn(s.from.g, s.to.g) * rad, (s.from.c + turn(s.from.c, s.to.c) / 2) * rad, s.beam.sad, 0], i * 8);
  });
  if (!rects.length) throw new Error('empty aperture');
  const rectData = new ArrayBuffer(rects.length * 32);
  rects.forEach((r, i) => {
    new Float32Array(rectData, i * 32, 5).set([...r.box, r.cdf]);
    new Uint32Array(rectData, i * 32 + 20, 1)[0] = r.seg;
  });

  // 座標轉換
  const c = ct.grid;
  const spacing = [c.x, c.y, c.z].map(len);
  const axes = [c.x, c.y, c.z].map((v, i) => v.map((x) => x / spacing[i]));
  const corner = c.origin.map((o, a) => o - (c.x[a] + c.y[a] + c.z[a]) / 2);
  const toLocal = axes.map((v) => [...v, -dot(v, corner)]);
  const toDose = [grid.x, grid.y, grid.z].map((v) => {
    const n = v.map((x) => x / dot(v, v));
    // 病人座標 = corner + Σ local_i · axis_i
    const row = axes.map((axis) => dot(n, axis));
    return [...row, dot(n, corner) - dot(n, grid.origin)];
  });

  const voxels = grid.nx * grid.ny * grid.nz;
  const made: GPUBuffer[] = [];
  const buffer = (size: number, usage: number) => {
    const b = device.createBuffer({ size, usage });
    made.push(b);
    return b;
  };
  try {
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    const uniform = buffer(160, UNIFORM | COPY_DST);
    const rho = buffer(ct.data.byteLength, STORAGE | COPY_DST);
    device.queue.writeBuffer(rho, 0, ct.data as Float32Array<ArrayBuffer>);
    const rectBuffer = buffer(rectData.byteLength, STORAGE | COPY_DST);
    device.queue.writeBuffer(rectBuffer, 0, rectData);
    const segBuffer = buffer(segData.byteLength, STORAGE | COPY_DST);
    device.queue.writeBuffer(segBuffer, 0, segData);
    const score = buffer(voxels * 4, STORAGE | COPY_SRC | COPY_DST);
    const read = buffer(voxels * 4, MAP_READ | COPY_DST);
    const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: SHADER }), entryPoint: 'main' } });
    const bind = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [uniform, rho, rectBuffer, segBuffer, score].map((b, binding) => ({ binding, resource: { buffer: b } })),
    });

    let rhoMax = 0.001;
    for (const r of ct.data) rhoMax = Math.max(rhoMax, r);
    // 每次送出的歷史數要小，避免 GPU 逾時，也才能更新進度
    const perBatch = histories / MC.batches;
    const each = Math.max(1, Math.min(8, Math.round(perBatch / THREADS)));
    const submits = Math.max(1, Math.round(perBatch / (THREADS * each)));
    const count = MC.batches * submits * THREADS * each;

    const params = new ArrayBuffer(160);
    const f32 = new Float32Array(params);
    const u32 = new Uint32Array(params);
    toDose.forEach((row, i) => f32.set(row, i * 4));
    toLocal.forEach((row, i) => f32.set(row, 12 + i * 4));
    u32.set([c.nx, c.ny, c.nz, each], 24);
    f32.set([...spacing, rhoMax], 28);
    u32.set([grid.nx, grid.ny, grid.nz, rects.length], 32);
    f32.set([total, PENCIL.sourceSigma], 37);

    const sum = new Float64Array(voxels);
    const squares = new Float64Array(voxels);
    let seed = 1;
    for (let batch = 0; batch < MC.batches; batch++) {
      for (let s = 0; s < submits; s++) {
        u32[36] = seed++;
        device.queue.writeBuffer(uniform, 0, params);
        const enc = device.createCommandEncoder();
        if (s === 0) enc.clearBuffer(score);
        const pass = enc.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bind);
        pass.dispatchWorkgroups(THREADS / 64);
        pass.end();
        if (s === submits - 1) enc.copyBufferToBuffer(score, 0, read, 0, voxels * 4);
        device.queue.submit([enc.finish()]);
        // 一次排幾個再等：實體 GPU 上每次都等會很慢
        if (s % 4 !== 3 && s !== submits - 1) continue;
        await device.queue.onSubmittedWorkDone();
        if (cancelled()) return null;
        onProgress((batch * submits + s + 1) / (MC.batches * submits));
      }
      await read.mapAsync(0x1);
      const data = new Uint32Array(read.getMappedRange());
      for (let i = 0; i < voxels; i++) {
        sum[i] += data[i];
        squares[i] += data[i] * data[i];
      }
      read.unmap();
    }
    const bad = (await device.popErrorScope()) ?? (await device.popErrorScope());
    if (bad) throw new Error(bad.message);

    // 劑量 = 沉積 / 密度 / 體積；每個歷史代表 total / count 的 MU·面積
    const volume = len(grid.x) * len(grid.y) * len(grid.z);
    const scale = total / count / volume;
    const mean = new Float32Array(voxels);
    const sigma = new Float32Array(voxels);
    for (let i = 0; i < voxels; i++) {
      const m = sum[i] / MC.batches;
      const variance = Math.max(0, squares[i] / MC.batches - m * m) / (MC.batches - 1);
      mean[i] = sum[i] * scale;
      sigma[i] = Math.sqrt(variance) * MC.batches * scale;
    }
    return { mean, sigma, histories: count };
  } finally {
    made.forEach((b) => b.destroy());
  }
}

/** 水假體（機架 0°、SSD 100）：回傳中心軸指定深度（mm）的相對值。field = 方野邊長 mm */
export async function waterPhantomMc(device: GPUDevice, depths: number[], field = 100, histories = MC.phantomHistories): Promise<number[]> {
  // 40×30×40 cm 水，劑量格 10×2.5×10 mm
  const ct: Density = { grid: { nx: 100, ny: 75, nz: 100, origin: [-198, 2, -198], x: [4, 0, 0], y: [0, 4, 0], z: [0, 0, 4] }, data: new Float32Array(100 * 75 * 100).fill(1) };
  const grid: Grid = { nx: 3, ny: 120, nz: 3, origin: [-10, 1.25, -10], x: [10, 0, 0], y: [0, 2.5, 0], z: [0, 0, 10] };
  const h = field / 2;
  const cp = { g: 0, c: 0, t: 0, w: 0, jx: [-h, h], jy: [-h, h], mlc: [] };
  const beam = { number: 0, name: '', machine: '', model: '', manufacturer: '', type: '', radiation: '', energy: null, doseRate: null, rotation: '', iso: [0, 0, 0], sad: 1000, fluence: '', leafBounds: [], mu: 1, gy: 0, cps: [cp, cp] };
  const r = (await transport(device, ct, grid, [{ beam, from: cp, to: cp, mu: 1 }], histories, () => {}, () => false))!;
  const at = (j: number) => {
    let s = 0;
    for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) s += r.mean[(k * 120 + j) * 3 + i];
    return s / 9;
  };
  return depths.map((d) => {
    const y = Math.min(118.999, Math.max(0, (d - 1.25) / 2.5));
    const j = Math.floor(y);
    return at(j) + (at(j + 1) - at(j)) * (y - j);
  });
}

let reference: Promise<number> | null = null;

/** 回傳每個格點的 cGy（這些段一次療程的總和）與統計標準差 */
export async function computeMc(
  device: GPUDevice,
  ct: Density,
  grid: Grid,
  segs: Segment[],
  histories: number,
  onProgress: (fraction: number) => void,
  cancelled: () => boolean,
): Promise<McResult | null> {
  // 校正只需要算一次。dmax 附近很平，取 12.5–17.5 mm 平均降低雜訊
  reference ??= waterPhantomMc(device, [12.5, 15, 17.5]).then((v) => (v[0] + v[1] + v[2]) / 3);
  reference.catch(() => (reference = null));
  const norm = await reference;
  if (cancelled()) return null;
  const out = await transport(device, ct, grid, segs, histories, onProgress, cancelled);
  if (!out) return null;
  for (let i = 0; i < out.mean.length; i++) {
    out.mean[i] /= norm;
    out.sigma[i] /= norm;
  }
  return out;
}
