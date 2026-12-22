// CT 分頁（/ct）：瀏覽資料夾，顯示其中的 DICOM 影像（軸切面逐張、視窗 / 縮放 / 平移、HU 讀值、標籤）。
// 後端見 src/ct.rs；像素以 i16（HU）傳來，視窗化在前端做，調整時不必重新下載。

import './apple-color-ios.css';
import './style.css';
import './auth';
import './ct.css';
import { attachLongPress } from './ctxmenu';
import { listLobj, type LobjListing } from './lobj';
import { applyStatic, onLangChange, t } from './i18n';
import { currentDir, initPicker, recordRecent } from './picker';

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
  windows: { c: number; w: number; name: string }[];
  slices: { file: string; pos: number | null }[];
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

const canvas = $<HTMLCanvasElement>('ct-canvas');
const ctx = canvas.getContext('2d')!;
/** 原始解析度的灰階影像，再由 canvas 縮放貼上 */
const img = document.createElement('canvas');

let cur = { path: '', parent: false, up: null, dirs: [], zips: [], files: [], selected: null } as unknown as LobjListing;
let series: Series[] = [];
let si = 0; // 目前序列
let idx = 0; // 目前切片
let shown: { pix: Int16Array; si: number; idx: number } | null = null; // 畫面上這張
let wc = 40;
let ww = 400;
let zoom = 1;
let panX = 0;
let panY = 0;
let msg = '';
let gen = 0; // 切換資料夾時丟棄舊的回應
let probe = '';

// ---------------------------------------------------------------- 像素快取

const CACHE_MAX = 200;
const cache = new Map<string, Promise<Int16Array>>();

function load(path: string): Promise<Int16Array> {
  let p = cache.get(path);
  if (p) {
    cache.delete(path); // 移到最後（最近使用）
  } else {
    p = fetch(`/api/ct-slice?path=${encodeURIComponent(path)}`).then(async (r) => {
      if (!r.ok) throw new Error(await r.text());
      return new Int16Array(await r.arrayBuffer());
    });
    p.catch(() => cache.delete(path));
  }
  cache.set(path, p);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return p;
}

const slicePath = (i: number) => join(cur.path, series[si].slices[i].file);

// ---------------------------------------------------------------- 繪圖

/** HU → 灰階（線性視窗） */
function paint(): void {
  if (!shown) return;
  const s = series[shown.si];
  img.width = s.cols;
  img.height = s.rows;
  const g = img.getContext('2d')!;
  const data = g.createImageData(s.cols, s.rows);
  const out = new Uint32Array(data.data.buffer);
  const lo = wc - ww / 2;
  const k = 255 / ww;
  for (let i = 0; i < out.length; i++) {
    let v = (shown.pix[i] - lo) * k;
    v = v < 0 ? 0 : v > 255 ? 255 : v | 0;
    out[i] = 0xff000000 | (v << 16) | (v << 8) | v;
  }
  g.putImageData(data, 0, 0);
  draw();
}

/** 影像在畫布上的位置（畫布像素）：保持 pixel spacing 的長寬比、置中後套縮放與平移 */
function layout(s: Series) {
  const [sy, sx] = s.spacing ?? [1, 1];
  const fit = Math.min(canvas.width / (s.cols * sx), canvas.height / (s.rows * sy)) * zoom;
  const w = s.cols * sx * fit;
  const h = s.rows * sy * fit;
  return { x: (canvas.width - w) / 2 + panX, y: (canvas.height - h) / 2 + panY, w, h };
}

function draw(): void {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!shown) return;
  const r = layout(series[shown.si]);
  ctx.imageSmoothingEnabled = zoom < 4; // 放大很多時看得到原始像素
  ctx.drawImage(img, r.x, r.y, r.w, r.h);
  overlay();
}

/** 病人座標系（LPS）的方向向量 → 字母 */
function dirLetter(v: number[]): string {
  if (v.length < 3) return '';
  const a = v.map(Math.abs);
  const i = a.indexOf(Math.max(...a));
  return (['LR', 'PA', 'SI'][i] ?? '')[v[i] > 0 ? 0 : 1] ?? '';
}

