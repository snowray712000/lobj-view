// CT 分頁（/ct）：瀏覽資料夾，顯示其中的 DICOM 影像（單張或 MPR 三平面、MIP / MinIP / 平均投影、
// 視窗 / 縮放 / 平移、HU 讀值、標籤）。體資料運算見 ct-volume.ts。
// 後端見 src/ct.rs；像素以 i16（HU）傳來，視窗化在前端做，調整時不必重新下載。

import './apple-color-ios.css';
import './style.css';
import './auth';
import './ct.css';
import './help.css';
import { initCtHelp } from './ct-help';
import { attachLongPress } from './ctxmenu';
import { listLobj, type LobjListing } from './lobj';
import { createDoseOverlay, type PlaneGeom } from './ct-overlay';
import { applyStatic, onLangChange, t } from './i18n';
import { currentDir, initPicker, recordRecent } from './picker';
import type { Mesh3 } from './ct-mc';
import { EMPTY, makeVolume, nearestSlice, plane, type Axis, type Plane, type Projection, type Volume } from './ct-volume';

interface Series {
  description: string;
  number: string;
  modality: string;
  patient_id: string;
  study_date: string;
  rows: number;
  cols: number;
  spacing: [number, number] | null;
  thickness: number | null;
  orientation: number[];
  frame: string;
  origin: number[] | null;
  windows: { c: number; w: number; name: string }[];
  slices: { file: string; pos: number | null }[];
  /** .mha 影像的檔名（整個體積一次下載）；DICOM 序列沒有 */
  mha?: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const join = (dir: string, name: string) => (dir ? `${dir.endsWith('/') ? dir : `${dir}/`}${name}` : name);

try {
  const th = localStorage.getItem('lobj-view-theme');
  if (th) document.documentElement.dataset.theme = th;
} catch {
  /* 沿用系統主題 */
}
applyStatic();
initCtHelp();

/** 一個視圖：固定某一軸看一個平面 */
interface View {
  axis: Axis;
  el: HTMLDivElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** 原始解析度的灰階影像，再由 canvas 縮放貼上 */
  img: HTMLCanvasElement;
  data: Plane | null;
  /** data 是用什麼條件算的；沒變就不重算（調視窗時） */
  key: string;
  zoom: number;
  panX: number;
  panY: number;
  probe: string;
}

let cur = { path: '', parent: false, up: null, dirs: [], zips: [], files: [], selected: null } as unknown as LobjListing;
let series: Series[] = [];
let si = 0; // 目前序列
let vol: Volume | null = null;
/** 目前序列：哪些切片已在 vol 裡 */
let loaded = new Set<number>();
let pending = new Map<number, Promise<void>>();
/** 三個視圖共同指向的體素 [i, j, k] */
const pos: [number, number, number] = [0, 0, 0];
let mpr = false;
let proj: Projection = 'none';
let slab = 10; // 投影厚度（mm）
let maximized: Axis | null = null;
let iso = false; // 3D 等值面版面
let vr = false; // 3D 體繪製版面
let rt = false; // 放療示意版面
let rtView: Promise<Awaited<ReturnType<typeof import('./ct-rt').createRtView>>> | null = null;
let active: Axis = 0; // 方向鍵作用的視圖
let wc = 40;
let ww = 400;
let msg = '';
let gen = 0; // 切換資料夾時丟棄舊的回應

// ---------------------------------------------------------------- 下載

const slicePath = (k: number) => join(cur.path, series[si].slices[k].file);

/** 把第 k 張下載進 vol */
function ensure(k: number): Promise<void> {
  if (loaded.has(k)) return Promise.resolve();
  if (series[si].mha) return ensureMha(series[si]);
  let p = pending.get(k);
  if (p) return p;
  const [v, l, q] = [vol!, loaded, pending];
  p = fetch(`/api/ct-slice?path=${encodeURIComponent(slicePath(k))}`)
    .then(async (r) => {
      if (!r.ok) throw new Error(await r.text());
      const pix = new Int16Array(await r.arrayBuffer());
      if (pix.length !== v.nx * v.ny) throw new Error(t().ctBadSize);
      v.data.set(pix, k * pix.length);
      l.add(k);
    })
    .finally(() => q.delete(k));
  q.set(k, p);
  return p;
}

/** .mha：一個要求拿整個體積；沒有模態 = CT 時依數值分布給預設視窗 */
function ensureMha(s: Series): Promise<void> {
  let p = pending.get(-1);
  if (p) return p;
  const [v, l, q] = [vol!, loaded, pending];
  p = fetch(`/api/mha?path=${encodeURIComponent(join(cur.path, s.mha!))}`)
    .then(async (r) => {
      if (!r.ok) throw new Error(await r.text());
      const pix = new Int16Array(await r.arrayBuffer());
      if (pix.length !== v.data.length) throw new Error(t().ctBadSize);
      v.data.set(pix);
      for (let k = 0; k < v.nz; k++) l.add(k);
      if (s.modality !== 'CT' && !s.windows.length && vol === v) {
        s.windows = [autoWindow(pix)];
        renderPresets();
        setWindow(s.windows[0].c, s.windows[0].w);
      }
    })
    .finally(() => q.delete(-1));
  q.set(-1, p);
  return p;
}

/** 第 1～99 百分位（抽樣；略過 0 以下的背景） */
function autoWindow(pix: Int16Array): { c: number; w: number; name: string } {
  const sample: number[] = [];
  for (let i = 0; i < pix.length; i += 101) if (pix[i] > 0) sample.push(pix[i]);
  sample.sort((a, b) => a - b);
  const lo = sample[Math.floor(sample.length * 0.01)] ?? 0;
  const hi = sample[Math.floor(sample.length * 0.99)] ?? 1;
  return { c: Math.round((lo + hi) / 2), w: Math.max(1, hi - lo), name: 'Auto' };
}

/** MPR 與投影需要整組切片 */
const needAll = () => mpr || iso || vr || rt || proj !== 'none';
let loadingAll: Volume | null = null;

async function loadAll(): Promise<void> {
  const v = vol;
  if (!v || loadingAll === v || loaded.size === v.nz) return;
  loadingAll = v;
  const order = Array.from({ length: v.nz }, (_, k) => k).sort((a, b) => Math.abs(a - pos[2]) - Math.abs(b - pos[2]));
  let next = 0;
  let last = 0;
  let failed = '';
  const worker = async () => {
    while (next < order.length && vol === v && needAll()) {
      const k = order[next++];
      try {
        await ensure(k);
      } catch (e) {
        failed = `${series[si]?.slices[k]?.file}: ${e instanceof Error ? e.message : String(e)}`;
      }
      if (vol !== v) return;
      $('ct-msg').textContent = t().ctLoadingVol(loaded.size, v.nz);
      // 下載中每隔一下重畫一次，看得到逐漸補齊
      if (performance.now() - last > 400) {
        last = performance.now();
        render();
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (loadingAll === v) loadingAll = null;
  if (vol !== v) return;
  $('ct-msg').textContent = failed || msg;
  render();
}

// ---------------------------------------------------------------- 視圖

function makeView(axis: Axis): View {
  const el = document.createElement('div');
  el.className = 'ct-view';
  el.dataset.axis = String(axis);
  el.innerHTML =
    '<canvas></canvas><div class="ov tl"></div><div class="ov bl"></div><div class="ov br"></div>' +
    '<span class="ov or l"></span><span class="ov or r"></span><span class="ov or t"></span><span class="ov or b"></span>' +
    '<button type="button" class="max">⛶</button>';
  $('ct-views').append(el);
  const canvas = el.querySelector('canvas')!;
  const view: View = { axis, el, canvas, ctx: canvas.getContext('2d')!, img: document.createElement('canvas'), data: null, key: '', zoom: 1, panX: 0, panY: 0, probe: '' };
  new ResizeObserver(() => resize(view)).observe(el);
  bindView(view);
  el.querySelector('.max')!.addEventListener('click', () => {
    maximized = maximized === axis ? null : axis;
    applyLayout();
  });
  return view;
}

const visible = () => views.filter((v) => !v.el.hidden);

function applyLayout(): void {
  for (const v of views) v.el.hidden = iso || vr || rt || (mpr ? maximized !== null && maximized !== v.axis : v.axis !== 0);
  $('ct-3d').hidden = !iso;
  $('ct-side').classList.toggle('iso', iso);
  $('ct-vr-host').hidden = !vr;
  $('ct-side').classList.toggle('vr', vr);
  $('ct-vr').classList.toggle('on', vr);
  $('ct-rt-host').hidden = !rt;
  $('ct-side').classList.toggle('rt', rt);
  $('ct-rt').classList.toggle('on', rt);
  void rtView?.then((v) => v.setShown(rt));
  $('ct-iso').classList.toggle('on', iso);
  $('ct-views').classList.toggle('grid', mpr && maximized === null);
  for (const v of views) v.el.querySelector<HTMLElement>('.max')!.hidden = !mpr;
  $('ct-single').classList.toggle('on', !mpr && !iso && !vr && !rt);
  $('ct-mpr').classList.toggle('on', mpr);
  $('ct-slabrow').hidden = proj === 'none';
  if (!mpr) active = 0;
  render();
}

// ---------------------------------------------------------------- 繪圖

/** 算出平面（有需要才重算）→ 依目前視窗上灰階 → 畫 */
function renderView(view: View): void {
  if (!vol || view.el.hidden) return;
  const c = pos[view.axis === 0 ? 2 : view.axis === 1 ? 1 : 0];
  // 單一原始切面只跟那一張有關；其他情況跟已下載的張數有關
  const version = view.axis === 0 && proj === 'none' ? Number(loaded.has(c)) : loaded.size;
  const key = `${c}|${proj}|${proj === 'none' ? 0 : slab}|${version}|${dose.version()}`;
  if (view.key !== key) {
    // 要看的那張還沒到：先留著上一張
    if (view.axis === 0 && proj === 'none' && !loaded.has(c) && view.data) return;
    view.data = plane(vol, view.axis, c, proj, slab);
    view.key = key;
  }
  paint(view);
}

const render = () => views.forEach(renderView);

/** HU → 灰階（線性視窗） */
function paint(view: View): void {
  const p = view.data;
  if (!p) return;
  view.img.width = p.w;
  view.img.height = p.h;
  const g = view.img.getContext('2d')!;
  const data = g.createImageData(p.w, p.h);
  const out = new Uint32Array(data.data.buffer);
  const lo = wc - ww / 2;
  const k = 255 / ww;
  for (let i = 0; i < out.length; i++) {
    let v = (p.pix[i] - lo) * k;
    v = v < 0 ? 0 : v > 255 ? 255 : v | 0;
    out[i] = 0xff000000 | (v << 16) | (v << 8) | v;
  }
  // 投影是一整層厚度，沒有單一位置可以對劑量，所以只疊在切面上
  const geom = proj === 'none' ? planeGeom(view) : null;
  if (geom) dose.blend(out, p.w, p.h, geom);
  g.putImageData(data, 0, 0);
  draw(view);
}

/** 目前視圖的切面在病人座標裡的位置 */
function planeGeom(view: View): PlaneGeom | null {
  const s = series[si];
  const p = view.data;
  if (!s || !vol || !p) return null;
  const [a, b, c] = axes(s);
  const u = a.length ? a : [1, 0, 0];
  const v = b.length ? b : [0, 1, 0];
  const w = c.length ? c : [0, 0, -1];
  const at = (i: number, j: number, mm: number) => (s.origin ?? [0, 0, 0]).map((o, n) => o + u[n] * i * vol!.sx + v[n] * j * vol!.sy + w[n] * mm);
  const step = (d: number[], mm: number) => d.map((x) => x * mm);
  if (view.axis === 0) return { origin: at(0, 0, vol.z[pos[2]]), dx: step(u, p.dx), dy: step(v, p.dy) };
  if (view.axis === 1) return { origin: at(0, pos[1], 0), dx: step(u, p.dx), dy: step(w, p.dy) };
  return { origin: at(pos[0], 0, 0), dx: step(v, p.dx), dy: step(w, p.dy) };
}

/** 影像在畫布上的位置（畫布像素）：保持實際長寬比、置中後套縮放與平移 */
function layout(view: View, p: Plane) {
  const { canvas } = view;
  const fit = Math.min(canvas.width / (p.w * p.dx), canvas.height / (p.h * p.dy)) * view.zoom;
  const w = p.w * p.dx * fit;
  const h = p.h * p.dy * fit;
  return { x: (canvas.width - w) / 2 + view.panX, y: (canvas.height - h) / 2 + view.panY, w, h };
}

/** 各固定軸的代表色：十字線用它指出另外兩個平面在哪 */
const COLORS = ['#ff453a', '#30d158', '#0a84ff'];

/** 體素 pos 在這個視圖影像上的像素座標，以及直線 / 橫線各代表哪一軸 */
function crossAt(view: View, p: Plane) {
  const zy = () => vol!.z[pos[2]] / p.dy + 0.5;
  if (view.axis === 0) return { x: pos[0] + 0.5, y: pos[1] + 0.5, vx: 2, hz: 1 };
  if (view.axis === 1) return { x: pos[0] + 0.5, y: zy(), vx: 2, hz: 0 };
  return { x: pos[1] + 0.5, y: zy(), vx: 1, hz: 0 };
}

function draw(view: View): void {
  const { ctx, canvas } = view;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const p = view.data;
  if (!p) return;
  const r = layout(view, p);
  ctx.imageSmoothingEnabled = view.zoom < 4; // 放大很多時看得到原始像素
  ctx.drawImage(view.img, r.x, r.y, r.w, r.h);
  if (mpr) {
    const c = crossAt(view, p);
    const x = r.x + (c.x / p.w) * r.w;
    const y = r.y + (c.y / p.h) * r.h;
    const gap = 12 * devicePixelRatio; // 中心留空，不蓋住要看的地方
    const line = (color: string, pts: number[][]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = devicePixelRatio;
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of pts) {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
      }
      ctx.stroke();
    };
    line(COLORS[c.vx], [[x, 0, x, y - gap], [x, y + gap, x, canvas.height]]);
    line(COLORS[c.hz], [[0, y, x - gap, y], [x + gap, y, canvas.width, y]]);
  }
  overlay(view);
}

/** 病人座標系（LPS）的方向向量 → 字母 */
function dirLetter(v: number[]): string {
  if (v.length < 3) return '';
  const a = v.map(Math.abs);
  const i = a.indexOf(Math.max(...a));
  return (['LR', 'PA', 'SI'][i] ?? '')[v[i] > 0 ? 0 : 1] ?? '';
}

/** 影像的 u（向右）、v（向下）、k（下一張）三個方向 */
function axes(s: Series): number[][] {
  const o = s.orientation;
  if (o.length < 6) return [[], [], []];
  const u = o.slice(0, 3);
  const v = o.slice(3, 6);
  // 後端依法向量由大到小排，所以 k 的方向是 −(u × v)；沒有位置資訊時順序不保證
  const k = s.slices.every((x) => x.pos !== null) ? [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]] : [];
  return [u, v, k];
}

/** 依平面的法向量命名（軸 / 冠狀 / 矢狀） */
function planeName(s: Series, axis: Axis): string {
  const [u, v, k] = axes(s);
  const n = (axis === 0 ? k : axis === 1 ? v : u).map(Math.abs);
  const names = [t().ctSagittal, t().ctCoronal, t().ctAxial];
  return n.length === 3 ? names[n.indexOf(Math.max(...n))] : names[[2, 1, 0][axis]];
}

function overlay(view: View): void {
  const p = view.data;
  const s = series[si];
  if (!p || !s || !vol) return;
  const q = (c: string) => view.el.querySelector<HTMLElement>(c)!;
  const [u, v, k] = axes(s);
  const [right, down] = view.axis === 0 ? [u, v] : view.axis === 1 ? [u, k] : [v, k];
  const neg = (a: number[]) => a.map((x) => -x);
  q('.or.r').textContent = dirLetter(right);
  q('.or.l').textContent = dirLetter(neg(right));
  q('.or.b').textContent = dirLetter(down);
  q('.or.t').textContent = dirLetter(neg(down));
  const i = view.axis === 0 ? 2 : view.axis === 1 ? 1 : 0;
  const n = [vol.nx, vol.ny, vol.nz][i];
  const info = view.axis === 0 ? [s.patient_id, `${s.modality} ${s.description}`.trim(), s.study_date] : [];
  const projName = { none: '', mip: 'MIP', minip: 'MinIP', mean: t().ctMean }[proj];
  const title = [mpr ? planeName(s, view.axis) : '', projName && `${projName} ${slab} mm`].filter(Boolean).join(' · ');
  const tl = q('.tl');
  tl.textContent = [title, ...info].filter(Boolean).join('\n');
  tl.style.color = mpr ? COLORS[view.axis] : '';
  q('.bl').textContent = view.probe;
  const at = view.axis === 0 ? s.slices[pos[2]].pos : null;
  q('.br').textContent = [
    `${pos[i] + 1} / ${n}`,
    at === null ? '' : `${at.toFixed(1)} mm`,
    view.axis === 0 && s.thickness !== null ? `${t().ctThick} ${s.thickness} mm` : '',
    view.axis === 0 ? `C ${Math.round(wc)}  W ${Math.round(ww)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** pos 改變後：同步滑桿、下載、重畫 */
async function show(): Promise<void> {
  const s = series[si];
  if (!s || !vol) return;
  const [g, a, k] = [gen, si, pos[2]];
  $<HTMLInputElement>('ct-slider').value = String(k + 1);
  $('ct-n').textContent = `${k + 1} / ${s.slices.length}`;
  render();
  if (needAll()) void loadAll();
  try {
    await ensure(k);
    if (g !== gen || a !== si) return;
    render();
    if (k !== pos[2]) return;
    if ($<HTMLDetailsElement>('ct-tags').open) void showTags();
    if (!needAll()) {
      $('ct-msg').textContent = msg;
      for (const d of [1, -1, 2, -2, 3, -3]) if (s.slices[k + d]) void ensure(k + d).catch(() => {});
    }
  } catch (e) {
    if (g !== gen || a !== si || k !== pos[2]) return;
    $('ct-msg').textContent = `${s.slices[k].file}: ${e instanceof Error ? e.message : String(e)}`;
  }
}

/** 移動某一軸（0 = i、1 = j、2 = k） */
function setPos(dim: 0 | 1 | 2, value: number): void {
  if (!vol) return;
  const n = [vol.nx, vol.ny, vol.nz][dim];
  const v = Math.max(0, Math.min(n - 1, value));
  if (v === pos[dim]) return;
  pos[dim] = v;
  void show();
}

/** 在某視圖換張 */
const step = (axis: Axis, d: number) => {
  const dim = axis === 0 ? 2 : axis === 1 ? 1 : 0;
  setPos(dim, pos[dim] + d);
};

// ---------------------------------------------------------------- 視窗

/** 常用視窗（HU）：[i18n key, center, width] */
const PRESETS = [
  ['ctLung', -600, 1500],
  ['ctMediastinum', 40, 400],
  ['ctBone', 400, 1800],
  ['ctBrain', 40, 80],
] as const;

function setWindow(c: number, w: number): void {
  wc = c;
  ww = Math.max(1, w);
  $<HTMLInputElement>('ct-wc').value = String(Math.round(wc));
  $<HTMLInputElement>('ct-ww').value = String(Math.round(ww));
  for (const b of $('ct-presets').querySelectorAll<HTMLButtonElement>('button')) {
    b.classList.toggle('on', Number(b.dataset.c) === wc && Number(b.dataset.w) === ww);
  }
  views.forEach((v) => !v.el.hidden && paint(v));
}

function renderPresets(): void {
  const s = series[si];
  if (!s) return;
  const tt = t();
  const list = [
    ...s.windows.map((w, i) => ({ label: w.name || `${tt.ctFromFile}${s.windows.length > 1 ? ` ${i + 1}` : ''}`, c: w.c, w: w.w })),
    ...(s.modality === 'CT' ? PRESETS.map(([k, c, w]) => ({ label: tt[k], c, w })) : []),
  ];
  $('ct-presets').replaceChildren(
    ...list.map((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.label;
      b.title = `C ${p.c} / W ${p.w}`;
      b.dataset.c = String(p.c);
      b.dataset.w = String(p.w);
      b.classList.toggle('on', p.c === wc && p.w === ww);
      b.addEventListener('click', () => setWindow(p.c, p.w));
      return b;
    }),
  );
}

// ---------------------------------------------------------------- 標籤

let tagRows: { tag: string; vr: string; name: string; value: string }[] = [];
let tagFor = '';

async function showTags(): Promise<void> {
  if (!series[si]) return;
  const path = slicePath(pos[2]);
  if (path !== tagFor) {
    tagFor = path;
    const r = await fetch(`/api/ct-tags?path=${encodeURIComponent(path)}`);
    const rows = r.ok ? await r.json() : [];
    if (path !== tagFor) return;
    tagRows = rows;
  }
  renderTags();
}

function renderTags(): void {
  const q = $<HTMLInputElement>('ct-filter').value.trim().toLowerCase();
  $('ct-tagbody').replaceChildren(
    ...tagRows
      .filter((r) => !q || `${r.tag} ${r.name} ${r.value}`.toLowerCase().includes(q))
      .map((r) => {
        const tr = document.createElement('tr');
        for (const v of [r.tag, r.name, r.value]) tr.insertCell().textContent = v;
        tr.title = r.vr;
        return tr;
      }),
  );
}

// ---------------------------------------------------------------- 資料夾 / 序列

function setMsg(m: string): void {
  msg = m;
  $('ct-msg').textContent = m;
}

function renderDirs(): void {
  const zips = new Set(cur.zips ?? []);
  $('l2-dirs').replaceChildren(
    ...cur.dirs.map((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${zips.has(d) ? '📦' : '📁'} ${d}`;
      b.addEventListener('dblclick', () => void browse(join(cur.path, d)));
      attachLongPress(b, () => join(cur.path, d), !zips.has(d));
      return b;
    }),
  );
  $<HTMLButtonElement>('l2-up').disabled = !cur.parent;
}

