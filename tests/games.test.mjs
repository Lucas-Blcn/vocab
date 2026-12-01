import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mancheRelier, questionSynonymes, serieSynonymes, reponseJuste } from '../js/games.js';

const cartes = JSON.parse(readFileSync(new URL('./fixtures/vocab-v3.json', import.meta.url), 'utf8')).map(
  ([word, fr, def, example, syns]) => ({ id: word, word, fr, def, example, syns: syns.split(', '), box: 0 })
);

test('relier : chaque mot a exactement sa réponse parmi les propositions', () => {
  for (let i = 0; i < 50; i++) {
    const m = mancheRelier(cartes, 'def', 4);
    assert.equal(m.mots.length, 4);
    assert.deepEqual(new Set(m.mots.map((x) => x.id)), new Set(m.reponses.map((x) => x.id)));
  }
});

test('synonymes : jamais un vrai synonyme du mot parmi les leurres', () => {
  // « completely » est synonyme de thoroughly ET de utterly : ne doit jamais être un leurre pour l'un d'eux.
  const utterly = cartes.find((c) => c.word === 'utterly');
  for (let i = 0; i < 200; i++) {
    const q = questionSynonymes(utterly, cartes);
    assert.equal(q.options.length, 6);
    for (const o of q.options) assert.equal(o.bon, utterly.syns.includes(o.texte));
    assert.equal(new Set(q.options.map((o) => o.texte.toLowerCase())).size, 6, 'pas de doublon');
  }
});

test('synonymes : série et correction', () => {
  const s = serieSynonymes(cartes, 8);
  assert.equal(s.length, 8);
  const q = s[0];
  const bons = new Set(q.options.flatMap((o, i) => (o.bon ? [i] : [])));
  assert.ok(reponseJuste(q, bons));
  assert.ok(!reponseJuste(q, new Set([...bons].slice(1))) || bons.size === 0);
});

test('pas assez de mots : pas de partie', () => {
  assert.equal(mancheRelier(cartes.slice(0, 1)), null);
  assert.equal(questionSynonymes(cartes[0], cartes.slice(0, 1)), null);
});
