'use strict';
// File d'attente d'analyses en arrière-plan, avec un faux moteur UCI (aucun calcul réel).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Engine } = require('../../src/server/engine');
const { createAnalyzer, analyzePlies, playedFromNext } = require('../../src/server/analyzer');
const { gamePositions } = require('../../src/core/games');
const { createStore } = require('../../src/server/store');
const { createSummaries } = require('../../src/server/summaries');
const { createOpenings } = require('../../src/core/openings');

const FAKE = path.join(__dirname, '..', 'fixtures', 'faux-moteur.js');
const skip = false;
const PGN = '[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1-0';

function setup(delay) {
  process.env.FAUX_MOTEUR_DELAI = String(delay);
  delete process.env.FAUX_MOTEUR_PLANTAGES;
  delete process.env.FAUX_MOTEUR_COMPTEUR;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-file-'));
  const store = createStore(dir);
  const games = ['a', 'b', 'c'].map((id, i) => ({
    id, pgn: PGN, plyCount: 8, endTime: 1700000000 + i, timeClass: 'blitz', rated: true, result: '1-0',
    white: { username: 'Moi', rating: 1500 }, black: { username: 'Autre', rating: 1500 },
  }));
  store.saveMonth('moi', '2023-11', games);
  const engine = new Engine(process.execPath, { args: [FAKE], threads: 1, hash: 16 });
  const settings = { depth: 22, multipv: 2, leniency: 0.15, useCloud: false, useTablebase: false };
  const mk = () => createAnalyzer({ store, engineRef: () => engine, external: null, getSettings: () => settings });
  return { dir, store, engine, mk, settings };
}

const waitFor = async (cond, ms = 10000) => {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('délai dépassé'); await new Promise((r) => setTimeout(r, 10)); }
};

test('file d’attente : lot traité dans l’ordre, profondeur conservée, enregistré sur disque', { skip, timeout: 30000 }, async (t) => {
  const { store, engine, mk } = setup(0);
  t.after(() => engine.stop());
  const an = mk();
  const r = an.enqueue(['a', 'b', 'a', 'c'], 16);
  assert.equal(r.added, 3, 'doublon ignoré');
  await an.idle();
  for (const id of ['a', 'b', 'c']) {
    const a = store.loadAnalysis(id);
    assert.equal(a.complete, true);
    assert.equal(a.settings.depth, 16);
    assert.equal(a.plies.length, 8);
  }
  const st = an.status();
  assert.equal(st.status, 'done');
  assert.equal(st.queue.length, 0);
  assert.equal(st.queue.processed, 3);
  assert.ok(st.queue.msPerPly['16'] >= 0);
  assert.deepEqual(store.loadQueue().items, []);
  assert.equal(store.listAnalyses().a.depth, 16);

  // Résumés du bilan : calculés une fois puis relus depuis le cache.
  const openings = createOpenings(JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'openings.json'), 'utf8')));
  const sm = createSummaries({ store, openings, getSettings: () => ({ leniency: 0.15 }) });
  const s1 = await sm.forPlayer('moi');
  assert.equal(s1.length, 3);
  assert.equal(s1[0].depth, 16);
  assert.ok(store.loadCache('bilan', null).entries.a);
  const sm2 = createSummaries({ store, openings, getSettings: () => ({ leniency: 0.15 }) });
  assert.deepEqual(await sm2.forPlayer('moi'), s1);
});

test('file d’attente : priorité, pause, reprise après redémarrage, retrait, vidage', { skip, timeout: 30000 }, async (t) => {
  const { store, engine, mk } = setup(40);
  t.after(() => engine.stop());
  let an = mk();
  an.enqueue(['a', 'b'], 22);
  await waitFor(() => an.status().status === 'running' && an.status().done >= 1);
  assert.equal(an.status().gameId, 'a');
  // « Analyser » sur c : passe en tête et interrompt a, qui reste dans la file.
  await an.start('c', 22);
  await waitFor(() => an.status().gameId === 'c' && an.status().status === 'running');
  assert.deepEqual(an.status().queue.items.map((i) => i.gameId), ['c', 'a', 'b']);
  const partialA = store.loadAnalysis('a').plies.length;
  assert.ok(partialA >= 1 && partialA < 8, 'avancement de a conservé');
  // Pause : rien ne tourne, la file est gardée.
  const paused = await an.pause();
  assert.equal(paused.status, 'paused');
  assert.equal(paused.queue.length, 3);
  // Redémarrage : la file enregistrée revient en pause.
  await an.close();
  an = mk();
  const st = an.status();
  assert.equal(st.status, 'paused');
  assert.deepEqual(st.queue.items.map((i) => i.gameId), ['c', 'a', 'b']);
  assert.match(st.queue.message, /redémarrage/);
  // Retrait de b, reprise : c puis a terminés, a repris là où il s'était arrêté.
  await an.cancelGame('b');
  an.resume();
  await an.idle();
  assert.equal(store.loadAnalysis('c').complete, true);
  assert.equal(store.loadAnalysis('a').complete, true);
  assert.equal(store.loadAnalysis('b'), null);
  // Vidage pendant un calcul.
  an.enqueue(['b'], 18);
  await waitFor(() => an.status().status === 'running');
  const cleared = await an.clear();
  assert.equal(cleared.queue.length, 0);
  assert.notEqual(cleared.status, 'running');
});

