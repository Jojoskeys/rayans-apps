// Plan de demain (processus principal) : tâches dans journee.json, lecture (seulement) de Rayan's Recettes et de
// Rayan's Prière, séance de sport et cours déjà connus d'Aujourd'hui ; notification du plan le soir, une fois.
import { ipcMain } from "electron";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ecrireTexte, lireJson } from "../../../commun/fichier-sur.ts";
import { todayISO, type SourceCount } from "../core/counts.ts";
import { cinqPrieres } from "../core/prieres.ts";
import { effacerAjustement, hm, ajouterJours, ajouterTache, cocherTache, JOURNEE_VIDE, marquerEnvoye, minutesRevision, modifierTache, nettoyerJournee, planDu, planDuJour, rangerTaches, reglerJournee, supprimerTache, textePlan, type JourneeData, type ReglagesJournee, type Repas, type Tache } from "../core/journee.ts";
import type { DisplayCourse, Deadline } from "../core/fac.ts";
import type { JourneeView } from "../renderer/api-types.ts";
import { priereFile } from "./bilan.ts";
import { appliquerActions, promptSysteme } from "../core/assistant.ts";
import { demanderIA, MODELE } from "./ia.ts";
import { dossierFavoris, lireFavoris } from "../../../recettes/src/main/source.ts";
import { normaliser } from "../../../recettes/src/core/donnees.ts";
import { preparationsDuJour, recettesDuJour } from "../../../recettes/src/core/plan.ts";
import { listeCourses } from "../../../recettes/src/core/courses.ts";
import { fusionner } from "../../../recettes/src/core/lecture.ts";

interface Ctx {
  dataDir: string;
  clock: () => number;
  notify: (title: string, body: string) => void;
  changed: () => void;
  cours: () => DisplayCourse[];
  examens: () => Deadline[];
  counts: () => SourceCount[];
  sport: (jour: string) => { titre: string; debut: number | null; dureeMin: number; detail?: string } | null;
}

let ctx: Ctx;
let data: JourneeData = JOURNEE_VIDE;
const file = () => path.join(ctx.dataDir, "journee.json");

/** Données de Rayan's Recettes (seulement lues) : lancé par Rayan's Launcher ou seul. */
export function recettesFile(): string {
  if (process.env.RECETTES_DATA_FILE) return process.env.RECETTES_DATA_FILE;
  const c = [
    path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "fr.rayan.launcher", "data", "rayans-recettes", "recettes.json"),
    path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Rayans Recettes", "recettes.json"),
  ];
  return c.filter((f) => fs.existsSync(f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || c[0];
}

function load() {
  const lu = lireJson(file());
  if (lu === undefined) { data = { ...JOURNEE_VIDE, taches: [], envoyes: [] }; } else try { data = nettoyerJournee(lu); } catch { data = { ...JOURNEE_VIDE, taches: [], envoyes: [] }; }
}
function save() {
  ecrireTexte(file(), JSON.stringify(data, null, 1));
}
function commit(next: JourneeData) {
  if (next === data) return;
  data = next;
  try { save(); } catch (e) { console.error(e); }
}

const ecart = (a: string, b: string) => {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86_400_000);
};

/** Repas de demain, préparations (ce soir et demain soir) et courses, d'après le plan de Rayan's Recettes. */
function cuisine(aujourdhui: string, demain: string): { repas: { repas: Repas; titre: string }[]; ceSoir: string[]; demainSoir: string[]; aAcheter: string[]; erreur: string | null } {
  const vide = { repas: [], ceSoir: [], demainSoir: [], aAcheter: [] };
  let d;
  try { d = normaliser(JSON.parse(fs.readFileSync(recettesFile(), "utf8"))); } catch { return { ...vide, erreur: null }; }
  if (!d.plan) return { ...vide, erreur: null };
  const lecture = lireFavoris(dossierFavoris());
  const parId = new Map(fusionner(lecture.recettes, [], d.perso).map((r) => [r.id, r]));
  const iDemain = ecart(d.plan.debut, demain);
  const iAuj = iDemain - 1;
  const dans = (i: number) => i >= 0 && i <= 6;
  const repas = dans(iDemain) ? recettesDuJour(d.plan, parId, iDemain).map((x) => ({ repas: x.repas as Repas, titre: x.recette.titre })) : [];
  const ceSoirP = dans(iAuj) ? preparationsDuJour(d.plan, parId, iAuj).filter((p) => p.quand === "ce-soir") : [];
  const demainSoirP = dans(iDemain) ? preparationsDuJour(d.plan, parId, iDemain).filter((p) => p.quand === "ce-soir") : [];
  // À acheter : ce qu'il faut pour les repas de demain et ce qui se prépare ce soir ou demain soir, sauf ce qui est déjà pris.
  const pour = [...(dans(iDemain) ? recettesDuJour(d.plan, parId, iDemain).map((x) => x.recette) : []), ...ceSoirP.map((p) => p.recette), ...demainSoirP.map((p) => p.recette)];
  const unique = [...new Map(pour.map((r) => [r.id, r])).values()];
  const aAcheter = listeCourses(unique).flatMap((g) => g.articles).filter((a) => !d.achetes[a.cle]).map((a) => a.nom);
  const titres = (l: { recette: { titre: string } }[]) => [...new Set(l.map((p) => p.recette.titre))];
  return { repas, ceSoir: titres(ceSoirP), demainSoir: titres(demainSoirP), aAcheter, erreur: lecture.trouve ? null : "Dossier de Rayan's Favoris introuvable : recettes sans titre." };
}

