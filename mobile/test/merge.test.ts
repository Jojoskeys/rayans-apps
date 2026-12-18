import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeById, mergeHifz, mergeRevision, mergeRoutine, mergeSettings, mergeText } from "../src/shared/merge.ts";

const card = (id: string, lastReview: number | null, updated = 1, extra = {}) => ({ id, deckId: "d", updated, question: id, sched: { lastReview, due: 0 }, ...extra });
const db = (cards: unknown[], reviews: unknown[] = [], settings = { retention: 0.9 }) => ({ format: "rayans-revision", version: 1, decks: [{ id: "d", name: "D", created: 1 }], cards, reviews, settings });

test("collection : ajouts des deux côtés gardés, suppression propagée", () => {
  const base = [{ id: "a" }, { id: "b" }];
  const local = [{ id: "a" }, { id: "b" }, { id: "c" }]; // c ajouté sur le PC
  const remote = [{ id: "a" }, { id: "d" }]; // b supprimé sur l'iPhone, d ajouté
  const r = mergeById(base, local, remote, (x) => x.id, () => false).map((x) => x.id).sort();
  assert.deepEqual(r, ["a", "c", "d"]);
  // Sans base (premier envoi) : tout est gardé.
  assert.deepEqual(mergeById(undefined, local, remote, (x) => x.id, () => false).map((x) => x.id).sort(), ["a", "b", "c", "d"]);
});

test("Révision : la carte révisée le plus tard l'emporte, journaux réunis", () => {
  const base = db([card("c1", 100), card("c2", 100)]);
  const pc = db([card("c1", 500, 1, { sched: { lastReview: 500, due: 9 } }), card("c2", 100)], [{ cardId: "c1", ts: 500 }]);
  const phone = db([card("c1", 100), card("c2", 700, 1, { sched: { lastReview: 700, due: 7 } }), card("c3", null, 800)], [{ cardId: "c2", ts: 700 }]);
  const m = mergeRevision(base, pc, phone);
  const by = Object.fromEntries(m.cards.map((c: any) => [c.id, c]));
  assert.equal(by.c1.sched.lastReview, 500); // révisée sur le PC
  assert.equal(by.c2.sched.lastReview, 700); // révisée sur l'iPhone
  assert.ok(by.c3); // créée sur l'iPhone
  assert.deepEqual(m.reviews.map((r: any) => r.ts), [500, 700]);
});

test("réglages : chaque côté garde ce qu'il a changé", () => {
  assert.deepEqual(mergeSettings({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 3 }), { a: 2, b: 3 });
});

test("Hifz : cartes par date de dernière révision, activité au maximum", () => {
  const m = mergeHifz(undefined,
    { verses: { "1:1": "memorized" }, cards: { p1: { last: "2026-11-10", reps: 3 } }, activity: { "2026-11-16": { reviews: 2, memorized: 0 } }, settings: {} },
    { verses: { "1:2": "weak" }, cards: { p1: { last: "2026-11-15", reps: 4 } }, activity: { "2026-11-16": { reviews: 5, memorized: 1 } }, settings: {} });
  assert.equal(m.cards.p1.reps, 4);
  assert.deepEqual(Object.keys(m.verses).sort(), ["1:1", "1:2"]);
  assert.deepEqual(m.activity["2026-11-16"], { reviews: 5, memorized: 1 });
});

test("routine : cases cochées des deux appareils, décochage propagé", () => {
  const base = { items: [{ id: "r1" }], done: { "2026-11-17": ["r1"] }, sent: [] };
  const pc = { items: [{ id: "r1" }, { id: "r2" }], done: { "2026-11-17": ["r1", "r2"] }, sent: [] };
  const phone = { items: [{ id: "r1" }], done: { "2026-11-17": [] }, sent: [] }; // décoché sur l'iPhone
  const m = mergeRoutine(base, pc, phone);
  assert.deepEqual(m.items.map((i: any) => i.id), ["r1", "r2"]);
  assert.deepEqual(m.done["2026-11-17"], ["r2"]);
});

test("texte : vide d'un côté, identique, ou fusion", () => {
  assert.equal(mergeText("revision", null, null, "x"), "x");
  assert.equal(mergeText("revision", null, "y", null), "y");
  assert.equal(mergeText("revision", null, "z", "z"), "z");
  const t = mergeText("revision", null, JSON.stringify(db([card("a", 1)])), JSON.stringify(db([card("b", 2)])));
  assert.equal(JSON.parse(t!).cards.length, 2);
});

