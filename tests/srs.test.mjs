import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noter, sessionDuSoir, ajouterJours, estDue } from '../js/srs.js';

const J = '2026-12-01';

test('« je savais » fait monter la carte et espace son retour', () => {
  let c = { box: 0 };
  c = noter(c, true, J);
  assert.equal(c.box, 1);
  assert.equal(c.due, '2026-12-02');
  c = noter(c, true, J);
  assert.equal(c.box, 2);
  assert.equal(c.due, '2026-12-03');
  c = noter({ box: 5 }, true, J);
  assert.equal(c.box, 6);
  assert.equal(c.due, ajouterJours(J, 32));
  assert.equal(noter({ box: 6 }, true, J).box, 6, 'plafonne à la dernière boîte');
});

test('« à revoir » renvoie en boîte 1, pour demain', () => {
  const c = noter({ box: 4, due: J }, false, J);
  assert.equal(c.box, 1);
  assert.equal(c.due, '2026-12-02');
});

test('changement de mois et d’année', () => {
  assert.equal(ajouterJours('2026-12-31', 1), '2027-01-01');
  assert.equal(ajouterJours('2027-02-28', 1), '2027-03-01');
});

test('session : cartes dues d’abord, puis au plus N nouvelles', () => {
  const cartes = [
    { id: 'a', box: 2, due: '2026-11-30' },
    { id: 'b', box: 1, due: J },
    { id: 'c', box: 3, due: '2026-12-05' },
    ...Array.from({ length: 15 }, (_, i) => ({ id: 'n' + i, box: 0, addedAt: i })),
  ];
  const s = sessionDuSoir(cartes, { nouvelles: 5, aujourdhui: J });
  assert.deepEqual(s.slice(0, 2).map((c) => c.id), ['a', 'b']);
  assert.equal(s.length, 7);
  assert.ok(s.slice(2).every((c) => ['n0', 'n1', 'n2', 'n3', 'n4'].includes(c.id)));
  assert.equal(estDue(cartes[2], J), false);
});

test('session : les nouvelles déjà introduites ce soir sont décomptées', () => {
  const cartes = Array.from({ length: 10 }, (_, i) => ({ id: i, box: 0 }));
  assert.equal(sessionDuSoir(cartes, { nouvelles: 5, dejaIntroduites: 3, aujourdhui: J }).length, 2);
});
