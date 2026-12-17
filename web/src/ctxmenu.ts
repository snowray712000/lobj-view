// 長按（觸控 / 滑鼠按住）跳出功能選單：平板沒有右鍵，所以用長按；右鍵 / contextmenu 事件也一併接成同一個選單（順便擋掉瀏覽器內建選單）。
// 「複製完整路徑」；檔案（非資料夾）且呼叫端給了 onDeleted 時另有「刪除檔案」；新增功能就在 buildItems 加一項。
import { t } from './i18n';
import { fullPath } from './lobj';

const LONG_MS = 500;
const MOVE_PX = 8;


async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 非 https / localhost（例如區網 http）沒有 clipboard API，退回舊做法
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

let toastEl: HTMLElement | null = null;
let toastTimer = 0;
function toast(msg: string): void {
  toastEl ??= Object.assign(document.createElement('div'), { className: 'ctx-toast' });
  toastEl.textContent = msg;
  document.body.appendChild(toastEl);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl?.remove(), 2000);
}

let menuEl: HTMLElement | null = null;
let offs: (() => void)[] = [];
export function closeMenu(): void {
  menuEl?.remove();
  menuEl = null;
  for (const f of offs) f();
  offs = [];
}

function showMenu(x: number, y: number, getPath: () => string, isDir: boolean, onDeleted?: () => void): void {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'ctx-menu';
  const items: [string, () => void][] = [
    [
      t().ctxCopyPath,
      async () => {
        let p = fullPath(getPath());
        if (isDir && !p.endsWith('/')) p += '/'; // 資料夾結尾加 /，一眼看出是資料夾（zip 是檔案，不加）
        toast((await copyText(p)) ? t().ctxCopied(p) : t().ctxCopyFail);
      },
    ],
  ];
  if (!isDir && onDeleted) {
    items.push([
      t().ctxDelete,
      async () => {
        const p = getPath();
        if (!confirm(t().ctxDeleteConfirm(p))) return;
        try {
          const r = await fetch('/api/file-delete', {
            method: 'POST',
            headers: { 'X-Lobj-Requested': '1', 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: p }),
          });
          if (!r.ok) throw new Error(await r.text());
          toast(t().ctxDeleted(p));
          onDeleted();
        } catch (e) {
          toast(t().ctxDeleteFail(e instanceof Error ? e.message : String(e)));
        }
      },
    ]);
  }
  showItemsMenu(x, y, items);
}

/** 顯示一個只有指定項目的選單（複選時用）。 */
export function showItemsMenu(x: number, y: number, items: [string, () => void][]): void {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'ctx-menu';
  for (const [label, fn] of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => {
      closeMenu();
      void fn();
    });
    m.appendChild(b);
  }
  document.body.appendChild(m);
  const r = m.getBoundingClientRect();
  m.style.left = `${Math.max(4, Math.min(x, innerWidth - r.width - 4))}px`;
  m.style.top = `${Math.max(4, Math.min(y, innerHeight - r.height - 4))}px`;
  menuEl = m;
  const away = (e: Event) => {
    if (!m.contains(e.target as Node)) closeMenu();
  };
  const key = (e: KeyboardEvent) => e.key === 'Escape' && closeMenu();
  // 放開長按的那一下不能立刻關掉選單，所以晚一點才掛 pointerdown
  const tm = window.setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  document.addEventListener('keydown', key);
  window.addEventListener('scroll', closeMenu, true);
  window.addEventListener('resize', closeMenu);
  offs = [
    () => clearTimeout(tm),
    () => document.removeEventListener('pointerdown', away, true),
    () => document.removeEventListener('keydown', key),
    () => window.removeEventListener('scroll', closeMenu, true),
    () => window.removeEventListener('resize', closeMenu),
  ];
}

/** 讓元素支援長按選單。`getPath` 回傳該項目的完整路徑；回傳空字串表示這個項目不要選單。 */
export function attachLongPress(el: HTMLElement, getPath: () => string, isDir = false, onDeleted?: () => void): void {
  let timer = 0;
  let sx = 0;
  let sy = 0;
  let fired = false;
  const cancel = () => clearTimeout(timer);
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    fired = false;
    sx = e.clientX;
    sy = e.clientY;
    cancel();
    timer = window.setTimeout(() => {
      if (!getPath()) return;
      fired = true;
      showMenu(sx, sy, getPath, isDir, onDeleted);
    }, LONG_MS);
  });
  el.addEventListener('pointermove', (e) => {
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > MOVE_PX) cancel();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'dragstart']) el.addEventListener(ev, cancel);
  // 長按結束後瀏覽器會補一個 click：吃掉，免得選取 / 進入資料夾
  el.addEventListener(
    'click',
    (e) => {
      if (fired) {
        fired = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault(); // 觸控長按會觸發 contextmenu；右鍵也走同一個選單
    cancel();
    const p = getPath();
    if (p) showMenu(e.clientX, e.clientY, getPath, isDir, onDeleted);
  });
}
