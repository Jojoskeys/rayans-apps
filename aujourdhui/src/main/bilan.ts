// Bilan quotidien et adhkar (processus principal) : fichier bilan.json, heures de prière lues dans Rayan's Prière,
// notifications vérifiées chaque minute, actions de la fenêtre.
import { ipcMain } from "electron";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ecrireTexte, lireJson } from "../../../commun/fichier-sur.ts";
import { todayISO } from "../core/counts.ts";
import { aRemplir, BILAN_VIDE, cocherAdhkar, cocherPrevu, moments, nettoyerBilan, notificationsBilan, noterMatin, noterSoir, reglerBilan, type BilanData, type Prieres, type ReglagesBilan, type SoirPlus } from "../core/bilan.ts";
import { heuresDePriere } from "../core/prieres.ts";
import { citationsDuJour } from "../core/citations.ts";
import type { BilanView } from "../renderer/api-types.ts";
import { jour as jourMontre, lire as lireMontre } from "../../../telecommande/src/core/montre.ts";

interface Ctx {
  dataDir: string;
  clock: () => number;
  notify: (title: string, body: string) => void;
  changed: () => void;
  /** Objectifs du jour, ajoutés au rappel du matin. */
  objectifs: () => string[];
  /** Séance de sport du jour et son créneau (« Sport : Jambes et mobilité à 18 h 20 »). */
  sport: () => string | null;
}

let ctx: Ctx;
let data: BilanData = BILAN_VIDE;
const file = () => path.join(ctx.dataDir, "bilan.json");

