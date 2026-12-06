import { html, raw, DOKTYPEN } from '../util.js';
import { search } from '../search.js';
import { favoriten, aufloesen } from '../merken.js';
import { all, getSetting } from '../db.js';

export function badge(kind, obj) {
  if (kind === 'medikament') return html`<span class="badge b-med">${(obj.name || '?').slice(0, 2)}</span>`;
  if (kind === 'massnahme') return html`<span class="badge b-other">M</span>`;
  const t = DOKTYPEN[obj.typ] || DOKTYPEN.sonstiges;
  return html`<span class="badge ${t.cls}">${t.kurz}</span>`;
}
export function link(kind, id) {
  if (kind === 'medikament') return '#/med/' + encodeURIComponent(id);
  if (kind === 'massnahme') return '#/logbuch/neu';
  return '#/dok/' + encodeURIComponent(id);
}
let PAKNAME = new Map();
const pk = (o) => (o?.paketId && PAKNAME.get(o.paketId) ? ' · ' + PAKNAME.get(o.paketId) : '');
function subtitle(r) {
  if (r.kind === 'dokument') return (DOKTYPEN[r.obj.typ] || DOKTYPEN.sonstiges).label + (r.obj.karte?.text ? ' · Taschenkarte' : '') + pk(r.obj) + (r.obj.stichworte?.length ? ' · ' + r.obj.stichworte.slice(0, 4).join(', ') : '');
  if (r.kind === 'massnahme') return 'Maßnahme · ' + (r.obj.kategorie || '');
  return (r.sub || 'Medikament') + pk(r.obj);
}
export function row(r) {
  return html`<a class="row" href="${link(r.kind, r.id)}">${badge(r.kind, r.obj)}<span class="main"><span class="title">${r.title}</span><span class="sub">${subtitle(r)}</span></span><span class="chev" aria-hidden="true">›</span></a>`;
}

let letzteSuche = '';

export async function render(el) {
  const pakete = await all('pakete');
  PAKNAME = new Map(pakete.map((p) => [p.id, p.name.split(/[:(]/)[0].trim()]));
  const bereich = pakete.find((p) => p.art === 'bereich');
  const paketName = !pakete.length ? 'kein Paket' : bereich ? `${bereich.name.split(' (')[0]}${pakete.length > 1 ? ' + ' + (pakete.length - 1) : ''}` : `${pakete.length} Paket${pakete.length > 1 ? 'e' : ''}`;
  el.innerHTML = html`
    <div class="head"><h1>Suche</h1><span class="pill">${paketName}</span></div>
    <label class="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <span class="visually-hidden">Suchbegriff</span>
      <input id="q" type="search" placeholder="Medikament, Algorithmus, Stichwort" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
    </label>
    <div id="results"></div>`.s;
  const q = el.querySelector('#q');
  const out = el.querySelector('#results');
  q.value = letzteSuche;

  const startseite = async () => {
    const fav = await aufloesen(await favoriten());
    const zul = await aufloesen(await getSetting('zuletzt', []));
    const leer = !pakete.length && !(await all('dokumente')).length;
    out.innerHTML = html`
      ${leer ? html`<div class="card pad"><b>Noch keine Inhalte</b><p class="hint" style="padding:0">Lade das Beispielpaket zum Ausprobieren oder lade eigene Algorithmen und SOPs als PDF hoch.</p><div class="btns"><a class="btn primary" href="#/mehr/pakete">Beispielpaket laden</a><a class="btn" href="#/bibliothek/neu">PDF hochladen</a></div></div>` : ''}
      <div>
        <div class="section-title">Schnellzugriff</div>
        <div class="grid2">
          ${fav.slice(0, 3).map((f) => html`<a class="tile" href="${link(f.kind, f.id)}"><span class="k" style="color:${f.kind === 'medikament' ? 'var(--blue)' : 'var(--red)'}">${f.kind === 'medikament' ? 'Medikament' : (DOKTYPEN[f.obj.typ] || DOKTYPEN.sonstiges).label}</span><span class="t">${f.title}</span></a>`)}
          <a class="tile primary" href="#/logbuch/neu"><span class="k" style="opacity:.9">Logbuch</span><span class="t">+ Einsatz erfassen</span></a>
        </div>
        ${fav.length ? '' : html`<p class="hint" style="margin-top:8px">Tipp: Mit ★ auf einer Karte wird sie hier als Favorit angezeigt.</p>`}
      </div>
      ${zul.length ? html`<div><div class="section-title">Zuletzt geöffnet</div><div class="card list">${zul.map((z) => row({ ...z, sub: '' }))}</div></div>` : ''}
      <p class="hint">Die Suche ignoriert Groß/Klein und Umlaute, findet Wortanfänge, Synonyme, Handelsnamen und Text in hochgeladenen PDFs.</p>`.s;
  };

  const run = async () => {
    letzteSuche = q.value;
    if (!q.value.trim()) return startseite();
    const res = await search(q.value);
    if (q.value !== letzteSuche) return;
    if (!res.length) { out.innerHTML = html`<div class="card"><div class="empty">Nichts gefunden für „${q.value}“.</div></div>`.s; return; }
    const groups = [['dokument', 'Algorithmen & Dokumente'], ['medikament', 'Medikamente'], ['massnahme', 'Maßnahmen']];
    out.innerHTML = groups.map(([k, name]) => {
      const items = res.filter((r) => r.kind === k);
      if (!items.length) return '';
      return html`<div style="margin-bottom:16px"><div class="section-title">${name} · ${items.length}</div><div class="card list">${items.slice(0, 30).map(row)}</div></div>`.s;
    }).join('');
  };
  q.addEventListener('input', run);
  await run();
  if (matchMedia('(min-width: 900px)').matches) q.focus();
}
