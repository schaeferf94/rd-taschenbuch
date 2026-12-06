import { html, toast } from '../util.js';
import { renderPdf } from '../pdf.js';
import { all, get } from '../db.js';
import { istFavorit, toggleFavorit, merkeGeoeffnet } from '../merken.js';
import { row } from './suche.js';
import { paketInfo, gruppiere } from '../paket.js';

export async function renderList(el) {
  const meds = (await all('medikamente')).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const gruppen = gruppiere(meds, await paketInfo());
  el.innerHTML = html`
    <div class="head"><h1>Medikamente</h1></div>
    ${meds.some((m) => m.rechner?.length) ? html`<a class="btn primary block" href="#/rechner">Dosisrechner</a>` : ''}
    ${meds.length ? gruppen.map((g) => html`<div class="section-title">${g.name}${g.art === 'bereich' ? ' · mein Bereich' : ''}</div>
      <div class="card list">${g.list.map((m) => row({ kind: 'medikament', id: m.id, obj: m, title: m.name, sub: [m.wirkstoff, m.gruppe].filter(Boolean).join(' · ') }))}</div>`)
    : html`<div class="card list"><div class="empty">Noch keine Medikamente. Medikamentenkarten kommen aus einem Inhaltspaket (Mehr › Inhaltspakete).</div></div>`}`.s;
}

let gruppe = 'erw';

export async function renderDetail(el, id) {
  const m = await get('medikamente', id);
  if (!m) { el.innerHTML = '<h1>Nicht gefunden</h1>'; return; }
  merkeGeoeffnet('medikament', id);
  const paket = m.paketId ? await get('pakete', m.paketId) : null;
  let fav = await istFavorit('medikament', id);
  const dos = m.dosierungen || [];
  const hatKind = dos.some((d) => d.gruppe === 'kind');
  if (!hatKind) gruppe = 'erw';

  let zeigeOrig = false;
  const draw = () => {
    const rows = dos.filter((d) => (d.gruppe || 'erw') === gruppe);
    el.innerHTML = html`
      <div class="head"><a class="back" href="#/medikamente">‹ Medikamente</a>
        <button type="button" class="back" id="fav">${fav ? '★ Favorit' : '☆ Favorit'}</button></div>
      <div style="display:flex;flex-direction:column;gap:2px">
        <h1 style="font-size:32px">${m.name}</h1>
        <div class="hint" style="padding:0;color:var(--text2)">${[m.wirkstoff, ...(m.handelsnamen || []).map((h) => h + '®'), m.gruppe].filter(Boolean).join(' · ')}</div>
        ${m.vorhaltung ? html`<div class="hint" style="padding:0;color:var(--text2)">Im Fahrzeug: ${m.vorhaltung}</div>` : ''}
      </div>
      ${paket?.hinweis ? html`<div class="warn">${paket.hinweis}</div>` : ''}
      ${m.kiHervorgehoben ? html`<div class="danger-box"><div class="k">Hervorgehobene Kontraindikation</div><div class="v">${m.kiHervorgehoben}</div></div>` : ''}
      ${hatKind ? html`<div class="seg" role="group" aria-label="Patientengruppe">
        <button type="button" data-g="erw" aria-pressed="${gruppe === 'erw'}">Erwachsene</button>
        <button type="button" data-g="kind" aria-pressed="${gruppe === 'kind'}">Kinder</button></div>` : ''}
      <div class="card">
        <div class="section-title" style="padding:10px 14px 4px">Dosierung je Indikation</div>
        <div class="list">
        ${rows.length ? rows.map((r) => html`<div style="padding:10px 14px;border-top:.5px solid var(--sep);display:flex;flex-direction:column;gap:2px">
            <div style="display:flex;justify-content:space-between;gap:8px"><b>${r.indikation}</b>${r.freigabe ? html`<span class="tag green">${r.freigabe}</span>` : ''}</div>
            <div class="dose">${r.dosis}</div>
            <div class="hint" style="padding:0">${[r.weg, r.quelle ? 'Quelle: ' + r.quelle : ''].filter(Boolean).join(' · ')}</div></div>`)
          : html`<div class="empty">Keine Dosierung für diese Gruppe im Paket.</div>`}
        </div>
        ${m.rechner?.length ? html`<a class="row" href="#/rechner/${encodeURIComponent(m.id)}" style="color:var(--blue);font-weight:600;border-top:.5px solid var(--sep)"><span class="main">Dosis berechnen</span><span aria-hidden="true">›</span></a>` : ''}
      </div>
      <div class="card pad kv">
        ${[['Indikationen', m.indikationen], ['Kontraindikationen', m.kontraindikationen], ['Wiederholung', m.wiederholung], ['Vorbereitung', m.vorbereitung], ['UAW', m.uaw], ['Wechselwirkungen', m.wechselwirkungen], ['Wirkung', m.wirkung], ['Hinweise', m.hinweise]]
          .filter(([, v]) => v).map(([k, v]) => html`<div><div class="k">${k}</div><div class="v">${v}</div></div>`)}
      </div>
      ${m.pdf ? html`<button type="button" class="btn block" id="orig">${zeigeOrig ? 'Original-Blatt ausblenden' : 'Original-Blatt anzeigen'}</button>${zeigeOrig ? html`<div class="pdf-pages" id="origPages"><div class="empty">Wird geladen …</div></div>` : ''}` : ''}
      <p class="hint">Quelle: ${m.quelle ? m.quelle + ' · ' : ''}${paket ? `${paket.name} · Version ${paket.version || '?'}${paket.gueltigAb ? ' · gültig ab ' + paket.gueltigAb.split('-').reverse().join('.') : ''}` : (m.quelle || 'unbekannt')}</p>`.s;
  };
  draw();
  el.onclick = async (e) => {
    const g = e.target.closest('[data-g]');
    if (g) { gruppe = g.dataset.g; draw(); return; }
    if (e.target.closest('#orig')) {
      zeigeOrig = !zeigeOrig; const y = window.scrollY; draw(); window.scrollTo(0, y);
      if (zeigeOrig) renderPdf(m.pdf, el.querySelector('#origPages')).then(() => el.querySelector('#origPages').scrollIntoView({ behavior: 'smooth' })).catch((err) => { el.querySelector('#origPages').innerHTML = html`<div class="warn">${err.message}</div>`.s; });
      return;
    }
    if (e.target.closest('#fav')) {
      const on = await toggleFavorit('medikament', id);
      fav = on;
      e.target.closest('#fav').textContent = on ? '★ Favorit' : '☆ Favorit';
      toast(on ? 'Als Favorit gemerkt' : 'Favorit entfernt');
    }
  };
}
