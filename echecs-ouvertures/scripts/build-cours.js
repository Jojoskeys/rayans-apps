'use strict';
/**
 * Fabrique data/cours-caro-kann.json à partir de src/cours/caro-kann.txt.
 *  1. vérifie les lignes : coups légaux, UNE réponse noire par position, une explication partout,
 *     et une réponse à chaque coup blanc de la base lichess-org/chess-openings ;
 *  2. note avec Stockfish tous les coups noirs légaux de chaque position : l'app juge ensuite sans moteur, même sur l'iPhone.
 * Les notes sont gardées dans .cache/ : on peut interrompre et relancer (--secondes=60 limite la durée).
 * Usage : node scripts/build-cours.js [--moteur=chemin] [--secondes=60] [--verifier]
 */
const fs = require('fs');
const path = require('path');
const { Chess, moveToUci } = require('../src/core/chessutil');
const { createOpenings, epd } = require('../src/core/openings');
const { parseCours } = require('../src/core/cours');

const root = path.join(__dirname, '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const DEPTH = 16; // coup du cours et quatre meilleurs coups
const DEPTH_TOUS = 11; // tous les autres coups légaux (il suffit de voir ce qu'ils perdent)

const cours = parseCours(fs.readFileSync(path.join(root, 'src', 'cours', 'caro-kann.txt'), 'utf8'), { id: 'caro-kann', nom: 'Défense Caro-Kann', couleur: 'b' });
const openings = createOpenings(require('../data/openings.json'));
const manque = [];
for (const [fen, n] of Object.entries(cours.positions)) {
  if (n.coup) continue;
  for (const m of new Chess(`${fen} 0 1`).moves({ verbose: true })) if (n.ligne && openings.isBook(m.after) && !cours.positions[epd(m.after)]) manque.push(`${n.ligne} → ${m.san}`);
}
if (manque.length) { console.error(`Coups blancs de la théorie sans réponse :\n${manque.join('\n')}`); process.exit(1); }
const noires = Object.entries(cours.positions).filter(([, n]) => n.coup);
console.log(`${cours.chapitres.length} chapitres, ${cours.chapitres.reduce((a, c) => a + c.lignes.length, 0)} lignes, ${noires.length} positions à connaître.`);
if (args.verifier) process.exit(0);

const val = (s) => (s.mate !== undefined ? Math.sign(s.mate || -1) * (10000 - Math.abs(s.mate)) : s.cp);
(async () => {
  const { Engine } = require('../src/server/engine');
  const cacheFile = path.join(root, '.cache', 'cours-caro-kann.json');
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
  const bin = args.moteur || path.join(root, 'vendor', 'stockfish', process.platform === 'win32' ? 'stockfish.exe' : 'stockfish');
  const fin = Date.now() + (args.secondes ? +args.secondes * 1000 : Infinity);
  const todo = noires.filter(([fen, n]) => !cache[`${fen}|${n.coup}`]);
  const travail = async () => {
    const e = new Engine(bin, { threads: 2, hash: 128 });
    while (todo.length && Date.now() < fin) {
      const [fen, n] = todo.shift();
      const f = `${fen} 0 1`;
      const notes = {};
      const prendre = (r) => { for (const l of r.lines) notes[l.pv[0]] = { v: val(l.score), pv: l.pv.slice(1, 4) }; };
      const legal = new Chess(f).moves({ verbose: true }).map(moveToUci);
      prendre(await e.search({ fen: f, depth: DEPTH_TOUS, multipv: legal.length }));
      prendre(await e.search({ fen: f, depth: DEPTH, multipv: 4 }));
      prendre(await e.search({ fen: f, depth: DEPTH, multipv: 1, searchmoves: [n.coup] }));
      cache[`${fen}|${n.coup}`] = notes;
    }
    e.stop();
  };
  await Promise.all(Array.from({ length: 4 }, travail));
  fs.writeFileSync(cacheFile, JSON.stringify(cache));
  const reste = noires.filter(([fen, n]) => !cache[`${fen}|${n.coup}`]).length;
  if (reste) { console.log(`Reste ${reste} position(s) à noter : relancez la commande.`); process.exit(2); }
  for (const [fen, n] of noires) {
    const notes = cache[`${fen}|${n.coup}`];
    const best = Math.max(...Object.values(notes).map((x) => x.v));
    n.note = notes[n.coup].v;
    if (best - n.note > 40) console.log(`À revoir : ${n.ligne} → ${n.coup} (${n.note}, mieux : ${best})`);
    // { uci: [note en centipions, réponse blanche…] } ; la suite n'est utile que pour montrer une erreur.
    n.autres = Object.fromEntries(Object.entries(notes).filter(([u]) => u !== n.coup).map(([u, x]) => [u, [x.v, ...(n.note - x.v > 40 ? x.pv : [])]]));
  }
  fs.writeFileSync(path.join(root, 'data', 'cours-caro-kann.json'), JSON.stringify(cours));
  console.log(`data/cours-caro-kann.json écrit (${Math.round(fs.statSync(path.join(root, 'data', 'cours-caro-kann.json')).size / 1024)} Ko).`);
  process.exit(0);
})();
