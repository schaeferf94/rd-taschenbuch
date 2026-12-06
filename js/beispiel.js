// Beispielpaket mit reinen PLATZHALTER-Inhalten. Nicht klinisch geprüft, keine echten Dosen.
// Dient nur dazu, die App auszuprobieren, bis echte SOP-/Taschenkarten-Inhalte vorliegen.

export const BEISPIEL_MANIFEST = {
  format: 'rdpaket',
  formatVersion: 1,
  id: 'beispiel',
  name: 'Beispielpaket (Platzhalter)',
  version: '0.1',
  gueltigAb: '2026-12-01',
  herausgeber: 'Platzhalter, keine echten Inhalte',
  hinweis: 'Alle Angaben sind Platzhalter und nicht klinisch geprüft.'
};

const P = 'Platzhalter';
export const BEISPIEL_MEDIKAMENTE = [
  {
    id: 'adrenalin', name: 'Adrenalin', wirkstoff: 'Epinephrin', handelsnamen: ['Suprarenin'], synonyme: ['Epinephrin'],
    gruppe: 'Katecholamin', vorhaltung: `${P}: Ampulle X mg / Y ml`,
    kiHervorgehoben: `${P}: kritische Kontraindikation aus der SOP`,
    indikationen: `${P}: Indikation A, Indikation B`,
    kontraindikationen: `${P}: Kontraindikationen laut SOP`,
    uaw: `${P}: unerwünschte Wirkungen laut SOP`,
    hinweise: `${P}: Lagerung, Besonderheiten`,
    dosierungen: [
      { gruppe: 'erw', indikation: 'Indikation A', dosis: `${P}: X mg`, weg: 'i.v./i.o.', freigabe: 'NotSan (Beispiel)', quelle: 'SOP' },
      { gruppe: 'kind', indikation: 'Indikation A', dosis: `${P}: X mg/kg`, weg: 'i.v./i.o.', freigabe: 'NotSan (Beispiel)', quelle: 'Taschenkarte' }
    ],
    quelle: 'Beispielpaket 0.1'
  },
  {
    id: 'amiodaron', name: 'Amiodaron', wirkstoff: 'Amiodaron', handelsnamen: ['Cordarex'], synonyme: [],
    gruppe: 'Antiarrhythmikum', vorhaltung: `${P}: Ampulle`,
    kiHervorgehoben: '', indikationen: `${P}`, kontraindikationen: `${P}`, uaw: `${P}`, hinweise: '',
    dosierungen: [{ gruppe: 'erw', indikation: 'Indikation A', dosis: `${P}: X mg`, weg: 'i.v.', freigabe: 'NotSan (Beispiel)', quelle: 'SOP' }],
    quelle: 'Beispielpaket 0.1'
  },
  {
    id: 'glukose', name: 'Glukose 40 %', wirkstoff: 'Glukose', handelsnamen: [], synonyme: ['Glucose', 'Dextrose'],
    gruppe: 'Zucker', vorhaltung: `${P}: Ampulle`,
    kiHervorgehoben: '', indikationen: `${P}: Hypoglykämie`, kontraindikationen: `${P}`, uaw: `${P}`, hinweise: '',
    dosierungen: [{ gruppe: 'erw', indikation: 'Hypoglykämie', dosis: `${P}: X g`, weg: 'i.v.', freigabe: 'NotSan (Beispiel)', quelle: 'SOP' }],
    quelle: 'Beispielpaket 0.1'
  },
  {
    id: 'salbutamol', name: 'Salbutamol', wirkstoff: 'Salbutamol', handelsnamen: ['Sultanol'], synonyme: [],
    gruppe: 'Beta-2-Sympathomimetikum', vorhaltung: `${P}: Fertiginhalat`,
    kiHervorgehoben: '', indikationen: `${P}: Bronchospasmus`, kontraindikationen: `${P}`, uaw: `${P}: Tachykardie, Tremor`, hinweise: '',
    dosierungen: [{ gruppe: 'erw', indikation: 'Bronchospasmus', dosis: `${P}: X mg`, weg: 'inhalativ', freigabe: 'NotSan (Beispiel)', quelle: 'SOP' }],
    quelle: 'Beispielpaket 0.1'
  }
];

