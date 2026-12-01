// Transforme le texte positionné d'un PDF (tableau Mot | Traduction | Définition | Exemple | Synonymes)
// en liste d'entrées. Fonction pure : testable sans pdf.js.
//
// pages : [{ items: [{ str, x, y }] }]  (coordonnées PDF : y croît vers le haut)

const COLONNES = [
  { cle: 'word', motifs: [/^mots?$/, /^word/, /^expression/] },
  { cle: 'fr', motifs: [/^traduction/, /^translation/] },
  { cle: 'def', motifs: [/^definition/] },
  { cle: 'example', motifs: [/^phrase/, /^exemple/, /^example/] },
  { cle: 'syns', motifs: [/^synonym/] },
];

const sansAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const norm = (s) => sansAccents(s).toLowerCase().trim();

// Regroupe les fragments en lignes (même y, à une tolérance près).
function lignes(items) {
  const tri = items
    .filter((it) => it.str && it.str.trim())
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const out = [];
  for (const it of tri) {
    const l = out[out.length - 1];
    if (l && Math.abs(l.y - it.y) <= 2.5) l.items.push(it);
    else out.push({ y: it.y, items: [it] });
  }
  for (const l of out) l.items.sort((a, b) => a.x - b.x);
  return out;
}

// Cherche la ligne d'en-tête et la position x de chaque colonne.
function enTete(ls) {
  for (let i = 0; i < ls.length; i++) {
    const xs = {};
    for (const it of ls[i].items) {
      const t = norm(it.str);
      for (const c of COLONNES) {
        if (xs[c.cle] === undefined && c.motifs.some((m) => m.test(t))) xs[c.cle] = it.x;
      }
    }
    // Le mot et la définition suffisent ; « Mot » est parfois illisible (texte sombre sur fond sombre).
    const trouvees = Object.keys(xs).length;
    if (xs.def !== undefined && trouvees >= 3) {
      if (xs.word === undefined) xs.word = -Infinity;
      return { index: i, xs };
    }
  }
  return null;
}

function colonneDe(x, bornes) {
  let col = bornes[0].cle;
  for (const b of bornes) if (x >= b.x - 6) col = b.cle;
  return col;
}

// Concatène des morceaux de texte en gérant les coupures « outward-\nlooking ».
function joindre(morceaux) {
  let s = '';
  for (const m of morceaux) {
    const t = m.trim();
    if (!t) continue;
    if (!s) s = t;
    else if (/[-‐‑]$/.test(s) && /^[a-z]/.test(t)) s += t;
    else s += ' ' + t;
  }
  return s.replace(/\s+/g, ' ').trim();
}

export function decouperSynonymes(s) {
  return s
    .split(/[,;\/]|\s+·\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function parseTable(pages) {
  const entrees = [];
  let bornes = null;

  for (const page of pages) {
    const ls = lignes(page.items);
    const h = enTete(ls);
    let debut = 0;
    if (h) {
      bornes = COLONNES.filter((c) => h.xs[c.cle] !== undefined)
        .map((c) => ({ cle: c.cle, x: h.xs[c.cle] }))
        .sort((a, b) => a.x - b.x);
      debut = h.index + 1;
    }
    if (!bornes) continue;

    const corps = ls.slice(debut);
    if (!corps.length) continue;

    // Dans une cellule, l'interligne vaut ~1,2 × la taille de police ; entre deux rangées
    // s'ajoute le padding des cellules. Au-delà de ~1,55 × la police : nouvelle rangée.
    const ecarts = [];
    for (let i = 1; i < corps.length; i++) ecarts.push(corps[i - 1].y - corps[i].y);
    const tailles = corps.flatMap((l) => l.items.map((it) => it.h || 0)).filter(Boolean).sort((a, b) => a - b);
    const police = tailles.length ? tailles[Math.floor(tailles.length / 2)] : 0;
    const seuil = police
      ? police * 1.55
      : ([...ecarts].sort((a, b) => a - b)[Math.floor(ecarts.length * 0.2)] || 0) * 1.45;

    let rangee = null;
    const rangees = [];
    corps.forEach((l, i) => {
      const nouvelle = i === 0 || ecarts[i - 1] > seuil;
      if (nouvelle) {
        rangee = {};
        rangees.push(rangee);
      }
      // Une ligne d'une cellule peut arriver en plusieurs fragments : on les recolle
      // sans espace quand ils se touchent (« pitfall » + « . »).
      const parCol = {};
      for (const it of l.items) (parCol[colonneDe(it.x, bornes)] ||= []).push(it);
      for (const [c, frags] of Object.entries(parCol)) {
        let s = '';
        let fin = null;
        for (const f of frags) {
          const colle = fin !== null && f.w !== undefined && f.x - fin < (f.h || 9) * 0.12;
          s = !s ? f.str : colle || /\s$/.test(s) || /^\s/.test(f.str) ? s + f.str : s + ' ' + f.str;
          fin = f.w !== undefined ? f.x + f.w : null;
        }
        (rangee[c] ||= []).push(s);
      }
    });

    for (const r of rangees) {
      const word = joindre(r.word || []);
      const def = joindre(r.def || []);
      if (!word || !def) continue; // pied de page, numéro de page…
      entrees.push({
        word,
        fr: joindre(r.fr || []),
        def,
        example: joindre(r.example || []),
        syns: decouperSynonymes(joindre(r.syns || [])),
      });
    }
  }
  return entrees;
}

export const cleDuMot = (w) => norm(w).replace(/\s+/g, ' ');
