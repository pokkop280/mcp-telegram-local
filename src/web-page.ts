/** Local control panel served by web.ts. */
export const PAGE_HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Telegram MCP — панель подключения</title>
<style>
:root {
  color-scheme: dark;
  --background: #191a18;
  --panel: #20211f;
  --text: #f0eee8;
  --secondary: #b6b5aa;
  --subtle: #929186;
  --line: #373831;
  --soft: #292a25;
  --field: #1a1b18;
  --accent: #c9e6c1;
  --accent-ink: #1a3020;
  --success: #a7ce98;
  --error: #edaaa2;
  --codex: #d3cbef;
  --codex-bg: #333042;
  --claude: #e8b99f;
  --claude-bg: #3a2f28;
  font: 15px/1.5 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
}
@media (prefers-color-scheme: light) {
  :root {
    color-scheme: light;
    --background: #f7f6f1;
    --panel: #fffefa;
    --text: #272921;
    --secondary: #54584b;
    --subtle: #666959;
    --line: #ddded3;
    --soft: #efefe7;
    --field: #f8f7f2;
    --accent: #2e593c;
    --accent-ink: #fffefa;
    --success: #386547;
    --error: #a33e33;
    --codex: #564674;
    --codex-bg: #eae5f3;
    --claude: #8d5034;
    --claude-bg: #f4e8df;
  }
}
* { box-sizing: border-box }
body { margin: 0; min-width: 290px; min-height: 100vh; background: var(--background); color: var(--text) }
h1, h2, h3, p { margin: 0 }
button, input { font: inherit }
button, summary { cursor: pointer }
a { color: var(--text); text-decoration-color: var(--subtle); text-underline-offset: .22em }
button:focus-visible, input:focus-visible, a:focus-visible, summary:focus-visible {
  outline: 2px solid var(--success);
  outline-offset: 3px;
}
.topbar { border-bottom: 1px solid var(--line) }
.topinner, .wrap { width: min(100% - 88px, 840px); margin-inline: auto }
.topinner { min-height: 62px; display: flex; align-items: center }
.brand { display: flex; align-items: center; gap: 9px; font-size: 15px; font-weight: 650; letter-spacing: -.025em }
.logo { width: 23px; height: 23px; display: block }
.wrap { padding: 48px 0 42px }
.page-heading { padding-bottom: 25px; border-bottom: 1px solid var(--line); margin-bottom: 28px }
h1 { font-size: clamp(32px, 5.2vw, 46px); line-height: 1.06; letter-spacing: -.055em; font-weight: 650 }
.settings-group { display: grid; grid-template-columns: minmax(100px, 138px) minmax(0, 1fr); gap: 21px; margin-bottom: 27px }
.settings-group h2 { font-size: 15px; font-weight: 650; padding-top: 15px; letter-spacing: -.015em }
.sheet { min-width: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 12px }
.account-sheet { position: relative }
.account { min-height: 72px; display: flex; align-items: center; gap: 12px; padding: 14px 16px; overflow-wrap: anywhere }
.account-sheet:has(details:not([hidden])) .account { padding-right: 127px }
.avatar, .client-icon {
  display: grid; place-items: center; width: 36px; height: 36px; border-radius: 8px; flex: none;
  background: var(--soft); color: var(--text); font-weight: 650;
}
.account strong, .client h3 { display: block; font-size: 15px; line-height: 1.3; font-weight: 650; letter-spacing: -.015em }
.account small, .state { display: block; font-size: 13px; line-height: 1.35; color: var(--secondary); margin-top: 3px }
.account small { display: flex; align-items: center; gap: 6px }
.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--success); flex: none }
.state[data-state="ready"] { color: var(--success) }
.client { padding: 14px 16px; min-width: 0 }
.client + .client { border-top: 1px solid var(--line) }
.client-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 43px }
.client-head { display: flex; align-items: center; gap: 12px; min-width: 0 }
.codex-icon { background: var(--codex-bg); color: var(--codex); font: 650 16px/1 ui-monospace, Consolas, monospace }
.claude-icon { background: var(--claude-bg); color: var(--claude); font-size: 22px }
.actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap }
.client .actions { justify-content: flex-end; flex: 0 1 auto }
.button, .control {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 33px; border-radius: 6px;
  border: 1px solid transparent; padding: 5px 10px; white-space: nowrap; font-size: 13px; font-weight: 600;
}
.button { background: var(--accent); color: var(--accent-ink) }
.button:hover:not(:disabled) { filter: brightness(.92) }
.button:disabled { opacity: .55; cursor: default }
.secondary, .control { background: transparent; color: var(--text); border-color: var(--line) }
.secondary:hover, .control:hover { background: var(--soft); filter: none }
.control .chevron { font-size: 12px; line-height: 1; color: var(--secondary) }
.control[aria-expanded="true"] .chevron, details[open] > summary .chevron { transform: rotate(180deg) }
.manual, .account-actions { border-top: 1px solid var(--line); margin-top: 13px; padding-top: 12px }
.command { margin: 0 0 9px; max-width: 100%; overflow: auto; background: var(--field); border: 1px solid var(--line);
  padding: 9px 10px; border-radius: 6px; font: 12px/1.55 ui-monospace, Consolas, monospace }
