import { html, DOKTYPEN, uid, toast, pickFile, fmtDate } from '../util.js';
import { all, get, put, del } from '../db.js';
import { invalidate } from '../search.js';
import { renderPdf, extractText } from '../pdf.js';
import { istFavorit, toggleFavorit, merkeGeoeffnet } from '../merken.js';
import { row } from './suche.js';

let filter = 'alle';

export async function renderList(el) {
  const doks = (await all('dokumente')).sort((a, b) => a.titel.localeCompare(b.titel, 'de'));
  const draw = () => {
    const list = doks.filter((d) => filter === 'alle' || d.typ === filter);
    el.innerHTML = html`
      <div class="head"><h1>Bibliothek</h1><a class="btn primary" href="#/bibliothek/neu">+ PDF</a></div>
      <div class="seg" role="group" aria-label="Filter">
        ${[['alle', 'Alle'], ['algorithmus', 'Algorithmen'], ['schema', 'Schemata'], ['sop', 'SOPs']].map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${filter === k}">${l}</button>`)}
      </div>
      <div class="card list">
        ${list.length ? list.map((d) => row({ kind: 'dokument', id: d.id, obj: d, title: d.titel })) : html`<div class="empty">Noch keine Dokumente. Lade eigene PDFs hoch oder importiere ein Paket unter Mehr › Inhaltspakete.</div>`}
      </div>
      <p class="hint">${doks.length} Dokument(e). Hochgeladene PDFs werden nur auf diesem Gerät gespeichert.</p>`.s;
  };
  draw();
  el.onclick = (e) => {
    const b = e.target.closest('[data-f]');
    if (b) { filter = b.dataset.f; draw(); }
  };
}

export async function renderDetail(el, id) {
  const d = await get('dokumente', id);
  if (!d) { el.innerHTML = '<h1>Nicht gefunden</h1>'; return; }
  merkeGeoeffnet('dokument', id);
  const fav = await istFavorit('dokument', id);
  const t = DOKTYPEN[d.typ] || DOKTYPEN.sonstiges;
  el.innerHTML = html`
    <div class="head"><a class="back" href="#/bibliothek">‹ Bibliothek</a>
      <button type="button" class="back" id="fav" aria-pressed="${fav}">${fav ? '★ Favorit' : '☆ Favorit'}</button></div>
    <div><h1 style="font-size:28px">${d.titel}</h1>
      <div class="hint" style="padding:4px 0 0">${t.label}${d.paketId ? ' · aus Paket' : ' · eigener Upload'}${d.stichworte?.length ? ' · ' + d.stichworte.join(', ') : ''}</div></div>
    ${d.pdf ? html`
      <div class="btns"><button type="button" class="btn" id="zoom">Vergrößern</button><button type="button" class="btn" id="open">Als PDF öffnen</button>
      ${d.paketId ? '' : html`<a class="btn" href="#/dok/${encodeURIComponent(id)}/bearbeiten">Bearbeiten</a>`}</div>
      <div class="pdf-wrap" id="wrap"><div class="pdf-pages" id="pages"><div class="empty">PDF wird geladen …</div></div></div>`
    : html`<div class="card"><div class="empty">Kein PDF hinterlegt.</div></div>
      ${d.paketId ? '' : html`<a class="btn" href="#/dok/${encodeURIComponent(id)}/bearbeiten">Bearbeiten</a>`}`}
    ${d.paketId ? '' : html`<p class="hint">Hinzugefügt am ${fmtDate(d.erstellt)}${d.text ? '' : ' · kein durchsuchbarer Text gefunden (z. B. Scan). Stichworte helfen dann bei der Suche.'}</p>`}`.s;
  el.onclick = async (e) => {
    if (e.target.closest('#fav')) {
      const on = await toggleFavorit('dokument', id);
      e.target.closest('#fav').textContent = on ? '★ Favorit' : '☆ Favorit';
      toast(on ? 'Als Favorit gemerkt' : 'Favorit entfernt');
    }
    if (e.target.closest('#zoom')) {
      const w = el.querySelector('#wrap');
      w.classList.toggle('zoom');
      e.target.textContent = w.classList.contains('zoom') ? 'Normal' : 'Vergrößern';
    }
    if (e.target.closest('#open')) window.open(URL.createObjectURL(d.pdf), '_blank');
  };
  if (d.pdf) {
    try { await renderPdf(d.pdf, el.querySelector('#pages')); }
    catch (err) { el.querySelector('#pages').innerHTML = html`<div class="warn">PDF konnte nicht angezeigt werden: ${err.message}</div>`.s; }
  }
}

export async function renderEdit(el, id) {
  const d = id ? await get('dokumente', id) : null;
  let pdf = d?.pdf || null;
  let pdfName = d?.pdf ? 'vorhandenes PDF' : '';
  el.innerHTML = html`
    <div class="head"><a class="back" href="${d ? '#/dok/' + encodeURIComponent(id) : '#/bibliothek'}">‹ Abbrechen</a></div>
    <h1 style="font-size:28px">${d ? 'Dokument bearbeiten' : 'PDF hinzufügen'}</h1>
    <form id="f" class="card pad">
      <div class="field"><span>PDF</span>
        <div class="btns"><button type="button" class="btn" id="pick">PDF auswählen</button><span class="hint" id="pn" style="align-self:center">${pdfName}</span></div>
      </div>
      <label class="field"><span>Titel</span><input class="input" name="titel" required value="${d?.titel || ''}"></label>
      <label class="field"><span>Art</span>
        <select class="input" name="typ">${Object.entries(DOKTYPEN).map(([k, v]) => html`<option value="${k}" ${(d?.typ || 'algorithmus') === k ? 'selected' : ''}>${v.label}</option>`)}</select></label>
      <label class="field"><span>Stichworte (mit Komma getrennt)</span><input class="input" name="stichworte" value="${(d?.stichworte || []).join(', ')}" placeholder="z. B. rea, cpr, kammerflimmern"></label>
      <button class="btn primary block" type="submit" id="save">Sichern</button>
      ${d ? html`<button class="btn danger block" type="button" id="del">Dokument löschen</button>` : ''}
    </form>
    <p class="hint">Bitte nur Dokumente hochladen, die du privat nutzen darfst. Sie bleiben auf diesem Gerät.</p>`.s;
  const f = el.querySelector('#f');
  el.onclick = async (e) => {
    if (e.target.closest('#pick')) {
      const [file] = await pickFile('application/pdf,.pdf');
      if (!file) return;
      pdf = file;
      el.querySelector('#pn').textContent = file.name;
      if (!f.titel.value) f.titel.value = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
    }
    if (e.target.closest('#del') && confirm('Dokument wirklich löschen?')) {
      await del('dokumente', id); invalidate(); toast('Gelöscht'); location.hash = '#/bibliothek';
    }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = el.querySelector('#save');
    btn.disabled = true; btn.textContent = 'Wird gesichert …';
    const blob = pdf ? new Blob([await pdf.arrayBuffer()], { type: 'application/pdf' }) : null;
    const text = blob && blob !== d?.pdf && pdf !== d?.pdf ? await extractText(blob) : (d?.text || '');
    const obj = {
      id: d?.id || uid(),
      titel: f.titel.value.trim(),
      typ: f.typ.value,
      stichworte: f.stichworte.value.split(',').map((s) => s.trim()).filter(Boolean),
      pdf: blob, text,
      erstellt: d?.erstellt || new Date().toISOString()
    };
    await put('dokumente', obj);
    invalidate();
    toast('Gesichert');
    location.hash = '#/dok/' + encodeURIComponent(obj.id);
  };
}
