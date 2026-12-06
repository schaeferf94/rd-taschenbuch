// Logbuch: persönlicher Tätigkeitsnachweis OHNE Patientendaten.
// Bewusst keine Felder für Alter, Geschlecht, Diagnose, Ort oder Uhrzeit.
import { html, uid, toast, fmtDate, todayISO } from '../util.js';
import { all, get, put, del, getSetting, setSetting } from '../db.js';
import { takeVorauswahl } from '../karte.js';

const DIENSTE = ['Tagdienst', 'Nachtdienst', '24h-Dienst', 'Sonstiger Dienst'];
const EINSATZARTEN_STANDARD = ['Notfall internistisch', 'Notfall chirurgisch/Trauma', 'Notfall Kind', 'Reanimation', 'Krankentransport', 'Verlegung', 'Fehleinsatz', 'Sonstiges'];

export async function einsatzarten() { return getSetting('einsatzarten', EINSATZARTEN_STANDARD); }

export async function renderList(el) {
  const eintraege = (await all('logbuch')).sort((a, b) => b.datum.localeCompare(a.datum) || (b.erstellt || '').localeCompare(a.erstellt || ''));
  const byDate = new Map();
  for (const e of eintraege) { if (!byDate.has(e.datum)) byDate.set(e.datum, []); byDate.get(e.datum).push(e); }
  el.innerHTML = html`
    <div class="head"><h1>Logbuch</h1><a class="btn primary" href="#/logbuch/neu">+ Einsatz</a></div>
    <a class="row card" href="#/logbuch/auswertung"><span class="main"><span class="title">Auswertung</span><span class="sub">Wie oft welche Maßnahme und welches Medikament</span></span><span class="chev">›</span></a>
    ${eintraege.length ? [...byDate.entries()].map(([datum, list]) => html`
      <div><div class="section-title">${fmtDate(datum)} · ${list[0].dienst || ''}</div>
      <div class="card list">${list.map((e) => html`<a class="row" href="#/logbuch/${encodeURIComponent(e.id)}"><span class="main">
        <span class="title">${e.einsatzart || 'Einsatz'}${e.einsatznummer ? ' · ' + e.einsatznummer : ''}</span>
        <span class="sub">${[...(e.massnahmen || []), ...(e.medikamente || []).map((m) => m.name)].join(', ') || 'keine Maßnahmen erfasst'}</span></span><span class="chev">›</span></a>`)}</div></div>`)
    : html`<div class="card"><div class="empty">Noch keine Einträge.<br>Erfasse nach dem Einsatz, welche Maßnahmen und Medikamente du selbst durchgeführt hast.</div></div>`}
    <p class="hint">Keine Patientendaten eintragen. Das Logbuch speichert nur Dienstdatum, grobe Einsatzart, Maßnahmen und Medikamente.</p>`.s;
}

