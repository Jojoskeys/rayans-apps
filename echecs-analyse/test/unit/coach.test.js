'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../src/core/coach');

test('pendule : temps de réflexion, incrément, données absentes', () => {
  const pgn = '1. e4 {[%clk 0:09:58]} e5 {[%clk 0:09:50.5]} 2. Nf3 {[%clk 0:09:55]} Nc6 {[%clk 0:09:20]}';
  const k = C.clockInfo(pgn, '600', 4);
  assert.deepEqual(k.plies.map((p) => p.spent), [2, 9.5, 3, 30.5]);
  assert.equal(k.plies[2].before, 598);
  assert.equal(C.clockInfo(pgn, '600+5', 4).plies[2].spent, 8);
  assert.equal(C.clockInfo(pgn, '600', 5), null, 'pendule incomplète');
  assert.equal(C.clockInfo(pgn, '1/86400', 4), null, 'partie quotidienne');
  assert.equal(C.clockInfo(undefined, '600', 0), null);
});

test('habitudes d’une erreur : motif, vitesse, pendule basse, coup forcé', () => {
  const base = 600;
  assert.deepEqual(C.habitsOf({ category: 'gaffe', motifs: ['piece_en_prise', 'fourchette'], phase: 'milieu', clk: { before: 400, spent: 3 }, base }),
    ['piece_en_prise', 'tactique_manquee', 'trop_vite', 'phase_milieu']);
  assert.deepEqual(C.habitsOf({ category: 'erreur', motifs: [], phase: 'finale', clk: { before: 40, spent: 2 }, base }), ['manque_temps', 'phase_finale']);
  assert.deepEqual(C.habitsOf({ category: 'erreur', phase: 'finale', clk: { before: 400, spent: 2 }, base, forced: true }), ['phase_finale']);
  assert.deepEqual(C.habitsOf({ category: 'bon', motifs: ['piece_en_prise'] }), []);
});

const zero = () => ({ n: 0, err: 0 });
function side(errors = [], o = {}) {
  return { all: { n: 40, err: errors.length }, fast: zero(), low: zero(), phases: { ouverture: { n: 10, err: 0 }, milieu: { n: 20, err: errors.length }, finale: { n: 10, err: 0 } }, finds: 0, clock: true, errors, ...o };
}
const err = (ply, loss, ...habits) => ({ ply, loss, habits });
const item = (i, s) => ({ id: `g${i}`, endTime: 1000 + i, side: s });

test('une habitude demande au moins 3 parties, pas 3 erreurs dans une seule', () => {
  const one = [item(1, side([err(11, 20, 'piece_en_prise'), err(21, 20, 'piece_en_prise'), err(31, 20, 'piece_en_prise')])), item(2, side())];
  assert.equal(C.findHabits(one).length, 0);
  const three = [1, 2, 3].map((i) => item(i, side([err(11, 20, 'piece_en_prise')])));
  const h = C.findHabits(three);
  assert.equal(h[0].id, 'piece_en_prise');
  assert.equal(h[0].games, 3);
  assert.equal(h[0].certainty, 'mesure');
});

test('jouer vite n’est une habitude que si l’on s’y trompe plus ; hypothèse jusqu’à confirmation', () => {
  const make = (fast) => [1, 2, 3, 4].map((i) => item(i, side([err(11, 20, 'trop_vite')], { fast })));
  assert.equal(C.findHabits(make({ n: 38, err: 1 })).some((h) => h.id === 'trop_vite'), false, 'trop peu de coups lents pour comparer');
  assert.equal(C.findHabits([1, 2, 3, 4].map((i) => item(i, side([err(11, 20, 'trop_vite'), err(13, 20), err(15, 20)], { fast: { n: 20, err: 1 } })))).some((h) => h.id === 'trop_vite'), false);
  const items = make({ n: 8, err: 1 });
  assert.equal(C.findHabits(items).find((h) => h.id === 'trop_vite').certainty, 'hypothese');
  const conf = C.confirmations(items, { 'g1:11': { choix: 'vite' }, 'g2:11': { choix: 'vite' }, 'g3:11': { choix: 'plan' } });
  assert.deepEqual(conf, { trop_vite: 2 });
  assert.equal(C.findHabits(items, conf).find((h) => h.id === 'trop_vite').certainty, 'confirme');
});

