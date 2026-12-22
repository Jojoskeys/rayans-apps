import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeText } from "../src/shared/merge.ts";
import * as memoire from "../../memoire/src/core/model.ts";
import * as focus from "../../focus/src/core/model.ts";
import { TYPES_DISTRACTION } from "../../focus/src/core/travail.ts";
import * as calcul from "../../calcul/src/core/model.ts";
import * as calme from "../../calme/src/core/model.ts";
import * as langues from "../../langues/src/core/model.ts";
import * as lecture from "../../lecture/src/core/model.ts";
import * as culture from "../../culture/src/core/model.ts";
import * as mots from "../../mots/src/core/model.ts";
import * as sommeil from "../../sommeil/src/core/model.ts";

const T = new Date(2026, 11, 20, 12).getTime(), JOUR = 86_400_000;
type Obj = Record<string, any>;
// Pour chaque app : une liste, et un élément daté valable.
const APPS: [string, { emptyDb(): any; parseDb(t: string): any; fusionner(a: any, b: any): any }, string, (id: string, at: number) => Obj][] = [
  ["memoire", memoire, "palais", (id, at) => ({ id, nom: id, lieux: [], createdAt: at, updatedAt: at })],
  ["focus", focus, "distractions", (id, at) => ({ id, at, type: TYPES_DISTRACTION[0].id })],
  ["calcul", calcul, "resultats", (id, at) => ({ id, at, type: "add", exo: "libre", n: 5, justes: 5, ms: 1000 })],
  ["calme", calme, "gratitudes", (id, at) => ({ id, at, maj: at, jour: "2026-12-01", texte: "a", textes: ["a"], choses: ["a"], lignes: ["a"] })],
  ["langues", langues, "resultats", (id, at) => ({ id, at, langue: "zh", exo: "quiz", niveau: 1, score: 1, max: 1 })],
  ["lecture", lecture, "notes", (id, at) => ({ id, maj: at, at, texteId: "a", texte: "a" })],
  ["culture", culture, "cartes", (id, at) => ({ id, ajoutee: at, maj: at, vues: 1 })],
  ["mots", mots, "phrases", (id, at) => ({ id, at, mots: ["a"], texte: "a" })],
  ["sommeil", sommeil, "bilans", (id, at) => ({ id, at, reponses: [0, 0, 0, 0, 0, 0, 0], score: 0 })],
];

for (const [app, m, champ, elt] of APPS) test(`Tout effacer (${app}) : l'ancien ne revient pas, le nouveau est gardé, une copie s'importe`, () => {
  const efface = JSON.stringify({ ...m.emptyDb(), effaceLe: T });
  const autre = { ...m.emptyDb(), [champ]: [elt("vieux", T - JOUR), elt("neuf", T + JOUR)] };
  const lus = (t: string) => (JSON.parse(t)[champ] as Obj[]).map((x) => x.id);
  const relu = m.parseDb(JSON.stringify(autre))[champ].length;
  for (const [l, r] of [[efface, JSON.stringify(autre)], [JSON.stringify(autre), efface]]) {
    const f = mergeText(app, null, l, r)!;
    if (relu === 2) assert.deepEqual(lus(f), ["neuf"]);
    assert.equal(JSON.parse(f).effaceLe, T);
    assert.equal(m.parseDb(f).effaceLe, T);
  }
  assert.equal(relu, 2, "exemple refusé par l'app : le corriger");
  // Importer une copie après l'effacement la remet, et elle survit à la synchro suivante.
  const importe = JSON.stringify(m.fusionner(m.parseDb(efface), m.parseDb(JSON.stringify(autre))));
  assert.equal(lus(mergeText(app, null, importe, efface)!).length, 2);
});