export async function renderEdit(el, id) {
  const e = id && id !== 'neu' ? await get('logbuch', id) : null;
  const [massnahmen, meds, arten] = await Promise.all([all('massnahmen'), all('medikamente'), einsatzarten()]);
  const letzterDienst = await getSetting('letzterDienst', DIENSTE[0]);
  const vor = e ? null : takeVorauswahl();
  const state = {
    datum: e?.datum || todayISO(),
    dienst: e?.dienst || letzterDienst,
    einsatznummer: e?.einsatznummer || '',
    einsatzart: e?.einsatzart || vor?.einsatzart || '',
    massnahmen: new Set(e?.massnahmen || vor?.massnahmen || []),
    medikamente: new Map((e?.medikamente || (vor?.medikamente || []).map((name) => ({ name }))).map((m) => [m.name, m.dosis || ''])),
    notiz: e?.notiz || ''
  };
  // Maßnahmen-/Medikamentenliste: aus Paketen + eigene, eindeutig nach Name
  const massNamen = [...new Set([...massnahmen.map((m) => m.name), ...state.massnahmen])].sort((a, b) => a.localeCompare(b, 'de'));
  const medNamen = [...new Set([...meds.map((m) => m.name), ...state.medikamente.keys()])].sort((a, b) => a.localeCompare(b, 'de'));

  const draw = () => {
    el.innerHTML = html`
      <div class="head"><a class="back" href="#/logbuch">‹ Logbuch</a></div>
      <h1 style="font-size:28px">${e ? 'Eintrag bearbeiten' : 'Einsatz erfassen'}</h1>
      ${vor?.quelle ? html`<div class="hint" style="padding:0">Vorausgewählt aus Taschenkarte „${vor.quelle}“</div>` : ''}
      <form id="f" style="display:flex;flex-direction:column;gap:16px">
        <div class="card pad">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label class="field"><span>Dienstdatum</span><input class="input" type="date" name="datum" value="${state.datum}" required></label>
            <label class="field"><span>Dienst</span><select class="input" name="dienst">${DIENSTE.map((d) => html`<option ${d === state.dienst ? 'selected' : ''}>${d}</option>`)}</select></label>
          </div>
          <label class="field"><span>Einsatznummer (optional)</span><input class="input" name="einsatznummer" value="${state.einsatznummer}" inputmode="numeric" autocomplete="off"></label>
        </div>
        <div><div class="section-title">Einsatzart (grob)</div>
          <div class="chips">${arten.map((a) => html`<button type="button" class="chip" data-art="${a}" aria-pressed="${state.einsatzart === a}">${a}</button>`)}</div></div>
        <div><div class="section-title">Maßnahmen</div>
          ${massNamen.length ? html`<div class="chips">${massNamen.map((m) => html`<button type="button" class="chip" data-mass="${m}" aria-pressed="${state.massnahmen.has(m)}">${m}</button>`)}</div>` : html`<p class="hint">Noch keine Maßnahmenliste. Sie kommt aus einem Inhaltspaket, oder trag unten eine eigene ein.</p>`}
          <div class="btns" style="margin-top:8px"><input class="input" id="neuMass" placeholder="Weitere Maßnahme" style="flex:1;min-width:160px"><button type="button" class="btn" id="addMass">Hinzufügen</button></div></div>
        <div><div class="section-title">Medikamente</div>
          ${medNamen.length ? html`<div class="chips">${medNamen.map((m) => html`<button type="button" class="chip" data-med="${m}" aria-pressed="${state.medikamente.has(m)}">${m}</button>`)}</div>` : ''}
          <div class="btns" style="margin-top:8px"><input class="input" id="neuMed" placeholder="Weiteres Medikament" style="flex:1;min-width:160px"><button type="button" class="btn" id="addMed">Hinzufügen</button></div>
          ${state.medikamente.size ? html`<div class="card pad" style="margin-top:10px">${[...state.medikamente.entries()].map(([name, dosis]) => html`
            <label class="field"><span>${name}: Dosis (optional)</span><input class="input" data-dosis="${name}" value="${dosis}" placeholder="z. B. 1 mg"></label>`)}</div>` : ''}
        </div>
        <div class="card pad">
          <label class="field"><span>Notiz (optional)</span><textarea class="input" name="notiz" placeholder="Nur für dich, z. B. was gut lief">${state.notiz}</textarea></label>
          <div class="warn">Keine Patientendaten: kein Name, Alter, Geschlecht, Diagnose, Ort oder Uhrzeit.</div>
        </div>
        <button class="btn primary block" type="submit">Sichern</button>
        ${e ? html`<button class="btn danger block" type="button" id="del">Eintrag löschen</button>` : ''}
      </form>`.s;
  };
  const syncForm = () => {
    const f = el.querySelector('#f');
    if (!f) return;
    state.datum = f.datum.value; state.dienst = f.dienst.value; state.einsatznummer = f.einsatznummer.value; state.notiz = f.notiz.value;
    el.querySelectorAll('[data-dosis]').forEach((i) => state.medikamente.set(i.dataset.dosis, i.value));
  };
  draw();
  el.onclick = async (ev) => {
    const t = ev.target.closest('button');
    if (!t) return;
    syncForm();
    if (t.dataset.art) { state.einsatzart = state.einsatzart === t.dataset.art ? '' : t.dataset.art; }
    else if (t.dataset.mass) { const m = t.dataset.mass; state.massnahmen.has(m) ? state.massnahmen.delete(m) : state.massnahmen.add(m); }
    else if (t.dataset.med) { const m = t.dataset.med; state.medikamente.has(m) ? state.medikamente.delete(m) : state.medikamente.set(m, ''); }
    else if (t.id === 'addMass') { const v = el.querySelector('#neuMass').value.trim(); if (v) { state.massnahmen.add(v); if (!massNamen.includes(v)) massNamen.push(v); } }
    else if (t.id === 'addMed') { const v = el.querySelector('#neuMed').value.trim(); if (v) { state.medikamente.set(v, ''); if (!medNamen.includes(v)) medNamen.push(v); } }
    else if (t.id === 'del') { if (confirm('Eintrag wirklich löschen?')) { await del('logbuch', e.id); toast('Gelöscht'); location.hash = '#/logbuch'; } return; }
    else return;
    const y = window.scrollY; draw(); window.scrollTo(0, y);
  };
  el.onsubmit = async (ev) => {
    ev.preventDefault();
    syncForm();
    const obj = {
      id: e?.id || uid(),
      datum: state.datum,
      dienst: state.dienst,
      einsatznummer: state.einsatznummer.trim(),
      einsatzart: state.einsatzart,
      massnahmen: [...state.massnahmen],
      medikamente: [...state.medikamente.entries()].map(([name, dosis]) => ({ name, dosis: dosis.trim() })),
      notiz: state.notiz.trim(),
      erstellt: e?.erstellt || new Date().toISOString()
    };
    await put('logbuch', obj);
    await setSetting('letzterDienst', obj.dienst);
    toast('Eintrag gesichert');
    location.hash = '#/logbuch';
  };
}

