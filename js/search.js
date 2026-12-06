// Stichwortsuche über Dokumente, Medikamente und Maßnahmen.
// Ignoriert Groß/Klein, Umlaute (ä=ae=a) und Akzente; findet Wortanfänge.
import { all } from './db.js';

export function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function words(...parts) {
  return norm(parts.flat(2).filter(Boolean).join(' ')).split(' ').filter(Boolean);
}

let index = null;
export function invalidate() { index = null; }

async function build() {
  const [doks, meds, mass, pakete] = await Promise.all([all('dokumente'), all('medikamente'), all('massnahmen'), all('pakete')]);
  const art = new Map(pakete.map((p) => [p.id, p.art]));
  const bonus = (o) => (art.get(o.paketId) === 'bereich' ? 2 : !o.paketId || art.get(o.paketId) !== 'nachschlagen' ? 1 : 0);
  const items = [];
  for (const d of doks) {
    items.push({
      kind: 'dokument', id: d.id, title: d.titel, sub: d.typ, obj: d,
      strong: words(d.titel, d.stichworte),
      weak: words(d.text ? d.text.slice(0, 200000) : '', d.karte?.text, d.karte?.merke, d.karte?.massnahmen)
    });
  }
  for (const m of meds) {
    items.push({
      kind: 'medikament', id: m.id, title: m.name, sub: [m.wirkstoff, (m.handelsnamen || []).join(', ')].filter(Boolean).join(' · '), obj: m,
      strong: words(m.name, m.wirkstoff, m.handelsnamen, m.synonyme, m.gruppe),
      weak: words(m.indikationen, m.kontraindikationen, m.uaw, (m.dosierungen || []).map((x) => x.indikation))
    });
  }
  for (const x of mass) {
    items.push({ kind: 'massnahme', id: x.id, title: x.name, sub: x.kategorie || 'Maßnahme', obj: x, strong: words(x.name, x.synonyme, x.kategorie), weak: [] });
  }
  for (const it of items) { it.strongSet = new Set(it.strong); it.weakSet = new Set(it.weak); it.bonus = bonus(it.obj); }
  return items;
}

function matchWord(set, q) {
  if (set.has(q)) return 3;
  for (const w of set) if (w.startsWith(q)) return 2;
  if (q.length >= 4) for (const w of set) if (w.includes(q)) return 1;
  return 0;
}

export async function search(query) {
  const qs = words(query);
  if (!qs.length) return [];
  if (!index) index = await build();
  const res = [];
  for (const it of index) {
    let score = 0;
    let ok = true;
    for (const q of qs) {
      const s = matchWord(it.strongSet, q) * 3 + matchWord(it.weakSet, q);
      if (!s) { ok = false; break; }
      score += s;
    }
    if (ok) res.push({ ...it, score: score + it.bonus });
  }
  res.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'de'));
  return res;
}
