'use strict';
/**
 * Coach : habitudes qui reviennent, moments à revoir, suivi d'une seule correction à la fois.
 * Fonctions pures, testées dans test/unit/coach.test.js. Règles : REGLES-ANALYSE.md, section 11.
 * Tout ici est mesuré par le code (Stockfish, pendule) ; l'IA locale ne fait que reformuler (coach-ia.js).
 */
const { scoreWin } = require('./scoring');
const { PHASES, PHASE_LABELS } = require('./phases');

const COACH_TIME_CLASS = 'rapid';
const ERRORS = ['gaffe', 'erreur', 'occasion_manquee'];
const WINDOW = 40; // parties analysées récentes regardées pour les habitudes
const HALF_LIFE = 20; // une erreur compte moitié moins 20 parties plus tard
const MIN_GAMES = 3; // une habitude doit revenir dans au moins 3 parties
const STAGE_GAMES = 20; // parties avant, pendant et après le coaching
const MIN_COMPARE = 10; // en dessous, aucune conclusion

const CHOICES = {
  menace: 'Je n’ai pas vu la menace',
  vite: 'J’ai joué trop vite',
  plan: 'J’avais un plan',
  perdu: 'Je ne savais pas quoi faire',
};

/** sure : mesuré directement. Sinon c'est une hypothèse, tant que le joueur ne l'a pas confirmée. */
const HABITS = {
  piece_en_prise: { label: 'Laisser une pièce en prise', sure: true, focus: 'Avant de lâcher la pièce : « après mon coup, qu’est-ce qu’il peut prendre ? »', confirms: 'menace' },
  menace_adverse: { label: 'Ne pas voir la réponse forte de l’adversaire', sure: true, focus: 'Avant chaque coup, cherchez les échecs, les prises et les attaques de l’adversaire.', confirms: 'menace' },
  tactique_manquee: { label: 'Rater un gain de matériel ou un mat', sure: true, focus: 'À chaque tour, regardez d’abord vos échecs, puis vos prises, avant tout autre coup.', confirms: null },
  trop_vite: { label: 'Jouer trop vite', sure: false, focus: 'Hors ouverture, prenez au moins dix secondes avant chaque coup qui n’est pas forcé.', confirms: 'vite' },
  manque_temps: { label: 'Se tromper quand la pendule est basse', sure: false, focus: 'Essayez de garder un tiers de votre temps pour après le 20e coup.', confirms: 'vite' },
  phase_ouverture: { label: 'Perdre des points dès l’ouverture', sure: true, focus: 'Sortez vos pièces, roquez, et ne bougez pas deux fois la même pièce sans raison.', confirms: null, phase: 'ouverture' },
  phase_milieu: { label: 'Perdre des points en milieu de jeu', sure: true, focus: 'Sans idée claire : trouvez votre pièce la moins active et améliorez-la.', confirms: null, phase: 'milieu' },
  phase_finale: { label: 'Perdre des points en finale', sure: true, focus: 'En finale, activez votre roi et vérifiez chaque échange avant de le faire.', confirms: null, phase: 'finale' },
};
const THREAT_MOTIFS = ['menace_mat', 'fourchette_adverse', 'perte_materiel'];
const TACTIC_MOTIFS = ['mat_manque', 'fourchette', 'prise', 'echec_gain'];

