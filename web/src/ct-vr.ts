// CT 頁的 3D 體繪製（direct volume rendering）：體資料放進 3D 貼圖，在 fragment shader 沿視線取樣、
// 依轉移函數（HU → 顏色與不透明度）由前往後疊合（Levoy 1988）；另有 3D MIP。
// 用 WebGPU（需要 localhost 或 https）。動態載入，不用時不下載。
//
// 畫面不閃黑的做法：畫布大小只跟版面走；每次改參數先畫一張低解析度預覽，停手後把清晰版分成
// 多條、一次一條畫到離屏貼圖，全部完成才貼上畫布（也避免單次繪製太久讓顯示卡驅動重置）。

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Volume } from './ct-volume';
import { getDevice } from './ct-mc';

// TypeScript 的 DOM 型別有 WebGPU 的介面，但沒有執行期常數
declare const GPUBufferUsage: Record<'UNIFORM' | 'COPY_DST', number>;
declare const GPUTextureUsage: Record<'TEXTURE_BINDING' | 'COPY_DST' | 'RENDER_ATTACHMENT', number>;

export interface VrFrame {
  origin: number[];
  u: number[];
  v: number[];
  w: number[];
}

export type VrPreset = 'bone' | 'skin' | 'lung' | 'xray';

export interface VrOptions {
  preset: VrPreset;
  mip: boolean;
  /** 轉移函數整個平移（HU） */
  shift: number;
  /** 不透明度倍率（MIP 時是對比） */
  opacity: number;
  shade: boolean;
  /** 沿 u、v、切片方向各自從一側切掉的比例 0–1 */
  crop: [number, number, number];
}

/** 轉移函數控制點：[HU, 每 mm 的不透明度, 顏色] */
const PRESETS: Record<VrPreset, [number, number, number][]> = {
  bone: [[150, 0, 0xb08060], [300, 0.2, 0xe0c9a0], [700, 0.6, 0xfff2dc], [1500, 0.8, 0xffffff]],
  skin: [[-500, 0, 0xc08060], [-200, 0.3, 0xd99a78], [100, 0.45, 0xe8b090], [400, 0.8, 0xfff2dc]],
  lung: [[-950, 0, 0x4060a0], [-800, 0.012, 0x6a90d0], [-550, 0.03, 0xe0a0a0], [-300, 0.06, 0xf0c0b0], [-150, 0, 0xf0c0b0]],
  xray: [[-200, 0, 0x804040], [20, 0.004, 0xb05050], [150, 0.012, 0xc87060], [250, 0.05, 0xe0c9a0], [600, 0.35, 0xfff2dc]],
};

const HU_MIN = -1024;
const HU_MAX = 3071;
/** 超過就面內減半（半精度貼圖每個體素 2 bytes） */
const MAX_VOXELS = 160_000_000;

// ---------------------------------------------------------------- 資料前處理

interface Grid {
  dims: [number, number, number];
  spacing: [number, number, number];
  data: Int16Array;
}

/** 切片間距可能不一致：依實際距離線性內插成等距；太大時面內取平均縮小 */
function toGrid(v: Volume, maxSide: number): Grid {
  let f = 1;
  while (Math.max(v.nx, v.ny) / f > maxSide || (v.nx / f) * (v.ny / f) * v.nz > MAX_VOXELS) f *= 2;
  const nx = Math.floor(v.nx / f);
  const ny = Math.floor(v.ny / f);
  const gaps = Array.from({ length: v.nz - 1 }, (_, k) => v.z[k + 1] - v.z[k]).filter((g) => g > 0);
  gaps.sort((a, b) => a - b);
  const dz = gaps.length ? gaps[gaps.length >> 1] : 1;
  const nz = Math.min(maxSide, Math.round(v.z[v.nz - 1] / dz) + 1);
  const step = nz > 1 ? v.z[v.nz - 1] / (nz - 1) : dz;
  const data = new Int16Array(nx * ny * nz);
  const slice = (k: number) => {
    if (f === 1) return v.data.subarray(k * v.nx * v.ny, (k + 1) * v.nx * v.ny);
    const out = new Int16Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let sum = 0;
        for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) sum += v.data[(k * v.ny + j * f + b) * v.nx + i * f + a];
        out[j * nx + i] = Math.round(sum / (f * f));
      }
    }
    return out;
  };
  let k = 0;
  for (let z = 0; z < nz; z++) {
    const mm = z * step;
    while (k < v.nz - 2 && v.z[k + 1] <= mm) k++;
    const k1 = Math.min(k + 1, v.nz - 1);
    const gap = v.z[k1] - v.z[k];
    const t = gap > 0 ? Math.min(1, Math.max(0, (mm - v.z[k]) / gap)) : 0;
    const a = slice(k);
    const o = data.subarray(z * nx * ny, (z + 1) * nx * ny);
    if (t < 1e-3) o.set(a);
    else {
      const b = slice(k1);
      for (let i = 0; i < o.length; i++) o[i] = Math.round(a[i] + (b[i] - a[i]) * t);
    }
  }
  return { dims: [nx, ny, nz], spacing: [v.sx * f, v.sy * f, step], data };
}