/** Réglages de Rayan's Prière (seulement lus) : lieu et méthode de calcul. */
export function priereFile(): string {
  if (process.env.PRIERE_DATA_FILE) return process.env.PRIERE_DATA_FILE;
  const c = [
    path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "fr.rayan.launcher", "data", "rayans-priere", "priere.json"),
    path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Rayans Priere", "priere.json"),
  ];
  return c.filter((f) => fs.existsSync(f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || c[0];
}

/** Saisies de Rayan's Montre (garmin/montre), rangées par Rayan's Télécommande dans montre.json (seulement lu). */
export function montreFile(): string {
  if (process.env.MONTRE_DATA_FILE) return process.env.MONTRE_DATA_FILE;
  const c = [
    path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "fr.rayan.launcher", "data", "rayans-telecommande", "montre.json"),
    path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Rayans Telecommande", "montre.json"),
  ];
  return c.filter((f) => fs.existsSync(f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || c[0];
}

/** Eau, humeur et séances notées sur la montre ce jour-là ; rien noté (ou pas de fichier) : null. */
function montre(jour: string): BilanView["montre"] {
  try {
    const f = montreFile();
    if (!fs.existsSync(f)) return null;
    const j = jourMontre(lireMontre(f), jour);
    return j.eau || j.seances || j.humeur !== null ? { eau: j.eau, seances: j.seances, humeur: j.humeur } : null;
  } catch { return null; }
}

/** Données de Rayan's Adhkar (seulement lues ici ; synchronisées avec l'iPhone par sync.ts). */
export function adhkarFile(): string {
  return path.join(process.env.ADHKAR_DATA_DIR || path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "fr.rayan.adhkar"), "adhkar.json");
}

/** Matin et soir terminés aujourd'hui dans Rayan's Adhkar (fichier absent ou illisible : rien). */
export function adhkarFaits(texte: string | null, jour: string): { sabah: boolean; masa: boolean } {
  try {
    const f = texte ? JSON.parse(texte)?.faits?.[jour] : null;
    return { sabah: typeof f?.matin === "number" && f.matin > 0, masa: typeof f?.soir === "number" && f.soir > 0 };
  } catch { return { sabah: false, masa: false }; }
}

function prieres(now: number): Prieres | null {
  try { return heuresDePriere(JSON.parse(fs.readFileSync(priereFile(), "utf8")), now); } catch { return null; }
}

function load() {
  const lu = lireJson(file());
  if (lu === undefined) { data = { ...BILAN_VIDE, jours: {}, envoyes: [] }; } else try { data = nettoyerBilan(lu); } catch { data = { ...BILAN_VIDE, jours: {}, envoyes: [] }; }
}
function save() {
  ecrireTexte(file(), JSON.stringify(data, null, 1));
}
function commit(next: BilanData) {
  if (next === data) return;
  data = next;
  try { save(); } catch (e) { console.error(e); }
}

export const adhkarSuivis = () => data.reglages.adhkar;
export const matinActif = () => data.reglages.actif || data.reglages.adhkar;

/** Appelé chaque minute : notifications du matin (après Fajr), des adhkar du soir et du bilan du soir. */
export function checkBilan() {
  const now = ctx.clock();
  // Adhkar finis dans Rayan's Adhkar : la case du jour est cochée, et le rappel ne part pas.
  if (data.reglages.adhkar) {
    let texte: string | null = null;
    try { texte = fs.readFileSync(adhkarFile(), "utf8"); } catch { /* app pas installée */ }
    const a = adhkarFaits(texte, todayISO(now));
    const j = data.jours[todayISO(now)]?.adhkar;
    if (a.sabah && !j?.sabah) commit(cocherAdhkar(data, now, "sabah"));
    if (a.masa && !data.jours[todayISO(now)]?.adhkar?.masa) commit(cocherAdhkar(data, now, "masa"));
  }
  const { data: next, messages } = notificationsBilan(data, now, prieres(now));
  commit(next);
  for (const m of messages) {
    const matin = m.titre.startsWith("Bonjour");
    const o = matin ? ctx.objectifs() : [];
    const sport = matin ? ctx.sport() : null;
    ctx.notify(m.titre, [m.corps, o.length ? `Objectifs : ${o.join(" · ")}` : "", sport ?? ""].filter(Boolean).join("\n"));
  }
}

export function bilanView(): BilanView {
  const now = ctx.clock();
  const p = prieres(now);
  const jour = todayISO(now);
  const historique = Object.entries(data.jours)
    .filter(([k, j]) => k <= jour && (j.matin || j.soir))
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 14)
    .map(([k, j]) => ({ jour: k, matin: j.matin ?? null, soir: j.soir ?? null }));
  return {
    jour,
    aujourdhui: data.jours[jour] ?? {},
    demain: data.jours[todayISO(now + 86_400_000)]?.prevu ?? [],
    aRemplir: aRemplir(data, now, p),
    moments: moments(data, now, p),
    prieres: p,
    reglages: data.reglages,
    historique,
    citations: citationsDuJour(jour),
    montre: montre(jour),
  };
}

/** Pour la synchronisation avec l'iPhone : texte actuel, et remplacement par la version fusionnée. */
export const bilanText = () => JSON.stringify(data);
export function applyBilanText(text: string) { commit(nettoyerBilan(JSON.parse(text))); ctx.changed(); }

export function setupBilan(c: Ctx) {
  ctx = c;
  load();
  const h = (name: string, fn: (...a: unknown[]) => BilanData) =>
    ipcMain.handle(name, (_e, ...a: unknown[]) => { commit(fn(...a)); ctx.changed(); return bilanView(); });
  h("bilan-matin", (humeur, ressenti) => noterMatin(data, ctx.clock(), Number(humeur), String(ressenti ?? "")));
  h("bilan-soir", (humeur, journee, ressenti, demain, extra) =>
    noterSoir(data, ctx.clock(), Number(humeur), String(journee ?? ""), String(ressenti ?? ""), Array.isArray(demain) ? demain.map(String) : [], (extra ?? {}) as SoirPlus));
  h("bilan-prevu", (id) => cocherPrevu(data, ctx.clock(), String(id)));
  h("bilan-adhkar", (quand) => cocherAdhkar(data, ctx.clock(), quand === "masa" ? "masa" : "sabah"));
  h("bilan-reglages", (r) => reglerBilan(data, (r ?? {}) as Partial<ReglagesBilan>));
}
