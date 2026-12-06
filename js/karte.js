// Taschenkarten: kompakte Kurzfassung eines Algorithmus.
// Gespeichert am Dokument als  karte: { text, medikamente: [medId], massnahmen: [Name], merke }
// Textformat (eine Zeile je Punkt, gut am iPhone zu tippen):
//   Text            normaler Schritt (wird nummeriert)
//   ? Text          Entscheidung / Frage
//   > Text          Unterpunkt, Zweig der Entscheidung darüber
//   ! Text          Achtung / Warnhinweis
//   # Text          Zwischenüberschrift
//   i Text          Info / Hinweis
import { html } from './util.js';

export const KARTE_HILFE = 'Eine Zeile je Punkt. Ohne Zeichen = Schritt · „? “ Entscheidung · „> “ Zweig/Unterpunkt · „! “ Achtung · „# “ Überschrift · „i “ Hinweis';

export function parseKarte(text) {
  const out = [];
  let last = null;
  for (const rawLine of String(text || '').split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(/^([?>!#]|i(?=\s))\s*(.*)$/);
    const typ = m ? { '?': 'frage', '>': 'zweig', '!': 'achtung', '#': 'titel', i: 'info' }[m[1]] : 'schritt';
    const t = (m ? m[2] : line).replace(/^\d+[.)]\s*/, '');
    if (typ === 'zweig' && last && (last.typ === 'frage' || last.typ === 'schritt')) { last.zweige.push(t); continue; }
    last = { typ, text: t, zweige: [] };
    out.push(last);
  }
  return out;
}

export function renderSchritte(text) {
  let n = 0;
  return parseKarte(text).map((s) => {
    if (s.typ === 'titel') { return html`<div class="k-titel">${s.text}</div>`; }
    if (s.typ === 'achtung') return html`<div class="k-achtung"><span aria-hidden="true">⚠</span> ${s.text}</div>`;
    if (s.typ === 'info') return html`<div class="k-info">${s.text}</div>`;
    const nr = s.typ === 'schritt' ? ++n : null;
    return html`<div class="k-schritt ${s.typ === 'frage' ? 'frage' : ''}">
      <span class="k-nr" aria-hidden="true">${s.typ === 'frage' ? '?' : nr}</span>
      <div class="k-body"><div>${s.text}</div>${s.zweige.length ? html`<div class="k-zweige">${s.zweige.map((z) => html`<div class="k-zweig">${z}</div>`)}</div>` : ''}</div>
    </div>`;
  });
}

// Vorauswahl fürs Logbuch, wenn man aus einer Karte heraus einen Einsatz erfasst
export function setVorauswahl(v) { sessionStorage.setItem('logbuchVorauswahl', JSON.stringify(v)); }
export function takeVorauswahl() {
  const v = sessionStorage.getItem('logbuchVorauswahl');
  sessionStorage.removeItem('logbuchVorauswahl');
  return v ? JSON.parse(v) : null;
}