/**
 * 去床板：逐張取「HU > −300 的最大連通區」當身體（內部的空氣一併保留），外面設成空氣。
 * 和身體分開的部位（例如抬起的手臂）也會一起被去掉。
 */
export function removeTable(data: Int16Array, nx: number, ny: number, nz: number): Int16Array {
  const out = data.slice();
  const n = nx * ny;
  const label = new Int32Array(n);
  const stack = new Int32Array(n);
  const body = new Uint8Array(n);
  const outside = new Uint8Array(n);
  for (let k = 0; k < nz; k++) {
    const s = out.subarray(k * n, (k + 1) * n);
    /** 從 seed 沿 4 鄰域填滿所有 ok 的像素，回傳個數 */
    const fill = (seed: number, ok: (p: number) => boolean, mark: (p: number) => void) => {
      let top = 0;
      let count = 0;
      mark(seed);
      stack[top++] = seed;
      while (top) {
        const p = stack[--top];
        count++;
        const x = p % nx;
        for (const q of [x > 0 ? p - 1 : -1, x < nx - 1 ? p + 1 : -1, p - nx, p + nx]) {
          if (q >= 0 && q < n && ok(q)) {
            mark(q);
            stack[top++] = q;
          }
        }
      }
      return count;
    };
    label.fill(0);
    let id = 0;
    let best = 0;
    let bestSize = 0;
    for (let p = 0; p < n; p++) {
      if (label[p] || s[p] <= -300) continue;
      id++;
      const size = fill(p, (q) => !label[q] && s[q] > -300, (q) => (label[q] = id));
      if (size > bestSize) [best, bestSize] = [id, size];
    }
    // 從影像邊框往內填「非身體」；填不到的就是身體與它包住的空腔
    outside.fill(0);
    for (let p = 0; p < n; p++) {
      const x = p % nx;
      const border = x === 0 || x === nx - 1 || p < nx || p >= n - nx;
      if (border && !outside[p] && label[p] !== best) fill(p, (q) => !outside[q] && label[q] !== best, (q) => (outside[q] = 1));
    }
    for (let p = 0; p < n; p++) body[p] = best && !outside[p] ? 1 : 0;
    // 向外留 2 個像素，保住皮膚表面的漸層
    for (let r = 0; r < 2; r++) {
      const prev = body.slice();
      for (let p = 0; p < n; p++) {
        const x = p % nx;
        if (!prev[p] && ((x > 0 && prev[p - 1]) || (x < nx - 1 && prev[p + 1]) || prev[p - nx] || prev[p + nx])) body[p] = 1;
      }
    }
    for (let p = 0; p < n; p++) if (!body[p]) s[p] = HU_MIN;
  }
  return out;
}

/** i16 → 半精度浮點（r16float 可線性內插；|HU| ≤ 2048 的整數可精確表示） */
let halfLut: Uint16Array | null = null;
function toHalf(data: Int16Array): Uint16Array {
  if (!halfLut) {
    halfLut = new Uint16Array(65536);
    for (let v = -32768; v < 32768; v++) halfLut[v & 0xffff] = THREE.DataUtils.toHalfFloat(v);
  }
  const out = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = halfLut[data[i] & 0xffff];
  return out;
}

/** 控制點 → 每 1 HU 一格的 RGBA 查表 */
function bakeTransfer(points: [number, number, number][], out: Uint8Array): void {
  let i = 0;
  for (let n = 0; n < HU_MAX - HU_MIN + 1; n++) {
    const hu = HU_MIN + n;
    while (i < points.length - 2 && points[i + 1][0] <= hu) i++;
    const [h0, a0, c0] = points[i];
    const [h1, a1, c1] = points[i + 1];
    const f = Math.min(1, Math.max(0, (hu - h0) / (h1 - h0)));
    for (let c = 0; c < 3; c++) {
      const s = 16 - c * 8;
      out[n * 4 + c] = Math.round(((c0 >> s) & 255) * (1 - f) + ((c1 >> s) & 255) * f);
    }
    out[n * 4 + 3] = Math.round((a0 + (a1 - a0) * f) * 255);
  }
}