function renderSeries(): void {
  $<HTMLSelectElement>('ct-series').replaceChildren(
    ...series.map((s, i) => new Option(`${[s.number, s.modality, s.description].filter(Boolean).join(' · ')}（${s.slices.length}）`, String(i))),
  );
  $<HTMLSelectElement>('ct-series').value = String(si);
}

/** `file`：要先看的那張（從 picker 雙擊檔案進來時） */
function selectSeries(i: number, file?: string): void {
  si = i;
  const s = series[si];
  // .mha 整疊是同一個檔，開檔時停在中間
  const at = file && !s.mha ? s.slices.findIndex((x) => x.file === file) : -1;
  vol = makeVolume(s.cols, s.rows, s.spacing, s.slices.map((x) => x.pos), s.thickness);
  loaded = new Set();
  pending = new Map();
  pos[0] = s.cols >> 1;
  pos[1] = s.rows >> 1;
  pos[2] = at >= 0 ? at : s.slices.length >> 1;
  for (const v of views) {
    Object.assign(v, { data: null, key: '', zoom: 1, panX: 0, panY: 0, probe: '' });
    v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
  }
  $<HTMLInputElement>('ct-slider').max = String(s.slices.length);
  // 投影厚度最多到整個體資料
  clearMesh();
  const max = Math.ceil(Math.max(vol.z[vol.nz - 1], vol.nx * vol.sx, vol.ny * vol.sy)) + 1;
  $<HTMLInputElement>('ct-slab').max = String(max);
  renderSeries();
  // 檔案有給視窗就用第一組，否則用縱膈
  const w = s.windows[0] ?? { c: 40, w: 400 };
  wc = w.c;
  ww = Math.max(1, w.w);
  renderPresets();
  setWindow(wc, ww);
  void show();
  if (vr) void buildVr();
  if (rt) void buildRt();
}

