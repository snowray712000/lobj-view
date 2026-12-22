// CT 分頁「放療示意」：機架繞行、MLC 射束形狀、BEV（射源視角）與 RTDOSE 等值面。
// 是依計畫幾何畫的示意圖，不做劑量計算。3D 用 three.js WebGPU；動態載入。

import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { aperture, beamAxes, muPerDegree, project, technique, type Beam, type Plan, type Vec3 } from './ct-rt-geom';
import { getDevice, marchingCubes, type Mesh3 } from './ct-mc';
import { makeVolume, type Volume } from './ct-volume';
import { createDoseView, type DoseCase } from './ct-dose-view';
import { t } from './i18n';

interface DoseInfo {
  file: string;
  rows: number;
  cols: number;
  origin: number[];
  orientation: number[];
  spacing: [number, number];
  offsets: number[];
}

/** 示意圖裡射源畫在離等中心這麼遠（實際是 SAD = 1000 mm）；射束的張角仍照實際距離 */
const RING = 450;
/** 射束穿出等中心後再畫多長 */
const EXIT = 280;
/** 劑量等值面：[占處方劑量比例, 顏色, 不透明度] */
const LEVELS = [
  [0.95, 0xff3b30, 0.75],
  [0.8, 0xffcc00, 0.35],
  [0.5, 0x0a84ff, 0.2],
] as const;

export interface RtInput {
  /** CT 資料夾的虛擬路徑與座標系 UID */
  path: string;
  frameUid: string;
  /** 整組 CT（已下載完）與其病人座標框架 */
  ct: Volume;
  frame: { origin: number[]; u: number[]; v: number[]; w: number[] };
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export async function createRtView(host: HTMLElement) {
  // 和 marching cubes / 體繪製共用同一個 GPUDevice
  const { device } = await getDevice();
  const renderer = new THREE.WebGPURenderer({ antialias: true, device });
  await renderer.init();
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setClearColor(0x101014);
  const canvas3d = renderer.domElement;
  const bev = document.createElement('canvas');
  bev.className = 'bev';
  const tag = document.createElement('div');
  tag.className = 'rt-note';
  host.append(canvas3d);
  // 劑量切面蓋在 3D 上面、BEV 下面
  const doseView = createDoseView(host, () => ({ beam: bi, cp }));
  host.append(bev, tag);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 20000);
  camera.up.set(0, -1, 0); // 病人前方朝上
  const light = new THREE.DirectionalLight(0xffffff, 1.5);
  light.position.set(0.3, 0.5, 1);
  camera.add(light);
  scene.add(camera, new THREE.HemisphereLight(0xffffff, 0x333344, 1.4));
  const controls = new OrbitControls(camera, canvas3d);