.outcome { font-size: 13px; color: var(--secondary); margin: 9px 0 0; overflow-wrap: anywhere }
.outcome:empty { display: none }
.outcome[data-error="true"], .danger { color: var(--error) }
.outcome[data-error="false"] { color: var(--success) }
.account-settings summary { position: absolute; list-style: none; right: 16px; top: 19px }
.account-settings summary::-webkit-details-marker { display: none }
.account-actions { margin-top: 0; padding: 12px 16px 14px }
.auth { padding: 16px; border-top: 1px solid var(--line) }
.auth h2 { font-size: 16px; padding-top: 0; margin-bottom: 5px }
.hint { color: var(--secondary); font-size: 14px; margin: 0 0 13px }
.field { display: grid; gap: 5px; margin: 0 0 12px }
.field label { font-size: 13px; font-weight: 650 }
input { width: 100%; background: var(--field); border: 1px solid var(--line); border-radius: 7px; color: var(--text); padding: 8px 10px }
.auth form .button { margin-top: 3px }
.tabs { display: flex; gap: 5px; background: var(--field); border: 1px solid var(--line); padding: 4px; border-radius: 7px; margin: 12px 0 }
.tabs button { flex: 1; background: transparent; color: var(--secondary); border: 1px solid transparent; border-radius: 5px; padding: 6px 8px }
.tabs button[aria-pressed="true"] { background: var(--soft); border-color: var(--line); color: var(--text) }
.qr { width: min(100%, 220px); aspect-ratio: 1; display: block; margin: 10px auto 13px; padding: 9px; background: #fff; border-radius: 8px }
.center { text-align: center }
.foot { margin-top: 3px; margin-left: 159px; font-size: 12px; color: var(--subtle) }
[hidden] { display: none !important }
@media (max-width: 610px) {
  .topinner, .wrap { width: calc(100% - 40px) }
  .wrap { padding-top: 36px }
  .settings-group { grid-template-columns: minmax(0, 1fr); gap: 9px; margin-bottom: 23px }
  .settings-group h2 { padding-top: 0 }
  .page-heading { margin-bottom: 21px; padding-bottom: 19px }
  .foot { margin-left: 0 }
}
@media (max-width: 340px) {
  .topinner, .wrap { width: calc(100% - 28px) }
  .client { padding-inline: 12px }
  .client-row, .client-head { gap: 8px }
}
</style>
</head>
<body>
<header class="topbar"><div class="topinner">
  <div class="brand">
    <svg class="logo" viewBox="0 0 240 240" aria-hidden="true">
      <circle cx="120" cy="120" r="120" fill="#229ED9"/>
      <path fill="#fff" d="M54 118l116-45c5-2 10 1 8 9l-20 93c-1 6-5 7-10 4l-27-20-13 13c-2 2-3 6-3 3l2-29 52-47c2-2 0-3-3-1l-64 40-28-9c-6-2-6-6 1-9z"/>
    </svg>
    Telegram MCP
  </div>
</div></header>
<main class="wrap">
  <header class="page-heading"><h1>Подключения</h1></header>
  <section class="settings-group" aria-labelledby="account-title">
    <h2 id="account-title">Аккаунт</h2>
    <div class="sheet account-sheet">
      <div id="account-status" class="account" role="status">Проверяю сессию Telegram…</div>
      <section id="auth" class="auth" hidden></section>
      <details id="account-settings" class="account-settings" hidden>
        <summary class="control">Управление <span class="chevron" aria-hidden="true">⌄</span></summary>
        <div class="account-actions">
          <div class="actions">
            <button id="logout" type="button" class="button secondary danger">Выйти из Telegram</button>
            <button id="delete-keys" type="button" class="button secondary danger">Удалить API-ключи</button>
          </div>
          <p id="account-error" class="outcome" role="status" data-error="true"></p>
        </div>
      </details>
    </div>
  </section>
  <section class="settings-group" aria-labelledby="clients-title">
    <h2 id="clients-title">Клиенты</h2>
    <div class="sheet">
      <article class="client" data-client="codex">
        <div class="client-row">
          <div class="client-head"><span class="client-icon codex-icon" aria-hidden="true">&gt;_</span>
            <div><h3>Codex</h3><span class="state" role="status">Проверяю настройки…</span></div></div>
          <div class="actions">
            <button type="button" class="button connect" aria-label="Подключить Codex" hidden>Подключить</button>
            <button type="button" class="control manual-toggle" aria-expanded="false" aria-controls="codex-command"
              aria-label="Команда для Codex">Команда <span class="chevron" aria-hidden="true">⌄</span></button>
          </div>
        </div>
        <p class="outcome" role="status"></p>
        <div class="manual" id="codex-command" hidden>
          <pre class="command"></pre><button type="button" class="button secondary copy">Скопировать команду</button>
        </div>
      </article>
      <article class="client" data-client="claude">
        <div class="client-row">
          <div class="client-head"><span class="client-icon claude-icon" aria-hidden="true">✷</span>
            <div><h3>Claude Code</h3><span class="state" role="status">Проверяю настройки…</span></div></div>
          <div class="actions">
            <button type="button" class="button connect" aria-label="Подключить Claude Code" hidden>Подключить</button>
            <button type="button" class="control manual-toggle" aria-expanded="false" aria-controls="claude-command"
              aria-label="Команда для Claude Code">Команда <span class="chevron" aria-hidden="true">⌄</span></button>
          </div>
        </div>
        <p class="outcome" role="status"></p>
        <div class="manual" id="claude-command" hidden>
          <pre class="command"></pre><button type="button" class="button secondary copy">Скопировать команду</button>
        </div>
      </article>
    </div>
  </section>
  <footer class="foot">Сессия и API-ключи хранятся на этом компьютере.</footer>
</main>
<script>
'use strict';
const byId = (id) => document.getElementById(id);
const auth = byId('auth');
const accountStatus = byId('account-status');
let hasConfig = false;
let authorized = false;
let method = 'qr';
let loginSequence = 0;
let loginKey = '';
let pollTimer;
let switchQueue = Promise.resolve();

async function api(url, data) {
  const options = data === undefined ? {} : {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  };
  const response = await fetch(url, options);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'Панель временно недоступна.');
  return payload;
}