// ---------------------------------------------------------------- shader

const SHADER = /* wgsl */ `
struct Params {
  inv: mat4x4f,                     // NDC → 貼圖座標（0–1）
  size: vec3f, step: f32,           // 體資料實際大小與取樣間距（mm）
  texel: vec3f, shift: f32,         // 1 / dims、轉移函數平移（HU）
  lo: vec3f, opacity: f32,          // 剖切後的範圍
  hi: vec3f, flags: u32,            // bit0 打光、bit1 MIP
}
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var vol: texture_3d<f32>;
@group(0) @binding(2) var tf: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;

struct V { @builtin(position) pos: vec4f, @location(0) ndc: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;   // 蓋滿畫面的一個三角形
  return V(vec4f(p, 0.0, 1.0), p);
}

const BG = vec3f(0.063, 0.063, 0.078);

fn hu(p: vec3f) -> f32 { return textureSampleLevel(vol, smp, p, 0.0).r; }
fn transfer(v: f32) -> vec4f { return textureSampleLevel(tf, smp, vec2f((v - P.shift + 1024.5) / 4096.0, 0.5), 0.0); }
fn unproject(ndc: vec2f, z: f32) -> vec3f { let q = P.inv * vec4f(ndc, z, 1.0); return q.xyz / q.w; }

@fragment fn fs(in: V) -> @location(0) vec4f {
  let eye = unproject(in.ndc, -1.0);   // 相機矩陣是 three.js 的（NDC z 為 −1–1）
  let dir = normalize(unproject(in.ndc, 1.0) - eye);
  let inv = 1.0 / dir;
  let a = (P.lo - eye) * inv;
  let b = (P.hi - eye) * inv;
  let near = min(a, b);
  let far = max(a, b);
  var t = max(max(max(near.x, near.y), near.z), 0.0);
  let end = min(min(far.x, far.y), far.z);
  if (t >= end) { return vec4f(BG, 1.0); }
  let dt = P.step / length(dir * P.size);
  // 起點加雜訊，消除等距取樣的條紋
  t += dt * fract(sin(dot(in.pos.xy, vec2f(12.9898, 78.233))) * 43758.5453);

  if ((P.flags & 2u) != 0u) {
    var best = -1024.0;
    for (var i = 0; i < 4000 && t < end; i++) { best = max(best, hu(eye + dir * t)); t += dt; }
    let w = 1200.0 / P.opacity;
    return vec4f(vec3f(clamp((best - (300.0 + P.shift - w * 0.5)) / w, 0.0, 1.0)), 1.0);
  }

  let view = -normalize(dir * P.size);
  var acc = vec4f(0.0);
  for (var i = 0; i < 4000 && t < end && acc.a <= 0.98; i++) {
    let p = eye + dir * t;
    t += dt;
    var c = transfer(hu(p));
    if (c.a <= 0.0) { continue; }
    // 不透明度以每 mm 定義，依實際取樣間距換算
    let alpha = 1.0 - pow(1.0 - min(c.a * P.opacity, 0.999), P.step);
    if ((P.flags & 1u) != 0u) {
      let d = P.texel;
      let g = vec3f(
        hu(p + vec3f(d.x, 0.0, 0.0)) - hu(p - vec3f(d.x, 0.0, 0.0)),
        hu(p + vec3f(0.0, d.y, 0.0)) - hu(p - vec3f(0.0, d.y, 0.0)),
        hu(p + vec3f(0.0, 0.0, d.z)) - hu(p - vec3f(0.0, 0.0, d.z))) / (2.0 * d * P.size);
      let len = length(g);
      if (len > 1.0) {
        // 頭燈：兩面都打光
        let k = abs(dot(g / len, view));
        c = vec4f(c.rgb * (0.25 + 0.75 * k) + vec3f(0.18 * pow(k, 32.0)), c.a);
      }
    }
    acc += (1.0 - acc.a) * alpha * vec4f(c.rgb, 1.0);
  }
  return vec4f(acc.rgb + (1.0 - acc.a) * BG, 1.0);
}
`;