// ---------- Pendule ----------
/** Temps de réflexion par demi-coup, d'après les [%clk] du PGN. null si la pendule est absente ou incomplète. */
function clockInfo(pgn, timeControl, plyCount) {
  const tc = /^(\d+)(?:\+(\d+))?$/.exec(String(timeControl || ''));
  if (!tc || !pgn) return null;
  const left = [...String(pgn).matchAll(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => +m[1] * 3600 + +m[2] * 60 + +m[3]);
  if (!left.length || left.length !== plyCount) return null;
  const base = +tc[1]; const inc = +(tc[2] || 0);
  return {
    base,
    plies: left.map((l, i) => {
      const before = i >= 2 ? left[i - 2] : base;
      return { before, left: l, spent: Math.max(0, before + inc - l) };
    }),
  };
}
const fastLimit = (base) => Math.min(10, Math.max(3, base / 120)); // 5 s en 10 min
const isLow = (clk, base) => clk.before < base * 0.1;
const isFast = (clk, base) => clk.before >= base * 0.2 && clk.spent <= fastLimit(base);

// ---------- Données par partie ----------
/** Habitudes auxquelles se rattache une erreur (plusieurs possibles). */
function habitsOf({ category, motifs = [], phase, clk, base, forced }) {
  if (!ERRORS.includes(category)) return [];
  const out = [];
  if (motifs.includes('piece_en_prise')) out.push('piece_en_prise');
  if (motifs.some((m) => THREAT_MOTIFS.includes(m))) out.push('menace_adverse');
  if (motifs.some((m) => TACTIC_MOTIFS.includes(m))) out.push('tactique_manquee');
  if (clk && !forced && isFast(clk, base)) out.push('trop_vite');
  if (clk && !forced && isLow(clk, base)) out.push('manque_temps');
  if (phase) out.push(`phase_${phase}`);
  return out;
}

/** Compteurs d'un camp : coups et erreurs, en tout, joués vite, pendule basse, et par phase (hors théorie et coups forcés). */
function coachSide(game, report, color, phases) {
  const clock = clockInfo(game.pgn, game.timeControl, report.plies.length);
  const zero = () => ({ n: 0, err: 0 });
  const st = { all: zero(), fast: zero(), low: zero(), phases: Object.fromEntries(PHASES.map((p) => [p, zero()])), finds: 0, clock: !!clock, errors: [] };
  report.plies.forEach((p, i) => {
    const c = p.classification;
    if (p.color !== color || !c || c.category === 'theorie') return;
    const forced = p.legalCount === 1;
    if (forced) return;
    const err = ERRORS.includes(c.category);
    const add = (o) => { o.n += 1; if (err) o.err += 1; };
    const clk = clock ? clock.plies[i] : null;
    add(st.all); add(st.phases[phases[i]]);
    if (clk && isFast(clk, clock.base)) add(st.fast);
    if (clk && isLow(clk, clock.base)) add(st.low);
    if (goodMoveValue(report.plies, i) > 0) st.finds += 1;
    if (err) {
      const motifs = (p.explanation && p.explanation.motifs) || [];
      st.errors.push({ ply: p.ply, loss: c.loss, habits: habitsOf({ category: c.category, motifs, phase: phases[i], clk, base: clock && clock.base, forced }) });
    }
  });
  return st;
}

/** Valeur d'un bon coup : écart avec le 2e choix de Stockfish. 0 s'il était évident (théorie, forcé, simple reprise). */
function goodMoveValue(plies, i) {
  const p = plies[i];
  const c = p.classification;
  if (!c || !['brillant', 'tres_bon', 'meilleur'].includes(c.category) || !(p.legalCount > 1)) return 0;
  if (!p.best || !p.second || !p.second.score) return 0;
  const prev = plies[i - 1];
  if (prev && /x/.test(prev.san) && /x/.test(p.san) && prev.uci.slice(2, 4) === p.uci.slice(2, 4)) return 0;
  const gap = scoreWin(p.best.score) - scoreWin(p.second.score);
  return gap >= 10 ? gap : 0;
}

// ---------- Moments à revoir ----------
/** 3 moments au plus : la plus grosse erreur, une 2e (l'habitude travaillée d'abord), un bon coup. Dans l'ordre de la partie. */
function selectMoments(side, plies, color, focus) {
  const errs = side.errors.slice().sort((a, b) => b.loss - a.loss || a.ply - b.ply);
  const picked = [];
  if (errs.length) {
    const first = errs[0];
    picked.push(first);
    const far = errs.slice(1).filter((e) => Math.abs(e.ply - first.ply) >= 4);
    const main = (e) => e.habits.find((h) => !HABITS[h].phase) || null;
    const second = far.find((e) => focus && e.habits.includes(focus)) || far.find((e) => main(e) !== main(first)) || far[0];
    if (second) picked.push(second);
  }
  const out = picked.map((e) => ({ ply: e.ply, type: 'erreur' }));
  let best = null;
  plies.forEach((p, i) => {
    if (p.color !== color) return;
    const v = goodMoveValue(plies, i);
    if (v > 0 && (!best || v > best.v)) best = { v, ply: p.ply };
  });
  if (best) out.push({ ply: best.ply, type: 'bon' });
  return out.sort((a, b) => a.ply - b.ply);
}

// ---------- Habitudes ----------
const rate = (o) => (o.n ? (100 * o.err) / o.n : null);
const sum = (list) => list.reduce((a, o) => ({ n: a.n + o.n, err: a.err + o.err }), { n: 0, err: 0 });

/**
 * Jouer vite, manquer de temps ou une phase ne sont un problème que si l'on s'y trompe nettement plus
 * qu'ailleurs (× 1,25) : sinon on accuserait simplement la situation la plus fréquente.
 */
function contrast(items, id) {
  const pick = id === 'trop_vite' ? (s) => s.fast : id === 'manque_temps' ? (s) => s.low : HABITS[id].phase ? (s) => s.phases[HABITS[id].phase] : null;
  if (!pick) return null;
  const src = id === 'trop_vite' || id === 'manque_temps' ? items.filter((it) => it.side.clock) : items;
  const inside = sum(src.map((it) => pick(it.side)));
  const all = sum(src.map((it) => it.side.all));
  const outside = { n: all.n - inside.n, err: all.err - inside.err };
  const a = rate(inside); const b = rate(outside);
  return { inside: a, outside: b, ok: inside.n >= 20 && outside.n >= 20 && a > 1.25 * b };
}

const latest = (items) => items.slice().sort((a, b) => (b.endTime || 0) - (a.endTime || 0)).slice(0, WINDOW);

/** items : [{ id, endTime, side }], une entrée par partie analysée. confirmed : { habitude: nombre de réponses }. */
function findHabits(items, confirmed = {}) {
  const recent = latest(items);
  const out = [];
  for (const id of Object.keys(HABITS)) {
    const examples = [];
    let cost = 0; let count = 0;
    recent.forEach((it, i) => {
      const errs = it.side.errors.filter((e) => e.habits.includes(id));
      if (!errs.length) return;
      count += errs.length;
      cost += Math.pow(0.5, i / HALF_LIFE) * errs.reduce((s, e) => s + e.loss, 0);
      const worst = errs.reduce((a, b) => (b.loss > a.loss ? b : a));
      examples.push({ gameId: it.id, ply: worst.ply, endTime: it.endTime, loss: worst.loss });
    });
    if (examples.length < MIN_GAMES) continue;
    const ct = contrast(recent, id);
    if (ct && !ct.ok) continue;
    const h = HABITS[id];
    const conf = confirmed[id] || 0;
    out.push({
      id, label: h.label, focus: h.focus, phase: !!h.phase, games: examples.length, outOf: recent.length, count, cost,
      certainty: h.sure ? 'mesure' : conf >= 2 ? 'confirme' : 'hypothese', confirmed: conf,
      contrast: ct ? { inside: ct.inside, outside: ct.outside } : null, examples: examples.slice(0, 5),
    });
  }
  // Une phase dit où l'on se trompe, pas comment : elle passe après les habitudes concrètes.
  return out.sort((a, b) => a.phase - b.phase || b.cost - a.cost);
}

function strengths(items) {
  const recent = latest(items);
  const phases = PHASES.map((ph) => ({ phase: ph, label: PHASE_LABELS[ph], ...sum(recent.map((it) => it.side.phases[ph])) }))
    .filter((p) => p.n >= 60).map((p) => ({ ...p, rate: rate(p) })).sort((a, b) => a.rate - b.rate);
  const withFind = recent.filter((it) => it.side.finds > 0);
  return {
    games: recent.length, bestPhase: phases.length >= 2 ? phases[0] : null,
    finds: withFind.reduce((s, it) => s + it.side.finds, 0), findGames: withFind.length,
  };
}

/** Réponses du joueur qui confirment une hypothèse, sur la même fenêtre que les habitudes. answers : { "partie:demi-coup": { choix } }. */
function confirmations(items, answers) {
  const out = {};
  for (const it of latest(items)) for (const e of it.side.errors) {
    const a = answers[`${it.id}:${e.ply}`];
    if (!a) continue;
    for (const h of e.habits) if (HABITS[h].confirms && HABITS[h].confirms === a.choix) out[h] = (out[h] || 0) + 1;
  }
  return out;
}

// ---------- Suivi ----------
/** Taux d'erreurs de l'habitude pour 100 coups, avec sa variance (estimateur par quotient, la partie est l'unité). */
function habitRate(items, id) {
  const ph = HABITS[id].phase;
  const timed = id === 'trop_vite' || id === 'manque_temps'; // sans pendule, rien n'est mesuré : ce n'est pas « zéro erreur »
  const obs = items.filter((it) => !timed || it.side.clock).map((it) => ({ x: it.side.errors.filter((e) => e.habits.includes(id)).length, m: (ph ? it.side.phases[ph] : it.side.all).n })).filter((o) => o.m > 0);
  const n = obs.length; const M = obs.reduce((s, o) => s + o.m, 0); const X = obs.reduce((s, o) => s + o.x, 0);
  if (!n) return { games: 0, count: 0, per100: null, variance: null };
  const r = X / M;
  const v = n > 1 ? (n / (n - 1)) * obs.reduce((s, o) => s + (o.x - r * o.m) ** 2, 0) / (M * M) : null;
  return { games: n, count: X, per100: 100 * r, variance: v === null ? null : v * 10000 };
}

function compare(before, after) {
  if (before.games < MIN_COMPARE || after.games < MIN_COMPARE) return { verdict: 'trop_tot' };
  const diff = after.per100 - before.per100;
  const half = 1.96 * Math.sqrt(before.variance + after.variance);
  const verdict = diff + half < 0 ? 'baisse' : diff - half > 0 ? 'hausse' : diff < 0 ? 'baisse_incertaine' : 'pas_de_baisse';
  return { verdict, diff, low: diff - half, high: diff + half };
}

/**
 * Suivi d'un objectif { habit, startedAt } (secondes). played : toutes les parties rapides [{ id, endTime }] ;
 * les étapes se comptent en parties JOUÉES, pour ne pas dépendre de celles que l'on choisit d'analyser.
 */
function trackFocus(focus, played, items) {
  const byId = new Map(items.map((it) => [it.id, it]));
  const sorted = played.filter((g) => g.endTime).sort((a, b) => a.endTime - b.endTime);
  const before = sorted.filter((g) => g.endTime <= focus.startedAt).slice(-STAGE_GAMES);
  const later = sorted.filter((g) => g.endTime > focus.startedAt);
  const groups = { avant: before, pendant: later.slice(0, STAGE_GAMES), apres: later.slice(STAGE_GAMES, 2 * STAGE_GAMES) };
  const stats = {};
  for (const [k, list] of Object.entries(groups)) {
    const done = list.filter((g) => byId.has(g.id)).map((g) => byId.get(g.id));
    stats[k] = { played: list.length, missing: list.filter((g) => !byId.has(g.id)).map((g) => g.id), ...habitRate(done, focus.habit) };
  }
  const stage = later.length < STAGE_GAMES ? 'pendant' : later.length < 2 * STAGE_GAMES ? 'apres' : 'fini';
  return { habit: focus.habit, stage, stats, pendant: compare(stats.avant, stats.pendant), apres: compare(stats.avant, stats.apres) };
}

module.exports = {
  COACH_TIME_CLASS, CHOICES, HABITS, WINDOW, STAGE_GAMES, MIN_GAMES, MIN_COMPARE, ERRORS,
  clockInfo, isFast, isLow, habitsOf, coachSide, goodMoveValue, selectMoments, findHabits, strengths, confirmations, habitRate, compare, trackFocus,
};
