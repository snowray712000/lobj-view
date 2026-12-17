// 管理登入：四個頁面共用。在 .topnav 後面加「登入 / 登出」按鈕與登入對話框。
// 登入後的權限等同過去的 --admin；沒登入時原本能做的事照常能做。
// 登入 / 登出後直接重新載入頁面，讓所有依權限決定的內容（按鈕、絕對路徑等）重新取得。

import { getLang, onLangChange } from './i18n';

type S = { login: string; logout: string; title: string; pw: string; cancel: string; ok: string; loggedIn: string; defPw: string; fail: string };
const STR: Record<string, S> = {
  zh: { login: '登入', logout: '登出', title: '管理登入', pw: '管理密碼', cancel: '取消', ok: '登入', loggedIn: '已登入（管理權限）', defPw: '目前仍是預設密碼 admin，請用 ./start.sh 或環境變數 LOBJ_VIEW_ADMIN_PASSWORD 改掉', fail: '登入失敗' },
  en: { login: 'Log in', logout: 'Log out', title: 'Admin login', pw: 'Admin password', cancel: 'Cancel', ok: 'Log in', loggedIn: 'Logged in (admin)', defPw: 'Still using the default password "admin" — change it with ./start.sh or LOBJ_VIEW_ADMIN_PASSWORD', fail: 'Login failed' },
  vi: { login: 'Đăng nhập', logout: 'Đăng xuất', title: 'Đăng nhập quản trị', pw: 'Mật khẩu quản trị', cancel: 'Hủy', ok: 'Đăng nhập', loggedIn: 'Đã đăng nhập (quản trị)', defPw: 'Vẫn đang dùng mật khẩu mặc định "admin" — hãy đổi bằng ./start.sh hoặc LOBJ_VIEW_ADMIN_PASSWORD', fail: 'Đăng nhập thất bại' },
};
const s = (): S => STR[getLang()] ?? STR.zh;

const H = { 'X-Lobj-Requested': '1', 'Content-Type': 'application/json' };

function init(): void {
  const nav = document.querySelector('.topnav');
  if (!nav) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'auth-btn';
  btn.hidden = true;
  btn.style.marginLeft = '0.6em';
  nav.after(btn);

  const dlg = document.createElement('dialog');
  dlg.id = 'login-dialog';
  dlg.innerHTML = `<form method="dialog" id="login-form" style="display:flex;flex-direction:column;gap:.6em;min-width:18em">
    <b id="login-title"></b>
    <input id="login-password" type="password" autocomplete="current-password" required />
    <span id="login-error" style="color:#d33;min-height:1.2em"></span>
    <span style="display:flex;gap:.5em;justify-content:flex-end"><button type="button" id="login-cancel"></button><button type="submit" id="login-submit"></button></span>
  </form>`;
  document.body.append(dlg);
  const $ = <T extends HTMLElement>(id: string) => dlg.querySelector<T>('#' + id)!;
  const pw = $<HTMLInputElement>('login-password');
  const err = $('login-error');

  let loggedIn = false;
  let defaultPw = false;
  const render = () => {
    const x = s();
    btn.textContent = loggedIn ? x.logout : x.login;
    btn.title = loggedIn ? (defaultPw ? x.defPw : x.loggedIn) : '';
    btn.style.color = loggedIn && defaultPw ? '#d90' : '';
    $('login-title').textContent = x.title;
    pw.placeholder = x.pw;
    $('login-cancel').textContent = x.cancel;
    $('login-submit').textContent = x.ok;
  };

  btn.onclick = async () => {
    if (loggedIn) {
      await fetch('/api/logout', { method: 'POST', headers: H });
      location.reload();
    } else {
      pw.value = '';
      err.textContent = '';
      dlg.showModal();
      pw.focus();
    }
  };
  $('login-cancel').onclick = () => dlg.close();
  $<HTMLFormElement>('login-form').onsubmit = async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const r = await fetch('/api/login', { method: 'POST', headers: H, body: JSON.stringify({ password: pw.value }) });
    if (r.ok) {
      location.reload();
    } else {
      err.textContent = (await r.text().catch(() => '')) || s().fail;
    }
  };

  onLangChange(render);
  fetch('/api/auth')
    .then((r) => r.json())
    .then((a: { loggedIn: boolean; defaultPassword: boolean }) => {
      loggedIn = a.loggedIn;
      defaultPw = a.defaultPassword;
      btn.hidden = false;
      render();
    })
    .catch(() => {});
}

init();
