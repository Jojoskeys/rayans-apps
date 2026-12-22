/* Vue « Coach » : revoir une partie (3 moments), habitudes qui reviennent, une seule correction à la fois, suivi. */
import { Chessground } from 'chessground';
import { Chess } from 'chess.js';
import chessutil from '../core/chessutil.js';
import scoring from '../core/scoring.js';
import { campHtml } from './bilan-view.js';

const { playUciLine, formatLine, frSan } = chessutil;
const { formatScore, scoreWin } = scoring;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nb = (x, d = 1) => (x == null ? '—' : x.toFixed(d).replace('.', ','));
const pct = (x) => `${Math.round(x)} %`;
const jour = (t) => (t ? new Date(t * 1000).toLocaleDateString('fr-FR') : '');
const duree = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s` : `${Math.round(s)} s`);
const CERTITUDE = {
  mesure: ['fait', 'Fait mesuré'],
  hypothese: ['hyp', 'Hypothèse'],
  confirme: ['fait', 'Confirmé par vos réponses'],
};
const VERDICTS = {
  trop_tot: ['muted', 'Trop peu de parties pour conclure (il en faut au moins 10 analysées de chaque côté).'],
  baisse: ['ok', 'L’erreur revient nettement moins souvent.'],
  baisse_incertaine: ['warn', 'Un peu moins d’erreurs, mais l’écart peut encore venir du hasard.'],
  pas_de_baisse: ['warn', 'Pas de baisse pour l’instant.'],
  hausse: ['bad', 'L’erreur revient plus souvent qu’avant.'],
};

export function createCoachView({ api, toast, getPlayer, openInGame, openExercises, onQueue }) {
  const V = { data: null, loadedFor: null, review: null, idx: 0, choix: null, ia: {}, seq: 0, stale: false };
  let cg = null;
  const post = (route, body) => api(`/api/coach/${route}`, { joueur: getPlayer(), ...body });
  const on = (root, sel, f) => root.querySelectorAll(sel).forEach((b) => { b.onclick = () => f(b); });

  function board() {
    if (cg) return cg;
    cg = Chessground($('co-board'), { coordinates: true, viewOnly: true, animation: { enabled: true, duration: 150 }, highlight: { lastMove: true, check: true }, drawable: { enabled: true } });
    if (window.ResizeObserver) new ResizeObserver(() => { if ($('co-board').offsetWidth) cg.redrawAll(); }).observe($('co-board'));
    return cg;
  }

  // ---------- Accueil ----------
  async function load(force) {
    const me = getPlayer();
    $('co-review').hidden = !V.review; $('co-home').hidden = !!V.review;
    if (V.review) return;
    const home = $('co-home');
    if (!me) { home.innerHTML = '<div class="card muted">Importez d’abord vos parties.</div>'; return; }
    if (force || V.stale || V.loadedFor !== me || !V.data) {
      const seq = ++V.seq;
      if (V.loadedFor !== me || !V.data) home.innerHTML = '<div class="card muted">Le coach regarde vos parties…</div>';
      const d = await api(`/api/coach?joueur=${encodeURIComponent(me)}`);
      if (seq !== V.seq) return; // une demande plus récente est partie
      V.data = d; V.loadedFor = me; V.stale = false;
    }
    renderHome();
  }

  function opponentLine(g) {
    const white = g.white.username.toLowerCase() === String(getPlayer()).toLowerCase();
    const res = g.result === '1/2-1/2' ? 'nulle' : (g.result === '1-0') === white ? 'gagnée' : 'perdue';
    return `${campHtml(white)} contre ${esc((white ? g.black : g.white).username)} <span class="muted">· ${jour(g.endTime)} · ${res}</span>`;
  }

  function reviewCard(d) {
    const next = d.parties.find((g) => !g.revue);
    const todo = d.aAnalyser - d.enFile;
    const prep = d.aAnalyser
      ? `<div class="co-prep muted small">${d.enFile ? `${d.enFile} partie(s) en cours d’analyse. ` : ''}${todo ? `${todo} partie(s) utile(s) au coach ne sont pas encore analysées. <button class="linkish" data-act="preparer">Les analyser en arrière-plan</button>` : ''}</div>` : '';
    const body = next
      ? `<p>${opponentLine(next)}</p><button data-review="${esc(next.id)}">Revoir cette partie</button>`
      : `<p class="muted">${d.parties.length ? 'Toutes vos parties récentes analysées ont été revues.' : 'Aucune partie rapide analysée pour l’instant.'}</p>`;
    const others = d.parties.filter((g) => g !== next);
    return `<div class="card"><h3>Revoir une partie</h3>${body}${prep}
      ${others.length ? `<details><summary>Autres parties</summary><ul class="co-list">${others.map((g) => `<li>${opponentLine(g)} <button class="linkish" data-review="${esc(g.id)}">${g.revue ? 'relire' : 'revoir'}</button></li>`).join('')}</ul></details>` : ''}</div>`;
  }

  function stageRow(name, s, etape, note) {
    return `<tr><td>${name}<div class="muted small">${note}</div></td><td class="r">${s.games} / ${etape}</td><td class="r">${s.count}</td><td class="r"><b>${nb(s.per100)}</b></td></tr>`;
  }
  function focusCard(d) {
    const t = d.objectif;
    if (!t) {
      const h = d.habitudes[0];
      return `<div class="card"><h3>À corriger en ce moment</h3>${h
        ? `<p>Je vous propose : <b>${esc(h.label)}</b>. C’est l’habitude précise qui vous coûte le plus en ce moment.</p><button data-focus="${h.id}">Travailler cette habitude</button>`
        : '<p class="muted">Il faut plus de parties analysées pour proposer une correction.</p>'}</div>`;
    }
    const verdict = (t.stage === 'pendant' ? t.pendant : t.apres).verdict;
    const [cls, text] = VERDICTS[verdict];
    const head = {
      pendant: `<p class="co-focus">${esc(t.focus)}</p><div class="row"><button class="ghost" data-exos="${t.habit}">M’entraîner sur mes erreurs</button></div>`,
      apres: '<p>Le coach ne vous rappelle plus rien : ces 20 parties montrent si vous avez vraiment pris l’habitude.</p>',
      fini: '<p>Les trois étapes sont finies. Vous pouvez choisir une autre correction.</p>',
    }[t.stage];
    return `<div class="card"><h3>À corriger en ce moment : ${esc(t.label)}</h3>${head}
      <div class="tablewrap"><table class="tbl"><tr><th>Étape</th><th class="r">Parties analysées</th><th class="r">Erreurs</th><th class="r">Pour 100 coups</th></tr>
      ${stageRow('Avant', t.stats.avant, d.etape, 'vos 20 parties d’avant')}${stageRow('Avec le coach', t.stats.pendant, d.etape, `${t.stats.pendant.played} jouée(s)`)}${stageRow('Sans rappel', t.stats.apres, d.etape, `${t.stats.apres.played} jouée(s)`)}</table></div>
      <div class="status ${cls}">${text}</div>
      ${d.profondeursMelangees ? '<div class="warnbox">Vos parties n’ont pas toutes la même profondeur d’analyse : la comparaison est moins juste.</div>' : ''}
      <div class="row" style="margin-top:8px"><button class="${t.stage === 'fini' ? '' : 'linkish'}" data-act="arreter">${t.stage === 'fini' ? 'Choisir une autre correction' : 'Arrêter cette correction'}</button></div></div>`;
  }

  function habitRow(h, d) {
    const [cls, lab] = CERTITUDE[h.certainty];
    const c = h.contrast;
    return `<li><div class="row between"><b>${esc(h.label)}</b><span class="co-tag ${cls}">${lab}</span></div>
      <div>Dans <b>${h.games} partie(s) sur ${h.outOf}</b>, ${h.count} erreur(s).${c ? ` Vous vous trompez sur ${pct(c.inside)} de ces coups, contre ${pct(c.outside)} ailleurs.` : ''}</div>
      <div class="small muted">Exemples : ${h.examples.map((e) => `<button class="linkish" data-open="${esc(e.gameId)}" data-ply="${e.ply}">${jour(e.endTime)}, coup ${Math.ceil(e.ply / 2)}</button>`).join(' · ')}</div>
      ${d.objectif ? '' : `<button class="linkish small" data-focus="${h.id}">Travailler cette habitude</button>`}</li>`;
  }

  function renderHome() {
    const d = V.data; const home = $('co-home');
    const f = d.forces;
    const good = [
      f.bestPhase ? `Votre phase la plus solide : <b>${esc(f.bestPhase.label.toLowerCase())}</b> (${pct(f.bestPhase.rate)} de coups ratés).` : '',
      f.finds ? `Vous avez trouvé <b>${f.finds} coups importants</b> et pas évidents, dans ${f.findGames} parties sur ${f.games}.` : '',
    ].filter(Boolean);
    home.innerHTML = `<div class="co-col">${reviewCard(d)}
      <div class="card co-late"><h3>Vos habitudes</h3><p class="muted small">Sur vos ${f.games} dernières parties rapides analysées. Une habitude n’apparaît que si elle revient dans au moins 3 parties ; les anciennes comptent moins.</p>
        ${d.habitudes.length ? `<ul class="co-habits">${d.habitudes.map((h) => habitRow(h, d)).join('')}</ul>` : '<p class="muted">Rien qui revienne assez souvent pour l’instant.</p>'}</div></div>
      <div class="co-col">${focusCard(d)}
      ${good.length ? `<div class="card co-late"><h3>Ce que vous faites bien</h3>${good.map((g) => `<p>${g}</p>`).join('')}</div>` : ''}
      ${d.historique.length ? `<div class="card co-late"><h3>Corrections passées</h3><ul class="co-list">${d.historique.map((h) => `<li>${esc(h.label)} <span class="muted">· ${jour(h.startedAt)} → ${jour(h.endedAt)} · ${nb(h.avant)} puis ${nb(h.ensuite)} pour 100 coups${h.etape === 'apres' ? ' (sans rappel)' : ''}. ${VERDICTS[h.verdict][1]}</span></li>`).join('')}</ul></div>` : ''}</div>`;
    on(home, '[data-review]', (b) => startReview(b.dataset.review));
    on(home, '[data-open]', (b) => openInGame(b.dataset.open, +b.dataset.ply - 1));
    on(home, '[data-exos]', (b) => openExercises(b.dataset.exos, d.objectif.label));
    on(home, '[data-focus]', (b) => setFocus(b, b.dataset.focus));
    on(home, '[data-act="arreter"]', (b) => {
      if (d.objectif.stage !== 'fini' && !b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Confirmer : arrêter le suivi'; return; }
      setFocus(b, null);
    });
    on(home, '[data-act="preparer"]', (b) => run(b, async () => {
      const r = await post('preparer', {});
      toast(`${r.ajoutees} partie(s) ajoutée(s) à la file d’analyse.`); onQueue(); await load(true);
    }));
  }
  async function run(b, f) {
    b.disabled = true;
    try { await f(); } catch (e) { toast(e.message, true); b.disabled = false; }
  }
  const setFocus = (b, habitude) => run(b, async () => {
    const me = getPlayer(); const seq = ++V.seq;
    const d = await post('objectif', { habitude });
    if (seq === V.seq && me === getPlayer()) { V.data = d; renderHome(); } else await load(true);
  });

  // ---------- Revue d'une partie ----------
  async function startReview(id) {
    const me = getPlayer();
    try {
      const r = await post('revue', { gameId: id });
      if (me !== getPlayer()) return; // joueur changé entre-temps
      if (!r.moments.length) { toast('Rien d’important à revoir dans cette partie.'); await load(true); return; }
      V.review = r;
      const first = r.moments.findIndex((m) => !m.reponse);
      V.idx = first < 0 ? 0 : first; V.choix = null;
      $('co-review').hidden = false; $('co-home').hidden = true;
      show();
    } catch (e) { toast(e.message, true); }
  }
  function leave() { V.review = null; V.ia = {}; load(true).catch((e) => toast(e.message, true)); }

  const lineText = (fen, pv, n = 8) => (pv && pv.length ? formatLine(fen, playUciLine(fen, pv, n).sans) : '—');
  const arrow = (uci, brush) => ({ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush });

  function show() {
    const r = V.review; const m = r.moments[V.idx]; const s = m.solution;
    const c = new Chess(m.fen);
    board().set({
      fen: m.fen, orientation: r.color === 'w' ? 'white' : 'black', turnColor: c.turn() === 'w' ? 'white' : 'black', check: c.inCheck(),
      lastMove: m.precedent ? [m.precedent.slice(0, 2), m.precedent.slice(2, 4)] : undefined,
    });
    const shapes = [arrow(m.uci, s ? (s.type === 'bon' ? 'green' : 'red') : 'blue')];
    if (s && s.type !== 'bon' && s.best) shapes.push(arrow(s.best.uci, 'green'));
    cg.setAutoShapes(shapes); cg.redrawAll();
    const [top, bottom] = r.color === 'w' ? [r.black, r.white] : [r.white, r.black];
    $('co-top').innerHTML = `${esc(top.username)} <span class="muted">(${top.rating || '?'})</span>`;
    $('co-bottom').innerHTML = `${esc(bottom.username)} <span class="muted">(${bottom.rating || '?'})</span>`;
    renderPanel();
  }

  function solutionHtml(r, m) {
    const s = m.solution; const ia = V.ia[m.ply];
    const facts = s.type === 'bon'
      ? `<p><b>${esc(frSan(m.san))} était un très bon choix.</b>${s.second && s.second.score ? ` Vos chances de gain : ${pct(scoreWin(s.best.score))}, contre ${pct(scoreWin(s.second.score))} avec le meilleur des autres coups.` : ''}</p>
         <div class="small muted">Suite prévue</div><div class="line">${esc(lineText(m.fen, s.best.pv))}</div>`
      : `<p><span class="badge cat-${s.category}">${esc(s.label)}</span> Il fallait jouer <b>${esc(lineText(m.fen, s.best.pv, 1).replace(/^\d+\.+ /, ''))}</b> : vos chances de gain passent de ${pct(s.wBest)} à ${pct(s.wPlayed)}.</p>
         <div class="expl">${s.sentences.map((x) => `<p>${esc(x)}</p>`).join('')}</div>
         <div class="small muted">Avec le meilleur coup (${formatScore(s.best.score)})</div><div class="line">${esc(lineText(m.fen, s.best.pv))}</div>
         <div class="small muted">Après votre coup (${formatScore(s.played.score)})</div><div class="line">${esc(lineText(m.fen, s.played.pv))}</div>
         ${s.habitudes.length ? `<div class="small muted">Compté dans : ${s.habitudes.map(esc).join(', ')}.</div>` : ''}`;
    const texte = ia && ia.texte;
    const iaHtml = texte
      ? `<p>${esc(texte.lien)}</p><p><b>À retenir :</b> ${esc(texte.conseil)}</p>`
      : ia && ia.raison ? `<p class="muted small">${esc(ia.raison)} <button class="linkish" id="co-ia-retry">Réessayer</button></p>` : '<p class="muted small">L’IA locale réfléchit…</p>';
    return `<div class="muted small">Votre réponse : ${esc(r.choix[m.reponse.choix])}${m.reponse.texte ? ` (« ${esc(m.reponse.texte)} »)` : ''}</div>
      <div class="co-block"><span class="co-tag fait">Fait (Stockfish)</span>${facts}</div>
      <div class="co-block" aria-live="polite"><span class="co-tag hyp">Hypothèse (IA locale)</span>${iaHtml}</div>`;
  }

  function renderPanel() {
    const r = V.review; const m = r.moments[V.idx]; const p = $('co-panel');
    const no = `${m.fen.split(' ')[5]}${r.color === 'w' ? '.' : '…'} ${frSan(m.san)}`;
    const head = `<div class="row between"><b>Moment ${V.idx + 1} sur ${r.moments.length}</b><button class="ghost" id="co-quit">Quitter</button></div>
      <p class="ex-ask">Vous avez joué <b>${esc(no)}</b>${m.spent == null ? '' : ` <span class="muted">en ${duree(m.spent)}, avec ${duree(m.left)} à la pendule</span>`}.</p>`;
    if (m.solution) {
      const last = V.idx === r.moments.length - 1;
      p.innerHTML = `${head}${solutionHtml(r, m)}<div class="row" style="margin-top:10px">
        ${V.idx ? '<button class="ghost" id="co-prev">Précédent</button>' : ''}<button id="co-next">${last ? 'Terminer' : 'Moment suivant'}</button>
        <button class="ghost" id="co-game">Voir dans la partie</button></div>`;
      $('co-next').onclick = () => { if (last) return leave(); V.idx += 1; V.choix = null; show(); };
      if (V.idx) $('co-prev').onclick = () => { V.idx -= 1; show(); };
      $('co-game').onclick = () => openInGame(r.id, m.ply - 1);
      if ($('co-ia-retry')) $('co-ia-retry').onclick = () => { delete V.ia[m.ply]; renderPanel(); };
      if (!V.ia[m.ply]) askIa(r, m);
    } else {
      p.innerHTML = `${head}<p>Qu’aviez-vous en tête ? <span class="muted">Répondez avant de voir l’analyse : c’est peut-être un bon coup.</span></p>
        <div class="co-choices" role="group" aria-label="Votre réponse">${Object.entries(r.choix).map(([k, l]) => `<button class="ghost" data-choix="${k}" aria-pressed="false">${esc(l)}</button>`).join('')}</div>
        <label class="small" for="co-texte">Une précision, si vous voulez</label><textarea id="co-texte" rows="2" maxlength="300" placeholder="ex. je voulais attaquer la dame"></textarea>
        <button id="co-send" disabled>Voir l’analyse</button>`;
      V.choix = null;
      on(p, '[data-choix]', (b) => {
        V.choix = b.dataset.choix; $('co-send').disabled = false;
        p.querySelectorAll('[data-choix]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      });
      $('co-send').onclick = () => run($('co-send'), async () => {
        const fresh = await post('reponse', { gameId: r.id, ply: m.ply, choix: V.choix, texte: $('co-texte').value });
        if (V.review !== r) return;
        V.review = fresh; show();
      });
    }
    $('co-quit').onclick = leave;
  }

  async function askIa(r, m) {
    const wait = V.ia[m.ply] = {};
    let res;
    try { res = await post('explication', { gameId: r.id, ply: m.ply }); } catch (e) { res = { raison: e.message }; }
    if (V.ia[m.ply] !== wait || !V.review || V.review.id !== r.id) return; // revue quittée entre-temps
    V.ia[m.ply] = res;
    if (V.review.moments[V.idx].ply === m.ply) renderPanel();
  }

  return {
    open() { if (V.review) { $('co-review').hidden = false; $('co-home').hidden = true; board().redrawAll(); return Promise.resolve(); } return load(false).catch((e) => toast(e.message, true)); },
    /** Analyses, réglages ou joueur changés : l'accueil est rechargé ; une revue en cours n'est pas interrompue. */
    invalidate(player) { V.stale = true; if (player) { V.data = null; V.review = null; V.ia = {}; } },
  };
}