test("fac : emploi du temps du dernier téléchargement, mails et échéances des deux côtés", async () => {
  const { mergeFac } = await import("../src/shared/merge.ts");
  const pc = { icsUrl: "u", groups: ["G4"], allowedSenders: [], courses: [{ uid: "c2" }], lastFetch: 200, mails: [], overrides: [], deadlines: [{ id: "d1", at: 5 }] };
  const phone = { icsUrl: "u", groups: ["G4"], allowedSenders: [], courses: [{ uid: "c1" }], lastFetch: 100, mails: [{ id: "m1", addedAt: 9, proposals: [] }], overrides: [], deadlines: [{ id: "d2", at: 3 }] };
  const m = mergeFac(undefined, pc, phone);
  assert.deepEqual(m.courses, [{ uid: "c2" }]);
  assert.deepEqual(m.mails.map((x: any) => x.id), ["m1"]);
  assert.deepEqual(m.deadlines.map((x: any) => x.id), ["d2", "d1"]);
});

test("Objectifs du jour : case cochée d'un côté, objectif remplacé de l'autre", async () => {
  const { mergeObjectifs } = await import("../src/shared/merge.ts");
  const o = (id: string, fait = false) => ({ id, domaine: "sante", titre: id, detail: "", mesure: null, facile: false, fait });
  const reglages = { domaines: ["foi", "etudes", "ecran", "sante"], nombre: 3 };
  const base = { jours: { "2026-11-17": [o("eau"), o("marche"), o("fajr")] }, envoyes: [], reglages };
  // PC : « eau » cochée. iPhone : rien changé ce jour-là, mais le lendemain préparé.
  const pc = { ...base, jours: { "2026-11-17": [o("eau", true), o("marche"), o("fajr")] } };
  const tel = { ...base, jours: { ...base.jours, "2026-11-18": [o("lit")] } };
  const m = mergeObjectifs(base, pc, tel);
  assert.equal(m.jours["2026-11-17"][0].fait, true);
  assert.deepEqual(m.jours["2026-11-18"].map((x: { id: string }) => x.id), ["lit"]);
  // Les deux ont changé la même journée : la liste locale est gardée, les cases cochées des deux côtés aussi.
  const a = { ...base, jours: { "2026-11-17": [o("eau", true), o("marche"), o("fajr")] } };
  const b = { ...base, jours: { "2026-11-17": [o("eau"), o("marche"), o("fajr", true)] } };
  const ab = mergeObjectifs(base, a, b);
  assert.deepEqual(ab.jours["2026-11-17"].map((x: { fait: boolean }) => x.fait), [true, false, true]);
});

test("Bilan : matin et soir les plus récents, liste prévue cochée des deux côtés, adhkar", async () => {
  const { mergeBilan } = await import("../src/shared/merge.ts");
  const reglages = {};
  const prevu = [{ id: "p1", texte: "Réviser", fait: false }, { id: "p2", texte: "Appeler maman", fait: false }];
  const base = { jours: { "2026-11-18": { prevu } }, envoyes: [], reglages };
  // PC : bilan du matin et p1 coché ; iPhone : p2 coché et adhkar as-sabâh.
  const pc = { ...base, jours: { "2026-11-18": { prevu: [{ ...prevu[0], fait: true }, prevu[1]], matin: { humeur: 4, ressenti: "Bien", at: 2 } } } };
  const tel = { ...base, jours: { "2026-11-18": { prevu: [prevu[0], { ...prevu[1], fait: true }], adhkar: { sabah: 5 } } } };
  const m = mergeBilan(base, pc, tel).jours["2026-11-18"];
  assert.deepEqual(m.prevu.map((p: { fait: boolean }) => p.fait), [true, true]);
  assert.equal(m.matin.ressenti, "Bien");
  assert.equal(m.adhkar.sabah, 5);
  // Adhkar décoché sur un appareil après synchro : décoché partout.
  const coche = { jours: { "2026-11-18": { adhkar: { masa: 9 } } }, envoyes: [], reglages };
  const decoche = { jours: { "2026-11-18": {} }, envoyes: [], reglages };
  assert.equal(mergeBilan(coche, decoche, coche).jours["2026-11-18"].adhkar, undefined);
  // Deux bilans du soir : le plus récent l'emporte.
  const s1 = { jours: { "2026-11-17": { soir: { humeur: 3, journee: "PC", ressenti: "", at: 10 } } }, envoyes: [], reglages };
  const s2 = { jours: { "2026-11-17": { soir: { humeur: 5, journee: "iPhone", ressenti: "", at: 20 } } }, envoyes: [], reglages };
  assert.equal(mergeBilan(undefined, s1, s2).jours["2026-11-17"].soir.journee, "iPhone");
});