function safe(message) {
  return String(message || '').replace(/[&<>"]/g, (character) => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'
  })[character]);
}

async function busy(button, label, action, onError) {
  const previous = button.textContent;
  button.textContent = label;
  button.disabled = true;
  try { await action(); } catch (error) { onError(error.message); }
  finally { if (button.textContent === label) { button.textContent = previous; button.disabled = false; } }
}

function notice(node, text, failed) {
  node.textContent = text;
  node.dataset.error = String(failed);
}

const clients = Array.from(document.querySelectorAll('[data-client]')).map((card) => ({
  key:card.dataset.client, button:card.querySelector('.connect'),
  state:card.querySelector('.state'), command:card.querySelector('.command'), outcome:card.querySelector('.outcome'),
  manual:card.querySelector('.manual'), toggle:card.querySelector('.manual-toggle'), copy:card.querySelector('.copy'), current:null
}));
const statusLabels = {
  ready:'Подключён', unregistered:'Доступен для подключения', different:'Используется другая конфигурация',
  missing:'CLI не найден', unavailable:'Настройки недоступны'
};

function syncButton(client) {
  client.button.hidden = client.current !== 'unregistered';
  client.button.disabled = !authorized || client.button.hidden;
}

function showCommand(client, open) {
  client.manual.hidden = !open;
  client.toggle.setAttribute('aria-expanded', String(open));
}

async function readClient(client) {
  const payload = await api('/api/clients/' + client.key);
  client.current = payload.state;
  client.state.textContent = statusLabels[payload.state] || statusLabels.unavailable;
  client.state.dataset.state = payload.state;
  client.command.textContent = payload.command || '';
  syncButton(client);
}

