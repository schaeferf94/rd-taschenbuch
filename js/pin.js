// PIN-Sperre. Die PIN wird nur als PBKDF2-Hash gespeichert.
// Hinweis: Das ist eine Sichtsperre, keine Verschlüsselung der Daten im Browser.
import { getSetting, setSetting } from './db.js';

const ITER = 150000;
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hash(pin, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, key, 256);
  return b64(bits);
}

export async function pinConfig() {
  return getSetting('pin', null); // { hash, salt, scope: 'logbuch'|'app', timeoutMin }
}

export async function setPin(pin, scope = 'logbuch', timeoutMin = 5) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const h = await hash(pin, salt);
  await setSetting('pin', { hash: h, salt: b64(salt), scope, timeoutMin });
}

export async function updatePinOptions(opts) {
  const cfg = await pinConfig();
  if (!cfg) return;
  await setSetting('pin', { ...cfg, ...opts });
}

export async function removePin() { await setSetting('pin', null); }

export async function checkPin(pin) {
  const cfg = await pinConfig();
  if (!cfg) return true;
  return (await hash(pin, unb64(cfg.salt))) === cfg.hash;
}

// Sitzungsstatus (nur im Speicher)
let unlockedAt = 0;
let hiddenAt = 0;
export const markUnlocked = () => { unlockedAt = Date.now(); };
export const lockNow = () => { unlockedAt = 0; };

export async function isUnlocked() {
  const cfg = await pinConfig();
  if (!cfg) return true;
  return unlockedAt > 0;
}

document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const cfg = await pinConfig();
  if (!cfg || !hiddenAt) return;
  const minutes = (Date.now() - hiddenAt) / 60000;
  if (minutes >= (cfg.timeoutMin ?? 5)) {
    lockNow();
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
});

// Rendert einen Sperrbildschirm in el, ruft onOk nach richtiger PIN.
export function renderLock(el, onOk, titel = 'Gesperrt', ganzeApp = true) {
  let entry = '';
  const LEN_MIN = 4;
  if (ganzeApp) document.body.classList.add('locked');
  el.innerHTML = `
    <div class="lock">
      <h2>${titel}</h2>
      <p class="hint">PIN eingeben</p>
      <div class="pin-dots" aria-hidden="true"></div>
      <p class="hint" id="pinmsg" role="alert"></p>
      <div class="pinpad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}
        <button type="button" class="ghost" data-a="del" aria-label="Löschen">⌫</button>
        <button type="button" data-n="0">0</button>
        <button type="button" class="ghost" data-a="ok">OK</button>
      </div>
    </div>`;
  const dots = el.querySelector('.pin-dots');
  const msg = el.querySelector('#pinmsg');
  const draw = () => { dots.innerHTML = Array.from({ length: Math.max(LEN_MIN, entry.length) }, (_, i) => `<i class="${i < entry.length ? 'on' : ''}"></i>`).join(''); };
  draw();
  const submit = async () => {
    if (entry.length < LEN_MIN) return;
    if (await checkPin(entry)) {
      markUnlocked();
      document.body.classList.remove('locked');
      cleanup();
      onOk();
    } else {
      msg.textContent = 'Falsche PIN';
      entry = '';
      draw();
    }
  };
  const onClick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.n) { if (entry.length < 8) entry += b.dataset.n; msg.textContent = ''; }
    if (b.dataset.a === 'del') entry = entry.slice(0, -1);
    if (b.dataset.a === 'ok') return submit();
    draw();
  };
  const onKey = (e) => {
    if (/^\d$/.test(e.key) && entry.length < 8) { entry += e.key; draw(); }
    else if (e.key === 'Backspace') { entry = entry.slice(0, -1); draw(); }
    else if (e.key === 'Enter') submit();
  };
  const cleanup = () => { document.removeEventListener('keydown', onKey); };
  el.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', cleanup, { once: true });
}
