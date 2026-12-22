'use strict';
// Regroupe l'interface (esbuild) dans dist-ui/.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist-ui');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
esbuild.buildSync({
  entryPoints: [path.join(root, 'src', 'ui', 'app.js')],
  bundle: true, format: 'iife', target: 'chrome120', outfile: path.join(out, 'app.js'), minify: true, legalComments: 'eof', logLevel: 'warning',
});
const cg = path.join(root, 'node_modules', 'chessground', 'assets');
fs.writeFileSync(path.join(out, 'chessground.css'), ['chessground.base.css', 'chessground.brown.css', 'chessground.cburnett.css']
  .map((f) => `/* chessground ${f} — GPL-3.0 (lichess-org/chessground) */\n` + fs.readFileSync(path.join(cg, f), 'utf8')).join('\n'));
// Les pièces de l'échiquier servent aussi d'icônes dans le menu : une variable CSS par pièce.
const pieces = [...fs.readFileSync(path.join(cg, 'chessground.cburnett.css'), 'utf8').matchAll(/piece\.(\w+)\.(white|black)\s*\{\s*background-image:\s*(url\([^)]*\))/g)]
  .filter((m) => ['knight', 'rook', 'queen', 'king'].includes(m[1]));
if (pieces.length !== 8) throw new Error(`Pièces du menu introuvables dans chessground (${pieces.length} sur 8)`);
fs.appendFileSync(path.join(out, 'chessground.css'), `\n:root {\n${pieces.map((m) => `  --pc-${m[1]}-${m[2]}: ${m[3]};`).join('\n')}\n}\n`);
for (const f of ['index.html', 'styles.css']) fs.copyFileSync(path.join(root, 'src', 'ui', f), path.join(out, f));
console.log('Interface construite dans dist-ui/');
