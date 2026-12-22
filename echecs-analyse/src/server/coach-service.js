'use strict';
/** Coach côté serveur : relie parties, résumés, réponses enregistrées (joueurs/<pseudo>/coach.json) et IA locale. */
const C = require('../core/coach');
const { colorOf } = require('../core/bilan');
const { factsOf } = require('../core/coach-texte');
const { phasesOf } = require('../core/phases');

const fail = (code, message) => Object.assign(new Error(message), { code });

function createCoach({ store, summaries, reportOf, analyzer, getSettings, ia, now = Date.now }) {
  const load = (u) => ({ v: 1, answers: {}, sessions: {}, focus: null, history: [], ...store.loadCoach(u) });
  const rapid = (u) => Object.values(store.loadGames(u)).filter((g) => g.timeClass === C.COACH_TIME_CLASS && g.plyCount)
    .sort((a, b) => (b.endTime || 0) - (a.endTime || 0));

  async function itemsOf(u) {
    return (await summaries.forPlayer(u)).filter((s) => s.timeClass === C.COACH_TIME_CLASS && colorOf(s, u))
      .map((s) => ({ id: s.id, endTime: s.endTime, side: s.coach[colorOf(s, u)] }));
  }
  /** Objectif en cours suivi ; null s'il n'y en a pas. */
  const tracked = (data, played, items) => (data.focus ? { ...C.trackFocus(data.focus, played, items), ...describe(data.focus.habit), startedAt: data.focus.startedAt } : null);
  const describe = (id) => ({ label: C.HABITS[id].label, focus: C.HABITS[id].focus });

  /** Parties utiles au coach et pas encore analysées : 20 récentes, plus celles des étapes du suivi. */
  function missing(u, played, track) {
    const done = store.listAnalyses();
    const ids = new Set(played.slice(0, C.STAGE_GAMES).map((g) => g.id));
    if (track) for (const s of Object.values(track.stats)) for (const id of s.missing) ids.add(id);
    return [...ids].filter((id) => !(done[id] && done[id].complete));
  }

  const depthsOf = (ids) => Object.entries(store.listAnalyses()).filter(([id]) => ids.has(id)).map(([, a]) => a.depth);
  /** Profondeur des parties déjà analysées (la plus fréquente) : une autre fausserait la comparaison avant / après. */
  function usualDepth(ids) {
    const n = {};
    for (const d of depthsOf(ids)) n[d] = (n[d] || 0) + 1;
    const best = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    return best ? +best : getSettings().depth;
  }

  async function overview(u) {
    const data = load(u);
    const items = await itemsOf(u);
    const played = rapid(u);
    const track = tracked(data, played, items);
    const analyzed = new Set(items.map((i) => i.id));
    const todo = missing(u, played, track);
    return {
      played: played.length, analyzed: items.length, aAnalyser: todo.length, enFile: todo.filter((id) => analyzer.isQueued(id)).length,
      profondeursMelangees: new Set(depthsOf(analyzed)).size > 1,
      parties: played.filter((g) => analyzed.has(g.id)).slice(0, 12).map((g) => ({
        id: g.id, endTime: g.endTime, result: g.result, white: g.white, black: g.black, plyCount: g.plyCount,
        revue: !!(data.sessions[g.id] && data.sessions[g.id].doneAt),
      })),
      habitudes: C.findHabits(items, C.confirmations(items, data.answers)),
      forces: C.strengths(items), objectif: track, historique: data.history, etape: C.STAGE_GAMES,
    };
  }

  function gameOf(u, id) {
    const g = store.loadGames(u)[id];
    if (!g || g.timeClass !== C.COACH_TIME_CLASS) throw fail(404, 'Partie introuvable');
    const report = reportOf(g);
    if (!report.analysis || !report.analysis.complete) throw fail(409, 'Cette partie n’est pas encore analysée.');
    const color = g.white.username.toLowerCase() === u.toLowerCase() || store.safe(g.white.username) === u ? 'w' : 'b';
    return { g, report, color, clock: C.clockInfo(g.pgn, g.timeControl, report.plies.length) };
  }

  const keyOf = (id) => { const a = store.listAnalyses()[id]; return `${a.updatedAt}|${a.depth}|${getSettings().leniency}`; };

  function reveal(entry, type, clk, base) {
    const c = entry.classification;
    return {
      type, category: c.category, label: c.label, loss: c.loss, wBest: c.wBest, wPlayed: c.wPlayed,
      best: entry.best, second: entry.second && { uci: entry.second.uci, score: entry.second.score }, played: entry.played,
      sentences: (entry.explanation && entry.explanation.sentences) || [],
      habitudes: C.habitsOf({ category: c.category, motifs: entry.explanation && entry.explanation.motifs, clk, base, forced: entry.legalCount === 1 }).map((h) => C.HABITS[h].label),
    };
  }

  /** Moments d'une partie. La solution n'est envoyée que pour ceux auxquels le joueur a déjà répondu. */
  function review(u, id) {
    const { g, report, color, clock } = gameOf(u, id);
    const data = load(u);
    let session = data.sessions[id];
    const key = keyOf(id);
    // Partie réanalysée ou réglage changé : moments recalculés, réponses gardées.
    if (!session || session.key !== key) {
      const focus = data.focus && C.trackFocus(data.focus, rapid(u), []).stage === 'pendant' ? data.focus.habit : null;
      session = data.sessions[id] = { ...session, key, moments: C.selectMoments(C.coachSide(g, report, color, phasesOf(report.plies)), report.plies, color, focus) };
      if (!session.moments.length) session.doneAt = now();
      store.saveCoach(u, data);
    }
    return {
      id, color, white: g.white, black: g.black, endTime: g.endTime, choix: C.CHOICES,
      moments: session.moments.map(({ ply, type }) => {
        const e = report.plies[ply - 1];
        const clk = clock ? clock.plies[ply - 1] : null;
        const answer = data.answers[`${id}:${ply}`] || null;
        return {
          ply, fen: e.fenBefore, uci: e.uci, san: e.san, precedent: ply > 1 ? report.plies[ply - 2].uci : null,
          spent: clk ? clk.spent : null, left: clk ? clk.before : null,
          reponse: answer, solution: answer ? reveal(e, type, clk, clock && clock.base) : null,
        };
      }),
    };
  }

  const momentOf = (data, id, ply) => {
    const m = data.sessions[id] && data.sessions[id].moments.find((x) => x.ply === ply);
    if (!m) throw fail(404, 'Moment introuvable');
    return m;
  };

  function answer(u, { gameId, ply, choix, texte }) {
    if (!Object.prototype.hasOwnProperty.call(C.CHOICES, choix)) throw fail(400, 'Choisissez une réponse.');
    gameOf(u, gameId);
    const data = load(u);
    momentOf(data, gameId, ply);
    const key = `${gameId}:${ply}`;
    // La première réponse est gardée : une fois la solution vue, elle ne vaudrait plus rien.
    if (!data.answers[key]) data.answers[key] = { choix, texte: String(texte || '').trim().slice(0, 300), at: now() };
    const s = data.sessions[gameId];
    if (!s.doneAt && s.moments.every((m) => data.answers[`${gameId}:${m.ply}`])) s.doneAt = now();
    store.saveCoach(u, data);
    return review(u, gameId);
  }

  async function explain(u, { gameId, ply }) {
    const { report, clock } = gameOf(u, gameId);
    const data = load(u);
    const m = momentOf(data, gameId, ply);
    const a = data.answers[`${gameId}:${ply}`];
    if (!a) throw fail(409, 'Répondez d’abord.');
    const key = keyOf(gameId);
    if (a.ia && a.iaKey === key) return { texte: a.ia };
    const r = await ia.explain(factsOf(report.plies[ply - 1], m.type, clock && clock.plies[ply - 1], clock && clock.base), a);
    if (r.texte) {
      const fresh = load(u); // une autre réponse a pu être enregistrée pendant le calcul
      if (fresh.answers[`${gameId}:${ply}`]) { Object.assign(fresh.answers[`${gameId}:${ply}`], { ia: r.texte, iaKey: key }); store.saveCoach(u, fresh); }
    }
    return r;
  }

  async function setFocus(u, habit) {
    if (habit !== null && !Object.prototype.hasOwnProperty.call(C.HABITS, habit)) throw fail(400, 'Habitude inconnue');
    const items = await itemsOf(u);
    const data = load(u);
    if (data.focus) {
      const t = C.trackFocus(data.focus, rapid(u), items);
      // Taux et verdict de la même étape : « sans rappel » si elle permet de conclure, sinon « avec le coach ».
      const last = t.apres.verdict !== 'trop_tot' ? 'apres' : 'pendant';
      if (t.stats.pendant.played) data.history.push({ ...data.focus, endedAt: Math.floor(now() / 1000), etape: last, avant: t.stats.avant.per100, ensuite: t.stats[last].per100, verdict: t[last].verdict, label: C.HABITS[t.habit].label });
    }
    data.focus = habit === null ? null : { habit, startedAt: Math.floor(now() / 1000) };
    store.saveCoach(u, data);
    return overview(u);
  }

  async function prepare(u) {
    const data = load(u);
    const items = await itemsOf(u);
    const played = rapid(u);
    const ids = missing(u, played, tracked(data, played, items)).filter((id) => !analyzer.isQueued(id));
    return { ajoutees: ids.length ? analyzer.enqueue(ids, usualDepth(new Set(items.map((i) => i.id)))).added : 0, status: analyzer.status() };
  }

  return { overview, review, answer, explain, setFocus, prepare };
}

module.exports = { createCoach };