test('analyse à plusieurs moteurs : coup absent des deux lignes noté par la position suivante, reprise', { timeout: 30000 }, async () => {
  const uci = ['a2a3', 'e7e5', 'a1a2']; // seul le 2e est dans les lignes du moteur
  const positions = gamePositions('1. a3 e5 2. Ra2 *').plies;
  assert.deepEqual(positions.map((p) => p.uci), uci);
  const scores = [{ cp: 40 }, { cp: -25 }, { mate: -2 }, { mate: 3 }]; // par position, joueur au trait
  const fens = [...positions.map((p) => p.fenBefore), positions[2].fenAfter];
  const seen = [];
  const engine = () => ({
    async search({ fen }) {
      const i = fens.indexOf(fen);
      seen.push(i);
      await new Promise((r) => setTimeout(r, (4 - i) * 5)); // les dernières positions répondent d'abord
      const mv = i === 1 ? 'e7e5' : 'h2h3';
      return { bestmove: mv, lines: [{ depth: 18, score: scores[i], pv: [mv] }, { depth: 18, score: scores[i], pv: ['h2h4'] }] };
    },
  });
  const run = async (known) => {
    const out = [...known];
    seen.length = 0;
    await analyzePlies({ engines: [engine(), engine(), engine()], positions, known, depth: 18, signal: new AbortController().signal, enrich: async () => ({ cloud: null, tablebase: null }), onPly: (e) => out.push(e) });
    return out.sort((a, b) => a.ply - b.ply);
  };
  const all = await run([]);
  assert.deepEqual(all.map((p) => p.ply), [1, 2, 3]);
  assert.deepEqual(all[0].played, { uci: 'a2a3', score: { cp: 25 }, pv: ['a2a3', 'e7e5'], depth: 18, source: 'position suivante' });
  assert.equal(all[1].played.source, 'ligne 1 (MultiPV)');
  assert.deepEqual(all[2].played.score, { mate: -3 });
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3], 'une seule recherche par position');
  // Reprise : seule la position manquante est calculée, la suivante est déjà connue.
  assert.deepEqual(await run([all[1], all[2]]), all);
  assert.deepEqual(seen, [0]);
});

test('score repris de la position suivante : mats et pat', () => {
  assert.deepEqual(playedFromNext('a1a8', { terminal: 'mat', best: null, finalScore: { mate: 0 } }, 18).score, { mate: 1 });
  assert.equal(playedFromNext('a1a8', { terminal: 'pat', best: null, finalScore: { cp: 0 } }, 18).score.cp, -0);
  assert.deepEqual(playedFromNext('a1a8', { best: { score: { mate: -2 }, pv: ['g8h8'], depth: 18 } }, 18).score, { mate: 3 });
});

test('services en ligne muets : la pause garde les calculs du moteur, la fin n’attend pas', { timeout: 30000 }, async () => {
  const positions = gamePositions(PGN).plies;
  const engine = { async search() { return { bestmove: 'a2a3', lines: [{ depth: 18, score: { cp: 10 }, pv: ['a2a3'] }] }; } };
  const run = (signal, onlineGraceMs) => {
    const out = [];
    return analyzePlies({ engines: [engine], positions, depth: 18, signal, enrich: () => new Promise(() => {}), onPly: (e) => out.push(e), onlineGraceMs }).then(() => out, (e) => { assert.equal(e.cancelled, true); return out; });
  };
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), 100);
  assert.equal((await run(ctrl.signal, 20000)).length, 8, 'pause');
  assert.equal((await run(new AbortController().signal, 50)).length, 8, 'fin');
});

test('analyse partielle plus profonde : reprise à sa profondeur, jamais écrasée', { skip, timeout: 30000 }, async (t) => {
  const { store, engine, mk } = setup(30);
  t.after(() => engine.stop());
  const an = mk();
  an.enqueue(['a'], 22);
  await waitFor(() => an.status().done >= 2);
  await an.pause();
  const before = store.loadAnalysis('a');
  assert.ok(before.plies.length >= 1 && before.plies.length < 8);
  await an.start('a', 18);
  await an.idle();
  const after = store.loadAnalysis('a');
  assert.equal(after.complete, true);
  assert.equal(after.settings.depth, 22);
  assert.equal(after.createdAt, before.createdAt);
});

test('moteur bloqué qui ignore « stop » : la pause se termine quand même', { timeout: 15000 }, async (t) => {
  const code = "require('readline').createInterface({input:process.stdin}).on('line',l=>{if(l==='uci')console.log('id name Muet\\nuciok');if(l==='isready')console.log('readyok')})";
  const e = new Engine(process.execPath, { args: ['-e', code], threads: 1, hash: 16 });
  t.after(() => e.stop());
  const ctrl = new AbortController();
  const p = e.search({ fen: '8/8/8/8/8/8/8/K1k5 w - - 0 1', depth: 5, signal: ctrl.signal });
  setTimeout(() => ctrl.abort(), 500);
  await assert.rejects(p);
});
