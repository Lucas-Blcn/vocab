// Stockage local (IndexedDB) : cartes, sources (PDF importés), réglages.
import { cleDuMot } from './parse-table.js';

const NOM = 'vocab', VERSION = 1;
let dbp = null;

function ouvrir() {
  dbp ||= new Promise((ok, ko) => {
    const r = indexedDB.open(NOM, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('cards', { keyPath: 'id' });
      db.createObjectStore('sources', { keyPath: 'id' });
      db.createObjectStore('kv');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
  return dbp;
}

async function tx(stores, mode, fn) {
  const db = await ouvrir();
  return new Promise((ok, ko) => {
    const t = db.transaction(stores, mode);
    let res;
    Promise.resolve(fn(t)).then((v) => (res = v));
    t.oncomplete = () => ok(res);
    t.onerror = () => ko(t.error);
    t.onabort = () => ko(t.error);
  });
}

const req = (r) => new Promise((ok, ko) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => ko(r.error))));

export const toutesLesCartes = () => tx(['cards'], 'readonly', (t) => req(t.objectStore('cards').getAll()));
export const toutesLesSources = () => tx(['sources'], 'readonly', (t) => req(t.objectStore('sources').getAll()));
export const enregistrerCarte = (c) => tx(['cards'], 'readwrite', (t) => t.objectStore('cards').put(c));
export const supprimerCarte = (id) => tx(['cards'], 'readwrite', (t) => t.objectStore('cards').delete(id));

export const lire = (k, defaut) =>
  tx(['kv'], 'readonly', (t) => req(t.objectStore('kv').get(k))).then((v) => (v === undefined ? defaut : v));
export const ecrire = (k, v) => tx(['kv'], 'readwrite', (t) => t.objectStore('kv').put(v, k));

// Ajoute les entrées d'un PDF. Un mot déjà connu garde sa progression ; son contenu est mis à jour.
export async function importer(nomFichier, entrees) {
  const maintenant = Date.now();
  const sourceId = nomFichier + '·' + maintenant;
  let nouveaux = 0, majs = 0;
  await tx(['cards', 'sources'], 'readwrite', async (t) => {
    const store = t.objectStore('cards');
    for (const [i, e] of entrees.entries()) {
      const id = cleDuMot(e.word);
      const exist = await req(store.get(id));
      if (exist) {
        majs++;
        store.put({ ...exist, ...e, id, sources: [...new Set([...(exist.sources || []), sourceId])] });
      } else {
        nouveaux++;
        store.put({ ...e, id, box: 0, due: null, seen: 0, ok: 0, addedAt: maintenant, order: i, sources: [sourceId] });
      }
    }
    t.objectStore('sources').put({ id: sourceId, name: nomFichier, importedAt: maintenant, count: entrees.length });
  });
  return { nouveaux, majs };
}

export async function supprimerSource(sourceId) {
  await tx(['cards', 'sources'], 'readwrite', async (t) => {
    const store = t.objectStore('cards');
    const cartes = await req(store.getAll());
    for (const c of cartes) {
      if (!c.sources?.includes(sourceId)) continue;
      const reste = c.sources.filter((s) => s !== sourceId);
      if (reste.length) store.put({ ...c, sources: reste });
      else store.delete(c.id);
    }
    t.objectStore('sources').delete(sourceId);
  });
}

export async function exporter() {
  const [cards, sources] = await Promise.all([toutesLesCartes(), toutesLesSources()]);
  const kv = await tx(['kv'], 'readonly', async (t) => {
    const s = t.objectStore('kv');
    const [cles, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]);
    return Object.fromEntries(cles.map((k, i) => [k, vals[i]]));
  });
  return { app: 'vocab', version: 1, exportedAt: new Date().toISOString(), cards, sources, kv };
}

export async function restaurer(data) {
  if (data?.app !== 'vocab' || !Array.isArray(data.cards)) throw new Error('Fichier de sauvegarde non reconnu');
  await tx(['cards', 'sources', 'kv'], 'readwrite', (t) => {
    for (const n of ['cards', 'sources', 'kv']) t.objectStore(n).clear();
    data.cards.forEach((c) => t.objectStore('cards').put(c));
    (data.sources || []).forEach((s) => t.objectStore('sources').put(s));
    Object.entries(data.kv || {}).forEach(([k, v]) => t.objectStore('kv').put(v, k));
  });
}
