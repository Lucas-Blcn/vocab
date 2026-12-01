import * as db from './db.js';
import { lirePdf } from './pdf-import.js';
import { jour, ajouterJours, noter, sessionDuSoir, estNouvelle, estMaitrisee, BOITE_MAX } from './srs.js';
import { mancheRelier, serieSynonymes, reponseJuste, CHAMPS_RELIER } from './games.js';

// pdf.js 4 a besoin de Promise.withResolvers (iOS < 17.4).
Promise.withResolvers ??= function () {
  let resolve, reject;
  const promise = new Promise((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
};

const app = document.getElementById('app');
const nav = document.getElementById('nav');

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

const IC = {
  x: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  lune: '<svg class="lune" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/><path d="M17 3.5v3M15.5 5h3" stroke-width="1"/></svg>',
  relier: '<svg class="ic" viewBox="0 0 24 24"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H12a3 3 0 0 1 3 3v3a3 3 0 0 0 3 3v.5"/></svg>',
  syn: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 7h11M4 12h7M4 17h9"/><path d="m15 15 2.5 2.5L21 13"/></svg>',
  pdf: '<svg class="ic" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5M12 18v-6M9.5 14.5 12 12l2.5 2.5"/></svg>',
  loupe: '<svg class="ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
  retour: '<svg class="ic" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
};

let cartes = [];
let reglages = { nouvelles: 10, sens: 'en-fr' };
const recharger = async () => (cartes = await db.toutesLesCartes());

// ---------------------------------------------------------------------------
// Petits utilitaires d'interface
// ---------------------------------------------------------------------------
let toastTimer;
function toast(msg, erreur = false) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast' + (erreur ? ' erreur' : '');
  t.setAttribute('role', 'status');
  t.textContent = msg;
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 4200);
}

function feuille(html, onMonte) {
  const voile = document.createElement('div');
  voile.className = 'voile';
  const f = document.createElement('div');
  f.className = 'feuille';
  f.setAttribute('role', 'dialog');
  f.setAttribute('aria-modal', 'true');
  f.innerHTML = '<div class="poignee"></div>' + html;
  const fermer = () => { voile.remove(); f.remove(); document.removeEventListener('keydown', echap); };
  const echap = (e) => e.key === 'Escape' && fermer();
  voile.onclick = fermer;
  document.addEventListener('keydown', echap);
  document.body.append(voile, f);
  onMonte?.(f, fermer);
  return fermer;
}

function confirmer(question, libelle = 'Supprimer') {
  return new Promise((ok) => {
    feuille(`
      <h2>${esc(question)}</h2>
      <div class="bas"><button class="btn btn-danger btn-plein" data-oui>${esc(libelle)}</button>
      <button class="btn btn-fantome btn-plein" data-non>Annuler</button></div>`, (f, ferme) => {
      f.querySelector('[data-oui]').onclick = () => { ferme(); ok(true); };
      f.querySelector('[data-non]').onclick = () => { ferme(); ok(false); };
    });
  });
}

const niveau = (box) => `<span class="niveau" aria-label="Niveau ${box || 0} sur ${BOITE_MAX}">${
  Array.from({ length: BOITE_MAX }, (_, i) => `<i class="${i < (box || 0) ? 'on' : ''}"></i>`).join('')}</span>`;