let jahr = String(new Date().getFullYear());

export async function renderAuswertung(el) {
  const alle = await all('logbuch');
  const jahre = [...new Set([String(new Date().getFullYear()), ...alle.map((e) => e.datum.slice(0, 4))])].sort().reverse();
  const draw = () => {
    const list = jahr === 'alle' ? alle : alle.filter((e) => e.datum.startsWith(jahr));
    const zaehle = (fn) => { const m = new Map(); for (const e of list) for (const k of fn(e)) m.set(k, (m.get(k) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de')); };
    const mass = zaehle((e) => e.massnahmen || []);
    const meds = zaehle((e) => (e.medikamente || []).map((m) => m.name));
    const arten = zaehle((e) => (e.einsatzart ? [e.einsatzart] : []));
    const dienste = new Set(list.map((e) => e.datum + e.dienst)).size;
    const block = (titel, rows) => html`<div><div class="section-title">${titel}</div><div class="card list">${rows.length
      ? rows.map(([k, n]) => html`<div class="stat"><span>${k}</span><b>${n}×</b></div>`) : html`<div class="empty">Keine Daten</div>`}</div></div>`;
    el.innerHTML = html`
      <div class="head"><a class="back" href="#/logbuch">‹ Logbuch</a></div>
      <h1 style="font-size:28px">Auswertung</h1>
      <label class="field"><span>Zeitraum</span><select class="input" id="jahr">${jahre.map((j) => html`<option value="${j}" ${j === jahr ? 'selected' : ''}>${j}</option>`)}<option value="alle" ${jahr === 'alle' ? 'selected' : ''}>Gesamter Zeitraum</option></select></label>
      <div class="grid2"><div class="tile"><span class="k" style="color:var(--muted)">Einsätze</span><span class="t" style="font-size:28px">${list.length}</span></div>
        <div class="tile"><span class="k" style="color:var(--muted)">Dienste</span><span class="t" style="font-size:28px">${dienste}</span></div></div>
      ${block('Maßnahmen', mass)}${block('Medikamente', meds)}${block('Einsatzarten', arten)}
      <p class="hint">Nachweis-PDF mit Zeitraum und optionaler Gegenzeichnung folgt in Phase 4.</p>`.s;
  };
  draw();
  el.onchange = (ev) => { if (ev.target.id === 'jahr') { jahr = ev.target.value; draw(); } };
}