async function browse(path: string): Promise<void> {
  const g = ++gen;
  setMsg(t().ctLoading);
  try {
    const l = await listLobj(path, undefined, true);
    if (g !== gen) return;
    cur = l;
    recordRecent(cur.path);
    $<HTMLInputElement>('l2-path').value = cur.path;
    series = [];
    vol = null;
    tagFor = '';
    dose.reset();
    clearMesh();
    $('ct-body').hidden = true;
    renderDirs();
    const r = await fetch(`/api/ct-series?path=${encodeURIComponent(cur.path)}`);
    if (!r.ok) throw new Error(await r.text());
    const j = (await r.json()) as { series: Series[]; skipped: number; doses: number };
    if (g !== gen) return;
    series = j.series;
    const note = j.skipped ? t().ctSkipped(j.skipped) : '';
    if (!series.length) {
      setMsg([j.doses ? t().ctOdOnly : t().ctNone, note].filter(Boolean).join(' '));
      return;
    }
    setMsg(note);
    $('ct-body').hidden = false;
    const file = l.selected ?? undefined;
    const found = series.findIndex((s) => s.slices.some((x) => x.file === file));
    selectSeries(Math.max(0, found), file);
    void dose.scan(cur.path);
  } catch (e) {
    if (g === gen) setMsg(e instanceof Error ? e.message : String(e));
  }
}

