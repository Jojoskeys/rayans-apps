/* Vue « Apprendre » : un cours d'ouverture à découvrir ligne par ligne, puis à jouer de mémoire. */
import { Chessground } from 'chessground';
import { Chess } from 'chess.js';
import C from '../core/cours.js';
import chessutil from '../core/chessutil.js';
import CARO from '../../data/cours-caro-kann.json';

const { frSan, formatLine, playUciLine, STANDARD_FEN } = chessutil;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const s = (n) => (n > 1 ? 's' : '');
const cleDe = (c) => c.fen().split(' ').slice(0, 4).join(' ');
const jouer = (c, u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const melanger = (t) => { const a = [...t]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function creerApprendre({ api, toast }) {
  const cours = CARO;
  const camp = cours.couleur === 'b' ? 'black' : 'white';
  const toutes = cours.chapitres.flatMap((ch) => ch.lignes);
  const V = { etats: {}, charge: false, chap: cours.chapitres[0], seance: null };
  let minuterie = null;

  const cg = Chessground($('ap-board'), {
    fen: STANDARD_FEN, orientation: camp, coordinates: true, animation: { enabled: true, duration: 220 },
    movable: { free: false, showDests: true, color: undefined, events: { after: (a, b) => repondre(a + b) } },
    premovable: { enabled: false }, highlight: { lastMove: true, check: true }, drawable: { enabled: true },
  });
  if (window.ResizeObserver) new ResizeObserver(() => { if ($('ap-board').offsetWidth) cg.redrawAll(); }).observe($('ap-board'));

  /** Montre une position ; aTrouver : c'est au joueur de jouer. */
  function montrer(c, { aTrouver = false, fleche = null } = {}) {
    const dests = new Map();
    if (aTrouver) for (const m of c.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) || []), m.to]);
    const h = c.history({ verbose: true }).at(-1);
    cg.set({ fen: c.fen(), turnColor: c.turn() === 'w' ? 'white' : 'black', check: c.inCheck(), lastMove: h ? [h.from, h.to] : undefined, movable: { color: aTrouver ? camp : undefined, dests } });
    cg.setAutoShapes(fleche ? [{ orig: fleche.slice(0, 2), dest: fleche.slice(2, 4), brush: 'green' }] : []);
  }
  const apres = (coups, n) => { const c = new Chess(); coups.slice(0, n).forEach((u) => jouer(c, u)); return c; };
  const sanDe = (c, u) => frSan(new Chess(c.fen()).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
  const numero = (c) => `${c.fen().split(' ')[5]}${c.turn() === 'w' ? '.' : '…'}`;
  const clic = (id, f) => { const b = $(id); if (b) b.onclick = f; };

  // ---------- Carte du cours ----------
  function jauge(a) {
    const p = (n) => `${(100 * n) / a.total}%`;
    return `<span class="ap-jauge"><span class="coeur" style="width:${p(a.acquises)}"></span><span class="connue" style="width:${p(a.connues - a.acquises)}"></span></span>`;
  }
  function carte() {
    const t = C.avancement(cours, toutes, V.etats);
    $('ap-carte').innerHTML = `<div class="ap-entete"><b>${esc(cours.nom)}</b><div class="muted small">${t.connues} position${s(t.connues)} connue${s(t.connues)} sur ${t.total}, dont ${t.acquises} par cœur</div>${jauge(t)}</div>
      ${cours.chapitres.map((ch) => {
    const a = C.avancement(cours, ch.lignes, V.etats);
    return `<button class="ap-chap${ch === V.chap ? ' on' : ''}" data-chap="${ch.id}"${ch === V.chap ? ' aria-current="true"' : ''}><span class="nom">${esc(ch.nom)}</span><span class="nb">${a.connues}/${a.total}</span><span class="coups">${esc(ch.coups)}</span>${jauge(a)}</button>`;
  }).join('')}`;
    $('ap-carte').querySelectorAll('[data-chap]').forEach((b) => { b.onclick = () => { V.chap = cours.chapitres.find((c) => c.id === b.dataset.chap); accueil(); if (window.innerWidth < 768) $('view-ap').scrollIntoView({ behavior: 'smooth' }); }; });
  }

  // Position commune à toutes les lignes du chapitre (là où il commence vraiment).
  function debutChapitre(ch) {
    const l = ch.lignes.map((x) => x.coups);
    let n = 0;
    while (l.every((x) => x[n] && x[n] === l[0][n])) n += 1;
    return apres(l[0], n);
  }

  function accueil() {
    clearTimeout(minuterie);
    V.seance = null;
    document.body.classList.remove('ap-session');
    carte();
    const ch = V.chap;
    montrer(debutChapitre(ch));
    $('ap-titre').textContent = '';
    const dues = C.aRevoir(cours, V.etats).length;
    $('ap-panel').innerHTML = `<h2>${esc(ch.nom)}</h2><div class="muted">${esc(ch.coups)}</div>
      <p class="ap-plan">${esc(ch.plan)}</p>
      <div class="ap-actions"><button id="ap-decouvrir">Découvrir</button><button id="ap-entrainer">M’entraîner</button></div>
      <div class="ap-actions"><button class="ghost" id="ap-melange">Tout mélangé, comme en partie</button>
        ${dues ? `<button class="ghost" id="ap-revoir">Réviser ${dues} position${s(dues)}</button>` : ''}</div>
      <ul class="ap-lignes">${ch.lignes.map((l, i) => {
    const a = C.avancement(cours, [l], V.etats);
    const [cl, txt] = a.acquises === a.total ? ['ok', 'par cœur'] : a.connues === a.total ? ['ok', 'connue'] : ['', `${a.connues} sur ${a.total}`];
    return `<li><button class="voir" data-voir="${i}" title="Découvrir cette ligne">${esc(l.nom)}</button><span class="etat ${cl}">${txt}</span><button class="ghost" data-jouer="${i}" aria-label="Jouer : ${esc(l.nom)}">Jouer</button></li>`;
  }).join('')}</ul>`;
    clic('ap-decouvrir', () => decouvrir(ch.lignes));
    clic('ap-entrainer', () => entrainer(melanger(ch.lignes), ch.nom));
    clic('ap-melange', () => entrainer([C.tirer(cours, toutes, V.etats)], null, true));
    clic('ap-revoir', () => reviser(C.aRevoir(cours, V.etats)));
    $('ap-panel').querySelectorAll('[data-voir]').forEach((b) => { b.onclick = () => decouvrir(ch.lignes, +b.dataset.voir); });
    $('ap-panel').querySelectorAll('[data-jouer]').forEach((b) => { b.onclick = () => entrainer([ch.lignes[+b.dataset.jouer]], ch.lignes[+b.dataset.jouer].nom); });
  }

  // ---------- Découvrir ----------
  function decouvrir(lignes, i = 0) {
    document.body.classList.add('ap-session');
    // On reprend là où la ligne se sépare de la précédente : inutile de revoir dix fois le même début.
    const pas = C.etapes(cours, lignes[i]);
    const prec = i > 0 ? lignes[i - 1].coups : [];
    let n = 0;
    while (prec[n] && prec[n] === lignes[i].coups[n]) n += 1;
    V.seance = { mode: 'decouvrir', lignes, i, pas, k: Math.max(0, pas.findIndex((p) => p.ply >= n)) };
    page();
  }
  function page() {
    const { lignes, i, pas, k } = V.seance;
    const l = lignes[i];
    const { cle, ply } = pas[k];
    const avant = apres(l.coups, ply);
    const c = apres(l.coups, ply + 1);
    montrer(avant);
    clearTimeout(minuterie);
    minuterie = setTimeout(() => montrer(c, { fleche: l.coups[ply] }), 550);
    $('ap-titre').textContent = l.nom;
    const fin = k === pas.length - 1;
    const h = avant.history();
    $('ap-panel').innerHTML = `<div class="muted">Ligne ${i + 1} sur ${lignes.length}, coup ${k + 1} sur ${pas.length}</div>
      <p class="ap-suite">Les Blancs jouent ${esc(frSan(h.at(-1)))}. Tu réponds :</p>
      <div class="ap-coup">${numero(avant)} ${esc(sanDe(avant, l.coups[ply]))}</div>
      <p class="ap-note">${esc(cours.positions[cle].explication)}</p>
      <div class="ap-actions">${k ? '<button class="ghost" id="ap-avant">Précédent</button>' : ''}
        ${fin ? '<button id="ap-moi">À moi de jouer cette ligne</button>' : '<button id="ap-apres">Coup suivant</button>'}
        ${fin && i < lignes.length - 1 ? '<button class="ghost" id="ap-ligne">Ligne suivante</button>' : ''}
        <button class="ghost" id="ap-quitter">Quitter</button></div>
      <p class="ap-suite">${esc(formatLine(STANDARD_FEN, c.history()))}</p>`;
    clic('ap-avant', () => { V.seance.k -= 1; page(); });
    clic('ap-apres', () => { V.seance.k += 1; page(); });
    clic('ap-ligne', () => decouvrir(lignes, i + 1));
    clic('ap-moi', () => entrainer([l], l.nom, false, () => (i < lignes.length - 1 ? decouvrir(lignes, i + 1) : accueil())));
    clic('ap-quitter', accueil);
  }

  // ---------- S'entraîner ----------
  function seance(p) {
    clearTimeout(minuterie);
    document.body.classList.add('ap-session');
    V.seance = { mode: 'jouer', vues: new Set(), ratees: new Set(), reussies: 0, i: -1, suite: null, ...p };
    suivante();
  }
  // Une étape du programme : une ligne entière, ou une seule position à revoir.
  const entrainer = (lignes, titre, melange = false, suite = null) => seance({ programme: lignes.map((ligne) => ({ ligne })), titre, melange, suite });
  function ligneDe(cle) {
    for (const ligne of toutes) { const e = C.etapes(cours, ligne).find((x) => x.cle === cle); if (e) return { ligne, seule: e.ply }; }
    return null;
  }
  const reviser = (cles) => seance({ programme: cles.map(ligneDe).filter(Boolean), titre: 'Révision' });

  function suivante() {
    const Q = V.seance;
    Q.i += 1;
    if (Q.i >= Q.programme.length) {
      // Les positions ratées sont reposées avant la fin, jusqu'à ce qu'elles soient trouvées.
      if (Q.ratees.size) { Q.programme.push(...[...Q.ratees].map(ligneDe)); Q.ratees = new Set(); Q.rappel = true; } else return bilan();
    }
    const e = Q.programme[Q.i];
    Q.ligne = e.ligne;
    Q.seule = e.seule;
    Q.ply = e.seule ?? 0;
    if (!Q.melange && e.seule === undefined) {
      const reste = C.etapes(cours, e.ligne).find((x) => !Q.vues.has(x.cle)); // début déjà joué dans cette séance : on passe
      if (!reste) return suivante();
      Q.ply = reste.ply;
    }
    Q.verdict = null; Q.manque = false;
    const c = apres(Q.ligne.coups, Math.max(0, Q.ply - 1));
    montrer(c);
    minuterie = setTimeout(demander, 450);
    return undefined;
  }

  function demander() {
    const Q = V.seance;
    if (!Q || Q.mode !== 'jouer') return;
    Q.c = apres(Q.ligne.coups, Q.ply);
    if (Q.c.turn() !== cours.couleur) { Q.ply += 1; Q.c = apres(Q.ligne.coups, Q.ply); }
    Q.cle = cleDe(Q.c);
    Q.verdict = null; Q.manque = false; Q.solution = false;
    montrer(Q.c, { aTrouver: true });
    rendre();
  }

  async function noter(reussi) {
    const Q = V.seance;
    if (!reussi) Q.ratees.add(Q.cle);
    if (Q.vues.has(Q.cle)) return; // seul le premier essai de la séance compte
    Q.vues.add(Q.cle);
    if (reussi) Q.reussies += 1;
    const { cle } = Q;
    try { V.etats[cle] = (await api('/api/cours/reponse', { cle, reussi })).etat; carte(); } catch (e) { toast(`Progression non enregistrée : ${e.message}`, true); }
  }

  function repondre(uci) {
    const Q = V.seance;
    if (!Q || Q.mode !== 'jouer' || !Q.c) return;
    const v = C.juger(cours, Q.cle, uci);
    Q.verdict = { ...v, san: sanDe(Q.c, uci), uci };
    if (v.type === 'bon') {
      const nouvelle = !V.etats[Q.cle];
      const facile = !Q.manque && !nouvelle;
      if (!Q.manque) noter(true);
      const c = apres(Q.ligne.coups, Q.ply + 1);
      montrer(c);
      rendre();
      if (facile && Q.seule === undefined) minuterie = setTimeout(continuer, 900);
      return;
    }
    if (v.type === 'erreur' && !Q.manque) { Q.manque = true; noter(false); }
    rendre();
    montrer(Q.c, { aTrouver: true });
    // La réponse blanche qui punit l'erreur, en rouge.
    if (v.type === 'erreur' && v.suite.length) cg.setAutoShapes([{ orig: v.suite[0].slice(0, 2), dest: v.suite[0].slice(2, 4), brush: 'red' }]);
  }

  function continuer() {
    clearTimeout(minuterie);
    const Q = V.seance;
    if (!Q || Q.mode !== 'jouer' || !Q.verdict || Q.verdict.type !== 'bon') return;
    Q.verdict = null;
    if (Q.seule !== undefined) { suivante(); return; }
    if (Q.ply + 1 >= Q.ligne.coups.length) { finLigne(); return; }
    Q.ply += 2;
    demander();
  }

  function finLigne() {
    const Q = V.seance;
    if (!Q.melange) { suivante(); return; }
    const ch = cours.chapitres.find((x) => x.lignes.includes(Q.ligne));
    $('ap-titre').textContent = '';
    const n = Q.ratees.size;
    $('ap-panel').innerHTML = `<h2>${esc(ch.nom)}</h2><div class="muted">${esc(Q.ligne.nom)}</div>
      <p class="ap-plan">${n ? `Ligne terminée, avec ${n} position${s(n)} à revoir.` : 'Ligne terminée sans faute.'} La théorie s’arrête ici. Ton plan : ${esc(ch.plan)}</p>
      <div class="ap-actions"><button id="ap-encore">Autre ligne au hasard</button>${n ? '<button class="ghost" id="ap-rates">Rejouer mes erreurs</button>' : ''}<button class="ghost" id="ap-quitter">Quitter</button></div>`;
    clic('ap-encore', () => { let l; do l = C.tirer(cours, toutes, V.etats); while (l === Q.ligne); entrainer([l], null, true); });
    clic('ap-rates', () => reviser([...Q.ratees]));
    clic('ap-quitter', accueil);
  }

  function bilan() {
    const Q = V.seance;
    const total = Q.vues.size;
    const suite = Q.suite || accueil;
    $('ap-titre').textContent = '';
    $('ap-panel').innerHTML = `<h2>${total && Q.reussies === total ? 'Sans faute' : 'Séance terminée'}</h2>
      <p class="ap-plan">${Q.reussies} position${s(Q.reussies)} sur ${total} trouvée${s(Q.reussies)} du premier coup. ${Q.reussies < total ? 'Les autres reviendront très vite en révision.' : 'Elles reviendront plus tard, de plus en plus espacées.'}</p>
      <div class="ap-actions"><button id="ap-fini">${Q.suite ? 'Continuer' : 'Retour au cours'}</button></div>`;
    clic('ap-fini', suite);
    return undefined;
  }

  function rendre() {
    const Q = V.seance;
    const v = Q.verdict;
    const p = cours.positions[Q.cle];
    const bon = sanDe(Q.c, p.coup);
    const h = Q.c.history();
    $('ap-titre').textContent = Q.melange ? 'Quelle variante ? À toi de la reconnaître' : Q.ligne.nom;
    let bloc = '';
    if (v && v.type === 'bon') bloc = `<div class="ap-verdict bon"><b>${esc(v.san)}, c’est ça.</b><p>${esc(p.explication)}</p></div>`;
    else if (v && v.type === 'jouable') bloc = `<div class="ap-verdict jouable"><b>${esc(v.san)} est jouable aussi.</b><p>Ce n’est pas une faute, mais dans ce cours tu apprends un autre coup, pour toujours savoir quoi faire. Cherche-le.</p></div>`;
    else if (v) {
      const pions = v.perte == null ? null : v.perte / 100;
      const combien = pions == null ? 'Ce coup est moins bon.' : pions > 15 ? 'Ce coup perd la partie.' : `Il coûte l’équivalent de ${pions.toFixed(1).replace('.', ',')} pion${pions >= 2 ? 's' : ''}.`;
      const suite = v.suite.length ? ` Suite probable : ${formatLine(Q.c.fen(), playUciLine(Q.c.fen(), [v.uci, ...v.suite]).sans)}.` : '';
      bloc = `<div class="ap-verdict erreur"><b>${esc(v.san)} ${pions != null && pions < 1 ? 'est moins bon.' : 'est une erreur.'}</b><p>${esc(combien + suite)}</p></div>`;
    }
    if (Q.solution && !(v && v.type === 'bon')) bloc += `<div class="ap-coup">${numero(Q.c)} ${esc(bon)}</div><p class="ap-note">${esc(p.explication)}</p><p class="muted">Joue ce coup sur l’échiquier pour continuer.</p>`;
    $('ap-panel').innerHTML = `<div class="muted">${Q.rappel ? 'Tes erreurs, encore une fois' : Q.melange ? 'Comme en vraie partie' : `${esc(Q.titre || '')}, étape ${Q.i + 1} sur ${Q.programme.length}`}</div>
      <p class="ap-note" style="margin-top:12px">${h.length ? `Les Blancs viennent de jouer <b>${esc(frSan(h.at(-1)))}</b>. ` : ''}${v && v.type === 'bon' ? '' : 'Trouve le meilleur coup des Noirs.'}</p>
      ${bloc}
      <div class="ap-actions">${v && v.type === 'bon' ? '<button id="ap-continuer">Continuer</button>' : Q.solution ? '' : '<button class="ghost" id="ap-aide">Montre-moi</button>'}
        <button class="ghost" id="ap-quitter">Quitter</button></div>
      <p class="ap-suite">${esc(formatLine(STANDARD_FEN, v && v.type === 'bon' ? [...h, new Chess(Q.c.fen()).move({ from: p.coup.slice(0, 2), to: p.coup.slice(2, 4) }).san] : h))}</p>`;
    clic('ap-continuer', continuer);
    clic('ap-aide', () => { Q.solution = true; Q.verdict = null; if (!Q.manque) { Q.manque = true; noter(false); } rendre(); montrer(Q.c, { aTrouver: true, fleche: p.coup }); });
    clic('ap-quitter', accueil);
  }

  // Clavier : Entrée, espace ou flèche droite avancent ; flèche gauche revient en arrière (découverte).
  document.addEventListener('keydown', (e) => {
    if ($('view-ap').hidden || !V.seance || e.target.matches('input, select, button')) return;
    const b = ['Enter', ' ', 'ArrowRight'].includes(e.key) ? $('ap-continuer') || $('ap-apres') : e.key === 'ArrowLeft' ? $('ap-avant') : null;
    if (b) { e.preventDefault(); b.click(); }
  });

  return {
    async ouvrir() {
      cg.redrawAll();
      if (V.seance) return; // une séance en cours reste là où elle en était
      if (!V.charge) { accueil(); V.etats = (await api('/api/cours')).etats; V.charge = true; }
      if (!V.seance) accueil();
    },
  };
}