export const BEISPIEL_MASSNAHMEN = [
  ['i.v.-Zugang', 'Zugang'], ['i.o.-Zugang', 'Zugang'], ['Larynxtubus', 'Atemweg'], ['Endotracheale Intubation', 'Atemweg'],
  ['Beutel-Masken-Beatmung', 'Atemweg'], ['Thoraxkompression', 'Reanimation'], ['Defibrillation', 'Reanimation'],
  ['12-Kanal-EKG', 'Diagnostik'], ['Blutzuckermessung', 'Diagnostik'], ['Beckenschlinge', 'Trauma'],
  ['Tourniquet', 'Trauma'], ['Vakuummatratze', 'Trauma'], ['Kardioversion', 'Kardio'], ['Externer Schrittmacher', 'Kardio']
].map(([name, kategorie]) => ({ id: 'm-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, kategorie }));

export const BEISPIEL_DOKUMENTE = [
  {
    id: 'algo-rea-erw', titel: 'Reanimation Erwachsene (Platzhalter)', typ: 'algorithmus', stichworte: ['rea', 'cpr', 'herzstillstand', 'kammerflimmern'], datei: 'pdf/rea.pdf',
    karte: {
      merke: 'Platzhalter: Kernaussage der SOP',
      text: [
        'Bewusstsein und Atmung prüfen',
        'CPR 30:2 beginnen, Defi anschließen',
        '? Rhythmus schockbar?',
        '> Ja: Schock, sofort CPR 2 min',
        '> Nein: CPR 2 min',
        'Zugang i.v. oder i.o.',
        'Medikamente laut SOP (Platzhalter)',
        '! Platzhalter: Unterbrechungen der Thoraxkompression kurz halten',
        '# Reversible Ursachen',
        'i Platzhalter: Liste laut SOP'
      ].join('\n'),
      medikamente: ['adrenalin', 'amiodaron'],
      massnahmen: ['Thoraxkompression', 'Defibrillation', 'i.v.-Zugang', 'i.o.-Zugang', 'Larynxtubus', 'Beutel-Masken-Beatmung']
    }
  },
  {
    id: 'algo-anaphylaxie', titel: 'Anaphylaxie (Platzhalter)', typ: 'algorithmus', stichworte: ['allergie', 'schock'], datei: 'pdf/anaphylaxie.pdf',
    karte: {
      text: 'Allergen entfernen, wenn möglich\n? Stadium (Platzhalter)\n> Leicht: Maßnahmen laut SOP\n> Schwer: Maßnahmen laut SOP\nMedikamente laut SOP (Platzhalter)\n! Platzhalter-Warnhinweis',
      medikamente: ['adrenalin', 'salbutamol'],
      massnahmen: ['i.v.-Zugang']
    }
  },
  { id: 'schema-abcde', titel: 'ABCDE-Schema (Platzhalter)', typ: 'schema', stichworte: ['abcde', 'primary survey', 'untersuchung'], datei: 'pdf/abcde.pdf',
    karte: { text: 'A – Airway: Atemweg frei?\nB – Breathing: Atmung, SpO2\nC – Circulation: Puls, Rekap, Blutung\nD – Disability: GCS, Pupillen, BZ\nE – Exposure: Entkleiden, Wärmeerhalt', medikamente: [], massnahmen: ['Blutzuckermessung', '12-Kanal-EKG'] } }
];

// Erzeugt ein einfaches einseitiges PDF mit ein paar Textzeilen (nur ASCII/Latin-1).
export function platzhalterPdf(titel, zeilen = []) {
  const escPdf = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const lines = [titel, '', 'PLATZHALTER - keine echten Inhalte', '', ...zeilen];
  let y = 780;
  const text = lines.map((l, i) => {
    const size = i === 0 ? 22 : 13;
    const t = `BT /F1 ${size} Tf 56 ${y} Td (${escPdf(l)}) Tj ET`;
    y -= i === 0 ? 34 : 20;
    return t;
  }).join('\n');
  const box = '0.04 0.39 0.84 RG 3 w 40 40 515 762 re S';
  const content = box + '\n' + text;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  ];
  let out = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

export function beispielDateien() {
  return {
    'pdf/rea.pdf': platzhalterPdf('Reanimation Erwachsene', ['1. Bewusstsein / Atmung pruefen', '2. CPR 30:2, Defi anschliessen', '3. Rhythmus beurteilen', '   schockbar / nicht schockbar', '4. Medikamente laut SOP (Platzhalter)']),
    'pdf/anaphylaxie.pdf': platzhalterPdf('Anaphylaxie', ['Stadieneinteilung (Platzhalter)', 'Massnahmen laut SOP (Platzhalter)']),
    'pdf/abcde.pdf': platzhalterPdf('ABCDE-Schema', ['A - Airway', 'B - Breathing', 'C - Circulation', 'D - Disability', 'E - Exposure / Environment'])
  };
}
