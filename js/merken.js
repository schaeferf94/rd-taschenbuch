// Favoriten und "zuletzt geöffnet"
import { getSetting, setSetting, get } from './db.js';

const key = (kind, id) => `${kind}:${id}`;

export async function favoriten() { return getSetting('favoriten', []); }
export async function istFavorit(kind, id) { return (await favoriten()).includes(key(kind, id)); }
export async function toggleFavorit(kind, id) {
  const f = await favoriten();
  const k = key(kind, id);
  const neu = f.includes(k) ? f.filter((x) => x !== k) : [k, ...f];
  await setSetting('favoriten', neu);
  return neu.includes(k);
}

export async function merkeGeoeffnet(kind, id) {
  const z = (await getSetting('zuletzt', [])).filter((x) => x !== key(kind, id));
  z.unshift(key(kind, id));
  await setSetting('zuletzt', z.slice(0, 8));
}

// Löst "kind:id"-Schlüssel zu Objekten auf; verwaiste Einträge fallen weg.
export async function aufloesen(keys) {
  const out = [];
  for (const k of keys) {
    const i = k.indexOf(':');
    const kind = k.slice(0, i);
    const id = k.slice(i + 1);
    const store = kind === 'medikament' ? 'medikamente' : 'dokumente';
    const obj = await get(store, id);
    if (obj) out.push({ kind, id, obj, title: obj.titel || obj.name });
  }
  return out;
}
