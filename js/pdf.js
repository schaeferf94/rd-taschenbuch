// PDF-Anzeige und Textauszug mit pdf.js (lokal mitgeliefert, offline-fähig).
let lib;
async function pdfjs() {
  if (!lib) {
    lib = await import('../vendor/pdfjs/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  }
  return lib;
}

async function load(blob) {
  const { getDocument } = await pdfjs();
  const data = new Uint8Array(await blob.arrayBuffer());
  return getDocument({ data, isEvalSupported: false }).promise;
}

// Zeichnet alle Seiten als Canvas in container.
export async function renderPdf(blob, container) {
  const doc = await load(blob);
  container.innerHTML = '';
  const width = Math.max(container.clientWidth, 320);
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    // doppelte Auflösung, damit Zoom scharf bleibt
    const scale = (width / base.width) * dpr * 2;
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    canvas.setAttribute('aria-label', `Seite ${n} von ${doc.numPages}`);
    container.appendChild(canvas);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, canvas }).promise;
  }
  return doc.numPages;
}

// Extrahiert den Text (für die Volltextsuche). Gibt '' zurück, wenn es nicht klappt (z. B. Scan ohne Text).
export async function extractText(blob, maxPages = 60) {
  try {
    const doc = await load(blob);
    const parts = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const tc = await page.getTextContent();
      parts.push(tc.items.map((i) => i.str).join(' '));
    }
    return parts.join('\n');
  } catch (e) {
    console.warn('Textauszug fehlgeschlagen', e);
    return '';
  }
}
