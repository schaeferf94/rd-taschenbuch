// Vollständige Datensicherung als ZIP (.rdbackup): daten.json + alle PDFs.
// Wiederherstellen ersetzt ALLE Daten auf diesem Gerät. So kommen Daten auch vom iPhone auf den Mac und zurück.
import { STORES, all, clear, putMany, setSetting } from './db.js';
import { invalidate } from './search.js';

const { zipSync, unzipSync, strToU8, strFromU8 } = window.fflate;

export async function exportBackup() {
  const daten = { format: 'rdbackup', formatVersion: 1, erstellt: new Date().toISOString(), stores: {} };
  const files = {};
  for (const s of STORES) {
    const items = await all(s);
    daten.stores[s] = [];
    for (const it of items) {
      const copy = { ...it };
      if (s === 'settings' && it.key === 'letztesBackup') continue;
      if (copy.pdf instanceof Blob) {
        const name = `pdf/${s}-${String(it.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
        files[name] = new Uint8Array(await copy.pdf.arrayBuffer());
        copy.pdf = { datei: name };
      }
      daten.stores[s].push(copy);
    }
  }
  files['daten.json'] = strToU8(JSON.stringify(daten));
  const blob = new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
  await setSetting('letztesBackup', daten.erstellt);
  const stamp = daten.erstellt.slice(0, 10);
  return { blob, filename: `rd-taschenbuch-backup-${stamp}.rdbackup` };
}

export async function restoreBackup(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  let files;
  try { files = unzipSync(buf); } catch (e) { throw new Error('Datei ist keine Sicherung (.rdbackup).'); }
  if (!files['daten.json']) throw new Error('daten.json fehlt in der Sicherung.');
  const daten = JSON.parse(strFromU8(files['daten.json']));
  if (daten.format !== 'rdbackup') throw new Error('Unbekanntes Sicherungsformat.');
  for (const s of STORES) {
    const items = (daten.stores[s] || []).map((it) => {
      if (it.pdf && it.pdf.datei) {
        const bytes = files[it.pdf.datei];
        return { ...it, pdf: bytes ? new Blob([bytes], { type: 'application/pdf' }) : null };
      }
      return it;
    });
    await clear(s);
    await putMany(s, items);
  }
  invalidate();
  return daten;
}
