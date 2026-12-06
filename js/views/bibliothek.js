import { html, DOKTYPEN, uid, toast, pickFile, fmtDate } from '../util.js';
import { all, get, put, del } from '../db.js';
import { invalidate } from '../search.js';
import { renderPdf, extractText } from '../pdf.js';
import { istFavorit, toggleFavorit, merkeGeoeffnet } from '../merken.js';
import { renderSchritte, setVorauswahl, KARTE_HILFE, parseKarte } from '../karte.js';
import { row } from './suche.js';
import { paketInfo, gruppiere } from '../paket.js';

let filter = 'alle';
const hatKarte = (d) => !!(d.karte && (d.karte.text || '').trim());

export async function renderList(el) {
  const doks = (await all('dokumente')).sort((a, b) => a.titel.localeCompare(b.titel, 'de'));
  const info = await paketInfo();
  const draw = () => {
    const list = doks.filter((d) => filter === 'alle' || (filter === 'karten' ? hatKarte(d) : d.typ === filter));
    const gruppen = gruppiere(list, info).map((g) => (g.art === 'nachschlagen' ? { ...g, list: [...g.list].sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0)) } : g));
    el.innerHTML = html`
      <div class="head"><h1>Bibliothek</h1><a class="btn primary" href="#/bibliothek/neu">+ Neu</a></div>
      <div class="seg" role="group" aria-label="Filter">
        ${[['alle', 'Alle'], ['karten', 'Karten'], ['algorithmus', 'Algorithmen'], ['schema', 'Schemata'], ['sop', 'SOPs']].map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${filter === k}">${l}</button>`)}
      </div>
      ${list.length ? gruppen.map((g) => html`<details class="grp"${g.rang <= 1 || g.art === 'eigen' || gruppen.length === 1 ? ' open' : ''}>
          <summary class="section-title">${g.name}${g.art === 'bereich' ? ' · mein Bereich' : ''} <span class="tag">${g.list.length}</span></summary>
          <div class="card list">${g.list.map((d) => row({ kind: 'dokument', id: d.id, obj: d, title: d.titel }))}</div></details>`)
        : html`<div class="card list">`}${list.length ? '' : html`<div class="empty">${filter === 'karten' ? 'Noch keine Taschenkarten. Öffne ein eigenes Dokument › Bearbeiten, um eine Karte anzulegen.' : 'Noch keine Dokumente. Lade eigene PDFs hoch oder importiere ein Paket unter Mehr › Inhaltspakete.'}</div></div>`}
      <p class="hint">${doks.length} Dokument(e), davon ${doks.filter(hatKarte).length} mit Taschenkarte. Alles bleibt auf diesem Gerät.</p>`.s;
  };
  draw();
  el.onclick = (e) => {
    const b = e.target.closest('[data-f]');
    if (b) { filter = b.dataset.f; draw(); }
  };
}

let ansichtPdf = false;
let ansichtId = null;
let gruppe = 'erw';

export async function renderDetail(el, id) {
  const d = await get('dokumente', id);
  if (!d) { el.innerHTML = '<h1>Nicht gefunden</h1>'; return; }
  merkeGeoeffnet('dokument', id);
  if (ansichtId !== id) { ansichtPdf = false; ansichtId = id; }
  let fav = await istFavorit('dokument', id);
  const t = DOKTYPEN[d.typ] || DOKTYPEN.sonstiges;
  const karte = hatKarte(d) ? d.karte : null;
  const meds = [];
  if (karte) for (const mid of karte.medikamente || []) { const m = await get('medikamente', mid); if (m) meds.push(m); }
  const hatKind = meds.some((m) => (m.dosierungen || []).some((x) => x.gruppe === 'kind'));
  if (!hatKind) gruppe = 'erw';
  const showPdf = !karte || (ansichtPdf && d.pdf);
  const abgehakt = { mass: new Set(), med: new Set() };
  const editLink = d.paketId ? '' : html`<a class="btn" href="#/dok/${encodeURIComponent(id)}/bearbeiten">Bearbeiten</a>`;

  const kartenHtml = () => html`
    ${karte.merke ? html`<div class="danger-box"><div class="k">Merke</div><div class="v">${karte.merke}</div></div>` : ''}
    <div class="k-card">${renderSchritte(karte.text)}</div>
    ${meds.length ? html`<div>
      <div class="head" style="padding:0 4px 6px"><span class="section-title" style="padding:0">Medikamente</span>
        ${hatKind ? html`<div class="seg" style="min-width:180px"><button type="button" data-g="erw" aria-pressed="${gruppe === 'erw'}">Erw.</button><button type="button" data-g="kind" aria-pressed="${gruppe === 'kind'}">Kind</button></div>` : ''}</div>
      <div class="card list">${meds.map((m) => {
        const filt = (karte.dosisFilter || {})[m.id];
        const passt = (x) => !filt || filt.split('|').some((w) => (x.indikation || '').toLowerCase().includes(w.toLowerCase()));
        const dos = (m.dosierungen || []).filter((x) => (x.gruppe || 'erw') === gruppe && passt(x));
        return html`<label class="check"><input type="checkbox" data-med="${m.name}" ${abgehakt.med.has(m.name) ? 'checked' : ''}>
          <span class="main"><b>${m.name}</b>${dos.length ? dos.map((x) => html`<span class="dose" style="font-size:14px">${x.dosis}${x.weg ? ' · ' + x.weg : ''}</span><span class="sub">${x.indikation}${x.quelle ? ' · Quelle: ' + x.quelle : ''}</span>`) : html`<span class="sub">keine Dosis für diese Gruppe hinterlegt</span>`}</span>
          <a href="#/med/${encodeURIComponent(m.id)}">Karte ›</a></label>`;
      })}</div></div>` : ''}
    ${(karte.massnahmen || []).length ? html`<div><div class="section-title">Maßnahmen</div>
      <div class="card list">${karte.massnahmen.map((m) => html`<label class="check"><input type="checkbox" data-mass="${m}" ${abgehakt.mass.has(m) ? 'checked' : ''}><span class="main">${m}</span></label>`)}</div></div>` : ''}
    <button type="button" class="btn primary block" id="erfassen">Als Einsatz erfassen</button>
    <p class="hint">Abgehakte Maßnahmen und Medikamente werden im Logbuch vorausgewählt. Nichts davon wird gespeichert, bis du dort sicherst.</p>`;

  const draw = () => {
    el.innerHTML = html`
      <div class="head"><a class="back" href="#/bibliothek">‹ Bibliothek</a>
        <button type="button" class="back" id="fav">${fav ? '★ Favorit' : '☆ Favorit'}</button></div>
      <div><h1 style="font-size:28px">${d.titel}</h1>
        <div class="hint" style="padding:4px 0 0">${t.label}${d.paketId ? ' · aus Paket' : ' · eigener Upload'}${d.stichworte?.length ? ' · ' + d.stichworte.join(', ') : ''}</div></div>
      ${karte && d.pdf ? html`<div class="seg" role="group" aria-label="Ansicht"><button type="button" data-v="karte" aria-pressed="${!showPdf}">Taschenkarte</button><button type="button" data-v="pdf" aria-pressed="${showPdf}">Original-PDF</button></div>` : ''}
      ${showPdf ? (d.pdf ? html`
        <div class="btns"><button type="button" class="btn" id="zoom">Vergrößern</button><button type="button" class="btn" id="open">Als PDF öffnen</button>${editLink}</div>
        <div class="pdf-wrap" id="wrap"><div class="pdf-pages" id="pages"><div class="empty">PDF wird geladen …</div></div></div>`
        : html`<div class="card"><div class="empty">Kein PDF hinterlegt.</div></div>${editLink}`)
      : html`${kartenHtml()}${editLink ? html`<div class="btns">${editLink}</div>` : ''}`}
      ${!karte && !d.paketId ? html`<p class="hint">Tipp: Unter „Bearbeiten“ kannst du eine Taschenkarte zu diesem Dokument anlegen.</p>` : ''}
      ${d.quelle ? html`<p class="hint">Quelle: ${d.quelle}</p>` : ''}
      ${d.paketId ? '' : html`<p class="hint">Hinzugefügt am ${fmtDate(d.erstellt)}${d.pdf && !d.text ? ' · kein durchsuchbarer Text im PDF (z. B. Scan). Stichworte helfen bei der Suche.' : ''}</p>`}`.s;
    if (showPdf && d.pdf) {
      renderPdf(d.pdf, el.querySelector('#pages')).catch((err) => {
        const p = el.querySelector('#pages'); if (p) p.innerHTML = html`<div class="warn">PDF konnte nicht angezeigt werden: ${err.message}</div>`.s;
      });
    }
  };
  // showPdf ist abhängig vom Umschalter, deshalb neu berechnen
  const redraw = () => { const y = window.scrollY; renderDetail(el, id).then(() => window.scrollTo(0, y)); };
  draw();
  el.onchange = (e) => {
    const c = e.target;
    if (c.dataset.mass) c.checked ? abgehakt.mass.add(c.dataset.mass) : abgehakt.mass.delete(c.dataset.mass);
    if (c.dataset.med) c.checked ? abgehakt.med.add(c.dataset.med) : abgehakt.med.delete(c.dataset.med);
  };
  el.onclick = async (e) => {
    const v = e.target.closest('[data-v]');
    if (v) { ansichtPdf = v.dataset.v === 'pdf'; redraw(); return; }
    const g = e.target.closest('[data-g]');
    if (g) { gruppe = g.dataset.g; const y = window.scrollY; draw(); window.scrollTo(0, y); return; }
    if (e.target.closest('#fav')) {
      fav = await toggleFavorit('dokument', id);
      e.target.closest('#fav').textContent = fav ? '★ Favorit' : '☆ Favorit';
      toast(fav ? 'Als Favorit gemerkt' : 'Favorit entfernt');
    }
    if (e.target.closest('#erfassen')) {
      setVorauswahl({ einsatzart: d.typ === 'algorithmus' && /rea/i.test(d.titel) ? 'Reanimation' : '', massnahmen: [...abgehakt.mass], medikamente: [...abgehakt.med], quelle: d.titel });
      location.hash = '#/logbuch/neu';
    }
    if (e.target.closest('#zoom')) {
      const w = el.querySelector('#wrap');
      w.classList.toggle('zoom');
      e.target.textContent = w.classList.contains('zoom') ? 'Normal' : 'Vergrößern';
    }
    if (e.target.closest('#open')) window.open(URL.createObjectURL(d.pdf), '_blank');
  };
}

export async function renderEdit(el, id) {
  const d = id ? await get('dokumente', id) : null;
  if (d?.paketId) { el.innerHTML = '<h1>Paket-Inhalte können nicht bearbeitet werden</h1>'; return; }
  const [alleMeds, alleMass] = await Promise.all([all('medikamente'), all('massnahmen')]);
  let pdf = d?.pdf || null;
  const k = d?.karte || { text: '', medikamente: [], massnahmen: [], merke: '' };
  const selMed = new Set(k.medikamente || []);
  const selMass = new Set(k.massnahmen || []);
  const medList = alleMeds.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const massList = [...new Set([...alleMass.map((m) => m.name), ...selMass])].sort((a, b) => a.localeCompare(b, 'de'));

  el.innerHTML = html`
    <div class="head"><a class="back" href="${d ? '#/dok/' + encodeURIComponent(id) : '#/bibliothek'}">‹ Abbrechen</a></div>
    <h1 style="font-size:28px">${d ? 'Dokument bearbeiten' : 'Neues Dokument'}</h1>
    <form id="f" style="display:flex;flex-direction:column;gap:16px">
      <div class="card pad">
        <div class="field"><span>PDF (optional)</span>
          <div class="btns"><button type="button" class="btn" id="pick">PDF auswählen</button><span class="hint" id="pn" style="align-self:center">${d?.pdf ? 'vorhandenes PDF' : ''}</span></div></div>
        <label class="field"><span>Titel</span><input class="input" name="titel" required value="${d?.titel || ''}"></label>
        <label class="field"><span>Art</span>
          <select class="input" name="typ">${Object.entries(DOKTYPEN).map(([key, v]) => html`<option value="${key}" ${(d?.typ || 'algorithmus') === key ? 'selected' : ''}>${v.label}</option>`)}</select></label>
        <label class="field"><span>Stichworte (mit Komma getrennt)</span><input class="input" name="stichworte" value="${(d?.stichworte || []).join(', ')}" placeholder="z. B. rea, cpr, kammerflimmern"></label>
      </div>
      <div class="card pad">
        <b>Taschenkarte (optional)</b>
        <p class="hint" style="padding:0">${KARTE_HILFE}</p>
        <label class="field"><span>Schritte</span><textarea class="input" name="karte" rows="10" style="min-height:200px;font-family:ui-monospace,Menlo,monospace;font-size:15px" placeholder="Bewusstsein und Atmung prüfen&#10;CPR 30:2, Defi anschließen&#10;? Rhythmus schockbar?&#10;> Ja: Schock, CPR 2 min&#10;> Nein: CPR 2 min&#10;! Unterbrechungen kurz halten">${k.text || ''}</textarea></label>
        <label class="field"><span>Merke (wird rot hervorgehoben)</span><input class="input" name="merke" value="${k.merke || ''}"></label>
        <div class="field"><span>Medikamente auf der Karte</span>
          ${medList.length ? html`<div class="chips">${medList.map((m) => html`<button type="button" class="chip" data-med="${m.id}" aria-pressed="${selMed.has(m.id)}">${m.name}</button>`)}</div>` : html`<p class="hint" style="padding:0">Medikamente kommen aus einem Inhaltspaket.</p>`}</div>
        <div class="field"><span>Maßnahmen zum Abhaken</span>
          <div class="chips" id="massChips">${massList.map((m) => html`<button type="button" class="chip" data-mass="${m}" aria-pressed="${selMass.has(m)}">${m}</button>`)}</div>
          <div class="btns"><input class="input" id="neuMass" placeholder="Weitere Maßnahme" style="flex:1;min-width:160px"><button type="button" class="btn" id="addMass">Hinzufügen</button></div></div>
        <div id="vorschau"></div>
      </div>
      <button class="btn primary block" type="submit" id="save">Sichern</button>
      ${d ? html`<button class="btn danger block" type="button" id="del">Dokument löschen</button>` : ''}
    </form>
    <p class="hint">Bitte nur Dokumente hochladen, die du privat nutzen darfst. Sie bleiben auf diesem Gerät.</p>`.s;
  const f = el.querySelector('#f');
  const vorschau = () => {
    const n = parseKarte(f.karte.value).length;
    el.querySelector('#vorschau').innerHTML = n ? html`<div class="section-title">Vorschau</div><div class="k-card" style="background:var(--bg)">${renderSchritte(f.karte.value)}</div>`.s : '';
  };
  vorschau();
  f.karte.addEventListener('input', vorschau);
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'pick') {
      const [file] = await pickFile('application/pdf,.pdf');
      if (!file) return;
      pdf = file;
      el.querySelector('#pn').textContent = file.name;
      if (!f.titel.value) f.titel.value = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
    }
    if (b.dataset.med) { const v = b.dataset.med; selMed.has(v) ? selMed.delete(v) : selMed.add(v); b.setAttribute('aria-pressed', selMed.has(v)); }
    if (b.dataset.mass) { const v = b.dataset.mass; selMass.has(v) ? selMass.delete(v) : selMass.add(v); b.setAttribute('aria-pressed', selMass.has(v)); }
    if (b.id === 'addMass') {
      const inp = el.querySelector('#neuMass'); const v = inp.value.trim();
      if (v && !selMass.has(v)) { selMass.add(v); el.querySelector('#massChips').insertAdjacentHTML('beforeend', html`<button type="button" class="chip" data-mass="${v}" aria-pressed="true">${v}</button>`.s); }
      inp.value = '';
    }
    if (b.id === 'del' && confirm('Dokument wirklich löschen?')) {
      await del('dokumente', id); invalidate(); toast('Gelöscht'); location.hash = '#/bibliothek';
    }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = el.querySelector('#save');
    btn.disabled = true; btn.textContent = 'Wird gesichert …';
    const neuesPdf = pdf && pdf !== d?.pdf;
    const blob = pdf ? (neuesPdf ? new Blob([await pdf.arrayBuffer()], { type: 'application/pdf' }) : pdf) : null;
    const text = neuesPdf ? await extractText(blob) : (d?.text || '');
    const karteText = f.karte.value.trim();
    const obj = {
      id: d?.id || uid(),
      titel: f.titel.value.trim(),
      typ: f.typ.value,
      stichworte: f.stichworte.value.split(',').map((s) => s.trim()).filter(Boolean),
      pdf: blob, text,
      karte: karteText || f.merke.value.trim() ? { text: karteText, merke: f.merke.value.trim(), medikamente: [...selMed], massnahmen: [...selMass] } : null,
      erstellt: d?.erstellt || new Date().toISOString()
    };
    await put('dokumente', obj);
    invalidate();
    ansichtPdf = false;
    toast('Gesichert');
    location.hash = '#/dok/' + encodeURIComponent(obj.id);
  };
}