test('les erreurs anciennes comptent moins', () => {
  const items = [];
  for (let i = 0; i < 40; i++) items.push(item(i, side(i < 3 ? [err(11, 30, 'piece_en_prise')] : i >= 37 ? [err(11, 30, 'tactique_manquee')] : [])));
  assert.deepEqual(C.findHabits(items).filter((h) => !h.phase).map((h) => h.id), ['tactique_manquee', 'piece_en_prise']);
});

const ply = (n, category, o = {}) => ({ ply: n, color: n % 2 ? 'w' : 'b', san: 'e4', uci: 'e2e4', legalCount: 30, classification: { category, loss: 0 }, best: { score: { cp: 0 } }, second: { score: { cp: 0 } }, ...o });

test('moments : 2 erreurs éloignées et 1 bon coup, dans l’ordre ; l’objectif passe en 2e choix', () => {
  const plies = Array.from({ length: 60 }, (_, i) => ply(i + 1, 'excellent'));
  plies[50] = ply(51, 'meilleur', { best: { score: { cp: 300 } }, second: { score: { cp: 0 } } });
  const s = side([err(21, 40, 'piece_en_prise'), err(23, 35, 'piece_en_prise'), err(31, 30, 'tactique_manquee'), err(41, 10, 'trop_vite')]);
  assert.deepEqual(C.selectMoments(s, plies, 'w', null), [{ ply: 21, type: 'erreur' }, { ply: 31, type: 'erreur' }, { ply: 51, type: 'bon' }]);
  assert.deepEqual(C.selectMoments(s, plies, 'w', 'trop_vite').map((m) => m.ply), [21, 41, 51]);
  assert.deepEqual(C.selectMoments(side(), plies.slice(0, 40), 'w', null), []);
});

test('un bon coup n’est pas une simple reprise ni un coup forcé', () => {
  const strong = { best: { score: { cp: 300 } }, second: { score: { cp: 0 } } };
  const prev = ply(2, 'bon', { san: 'Bxc3', uci: 'b4c3' });
  assert.equal(C.goodMoveValue([ply(1, 'bon'), prev, ply(3, 'meilleur', { ...strong, san: 'bxc3', uci: 'b2c3' })], 2), 0);
  assert.equal(C.goodMoveValue([ply(1, 'meilleur', { ...strong, legalCount: 1 })], 0), 0);
  assert.ok(C.goodMoveValue([ply(1, 'meilleur', strong)], 0) >= 10);
});

test('suivi : étapes en parties jouées, prudence avec peu de parties, baisse nette reconnue', () => {
  const habit = 'piece_en_prise';
  const withErr = (i, k) => item(i, side(Array.from({ length: k }, (_, j) => err(11 + 2 * j, 20, habit))));
  const items = [];
  for (let i = 1; i <= 20; i++) items.push(withErr(i, 2 + (i % 2)));
  for (let i = 21; i <= 25; i++) items.push(withErr(i, 0));
  const focus = { habit, startedAt: 1020 };
  let t = C.trackFocus(focus, items, items);
  assert.equal(t.stage, 'pendant');
  assert.equal(t.stats.avant.games, 20);
  assert.equal(t.pendant.verdict, 'trop_tot');
  for (let i = 26; i <= 45; i++) items.push(withErr(i, i % 2));
  t = C.trackFocus(focus, items, items);
  assert.equal(t.stage, 'apres');
  assert.equal(t.pendant.verdict, 'baisse');
  assert.equal(t.apres.verdict, 'trop_tot');
  // 10 parties jouées mais non analysées : signalées, et l'étape avance quand même.
  const played = items.concat(Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, endTime: 2000 + i })));
  t = C.trackFocus(focus, played, items);
  assert.equal(t.stage, 'fini');
  assert.equal(t.stats.apres.missing.length, 15);
});

test('sans pendule, la vitesse n’est pas mesurée : pas de fausse baisse', () => {
  const before = Array.from({ length: 12 }, (_, i) => item(i, side([err(11, 20, 'trop_vite')])));
  const after = Array.from({ length: 12 }, (_, i) => item(100 + i, side([], { clock: false })));
  assert.equal(C.habitRate(after, 'trop_vite').games, 0);
  assert.equal(C.compare(C.habitRate(before, 'trop_vite'), C.habitRate(after, 'trop_vite')).verdict, 'trop_tot');
  assert.equal(C.habitRate(after, 'piece_en_prise').games, 12);
});