test("Objectifs : deux listes différentes pour le même jour → les deux appareils gardent la même", async () => {
  const { mergeObjectifs } = await import("../src/shared/merge.ts");
  const o = (id: string, fait = false) => ({ id, domaine: "sante", titre: id, detail: "", mesure: null, facile: false, fait });
  const pc = { jours: { "2026-11-17": [o("eau", true), o("marche")] }, envoyes: [], reglages: {} };
  const tel = { jours: { "2026-11-17": [o("lit"), o("fruit")] }, envoyes: [], reglages: {} };
  const surPc = mergeObjectifs(undefined, pc, tel);
  const surTel = mergeObjectifs(undefined, tel, pc);
  assert.deepEqual(surPc.jours, surTel.jours);
});

test("Sport : journaux réunis ; même séance saisie sur les deux appareils → la plus récente", async () => {
  const { mergeSport } = await import("../src/shared/merge.ts");
  const s = (jour: string, type: string, at: number, reps: number) => ({ id: `${jour}-${type}`, jour, type, exercices: [{ bloc: "squat", series: [{ charge: 80, reps }] }], at });
  const base = { debut: "2026-11-16", journal: [], perfs: [], ajustements: [] };
  const pc = { ...base, journal: [s("2026-11-16", "upper", 10, 5)] };
  const tel = { ...base, journal: [s("2026-11-17", "leg", 20, 8), s("2026-11-16", "upper", 30, 6)] };
  const m = mergeSport(base, pc, tel);
  assert.deepEqual(m.journal.map((x: { jour: string }) => x.jour), ["2026-11-17", "2026-11-16"]);
  assert.equal(m.journal.find((x: { type: string }) => x.type === "upper").exercices[0].series[0].reps, 6);
  assert.deepEqual(mergeSport(base, tel, pc).journal, m.journal, "même résultat sur les deux appareils");
});

test("objectifs : compteur modifié des deux côtés → la plus grande valeur ; sport : réglages et semaine gardés", async () => {
  const { mergeObjectifs, mergeSport } = await import("../src/shared/merge.ts");
  const o = (id: string, extra = {}) => ({ id, domaine: "sante", titre: id, detail: "", mesure: null, facile: false, fait: false, ...extra });
  const base = { jours: { "2026-11-17": [o("pas", { valeur: 1000 }), o("fruit")] }, envoyes: [], reglages: {} };
  const pc = { ...base, jours: { "2026-11-17": [o("pas", { valeur: 3000 }), o("fruit", { fait: true })] } };
  const tel = { ...base, jours: { "2026-11-17": [o("pas", { valeur: 8000 }), o("fruit")] } };
  const m = mergeObjectifs(base, pc, tel);
  assert.equal(m.jours["2026-11-17"].find((x: { id: string }) => x.id === "pas").valeur, 8000);
  assert.ok(m.jours["2026-11-17"].find((x: { id: string }) => x.id === "fruit").fait);

  const sb = { debut: "2026-11-16", journal: [], perfs: [], ajustements: [], reglages: {}, semaine: null };
  const spc = { ...sb, reglages: { "developpe-couche": { depart: 85, max: 100, increment: 2 } } };
  const stel = { ...sb, semaine: ["upper", "leg", "fractionne", "push", "pull", "seuil", "repos"] };
  const s = mergeSport(sb, spc, stel);
  assert.deepEqual(s.reglages, spc.reglages);
  assert.deepEqual(s.semaine, stel.semaine);
});

