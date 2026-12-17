// 資料集統計頁（/stat）：Vite 第三個入口，共用 picker / i18n / 列舉 / 樣式。
// 每個子資料夾 = 一個病例；逐一呼叫 GET /api/stat-case，最後組成 CSV，由 POST /api/stat-save 寫成 <資料夾>/stat.csv。

import './apple-color-ios.css';
import './style.css';
import './to-lobj2.css';
import './auth';
import './stat.css';
import './help.css';
import { attachLongPress } from './ctxmenu';
import { listLobj, type LobjListing } from './lobj';
import { applyStatic, onLangChange, t } from './i18n';
import { currentDir, initPicker, recordRecent } from './picker';

interface CaseRow {
  name: string;
  upper: boolean;
  lower: boolean;
  fdi: Set<number>;
  remark: string;
  /** 矯正 case（只讀每顎第一個檔） */
  ortho: boolean;
  /** 所屬資料集名稱（彙整多個資料集時各列不同；沒有就用輸入框的名稱） */
  ds?: string;
  /** 檔案數（上顎 / 下顎） */
  upperFiles: number;
  lowerFiles: number;
}

/** 所有 FDI：恆牙 11–18 / 21–28 / 31–38 / 41–48，再接乳牙 51–55 / 61–65 / 71–75 / 81–85 */
const FDI: number[] = [];
for (const q of [1, 2, 3, 4]) for (let i = 1; i <= 8; i++) FDI.push(q * 10 + i);
for (const q of [5, 6, 7, 8]) for (let i = 1; i <= 5; i++) FDI.push(q * 10 + i);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const join = (dir: string, name: string) => (dir ? `${dir.endsWith('/') ? dir : `${dir}/`}${name}` : name);

try {
  const th = localStorage.getItem('lobj-view-theme');
  if (th) document.documentElement.dataset.theme = th;
} catch {
  /* 沿用系統主題 */
}
applyStatic();

let cur: LobjListing = { path: '', parent: false, up: null, dirs: [], zips: [], files: [], selected: null } as unknown as LobjListing;
let rows: CaseRow[] = [];
/** 目前資料夾已有 stat.csv（顯示的是它的內容，按鈕變成「重新產生」） */
let hasCsv = false;
let transposed = false;
try {
  transposed = localStorage.getItem('lobj-view-stat-transposed') === '1';
} catch {
  /* 預設直式 */
}
let busy = false;
let msg = '';
let browseGen = 0;

const defaultName = (path: string) => (path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? '').replace(/^ACom_/i, '');

/** 統計項目：upper、lower，再來每個 FDI；n = 有這一項的病例數 */
function items(): { label: string; n: number; files?: boolean }[] {
  const sum = (k: 'upperFiles' | 'lowerFiles') => rows.reduce((a, r) => a + r[k], 0);
  return [
    { label: 'upper', n: rows.filter((r) => r.upper).length },
    { label: 'lower', n: rows.filter((r) => r.lower).length },
    // 檔案數（不是病例數，沒有 %）
    { label: 'upper files', n: sum('upperFiles'), files: true },
    { label: 'lower files', n: sum('lowerFiles'), files: true },
    { label: 'ortho', n: rows.filter((r) => r.ortho).length },
    // 乳牙（/[5-8][1-8]/）病例數為 0 就不顯示
    ...FDI.map((f) => ({ label: String(f), n: rows.filter((r) => r.fdi.has(f)).length })).filter((i) => i.n > 0 || !/^[5-8][1-8]$/.test(i.label)),
  ];
}

function render(): void {
  const tt = t();
  const total = rows.length;
  const pct = (n: number, isFiles?: boolean) => (total && !isFiles ? `${((n * 100) / total).toFixed(1)}` : '');
  const its = items();
  const z = (n: number) => (n ? '' : ' z');
  $('st-table').innerHTML = !total
    ? ''
    : transposed
      ? // 橫式（電腦）：項目橫排，兩列 = 病例數、%
        `<tr><th class="hd">${esc(tt.stColItem)}</th>${its.map((i) => `<th>${i.label}</th>`).join('')}</tr>` +
        `<tr><td class="hd">${esc(tt.stColCount)}</td>${its.map((i) => `<td class="n${z(i.n)}">${i.n}</td>`).join('')}</tr>` +
        `<tr><td class="hd">${esc(tt.stColPct)}</td>${its.map((i) => `<td class="n${z(i.n)}">${pct(i.n, i.files)}</td>`).join('')}</tr>`
      : // 直式（手機）：每個項目一列
        `<tr><th>${esc(tt.stColItem)}</th><th>${esc(tt.stColCount)}</th><th>${esc(tt.stColPct)}</th></tr>` +
        its.map((i) => `<tr><td class="hd">${i.label}</td><td class="n${z(i.n)}">${i.n}</td><td class="n${z(i.n)}">${pct(i.n, i.files)}</td></tr>`).join('');
  const withRemark = rows.filter((r) => r.remark);
  $('st-remarks').innerHTML = withRemark.length
    ? `<b>${esc(tt.stRemarks)}</b><ul>${withRemark.map((r) => `<li>${esc(r.name)}：<span class="warn">${esc(r.remark)}</span></li>`).join('')}</ul>`
    : '';
  const zips = new Set(cur.zips ?? []);
  $('l2-dirs').replaceChildren(
    ...cur.dirs
      .filter((d) => !zips.has(d))
      .map((d) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `📁 ${d}`;
        b.addEventListener('dblclick', () => void browse(join(cur.path, d)));
        attachLongPress(b, () => join(cur.path, d), true);
        return b;
      }),
  );
  $('l2-msg').textContent = msg;
  $<HTMLButtonElement>('l2-up').disabled = !cur.parent;
  const run = $<HTMLButtonElement>('st-run');
  run.textContent = hasCsv ? tt.stRerun : tt.stRun;
  run.title = hasCsv ? tt.stRerunTip : '';
  run.disabled = busy;
  $<HTMLButtonElement>('st-tr').disabled = !rows.length;
  $<HTMLButtonElement>('st-dl').disabled = !rows.length;
}