// Met en valeur le mot (ou sa racine) dans la phrase d'exemple.
function surligner(phrase, mot) {
  const base = esc(phrase);
  const tetes = mot.replace(/^(to|a|an)\s+/i, '').replace(/\(.*?\)/g, '').trim().split(/\s+/).filter((w) => w.length > 2);
  if (!tetes.length) return base;
  const racine = (w) => w.replace(/(e|y|ing|ed|s)$/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b(${tetes.map((w) => racine(w)).join('|')})[a-z]*`, 'gi');
  return base.replace(re, '<mark>$&</mark>');
}

// ---------------------------------------------------------------------------
// Suivi du soir : série de nuits, nouvelles cartes introduites aujourd'hui
// ---------------------------------------------------------------------------
async function marquerSoiree() {
  const jours = new Set(await db.lire('jours', []));
  jours.add(jour());
  await db.ecrire('jours', [...jours].slice(-400));
}
async function serie() {
  const jours = new Set(await db.lire('jours', []));
  let d = jours.has(jour()) ? jour() : ajouterJours(jour(), -1);
  let n = 0;
  while (jours.has(d)) { n++; d = ajouterJours(d, -1); }
  return n;
}
async function nouvellesIntroduites() {
  const v = await db.lire('nouvellesDuJour', null);
  return v?.date === jour() ? v.n : 0;
}
async function compterNouvelle() {
  await db.ecrire('nouvellesDuJour', { date: jour(), n: (await nouvellesIntroduites()) + 1 });
}

// ---------------------------------------------------------------------------
// Écran : Ce soir
// ---------------------------------------------------------------------------
async function ecranSoir() {
  const deja = await nouvellesIntroduites();
  const session = sessionDuSoir(cartes, { nouvelles: reglages.nouvelles, dejaIntroduites: deja });
  const dues = session.filter((c) => !estNouvelle(c)).length;
  const neuves = session.length - dues;
  const h = new Date().getHours();
  const salut = h >= 21 || h < 4 ? 'Bonne nuit' : h >= 18 ? 'Bonsoir' : 'Bonjour';
  const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const nbSerie = await serie();
  const stats = `
    <div class="stats">
      <div class="stat"><b>${cartes.length}</b><span>mots</span></div>
      <div class="stat"><b>${cartes.filter(estMaitrisee).length}</b><span>maîtrisés</span></div>
      <div class="stat"><b>${nbSerie}</b><span>${nbSerie > 1 ? 'nuits de suite' : 'nuit de suite'}</span></div>
    </div>`;

  if (!cartes.length) {
    app.innerHTML = `<main class="ecran">
      <p class="surtitre">${esc(date)}</p><h1>${salut}</h1>
      <div class="vide">${IC.lune}
        <h2>Ta pile de mots est vide</h2>
        <p class="doux">Importe le PDF généré à partir de tes lectures :<br>chaque mot devient une carte.</p>
      </div>
      <div class="bas"><a class="btn btn-principal btn-plein" href="#/mots">Importer un PDF</a></div>
    </main>`;
    return;
  }

  const minutes = Math.max(1, Math.round((session.length * 18) / 60));
  app.innerHTML = `<main class="ecran">
    <p class="surtitre">${esc(date)}</p>
    <h1>${salut}</h1>
    ${session.length ? `
      <section class="accueil-hero">
        <div class="nombre">${session.length}</div>
        <h2>${session.length > 1 ? 'cartes t’attendent' : 'carte t’attend'} ce soir</h2>
        <p class="doux">${[dues && pluriel(dues, 'à revoir', 'à revoir'), neuves && pluriel(neuves, 'nouvelle', 'nouvelles')].filter(Boolean).join(' · ')} · environ ${minutes} min</p>
      </section>
      ${stats}
      <div class="bas"><a class="btn btn-principal btn-plein" href="#/revision">Commencer</a></div>
    ` : `
      <section class="accueil-hero centre">${IC.lune}
        <h2 style="margin-top:16px">Tout est révisé pour ce soir</h2>
        <p class="doux">Tes mots se reposent. Reviens demain soir.</p>
      </section>
      ${stats}
      <div class="bas">
        ${cartes.some(estNouvelle) ? '<button class="btn btn-plein" data-plus>Apprendre 5 mots de plus</button>' : ''}
        <a class="btn btn-fantome btn-plein" href="#/jeux">Jouer un peu</a>
      </div>`}
  </main>`;

  app.querySelector('[data-plus]')?.addEventListener('click', () => {
    sessionForcee = sessionDuSoir(cartes, { nouvelles: 5, dejaIntroduites: 0 }).filter(estNouvelle);
    location.hash = '#/revision';
  });
}

// ---------------------------------------------------------------------------
// Écran : Révision (flashcards)
// ---------------------------------------------------------------------------
let sessionForcee = null;

async function ecranRevision() {
  const deja = await nouvellesIntroduites();
  const file = sessionForcee || sessionDuSoir(cartes, { nouvelles: reglages.nouvelles, dejaIntroduites: deja });
  sessionForcee = null;
  if (!file.length) return (location.hash = '#/');

  const total = file.length;
  const queue = file.map((c) => ({ c, rattrapage: false }));
  let faits = 0, sues = 0, ratees = 0;

  const sensDe = () => (reglages.sens === 'mix' ? (Math.random() < 0.5 ? 'en-fr' : 'fr-en') : reglages.sens);

  function afficher() {
    if (!queue.length) return fin();
    const { c, rattrapage } = queue[0];
    const sens = sensDe();
    const recto = sens === 'fr-en'
      ? `<p class="surtitre">Comment dit-on…</p><div class="mot" style="font-size:var(--t-2xl)">${esc(c.fr || c.def)}</div>`
      : `<div class="mot">${esc(c.word)}</div>`;
    app.innerHTML = `<main class="ecran plein">
      <div class="haut">
        <button class="icone-btn" data-quitter aria-label="Quitter la révision">${IC.x}</button>
        <div class="progression"><i style="width:${(faits / total) * 100}%"></i></div>
        <span class="compteur">${Math.min(faits + 1, total)} / ${total}</span>
      </div>
      <div class="scene">
        <div class="flashcard" tabindex="0" role="button" aria-label="Retourner la carte">
          <div class="face recto">
            ${estNouvelle(c) ? '<span class="etiquette">Nouveau mot</span>' : rattrapage ? '<span class="etiquette">Encore une fois</span>' : ''}
            ${recto}
            <p class="discret indice">Touche la carte pour la retourner</p>
          </div>
          <div class="face verso">
            <div class="mot">${esc(c.word)}</div>
            ${c.fr ? `<div class="traduction">${esc(c.fr)}</div>` : ''}
            <div class="bloc"><p class="surtitre">Définition</p><p style="margin:0">${esc(c.def)}</p></div>
            ${c.example ? `<div class="bloc"><p class="surtitre">Exemple</p><p class="exemple" style="margin:0">${surligner(c.example, c.word)}</p></div>` : ''}
            ${c.syns?.length ? `<div class="bloc"><p class="surtitre">Synonymes</p><div class="puces">${c.syns.map((s) => `<span class="puce">${esc(s)}</span>`).join('')}</div></div>` : ''}
          </div>
        </div>
      </div>
      <div class="bas" style="padding-top:var(--s3)">
        <button class="btn btn-principal btn-plein" data-retourner>Retourner</button>
        <div class="rangee" data-notes hidden>
          <button class="btn btn-ko" data-note="0">À revoir</button>
          <button class="btn btn-ok" data-note="1">Je savais</button>
        </div>
      </div>
    </main>`;

    const carte = app.querySelector('.flashcard');
    const btnRet = app.querySelector('[data-retourner]');
    const notes = app.querySelector('[data-notes]');
    let retournee = false;
    const retourner = () => {
      retournee = !retournee;
      carte.classList.toggle('retournee', retournee);
      if (retournee) { btnRet.hidden = true; notes.hidden = false; }
    };
    carte.onclick = retourner;
    btnRet.onclick = retourner;
    notes.querySelectorAll('[data-note]').forEach((b) => (b.onclick = () => repondre(b.dataset.note === '1')));
    app.querySelector('[data-quitter]').onclick = () => (location.hash = '#/');

    // Glisser : droite = je savais, gauche = à revoir (une fois retournée)
    let x0 = null;
    carte.addEventListener('pointerdown', (e) => (x0 = e.clientX));
    carte.addEventListener('pointerup', (e) => {
      if (x0 === null || !retournee) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 70) { e.stopPropagation(); repondre(dx > 0); }
    }, true);

    clavier = (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!retournee) retourner(); }
      else if (retournee && (e.key === 'ArrowRight' || e.key === '2')) repondre(true);
      else if (retournee && (e.key === 'ArrowLeft' || e.key === '1')) repondre(false);
      else if (e.key === 'Escape') location.hash = '#/';
    };

    let repondu = false;
    async function repondre(savais) {
      if (repondu) return;
      repondu = true;
      carte.onclick = null;
      carte.classList.add(savais ? 'sort-droite' : 'sort-gauche');
      const item = queue.shift();
      if (!item.rattrapage) {
        const etaitNouvelle = estNouvelle(item.c);
        const maj = noter(item.c, savais);
        await db.enregistrerCarte(maj);
        if (etaitNouvelle) await compterNouvelle();
        faits++;
        savais ? sues++ : ratees++;
        if (faits === 1) await marquerSoiree();
      }
      // Une carte ratée repasse une fois en fin de session (sans changer sa note).
      if (!savais && !item.rattrapage) queue.push({ c: item.c, rattrapage: true });
      await recharger();
      setTimeout(afficher, 260);
    }
  }

  function fin() {
    clavier = null;
    app.innerHTML = `<main class="ecran plein">
      <div class="vide">${IC.lune}
        <h1>Bonne nuit</h1>
        <p class="doux">${pluriel(total, 'carte révisée', 'cartes révisées')} ce soir<br>
        ${pluriel(sues, 'sue', 'sues')} · ${ratees} à revoir demain</p>
      </div>
      <div class="bas">
        <a class="btn btn-principal btn-plein" href="#/">Terminer</a>
        <a class="btn btn-fantome btn-plein" href="#/jeux">Jouer un peu</a>
      </div>
    </main>`;
  }

  afficher();
}

// ---------------------------------------------------------------------------
// Écran : Jeux
// ---------------------------------------------------------------------------
let champRelier = 'def';

function ecranJeux() {
  const assez = cartes.length >= 4;
  app.innerHTML = `<main class="ecran">
    <p class="surtitre">Pour varier les plaisirs</p>
    <h1>Jeux</h1>
    ${assez ? `
      <div style="display:flex;flex-direction:column;gap:var(--s3);margin-top:var(--s6)">
        <a class="tuile" href="#/relier" style="color:inherit;text-decoration:none">
          <span class="pastille">${IC.relier}</span>
          <span><h2>Relier</h2><span class="doux">Associe chaque mot à sa bonne réponse</span></span>
        </a>
        <div class="segment" role="group" aria-label="Relier le mot à">
          ${Object.entries(CHAMPS_RELIER).map(([k, v]) => `<button data-champ="${k}" aria-pressed="${k === champRelier}">${v.label}</button>`).join('')}
        </div>
        <a class="tuile" href="#/synonymes" style="color:inherit;text-decoration:none;margin-top:var(--s4)">
          <span class="pastille">${IC.syn}</span>
          <span><h2>Synonymes</h2><span class="doux">Trouve les bons synonymes parmi six propositions</span></span>
        </a>
      </div>` : `
      <div class="vide"><p class="doux">Il faut au moins 4 mots pour jouer.<br>Importe un PDF pour commencer.</p>
      <a class="btn btn-principal" href="#/mots">Importer un PDF</a></div>`}
  </main>`;
  app.querySelectorAll('[data-champ]').forEach((b) => (b.onclick = () => {
    champRelier = b.dataset.champ;
    app.querySelectorAll('[data-champ]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  }));
}

function finDeJeu(titre, detail, rejouer) {
  clavier = null;
  app.innerHTML = `<main class="ecran plein">
    <div class="vide">${IC.lune}<h1>${esc(titre)}</h1><p class="doux">${detail}</p></div>
    <div class="bas">
      <a class="btn btn-principal btn-plein" href="${rejouer}" data-rejouer>Rejouer</a>
      <a class="btn btn-fantome btn-plein" href="#/jeux">Retour aux jeux</a>
    </div>
  </main>`;
  // Même route : forcer le rendu
  app.querySelector('[data-rejouer]').onclick = (e) => { e.preventDefault(); rendre(); };
}

function ecranRelier() {
  const MANCHES = 3;
  let manche = 0, erreurs = 0, trouves = 0;
  const label = CHAMPS_RELIER[champRelier].label.toLowerCase();

  function suivante() {
    if (manche >= MANCHES) {
      return finDeJeu(erreurs === 0 ? 'Sans faute' : 'Bien joué',
        `${pluriel(trouves, 'paire trouvée', 'paires trouvées')} · ${pluriel(erreurs, 'erreur', 'erreurs')}`, '#/relier');
    }
    const m = mancheRelier(cartes, champRelier, 4);
    if (!m) return (location.hash = '#/jeux');
    manche++;
    let restants = m.mots.length;
    let selMot = null, selRep = null;

    app.innerHTML = `<main class="ecran plein">
      <div class="haut">
        <button class="icone-btn" data-quitter aria-label="Quitter le jeu">${IC.x}</button>
        <div class="progression"><i style="width:${((manche - 1) / MANCHES) * 100}%"></i></div>
        <span class="compteur">${manche} / ${MANCHES}</span>
      </div>
      <p class="discret" style="margin:0 0 var(--s3)">Touche un mot, puis sa ${esc(label)}.</p>
      <div class="puces" style="gap:var(--s2);margin-bottom:var(--s5)">
        ${m.mots.map((x) => `<button class="choix mot-choix" data-mot="${esc(x.id)}">${esc(x.texte)}</button>`).join('')}
      </div>
      <div class="liste-choix">
        ${m.reponses.map((x) => `<button class="choix" data-rep="${esc(x.id)}">${esc(x.texte)}</button>`).join('')}
      </div>
    </main>`;
    app.querySelector('[data-quitter]').onclick = () => (location.hash = '#/jeux');

    const verifier = () => {
      if (!selMot || !selRep) return;
      const a = selMot, b = selRep;
      selMot = selRep = null;
      a.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-pressed', 'false');
      if (a.dataset.mot === b.dataset.rep) {
        trouves++;
        a.classList.add('juste');
        b.classList.add('juste');
        setTimeout(() => { a.classList.add('trouve'); b.classList.add('trouve'); }, 350);
        if (--restants === 0) setTimeout(suivante, 750);
      } else {
        erreurs++;
        for (const el of [a, b]) {
          el.classList.add('faux', 'secoue');
          setTimeout(() => el.classList.remove('faux', 'secoue'), 450);
        }
      }
    };
    app.querySelectorAll('[data-mot]').forEach((el) => (el.onclick = () => {
      selMot?.setAttribute('aria-pressed', 'false');
      selMot = selMot === el ? null : el;
      selMot?.setAttribute('aria-pressed', 'true');
      verifier();
    }));
    app.querySelectorAll('[data-rep]').forEach((el) => (el.onclick = () => {
      selRep?.setAttribute('aria-pressed', 'false');
      selRep = selRep === el ? null : el;
      selRep?.setAttribute('aria-pressed', 'true');
      verifier();
    }));
  }
  clavier = (e) => e.key === 'Escape' && (location.hash = '#/jeux');
  suivante();
}

function ecranSynonymes() {
  const serie = serieSynonymes(cartes, 8);
  if (serie.length < 1) {
    toast('Pas assez de synonymes dans tes mots pour ce jeu.', true);
    return (location.hash = '#/jeux');
  }
  let i = 0, justes = 0;

  function question() {
    if (i >= serie.length) {
      return finDeJeu(justes === serie.length ? 'Sans faute' : 'Bien joué', `${justes} / ${serie.length} bonnes réponses`, '#/synonymes');
    }
    const q = serie[i];
    const choisis = new Set();
    app.innerHTML = `<main class="ecran plein">
      <div class="haut">
        <button class="icone-btn" data-quitter aria-label="Quitter le jeu">${IC.x}</button>
        <div class="progression"><i style="width:${(i / serie.length) * 100}%"></i></div>
        <span class="compteur">${i + 1} / ${serie.length}</span>
      </div>
      <div class="centre" style="margin:var(--s6) 0 var(--s6)">
        <div class="mot">${esc(q.carte.word)}</div>
        <p class="doux" data-consigne>Choisis ${q.nbBons > 1 ? `les ${q.nbBons} synonymes` : 'le synonyme'}</p>
      </div>
      <div class="grille-choix">
        ${q.options.map((o, k) => `<button class="choix" data-k="${k}" aria-pressed="false">${esc(o.texte)}</button>`).join('')}
      </div>
      <div class="bas"><button class="btn btn-principal btn-plein" data-valider disabled>Valider</button></div>
    </main>`;
    app.querySelector('[data-quitter]').onclick = () => (location.hash = '#/jeux');
    const valider = app.querySelector('[data-valider]');
    let corrige = false;

    app.querySelectorAll('[data-k]').forEach((el) => (el.onclick = () => {
      if (corrige) return;
      const k = +el.dataset.k;
      choisis.has(k) ? choisis.delete(k) : choisis.add(k);
      el.setAttribute('aria-pressed', choisis.has(k));
      valider.disabled = choisis.size === 0;
    }));

    valider.onclick = () => {
      if (corrige) { i++; return question(); }
      corrige = true;
      const ok = reponseJuste(q, choisis);
      if (ok) justes++;
      app.querySelectorAll('[data-k]').forEach((el) => {
        const k = +el.dataset.k, bon = q.options[k].bon;
        el.setAttribute('aria-pressed', 'false');
        if (bon && choisis.has(k)) el.classList.add('juste');
        else if (bon) el.classList.add('manque');
        else if (choisis.has(k)) el.classList.add('faux');
        else el.style.opacity = '0.4';
      });
      app.querySelector('[data-consigne]').innerHTML = `${ok ? 'Exact' : 'Presque'} · <span class="italique">${esc(q.carte.fr || '')}</span>`;
      valider.textContent = i + 1 < serie.length ? 'Suivant' : 'Voir le résultat';
    };
  }
  clavier = (e) => e.key === 'Escape' && (location.hash = '#/jeux');
  question();
}

// ---------------------------------------------------------------------------
// Écran : Mots (liste, import, réglages)
// ---------------------------------------------------------------------------
let filtre = '';

async function ecranMots() {
  const sources = (await db.toutesLesSources()).sort((a, b) => b.importedAt - a.importedAt);
  const persistant = await navigator.storage?.persisted?.().catch(() => false);

  app.innerHTML = `<main class="ecran">
    <div class="haut"><h1 class="titre">Mots</h1><span class="discret">${cartes.length}</span></div>
    <label class="btn btn-principal btn-plein" style="margin-bottom:var(--s4)">
      ${IC.pdf} Importer un PDF
      <input type="file" accept="application/pdf,.pdf" multiple hidden data-import>
    </label>
    ${cartes.length ? `
      <div class="champ-recherche">${IC.loupe}<input class="recherche" type="search" placeholder="Chercher un mot, une traduction…" value="${esc(filtre)}" data-filtre autocomplete="off"></div>
      <ul class="liste" data-liste></ul>` : '<p class="doux centre" style="margin-top:var(--s6)">Aucun mot pour l’instant.</p>'}

    ${sources.length ? `<section class="section"><h2>Fichiers importés</h2>
      ${sources.map((s) => `<div class="ligne-reglage"><div><div>${esc(s.name)}</div>
        <div class="discret">${new Date(s.importedAt).toLocaleDateString('fr-FR')} · ${pluriel(s.count, 'mot', 'mots')}</div></div>
        <button class="btn btn-petit btn-danger" data-suppr-source="${esc(s.id)}">Retirer</button></div>`).join('')}
    </section>` : ''}

    <section class="section"><h2>Réglages</h2>
      <div class="ligne-reglage"><div><div>Nouveaux mots par soir</div><div class="discret">En plus des mots à revoir</div></div>
        <div class="pas"><button class="icone-btn" data-pas="-5" aria-label="Moins">−</button><output>${reglages.nouvelles}</output><button class="icone-btn" data-pas="5" aria-label="Plus">+</button></div></div>
      <div style="padding:var(--s3) 0;border-bottom:1px solid var(--line)"><div style="margin-bottom:var(--s2)">Sens des cartes</div>
        <div class="segment" role="group" aria-label="Sens des cartes">
          ${[['en-fr', 'Anglais → FR'], ['fr-en', 'FR → Anglais'], ['mix', 'Mélangé']].map(([k, l]) => `<button data-sens="${k}" aria-pressed="${reglages.sens === k}">${l}</button>`).join('')}
        </div></div>
      <div class="ligne-reglage"><div><div>Sauvegarde</div><div class="discret">Tes mots ne vivent que sur ce téléphone.${persistant ? '' : ' Pense à sauvegarder de temps en temps.'}</div></div></div>
      <div class="rangee" style="margin-top:var(--s3)">
        <button class="btn btn-petit" data-export>Exporter</button>
        <label class="btn btn-petit">Restaurer<input type="file" accept="application/json,.json" hidden data-restaurer></label>
      </div>
    </section>
  </main>`;

  const liste = app.querySelector('[data-liste]');
  const remplir = () => {
    if (!liste) return;
    const f = filtre.toLowerCase().trim();
    const vis = cartes
      .filter((c) => !f || c.word.toLowerCase().includes(f) || (c.fr || '').toLowerCase().includes(f))
      .sort((a, b) => a.word.localeCompare(b.word, 'en', { sensitivity: 'base' }));
    liste.innerHTML = vis.map((c) => `<li><button data-id="${esc(c.id)}">
      <span class="l-txt"><span class="l-mot">${esc(c.word)}</span><span class="l-fr">${esc(c.fr || c.def)}</span></span>
      ${niveau(c.box)}</button></li>`).join('') || '<li class="discret" style="padding:16px 0">Aucun résultat</li>';
  };
  remplir();
  app.querySelector('[data-filtre]')?.addEventListener('input', (e) => { filtre = e.target.value; remplir(); });
  liste?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (b) detailMot(cartes.find((c) => c.id === b.dataset.id));
  });

  app.querySelector('[data-import]').onchange = async (e) => {
    const fichiers = [...e.target.files];
    e.target.value = '';
    for (const f of fichiers) {
      toast(`Lecture de ${f.name}…`);
      try {
        const entrees = await lirePdf(f);
        if (!entrees.length) { toast(`Aucun tableau de vocabulaire reconnu dans ${f.name}.`, true); continue; }
        const { nouveaux, majs } = await db.importer(f.name, entrees);
        toast(`${f.name} : ${pluriel(nouveaux, 'nouveau mot', 'nouveaux mots')}${majs ? `, ${majs} déjà connu${majs > 1 ? 's' : ''}` : ''}`);
      } catch (err) {
        console.error(err);
        toast(`Impossible de lire ${f.name}.`, true);
      }
    }
    navigator.storage?.persist?.().catch(() => {});
    await recharger();
    await ecranMots(); // le toast vit hors de #app : il reste affiché
  };

  app.querySelectorAll('[data-suppr-source]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmer('Retirer ce fichier et ses mots ?', 'Retirer'))) return;
    await db.supprimerSource(b.dataset.supprSource);
    await recharger();
    ecranMots();
  }));
  app.querySelectorAll('[data-pas]').forEach((b) => (b.onclick = async () => {
    reglages.nouvelles = Math.min(50, Math.max(0, reglages.nouvelles + +b.dataset.pas));
    await db.ecrire('reglages', reglages);
    b.parentElement.querySelector('output').textContent = reglages.nouvelles;
  }));
  app.querySelectorAll('[data-sens]').forEach((b) => (b.onclick = async () => {
    reglages.sens = b.dataset.sens;
    await db.ecrire('reglages', reglages);
    app.querySelectorAll('[data-sens]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  }));
  app.querySelector('[data-export]').onclick = async () => {
    const data = await db.exporter();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `vocab-sauvegarde-${jour()}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  app.querySelector('[data-restaurer]').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f || !(await confirmer('Remplacer tous tes mots par cette sauvegarde ?', 'Remplacer'))) return;
    try {
      await db.restaurer(JSON.parse(await f.text()));
      reglages = { ...reglages, ...(await db.lire('reglages', {})) };
      await recharger();
      await ecranMots();
      toast('Sauvegarde restaurée');
    } catch (err) {
      toast(err.message || 'Fichier illisible', true);
    }
  };
}

