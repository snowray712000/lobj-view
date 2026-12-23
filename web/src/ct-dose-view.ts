// 放療示意裡的「簡化劑量」：選一個控制點或整個計畫計算，疊在 CT 切面上，並和 RTDOSE 比較。

import { computeDose, densityFromCt, MODEL, segments, type DoseModel, type Grid } from './ct-dose-calc';
import { PENCIL } from './ct-dose-pencil';
import { CCC, computeCcc, effectiveMu } from './ct-dose-ccc';
import { computeMc, MC } from './ct-dose-mc';
import { getDevice } from './ct-mc';
import { nearestSlice, type Volume } from './ct-volume';
import type { Plan } from './ct-rt-geom';
import { t } from './i18n';

export interface DoseCase {
  plan: Plan;
  ct: Volume;
  frame: { origin: number[]; u: number[]; v: number[]; w: number[] };
  /** RTDOSE：data 為 cGy（全部療程）；沒有檔案時 null */
  ref: { grid: Grid; data: Int16Array } | null;
}

interface Result {
  kind: 'cp' | 'plan';
  grid: Grid;
  /** 顯示單位 cGy：整個計畫 = 全部療程；控制點 = 一次療程 */
  calc: Float32Array;
  ref: Float32Array | null;
  density: Float32Array; // 同一格點上的密度
  full: number; // 色階 100%（cGy）
  label: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const PIXEL = 2;
const WINDOW = { c: -300, w: 1400 };

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 病人座標 → 格點索引（小數） */
function toIndex(g: Grid, p: number[]): [number, number, number] {
  const d = [p[0] - g.origin[0], p[1] - g.origin[1], p[2] - g.origin[2]];
  return [dot(d, g.x) / dot(g.x, g.x), dot(d, g.y) / dot(g.y, g.y), dot(d, g.z) / dot(g.z, g.z)];
}
const node = (g: Grid, i: number, j: number, k: number) => g.origin.map((o, a) => o + g.x[a] * i + g.y[a] * j + g.z[a] * k);

/** 每隔一個取一個節點，比較時不必內插 */
function coarse(g: Grid): Grid {
  const half = (n: number) => Math.floor((n - 1) / 2) + 1;
  const twice = (v: number[]) => v.map((x) => x * 2);
  return { nx: half(g.nx), ny: half(g.ny), nz: half(g.nz), origin: g.origin, x: twice(g.x), y: twice(g.y), z: twice(g.z) };
}

/** 沒有 RTDOSE 時：等中心周圍 ±150 mm、5 mm 格點 */
const around = (iso: number[]): Grid => ({ nx: 61, ny: 61, nz: 61, origin: iso.map((x) => x - 150), x: [5, 0, 0], y: [0, 5, 0], z: [0, 0, 5] });

function trilinear(g: Grid, data: Float32Array, p: number[]): number | null {
  const c = toIndex(g, p);
  const n = [g.nx, g.ny, g.nz];
  if (c.some((x, a) => x < -0.5 || x > n[a] - 0.5)) return null;
  const lo = c.map((x, a) => Math.min(n[a] - 2, Math.max(0, Math.floor(x))));
  const f = c.map((x, a) => Math.min(1, Math.max(0, x - lo[a])));
  let sum = 0;
  for (let corner = 0; corner < 8; corner++) {
    const o = [corner & 1, (corner >> 1) & 1, corner >> 2];
    const w = o.reduce((a, bit, axis) => a * (bit ? f[axis] : 1 - f[axis]), 1);
    sum += w * data[((lo[2] + o[2]) * g.ny + lo[1] + o[1]) * g.nx + lo[0] + o[0]];
  }
  return sum;
}

/** 藍 → 紅的色階 */
function rainbow(x: number): [number, number, number] {
  const c = (at: number) => Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * x - at))));
  return [c(3), c(2), c(1)];
}

