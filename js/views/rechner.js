import { html } from '../util.js';
import { all } from '../db.js';
import { paketInfo, gruppiere } from '../paket.js';
import { anwendbar, bereichText, rechneBolus, rechnePerfusor, passendeZeile, fmtMg, fmtMl, zahl } from '../rechner.js';

// Gewicht/Alter nur für diese Sitzung (sessionStorage), nie in der Datenbank.
const ss = {
  get: (k) => { const v = sessionStorage.getItem(k); return v === null || v === '' ? null : Number(v); },
  set: (k, v) => (v == null || v === '' || isNaN(v) ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, String(v)))
};
const GRUPPE = { erw: 'Erwachsene', kind: 'Kinder', alle: 'alle' };
const rng = (a, f) => (a[0] === a[1] ? f(a[0]) : `${f(a[0])} – ${f(a[1])}`);

export async function render(el, medId) {
  const info = await paketInfo();
  const gruppen = gruppiere((await all('medikamente')).filter((m) => m.rechner?.length).sort((a, b) => a.name.localeCompare(b.name, 'de')), info);
  const meds = gruppen.flatMap((g) => g.list);
  let kg = ss.get('rechnerKg'), alter = ss.get('rechnerAlter');
  let aktiv = medId || sessionStorage.getItem('rechnerMed') || meds[0]?.id;
  if (!meds.some((m) => m.id === aktiv)) aktiv = meds[0]?.id;

  el.innerHTML = html`
    <div class="head"><a class="back" href="${medId ? '#/med/' + encodeURIComponent(medId) : '#/medikamente'}">‹ ${medId ? 'Medikament' : 'Medikamente'}</a></div>
    <h1>Dosisrechner</h1>
    <div class="warn"><b>Rechenhilfe für die eigene Nutzung.</b> Rechnet nur mit Werten aus dem Inhaltspaket. Vor jeder Gabe gegen SOP/Taschenkarte prüfen (4-Augen-Prinzip). Gewicht und Alter werden nicht gespeichert.</div>
    <div class="card pad" style="display:flex;gap:12px">
      <label class="field" style="flex:1"><span>Gewicht (kg)</span><input class="input" id="kg" type="number" inputmode="decimal" min="1" max="250" step="any" value="${kg ?? ''}" placeholder="z. B. 75"></label>
      <label class="field" style="flex:1"><span>Alter (Jahre, optional)</span><input class="input" id="alter" type="number" inputmode="numeric" min="0" max="120" step="1" value="${alter ?? ''}" placeholder="–"></label>
    </div>
    ${meds.length ? html`${gruppen.map((g) => html`<div class="section-title" style="margin-bottom:-4px">${g.name}${g.art === 'bereich' ? ' · mein Bereich' : ''}</div>
      <div class="chips" role="group" aria-label="Medikament ${g.name}">${g.list.map((m) => html`<button type="button" class="chip" data-med="${m.id}" aria-pressed="${m.id === aktiv}">${m.name}</button>`)}</div>`)}
      <div id="erg" style="display:flex;flex-direction:column;gap:12px"></div>`
    : html`<div class="card"><div class="empty">Kein Medikament mit Rechnerdaten. Rechnerwerte kommen aus einem Inhaltspaket (Mehr › Inhaltspakete).</div></div>`}`.s;

  const erg = el.querySelector('#erg');
  const draw = () => {
    if (!erg) return;
    const m = meds.find((x) => x.id === aktiv);
    erg.innerHTML = html`
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h2 style="margin:0">${m.name} <span class="tag">${info.get(m.paketId || '')?.name || ''}</span></h2><a href="#/med/${encodeURIComponent(m.id)}" style="color:var(--blue);font-size:15px">Karte ›</a></div>
      ${m.kiHervorgehoben ? html`<div class="danger-box"><div class="k">Hervorgehobene Kontraindikation</div><div class="v">${m.kiHervorgehoben}</div></div>` : ''}
      ${m.rechner.map((e) => eintrag(e, kg, alter))}`.s;
  };
  draw();

  el.oninput = (ev) => {
    if (ev.target.id === 'kg') { const v = parseFloat(String(ev.target.value).replace(',', '.')); kg = v > 0 && v <= 300 ? v : null; ss.set('rechnerKg', kg); draw(); }
    if (ev.target.id === 'alter') { const v = parseInt(ev.target.value, 10); alter = v >= 0 && v <= 120 ? v : null; ss.set('rechnerAlter', alter); draw(); }
  };
  el.onclick = (ev) => {
    const b = ev.target.closest('[data-med]');
    if (b) {
      aktiv = b.dataset.med; sessionStorage.setItem('rechnerMed', aktiv);
      el.querySelectorAll('[data-med]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.med === aktiv)));
      draw();
    }
  };
}

function eintrag(e, kg, alter) {
  const probleme = anwendbar(e, kg, alter);
  const bereich = bereichText(e);
  const kopf = html`<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
      <b style="font-size:17px">${e.titel}</b><span class="tag">${GRUPPE[e.gruppe] || e.gruppe || ''}</span></div>
    <div class="hint" style="padding:0">${[e.weg, bereich].filter(Boolean).join(' · ')}</div>`;
  let body;
  if (e.art === 'perfusor') {
    const raten = rechnePerfusor(e, kg);
    body = raten ? html`<div class="rz-tab">${raten.map((r) => html`<div class="rz-row"><div><div>${r.name}</div><div class="hint" style="padding:0">${zahl(r.ugMin, 2)} µg/min</div></div>
        <div style="text-align:right">${r.mlh.map((x) => html`<div><b class="rz-big">${zahl(x.mlh, 2)} ml/h</b> <span class="hint" style="padding:0">bei ${x.zub.text}</span></div>`)}</div></div>`)}</div>`
      : html`<div class="empty" style="padding:6px 0">Gewicht eingeben.</div>`;
  } else if (kg == null) {
    body = html`<div class="empty" style="padding:6px 0">Gewicht eingeben.</div>`;
  } else if (probleme.length) {
    body = html`<div class="warn">Nicht anwendbar: ${probleme.join(', ')}.</div>`;
  } else {
    const r = rechneBolus(e, kg);
    const f = e.einheit === 'ml' ? fmtMl : fmtMg;
    body = r ? html`
      <div class="rz-big" style="font-size:28px">${rng(r.mg, f)}</div>
      <div class="hint" style="padding:0">${r.weg}${r.gekappt != null ? ` → begrenzt auf Maximaldosis ${f(r.gekappt)}` : ''}</div>
      ${r.gekappt != null ? html`<div class="warn">Maximaldosis erreicht: ${f(r.gekappt)}${r.max?.unterKg ? ` (unter ${r.max.unterKg} kg)` : ''}.</div>` : ''}
      <div class="rz-tab">${r.ml.map((x) => html`<div class="rz-row"><div style="flex:1">${x.zub.text}<div class="hint" style="padding:0">${zahl(x.zub.mgProMl, 3)} mg/ml · Quelle: ${x.zub.quelle || e.quelle}</div></div>
        <b class="rz-big">${rng(x.ml, fmtMl)}</b></div>`)}</div>` : html`<div class="warn">Keine passende Regel im Paket.</div>`;
  }
  const t = e.tabelle;
  const zi = t ? passendeZeile(t.zeilen, kg) : -1;
  return html`<div class="card pad" style="display:flex;flex-direction:column;gap:8px;${kg != null && probleme.length ? 'opacity:.6' : ''}">
    ${kopf}${body}
    ${e.abweichung ? html`<div class="danger-box"><div class="k">Widerspruch zwischen Quellen</div><div class="v">${e.abweichung}</div></div>` : ''}
    ${e.hinweis ? html`<div class="hint" style="padding:0">${e.hinweis}</div>` : ''}
    ${e.vergleich?.length ? html`<details><summary style="cursor:pointer;color:var(--text2);font-size:14px">Andere Quellen zum Vergleich (${e.vergleich.length})</summary>
      ${e.vergleich.map((v) => html`<div class="hint" style="padding:2px 0"><b>${v.quelle}:</b> ${v.text}</div>`)}<div class="hint" style="padding:2px 0">Nur zur Information. Gerechnet wird mit der oben genannten Quelle.</div></details>` : ''}
    ${e.wiederholung ? html`<div class="hint" style="padding:0"><b>Wiederholung:</b> ${e.wiederholung}</div>` : ''}
    ${t ? html`<details${zi >= 0 ? ' open' : ''}><summary style="cursor:pointer;color:var(--blue);font-weight:600">Gegencheck: ${t.titel}</summary>
      <table class="rz-table"><thead><tr>${t.spalten.map((s) => html`<th>${s}</th>`)}</tr></thead>
      <tbody>${t.zeilen.map((z, i) => html`<tr class="${i === zi ? 'hit' : ''}">${z.map((c) => html`<td>${c}</td>`)}</tr>`)}</tbody></table>
      <div class="hint" style="padding:0">Werte wie auf der Vorlage abgedruckt (${t.quelle}). Markiert: nächstliegende Zeile.</div></details>` : ''}
    <div class="hint" style="padding:0">Quelle Dosis: ${e.quelle}</div>
  </div>`;
}