// ---------------------------------------------------------------- 操作

function resize(view: View): void {
  const r = view.canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  view.canvas.width = Math.round(r.width * devicePixelRatio);
  view.canvas.height = Math.round(r.height * devicePixelRatio);
  draw(view);
}

/** 以畫布上的 (cx, cy) 為中心縮放 */
function zoomAt(view: View, cx: number, cy: number, factor: number): void {
  const { canvas } = view;
  const z = Math.max(0.2, Math.min(40, view.zoom * factor));
  const f = z / view.zoom;
  view.panX = cx - canvas.width / 2 - (cx - canvas.width / 2 - view.panX) * f;
  view.panY = cy - canvas.height / 2 - (cy - canvas.height / 2 - view.panY) * f;
  view.zoom = z;
  draw(view);
}

/** 畫布座標 → 影像像素座標（可能在影像外） */
function toImage(view: View, x: number, y: number) {
  const p = view.data;
  if (!p) return null;
  const r = layout(view, p);
  const i = Math.floor(((x - r.x) / r.w) * p.w);
  const j = Math.floor(((y - r.y) / r.h) * p.h);
  return i >= 0 && j >= 0 && i < p.w && j < p.h ? { i, j, p } : null;
}

/** 點一下：三個視圖跳到這個位置 */
function locate(view: View, x: number, y: number): void {
  const at = toImage(view, x, y);
  if (!at || !vol) return;
  const k = () => nearestSlice(vol!.z, at.j * at.p.dy);
  if (view.axis === 0) [pos[0], pos[1]] = [at.i, at.j];
  else if (view.axis === 1) [pos[0], pos[2]] = [at.i, k()];
  else [pos[1], pos[2]] = [at.i, k()];
  void show();
}