export function createDoseView(host: HTMLElement, current: () => { beam: number; cp: number }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'slice';
  canvas.hidden = true;
  host.append(canvas);

  let data: DoseCase | null = null;
  let result: Result | null = null;
  let job = 0;

  const show = () => $<HTMLSelectElement>('ct-dose-show').value as 'calc' | 'ref' | 'diff';
  const axis = () => Number($<HTMLSelectElement>('ct-dose-axis').value); // 固定哪個病人座標：2 橫切、1 冠狀、0 矢狀
  const status = (s: string) => {
    $('ct-dose-status').textContent = s;
  };

  /** 計算格點在病人座標的外框 */
  function extent(g: Grid): [number[], number[]] {
    const a = node(g, 0, 0, 0);
    const b = node(g, g.nx - 1, g.ny - 1, g.nz - 1);
    return [a.map((x, i) => Math.min(x, b[i])), a.map((x, i) => Math.max(x, b[i]))];
  }

  function paint(): void {
    const r = result;
    const visible = !!r && $<HTMLInputElement>('ct-dose-on').checked;
    canvas.hidden = !visible;
    host.classList.toggle('slicing', visible);
    if (!r || !data || !visible || !host.clientWidth) return;
    const { ct, frame } = data;
    const fixed = axis();
    const [lo, hi] = extent(r.grid);
    // 螢幕右、下分別是哪個病人座標方向
    const [ha, va, vsign] = fixed === 2 ? [0, 1, 1] : fixed === 1 ? [0, 2, -1] : [1, 2, -1];
    const slider = $<HTMLInputElement>('ct-dose-slice');
    const at = lo[fixed] + (Number(slider.value) / Number(slider.max)) * (hi[fixed] - lo[fixed]);
    const w = Math.floor((hi[ha] - lo[ha]) / PIXEL) + 1;
    const h = Math.floor((hi[va] - lo[va]) / PIXEL) + 1;
    const image = new ImageData(w, h);
    const mode = r.ref ? show() : 'calc';
    const p = [0, 0, 0];
    p[fixed] = at;
    for (let y = 0; y < h; y++) {
      p[va] = vsign > 0 ? lo[va] + y * PIXEL : hi[va] - y * PIXEL;
      for (let x = 0; x < w; x++) {
        p[ha] = lo[ha] + x * PIXEL;
        const d = [p[0] - frame.origin[0], p[1] - frame.origin[1], p[2] - frame.origin[2]];
        const i = Math.round(dot(d, frame.u) / ct.sx);
        const j = Math.round(dot(d, frame.v) / ct.sy);
        const z = dot(d, frame.w);
        let hu = -1000;
        if (i >= 0 && i < ct.nx && j >= 0 && j < ct.ny && z > -2 && z < ct.z[ct.nz - 1] + 2) hu = ct.data[(nearestSlice(ct.z, z) * ct.ny + j) * ct.nx + i];
        const g = Math.min(255, Math.max(0, ((hu - WINDOW.c) / WINDOW.w + 0.5) * 255));
        let rgb: [number, number, number] = [g, g, g];
        let color: [number, number, number] = [0, 0, 0];
        let alpha = 0;
        if (mode === 'diff') {
          const a = trilinear(r.grid, r.calc, p);
          const b = trilinear(r.grid, r.ref!, p);
          if (a !== null && b !== null) {
            const x = (a - b) / r.full; // ±20% 到底
            color = x > 0 ? [255, 40, 30] : [30, 110, 255];
            alpha = Math.abs(x) < 0.03 ? 0 : Math.min(0.75, (Math.abs(x) / 0.2) * 0.75);
          }
        } else {
          const v = trilinear(r.grid, mode === 'ref' ? r.ref! : r.calc, p);
          if (v !== null && v > 0.1 * r.full) {
            color = rainbow(Math.min(1, v / r.full / 1.1));
            alpha = 0.45;
          }
        }
        rgb = rgb.map((c, n) => c * (1 - alpha) + color[n] * alpha) as [number, number, number];
        image.data.set([...rgb, 255], (y * w + x) * 4);
      }
    }
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    tmp.getContext('2d')!.putImageData(image, 0, 0);

    const dpr = devicePixelRatio;
    canvas.width = Math.round(host.clientWidth * dpr);
    canvas.height = Math.round(host.clientHeight * dpr);
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#101014';
    g.fillRect(0, 0, canvas.width, canvas.height);
    const k = Math.min(canvas.width / w, (canvas.height - 60 * dpr) / h);
    const ox = (canvas.width - w * k) / 2;
    const oy = 40 * dpr;
    g.drawImage(tmp, ox, oy, w * k, h * k);
    // 等中心
    const iso = data.plan.beams[0].iso;
    const ix = ox + (((iso[ha] - lo[ha]) / PIXEL) + 0.5) * k;
    const iy = oy + (((vsign > 0 ? iso[va] - lo[va] : hi[va] - iso[va]) / PIXEL) + 0.5) * k;
    g.strokeStyle = '#fff';
    g.lineWidth = dpr;
    g.beginPath();
    g.moveTo(ix - 8 * dpr, iy);
    g.lineTo(ix + 8 * dpr, iy);
    g.moveTo(ix, iy - 8 * dpr);
    g.lineTo(ix, iy + 8 * dpr);
    g.stroke();

    g.fillStyle = '#fff';
    g.font = `${12 * dpr}px sans-serif`;
    const gy = (x: number) => (r.kind === 'plan' ? `${(x / 100).toFixed(1)} Gy` : `${x.toFixed(2)} cGy`);
    const legend = mode === 'diff' ? t().ctDoseLegendDiff(gy(0.2 * r.full)) : t().ctDoseLegend(mode === 'ref' ? 'RTDOSE' : t().ctDoseMine, gy(0.1 * r.full), gy(r.full));
    g.fillText(legend, 8 * dpr, 32 * dpr);
    // 色條
    if (mode !== 'diff') {
      for (let i = 0; i < 100; i++) {
        g.fillStyle = `rgb(${rainbow(i / 100)})`;
        g.fillRect(8 * dpr + i * 1.5 * dpr, canvas.height - 14 * dpr, 1.6 * dpr, 8 * dpr);
      }
    }
  }

  /** 把滑桿放到通過等中心的那一層 */
  function centerSlice(): void {
    if (!result || !data) return;
    const fixed = axis();
    const [lo, hi] = extent(result.grid);
    const slider = $<HTMLInputElement>('ct-dose-slice');
    slider.value = String(Math.round(((data.plan.beams[0].iso[fixed] - lo[fixed]) / (hi[fixed] - lo[fixed])) * Number(slider.max)));
  }

  /** 整個計畫和 RTDOSE 的差異統計 */
  function compare(r: Result, rx: number): string {
    const ref = r.ref!;
    const lines: string[] = [];
    let n95 = 0, c95 = 0, r95 = 0;
    for (let i = 0; i < ref.length; i++) {
      if (ref[i] >= 0.95 * rx && r.density[i] >= 0.05) {
        n95++;
        c95 += r.calc[i];
        r95 += ref[i];
      }
    }
    if (!n95 || !c95) return '';
    const signed = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}%`;
    lines.push(t().ctDoseHigh((c95 / n95 / 100).toFixed(1), (r95 / n95 / 100).toFixed(1), signed((c95 / r95 - 1) * 100)));
    const scale = r95 / c95;
    const stats = (s: number, keep: (d: number) => boolean) => {
      let n = 0, sum = 0, within = 0;
      for (let i = 0; i < ref.length; i++) {
        if (ref[i] < 0.5 * rx || r.density[i] < 0.05 || !keep(r.density[i])) continue;
        const e = Math.abs(r.calc[i] * s - ref[i]) / rx;
        n++;
        sum += e;
        if (e <= 0.05) within++;
      }
      return n ? t().ctDoseStat(((sum / n) * 100).toFixed(1), ((within / n) * 100).toFixed(0)) : '—';
    };
    lines.push(t().ctDoseRegion);
    lines.push(`${t().ctDoseAll}：${stats(1, () => true)}`);
    lines.push(`${t().ctDoseLung}：${stats(1, (d) => d < 0.6)}`);
    lines.push(`${t().ctDoseTissue}：${stats(1, (d) => d >= 0.6)}`);
    lines.push(t().ctDoseScaled(scale.toFixed(3)));
    lines.push(`${t().ctDoseAll}：${stats(scale, () => true)}`);
    return lines.join('\n');
  }

  async function run(kind: 'cp' | 'plan'): Promise<void> {
    const d = data;
    if (!d) return;
    const mine = ++job;
    const busy = (on: boolean) => {
      for (const id of ['ct-dose-cp', 'ct-dose-plan']) $<HTMLButtonElement>(id).disabled = on;
    };
    busy(true);
    try {
      const { device, software, adapter } = await getDevice();
      const grid = d.ref ? coarse(d.ref.grid) : around(d.plan.beams[0].iso);
      const ct = densityFromCt(d.ct, d.frame);
      const sel = current();
      const model = $<HTMLSelectElement>('ct-dose-model').value as DoseModel;
      let segs = d.plan.beams.flatMap(segments);
      let label = t().ctDoseWhole;
      if (kind === 'cp') {
        const beam = d.plan.beams[sel.beam];
        const all = segments(beam);
        const i = Math.min(sel.cp, all.length - 1);
        segs = [all[i]];
        label = t().ctDoseSeg(beam.name || String(beam.number), i + 1, all[i].from.g.toFixed(0), all[i].to.g.toFixed(0), all[i].mu.toFixed(2));
      }
      const t0 = performance.now();
      status(t().ctDoseRunning(0, segs.length));
      const progress = (n: number) => status(t().ctDoseRunning(n, segs.length));
      const cancelled = () => mine !== job;
      let sigma: Float32Array | null = null;
      let histories = 0;
      let calc: Float32Array | null;
      if (model === 'mc') {
        status(t().ctDoseMcPrepare);
        const r = await computeMc(device, ct, grid, segs, Number($<HTMLSelectElement>('ct-dose-n').value), (x) => status(t().ctDoseMcRunning((x * 100).toFixed(0))), cancelled);
        calc = r?.mean ?? null;
        sigma = r?.sigma ?? null;
        histories = r?.histories ?? 0;
      } else {
        calc = model === 'ccc' ? await computeCcc(device, ct, grid, segs, progress, cancelled) : await computeDose(device, ct, grid, segs, model, progress, cancelled);
      }
      if (!calc || mine !== job) return;
      const calibrated = model === 'scatter' && $<HTMLInputElement>('ct-dose-cal').checked;
      const total = (kind === 'plan' ? d.plan.fractions ?? 1 : 1) * (calibrated ? MODEL.calibration : 1);
      for (let i = 0; i < calc.length; i++) calc[i] *= total;
      // 統計雜訊：劑量 ≥ 最大值一半的格點，標準差的平均（占最大值）
      let noise = '';
      if (sigma) {
        let max = 0, n = 0, sum = 0;
        for (const v of calc) max = Math.max(max, v);
        for (let i = 0; i < calc.length; i++) {
          if (calc[i] < 0.5 * max) continue;
          n++;
          sum += sigma[i] * total;
        }
        noise = t().ctDoseMcNoise(histories.toExponential(1), ((sum / Math.max(1, n) / max) * 100).toFixed(1));
      }

      // 同一格點上的密度與 RTDOSE
      const density = new Float32Array(calc.length);
      const ref = d.ref && kind === 'plan' ? new Float32Array(calc.length) : null;
      const c = ct.grid;
      let top = 0;
      for (let k = 0, at = 0; k < grid.nz; k++) {
        for (let j = 0; j < grid.ny; j++) {
          for (let i = 0; i < grid.nx; i++, at++) {
            const [a, b, z] = toIndex(c, node(grid, i, j, k)).map(Math.round);
            if (a >= 0 && a < c.nx && b >= 0 && b < c.ny && z >= 0 && z < c.nz) density[at] = ct.data[(z * c.ny + b) * c.nx + a];
            if (ref) ref[at] = d.ref!.data[(2 * k * d.ref!.grid.ny + 2 * j) * d.ref!.grid.nx + 2 * i];
            top = Math.max(top, calc[at]);
          }
        }
      }
      const rx = d.plan.prescription ? d.plan.prescription * 100 : top;
      result = { kind, grid, calc, ref, density, full: kind === 'plan' ? rx : top, label };

      const select = $<HTMLSelectElement>('ct-dose-show');
      for (const o of select.options) o.disabled = o.value !== 'calc' && !ref;
      if (!ref) select.value = 'calc';
      $('ct-dose-view').hidden = false;
      $<HTMLInputElement>('ct-dose-on').checked = true;
      centerSlice();
      status(
        [
          label,
          {
            basic: () => t().ctDoseBasic,
            scatter: () => t().ctDoseScatter,
            pencil: () => t().ctDosePencil(String(PENCIL.tpr)),
            'pencil-rho': () => t().ctDosePencilRho(String(PENCIL.tpr)),
            ccc: () => t().ctDoseCcc(String(CCC.tpr), effectiveMu().toFixed(4)),
            mc: () => t().ctDoseMc(String(MC.e0)),
          }[model](),
          noise,
          calibrated ? t().ctDoseCalOn(String(MODEL.calibration)) : '',
          `GPU: ${adapter} · ${((performance.now() - t0) / 1000).toFixed(1)} s`,
          software ? t().ctIsoSoftware : '',
          kind === 'cp' ? t().ctDoseMax(top.toFixed(2)) : ref ? compare(result, rx) : '',
          t().ctDoseWarn,
        ]
          .filter(Boolean)
          .join('\n'),
      );
      paint();
    } catch (e) {
      if (mine === job) status(e instanceof Error ? e.message : String(e));
    } finally {
      if (mine === job) busy(false);
    }
  }

  $('ct-dose-cp').addEventListener('click', () => void run('cp'));
  $('ct-dose-plan').addEventListener('click', () => void run('plan'));
  // 校正只用在含散射模型、光子數只用在 Monte Carlo
  $('ct-dose-model').addEventListener('change', () => {
    $('ct-dose-cal').parentElement!.hidden = $<HTMLSelectElement>('ct-dose-model').value !== 'scatter';
    $('ct-dose-n').parentElement!.hidden = $<HTMLSelectElement>('ct-dose-model').value !== 'mc';
  });
  $('ct-dose-axis').addEventListener('change', () => {
    centerSlice();
    paint();
  });
  for (const id of ['ct-dose-show', 'ct-dose-on']) $(id).addEventListener('change', paint);
  $('ct-dose-slice').addEventListener('input', paint);
  new ResizeObserver(paint).observe(host);

  return {
    /** 換病例；null = 清掉 */
    set(c: DoseCase | null): void {
      job++;
      data = c;
      result = null;
      status('');
      $('ct-dose-view').hidden = true;
      $<HTMLButtonElement>('ct-dose-cp').disabled = !c;
      $<HTMLButtonElement>('ct-dose-plan').disabled = !c;
      paint();
    },
  };
}
