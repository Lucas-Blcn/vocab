// Logique des jeux (pure) : tirages et vérifications.
import { melanger } from './srs.js';

const n = (s) => s.toLowerCase().trim();

// Les mots les moins bien connus ont plus de chances de sortir.
export function tirer(cartes, k, filtre = () => true) {
  const pool = cartes.filter(filtre).map((c) => ({ c, p: Math.random() ** (1 / (7 - Math.min(c.box || 0, 6))) }));
  return pool.sort((a, b) => b.p - a.p).slice(0, k).map((x) => x.c);
}

export const CHAMPS_RELIER = {
  def: { label: 'Définition', valeur: (c) => c.def },
  syns: { label: 'Synonymes', valeur: (c) => (c.syns || []).join(', ') },
  fr: { label: 'Traduction', valeur: (c) => c.fr },
};

// Une manche « Relier » : k mots et leurs k réponses, mélangées.
export function mancheRelier(cartes, champ = 'def', k = 4) {
  const val = CHAMPS_RELIER[champ].valeur;
  const choisies = tirer(cartes, k, (c) => !!val(c));
  if (choisies.length < 2) return null;
  return {
    mots: melanger(choisies.map((c) => ({ id: c.id, texte: c.word }))),
    reponses: melanger(choisies.map((c) => ({ id: c.id, texte: val(c) }))),
  };
}

// Une question « Synonymes » : 1 à 3 bons synonymes parmi `total` propositions.
export function questionSynonymes(carte, cartes, total = 6) {
  const siens = new Set([...(carte.syns || []).map(n), n(carte.word)]);
  const bons = melanger(carte.syns || []).slice(0, Math.min(3, (carte.syns || []).length));
  if (!bons.length) return null;
  const vus = new Set();
  const leurres = melanger(
    cartes
      .filter((c) => c.id !== carte.id)
      .flatMap((c) => c.syns || [])
      .filter((s) => !siens.has(n(s)) && !vus.has(n(s)) && vus.add(n(s)))
  ).slice(0, total - bons.length);
  if (leurres.length < 2) return null;
  return {
    carte,
    options: melanger([...bons.map((t) => ({ texte: t, bon: true })), ...leurres.map((t) => ({ texte: t, bon: false }))]),
    nbBons: bons.length,
  };
}

export function serieSynonymes(cartes, k = 8) {
  return tirer(cartes, k, (c) => c.syns?.length)
    .map((c) => questionSynonymes(c, cartes))
    .filter(Boolean);
}

// Juste si toutes les bonnes options sont cochées et aucune mauvaise.
export const reponseJuste = (q, choisis) =>
  q.options.every((o, i) => o.bon === choisis.has(i));