/** 解析 CSV（支援雙引號欄位、欄內逗號 / 換行、"" 跳脫；去掉 BOM） */
function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') (f += '"'), i++;
        else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') (row.push(f), (f = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(f);
      f = '';
      if (row.length > 1 || row[0] !== '') out.push(row);
      row = [];
    } else f += c;
  }
  if (f !== '' || row.length) {
    row.push(f);
    out.push(row);
  }
  return out;
}

/** 讀取資料夾裡既有的 stat.csv；沒有就回 null */
async function loadCsv(path: string): Promise<CaseRow[] | null> {
  const res = await fetch(`/api/stat-csv?path=${encodeURIComponent(path)}`);
  if (!res.ok) return null;
  const tbl = parseCsv(await res.text());
  if (tbl.length < 1) return null;
  const col = new Map(tbl[0].map((h, i) => [h.trim(), i] as const));
  const ci = col.get('case name');
  if (ci === undefined) return null;
  const flag = (r: string[], k: string | number) => {
    const i = col.get(String(k));
    return i !== undefined && r[i]?.trim() === '1';
  };
  const num = (r: string[], k: string) => {
    const i = col.get(k);
    return i === undefined ? 0 : Number(r[i]) || 0;
  };
  const di = col.get('dataset_name');
  const ri = col.get('remark');
  const data = tbl.slice(1).map((r) => ({
    name: r[ci] ?? '',
    upper: flag(r, 'upper'),
    lower: flag(r, 'lower'),
    fdi: new Set(FDI.filter((f) => flag(r, f))),
    ds: di === undefined ? undefined : (r[di] ?? ''),
    remark: ri === undefined ? '' : (r[ri] ?? ''),
    ortho: flag(r, 'ortho'),
    upperFiles: num(r, 'upper_files'),
    lowerFiles: num(r, 'lower_files'),
  }));
  return data;
}

async function browse(path: string): Promise<void> {
  const gen = ++browseGen;
  busy = false;
  $<HTMLProgressElement>('l2-bar').hidden = true;
  try {
    const l = await listLobj(path);
    if (gen !== browseGen) return;
    cur = l;
  } catch (e) {
    msg = e instanceof Error ? e.message : String(e);
    render();
    return;
  }
  recordRecent(cur.path);
  $<HTMLInputElement>('l2-path').value = cur.path;
  $<HTMLInputElement>('st-name').value = defaultName(cur.path);
  rows = [];
  msg = '';
  hasCsv = false;
  render();
  // 這個資料夾已有 stat.csv → 直接載入，不必重算
  try {
    const c = await loadCsv(cur.path);
    if (gen !== browseGen) return;
    if (c) {
      hasCsv = true;
      rows = c;
      // 各列資料集名稱都相同才填進輸入框；彙整多個資料集時維持預設
      const names = new Set(c.map((x) => x.ds ?? ''));
      if (names.size === 1 && [...names][0]) $<HTMLInputElement>('st-name').value = [...names][0];
      msg = t().stLoaded(rows.length);
    }
  } catch {
    /* 讀不到就當作沒有 */
  }
  render();
}

initPicker({
  selected: new Set<string>(),
  applySelection: () => {},
  openOnly: () => {},
  browse,
  getCurDir: () => cur.path,
  withBusy: (_path, run, ctl) => run((ctl ?? new AbortController()).signal),
  isAbort: (e) => e instanceof DOMException && e.name === 'AbortError',
});

/** CSV 欄位：含逗號 / 引號 / 換行才加引號 */
const csvCell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

function buildCsv(): string {
  const ds = $<HTMLInputElement>('st-name').value.trim() || defaultName(cur.path);
  const lines = [['dataset_name', 'case name', 'upper', 'lower', 'upper_files', 'lower_files', ...FDI.map(String), 'remark', 'ortho'].join(',')];
  for (const r of rows) {
    lines.push(
      [csvCell(r.ds || ds), csvCell(r.name), r.upper ? 1 : 0, r.lower ? 1 : 0, r.upperFiles, r.lowerFiles, ...FDI.map((f) => (r.fdi.has(f) ? 1 : 0)), csvCell(r.remark), r.ortho ? 1 : 0].join(','),
    );
  }
  return lines.join('\n') + '\n';
}

