// Vérifie que Kagami apprend vraiment : on le fait jouer contre des joueurs simulés.
// Lancer : node duel/test.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const Mind = new Function(html.split('/*MIND*/')[1].split('/*END*/')[0] + ';return Mind;')();
const r3 = () => Math.floor(Math.random() * 3);

const players = {
  hasard: () => r3(),
  'toujours à gauche à 60 %': () => (Math.random() < 0.6 ? 0 : r3()),
  'ne répète presque jamais': (h) => {
    const last = h.at(-1)?.d ?? r3();
    return Math.random() < 0.12 ? last : (last + 1 + Math.floor(Math.random() * 2)) % 3;
  },
  'tourne en rond à 70 %': (h) => (Math.random() < 0.7 ? ((h.at(-1)?.d ?? 0) + 1) % 3 : r3()),
  'change quand il est bloqué': (h) => {
    const e = h.at(-1);
    return !e || Math.random() < 0.2 ? r3() : e.b ? (e.d + 1) % 3 : e.d;
  },
};

function rate(play, from, to, runs = 400) {
  let read = 0, n = 0;
  for (let k = 0; k < runs; k++) {
    const m = new Mind();
    for (let i = 0; i < to; i++) {
      const g = m.guard(), d = play(m.h);
      if (i >= from) { n++; read += g === d; }
      m.learn(d, g === d);
    }
  }
  return read / n;
}

const out = {};
for (const [name, play] of Object.entries(players)) {
  out[name] = { '1er duel': rate(play, 0, 25), '3e duel': rate(play, 50, 75) };
  console.log(name.padEnd(28), ...Object.entries(out[name]).map(([k, v]) => `${k} : ${(v * 100).toFixed(0)} %`));
}
assert(Math.abs(out.hasard['3e duel'] - 1 / 3) < 0.03, 'contre le hasard, il ne doit rien deviner de plus');
for (const [name, v] of Object.entries(out)) {
  if (name === 'hasard') continue;
  assert(v['3e duel'] > 0.4, name + ' : il doit deviner plus que le hasard');
  assert(v['3e duel'] >= v['1er duel'] - 0.01, name + ' : il doit progresser');
}
// La mémoire enregistrée se recharge à l'identique.
const m = new Mind(); for (let i = 0; i < 30; i++) m.learn(i % 3, false);
const copy = new Mind(JSON.parse(JSON.stringify({ h: m.h, t: m.t, w: m.w })));
assert.deepEqual(copy.look(), m.look());
console.log('OK');