/** 把離屏影像放大 / 原樣貼到畫布 */
const BLIT = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return V(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}
@fragment fn fs(in: V) -> @location(0) vec4f { return textureSampleLevel(src, smp, in.uv, 0.0); }
`;

// ---------------------------------------------------------------- 畫面

/** 清晰版分成幾條畫 */
const STRIPS = 16;

/** `onLost`：顯示卡裝置遺失（驅動重置等），這個 view 不能再用 */
export async function createVolumeView(host: HTMLElement, onLost: () => void) {
  const { device } = await getDevice();
  void device.lost.then(onLost);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgpu') as unknown as GPUCanvasContext;
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  host.append(canvas);
  const maxSide = device.limits.maxTextureDimension3D;

  const makePipeline = async (code: string) => {
    const module = device.createShaderModule({ code });
    const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error');
    if (errors.length) throw new Error(`WGSL ${errors[0].lineNum}:${errors[0].linePos} ${errors[0].message}`);
    return device.createRenderPipelineAsync({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] } });
  };
  const pipeline = await makePipeline(SHADER);
  const blit = await makePipeline(BLIT);
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const uniform = device.createBuffer({ size: 128, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const tfData = new Uint8Array((HU_MAX - HU_MIN + 1) * 4);
  const tfTex = device.createTexture({ size: [HU_MAX - HU_MIN + 1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 10000);
  camera.up.set(0, 0, 1); // 病人座標 z = 頭頂
  const model = new THREE.Matrix4(); // 貼圖座標 → 病人座標
  const size = new THREE.Vector3(1, 1, 1);
  const texel = new THREE.Vector3();
  let opts: VrOptions = { preset: 'bone', mip: false, shift: 0, opacity: 1, shade: true, crop: [0, 0, 0] };
  let fineStep = 1;

  let volTex: GPUTexture | null = null;
  let bind: GPUBindGroup | null = null;
  /** 預覽（半解析度）與清晰版的離屏貼圖 */
  let low: GPUTexture | null = null;
  let full: GPUTexture | null = null;
  /** 每次要求重畫就加一，舊的清晰版工作看到就放棄 */
  let generation = 0;
  let queued = false;
  let idle = 0;

  function target(old: GPUTexture | null, w: number, h: number): GPUTexture {
    if (old && old.width === w && old.height === h) return old;
    old?.destroy();
    return device.createTexture({ size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  }

  function writeParams(step: number): void {
    camera.updateMatrixWorld();
    const inv = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(model).invert();
    const b = new ArrayBuffer(128);
    const f = new Float32Array(b);
    f.set(inv.elements, 0);
    f.set([size.x, size.y, size.z, step], 16);
    f.set([texel.x, texel.y, texel.z, opts.shift], 20);
    f.set([...opts.crop, opts.opacity], 24);
    f.set([1, 1, 1], 28);
    new Uint32Array(b)[31] = (opts.shade ? 1 : 0) | (opts.mip ? 2 : 0);
    device.queue.writeBuffer(uniform, 0, b);
  }

  function pass(enc: GPUCommandEncoder, view: GPUTextureView, p: GPURenderPipeline, group: GPUBindGroup, loadOp: GPULoadOp, rows?: [number, number, number]): void {
    const rp = enc.beginRenderPass({ colorAttachments: [{ view, loadOp, storeOp: 'store' }] });
    rp.setPipeline(p);
    rp.setBindGroup(0, group);
    if (rows) rp.setScissorRect(0, rows[0], rows[2], rows[1]);
    rp.draw(3);
    rp.end();
  }

  function present(enc: GPUCommandEncoder, src: GPUTexture): void {
    const group = device.createBindGroup({
      layout: blit.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: src.createView() }, { binding: 1, resource: sampler }],
    });
    pass(enc, context.getCurrentTexture().createView(), blit, group, 'clear');
  }

  function preview(): void {
    queued = false;
    if (!bind || !canvas.width || !canvas.height) return;
    low = target(low, Math.max(1, canvas.width >> 1), Math.max(1, canvas.height >> 1));
    writeParams(fineStep * 3);
    const enc = device.createCommandEncoder();
    pass(enc, low.createView(), pipeline, bind, 'clear');
    present(enc, low);
    device.queue.submit([enc.finish()]);
  }

  async function refine(mine: number): Promise<void> {
    if (!bind || !canvas.width || !canvas.height) return;
    full = target(full, canvas.width, canvas.height);
    const rows = Math.ceil(full.height / STRIPS);
    for (let y = 0; y < full.height; y += rows) {
      if (mine !== generation) return;
      writeParams(fineStep);
      const enc = device.createCommandEncoder();
      pass(enc, full.createView(), pipeline, bind, 'load', [y, Math.min(rows, full.height - y), full.width]);
      device.queue.submit([enc.finish()]);
      // 只是為了一次只排一條；失敗（裝置遺失）由 onLost 處理
      await device.queue.onSubmittedWorkDone().catch(() => {});
    }
    if (mine !== generation) return;
    const enc = device.createCommandEncoder();
    present(enc, full);
    device.queue.submit([enc.finish()]);
  }

  /** 馬上出預覽，停手一下子後補清晰版 */
  function draw(): void {
    const mine = ++generation;
    clearTimeout(idle);
    idle = window.setTimeout(() => void refine(mine), 200);
    if (!queued) {
      queued = true;
      requestAnimationFrame(preview);
    }
  }

  const controls = new OrbitControls(camera, canvas);
  controls.addEventListener('change', draw);
  new ResizeObserver(() => {
    const w = Math.round(host.clientWidth * devicePixelRatio);
    const h = Math.round(host.clientHeight * devicePixelRatio);
    if (!w || !h || (w === canvas.width && h === canvas.height)) return;
    canvas.width = w;
    canvas.height = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    generation++; // 進行中的清晰版大小不對了
    preview(); // 改大小會清掉畫布，同一輪就補上
    draw();
  }).observe(host);

  /** 原始（含床板）與去床板後的格點 */
  let grid: Grid | null = null;
  let cleaned: Int16Array | null = null;
  let useCleaned = false;

  function upload(): void {
    if (!grid) return;
    if (useCleaned) cleaned ??= removeTable(grid.data, ...grid.dims);
    const [nx, ny, nz] = grid.dims;
    const tex = device.createTexture({ size: [nx, ny, nz], dimension: '3d', format: 'r16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    device.queue.writeTexture({ texture: tex }, toHalf(useCleaned ? cleaned! : grid.data) as BufferSource, { bytesPerRow: nx * 2, rowsPerImage: ny }, [nx, ny, nz]);
    volTex?.destroy();
    volTex = tex;
    bind = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniform } },
        { binding: 1, resource: tex.createView() },
        { binding: 2, resource: tfTex.createView() },
        { binding: 3, resource: sampler },
      ],
    });
  }

  function resetView(): void {
    const center = new THREE.Vector3(0.5, 0.5, 0.5).applyMatrix4(model);
    const d = (size.length() / 2 / Math.sin((camera.fov * Math.PI) / 360)) * 0.85;
    controls.target.copy(center);
    camera.position.set(center.x, center.y - d, center.z); // 從病人前方看（LPS 的 −y 方向）
    controls.update();
    draw();
  }

  return {
    setVolume(v: Volume, f: VrFrame, noTable: boolean): { dims: number[] } {
      grid = toGrid(v, maxSide);
      cleaned = null;
      useCleaned = noTable;
      upload();
      const { dims, spacing } = grid;
      size.set(dims[0] * spacing[0], dims[1] * spacing[1], dims[2] * spacing[2]);
      texel.set(1 / dims[0], 1 / dims[1], 1 / dims[2]);
      fineStep = Math.max(0.3, Math.min(...spacing) * 0.7);
      // 貼圖座標 → 病人座標：貼圖邊界在第一個體素中心往外半格
      const col = (a: number[], len: number) => new THREE.Vector3(a[0], a[1], a[2]).multiplyScalar(len);
      const o = new THREE.Vector3(...(f.origin as [number, number, number]))
        .add(col(f.u, -v.sx / 2))
        .add(col(f.v, -v.sy / 2))
        .add(col(f.w, -spacing[2] / 2));
      model.makeBasis(col(f.u, size.x), col(f.v, size.y), col(f.w, size.z)).setPosition(o);
      resetView();
      return { dims };
    },

    setNoTable(on: boolean): void {
      if (on === useCleaned) return;
      useCleaned = on;
      upload();
      draw();
    },

    set(o: VrOptions): void {
      opts = o;
      bakeTransfer(PRESETS[o.preset], tfData);
      device.queue.writeTexture({ texture: tfTex }, tfData, { bytesPerRow: tfData.length }, [tfData.length / 4, 1]);
      draw();
    },

    resetView,

    clear(): void {
      generation++;
      clearTimeout(idle);
      grid = cleaned = null;
      volTex?.destroy();
      volTex = null;
      bind = null;
      // 畫成底色
      const enc = device.createCommandEncoder();
      enc.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', clearValue: [0.063, 0.063, 0.078, 1], storeOp: 'store' }] }).end();
      device.queue.submit([enc.finish()]);
    },
  };
}