/** 游標所在像素的座標與值 */
function hover(view: View, x: number, y: number): void {
  const at = toImage(view, x, y);
  const value = at ? at.p.pix[at.j * at.p.w + at.i] : EMPTY;
  view.probe = at && value !== EMPTY ? `(${at.i}, ${at.j})  ${value}${series[si].modality === 'CT' ? ' HU' : ''}` : '';
  const geom = at && proj === 'none' ? planeGeom(view) : null;
  const d = geom ? dose.probe(geom.origin.map((o, n) => o + geom.dx[n] * at!.i + geom.dy[n] * at!.j)) : '';
  view.probe = [view.probe, d].filter(Boolean).join('\n');
  view.el.querySelector('.bl')!.textContent = view.probe;
}

function bindView(view: View): void {
  const { canvas } = view;
  const toCanvas = (e: { clientX: number; clientY: number }) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * devicePixelRatio, y: (e.clientY - r.top) * devicePixelRatio };
  };

  let wheelAcc = 0;
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      active = view.axis;
      if (e.ctrlKey || e.metaKey) {
        const p = toCanvas(e);
        zoomAt(view, p.x, p.y, Math.exp(-e.deltaY * 0.005));
        return;
      }
      // 觸控板的 delta 很小，累積到一格才換張
      wheelAcc += e.deltaMode === 0 ? e.deltaY : e.deltaY * 50;
      const steps = Math.trunc(wheelAcc / 50);
      if (!steps) return;
      wheelAcc = 0;
      step(view.axis, Math.sign(steps));
    },
    { passive: false },
  );

  const pointers = new Map<number, { x: number; y: number }>();
  /** 左鍵 / 單指按下的位置；沒拖開就放掉 = 點一下 */
  let tap: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, toCanvas(e));
    active = view.axis;
    tap = pointers.size === 1 && e.button === 0 && !e.shiftKey ? toCanvas(e) : null;
  });
  canvas.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId);
    if (tap && mpr) locate(view, tap.x, tap.y);
    tap = null;
  });
  canvas.addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId);
    tap = null;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointermove', (e) => {
    const p = toCanvas(e);
    const prev = pointers.get(e.pointerId);
    if (!prev) return hover(view, p.x, p.y);
    if (tap) {
      if (Math.hypot(p.x - tap.x, p.y - tap.y) < 5 * devicePixelRatio) return;
      tap = null;
    }
    if (pointers.size === 2) {
      // 兩指：捏合縮放 + 平移
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(p.x - other.x, p.y - other.y);
      view.panX += (p.x - prev.x) / 2;
      view.panY += (p.y - prev.y) / 2;
      zoomAt(view, (p.x + other.x) / 2, (p.y + other.y) / 2, d0 > 0 ? d1 / d0 : 1);
    } else if (e.buttons & 6 || e.shiftKey) {
      // 右鍵 / 中鍵 / Shift：平移
      view.panX += p.x - prev.x;
      view.panY += p.y - prev.y;
      draw(view);
    } else {
      // 左鍵：左右 = 寬度，上下 = 中心
      setWindow(wc + (p.y - prev.y) / devicePixelRatio, ww + ((p.x - prev.x) / devicePixelRatio) * 2);
    }
    pointers.set(e.pointerId, p);
  });

  canvas.addEventListener('dblclick', () => $('ct-reset').click());
}

