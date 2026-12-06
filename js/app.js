// Einstieg: Router, Service Worker, PIN-Sperre.
import { requestPersist, getSetting, setSetting } from './db.js';
import { isUnlocked, pinConfig, renderLock } from './pin.js';
import * as suche from './views/suche.js';
import * as bibliothek from './views/bibliothek.js';
import * as medikamente from './views/medikamente.js';
import * as logbuch from './views/logbuch.js';
import * as mehr from './views/mehr.js';
import * as rechner from './views/rechner.js';

const view = document.getElementById('view');

// [Muster, Tab, Render-Funktion]
const ROUTES = [
  [/^\/suche$/, 'suche', suche.render],
  [/^\/bibliothek$/, 'bibliothek', bibliothek.renderList],
  [/^\/bibliothek\/neu$/, 'bibliothek', bibliothek.renderEdit],
  [/^\/dok\/([^/]+)\/bearbeiten$/, 'bibliothek', bibliothek.renderEdit],
  [/^\/dok\/([^/]+)$/, 'bibliothek', bibliothek.renderDetail],
  [/^\/medikamente$/, 'medikamente', medikamente.renderList],
  [/^\/med\/([^/]+)$/, 'medikamente', medikamente.renderDetail],
  [/^\/rechner$/, 'medikamente', rechner.render],
  [/^\/rechner\/([^/]+)$/, 'medikamente', rechner.render],
  [/^\/logbuch$/, 'logbuch', logbuch.renderList],
  [/^\/logbuch\/neu$/, 'logbuch', logbuch.renderEdit],
  [/^\/logbuch\/auswertung$/, 'logbuch', logbuch.renderAuswertung],
  [/^\/logbuch\/([^/]+)$/, 'logbuch', logbuch.renderEdit],
  [/^\/mehr$/, 'mehr', mehr.render],
  [/^\/mehr\/(pakete|sicherung|pin|info|bald)$/, 'mehr', mehr.renderSub]
];

export function go(path) { location.hash = '#' + path; }

let renderToken = 0;
async function route() {
  const token = ++renderToken;
  const path = decodeURIComponent(location.hash.slice(1)) || '/suche';
  let match = null;
  for (const [re, tab, fn] of ROUTES) {
    const m = path.match(re);
    if (m) { match = { tab, fn, params: m.slice(1) }; break; }
  }
  if (!match) { go('/suche'); return; }
  document.querySelectorAll('.tabbar a').forEach((a) => {
    if (a.dataset.tab === match.tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });

  const cfg = await pinConfig();
  const needsLock = cfg && (cfg.scope === 'app' || match.tab === 'logbuch') && !(await isUnlocked());
  if (token !== renderToken) return;
  view.innerHTML = '';
  view.onclick = null; view.oninput = null; view.onchange = null; view.onsubmit = null;
  if (needsLock) {
    renderLock(view, () => route(), cfg.scope === 'app' ? 'RD-Taschenbuch gesperrt' : 'Logbuch gesperrt', cfg.scope === 'app');
    return;
  }
  document.body.classList.remove('locked');
  try {
    await match.fn(view, ...match.params);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<h1>Fehler</h1><p class="warn">${String(e.message || e)}</p>`;
  }
  if (token === renderToken) window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);

async function start() {
  if (!location.hash) history.replaceState(null, '', '#/suche');
  await route();
  requestPersist();
  if (!(await getSetting('ersterStart'))) await setSetting('ersterStart', new Date().toISOString());
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      const meldeUpdate = (w) => { window.__updateBereit = w; window.dispatchEvent(new Event('app-update')); zeigeUpdateLeiste(w); };
      if (reg.waiting && navigator.serviceWorker.controller) meldeUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w && w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) meldeUpdate(w);
        });
      });
      // beim Zurückkehren in die App (iPhone: Home-Bildschirm) nach Updates schauen
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      reg.update().catch(() => {});
      // Nur bei einem Update neu laden, nicht beim allerersten Installieren
      const hatteController = !!navigator.serviceWorker.controller;
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatteController && !reloading) { reloading = true; location.reload(); } });
    } catch (e) { console.warn('Service Worker nicht registriert', e); }
  }
}
start();

// Update-Leiste auf jedem Bildschirm
function zeigeUpdateLeiste(w) {
  if (document.getElementById('updLeiste')) return;
  const d = document.createElement('div');
  d.id = 'updLeiste';
  d.setAttribute('role', 'status');
  d.innerHTML = '<span>Neue Version verfügbar</span><button type="button" class="btn primary">Aktualisieren</button>';
  d.querySelector('button').onclick = () => { d.querySelector('button').disabled = true; w.postMessage('skipWaiting'); };
  document.body.appendChild(d);
}