function overlay(): void {
  if (!shown) return;
  const s = series[shown.si];
  const sl = s.slices[shown.idx];
  $('ct-tl').textContent = [s.patient_id, `${s.modality} ${s.description}`.trim(), s.study_date].filter(Boolean).join('\n');
  $('ct-bl').textContent = probe;
  $('ct-br').textContent = [
    `${shown.idx + 1} / ${s.slices.length}`,
    sl.pos === null ? '' : `${sl.pos.toFixed(1)} mm`,
    s.thickness === null ? '' : `${t().ctThick} ${s.thickness} mm`,
    `C ${Math.round(wc)}  W ${Math.round(ww)}`,
  ]
    .filter(Boolean)
    .join('\n');
  const o = s.orientation;
  const row = o.length >= 6 ? o.slice(0, 3) : [];
  const col = o.length >= 6 ? o.slice(3, 6) : [];
  $('ct-or-r').textContent = dirLetter(row);
  $('ct-or-l').textContent = dirLetter(row.map((x) => -x));
  $('ct-or-b').textContent = dirLetter(col);
  $('ct-or-t').textContent = dirLetter(col.map((x) => -x));
}

/** 顯示目前的 si / idx；連續捲動時只畫最後要求的那張 */
async function show(): Promise<void> {
  const s = series[si];
  if (!s) return;
  const [g, a, i] = [gen, si, idx];
  $<HTMLInputElement>('ct-slider').value = String(i + 1);
  $('ct-n').textContent = `${i + 1} / ${s.slices.length}`;
  try {
    const pix = await load(slicePath(i));
    if (g !== gen || a !== si) return;
    // 捲得比下載快時，先到的中間張也畫出來，但不覆蓋掉目前要看的那張
    if (i !== idx && shown && shown.idx === idx) return;
    if (pix.length !== s.rows * s.cols) throw new Error(t().ctBadSize);
    shown = { pix, si: a, idx: i };
    probe = '';
    setMsg(msg);
    paint();
    if (i !== idx) return;
    if ($<HTMLDetailsElement>('ct-tags').open) void showTags();
    for (const d of [1, -1, 2, -2, 3, -3]) if (s.slices[i + d]) void load(slicePath(i + d)).catch(() => {});
  } catch (e) {
    if (g !== gen || a !== si || i !== idx) return;
    shown = null;
    draw();
    $('ct-msg').textContent = `${s.slices[i].file}: ${e instanceof Error ? e.message : String(e)}`;
  }
}

function setIndex(i: number): void {
  const n = series[si]?.slices.length ?? 0;
  const v = Math.max(0, Math.min(n - 1, i));
  if (v === idx) return;
  idx = v;
  void show();
}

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
  paint();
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
  const path = slicePath(idx);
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
  const at = file ? s.slices.findIndex((x) => x.file === file) : -1;
  idx = at >= 0 ? at : Math.floor(s.slices.length / 2);
  shown = null;
  zoom = 1;
  panX = panY = 0;
  const slider = $<HTMLInputElement>('ct-slider');
  slider.max = String(s.slices.length);
  renderSeries();
  // 檔案有給視窗就用第一組，否則用縱膈
  const w = s.windows[0] ?? { c: 40, w: 400 };
  wc = w.c;
  ww = Math.max(1, w.w);
  renderPresets();
  setWindow(wc, ww);
  void show();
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
    shown = null;
    tagFor = '';
    cache.clear();
    $('ct-body').hidden = true;
    renderDirs();
    const r = await fetch(`/api/ct-series?path=${encodeURIComponent(cur.path)}`);
    if (!r.ok) throw new Error(await r.text());
    const j = (await r.json()) as { series: Series[]; skipped: number };
    if (g !== gen) return;
    series = j.series;
    const note = j.skipped ? t().ctSkipped(j.skipped) : '';
    if (!series.length) {
      setMsg([t().ctNone, note].filter(Boolean).join(' '));
      return;
    }
    setMsg(note);
    $('ct-body').hidden = false;
    resize();
    const file = l.selected ?? undefined;
    const found = series.findIndex((s) => s.slices.some((x) => x.file === file));
    selectSeries(Math.max(0, found), file);
  } catch (e) {
    if (g === gen) setMsg(e instanceof Error ? e.message : String(e));
  }
}