test("Mémoire : séances et résultats du PC et de l'iPhone gardés tous les deux", () => {
  const vide = { format: "rayans-memoire", version: 1 };
  const pc = { ...vide, resultats: [{ id: "1", jeu: "corsi", at: 1, niveau: 4, score: 4, max: 4, reussi: true }], seances: { "2026-11-21": { etapes: ["echauffement"] } } };
  const iphone = { ...vide, resultats: [{ id: "2", jeu: "mots", at: 2, niveau: 8, score: 7, max: 8, reussi: true }], seances: { "2026-11-21": { etapes: ["revisions"], fin: 5 } } };
  const m = JSON.parse(mergeText("memoire", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-memoire");
  assert.deepEqual(m.resultats.map((r: { id: string }) => r.id), ["1", "2"]);
  assert.deepEqual(m.seances["2026-11-21"].etapes.sort(), ["echauffement", "revisions"]);
  assert.equal(m.seances["2026-11-21"].fin, 5);
});

test("Sommeil : nuits notées sur le PC et sur l'iPhone gardées toutes les deux, la plus récente gagne", () => {
  const vide = { format: "rayans-sommeil", version: 1 };
  const pc = { ...vide, nuits: [{ id: "2026-11-20", coucher: "23:10", lever: "06:55", energie: 3, maj: 1 }, { id: "2026-11-21", coucher: "23:40", lever: "07:00", energie: 2, maj: 5 }] };
  const iphone = { ...vide, nuits: [{ id: "2026-11-21", coucher: "23:15", lever: "06:56", energie: 4, maj: 9 }, { id: "2026-11-19", coucher: "22:50", lever: "06:50", energie: 5, maj: 2 }] };
  const m = JSON.parse(mergeText("sommeil", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-sommeil");
  assert.deepEqual(m.nuits.map((n: { id: string }) => n.id), ["2026-11-19", "2026-11-20", "2026-11-21"]);
  assert.equal(m.nuits.find((n: { id: string }) => n.id === "2026-11-21").energie, 4);
});

test("Focus : résultats et distractions du PC et de l'iPhone gardés tous les deux", () => {
  const vide = { format: "rayans-focus", version: 1 };
  const pc = { ...vide, resultats: [{ id: "1", exo: "flanker", at: 1, niveau: 2, score: 18, max: 20, reussi: true }] };
  const iphone = { ...vide, resultats: [{ id: "2", exo: "stroop", at: 2, niveau: 3, score: 14, max: 16, reussi: true }] };
  const m = JSON.parse(mergeText("focus", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-focus");
  assert.deepEqual(m.resultats.map((r: { id: string }) => r.id), ["1", "2"]);
});

test("Calcul : résultats du PC et de l'iPhone gardés tous les deux", () => {
  const vide = { format: "rayans-calcul", version: 1 };
  const pc = { ...vide, resultats: [{ id: "1", sorte: "astuce", ref: "x11", at: 1, bonnes: 9, total: 10, tempsMoyenMs: 3000 }] };
  const iphone = { ...vide, resultats: [{ id: "2", sorte: "defi", ref: "60s", at: 2, bonnes: 15, total: 17, tempsMoyenMs: 3500 }] };
  const m = JSON.parse(mergeText("calcul", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-calcul");
  assert.deepEqual(m.resultats.map((r: { id: string }) => r.id).sort(), ["1", "2"]);
});

test("Calme : respirations et « 3 choses bien » du PC et de l'iPhone gardées toutes les deux", () => {
  const vide = { format: "rayans-calme", version: 1 };
  const pc = { ...vide, respirations: [{ id: "1", at: 1, jour: "2026-11-26", rythme: "six", dureeMin: 3, secondes: 180, terminee: true }] };
  const iphone = { ...vide, gratitudes: [{ id: "g", at: 2, jour: "2026-11-27", choses: [{ quoi: "a", pourquoi: "b" }], maj: 2 }] };
  const m = JSON.parse(mergeText("calme", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-calme");
  assert.deepEqual(m.respirations.map((r: { id: string }) => r.id), ["1"]);
  assert.deepEqual(m.gratitudes.map((g: { id: string }) => g.id), ["g"]);
});

test("Mots : mots appris et phrases du PC et de l'iPhone gardés tous les deux", () => {
  const carte = (id: string, maj: number) => ({ id, etape: 1, due: 5, vues: 1, justes: 1, connu: false, ajoutee: 1, maj });
  const a = { format: "rayans-mots", version: 1, cartes: [carte("corroborer", 2)], phrases: [{ id: "p1", mots: ["corroborer"], texte: "Du PC.", at: 1 }] };
  const b = { format: "rayans-mots", version: 1, cartes: [carte("nuancer", 3)], phrases: [{ id: "p2", mots: ["nuancer"], texte: "De l'iPhone.", at: 2 }] };
  const m = JSON.parse(mergeText("mots", null, JSON.stringify(a), JSON.stringify(b))!);
  assert.deepEqual(m.cartes.map((c: { id: string }) => c.id), ["corroborer", "nuancer"]);
  assert.equal(m.phrases.length, 2);
});

test("Culture : cartes et réponses du PC et de l'iPhone gardées toutes les deux", () => {
  const vide = { format: "rayans-culture", version: 1 };
  const a = { ...vide, reponses: [{ id: "r1", at: 1, carte: "q1", juste: true, niveau: 1 }] };
  const b = { ...vide, reponses: [{ id: "r2", at: 2, carte: "q2", juste: false, niveau: 2 }] };
  const m = JSON.parse(mergeText("culture", null, JSON.stringify(a), JSON.stringify(b))!);
  assert.equal(m.format, "rayans-culture");
  assert.deepEqual(m.reponses.map((r: { id: string }) => r.id), ["r1", "r2"]);
});

test("Échecs Vision : résultats du PC et de l'iPhone gardés tous les deux", () => {
  const vide = { format: "rayans-echecs-vision", version: 1 };
  const pc = { ...vide, resultats: [{ id: "1", exo: "memoire", at: 1, niveau: 2, score: 8, max: 10, reussi: true }] };
  const iphone = { ...vide, resultats: [{ id: "2", exo: "vision", at: 2, niveau: 1, score: 3, max: 4, reussi: true }] };
  const m = JSON.parse(mergeText("echecs-vision", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-echecs-vision");
  assert.deepEqual(m.resultats.map((r: { id: string }) => r.id), ["1", "2"]);
});

test("Langues : mots et résultats du PC et de l'iPhone gardés tous les deux, carte la plus récente gagne", () => {
  const vide = { format: "rayans-langues", version: 1 };
  const carte = (maj: number, etape: number) => ({ id: "zh:你好", langue: "zh", mot: "你好", vu: 1, etape, due: 2, justes: etape, fautes: 0, maj });
  const pc = { ...vide, cartes: [carte(5, 2)], resultats: [{ id: "1", langue: "zh", exo: "cartes", at: 1, niveau: 1, score: 8, max: 10 }] };
  const iphone = { ...vide, cartes: [carte(3, 1)], resultats: [{ id: "2", langue: "ar", exo: "lettres", at: 2, niveau: 1, score: 9, max: 10 }] };
  const m = JSON.parse(mergeText("langues", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-langues");
  assert.equal(m.cartes.length, 1);
  assert.equal(m.cartes[0].etape, 2);
  assert.deepEqual(m.resultats.map((r: { id: string }) => r.id), ["1", "2"]);
});

test("Lecture : résultats et résumés du PC et de l'iPhone gardés tous les deux", () => {
  const vide = { format: "rayans-lecture", version: 1 };
  const pc = { ...vide, resultats: [{ id: "1", exo: "lecture", texteId: "abeilles", niveau: 1, at: 1, mots: 300, ms: 90000, mpm: 200, bonnes: 6, total: 7, part: 6 / 7 }] };
  const iphone = { ...vide, resumes: [{ id: "r", texteId: "abeilles", at: 2, texte: "Les abeilles dansent.", idees: [1], total: 5 }] };
  const m = JSON.parse(mergeText("lecture", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-lecture");
  assert.deepEqual(m.resultats.map((r: { id: string }) => r.id), ["1"]);
  assert.deepEqual(m.resumes.map((r: { id: string }) => r.id), ["r"]);
});

test("Adhkar : matin fait sur le PC, soir fait sur l'iPhone, tasbih au plus grand total", () => {
  const vide = { format: "rayans-adhkar", version: 1 };
  const pc = { ...vide, faits: { "2026-11-30": { matin: 100 } }, tasbih: { "2026-11-30": { subhanallah: 33 } } };
  const iphone = { ...vide, faits: { "2026-11-30": { soir: 200 } }, tasbih: { "2026-11-30": { subhanallah: 50 } } };
  const m = JSON.parse(mergeText("adhkar", null, JSON.stringify(pc), JSON.stringify(iphone))!);
  assert.equal(m.format, "rayans-adhkar");
  assert.deepEqual(m.faits["2026-11-30"], { matin: 100, soir: 200 });
  assert.equal(m.tasbih["2026-11-30"].subhanallah, 50);
});
