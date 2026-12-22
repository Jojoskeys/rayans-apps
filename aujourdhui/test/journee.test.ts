import { test } from "node:test";
import assert from "node:assert/strict";
import { ajouterTache, cocherTache, JOURNEE_VIDE, marquerEnvoye, minutesRevision, modifierTache, nettoyerJournee, planDu, planDuJour, rangerTaches, supprimerTache, textePlan, type EntreesPlan, type Tache } from "../src/core/journee.ts";

// Mardi 1er décembre 2026.
const J = "2026-12-01";
const at = (h: number, m = 0, d = 1) => new Date(2026, 11, d, h, m).getTime();
const tache = (id: string, titre: string, echeance: string | null, dureeMin: number, creeLe = 0): Tache => ({ id, titre, echeance, dureeMin, fait: false, creeLe });
const base = (p: Partial<EntreesPlan> = {}): EntreesPlan => ({
  jour: J, cours: [], prieres: null, sport: null, revisions: [], taches: [], examens: [], repas: [], preparerLeSoir: [], ...p,
});
const chevauche = (a: { debut: number; fin: number }, b: { debut: number; fin: number }) => a.debut < b.fin && b.debut < a.fin;

test("rien ne se chevauche, et les cours gardent 15 min de trajet", () => {
  const p = planDuJour(base({
    cours: [{ start: at(10), end: at(12), title: "Statistiques", room: "B12" }, { start: at(14), end: at(16), title: "Économie" }],
    prieres: { dhuhr: at(12, 40), asr: at(14, 50), maghrib: at(17, 10), isha: at(18, 50) },
    sport: { titre: "Haut du corps", debut: at(16, 40), dureeMin: 75 },
    revisions: [{ nom: "Révision", total: 40, minutes: 15 }],
    taches: [tache("a", "Projet de stats", "2026-12-04", 120)],
  }));
  for (let i = 0; i < p.blocs.length; i++) for (let k = i + 1; k < p.blocs.length; k++) assert.ok(!chevauche(p.blocs[i], p.blocs[k]), `${p.blocs[i].titre} / ${p.blocs[k].titre}`);
  const cours = p.blocs.filter((b) => b.type === "cours");
  for (const b of p.blocs.filter((x) => x.type === "tache" || x.type === "revision")) {
    for (const c of cours) assert.ok(b.fin <= c.debut - 15 * 60_000 || b.debut >= c.fin + 15 * 60_000, `${b.titre} trop près du cours`);
  }
  // La prière de Asr tombe pendant le cours : elle passe juste après.
  const asr = p.blocs.find((b) => b.titre.includes("Asr"))!;
  assert.ok(asr.debut >= at(16, 15));
  // La séance garde le créneau de son rappel.
  assert.equal(p.blocs.find((b) => b.type === "sport")!.debut, at(16, 40));
});

test("le plus urgent d'abord : tâche à rendre demain, puis révisions, puis le reste par date limite", () => {
  const p = planDuJour(base({
    revisions: [{ nom: "Hifz", total: 2, minutes: 15 }],
    taches: [tache("loin", "Mémoire", "2026-12-20", 60, 1), tache("vite", "Devoir de maths", "2026-12-02", 60, 2), tache("sans", "Ranger les notes", null, 30, 3)],
  }));
  const travail = p.blocs.filter((b) => b.type === "tache" || b.type === "revision").map((b) => b.titre);
  assert.deepEqual(travail, ["Devoir de maths", "Révisions : Hifz", "Mémoire", "Ranger les notes"]);
  assert.equal(p.blocs.find((b) => b.titre === "Devoir de maths")!.detail, "à rendre le lendemain");
});

test("blocs de 90 min au plus, pause de 10 min, plafond de travail", () => {
  const p = planDuJour(base({ taches: [tache("g", "Gros projet", null, 600)] }));
  const blocs = p.blocs.filter((b) => b.type === "tache");
  assert.ok(blocs.every((b) => b.fin - b.debut <= 90 * 60_000));
  for (let i = 1; i < blocs.length; i++) assert.ok(blocs[i].debut - blocs[i - 1].fin >= 10 * 60_000);
  assert.equal(p.travailMin, 300, "5 h un jour sans cours");
  const avecCours = planDuJour(base({ cours: [{ start: at(8), end: at(18), title: "Journée de TP" }], taches: [tache("g", "Gros projet", null, 600)] }));
  assert.ok(avecCours.travailMin <= 120);
});

test("une tâche urgente sans place est signalée", () => {
  const p = planDuJour(base({ cours: [{ start: at(7), end: at(22, 30), title: "Partiel" }], taches: [tache("u", "Rapport", J, 60)] }));
  assert.deepEqual(p.nonPlace, ["Rapport"]);
});