function detailMot(c) {
  if (!c) return;
  const prochaine = c.box ? new Date(c.due + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : null;
  feuille(`
    <div class="mot" style="font-size:var(--t-2xl)">${esc(c.word)}</div>
    ${c.fr ? `<p class="italique" style="color:var(--accent);font-size:var(--t-lg);margin:4px 0 0">${esc(c.fr)}</p>` : ''}
    <div class="bloc"><p class="surtitre">Définition</p><p style="margin:4px 0 0">${esc(c.def)}</p></div>
    ${c.example ? `<div class="bloc"><p class="surtitre">Exemple</p><p class="italique doux" style="margin:4px 0 0">${surligner(c.example, c.word)}</p></div>` : ''}
    ${c.syns?.length ? `<div class="bloc"><p class="surtitre">Synonymes</p><div class="puces" style="margin-top:6px">${c.syns.map((s) => `<span class="puce">${esc(s)}</span>`).join('')}</div></div>` : ''}
    <div class="bloc ligne-reglage" style="border:none"><div><p class="surtitre">Progression</p>
      <p class="discret" style="margin:4px 0 0">${c.box ? `Prochaine révision le ${prochaine}` : 'Pas encore étudié'}</p></div>${niveau(c.box)}</div>
    <div class="rangee" style="margin-top:var(--s4)">
      <button class="btn btn-petit" data-zero ${c.box ? '' : 'disabled'}>Réapprendre</button>
      <button class="btn btn-petit btn-danger" data-suppr>Supprimer</button>
    </div>`, (f, fermer) => {
    f.querySelector('[data-zero]').onclick = async () => {
      await db.enregistrerCarte({ ...c, box: 0, due: null });
      await recharger(); fermer(); ecranMots(); toast('Le mot reviendra comme nouveau');
    };
    f.querySelector('[data-suppr]').onclick = async () => {
      fermer();
      if (!(await confirmer(`Supprimer « ${c.word} » ?`))) return;
      await db.supprimerCarte(c.id);
      await recharger(); ecranMots();
    };
  });
}

// ---------------------------------------------------------------------------
// Routeur
// ---------------------------------------------------------------------------
let clavier = null;
document.addEventListener('keydown', (e) => !document.querySelector('.feuille') && clavier?.(e));

const ROUTES = {
  '': { rendu: ecranSoir, onglet: 'soir' },
  revision: { rendu: ecranRevision, plein: true },
  jeux: { rendu: ecranJeux, onglet: 'jeux' },
  relier: { rendu: ecranRelier, plein: true },
  synonymes: { rendu: ecranSynonymes, plein: true },
  mots: { rendu: ecranMots, onglet: 'mots' },
};

async function rendre() {
  const nom = location.hash.replace(/^#\/?/, '');
  const r = ROUTES[nom] || ROUTES[''];
  clavier = null;
  document.querySelectorAll('.voile, .feuille, .toast').forEach((el) => el.remove());
  nav.hidden = !!r.plein;
  nav.querySelectorAll('a').forEach((a) =>
    a.dataset.onglet === r.onglet ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  window.scrollTo(0, 0);
  await r.rendu();
}

async function demarrer() {
  reglages = { ...reglages, ...(await db.lire('reglages', {})) };
  await recharger();
  window.addEventListener('hashchange', rendre);
  await rendre();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

// Au retour dans l'app (le lendemain soir, appli restée ouverte), on recalcule.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && !ROUTES[location.hash.replace(/^#\/?/, '')]?.plein) {
    await recharger();
    rendre();
  }
});

demarrer();
