// 檢視 / 整理頁共用的檔案清單排序：依名稱或最後修改日期，可漸增 / 漸減。
// 設定存在 localStorage，兩頁共用；資料夾（含 zip）永遠排在檔案前面，各自排序。
import type { LobjListing } from './lobj';

export type SortKey = 'name' | 'mtime';
export type SortDir = 'asc' | 'desc';

const KEY = 'lobj-view-sort';

function load(): { key: SortKey; dir: SortDir } {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { key: o.key === 'mtime' ? 'mtime' : 'name', dir: o.dir === 'desc' ? 'desc' : 'asc' };
  } catch {
    return { key: 'name', dir: 'asc' };
  }
}

let state = load();

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* 無痕模式等情況存不了就算了 */
  }
}

/** 回傳排好序的新 listing（不改動傳入的物件）。 */
export function sortListing(l: LobjListing): LobjListing {
  const mt = l.mtimes ?? {};
  const cmpName = (a: string, b: string) => {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  };
  const sign = state.dir === 'asc' ? 1 : -1;
  const cmp = (a: string, b: string) => {
    if (state.key === 'mtime') {
      const d = (mt[a] ?? 0) - (mt[b] ?? 0);
      if (d !== 0) return sign * d;
      return cmpName(a, b); // 日期相同時固定依名稱漸增
    }
    return sign * cmpName(a, b);
  };
  return {
    ...l,
    dirs: [...l.dirs].sort(cmp),
    files: [...l.files].sort((a, b) => cmp(a.name, b.name)),
  };
}

/** 初始化頁面上的 #sort-key（select）與 #sort-dir（按鈕）；變更時呼叫 onChange（通常是重新整理清單）。 */
export function initSortControls(onChange: () => void, tipAsc: () => string, tipDesc: () => string): () => void {
  const keyEl = document.getElementById('sort-key') as HTMLSelectElement | null;
  const dirEl = document.getElementById('sort-dir') as HTMLButtonElement | null;
  const paint = () => {
    if (keyEl) keyEl.value = state.key;
    if (dirEl) {
      dirEl.textContent = state.dir === 'asc' ? '↑' : '↓';
      dirEl.title = state.dir === 'asc' ? tipAsc() : tipDesc();
    }
  };
  keyEl?.addEventListener('change', () => {
    state = { ...state, key: keyEl.value === 'mtime' ? 'mtime' : 'name' };
    save();
    paint();
    onChange();
  });
  dirEl?.addEventListener('click', () => {
    state = { ...state, dir: state.dir === 'asc' ? 'desc' : 'asc' };
    save();
    paint();
    onChange();
  });
  paint();
  return paint; // 切換語言後重畫 tooltip 用
}
