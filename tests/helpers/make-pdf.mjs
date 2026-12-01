// Générateur minimal de PDF « tableau de vocabulaire » pour les tests :
// paysage A4, en-tête répété à chaque page, cellules multi-lignes (retour à la ligne approximatif).
// Usage : node tests/helpers/make-pdf.mjs entree.json sortie.pdf
import { readFileSync, writeFileSync } from 'node:fs';

const W = 842, H = 595, M = 30, FS = 9, LH = 11, PAD = 6;
const COLS = [0.12, 0.17, 0.24, 0.25, 0.22];
const HEAD = ['Mot', 'Traduction (FR)', 'Définition en anglais', "Phrase d'exemple", 'Synonymes'];

// WinAnsi : Latin-1 + quelques signes typographiques.
const WIN = { '—': 0x97, '–': 0x96, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94 };
const enc = (s) =>
  [...s].map((c) => {
    const code = WIN[c] ?? c.charCodeAt(0);
    const ch = String.fromCharCode(code);
    return ch === '(' || ch === ')' || ch === '\\' ? '\\' + ch : ch;
  }).join('');

const larg = (s) => s.length * FS * 0.5; // approximation suffisante pour couper les lignes
function wrap(s, max) {
  const out = [];
  let l = '';
  for (const mot of s.split(' ')) {
    const t = l ? l + ' ' + mot : mot;
    if (larg(t) > max && l) { out.push(l); l = mot; } else l = t;
  }
  if (l) out.push(l);
  return out;
}

export function makePdf(rows) {
  const tw = W - 2 * M;
  const xs = [];
  COLS.reduce((acc, f) => (xs.push(M + acc * tw), acc + f), 0);
  const widths = COLS.map((f) => f * tw - 2 * PAD);

  const pages = [];
  let ops = [], y;
  const nouvellePage = (titre) => {
    ops = [];
    pages.push(ops);
    y = H - M;
    if (titre) { ops.push(`BT /F2 14 Tf ${W / 2 - 150} ${y - 14} Td (${enc('Tableau Récapitulatif de Vocabulaire Anglais')}) Tj ET`); y -= 34; }
    ops.push(`0.12 0.23 0.54 rg ${M} ${y - 22} ${tw} 22 re f`);
    HEAD.forEach((h, i) => ops.push(`${i === 0 ? '0.1 0.1 0.1' : '1 1 1'} rg BT /F2 ${FS} Tf ${xs[i] + PAD} ${y - 15} Td (${enc(h)}) Tj ET`));
    ops.push('0 0 0 rg');
    y -= 22;
  };
  nouvellePage(true);

  for (const r of rows) {
    const cells = r.map((txt, i) => wrap(txt, widths[i]));
    const n = Math.max(...cells.map((c) => c.length));
    const h = n * LH + 2 * PAD;
    if (y - h < M) nouvellePage(false);
    cells.forEach((lines, i) => {
      const font = i === 0 ? '/F2' : i === 3 ? '/F3' : '/F1';
      lines.forEach((l, k) => ops.push(`BT ${font} ${FS} Tf ${xs[i] + PAD} ${y - PAD - FS - k * LH} Td (${enc(l)}) Tj ET`));
    });
    ops.push(`0.8 0.85 0.9 RG ${M} ${y - h} ${tw} ${h} re S`);
    y -= h;
  }
  // Numéro de page en pied (doit être ignoré par le parseur)
  pages.forEach((p, i) => p.push(`BT /F1 8 Tf ${W - M - 20} 15 Td (${i + 1}) Tj ET`));

  const objs = [];
  const add = (s) => (objs.push(s), objs.length);
  const fonts = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique'].map((f) =>
    add(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`));
  const pagesId = objs.length + 1 + pages.length * 2;
  const kids = pages.map((p) => {
    const content = p.join('\n');
    const c = add(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
    return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${c} 0 R /Resources << /Font << /F1 ${fonts[0]} 0 R /F2 ${fonts[1]} 0 R /F3 ${fonts[2]} 0 R >> >> >>`);
  });
  add(`<< /Type /Pages /Kids [${kids.map((k) => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`);
  const cat = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let out = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [, , inp, outp] = process.argv;
  if (inp && outp) writeFileSync(outp, makePdf(JSON.parse(readFileSync(inp, 'utf8'))));
}