test('comparaison : même taux → pas de baisse annoncée', () => {
  const a = { games: 20, per100: 5, variance: 1 };
  assert.equal(C.compare(a, a).verdict, 'pas_de_baisse');
  assert.equal(C.compare(a, { ...a, per100: 4 }).verdict, 'baisse_incertaine');
  assert.equal(C.compare(a, { ...a, per100: 1 }).verdict, 'baisse');
});

// ---------- Texte de l'IA ----------
const T = require('../../src/core/coach-texte');
const { createCoachIa } = require('../../src/server/coach-ia');
// 1. e4 e5 2. Dh5 Cf6 : les Noirs laissent e5 en prise.
const FEN = 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2';
const ENTRY = {
  ply: 4, color: 'b', san: 'Nf6', uci: 'g8f6', fenBefore: FEN, legalCount: 29,
  classification: { category: 'erreur', label: 'Erreur', wBest: 55, wPlayed: 40, loss: 15 },
  best: { uci: 'b8c6', pv: ['b8c6', 'f1c4'], score: { cp: 40 } }, played: { pv: ['g8f6', 'h5e5'], score: { cp: -80 } },
  explanation: { sentences: ['Cf6 laisse le pion en e5 en prise : l’adversaire répond Dxe5+.'], motifs: ['piece_en_prise'] },
};
const facts = T.factsOf(ENTRY, 'erreur', { spent: 40, before: 400 }, 600);
const PLAN = { choix: 'plan', texte: 'attaquer la dame' };
const answerOf = (lien, conseil = 'Demandez-vous ce qui reste sans défense.') => JSON.stringify({ lien, conseil });

test('IA : les faits sont en français, un texte fidèle est accepté', () => {
  assert.match(facts.text, /Coup joué : Cf6/);
  assert.match(facts.text, /40 secondes/);
  assert.ok(T.checkText(answerOf('Votre envie d’attaquer la dame vous a peut-être fait oublier le pion en e5.'), facts, PLAN));
});

test('IA : les mots courants proches d’un terme d’échecs passent', () => {
  assert.ok(T.checkText(answerOf('Vous étiez peut-être concentré sur votre attaque, autour d’une idée matérielle.'), facts, PLAN));
});

test('IA : coup, pièce, motif inventés ou JSON illisible → refus', () => {
  for (const t of ['Il fallait jouer Fd6.', 'Votre case g3 est faible.', 'Votre tour était perdue.', 'Vous vouliez ouvrir la diagonale.', 'C’était une fourchette.', 'Vous étiez mat.', 'Vous pouviez faire O-O.']) {
    assert.equal(T.checkText(answerOf(t), facts, PLAN), null, t);
  }
  assert.equal(T.checkText('bonjour', facts, PLAN), null);
  assert.equal(T.checkText('{"lien":"x"}', facts, PLAN), null);
});

test('IA : la pendule n’est accusée que si elle est en cause', () => {
  const hurry = answerOf('Il semble que vous ayez manqué de temps.');
  assert.equal(T.checkText(hurry, facts, PLAN), null);
  assert.ok(T.checkText(hurry, facts, { choix: 'vite', texte: '' }));
  assert.ok(T.checkText(hurry, T.factsOf(ENTRY, 'erreur', { spent: 2, before: 400 }, 600), PLAN));
});

test('IA : Ollama éteint, modèle absent, invention répétée → raison claire ; toujours 127.0.0.1', async () => {
  const run = (fetchImpl) => createCoachIa({ fetchImpl }).explain(facts, { choix: 'plan', texte: 'attaquer la dame' });
  assert.match((await run(async () => { throw new TypeError('refus'); })).raison, /pas lancée/);
  assert.match((await run(async () => ({ status: 404, ok: false }))).raison, /pas installé/);
  let calls = 0;
  const reply = (content) => async (url) => { calls += 1; assert.ok(url.startsWith('http://127.0.0.1:11434/')); return { status: 200, ok: true, json: async () => ({ message: { content } }) }; };
  assert.match((await run(reply(answerOf('Il fallait jouer Fd6.')))).raison, /écarté/);
  assert.equal(calls, 2, 'un seul nouvel essai');
  assert.ok((await run(reply(answerOf('Cc6 défendait le pion en e5.')))).texte);
});