const views: View[] = [];
// 劑量換了：灰階不用重算，但 key 要跟上，再重上色
const dose = createDoseOverlay(() => views.forEach((v) => !v.el.hidden && paint(v)));
for (const axis of [0, 1, 2] as const) views.push(makeView(axis));
applyLayout();

$('ct-reset').addEventListener('click', () => {
  for (const v of visible()) {
    v.zoom = 1;
    v.panX = v.panY = 0;
    draw(v);
  }
});

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, select, textarea')) return;
  const keys: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, PageUp: -10, PageDown: 10, Home: -1e9, End: 1e9 };
  if (!(e.key in keys) || !series.length) return;
  e.preventDefault();
  step(active, keys[e.key]);
});

for (const [id, m, i, r, x] of [['ct-single', false, false, false, false], ['ct-mpr', true, false, false, false], ['ct-iso', false, true, false, false], ['ct-vr', false, false, true, false], ['ct-rt', false, false, false, true]] as const) {
  $(id).addEventListener('click', () => {
    mpr = m;
    iso = i;
    vr = r;
    rt = x;
    maximized = null;
    applyLayout();
    void show();
    if (vr) void buildVr();
    if (rt) void buildRt();
  });
}
$('ct-proj').addEventListener('change', () => {
  proj = $<HTMLSelectElement>('ct-proj').value as Projection;
  applyLayout();
  void show();
});
// ---------------------------------------------------------------- 3D 等值面（GPU marching cubes，見 ct-mc.ts）

let preview: Promise<ReturnType<typeof import('./ct-3d').createPreview>> | null = null;
let mesh: { m: Mesh3; iso: number; vol: Volume } | null = null;
let working = false;

/** 常用閾值：[HU, 顯示顏色] */
const ISO_PRESETS: Record<string, [number, number]> = { 'ct-iso-bone': [300, 0xeae0c8], 'ct-iso-skin': [-300, 0xe0ac8a], 'ct-iso-lung': [-500, 0xd98c8c] };
let isoColor = 0xeae0c8;

function setIsoStatus(text: string): void {
  $('ct-iso-status').textContent = text;
}

/** 等整組切片到齊；false = 途中換了資料或有切片失敗 */
async function waitAll(v: Volume): Promise<boolean> {
  await loadAll();
  while (vol === v && loaded.size < v.nz && loadingAll === v) await new Promise((r) => setTimeout(r, 100));
  return vol === v && loaded.size === v.nz;
}

// ---------------------------------------------------------------- 放療示意（見 ct-rt.ts）


async function buildRt(): Promise<void> {
  const v = vol;
  const s = series[si];
  if (!v || !s) return;
  const status = (m: string): void => {
    $('ct-rt-status').textContent = m;
  };
  if (v.nx < 2 || v.ny < 2 || v.nz < 2) return status(t().ctIsoThin);
  try {
    status(t().ctIsoLoading);
    rtView ??= import('./ct-rt').then((m) => m.createRtView($('ct-rt-host')));
    const view = await rtView;
    view.setShown(rt);
    if (!(await waitAll(v))) {
      if (vol !== v) return;
      throw new Error(t().ctIsoMissing);
    }
    const [u, down, w] = axes(s);
    await view.load({
      path: cur.path,
      frameUid: s.frame,
      ct: v,
      frame: { origin: s.origin ?? [0, 0, 0], u: u.length ? u : [1, 0, 0], v: down.length ? down : [0, 1, 0], w: w.length ? w : [0, 0, -1] },
    });
  } catch (e) {
    if (vol !== v) return;
    rtView = null;
    const m = e instanceof Error ? e.message : String(e);
    status(m === 'no-webgpu' ? t().ctIsoNoGpu : m);
  }
}

