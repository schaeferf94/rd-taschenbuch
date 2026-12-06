// Inhaltspakete (.rdpaket) = ZIP mit
//   manifest.json      { format:"rdpaket", formatVersion:1, id, name, version, gueltigAb, herausgeber }
//   medikamente.json   [ { id, name, wirkstoff, handelsnamen[], synonyme[], gruppe, vorhaltung, kiHervorgehoben,
//                          indikationen, kontraindikationen, uaw, hinweise, dosierungen:[{gruppe:"erw"|"kind", indikation, dosis, weg, freigabe, quelle}] } ]
//   dokumente.json     [ { id, titel, typ:"algorithmus"|"schema"|"sop"|"sonstiges", stichworte[], datei:"pdf/xyz.pdf",
//                          karte?: { text, merke, medikamente:[medId], massnahmen:[Name], dosisFilter?:{medId:"Indikation|…"} } } ]   (Kartenformat: js/karte.js)
//   massnahmen.json    [ { id, name, kategorie } ]
//   pdf/…              die PDFs
// Ein Paket mit gleicher id ersetzt beim Import das alte. Eigene Uploads (ohne paketId) bleiben unberührt.
import { all, put, del, putMany } from './db.js';
import { invalidate } from './search.js';
import { extractText } from './pdf.js';
import { BEISPIEL_MANIFEST, BEISPIEL_MEDIKAMENTE, BEISPIEL_DOKUMENTE, BEISPIEL_MASSNAHMEN, beispielDateien } from './beispiel.js';

const { unzipSync, zipSync, strToU8, strFromU8 } = window.fflate;

function readJson(files, name, fallback) {
  const f = files[name];
  if (!f) return fallback;
  try { return JSON.parse(strFromU8(f)); } catch (e) { throw new Error(`${name} ist kein gültiges JSON`); }
}

export async function removePaket(id) {
  for (const store of ['dokumente', 'medikamente', 'massnahmen']) {
    const items = await all(store);
    for (const it of items) if (it.paketId === id) await del(store, it.id);
  }
  await del('pakete', id);
  invalidate();
}

// files: { pfad: Uint8Array }
export async function installPaket(files, onProgress = () => {}) {
  const manifest = readJson(files, 'manifest.json', null);
  if (!manifest || manifest.format !== 'rdpaket') throw new Error('Keine gültige Paketdatei (manifest.json fehlt).');
  if ((manifest.formatVersion || 1) > 1) throw new Error('Paket ist für eine neuere App-Version.');
  const pid = String(manifest.id || 'paket');
  const meds = readJson(files, 'medikamente.json', []);
  const doks = readJson(files, 'dokumente.json', []);
  const mass = readJson(files, 'massnahmen.json', []);

  await removePaket(pid);
  const pre = (id) => `${pid}:${id}`;
  await putMany('medikamente', meds.map((m) => {
    const bytes = m.datei ? files[m.datei] : null;
    return { ...m, id: pre(m.id), paketId: pid, pdf: bytes ? new Blob([bytes], { type: 'application/pdf' }) : null };
  }));
  await putMany('massnahmen', mass.map((m) => ({ ...m, id: pre(m.id), paketId: pid })));
  let i = 0;
  for (const d of doks) {
    onProgress(`Dokument ${++i} von ${doks.length}`);
    const bytes = d.datei ? files[d.datei] : null;
    const pdf = bytes ? new Blob([bytes], { type: 'application/pdf' }) : null;
    const text = pdf ? await extractText(pdf) : '';
    const karte = d.karte ? {
      ...d.karte,
      medikamente: (d.karte.medikamente || []).map(pre),
      dosisFilter: Object.fromEntries(Object.entries(d.karte.dosisFilter || {}).map(([k, v]) => [pre(k), v]))
    } : null;
    await put('dokumente', { id: pre(d.id), titel: d.titel, typ: d.typ || 'sonstiges', stichworte: d.stichworte || [], pdf, text, karte, quelle: d.quelle || '', paketId: pid, ord: i, erstellt: new Date().toISOString() });
  }
  await put('pakete', { ...manifest, id: pid, importiert: new Date().toISOString(), anzahl: { medikamente: meds.length, dokumente: doks.length, massnahmen: mass.length } });
  invalidate();
  return manifest;
}

export async function importPaketFile(file, onProgress) {
  const buf = new Uint8Array(await file.arrayBuffer());
  let files;
  try { files = unzipSync(buf); } catch (e) { throw new Error('Datei ist kein ZIP/.rdpaket.'); }
  return installPaket(files, onProgress);
}

function beispielFiles() {
  return {
    'manifest.json': strToU8(JSON.stringify(BEISPIEL_MANIFEST, null, 2)),
    'medikamente.json': strToU8(JSON.stringify(BEISPIEL_MEDIKAMENTE, null, 2)),
    'dokumente.json': strToU8(JSON.stringify(BEISPIEL_DOKUMENTE, null, 2)),
    'massnahmen.json': strToU8(JSON.stringify(BEISPIEL_MASSNAHMEN, null, 2)),
    ...beispielDateien()
  };
}

export const installBeispiel = (onProgress) => installPaket(beispielFiles(), onProgress);

// Liefert das Beispielpaket als Datei, damit man das Format sehen/als Vorlage nutzen kann.
export function beispielPaketBlob() {
  return new Blob([zipSync(beispielFiles())], { type: 'application/zip' });
}

// Reihenfolge: Bereichspaket (art "bereich") zuerst, dann Pakete mit Medikamenten, dann Nachschlage-Pakete.
// Liefert Map paketId -> { name, art, rang }. Eigene Inhalte (ohne paketId) unter "".
export async function paketInfo() {
  const map = new Map([['', { name: 'Eigene Inhalte', art: 'eigen', rang: 3 }]]);
  for (const p of await all('pakete')) map.set(p.id, { name: p.name, art: p.art || 'ausbildung', rang: p.art === 'bereich' ? 0 : p.art === 'nachschlagen' ? 2 : 1 });
  return map;
}
export function gruppiere(items, info) {
  const g = new Map();
  for (const it of items) { const k = it.paketId || ''; if (!g.has(k)) g.set(k, []); g.get(k).push(it); }
  return [...g.entries()].map(([k, list]) => ({ id: k, ...(info.get(k) || { name: k, rang: 2 }), list }))
    .sort((a, b) => a.rang - b.rang || a.name.localeCompare(b.name, 'de'));
}
