// Dosisrechner: rechnet nur mit Werten aus dem Paket (medikament.rechner[]). Keine eigenen Werte.
// Eintrag: { id, titel, gruppe:"erw"|"kind"|"alle", weg, art?:"bolus"|"perfusor",
//            vonKg?, bisKg?, vonAlter?, bisAlter?            Anwendungsbereich (inklusive Grenzen)
//            regeln:[{ bisKg?, mgProKg?: n|[von,bis], mg?: n|[von,bis] }]   erste passende Regel gilt
//            max?:[{ unterKg?, mg }]                            erste passende Obergrenze gilt
//            perfusor?:{ ugProKgMin? } | { ugMin:{start,von,bis} } | { mlh:{von,bis} }
//            vergleich?:[{ quelle, text }]   nur Anzeige (andere Quellen)
//            einheit?:"ml"   Menge ist Volumen (z. B. Infusion): Regeln in ml bzw. ml/kg, keine Zubereitung
//            zubereitungen:[{ text, mgProMl, quelle }], quelle, wiederholung?, hinweis?, abweichung?,
//            tabelle?:{ titel, quelle, spalten[], zeilen[[...]] } }

const r3 = (x) => Math.round(x * 1000) / 1000;
export const zahl = (x, d = 3) => {
  const v = Math.round(x * 10 ** d) / 10 ** d;
  return v.toLocaleString('de-DE', { maximumFractionDigits: d });
};
export function fmtMg(mg) {
  if (mg >= 1000) return `${zahl(mg / 1000, 2)} g`;
  if (mg < 1) return `${zahl(mg, 3)} mg (${zahl(mg * 1000, 1)} µg)`;
  return `${zahl(mg, 2)} mg`;
}
export const fmtMl = (ml) => `${zahl(ml, 2)} ml`;

export function anwendbar(e, kg, alter) {
  const p = [];
  if (kg != null) {
    if (e.vonKg != null && kg < e.vonKg) p.push(`erst ab ${e.vonKg} kg`);
    if (e.bisKg != null && kg > e.bisKg) p.push(`nur bis ${e.bisKg} kg`);
  }
  if (alter != null) {
    if (e.vonAlter != null && alter < e.vonAlter) p.push(`erst ab ${e.vonAlter} Jahren`);
    if (e.bisAlter != null && alter > e.bisAlter) p.push(`nur bis ${e.bisAlter} Jahre`);
  }
  return p;
}

export function bereichText(e) {
  const t = [];
  if (e.vonKg != null || e.bisKg != null) t.push(e.vonKg != null && e.bisKg != null ? `${e.vonKg}–${e.bisKg} kg` : e.vonKg != null ? `ab ${e.vonKg} kg` : `bis ${e.bisKg} kg`);
  if (e.vonAlter != null || e.bisAlter != null) t.push(e.vonAlter != null && e.bisAlter != null ? `${e.vonAlter}–${e.bisAlter} J.` : e.vonAlter != null ? `ab ${e.vonAlter} J.` : `bis ${e.bisAlter} J.`);
  return t.join(' · ');
}

// Bolus: liefert { mg:[von,bis], weg:"Rechenweg", gekappt, ml:[{zub, ml:[von,bis]}] }
export function rechneBolus(e, kg) {
  const regel = (e.regeln || []).find((r) => r.bisKg == null || kg <= r.bisKg);
  if (!regel) return null;
  let mg, weg;
  if (regel.mgProKg != null) {
    const [a, b] = [].concat(regel.mgProKg, regel.mgProKg).slice(0, 2);
    mg = [r3(a * kg), r3(b * kg)];
    weg = `${a === b ? zahl(a, 4) : zahl(a, 4) + '–' + zahl(b, 4)} ${e.einheit === 'ml' ? 'ml' : 'mg'}/kg × ${zahl(kg, 1)} kg`;
  } else {
    mg = [].concat(regel.mg, regel.mg).slice(0, 2);
    weg = regel.bisKg != null ? `feste Dosis bis ${regel.bisKg} kg` : (e.regeln.length > 1 ? 'feste Dosis in diesem Gewichtsbereich' : 'feste Dosis');
  }
  let gekappt = null;
  const max = (e.max || []).find((m) => m.unterKg == null || kg < m.unterKg);
  if (max && mg[1] > max.mg) {
    gekappt = max.mg;
    mg = [Math.min(mg[0], max.mg), max.mg];
  }
  const ml = (e.zubereitungen || []).filter((z) => z.mgProMl > 0).map((z) => ({ zub: z, ml: mg.map((x) => r3(x / z.mgProMl)) }));
  return { mg, weg, gekappt, max, ml };
}

// Perfusor: ml/h = µg/min × 60 / (mg/ml × 1000)
export function rechnePerfusor(e, kg) {
  const p = e.perfusor || {};
  const raten = [];
  if (p.ugProKgMin != null) {
    if (kg == null) return null;
    raten.push({ name: `${zahl(p.ugProKgMin, 3)} µg/kg/min × ${zahl(kg, 1)} kg`, ugMin: r3(p.ugProKgMin * kg) });
  }
  if (p.mlh) {
    const z = (e.zubereitungen || [])[0];
    if (z) for (const [name, v] of [['Laufrate von', p.mlh.von], ['Laufrate bis', p.mlh.bis]]) raten.push({ name, ugMin: r3((v * z.mgProMl * 1000) / 60) });
  }
  if (p.ugMin) {
    raten.push({ name: 'Start', ugMin: p.ugMin.start });
    raten.push({ name: 'Bereich von', ugMin: p.ugMin.von });
    raten.push({ name: 'Bereich bis', ugMin: p.ugMin.bis });
  }
  return raten.map((r) => ({ ...r, mlh: (e.zubereitungen || []).map((z) => ({ zub: z, mlh: r3((r.ugMin * 60) / (z.mgProMl * 1000)) })) }));
}

// Welche Tabellenzeile passt zum Gewicht? (erste Spalte: Zahl, "bis X" oder ">X")
export function passendeZeile(zeilen, kg) {
  if (kg == null) return -1;
  let best = -1, diff = Infinity;
  zeilen.forEach((z, i) => {
    const s = String(z[0]).trim().replace(',', '.');
    let m;
    if ((m = s.match(/^bis\s*([\d.]+)/i))) { if (kg <= +m[1] && diff > 0) { best = i; diff = 0; } return; }
    if ((m = s.match(/^>\s*([\d.]+)/))) { if (kg > +m[1] && diff > 0) { best = i; diff = 0; } return; }
    const n = parseFloat(s);
    if (!isNaN(n) && Math.abs(n - kg) < diff) { best = i; diff = Math.abs(n - kg); }
  });
  return best;
}
