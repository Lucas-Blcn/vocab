import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makePdf } from './helpers/make-pdf.mjs';
import { parseTable, cleDuMot } from '../js/parse-table.js';

// pdf.js 4 utilise Promise.withResolvers (Node 22+) : petit polyfill pour Node 20.
Promise.withResolvers ??= function () {
  let resolve, reject;
  const promise = new Promise((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
};

const rows = JSON.parse(readFileSync(new URL('./fixtures/vocab-v3.json', import.meta.url), 'utf8'));

async function extraire(buf) {
  const lib = await import('../vendor/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await lib.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const c = await (await doc.getPage(n)).getTextContent();
    pages.push({ items: c.items.map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], h: Math.hypot(it.transform[2], it.transform[3]), w: it.width })) });
  }
  return { pages, numPages: doc.numPages };
}

test('lit les 29 mots du tableau, sur plusieurs pages, champ par champ', async () => {
  const { pages, numPages } = await extraire(makePdf(rows));
  assert.ok(numPages >= 2, 'le PDF de test doit avoir au moins 2 pages');
  const res = parseTable(pages);
  assert.equal(res.length, rows.length);
  res.forEach((e, i) => {
    const [word, fr, def, example, syns] = rows[i];
    assert.equal(e.word, word);
    assert.equal(e.fr, fr);
    assert.equal(e.def, def);
    assert.equal(e.example, example);
    assert.deepEqual(e.syns, syns.split(', ').flatMap((s) => s.split('/')).map((s) => s.trim()));
  });
});

test('recolle un mot coupé par un trait d’union en fin de ligne', () => {
  const items = [
    { str: 'Mot', x: 10, y: 500, h: 9 }, { str: 'Traduction (FR)', x: 100, y: 500, h: 9 },
    { str: 'Définition en anglais', x: 200, y: 500, h: 9 }, { str: 'Synonymes', x: 400, y: 500, h: 9 },
    { str: 'outward-focused', x: 10, y: 470, h: 9 }, { str: 'tourné vers', x: 100, y: 470, h: 9 },
    { str: 'Directing attention', x: 200, y: 470, h: 9 }, { str: 'external-facing, outward-', x: 400, y: 470, h: 9 },
    { str: 'looking', x: 400, y: 459, h: 9 },
    { str: 'pace', x: 10, y: 430, h: 9 }, { str: 'rythme', x: 100, y: 430, h: 9 },
    { str: 'Speed.', x: 200, y: 430, h: 9 }, { str: 'speed', x: 400, y: 430, h: 9 },
  ];
  const res = parseTable([{ items }]);
  assert.equal(res.length, 2);
  assert.deepEqual(res[0].syns, ['external-facing', 'outward-looking']);
  assert.equal(res[1].word, 'pace');
});

test('rangées toutes sur une seule ligne : chacune reste séparée', () => {
  const items = [
    { str: 'Mot', x: 10, y: 500, h: 9 }, { str: 'Traduction', x: 100, y: 500, h: 9 }, { str: 'Définition', x: 200, y: 500, h: 9 },
  ];
  ['a', 'b', 'c'].forEach((w, i) => {
    const y = 475 - i * 23;
    items.push({ str: w, x: 10, y, h: 9 }, { str: 'fr ' + w, x: 100, y, h: 9 }, { str: 'def ' + w, x: 200, y, h: 9 });
  });
  assert.deepEqual(parseTable([{ items }]).map((e) => e.word), ['a', 'b', 'c']);
});

test('aucun en-tête reconnu : aucune entrée', () => {
  assert.deepEqual(parseTable([{ items: [{ str: 'Bonjour', x: 0, y: 0, h: 9 }] }]), []);
});

test('clé de déduplication insensible à la casse et aux accents', () => {
  assert.equal(cleDuMot('  Keep  Up '), 'keep up');
  assert.equal(cleDuMot('Café'), 'cafe');
});

test('fragments collés (ponctuation à part) recollés sans espace parasite', () => {
  const items = [
    { str: 'Mot', x: 10, y: 500, h: 9 }, { str: 'Traduction', x: 100, y: 500, h: 9 }, { str: 'Définition', x: 200, y: 500, h: 9 },
    { str: 'pitfall', x: 10, y: 475, h: 9, w: 25 }, { str: 'piège', x: 100, y: 475, h: 9, w: 20 },
    { str: 'A hidden', x: 200, y: 475, h: 9, w: 35 }, { str: 'danger', x: 237, y: 475, h: 9, w: 27 }, { str: '.', x: 264, y: 475, h: 9, w: 2 },
  ];
  assert.equal(parseTable([{ items }])[0].def, 'A hidden danger.');
});