for (const client of clients) {
  client.toggle.addEventListener('click', () => showCommand(client, client.manual.hidden));
  client.button.addEventListener('click', () => busy(client.button, 'Подключаю…', async () => {
    const result = await api('/api/clients/' + client.key, {});
    await readClient(client);
    notice(client.outcome, result.message, !result.ok);
    if (!result.ok) showCommand(client, true);
  }, (error) => notice(client.outcome, error, true)));
  client.copy.addEventListener('click', async () => {
    const command = client.command.textContent;
    if (!command) return;
    try {
      await navigator.clipboard.writeText(command);
      client.copy.textContent = 'Скопировано';
      setTimeout(() => { client.copy.textContent = 'Скопировать команду'; }, 1400);
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(client.command);
      selection.removeAllRanges();
      selection.addRange(range);
      notice(client.outcome, 'Команда выделена. Нажми Ctrl+C, чтобы скопировать.', false);
    }
  });
  readClient(client).catch((error) => {
    client.state.textContent = statusLabels.unavailable;
    notice(client.outcome, error.message, true);
  });
}

function stopPoll() { clearTimeout(pollTimer); }
function resetLogin() { stopPoll(); loginKey = ''; return ++loginSequence; }

async function init() {
  const sequence = resetLogin();
  accountStatus.textContent = 'Проверяю сессию Telegram…';
  try {
    const status = await api('/api/status');
    if (sequence !== loginSequence) return;
    hasConfig = status.hasConfig;
    authorized = status.authorized;
    byId('account-settings').hidden = !hasConfig;
    byId('logout').hidden = !authorized;
    auth.hidden = authorized;
    clients.forEach(syncButton);
    if (authorized) {
      const account = status.me || {};
      const label = account.username ? '@' + account.username :
        [account.first_name, account.last_name].filter(Boolean).join(' ') || 'Telegram';
      const initial = Array.from(label.replace(/^@/, ''))[0] || 'T';
      accountStatus.innerHTML = '<span class="avatar" aria-hidden="true">' + safe(initial.toUpperCase()) +
        '</span><span><strong>' + safe(label) + '</strong><small><span class="dot"></span>Сессия активна</small></span>';
    } else {
      accountStatus.textContent = hasConfig ? 'Войди в Telegram для подключения' : 'Нужны API-ключи Telegram';
      if (hasConfig) renderLogin();
      else renderKeys();
    }
  } catch (error) {
    accountStatus.textContent = error.message;
  }
}

function watchForm(form, label, action) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    const status = form.querySelector('.outcome');
    notice(status, '', false);
    void busy(button, label, action, (error) => notice(status, error, true));
  });
}

function renderKeys() {
  auth.innerHTML = '<h2>Ключи Telegram API</h2><p class="hint">Создай приложение на ' +
    '<a href="https://my.telegram.org/" target="_blank" rel="noreferrer">my.telegram.org</a> в разделе API development tools.</p>' +
    '<form id="keys-form"><div class="field"><label for="api-id">API ID</label>' +
    '<input required id="api-id" inputmode="numeric" pattern="[0-9]+" autocomplete="off"></div>' +
    '<div class="field"><label for="api-hash">API Hash</label>' +
    '<input required id="api-hash" type="password" minlength="8" autocomplete="off"></div>' +
    '<button type="submit" class="button">Сохранить и продолжить</button><p class="outcome" role="status"></p></form>';
  watchForm(byId('keys-form'), 'Сохраняю…', async () => {
    const result = await api('/api/config', {apiId:Number(byId('api-id').value), apiHash:byId('api-hash').value.trim()});
    if (result.error) throw new Error(result.error);
    await init();
  });
}

function renderLogin() {
  auth.innerHTML = '<h2>Вход в Telegram</h2><div class="tabs" aria-label="Способ входа">' +
    '<button type="button" id="qr-tab">QR-код</button><button type="button" id="phone-tab">Номер телефона</button></div>' +
    '<div id="login-body"></div>';
  byId('qr-tab').onclick = () => selectMethod('qr');
  byId('phone-tab').onclick = () => selectMethod('phone');
  selectMethod('qr');
}