export function journeeView(): JourneeView {
  const now = ctx.clock();
  const aujourdhui = todayISO(now);
  // Après minuit (avant 4 h, la journée n'est pas finie), « demain » reste le jour qui suit la journée en cours.
  const demain = ajouterJours(aujourdhui, 1);
  const midi = (() => { const [a, m, j] = demain.split("-").map(Number); return new Date(a, m - 1, j, 12).getTime(); })();
  let prieres: ReturnType<typeof cinqPrieres> = null;
  try { prieres = cinqPrieres(JSON.parse(fs.readFileSync(priereFile(), "utf8")), midi); } catch { /* Prière pas réglée */ }
  const c = cuisine(aujourdhui, demain);
  const aj = data.ajustements[demain];
  const s = ctx.sport(demain);
  const revisions = ctx.counts().filter((x) => (x.total ?? 0) > 0).map((x) => ({ nom: NOMS[x.id], total: x.total ?? 0, minutes: minutesRevision(x.id, x.total ?? 0) }));
  const plan = planDuJour({
    jour: demain,
    cours: ctx.cours().filter((x) => !x.cancelled).map((x) => ({ start: x.start, end: x.end, title: x.title, room: x.room })),
    prieres,
    sport: s && s.debut !== null ? { ...s, debut: s.debut } : null,
    revisions,
    taches: data.taches,
    examens: ctx.examens().map((x) => ({ titre: x.title, at: x.at, kind: x.kind })),
    repas: c.repas,
    preparerLeSoir: c.demainSoir,
    occupe: aj?.occupe,
    travailMaxMin: aj?.travailMaxMin,
  });
  const changements = aj ? [
    ...(aj.sport === "annule" ? ["Pas de salle"] : typeof aj.sport === "number" ? [`Salle à ${hm(aj.sport)}`] : []),
    ...aj.occupe.map((o) => `${o.titre} de ${hm(o.start)} à ${hm(o.end)}`),
    ...(aj.travailMaxMin !== undefined ? [`${aj.travailMaxMin} min de travail au plus`] : []),
  ] : [];
  return { plan, ceSoir: c.ceSoir, aAcheter: c.aAcheter, taches: data.taches, reglages: data.reglages, recettesErreur: c.erreur, changements, ia: { modele: MODELE }, texte: textePlan(plan, c.ceSoir, c.aAcheter) };
}

const NOMS: Record<SourceCount["id"], string> = { revision: "Révision", hifz: "Hifz", ouvertures: "Ouvertures", memoire: "Mémoire" };

/** Chaque minute : notification du plan de demain à l'heure réglée, une fois par jour. */
export function checkJournee() {
  const now = ctx.clock();
  commit(rangerTaches(data, now, todayISO(now)));
  const jour = todayISO(now);
  if (!planDu(data, now, jour)) return;
  commit(marquerEnvoye(data, jour));
  const v = journeeView();
  ctx.notify("Ton plan pour demain", v.texte);
}

/** Changements demandés pour un jour (lus aussi par le rappel de sport). */
export const ajustementDu = (jour: string) => data.ajustements[jour];

export function setupJournee(c: Ctx) {
  ctx = c;
  load();
  const h = (name: string, fn: (...a: unknown[]) => JourneeData) =>
    ipcMain.handle(name, (_e, ...a: unknown[]) => { commit(fn(...a)); ctx.changed(); return journeeView(); });
  h("tache-ajouter", (titre, echeance, duree) => ajouterTache(data, String(titre ?? ""), typeof echeance === "string" && echeance ? echeance : null, Number(duree), ctx.clock(), randomUUID()));
  h("tache-modifier", (id, p) => modifierTache(data, String(id), (p ?? {}) as Partial<Pick<Tache, "titre" | "echeance" | "dureeMin">>));
  h("tache-cocher", (id) => cocherTache(data, String(id), ctx.clock()));
  h("tache-supprimer", (id) => supprimerTache(data, String(id)));
  h("journee-reglages", (r) => reglerJournee(data, (r ?? {}) as Partial<ReglagesJournee>));
  h("journee-annuler-changements", () => effacerAjustement(data, ajouterJours(todayISO(ctx.clock()), 1)));
  ipcMain.handle("assistant-demander", async (_e, phrase: unknown) => {
    const texte = String(phrase ?? "").trim().slice(0, 1000);
    if (!texte) throw new Error("Écris ta demande.");
    const now = ctx.clock();
    const aujourdhui = todayISO(now);
    const vues = data.taches;
    const r = await demanderIA(promptSysteme(aujourdhui, data, journeeView().plan), texte);
    // Relu après la réponse : une tâche cochée pendant que l'IA réfléchissait n'est pas perdue.
    const { data: next, faits, sautees } = appliquerActions(data, r.actions, aujourdhui, now, () => randomUUID(), vues, ctx.sport(ajouterJours(aujourdhui, 1)) !== null);
    commit(next);
    ctx.changed();
    return { reponse: r.reponse, faits, sautees, vue: journeeView() };
  });
}