  const clear = () => ({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const surface = (color: number, opacity: number) => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color, opacity, roughness: 0.7, ...clear() }));
  const body = surface(0xc9a58a, 0.16);
  const doses = LEVELS.map(([, color, opacity]) => surface(color, opacity));
  const beamMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffee88, opacity: 0.09, ...clear() }));
  const outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffee88 }));
  const ring = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true }));
  const source = new THREE.Mesh(new THREE.BoxGeometry(70, 70, 40), new THREE.MeshStandardMaterial({ color: 0x8e8e93 }));
  const isoMark = new THREE.Mesh(new THREE.SphereGeometry(5), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
  const machine = new THREE.Group();
  machine.add(beamMesh, outline, ring, source, isoMark);
  scene.add(body, ...doses, machine);

  let plan: Plan | null = null;
  let bi = 0;
  let cp = 0;
  let playing = false;
  let target: Float32Array = new Float32Array(0); // 95% 等值面的頂點（當作靶區投影到 BEV）
  let mud: number[] = [];
  let frameId = 0;
  let last = 0;
  let acc = 0;
  let shown = false;
  let loadedKey = '';
  let job = 0;
  let note = ''; // 狀態列文字；切回這個版面時要放回去
  const status = (s: string): void => {
    note = s;
    $('ct-rt-status').textContent = s;
  };

  const draw = () => {
    if (shown && host.clientWidth) renderer.render(scene, camera);
  };
  controls.addEventListener('change', draw);

  function resize(): void {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    paintBev();
    paintChart();
    draw();
  }
  new ResizeObserver(resize).observe(host);

  function setGeometry(o: THREE.Mesh | THREE.LineSegments, positions: number[] | Float32Array, extra?: { index?: Uint32Array; colors?: number[] }): void {
    o.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions instanceof Float32Array ? positions : new Float32Array(positions), 3));
    if (extra?.index) g.setIndex(new THREE.BufferAttribute(extra.index, 1));
    if (extra?.colors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(extra.colors), 3));
    o.geometry = g;
    o.visible = positions.length > 0;
  }

  function setSurface(o: THREE.Mesh, m: Mesh3 | null): void {
    setGeometry(o, m?.indices.length ? m.positions : [], { index: m?.indices.length ? m.indices : undefined });
    if (o.visible) o.geometry.computeVertexNormals();
  }

  const beam = (): Beam | null => plan?.beams[bi] ?? null;

  /** 弧的軌跡，顏色 = 那一段每度給多少 MU（藍少、紅多） */
  function buildRing(): void {
    const b = beam();
    if (!b) return;
    const top = Math.max(...mud, 1e-9);
    const pos: number[] = [];
    const colors: number[] = [];
    const c = new THREE.Color();
    for (let i = 0; i + 1 < b.cps.length; i++) {
      c.setHSL(0.62 * (1 - mud[i] / top), 0.9, 0.55);
      for (const g of [b.cps[i].g, b.cps[i + 1].g]) {
        const { toSource } = beamAxes(g, 0);
        pos.push(b.iso[0] + toSource[0] * RING, b.iso[1] + toSource[1] * RING, b.iso[2]);
        colors.push(c.r, c.g, c.b);
      }
    }
    setGeometry(ring, pos, { colors });
  }

  function showCp(): void {
    const b = beam();
    if (!b || !mud.length) return;
    const c = b.cps[cp];
    const ax = beamAxes(c.g, c.c);
    const src = ax.toSource.map((d, i) => b.iso[i] + d * b.sad) as Vec3;
    const prisms: number[] = [];
    const lines: number[] = [];
    for (const [u0, v0, u1, v1] of aperture(c, b.leafBounds)) {
      const corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => b.iso.map((o, i) => o + ax.x[i] * u + ax.y[i] * v));
      // 射源 → 等中心平面上的角點，取靠近射源側到穿出側這一段
      const at = (q: number[], s: number) => q.map((x, i) => src[i] + (x - src[i]) * s);
      const near = corners.map((q) => at(q, 1 - RING / b.sad));
      const far = corners.map((q) => at(q, 1 + EXIT / b.sad));
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        prisms.push(...near[i], ...near[j], ...far[j], ...near[i], ...far[j], ...far[i]);
        lines.push(...corners[i], ...corners[j]);
      }
    }
    setGeometry(beamMesh, prisms);
    setGeometry(outline, lines);
    source.position.set(b.iso[0] + ax.toSource[0] * RING, b.iso[1] + ax.toSource[1] * RING, b.iso[2]);
    source.lookAt(b.iso[0], b.iso[1], b.iso[2]);
    isoMark.position.set(b.iso[0], b.iso[1], b.iso[2]);

    $<HTMLInputElement>('ct-rt-cp').value = String(cp);
    const final = b.cps[b.cps.length - 1].w || 1;
    $('ct-rt-now').textContent = t().ctRtNow(c.g.toFixed(0), c.c.toFixed(0), ((c.w / final) * b.mu).toFixed(1), b.mu.toFixed(1), mud[cp].toFixed(2));
    paintBev();
    paintChart();
    draw();
  }

  /** 從射源往下看：靶區（95% 劑量）的投影、葉片與 jaw */
  function paintBev(): void {
    const b = beam();
    const size = Math.round(bev.clientWidth * devicePixelRatio);
    if (!b || !size) return;
    bev.width = bev.height = size;
    const g = bev.getContext('2d')!;
    const c = b.cps[cp];
    // 整個射束 jaw 的最大範圍，播放時畫面比例不跳動
    const half = Math.max(50, ...b.cps.flatMap((p) => [...p.jx, ...p.jy].map(Math.abs))) + 15;
    const k = size / (2 * half);
    const X = (u: number) => size / 2 + u * k;
    const Y = (v: number) => size / 2 - v * k;
    g.fillStyle = '#48484a'; // 被擋住
    g.fillRect(0, 0, size, size);
    g.fillStyle = '#000';
    const open = aperture(c, b.leafBounds);
    for (const [u0, v0, u1, v1] of open) g.fillRect(X(u0), Y(v1), (u1 - u0) * k + 0.6, (v1 - v0) * k + 0.6);
    g.strokeStyle = '#8e8e93';
    g.lineWidth = 1;
    for (const v of b.leafBounds) {
      if (Math.abs(v) > half) continue;
      g.beginPath();
      g.moveTo(0, Y(v));
      g.lineTo(size, Y(v));
      g.globalAlpha = 0.25;
      g.stroke();
      g.globalAlpha = 1;
    }
    const ax = beamAxes(c.g, c.c);
    g.fillStyle = 'rgba(255,59,48,0.45)';
    const stride = Math.max(1, Math.floor(target.length / 3 / 6000)) * 3;
    for (let i = 0; i < target.length; i += stride) {
      const [u, v] = project(target, i, b.iso, b.sad, ax);
      g.fillRect(X(u) - 1, Y(v) - 1, 2.5, 2.5);
    }
    if (c.jx.length === 2 && c.jy.length === 2) {
      g.strokeStyle = '#30d158';
      g.lineWidth = 2;
      g.strokeRect(X(c.jx[0]), Y(c.jy[1]), (c.jx[1] - c.jx[0]) * k, (c.jy[1] - c.jy[0]) * k);
    }
    g.strokeStyle = '#ffee88';
    for (const [u0, v0, u1, v1] of open) {
      g.beginPath();
      for (const u of [u0, u1]) {
        g.moveTo(X(u), Y(v0));
        g.lineTo(X(u), Y(v1));
      }
      g.stroke();
    }
    g.fillStyle = '#fff';
    g.font = `${12 * devicePixelRatio}px sans-serif`;
    g.fillText(`BEV · ${t().ctRtBev}`, 6 * devicePixelRatio, 14 * devicePixelRatio);
  }

  function paintChart(): void {
    const chart = $<HTMLCanvasElement>('ct-rt-chart');
    const w = Math.round(chart.clientWidth * devicePixelRatio);
    const h = Math.round(chart.clientHeight * devicePixelRatio);
    if (!beam() || !w || !h) return;
    chart.width = w;
    chart.height = h;
    const g = chart.getContext('2d')!;
    const top = Math.max(...mud, 1e-9);
    mud.forEach((m, i) => {
      g.fillStyle = i <= cp ? '#0a84ff' : '#8e8e9366';
      g.fillRect((i / mud.length) * w, h - (m / top) * h, Math.max(1, w / mud.length), (m / top) * h);
    });
  }

  function info(): void {
    if (!plan) return;
    const b = plan.beams[0];
    const tech = { vmat: 'VMAT', arc: t().ctRtArc, imrt: 'IMRT', static: t().ctRtStatic }[technique(plan)];
    const gy = plan.beams.reduce((a, x) => a + x.gy, 0);
    const rows: [string, string][] = [
      [t().ctRtMachine, `${b.manufacturer} ${b.machine}`.trim()],
      [t().ctRtTech, `${tech} · ${t().ctRtBeams(plan.beams.length)}`],
      [t().ctRtEnergy, [b.energy === null ? '' : `${b.energy} MV`, b.fluence, b.doseRate ? `${b.doseRate} MU/min` : ''].filter(Boolean).join(' · ')],
      [t().ctRtDose, `${plan.prescription ?? '?'} Gy / ${plan.fractions ?? '?'} fx（${gy.toFixed(2)} Gy/fx）`],
      ['MU', `${plan.beams.reduce((a, x) => a + x.mu, 0).toFixed(1)} /fx`],
      [t().ctRtPlan, [plan.label, plan.approval].filter(Boolean).join(' · ')],
    ];
    $('ct-rt-info').replaceChildren(
      ...rows.map(([k, v]) => {
        const tr = document.createElement('tr');
        tr.insertCell().textContent = k;
        tr.insertCell().textContent = v;
        return tr;
      }),
    );
  }

  function selectBeam(i: number): void {
    bi = i;
    cp = 0;
    const b = beam();
    if (!b) return;
    mud = muPerDegree(b);
    $<HTMLInputElement>('ct-rt-cp').max = String(b.cps.length - 1);
    buildRing();
    showCp();
  }

  function setPlaying(on: boolean): void {
    playing = on;
    $('ct-rt-play').textContent = on ? '⏸' : '▶';
    cancelAnimationFrame(frameId);
    last = 0;
    if (!on) return;
    const tick = (now: number) => {
      const b = beam();
      if (!b || !shown) return setPlaying(false);
      // 速度選單是「每秒幾個控制點」
      acc += last ? ((now - last) / 1000) * Number($<HTMLSelectElement>('ct-rt-speed').value) : 0;
      last = now;
      const n = Math.floor(acc);
      if (n) {
        acc -= n;
        if (cp + n < b.cps.length) cp += n;
        else {
          // 播完一個弧接下一個
          const next = (bi + 1) % plan!.beams.length;
          selectBeam(next);
          $<HTMLSelectElement>('ct-rt-beam').value = String(next);
        }
        showCp();
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
  }

  $('ct-rt-play').addEventListener('click', () => setPlaying(!playing));
  $('ct-rt-cp').addEventListener('input', () => {
    setPlaying(false);
    cp = Number($<HTMLInputElement>('ct-rt-cp').value);
    showCp();
  });
  $('ct-rt-beam').addEventListener('change', () => selectBeam(Number($<HTMLSelectElement>('ct-rt-beam').value)));
  const toggles: [string, THREE.Object3D][] = [['ct-rt-body', body], ['ct-rt-d95', doses[0]], ['ct-rt-d80', doses[1]], ['ct-rt-d50', doses[2]]];
  const applyToggles = () => {
    for (const [id, o] of toggles) o.visible = $<HTMLInputElement>(id).checked && !!(o as THREE.Mesh).geometry.getAttribute('position')?.count;
    draw();
  };
  for (const [id] of toggles) $(id).addEventListener('change', applyToggles);

  function reset(): void {
    setPlaying(false);
    job++;
    plan = null;
    doseView.set(null);
    loadedKey = '';
    target = new Float32Array(0);
    for (const o of [body, ...doses]) setSurface(o, null);
    machine.visible = false;
    bev.hidden = true;
    tag.textContent = '';
    status('');
    $('ct-rt-info').replaceChildren();
    $('ct-rt-controls').hidden = true;
    draw();
  }

  async function load(input: RtInput): Promise<void> {
    const key = `${input.path}|${input.frameUid}`;
    if (loadedKey === key) {
      status(note);
      return draw();
    }
    reset();
    loadedKey = key;
    const mine = job;
    status(t().ctRtLoading);
    try {
      const r = await fetch(`/api/ct-rt?path=${encodeURIComponent(input.path)}&frame=${encodeURIComponent(input.frameUid)}`);
      if (!r.ok) throw new Error(await r.text());
      const j = (await r.json()) as { plan: Plan | null; dose: DoseInfo | null; plans: number };
      if (mine !== job) return;
      if (!j.plan?.beams.length || j.plan.beams.some((b) => !b.cps.length || b.iso.length !== 3)) return status(t().ctRtNone);
      const next = j.plan;

      const skin = await marchingCubes(input.ct, -300, { step: 2, largest: true, frame: input.frame });
      if (mine !== job) return;
      setSurface(body, skin);
      plan = next;

      let ref: DoseCase['ref'] = null;
      if (j.dose) {
        const d = j.dose;
        const res = await fetch(`/api/ct-dose?path=${encodeURIComponent(d.file)}`);
        if (!res.ok) throw new Error(await res.text());
        const grid = makeVolume(d.cols, d.rows, d.spacing, d.offsets, null);
        grid.data.set(new Int16Array(await res.arrayBuffer()));
        const [u, v] = [d.orientation.slice(0, 3), d.orientation.slice(3, 6)];
        const dir = Math.sign(d.offsets[d.offsets.length - 1] - d.offsets[0]);
        const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]].map((x) => x * dir);
        const step = d.offsets[1] - d.offsets[0];
        ref = {
          data: grid.data,
          grid: { nx: d.cols, ny: d.rows, nz: d.offsets.length, origin: d.origin, x: u.map((x) => x * d.spacing[1]), y: v.map((x) => x * d.spacing[0]), z: w.map((x) => x * Math.abs(step)) },
        };
        // 沒寫處方劑量時用格點最大值當 100%
        const full = (plan.prescription ?? grid.data.reduce((a, x) => Math.max(a, x), 0) / 100) * 100;
        for (const [i, [ratio]] of LEVELS.entries()) {
          const m = await marchingCubes(grid, Math.round(full * ratio), { step: 1, largest: false, frame: { origin: d.origin, u, v, w } });
          if (mine !== job) return;
          setSurface(doses[i], m);
          if (i === 0) target = m.positions;
        }
      }
      applyToggles();
      doseView.set({ plan, ct: input.ct, frame: input.frame, ref });

      const b = plan.beams[0];
      // 從床尾斜上方看進機架
      controls.target.set(b.iso[0], b.iso[1], b.iso[2]);
      const dist = 1900 * Math.max(1, 1 / camera.aspect);
      camera.position.set(b.iso[0] + 0.33 * dist, b.iso[1] - 0.33 * dist, b.iso[2] - 0.88 * dist);
      controls.update();
      machine.visible = true;
      bev.hidden = false;
      $('ct-rt-controls').hidden = false;
      $<HTMLSelectElement>('ct-rt-beam').replaceChildren(...plan.beams.map((x, i) => new Option(`${x.name || x.number}（${x.rotation === 'CW' ? 'CW' : x.rotation === 'CC' ? 'CCW' : ''} ${x.mu.toFixed(0)} MU）`, String(i))));
      info();
      selectBeam(0);
      const warn = [
        plan.position !== 'HFS' || plan.beams.some((x) => x.cps.some((c) => c.t !== 0)) ? t().ctRtOnlyHfs : '',
        j.dose ? '' : t().ctRtNoDose,
        j.plans > 1 ? t().ctRtMany(j.plans, plan.file) : '',
      ].filter(Boolean);
      status(warn.join('\n'));
      tag.textContent = t().ctRtNote;
    } catch (e) {
      if (mine !== job) return;
      loadedKey = '';
      plan = null;
      const m = e instanceof Error ? e.message : String(e);
      status(m === 'no-webgpu' ? t().ctIsoNoGpu : m);
    }
  }

  return {
    load,
    reset,
    setShown(on: boolean): void {
      shown = on;
      if (!on) setPlaying(false);
      else resize();
    },
    /** 換語言 */
    relabel(): void {
      if (!plan) return;
      info();
      showCp();
      tag.textContent = t().ctRtNote;
    },
  };
}