/** 換序列 / 資料夾時丟掉舊網格與體繪製資料 */
function clearMesh(): void {
  clearVr();
  void rtView?.then((v) => v.reset());
  mesh = null;
  setIsoStatus('');
  $('ct-iso-out').hidden = true;
  void preview?.then((p) => p.show(null, isoColor, false));
}

async function buildMesh(): Promise<void> {
  const v = vol;
  const s = series[si];
  if (!v || !s || working) return;
  if (v.nx < 2 || v.ny < 2 || v.nz < 2) return setIsoStatus(t().ctIsoThin);
  const level = Math.round(Number($<HTMLInputElement>('ct-iso-level').value));
  const step = Number($<HTMLSelectElement>('ct-iso-step').value);
  const largest = $<HTMLInputElement>('ct-iso-largest').checked;
  working = true;
  $<HTMLButtonElement>('ct-iso-run').disabled = true;
  try {
    setIsoStatus(t().ctIsoLoading);
    if (!(await waitAll(v))) {
      if (vol !== v) return;
      throw new Error(t().ctIsoMissing);
    }
    setIsoStatus(t().ctIsoRunning);
    preview ??= import('./ct-3d').then((m) => m.createPreview($('ct-3d')));
    const { marchingCubes } = await import('./ct-mc');
    const [u, down, w] = axes(s);
    const t0 = performance.now();
    const r = await marchingCubes(v, level, {
      step,
      largest,
      frame: { origin: s.origin ?? [0, 0, 0], u: u.length ? u : [1, 0, 0], v: down.length ? down : [0, 1, 0], w: w.length ? w : [0, 0, -1] },
    });
    if (vol !== v) return;
    const view = await preview;
    view.show(r, isoColor, mesh?.vol === v);
    mesh = { m: r, iso: level, vol: v };
    const n = (x: number) => x.toLocaleString();
    setIsoStatus(
      [
        r.indices.length ? t().ctIsoStats(n(r.indices.length / 3), n(r.positions.length / 3)) : t().ctIsoEmpty,
        `GPU: ${r.adapter} · ${Math.round(r.gpuMs)} ms（${t().ctIsoTotal} ${Math.round(performance.now() - t0)} ms）`,
        r.software ? t().ctIsoSoftware : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
    $('ct-iso-out').hidden = !r.indices.length;
    $('ct-iso-open').hidden = true;
  } catch (e) {
    if (vol !== v) return;
    const m = e instanceof Error ? e.message : String(e);
    setIsoStatus(m === 'no-webgpu' ? t().ctIsoNoGpu : m.startsWith('too many') ? t().ctIsoTooBig : m);
  } finally {
    working = false;
    $<HTMLButtonElement>('ct-iso-run').disabled = false;
  }
}

for (const [id, [level, color]] of Object.entries(ISO_PRESETS)) {
  $(id).addEventListener('click', () => {
    $<HTMLInputElement>('ct-iso-level').value = String(level);
    isoColor = color;
    void buildMesh();
  });
}
$('ct-iso-run').addEventListener('click', () => void buildMesh());

$('ct-iso-dl').addEventListener('click', async () => {
  if (!mesh) return;
  const { toPly } = await import('./ct-mc');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toPly(mesh.m) as BlobPart]));
  a.download = `iso_${mesh.iso}HU.ply`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});

$('ct-iso-save').addEventListener('click', async () => {
  if (!mesh) return;
  const { toPly } = await import('./ct-mc');
  const btn = $<HTMLButtonElement>('ct-iso-save');
  btn.disabled = true;
  try {
    const r = await fetch(`/api/ct-mesh?path=${encodeURIComponent(cur.path)}&iso=${mesh.iso}`, {
      method: 'POST',
      headers: { 'X-Lobj-Requested': '1', 'Content-Type': 'application/octet-stream' },
      body: toPly(mesh.m) as BodyInit,
    });
    if (!r.ok) throw new Error(await r.text());
    const { path } = (await r.json()) as { path: string };
    const link = $<HTMLAnchorElement>('ct-iso-open');
    link.href = `/?open=${encodeURIComponent(path)}`;
    link.textContent = `${t().ctIsoOpen}：${path.split('/').pop()}`;
    link.hidden = false;
  } catch (e) {
    setIsoStatus(e instanceof Error ? e.message : String(e));
  } finally {
    btn.disabled = false;
  }
});

// ---------------------------------------------------------------- 3D 體繪製（見 ct-vr.ts）

let vrView: ReturnType<typeof import('./ct-vr').createVolumeView> | null = null;
/** 已放進貼圖的體資料 */
let vrVol: Volume | null = null;
let vrBuilding: Volume | null = null;
let vrPreset: 'bone' | 'skin' | 'lung' | 'xray' = 'bone';

const vrOptions = () => ({
  preset: vrPreset,
  mip: $<HTMLSelectElement>('ct-vr-mode').value === 'mip',
  shift: Number($<HTMLInputElement>('ct-vr-shift').value),
  opacity: 2 ** Number($<HTMLInputElement>('ct-vr-opacity').value),
  shade: $<HTMLInputElement>('ct-vr-shade').checked,
  crop: [0, 1, 2].map((i) => Number($<HTMLInputElement>(`ct-vr-crop${i}`).value) / 100) as [number, number, number],
});