function selectMethod(next) {
  const sequence = resetLogin();
  method = next;
  byId('qr-tab').setAttribute('aria-pressed', String(method === 'qr'));
  byId('phone-tab').setAttribute('aria-pressed', String(method === 'phone'));
  byId('login-body').textContent = method === 'qr' ? 'Готовлю QR-код…' : '';
  if (method === 'phone') showInput('phone', sequence);
  switchQueue = switchQueue.catch(() => {}).then(async () => {
    if (sequence !== loginSequence) return;
    await api('/api/login/cancel', {});
    if (sequence !== loginSequence || next === 'phone') return;
    const qr = api('/api/login/qr', {});
    qr.then((state) => {
      if (sequence !== loginSequence) return;
      showLoginState(state, sequence);
      startPolling(sequence);
    }).catch((error) => showLoginState({step:'error', error:error.message}, sequence));
  }).catch((error) => showLoginState({step:'error', error:error.message}, sequence));
}

function startPolling(sequence) {
  stopPoll();
  if (sequence !== loginSequence) return;
  pollTimer = setTimeout(async () => {
    try {
      showLoginState(await api('/api/login/state'), sequence);
      if (loginKey.split('|')[0] !== 'error') startPolling(sequence);
    } catch (error) {
      showLoginState({step:'error', error:error.message}, sequence);
    }
  }, 1600);
}

const inputs = {
  phone:{label:'Номер телефона с кодом страны', type:'tel', mode:'tel', autocomplete:'tel', button:'Отправить код', waiting:'Отправляю…'},
  code:{label:'Код из Telegram', type:'text', mode:'numeric', autocomplete:'one-time-code', button:'Подтвердить код', waiting:'Проверяю…'},
  password:{label:'Пароль двухэтапной проверки', type:'password', mode:'text', autocomplete:'current-password', button:'Войти', waiting:'Вхожу…'}
};
function showInput(step, sequence, error) {
  const props = inputs[step];
  const body = byId('login-body');
  body.innerHTML = '<form id="login-form"><div class="field"><label for="login-input">' + props.label +
    '</label><input id="login-input" name="' + step + '" required type="' + props.type + '" inputmode="' + props.mode +
    '" autocomplete="' + props.autocomplete + '"></div><button type="submit" class="button">' + props.button +
    '</button><p class="outcome" role="status"></p></form>';
  const form = byId('login-form');
  const input = byId('login-input');
  if (error) notice(form.querySelector('.outcome'), error, true);
  input.focus();
  watchForm(form, props.waiting, async () => {
    await switchQueue;
    if (sequence !== loginSequence) return;
    stopPoll();
    const value = step === 'password' ? input.value : input.value.trim();
    const state = await api('/api/login/' + step, {[step]:value});
    loginKey = '';
    showLoginState(state, sequence);
    if (state.step !== 'error') startPolling(sequence);
  });
}

function showLoginState(state, sequence) {
  if (sequence !== loginSequence || !state.step) return;
  if (state.step === 'done') return void init();
  const key = [state.step, state.qrUrl, state.error].join('|');
  if (key === loginKey) return;
  loginKey = key;
  if (state.step === 'qr') {
    byId('login-body').innerHTML = '<img id="login-qr" class="qr" alt="QR-код входа в Telegram">' +
      '<p class="hint center">В Telegram открой Настройки → Устройства → Подключить устройство.</p>';
    byId('login-qr').src = 'data:image/svg+xml,' + encodeURIComponent(state.qrSvg);
  } else if (state.step === 'code' || state.step === 'password') {
    showInput(state.step, sequence, state.error);
  } else if (state.step === 'error') {
    stopPoll();
    byId('login-body').innerHTML = '<p class="outcome" data-error="true" role="alert">' +
      safe(state.error || 'Не удалось войти.') + '</p><button id="login-retry" type="button" class="button secondary">Попробовать снова</button>';
    byId('login-retry').onclick = () => selectMethod(method);
  }
}

function accountAction(button, path, text) {
  if (!window.confirm(text)) return;
  void busy(button, 'Выполняю…', async () => {
    await api(path, {});
    await init();
  }, (error) => notice(byId('account-error'), error, true));
}
byId('logout').onclick = (event) => accountAction(event.currentTarget, '/api/logout', 'Выйти из локальной сессии Telegram?');
byId('delete-keys').onclick = (event) => accountAction(event.currentTarget, '/api/config/delete', 'Удалить сохранённые API-ключи и завершить локальную сессию?');
void init();
</script>
</body>
</html>`;
