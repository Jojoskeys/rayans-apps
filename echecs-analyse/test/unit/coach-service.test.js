'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore } = require('../../src/server/store');
const { createSummaries } = require('../../src/server/summaries');
const { createCoach } = require('../../src/server/coach-service');
const { buildReport } = require('../../src/core/report');

// 1. e4 e5 2. Cf3 Cc6 3. Cg5 Dxg5 : les Blancs donnent un cavalier.
const MOVES = [['e2e4'], ['e7e5'], ['g1f3'], ['b8c6'], ['f3g5', 'd8g5'], ['d8g5']];
const PGN = '1. e4 {[%clk 0:10:00]} e5 {[%clk 0:10:00]} 2. Nf3 {[%clk 0:09:50]} Nc6 {[%clk 0:09:50]} 3. Ng5 {[%clk 0:09:48]} Qxg5 {[%clk 0:09:40]} 1-0';
const game = (id, timeClass = 'rapid') => ({ id, pgn: PGN, endTime: 1000 + +id.slice(1), timeClass, timeControl: '600', rated: true, result: '0-1', plyCount: 6, white: { username: 'Moi.Test', rating: 900 }, black: { username: 'X', rating: 900 } });
const analysis = (id, depth) => ({
  gameId: id, complete: true, updatedAt: 1, settings: { depth },
  plies: MOVES.map((pv, i) => ({ ply: i + 1, legalCount: 30, best: { uci: i === 4 ? 'f1c4' : pv[0], pv: [i === 4 ? 'f1c4' : pv[0]], score: { cp: 40 } }, second: { uci: 'a2a3', score: { cp: 30 } }, played: { pv, score: { cp: i === 4 ? -300 : 40 } } })),
});

function setup() {
  const store = createStore(fs.mkdtempSync(path.join(os.tmpdir(), 'ae-coach-')));
  const u = 'moi.test';
  store.saveMonth(u, '2026-01', [game('g1'), game('g2'), game('g3'), game('g4'), game('g5', 'blitz')]);
  for (const id of ['g1', 'g2', 'g3', 'g5']) store.saveAnalysis(id, analysis(id, 22));
  const getSettings = () => ({ leniency: 0, depth: 18 });
  const queued = [];
  const ia = { calls: 0, async explain() { this.calls += 1; return { texte: { lien: 'l', conseil: 'c' } }; } };
  const coach = createCoach({
    store, summaries: createSummaries({ store, openings: null, getSettings }), getSettings, ia,
    reportOf: (g) => buildReport(g, store.loadAnalysis(g.id), null, getSettings()),
    analyzer: { isQueued: () => false, status: () => ({}), enqueue: (ids, depth) => { queued.push({ ids, depth }); return { added: ids.length }; } },
  });
  return { store, u, coach, ia, queued };
}

test('coach : parties rapides seulement, habitude trouvée, analyses à la même profondeur', async () => {
  const { u, coach, queued } = setup();
  const o = await coach.overview(u);
  assert.equal(o.analyzed, 3);
  assert.equal(o.habitudes[0].id, 'piece_en_prise');
  assert.equal(o.habitudes[0].games, 3);
  assert.equal(o.aAnalyser, 1);
  await coach.prepare(u);
  assert.deepEqual(queued, [{ ids: ['g4'], depth: 22 }]);
});

test('coach : la solution reste cachée avant la réponse, la première réponse est gardée', async () => {
  const { u, coach, ia, store } = setup();
  const r = coach.review(u, 'g3');
  assert.deepEqual(r.moments.map((m) => [m.ply, m.solution]), [[5, null]]);
  assert.equal(r.moments[0].spent, 2);
  await assert.rejects(coach.explain(u, { gameId: 'g3', ply: 5 }), /Répondez/);
  assert.throws(() => coach.answer(u, { gameId: 'g3', ply: 5, choix: 'toString' }), /Choisissez/);
  assert.throws(() => coach.answer(u, { gameId: 'g3', ply: 1, choix: 'plan' }), /introuvable/);
  const a = coach.answer(u, { gameId: 'g3', ply: 5, choix: 'menace', texte: 'x'.repeat(900) });
  assert.equal(a.moments[0].solution.best.uci, 'f1c4');
  assert.equal(a.moments[0].reponse.texte.length, 300);
  assert.equal(coach.answer(u, { gameId: 'g3', ply: 5, choix: 'plan' }).moments[0].reponse.choix, 'menace');
  await coach.explain(u, { gameId: 'g3', ply: 5 });
  await coach.explain(u, { gameId: 'g3', ply: 5 });
  assert.equal(ia.calls, 1, 'texte de l’IA gardé');
  assert.ok(store.loadCoach(u).sessions.g3.doneAt);
  assert.throws(() => coach.review(u, 'g4'), /pas encore analysée/);
});

test('coach : partie réanalysée → moments recalculés, réponse gardée, texte de l’IA refait', async () => {
  const { u, coach, ia, store } = setup();
  coach.review(u, 'g3');
  coach.answer(u, { gameId: 'g3', ply: 5, choix: 'menace' });
  await coach.explain(u, { gameId: 'g3', ply: 5 });
  store.saveAnalysis('g3', { ...analysis('g3', 24), updatedAt: 2 });
  const r = coach.review(u, 'g3');
  assert.equal(r.moments[0].reponse.choix, 'menace');
  await coach.explain(u, { gameId: 'g3', ply: 5 });
  assert.equal(ia.calls, 2);
  // L'erreur disparaît : plus rien à revoir, la réponse reste enregistrée.
  const clean = analysis('g3', 24); clean.updatedAt = 3; clean.plies[4].played.score = { cp: 40 };
  store.saveAnalysis('g3', clean);
  assert.equal(coach.review(u, 'g3').moments.length, 0);
  assert.ok(store.loadCoach(u).answers['g3:5']);
});

test('coach : un seul objectif, arrêté sans laisser de trace si aucune partie n’a été jouée', async () => {
  const { u, coach } = setup();
  const o = await coach.setFocus(u, 'piece_en_prise');
  assert.equal(o.objectif.stats.avant.count, 3);
  assert.equal(o.objectif.stage, 'pendant');
  await assert.rejects(coach.setFocus(u, 'inconnue'), /inconnue/);
  const end = await coach.setFocus(u, null);
  assert.equal(end.objectif, null);
  assert.equal(end.historique.length, 0);
});