// ---------------------------------------------------------------- 操作

function resize(): void {
  const r = canvas.getBoundingClientRect();
  canvas.width = Math.round(r.width * devicePixelRatio);
  canvas.height = Math.round(r.height * devicePixelRatio);
  draw();
}
new ResizeObserver(resize).observe($('ct-view'));

/** 以畫布上的 (cx, cy) 為中心縮放 */
function zoomAt(cx: number, cy: number, factor: number): void {
  const z = Math.max(0.2, Math.min(40, zoom * factor));
  const f = z / zoom;
  panX = cx - canvas.width / 2 - (cx - canvas.width / 2 - panX) * f;
  panY = cy - canvas.height / 2 - (cy - canvas.height / 2 - panY) * f;
  zoom = z;
  draw();
}

const toCanvas = (e: { clientX: number; clientY: number }) => {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * devicePixelRatio, y: (e.clientY - r.top) * devicePixelRatio };
};

let wheelAcc = 0;
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const p = toCanvas(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.005));
      return;
    }
    // 觸控板的 delta 很小，累積到一格才換張
    wheelAcc += e.deltaMode === 0 ? e.deltaY : e.deltaY * 50;
    const steps = Math.trunc(wheelAcc / 50);
    if (!steps) return;
    wheelAcc = 0;
    setIndex(idx + Math.sign(steps));
  },
  { passive: false },
);

const pointers = new Map<number, { x: number; y: number }>();
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, toCanvas(e));
});
const release = (e: PointerEvent) => pointers.delete(e.pointerId);
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointermove', (e) => {
  const p = toCanvas(e);
  const prev = pointers.get(e.pointerId);
  if (!prev) return hover(p.x, p.y);
  if (pointers.size === 2) {
    // 兩指：捏合縮放 + 平移
    const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
    const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
    const d1 = Math.hypot(p.x - other.x, p.y - other.y);
    panX += (p.x - prev.x) / 2;
    panY += (p.y - prev.y) / 2;
    zoomAt((p.x + other.x) / 2, (p.y + other.y) / 2, d0 > 0 ? d1 / d0 : 1);
  } else if (e.buttons & 6 || e.shiftKey) {
    // 右鍵 / 中鍵 / Shift：平移
    panX += p.x - prev.x;
    panY += p.y - prev.y;
    draw();
  } else {
    // 左鍵：左右 = 寬度，上下 = 中心
    setWindow(wc + (p.y - prev.y) / devicePixelRatio, ww + ((p.x - prev.x) / devicePixelRatio) * 2);
  }
  pointers.set(e.pointerId, p);
});

/** 游標所在像素的座標與值 */
function hover(x: number, y: number): void {
  if (!shown) return;
  const s = series[shown.si];
  const r = layout(s);
  const i = Math.floor(((x - r.x) / r.w) * s.cols);
  const j = Math.floor(((y - r.y) / r.h) * s.rows);
  probe = i >= 0 && j >= 0 && i < s.cols && j < s.rows ? `(${i}, ${j})  ${shown.pix[j * s.cols + i]}${s.modality === 'CT' ? ' HU' : ''}` : '';
  $('ct-bl').textContent = probe;
}

canvas.addEventListener('dblclick', () => $('ct-reset').click());
$('ct-reset').addEventListener('click', () => {
  zoom = 1;
  panX = panY = 0;
  draw();
});

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, select, textarea')) return;
  const step: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, PageUp: -10, PageDown: 10, Home: -1e9, End: 1e9 };
  if (!(e.key in step) || !series.length) return;
  e.preventDefault();
  setIndex(idx + step[e.key]);
});

$('ct-slider').addEventListener('input', () => setIndex(Number($<HTMLInputElement>('ct-slider').value) - 1));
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
  renderPresets();
  overlay();
});
void browse(new URLSearchParams(location.search).get('path') ?? currentDir());
