// Répétition espacée façon Leitner.
// box 0 = jamais vue. Boîtes 1→6 : la carte revient après 1, 2, 4, 8, 16, 32 jours.
// « Je savais » → boîte suivante. « À revoir » → retour en boîte 1 (revient demain).

export const INTERVALLES = [0, 1, 2, 4, 8, 16, 32];
export const BOITE_MAX = INTERVALLES.length - 1;

export function jour(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10); // AAAA-MM-JJ, heure locale
}

export function ajouterJours(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return jour(d);
}

export function noter(carte, savais, aujourdhui = jour()) {
  const box = savais ? Math.min((carte.box || 0) + 1, BOITE_MAX) : 1;
  return {
    ...carte,
    box,
    due: ajouterJours(aujourdhui, INTERVALLES[box]),
    seen: (carte.seen || 0) + 1,
    ok: (carte.ok || 0) + (savais ? 1 : 0),
    lastSeen: aujourdhui,
  };
}

export const estDue = (c, aujourdhui = jour()) => c.box > 0 && c.due <= aujourdhui;
export const estNouvelle = (c) => !c.box;
export const estMaitrisee = (c) => c.box >= 5;

// Session du soir : les cartes dues (les plus en retard d'abord), puis des nouvelles,
// dans l'ordre d'import, jusqu'à `nouvelles` par soir.
export function sessionDuSoir(cartes, { nouvelles = 10, aujourdhui = jour(), dejaIntroduites = 0 } = {}) {
  const dues = cartes.filter((c) => estDue(c, aujourdhui)).sort((a, b) => a.due.localeCompare(b.due));
  const reste = Math.max(0, nouvelles - dejaIntroduites);
  const neuves = cartes
    .filter(estNouvelle)
    .sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0) || (a.order || 0) - (b.order || 0))
    .slice(0, reste);
  return [...dues, ...melanger(neuves)];
}

export function melanger(t) {
  const a = [...t];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
