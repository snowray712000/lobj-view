// CT 分頁的 .mha 劑量疊圖：找劑量檔、下載、在任一切面上取樣上色。後端見 src/mha.rs。
// 劑量格點和影像格點可以不同：一律換成病人座標（LPS, mm）再三線性內插。

import { t } from './i18n';

type V3 = [number, number, number];

interface Group {
  name: string;
  files: string[];
}

interface Dose {
  dims: V3;
  spacing: V3;
  origin: V3;
  u: V3;
  v: V3;
  w: V3;
  max: number;
  files: number;
  data: Uint16Array;
}

/** 切面上像素 (x, y) 的病人座標 = origin + x·dx + y·dy */
export interface PlaneGeom {
  origin: number[];
  dx: number[];
  dy: number[];
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const join = (dir: string, name: string) => (dir ? `${dir.endsWith('/') ? dir : `${dir}/`}${name}` : name);
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** 色階（0 → 1）：藍 → 青 → 綠 → 黃 → 紅 */
const LUT = Array.from({ length: 256 }, (_, i) => {
  const x = i / 255;
  const c = (at: number) => Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * x - at))));
  return [c(3), c(2), c(1)];
});

export function createDoseOverlay(changed: () => void) {
  let dir = '';
  let groups: Group[] = [];
  let dose: Dose | null = null;
  let loading: AbortController | null = null;
  let gen = 0;
  /** 每換一次劑量加一，讓呼叫端知道要重畫 */
  let version = 0;

  const select = () => $<HTMLSelectElement>('ct-od-src');
  const slider = () => $<HTMLInputElement>('ct-od-cp');

  /** 選單值：'' = 不顯示，'s<i>' = 第 i 組相加，'f<i>' = 第 i 組的單一檔 */
  const choice = (): { group: Group; single: boolean } | null => {
    const v = select().value;
    const group = groups[Number(v.slice(1))];
    return v && group ? { group, single: v[0] === 'f' } : null;
  };

  function options(): void {
    const keep = select().value;
    const list = [new Option(t().ctOdNone, '')];
    groups.forEach((g, i) => {
      if (g.files.length === 1) list.push(new Option(g.name, `f${i}`));
      else list.push(new Option(t().ctOdSingle(g.name), `f${i}`), new Option(t().ctOdSum(g.name, g.files.length), `s${i}`));
    });
    select().replaceChildren(...list);
    select().value = keep;
  }

  function legend(): void {
    $('ct-od-legend').hidden = !dose;
    $('ct-od-max').textContent = dose ? dose.max.toExponential(2) : '';
  }

  function label(): void {
    const c = choice();
    $('ct-od-cprow').hidden = !c?.single || c.group.files.length < 2;
    $('ct-od-name').textContent = c?.single ? (c.group.files[Number(slider().value)] ?? '') : '';
  }

  async function load(): Promise<void> {
    loading?.abort();
    const c = choice();
    label();
    const status = (m: string) => ($('ct-od-status').textContent = m);
    if (!c) {
      dose = null;
      version++;
      status('');
      legend();
      changed();
      return;
    }
    const ctl = (loading = new AbortController());
    const file = c.group.files[Number(slider().value)] ?? c.group.files[0];
    const url = c.single
      ? `/api/mha-dose?path=${encodeURIComponent(join(dir, file))}`
      : `/api/mha-dose?path=${encodeURIComponent(dir)}&group=${encodeURIComponent(c.group.name)}`;
    status(t().ctOdLoading(c.single ? 1 : c.group.files.length));
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error(await r.text());
      const info = JSON.parse(r.headers.get('x-mha-info') ?? '') as Omit<Dose, 'data'>;
      const data = new Uint16Array(await r.arrayBuffer());
      if (data.length !== info.dims[0] * info.dims[1] * info.dims[2]) throw new Error(t().ctBadSize);
      if (ctl !== loading) return;
      dose = { ...info, data };
      version++;
      status(c.single ? '' : t().ctOdSumNote);
      legend();
      changed();
    } catch (e) {
      if (ctl === loading && !ctl.signal.aborted) status(e instanceof Error ? e.message : String(e));
    }
  }

  function reset(): void {
    gen++;
    loading?.abort();
    loading = null;
    groups = [];
    dose = null;
    version++;
    $('ct-od').hidden = true;
    select().replaceChildren();
    $('ct-od-status').textContent = '';
    legend();
  }

  /** 找 `path`（及其下 / 旁邊的 dose/）裡的劑量檔；有才顯示控制項 */
  async function scan(path: string): Promise<void> {
    const g = gen;
    const r = await fetch(`/api/mha-doses?path=${encodeURIComponent(path)}`);
    if (!r.ok || g !== gen) return;
    const j = (await r.json()) as { dir: string; groups: Group[] };
    if (g !== gen || !j.groups.length) return;
    dir = j.dir;
    groups = j.groups;
    slider().max = String(Math.max(...groups.map((x) => x.files.length)) - 1);
    slider().value = '0';
    options();
    select().value = '';
    label();
    $('ct-od').hidden = false;
  }

  /** 病人座標 → 劑量格點索引（小數） */
  function toIndex(d: Dose, p: number[], origin: number[]): V3 {
    const r = [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]];
    return [dot(r, d.u) / d.spacing[0], dot(r, d.v) / d.spacing[1], dot(r, d.w) / d.spacing[2]];
  }

  /** 三線性內插，回傳 0…65535；格點外 -1 */
  function sample(d: Dose, x: number, y: number, z: number): number {
    const [nx, ny, nz] = d.dims;
    if (x < -0.5 || y < -0.5 || z < -0.5 || x > nx - 0.5 || y > ny - 0.5 || z > nz - 0.5) return -1;
    const cx = Math.max(0, Math.min(nx - 1, x));
    const cy = Math.max(0, Math.min(ny - 1, y));
    const cz = Math.max(0, Math.min(nz - 1, z));
    const i = Math.min(Math.floor(cx), Math.max(0, nx - 2));
    const j = Math.min(Math.floor(cy), Math.max(0, ny - 2));
    const k = Math.min(Math.floor(cz), Math.max(0, nz - 2));
    const [fx, fy, fz] = [cx - i, cy - j, cz - k];
    const sx = nx > 1 ? 1 : 0;
    const sy = ny > 1 ? nx : 0;
    const sz = nz > 1 ? nx * ny : 0;
    const at = i + nx * (j + ny * k);
    const a = d.data;
    const line = (o: number) => a[o] + (a[o + sx] - a[o]) * fx;
    const face = (o: number) => line(o) + (line(o + sy) - line(o)) * fy;
    return face(at) + (face(at + sz) - face(at)) * fz;
  }

  /** 把劑量混進灰階畫面（ABGR，w × h） */
  function blend(out: Uint32Array, w: number, h: number, g: PlaneGeom): void {
    const d = dose;
    if (!d || !d.max) return;
    const alpha = Number($<HTMLInputElement>('ct-od-alpha').value) / 100;
    const low = Math.max(1, (Number($<HTMLInputElement>('ct-od-low').value) / 100) * 65535);
    const o = toIndex(d, g.origin, d.origin);
    const dx = toIndex(d, g.dx, [0, 0, 0]);
    const dy = toIndex(d, g.dy, [0, 0, 0]);
    for (let y = 0, n = 0; y < h; y++) {
      for (let x = 0; x < w; x++, n++) {
        const v = sample(d, o[0] + x * dx[0] + y * dy[0], o[1] + x * dx[1] + y * dy[1], o[2] + x * dx[2] + y * dy[2]);
        if (v < low) continue;
        const [r, gr, b] = LUT[Math.min(255, Math.round(v / 257))];
        const gray = out[n] & 0xff;
        const mix = (c: number) => Math.round(gray + (c - gray) * alpha);
        out[n] = 0xff000000 | (mix(b) << 16) | (mix(gr) << 8) | mix(r);
      }
    }
  }

  /** 病人座標那一點的劑量文字（沒有劑量或在格點外 = 空字串） */
  function probe(p: number[]): string {
    const d = dose;
    if (!d || !d.max) return '';
    const [x, y, z] = toIndex(d, p, d.origin);
    const v = sample(d, x, y, z);
    return v < 0 ? '' : `${t().ctOdDose} ${((v / 65535) * d.max).toExponential(2)}（${((v / 65535) * 100).toFixed(1)}%）`;
  }

  select().addEventListener('change', () => void load());
  slider().addEventListener('input', label);
  slider().addEventListener('change', () => void load());
  for (const id of ['ct-od-alpha', 'ct-od-low']) {
    $(id).addEventListener('input', () => {
      $('ct-od-lowv').textContent = `${$<HTMLInputElement>('ct-od-low').value}%`;
      version++;
      changed();
    });
  }

  return {
    reset,
    scan,
    blend,
    probe,
    version: () => version,
    relabel: () => groups.length && options(),
  };
}
