'use strict';
/**
 * Cours d'ouverture : lecture du texte source, jugement d'un coup et suivi des positions apprises.
 * Partagé par la fabrication (scripts/build-cours.js), l'interface et l'iPhone : aucun accès au disque ni au moteur.
 */
const { Chess, moveToUci } = require('./chessutil');
const { epd } = require('./openings');
const R = require('./repertoire');

/** Un autre coup est « jouable » s'il ne perd pas plus de 40 centipions par rapport au coup du cours et reste tenable. */
const TOLERANCE = 40;

function parseCours(texte, { id, nom, couleur }) {
  const debuts = {};
  const positions = {};
  const chapitres = [];
  const developpe = (s) => s.replace(/@(\w+)/g, (m, k) => { if (!(k in debuts)) throw new Error(`Début inconnu : @${k}`); return debuts[k]; });
  for (const brut of texte.split(/\r?\n/)) {
    const l = brut.trim();
    if (!l || l.startsWith('#')) continue;
    if (l.startsWith('==')) {
      const [cid, cnom, coups, plan] = l.slice(2).split('|').map((x) => x.trim());
      chapitres.push({ id: cid, nom: cnom, coups, plan, lignes: [] });
    } else if (l.startsWith('@')) {
      const i = l.indexOf('=');
      debuts[l.slice(1, i).trim()] = developpe(l.slice(i + 1).trim());
    } else if (l.startsWith('- ')) {
      const i = l.lastIndexOf(' : ', l.indexOf('@')); // le nom peut contenir « : », les coups commencent par @
      const ligne = { nom: l.slice(2, i).trim(), coups: [] };
      const c = new Chess();
      let derniere = null;
      for (const [, note, san] of developpe(l.slice(i + 3)).matchAll(/\{([^}]*)\}|(\S+)/g)) {
        if (note !== undefined) {
          if (!derniere) throw new Error(`${ligne.nom} : explication sans coup noir`);
          if (!derniere.explication) derniere.explication = note; // même position par un autre chemin : la première suffit
          continue;
        }
        const k = epd(c.fen());
        const p = positions[k] || (positions[k] = { ligne: c.history().join(' ') });
        const aTrouver = c.turn() === couleur;
        let m;
        try { m = c.move(san); } catch (e) { throw new Error(`${ligne.nom} : coup illégal ${san}`); }
        const u = moveToUci(m);
        ligne.coups.push(u);
        if (aTrouver) {
          if (p.coup && p.coup !== u) throw new Error(`${ligne.nom} : deux réponses (${p.coup}, ${u}) après ${p.ligne}`);
          p.coup = u;
          derniere = p;
        } else derniere = null;
      }
      if (c.turn() === couleur) throw new Error(`${ligne.nom} : la ligne doit finir par votre coup`);
      const k = epd(c.fen());
      if (!positions[k]) positions[k] = { ligne: c.history().join(' ') };
      chapitres[chapitres.length - 1].lignes.push(ligne);
    } else throw new Error(`Ligne illisible : ${l}`);
  }
  const muettes = Object.values(positions).filter((p) => p.coup && !p.explication);
  if (muettes.length) throw new Error(`Explication manquante :\n${muettes.map((p) => `${p.ligne} → ${p.coup}`).join('\n')}`);
  return { id, nom, couleur, chapitres, positions };
}

/** Positions à trouver dans une ligne, dans l'ordre : [{ cle, ply }]. */
function etapes(cours, ligne) {
  const c = new Chess();
  const out = [];
  ligne.coups.forEach((u, ply) => {
    if (c.turn() === cours.couleur) out.push({ cle: epd(c.fen()), ply });
    c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  });
  return out;
}

/** Verdict d'un coup : { type: 'bon' | 'jouable' | 'erreur', perte (centipions), suite: [uci] }. */
function juger(cours, cle, uci) {
  const p = cours.positions[cle];
  if (!p || !p.coup) return null;
  if (uci === p.coup) return { type: 'bon', perte: 0, suite: [] };
  const a = (p.autres || {})[uci];
  if (!a) return { type: 'erreur', perte: null, suite: [] };
  const perte = p.note - a[0];
  return { type: perte <= TOLERANCE ? 'jouable' : 'erreur', perte, suite: a.slice(1) };
}

/** « Joueur » fictif qui garde l'avancement des cours : la synchronisation avec l'iPhone et les rappels d'Aujourd'hui le suivent déjà. */
const JOUEUR_COURS = '_cours';
const CLE_RE = /^[1-8pnbrqkPNBRQK/]{15,80} [wb] (-|[KQkq]{1,4}) (-|[a-h][36])$/;

/** Nouvel état après une réponse. Réussir en avance ne rapproche pas du « par cœur » : seul l'espacement compte. */
function repondre(etat, reussi, now = Date.now()) {
  if (reussi && etat && etat.due > now) return { ...etat, attempts: etat.attempts + 1, successes: etat.successes + 1, last: now };
  return R.nextState(etat, reussi, now);
}

const connue = (s) => !!s && s.box >= 1;
const acquise = (s) => !!s && s.box >= 3;

/** Avancement d'un ensemble de lignes : positions distinctes, connues, à revoir maintenant. */
function avancement(cours, lignes, etats, now = Date.now()) {
  const cles = new Set();
  for (const l of lignes) for (const e of etapes(cours, l)) cles.add(e.cle);
  let connues = 0; let acquises = 0; let aRevoir = 0;
  for (const k of cles) {
    const s = etats[k];
    if (connue(s)) connues += 1;
    if (acquise(s)) acquises += 1;
    if (s && s.due <= now) aRevoir += 1;
  }
  return { total: cles.size, connues, acquises, aRevoir };
}

/** Positions déjà travaillées dont la date est passée, les plus en retard d'abord. */
function aRevoir(cours, etats, now = Date.now()) {
  return Object.keys(etats).filter((k) => cours.positions[k] && cours.positions[k].coup && etats[k].due <= now)
    .sort((a, b) => etats[a].due - etats[b].due);
}

/** Ligne à jouer en mélange : les lignes les moins sues sortent plus souvent. */
function tirer(cours, lignes, etats, hasard = Math.random) {
  const poids = lignes.map((l) => { const a = avancement(cours, [l], etats); return 1 + 3 * (1 - a.acquises / a.total); });
  let x = hasard() * poids.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lignes.length; i++) { x -= poids[i]; if (x < 0) return lignes[i]; }
  return lignes[lignes.length - 1];
}

module.exports = { TOLERANCE, parseCours, etapes, juger, avancement, aRevoir, tirer, connue, acquise, repondre, JOUEUR_COURS, CLE_RE };