$('st-run').addEventListener('click', async () => {
  const zips = new Set(cur.zips ?? []);
  const cases = cur.dirs.filter((d) => !zips.has(d));
  rows = [];
  if (!cases.length) {
    msg = t().stEmpty;
    render();
    return;
  }
  const gen = ++browseGen; // 統計中切換資料夾就丟棄
  busy = true;
  const bar = $<HTMLProgressElement>('l2-bar');
  bar.hidden = false;
  bar.max = cases.length;
  bar.value = 0;
  const dir = cur.path;
  const out: CaseRow[] = [];
  for (const [i, c] of cases.entries()) {
    if (gen !== browseGen) return;
    msg = t().stRunning(i + 1, cases.length);
    $('l2-msg').textContent = msg;
    let row: CaseRow;
    try {
      // 子資料夾自己已有 stat.csv（是一個統計過的資料集）→ 直接把它的各列併進來，不必重算
      const sub = await loadCsv(join(dir, c)).catch(() => null);
      if (sub) {
        out.push(...sub.map((x) => ({ ...x, ds: x.ds || c })));
        bar.value = i + 1;
        continue;
      }
      const res = await fetch(`/api/stat-case?path=${encodeURIComponent(join(dir, c))}`);
      if (!res.ok) throw new Error(await res.text());
      const j = (await res.json()) as { upper: boolean; lower: boolean; fdi: number[]; remark: string; ortho?: boolean; upper_files?: number; lower_files?: number };
      row = { name: c, upper: j.upper, lower: j.lower, fdi: new Set(j.fdi), remark: j.remark, ortho: !!j.ortho, upperFiles: j.upper_files ?? 0, lowerFiles: j.lower_files ?? 0 };
    } catch (e) {
      row = { name: c, upper: false, lower: false, fdi: new Set(), ortho: false, upperFiles: 0, lowerFiles: 0, remark: e instanceof Error ? e.message : String(e) };
    }
    out.push(row);
    bar.value = i + 1;
  }
  rows = out;
  busy = false;
  bar.hidden = true;
  msg = t().stSummary(rows.length, rows.filter((r) => r.upper).length, rows.filter((r) => r.lower).length, rows.filter((r) => r.remark).length);
  render();
  // 統計完自動存檔；遠端（無權限寫檔）時失敗就略過，仍可用「下載 .csv」
  const summary = msg;
  if (gen === browseGen && (await saveCsv()) === null) msg = `${summary}　${msg}`;
  else msg = summary;
  render();
});

// 下載：在瀏覽器端用目前顯示的資料組 CSV（含 BOM，Excel 才不會亂碼），檔名 stat-{dataset_name}.csv；不經伺服器、遠端也能用
$('st-dl').addEventListener('click', () => {
  const ds = $<HTMLInputElement>('st-name').value.trim() || defaultName(cur.path) || 'dataset';
  const blob = new Blob(['\uFEFF', buildCsv()], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `stat-${ds.replace(/[\\/:*?"<>|]/g, '_')}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});

$('st-tr').addEventListener('click', () => {
  transposed = !transposed;
  try {
    localStorage.setItem('lobj-view-stat-transposed', transposed ? '1' : '0');
  } catch {
    /* 只是記住偏好 */
  }
  render();
});

/** 寫成 <資料夾>/stat.csv；回傳錯誤訊息（成功為 null） */
async function saveCsv(): Promise<string | null> {
  try {
    const res = await fetch('/api/stat-save', {
      method: 'POST',
      headers: { 'X-Lobj-Requested': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: cur.path, csv: buildCsv() }),
    });
    if (!res.ok) throw new Error(await res.text());
    msg = t().stSaved(((await res.json()) as { path: string }).path);
    hasCsv = true;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

$('l2-go').addEventListener('click', () => void browse($<HTMLInputElement>('l2-path').value.trim()));
$('l2-path').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') void browse($<HTMLInputElement>('l2-path').value.trim());
});
$('l2-up').addEventListener('click', () => cur.parent && void browse(cur.up ?? ''));

const helpDlg = $('help-dlg') as HTMLDialogElement;
const fillHelp = () => {
  $('help-title').textContent = t().stHelpTitle;
  $('help-body').innerHTML = t().stHelpBody;
};
fillHelp();
onLangChange(fillHelp);
$('st-help').addEventListener('click', () => helpDlg.showModal());
$('help-close').addEventListener('click', () => helpDlg.close());
helpDlg.addEventListener('click', (e) => e.target === helpDlg && helpDlg.close()); // 點視窗外的灰幕也關閉

onLangChange(render);
void browse(new URLSearchParams(location.search).get('path') ?? currentDir());