test("repas de Recettes, préparation du soir, et examens de la fac transformés en travail", () => {
  const p = planDuJour(base({
    repas: [{ repas: "dejeuner", titre: "Poulet riz" }, { repas: "diner", titre: "Omelette" }],
    preparerLeSoir: ["Overnight oats"],
    examens: [{ titre: "Partiel de stats", at: at(9, 0, 5), kind: "examen" }],
  }));
  const dej = p.blocs.find((b) => b.titre === "Déjeuner")!;
  assert.equal(dej.detail, "Poulet riz");
  assert.equal(dej.debut, at(12, 30));
  const prep = p.blocs.find((b) => b.type === "preparation")!;
  assert.ok(prep.debut >= p.blocs.find((b) => b.titre === "Dîner")!.fin);
  assert.ok(p.blocs.some((b) => b.titre === "Préparer l'examen : Partiel de stats"));
  // Déjà noté comme tâche : pas de doublon.
  const p2 = planDuJour(base({ examens: [{ titre: "Partiel de stats", at: at(9, 0, 5), kind: "examen" }], taches: [tache("x", "Réviser partiel de stats", null, 60)] }));
  assert.ok(!p2.blocs.some((b) => b.titre.startsWith("Préparer l'examen")));
});

test("le week-end commence à 9 h 30", () => {
  const p = planDuJour(base({ jour: "2026-12-05", taches: [tache("a", "Lire", null, 30)] }));
  assert.equal(p.blocs.find((b) => b.type === "tache")!.debut, at(9, 30, 5));
});

test("texte de la notification", () => {
  const p = planDuJour(base({ sport: { titre: "Jambes", debut: at(17), dureeMin: 75 }, taches: [tache("a", "Projet", "2026-12-02", 60)] }));
  const t = textePlan(p, ["Overnight oats"], ["Poulet", "Riz"]);
  assert.match(t, /^Ce soir : préparer Overnight oats\nÀ acheter : Poulet, Riz\n/);
  assert.match(t, /8 h 00 Projet/);
  assert.match(t, /17 h 00 Salle : Jambes/);
  assert.equal(textePlan(planDuJour(base()), [], []), "Rien de prévu : journée libre.");
});

test("tâches : ajout, modification, cocher, ranger, nettoyage", () => {
  let d = ajouterTache(JOURNEE_VIDE, "  Projet de stats ", "2026-12-04", 120, 10, "t1");
  d = ajouterTache(d, "   ", null, 30, 11, "t2");
  assert.equal(d.taches.length, 1);
  assert.equal(d.taches[0].titre, "Projet de stats");
  d = modifierTache(d, "t1", { dureeMin: 45, echeance: null });
  assert.deepEqual([d.taches[0].dureeMin, d.taches[0].echeance], [45, null]);
  d = cocherTache(d, "t1", 1000);
  assert.ok(d.taches[0].fait);
  assert.equal(rangerTaches(d, 1000 + 15 * 86_400_000, "1970-01-16").taches.length, 0);
  assert.equal(supprimerTache(d, "t1").taches.length, 0);
  const n = nettoyerJournee({ taches: [{ id: "a", titre: "x", echeance: "demain", dureeMin: -3 }, { titre: "sans id" }], reglages: { heureH: 40 } });
  assert.deepEqual(n.taches, [{ id: "a", titre: "x", echeance: null, dureeMin: 60, fait: false, creeLe: 0 }]);
  assert.equal(n.reglages.heureH, 21);
});

test("notification une fois par jour, dans les 3 h après l'heure", () => {
  assert.ok(!planDu(JOURNEE_VIDE, at(20, 59), J));
  assert.ok(planDu(JOURNEE_VIDE, at(21, 5), J));
  assert.ok(!planDu(JOURNEE_VIDE, at(23, 59, 1) + 60_000 * 60, J));
  assert.ok(!planDu(marquerEnvoye(JOURNEE_VIDE, J), at(21, 5), J));
});

test("temps estimé des révisions", () => {
  assert.equal(minutesRevision("revision", 0), 0);
  assert.equal(minutesRevision("revision", 10), 10);
  assert.equal(minutesRevision("revision", 200), 60);
  assert.equal(minutesRevision("hifz", 3), 20);
});

test("moments pris et journée allégée", () => {
  const p = planDuJour(base({ occupe: [{ start: at(8), end: at(18), titre: "Travail" }], travailMaxMin: 60, taches: [tache("a", "Projet", null, 240)] }));
  assert.ok(p.blocs.some((b) => b.type === "occupe" && b.titre === "Travail"));
  assert.ok(p.blocs.filter((b) => b.type === "tache").every((b) => b.debut >= at(18)));
  assert.equal(p.travailMin, 60);
});
