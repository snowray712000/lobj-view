// 整理頁雙擊預覽：.md 排版顯示、.txt / .json 純文字、.csv / .xlsx 表格（xlsx 多個工作表時先選）。
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { t } from './i18n';

export const isPreviewable = (name: string) => /\.(md|markdown|txt|json|csv|xlsx)$/i.test(name);

const MAX_ROWS = 2000;
const MAX_COLS = 200;

const byId = (id: string) => document.getElementById(id)!;
const dlg = byId('pv-dlg') as HTMLDialogElement;
const title = byId('pv-title');
const sheetsEl = byId('pv-sheets');
const noteEl = byId('pv-note');
const body = byId('pv-body');
let ctl: AbortController | null = null;

// 連結開在新分頁，不要把整理頁換掉
DOMPurify.addHook('afterSanitizeAttributes', (n) => {
  if (n.tagName === 'A' && n.hasAttribute('href')) {
    n.setAttribute('target', '_blank');
    n.setAttribute('rel', 'noopener noreferrer');
  }
});

/** 先當 UTF-8；有 UTF-16 BOM 就照 BOM；不是合法 UTF-8 則當 Big5（舊的中文 Windows 檔案）。 */
function decode(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('big5').decode(buf);
  }
}

/** RFC 4180：引號內可有逗號、換行，兩個引號代表一個。只收前 MAX_ROWS 列，另回傳總列數。 */
function parseCsv(s: string): { rows: string[][]; total: number } {
  const rows: string[][] = [];
  let total = 0;
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (total++ < MAX_ROWS) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') cell += s[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) endRow();
  return { rows, total };
}

/** 欄號：0 → A、26 → AA */
function colName(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** 表格（欄號、列號固定在上方與左側）。儲存格一律用 textContent。 */
function showTable(rows: string[][], totalRows: number, totalCols: number, row0 = 0, col0 = 0): void {
  const cols = Math.min(MAX_COLS, rows.reduce((m, r) => Math.max(m, r.length), 0));
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  head.append(document.createElement('th'));
  for (let c = 0; c < cols; c++) head.append(Object.assign(document.createElement('th'), { textContent: colName(col0 + c) }));
  const tb = table.createTBody();
  rows.forEach((r, i) => {
    const tr = tb.insertRow();
    tr.append(Object.assign(document.createElement('th'), { textContent: String(row0 + i + 1) }));
    for (let c = 0; c < cols; c++) tr.insertCell().textContent = r[c] ?? '';
  });
  body.className = 'table';
  body.replaceChildren(table);
  if (totalRows > rows.length || totalCols > cols) {
    noteEl.textContent = t().pvCut(rows.length, totalRows, cols, totalCols);
    noteEl.hidden = false;
  }
}

async function showText(name: string, text: string): Promise<void> {
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  if (ext === 'csv') {
    const { rows, total } = parseCsv(text.replace(/^\uFEFF/, ''));
    showTable(rows, total, rows.reduce((m, r) => Math.max(m, r.length), 0));
  } else if (ext === 'md' || ext === 'markdown') {
    body.className = 'md';
    // 檔案內容不可信，一定要清過（本頁的 API 可以刪檔）；也不讓它帶樣式、表單或撞到頁面的 id / class
    body.innerHTML = DOMPurify.sanitize(await marked.parse(text), { FORBID_TAGS: ['style', 'form'], FORBID_ATTR: ['style', 'id', 'class'] });
  } else {
    // 只有一行的 JSON 才重新排版；已經分行的照原樣（重排可能改變很大的數字）
    if (ext === 'json' && !text.trim().includes('\n')) {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* 不是合法 JSON 就照原樣 */
      }
    }
    body.className = 'text';
    body.replaceChildren(Object.assign(document.createElement('pre'), { textContent: text }));
  }
}

interface SheetData {
  sheets: string[];
  sheet?: string;
  row0: number;
  col0: number;
  rows: string[][];
  total_rows: number;
  total_cols: number;
}

/** 開始讀取（取消上一個），失敗時顯示在內容區。 */
async function load(url: string, show: (r: Response) => Promise<void>): Promise<void> {
  ctl?.abort();
  const mine = (ctl = new AbortController());
  noteEl.hidden = true;
  body.className = '';
  body.textContent = '…';
  try {
    const r = await fetch(url, { signal: mine.signal });
    if (!r.ok) throw new Error(await r.text());
    await show(r);
    body.scrollTo(0, 0);
  } catch (e) {
    if (!mine.signal.aborted) body.textContent = t().failed(e instanceof Error ? e.message : String(e));
  }
}

function loadSheet(path: string, sheet?: string): Promise<void> {
  const q = `path=${encodeURIComponent(path)}${sheet === undefined ? '' : `&sheet=${encodeURIComponent(sheet)}`}`;
  return load(`/api/sheet?${q}`, async (r) => {
    const d = (await r.json()) as SheetData;
    sheetsEl.hidden = d.sheets.length < 2;
    sheetsEl.replaceChildren(
      ...d.sheets.map((s) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: s });
        b.setAttribute('aria-pressed', String(s === d.sheet));
        b.addEventListener('click', () => void loadSheet(path, s));
        return b;
      }),
    );
    if (d.sheet === undefined) body.textContent = t().pvPickSheet;
    else showTable(d.rows, d.total_rows, d.total_cols, d.row0, d.col0);
  });
}

export function openPreview(path: string): void {
  const name = path.split('/').pop()!;
  title.textContent = name;
  sheetsEl.hidden = true;
  sheetsEl.replaceChildren();
  if (!dlg.open) dlg.showModal();
  if (/\.xlsx$/i.test(name)) void loadSheet(path);
  else void load(`/api/text?path=${encodeURIComponent(path)}`, async (r) => showText(name, decode(await r.arrayBuffer())));
}

byId('pv-close').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', (e) => e.target === dlg && dlg.close()); // 點視窗外的灰幕也關閉
dlg.addEventListener('close', () => {
  ctl?.abort();
  body.replaceChildren(); // 大表格不留在頁面上
});
