'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../../src/core/cours');
const { epd } = require('../../src/core/openings');
const { Chess } = require('../../src/core/chessutil');
const { openings } = require('../helpers');
const cours = require('../../data/cours-caro-kann.json');

const source = C.parseCours(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'cours', 'caro-kann.txt'), 'utf8'), { id: 'caro-kann', nom: 'Défense Caro-Kann', couleur: 'b' });
const noires = Object.entries(cours.positions).filter(([, p]) => p.coup);
const cle = (sans) => { const c = new Chess(); sans.split(' ').forEach((x) => c.move(x)); return epd(c.fen()); };

test('cours : les données publiées correspondent au texte source', () => {
  assert.deepEqual(cours.chapitres, source.chapitres);
  for (const [k, p] of Object.entries(source.positions)) {
    assert.equal(cours.positions[k].coup, p.coup);
    assert.equal(cours.positions[k].explication, p.explication);
  }
});

test('cours : une réponse à chaque coup blanc de la base d’ouvertures', () => {
  for (const [k, p] of Object.entries(cours.positions)) {
    if (p.coup || !p.ligne) continue;
    for (const m of new Chess(`${k} 0 1`).moves({ verbose: true })) if (openings.isBook(m.after)) assert.ok(cours.positions[epd(m.after)], `${p.ligne} → ${m.san}`);
  }
});

test('cours : chaque coup appris tient face à Stockfish, tous les coups légaux sont notés', () => {
  assert.ok(noires.length > 250);
  for (const [k, p] of noires) {
    const legaux = new Chess(`${k} 0 1`).moves({ verbose: true }).length;
    assert.equal(Object.keys(p.autres).length, legaux - 1, p.ligne);
    const mieux = Math.max(...Object.values(p.autres).map((a) => a[0]), -Infinity);
    assert.ok(mieux - p.note <= 50, `${p.ligne} → ${p.coup} : ${p.note} contre ${mieux}`);
    assert.ok(p.note > -80, `${p.ligne} → ${p.coup} : ${p.note}`);
  }
});

test('cours : verdicts (bon, jouable, erreur avec sa punition)', () => {
  assert.equal(C.juger(cours, cle('e4 c6 d4 d5 e5'), 'c8f5').type, 'bon');
  assert.equal(C.juger(cours, cle('e4 c6 d4 d5 Nc3 dxe4 Nxe4'), 'b8d7').type, 'jouable', 'Cd7 (Karpov) est un bon coup aussi');
  const gaffe = C.juger(cours, cle('e4 c6 Nf3 d5 d3 dxe4 Ng5 exd3 Bxd3'), 'g8f6');
  assert.equal(gaffe.type, 'erreur');
  assert.equal(gaffe.suite[0], 'g5f7', 'le piège Cxf7 est montré');
});

test('cours : espacement, réussir en avance ne compte pas double, une erreur ramène au début', () => {
  const t = Date.UTC(2026, 0, 1);
  const a = C.repondre(undefined, true, t);
  assert.equal(a.box, 1);
  const b = C.repondre(a, true, t + 60000);
  assert.equal(b.box, 1); assert.equal(b.due, a.due); assert.equal(b.attempts, 2);
  assert.equal(C.repondre(a, true, a.due + 1).box, 2);
  assert.equal(C.repondre(a, false, t + 60000).box, 0);
});

test('cours : avancement, révisions dues et tirage', () => {
  const l = cours.chapitres[0].lignes[0];
  const e = C.etapes(cours, l);
  assert.equal(e.length, l.coups.length / 2);
  const etats = { [e[0].cle]: { box: 1, due: 5 }, [e[1].cle]: { box: 3, due: 500 } };
  assert.deepEqual(C.avancement(cours, [l], etats, 100), { total: e.length, connues: 2, acquises: 1, aRevoir: 1 });
  assert.deepEqual(C.aRevoir(cours, { ...etats, 'position inconnue': { due: 1 } }, 100), [e[0].cle]);
  assert.equal(C.tirer(cours, cours.chapitres[0].lignes, {}, () => 0), l);
  assert.ok(e.every((x) => C.CLE_RE.test(x.cle)));
});