/** 有建好的畫面才套用目前的控制項 */
function applyVr(): void {
  $('ct-vr-shiftv').textContent = `${$<HTMLInputElement>('ct-vr-shift').value} HU`;
  for (const p of ['bone', 'skin', 'lung', 'xray']) $(`ct-vr-${p}`).classList.toggle('on', p === vrPreset);
  if (vrVol && vrVol === vol) void vrView?.then((x) => x.set(vrOptions()));
}

function clearVr(): void {
  vrVol = null;
  $('ct-vr-status').textContent = '';
  void vrView?.then((x) => x.clear());
}

/** 剖切滑桿的標籤：從病人的哪一側切進去 */
function labelCrops(s: Series): void {
  const [u, down, w] = axes(s);
  [u, down, w].forEach((a, i) => {
    const letter = dirLetter(a.map((x) => -x));
    $(`ct-vr-cropl${i}`).textContent = t().ctVrFrom(letter || ['u', 'v', 'k'][i]);
  });
}

async function buildVr(): Promise<void> {
  const v = vol;
  const s = series[si];
  if (!v || !s || vrVol === v || vrBuilding === v) return;
  const status = (text: string) => ($('ct-vr-status').textContent = text);
  if (v.nx < 2 || v.ny < 2 || v.nz < 2) return void status(t().ctVrThin);
  vrBuilding = v;
  labelCrops(s);
  try {
    status(t().ctIsoLoading);
    if (!(await waitAll(v))) {
      if (vol === v && vr) status(t().ctVrMissing);
      return;
    }
    status(t().ctVrBuilding);
    vrView ??= import('./ct-vr').then((m) => m.createVolumeView($('ct-vr-host'), () => {
      vrView = vrVol = null;
      $('ct-vr-host').replaceChildren();
      $('ct-vr-status').textContent = t().ctVrLost;
    }));
    const view = await vrView;
    await new Promise((r) => setTimeout(r, 30)); // 讓狀態文字先畫出來
    if (vol !== v) return;
    const [u, down, w] = axes(s);
    const frame = { origin: s.origin ?? [0, 0, 0], u: u.length ? u : [1, 0, 0], v: down.length ? down : [0, 1, 0], w: w.length ? w : [0, 0, -1] };
    const { dims } = view.setVolume(v, frame, $<HTMLInputElement>('ct-vr-notable').checked);
    vrVol = v;
    applyVr();
    status(dims.join(' × '));
  } catch (e) {
    vrView = null;
    $('ct-vr-host').replaceChildren();
    const m = e instanceof Error ? e.message : String(e);
    if (vol === v) status(m === 'no-webgpu' ? t().ctIsoNoGpu : `${t().ctVrFail} ${m}`);
  } finally {
    if (vrBuilding === v) vrBuilding = null;
  }
}

for (const p of ['bone', 'skin', 'lung', 'xray'] as const) {
  $(`ct-vr-${p}`).addEventListener('click', () => {
    vrPreset = p;
    applyVr();
  });
}
for (const id of ['ct-vr-shift', 'ct-vr-opacity', 'ct-vr-crop0', 'ct-vr-crop1', 'ct-vr-crop2']) $(id).addEventListener('input', applyVr);
for (const id of ['ct-vr-mode', 'ct-vr-shade']) $(id).addEventListener('change', applyVr);
$('ct-vr-notable').addEventListener('change', () => {
  const on = $<HTMLInputElement>('ct-vr-notable').checked;
  if (vrVol && vrVol === vol) void vrView?.then((x) => x.setNoTable(on));
});
$('ct-vr-reset').addEventListener('click', () => void vrView?.then((x) => x.resetView()));
applyVr();

$('ct-slab').addEventListener('input', () => {
  slab = Number($<HTMLInputElement>('ct-slab').value);
  $('ct-slabv').textContent = `${slab} mm`;
  render();
});

$('ct-slider').addEventListener('input', () => setPos(2, Number($<HTMLInputElement>('ct-slider').value) - 1));
$('ct-series').addEventListener('change', () => selectSeries(Number($<HTMLSelectElement>('ct-series').value)));
for (const id of ['ct-wc', 'ct-ww']) {
  $(id).addEventListener('change', () => setWindow(Number($<HTMLInputElement>('ct-wc').value), Number($<HTMLInputElement>('ct-ww').value)));
}
$('ct-tags').addEventListener('toggle', () => $<HTMLDetailsElement>('ct-tags').open && void showTags());
$('ct-filter').addEventListener('input', renderTags);

initPicker({
  selected: new Set<string>(),
  applySelection: () => {},
  openOnly: (full) => void browse(full), // 雙擊檔案：開它所在的資料夾並跳到那一張
  browse,
  getCurDir: () => cur.path,
  withBusy: (_path, run, ctl) => run((ctl ?? new AbortController()).signal),
  isAbort: (e) => e instanceof DOMException && e.name === 'AbortError',
  allFiles: true,
});

$('l2-go').addEventListener('click', () => void browse($<HTMLInputElement>('l2-path').value.trim()));
$('l2-path').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') void browse($<HTMLInputElement>('l2-path').value.trim());
});
$('l2-up').addEventListener('click', () => cur.parent && void browse(cur.up ?? ''));

onLangChange(() => {
  void rtView?.then((v) => v.relabel());
  renderPresets();
  dose.relabel();
  if (series[si]) labelCrops(series[si]);
  views.forEach(draw);
});
void browse(new URLSearchParams(location.search).get('path') ?? currentDir());
