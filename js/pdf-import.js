// Extraction du texte positionné d'un PDF avec pdf.js, puis analyse du tableau.
import { parseTable } from './parse-table.js';

let pdfjs = null;
async function charger() {
  if (!pdfjs) {
    pdfjs = await import('../vendor/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
  }
  return pdfjs;
}

export async function extrairePages(buffer) {
  const lib = await charger();
  const doc = await lib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const contenu = await page.getTextContent();
    pages.push({
      items: contenu.items
        .filter((it) => 'str' in it)
        .map((it) => ({
          str: it.str,
          x: it.transform[4],
          y: it.transform[5],
          h: Math.hypot(it.transform[2], it.transform[3]),
          w: it.width,
        })),
    });
  }
  await doc.destroy();
  return pages;
}

export async function lirePdf(fichier) {
  const pages = await extrairePages(await fichier.arrayBuffer());
  return parseTable(pages);
}
