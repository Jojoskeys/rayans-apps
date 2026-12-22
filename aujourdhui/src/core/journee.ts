// Plan de demain : la journée heure par heure, calculée sans IA à partir de ce que les apps savent déjà
// (cours de la fac, heures de prière, séance de sport et son créneau, révisions, repas de Rayan's Recettes) et des
// tâches notées ici (devoirs, projets). Le programme tranche : une seule proposition, la plus urgente d'abord.
import { jourSemaine } from "./sport.ts";

// ----- Tâches -------------------------------------------------------------------------------------------------

export interface Tache {
  id: string;
  titre: string;
  /** Date limite (AAAA-MM-JJ), ou null si elle n'en a pas. */
  echeance: string | null;
  /** Temps de travail qu'il reste, en minutes. */
  dureeMin: number;
  fait: boolean;
  creeLe: number;
  /** Date (ms) où elle a été cochée : les tâches faites sont oubliées après 14 jours. */
  faitLe?: number;
}

export interface ReglagesJournee {
  /** Notification du plan de demain, une fois par jour. */
  actif: boolean;
  heureH: number;
  heureM: number;
}

/** Changements demandés pour un jour précis (à l'IA ou à la main) : salle déplacée ou annulée, moments pris, journée allégée. */
export interface Ajustement {
  /** Heure de début de la séance (ms), ou « annule ». Absent : le créneau calculé. */
  sport?: number | "annule";
  /** Moments où Rayan n'est pas libre (rendez-vous, fin de journée plus tard…). */
  occupe: { start: number; end: number; titre: string }[];
  /** Plafond de travail (minutes) pour ce jour-là, plus bas que d'habitude. */
  travailMaxMin?: number;
}

export interface JourneeData {
  taches: Tache[];
  /** Jours (AAAA-MM-JJ) où la notification du plan est déjà partie. */
  envoyes: string[];
  reglages: ReglagesJournee;
  /** Par jour (AAAA-MM-JJ). Les jours passés sont oubliés. */
  ajustements: Record<string, Ajustement>;
}

export const REGLAGES_JOURNEE: ReglagesJournee = { actif: true, heureH: 21, heureM: 0 };
export const JOURNEE_VIDE: JourneeData = { taches: [], envoyes: [], reglages: { ...REGLAGES_JOURNEE }, ajustements: {} };
export const DUREES = [15, 30, 45, 60, 90, 120, 180, 240];

const JOUR_RE = /^\d{4}-\d{2}-\d{2}$/;
const entier = (v: unknown, min: number, max: number, def: number) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : def);

export function nettoyerJournee(raw: unknown): JourneeData {
  const r = (raw ?? {}) as Partial<JourneeData>;
  const taches = (Array.isArray(r.taches) ? r.taches : []).flatMap((t): Tache[] => {
    if (!t || typeof t.id !== "string" || typeof t.titre !== "string" || !t.titre.trim()) return [];
    return [{
      id: t.id,
      titre: t.titre.trim().slice(0, 200),
      echeance: typeof t.echeance === "string" && JOUR_RE.test(t.echeance) ? t.echeance : null,
      dureeMin: entier(t.dureeMin, 5, 6000, 60),
      fait: t.fait === true,
      creeLe: Number.isFinite(t.creeLe) ? t.creeLe : 0,
      ...(Number.isFinite(t.faitLe) ? { faitLe: t.faitLe } : {}),
    }];
  });
  const g = (r.reglages ?? {}) as Partial<ReglagesJournee>;
  const ajustements: Record<string, Ajustement> = {};
  for (const [jour, a] of Object.entries(r.ajustements && typeof r.ajustements === "object" ? r.ajustements : {})) {
    if (!JOUR_RE.test(jour) || !a || typeof a !== "object") continue;
    const x = a as Partial<Ajustement>;
    ajustements[jour] = {
      ...(x.sport === "annule" || Number.isFinite(x.sport) ? { sport: x.sport } : {}),
      occupe: (Array.isArray(x.occupe) ? x.occupe : []).filter((o) => o && Number.isFinite(o.start) && Number.isFinite(o.end) && o.end > o.start && typeof o.titre === "string").map((o) => ({ start: o.start, end: o.end, titre: o.titre.slice(0, 120) })),
      ...(Number.isInteger(x.travailMaxMin) && x.travailMaxMin! >= 0 ? { travailMaxMin: Math.min(x.travailMaxMin!, 600) } : {}),
    };
  }
  return {
    ajustements,
    taches,
    envoyes: (Array.isArray(r.envoyes) ? r.envoyes : []).filter((j): j is string => typeof j === "string" && JOUR_RE.test(j)).slice(-30),
    reglages: { actif: g.actif !== false, heureH: entier(g.heureH, 0, 23, REGLAGES_JOURNEE.heureH), heureM: entier(g.heureM, 0, 59, REGLAGES_JOURNEE.heureM) },
  };
}

export function ajouterTache(d: JourneeData, titre: string, echeance: string | null, dureeMin: number, now: number, id: string): JourneeData {
  const t = titre.trim();
  if (!t) return d;
  return { ...d, taches: [...d.taches, { id, titre: t.slice(0, 200), echeance: echeance && JOUR_RE.test(echeance) ? echeance : null, dureeMin: entier(dureeMin, 5, 6000, 60), fait: false, creeLe: now }] };
}

export function modifierTache(d: JourneeData, id: string, p: Partial<Pick<Tache, "titre" | "echeance" | "dureeMin">>): JourneeData {
  return {
    ...d,
    taches: d.taches.map((t) => t.id !== id ? t : {
      ...t,
      ...(typeof p.titre === "string" && p.titre.trim() ? { titre: p.titre.trim().slice(0, 200) } : {}),
      ...(p.echeance === null || (typeof p.echeance === "string" && JOUR_RE.test(p.echeance)) ? { echeance: p.echeance } : {}),
      ...(p.dureeMin !== undefined ? { dureeMin: entier(p.dureeMin, 5, 6000, t.dureeMin) } : {}),
    }),
  };
}

export function cocherTache(d: JourneeData, id: string, now: number): JourneeData {
  return { ...d, taches: d.taches.map((t) => (t.id === id ? (t.fait ? { ...t, fait: false, faitLe: undefined } : { ...t, fait: true, faitLe: now }) : t)) };
}

export function supprimerTache(d: JourneeData, id: string): JourneeData {
  return { ...d, taches: d.taches.filter((t) => t.id !== id) };
}

/** Oublie les tâches faites depuis plus de 14 jours, et les ajustements des jours passés. */
export function rangerTaches(d: JourneeData, now: number, aujourdhui: string): JourneeData {
  const garder = d.taches.filter((t) => !t.fait || (t.faitLe ?? now) > now - 14 * 86_400_000);
  const vieux = Object.keys(d.ajustements).filter((j) => j < aujourdhui);
  if (garder.length === d.taches.length && !vieux.length) return d;
  return { ...d, taches: garder, ajustements: Object.fromEntries(Object.entries(d.ajustements).filter(([j]) => j >= aujourdhui)) };
}

/** Annule les changements demandés pour un jour. */
export function effacerAjustement(d: JourneeData, jour: string): JourneeData {
  if (!d.ajustements[jour]) return d;
  const { [jour]: _, ...reste } = d.ajustements;
  return { ...d, ajustements: reste };
}

export function reglerJournee(d: JourneeData, r: Partial<ReglagesJournee>): JourneeData {
  return nettoyerJournee({ ...d, reglages: { ...d.reglages, ...r } });
}

// ----- Plan d'une journée ------------------------------------------------------------------------------------

export type TypeBloc = "cours" | "occupe" | "priere" | "repas" | "sport" | "revision" | "tache" | "preparation";
export interface BlocPlan { debut: number; fin: number; type: TypeBloc; titre: string; detail?: string }

export type Repas = "petitDej" | "dejeuner" | "collation" | "diner";
export const NOMS_REPAS: Record<Repas, string> = { petitDej: "Petit-déjeuner", dejeuner: "Déjeuner", collation: "Collation", diner: "Dîner" };

export interface EntreesPlan {
  /** Jour planifié (AAAA-MM-JJ). */
  jour: string;
  cours: { start: number; end: number; title: string; room?: string }[];
  /** Heures de prière du jour planifié (ms). */
  prieres: Partial<Record<"dhuhr" | "asr" | "maghrib" | "isha", number>> | null;
  /** Séance de sport et son créneau (calculé comme le rappel de la séance), ou null (repos, pas de créneau). */
  sport: { titre: string; debut: number; dureeMin: number; detail?: string } | null;
  /** Ce qu'il y a à réviser, avec le temps estimé. */
  revisions: { nom: string; total: number; minutes: number }[];
  taches: Tache[];
  /** Examens et devoirs trouvés dans les mails de la fac. */
  examens: { titre: string; at: number; kind: "examen" | "devoir" }[];
  /** Repas prévus ce jour-là dans Rayan's Recettes. */
  repas: { repas: Repas; titre: string }[];
  /** À préparer le soir du jour planifié, pour le lendemain. */
  preparerLeSoir: string[];
  /** Moments pris (rendez-vous…) et plafond de travail plus bas, demandés pour ce jour. */
  occupe?: { start: number; end: number; titre: string }[];
  travailMaxMin?: number;
}

export interface PlanJournee {
  jour: string;
  blocs: BlocPlan[];
  /** Tâches urgentes (date limite au plus tard le surlendemain) qui n'ont pas trouvé de place. */
  nonPlace: string[];
  /** Minutes de travail (révisions et tâches) placées. */
  travailMin: number;
}

const MIN = 60_000;
const heure = (jour: string, h: number, m = 0) => { const [a, mo, j] = jour.split("-").map(Number); return new Date(a, mo - 1, j, h, m).getTime(); };
export const ajouterJours = (jour: string, n: number) => { const [a, m, j] = jour.split("-").map(Number); const d = new Date(a, m - 1, j + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

interface Intervalle { start: number; end: number }

/** Retire [a, b[ d'une liste de plages libres. */
function occuper(libres: Intervalle[], a: number, b: number): Intervalle[] {
  return libres.flatMap((l) => (b <= l.start || a >= l.end ? [l] : [
    ...(a > l.start ? [{ start: l.start, end: a }] : []),
    ...(b < l.end ? [{ start: b, end: l.end }] : []),
  ]));
}

/**
 * Place un bloc de `duree` minutes le plus près possible de `vise`, sans s'en écarter de plus de `ecart` minutes.
 * `apres` : jamais avant `vise` (une prière ne se fait pas avant son heure).
 */
function pres(libres: Intervalle[], vise: number, duree: number, ecart: number, apres = false): number | null {
  let best: number | null = null;
  for (const l of libres) {
    if (l.end - l.start < duree * MIN) continue;
    const t = Math.min(Math.max(vise, l.start), l.end - duree * MIN);
    if (apres && t < vise) continue;
    if (Math.abs(t - vise) <= ecart * MIN && (best === null || Math.abs(t - vise) < Math.abs(best - vise))) best = t;
  }
  return best;
}

/** Travail à placer, dans l'ordre où il passe. */
interface Travail { titre: string; detail?: string; type: "revision" | "tache"; minutes: number; urgent: boolean }

function travaux(e: EntreesPlan): Travail[] {
  const demain = ajouterJours(e.jour, 1);
  const enCours = e.taches.filter((t) => !t.fait);
  // Examens et devoirs de la fac dans les 10 jours, s'ils ne sont pas déjà notés comme tâche.
  const finJour = heure(e.jour, 0);
  const auto: Tache[] = e.examens
    .filter((x) => x.at >= finJour && x.at < finJour + 10 * 86_400_000)
    .filter((x) => !enCours.some((t) => t.titre.toLowerCase().includes(x.titre.toLowerCase().slice(0, 20))))
    .map((x) => {
      const d = new Date(x.at);
      const ech = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return { id: `fac-${x.at}`, titre: `${x.kind === "examen" ? "Préparer l'examen" : "Avancer le devoir"} : ${x.titre}`, echeance: ech, dureeMin: 60, fait: false, creeLe: 0 };
    });
  const toutes = [...enCours, ...auto].sort((a, b) =>
    (a.echeance ?? "9999") < (b.echeance ?? "9999") ? -1 : (a.echeance ?? "9999") > (b.echeance ?? "9999") ? 1 : a.creeLe - b.creeLe);
  const urgente = (t: Tache) => t.echeance !== null && t.echeance <= demain;
  const ech = (t: Tache) => {
    if (!t.echeance) return undefined;
    if (t.echeance < e.jour) return "en retard";
    if (t.echeance === e.jour) return "à rendre ce jour-là";
    if (t.echeance === demain) return "à rendre le lendemain";
    const [a, m, j] = t.echeance.split("-").map(Number);
    return `pour le ${new Date(a, m - 1, j).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}`;
  };
  const tache = (t: Tache): Travail => ({ titre: t.titre, detail: ech(t), type: "tache", minutes: t.dureeMin, urgent: urgente(t) });
  const rev = e.revisions.filter((r) => r.total > 0 && r.minutes > 0);
  const revision: Travail[] = rev.length ? [{
    titre: `Révisions : ${rev.map((r) => r.nom).join(", ")}`,
    detail: rev.map((r) => `${r.nom} ${r.total}`).join(" · "),
    type: "revision",
    minutes: Math.min(90, rev.reduce((n, r) => n + r.minutes, 0)),
    urgent: false,
  }] : [];
  return [...toutes.filter(urgente).map(tache), ...revision, ...toutes.filter((t) => !urgente(t)).map(tache)];
}

/**
 * La journée heure par heure. Fixe d'abord ce qui ne bouge pas (cours avec 15 min de trajet, prières, séance de
 * sport au même créneau que son rappel, repas), puis remplit les trous avec le travail : tâches urgentes, révisions,
 * puis les autres tâches par date limite. Blocs de 90 min au plus, 10 min de pause entre deux, et un plafond de
 * travail pour garder du temps libre (moins les jours de cours).
 */
export function planDuJour(e: EntreesPlan): PlanJournee {
  const weekend = jourSemaine(e.jour) >= 5;
  const debut = weekend ? heure(e.jour, 9, 30) : heure(e.jour, 8);
  const fin = heure(e.jour, 22, 30);
  const blocs: BlocPlan[] = [];
  let libres: Intervalle[] = [{ start: debut, end: fin }];
  const fixe = (b: BlocPlan, avant = 0, apres = 0) => { blocs.push(b); libres = occuper(libres, b.debut - avant * MIN, b.fin + apres * MIN); };

  const cours = e.cours.filter((c) => c.end > heure(e.jour, 0) && c.start < heure(e.jour, 24)).sort((a, b) => a.start - b.start);
  for (const c of cours) fixe({ debut: c.start, fin: c.end, type: "cours", titre: c.title, detail: c.room || undefined }, 15, 15);
  for (const o of e.occupe ?? []) fixe({ debut: o.start, fin: o.end, type: "occupe", titre: o.titre });

  // La séance garde le créneau de son rappel ; les prières se placent autour.
  if (e.sport) fixe({ debut: e.sport.debut, fin: e.sport.debut + e.sport.dureeMin * MIN, type: "sport", titre: `Salle : ${e.sport.titre}`, detail: e.sport.detail }, 0, 15);

  const NOMS_PRIERES = { dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" } as const;
  for (const id of ["dhuhr", "asr", "maghrib", "isha"] as const) {
    const t = e.prieres?.[id];
    if (!Number.isFinite(t)) continue;
    // Pendant un cours, la prière est notée sans bloquer le cours : on la place juste après si possible.
    const p = pres(libres, t!, 15, 120, true) ?? t!;
    fixe({ debut: p, fin: p + 15 * MIN, type: "priere", titre: `Prière : ${NOMS_PRIERES[id]}` });
  }

  const recette = (r: Repas) => e.repas.find((x) => x.repas === r)?.titre;
  const repas = (r: Repas, h: number, m: number, duree: number, ecart: number, toujours: boolean) => {
    const titre = recette(r);
    if (!titre && !toujours) return;
    const t = pres(libres, heure(e.jour, h, m), duree, ecart);
    if (t !== null) fixe({ debut: t, fin: t + duree * MIN, type: "repas", titre: NOMS_REPAS[r], detail: titre });
  };
  repas("petitDej", weekend ? 9 : 7, weekend ? 30 : 30, 20, 60, false);
  repas("dejeuner", 12, 30, 30, 90, true);
  repas("collation", 16, 30, 15, 90, false);
  repas("diner", 19, 45, 30, 90, true);
  if (e.preparerLeSoir.length) {
    const diner = blocs.find((b) => b.type === "repas" && b.titre === NOMS_REPAS.diner);
    const t = pres(libres, diner ? diner.fin : heure(e.jour, 20, 30), 20, 120);
    if (t !== null) fixe({ debut: t, fin: t + 20 * MIN, type: "preparation", titre: "Préparer pour demain", detail: e.preparerLeSoir.join(", ") });
  }

  // Plafond de travail : 5 h un jour sans cours, moins quand il y a cours (au moins 2 h).
  const coursMin = cours.reduce((n, c) => n + (c.end - c.start) / MIN, 0);
  let reste = Math.max(120, 300 - Math.round(coursMin / 2));
  if (e.travailMaxMin !== undefined) reste = Math.min(reste, e.travailMaxMin);
  let travailMin = 0;
  const nonPlace: string[] = [];
  for (const w of travaux(e)) {
    let aPlacer = w.minutes;
    while (aPlacer > 0 && reste >= 25) {
      // D'abord une plage où le bloc entier tient, sinon la première d'au moins 25 min.
      const entier = Math.min(aPlacer, 90, reste);
      const l = libres.find((x) => x.end - x.start >= entier * MIN) ?? libres.find((x) => x.end - x.start >= 25 * MIN);
      if (!l) break;
      const duree = Math.min(aPlacer, 90, reste, Math.floor((l.end - l.start) / MIN));
      if (duree < Math.min(25, aPlacer)) break;
      blocs.push({ debut: l.start, fin: l.start + duree * MIN, type: w.type, titre: w.titre, detail: w.detail });
      libres = occuper(libres, l.start, l.start + (duree + 10) * MIN);
      aPlacer -= duree;
      reste -= duree;
      travailMin += duree;
    }
    if (aPlacer === w.minutes && w.urgent) nonPlace.push(w.titre);
  }
  blocs.sort((a, b) => a.debut - b.debut);
  return { jour: e.jour, blocs, nonPlace, travailMin };
}

// ----- Textes ---------------------------------------------------------------------------------------------------

export const hm = (ms: number) => { const d = new Date(ms); return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`; };

/** Texte de la notification du soir : le plan de demain en quelques lignes. */
export function textePlan(p: PlanJournee, ceSoir: string[], aAcheter: string[]): string {
  const lignes: string[] = [];
  if (ceSoir.length) lignes.push(`Ce soir : préparer ${ceSoir.join(", ")}`);
  if (aAcheter.length) lignes.push(`À acheter : ${aAcheter.slice(0, 6).join(", ")}${aAcheter.length > 6 ? `… (+${aAcheter.length - 6})` : ""}`);
  const importants = p.blocs.filter((b) => b.type !== "priere" && b.type !== "repas");
  for (const b of importants.slice(0, 6)) lignes.push(`${hm(b.debut)} ${b.titre}`);
  if (importants.length > 6) lignes.push(`… et ${importants.length - 6} autres`);
  if (p.nonPlace.length) lignes.push(`Pas de place pour : ${p.nonPlace.join(", ")}`);
  return lignes.join("\n") || "Rien de prévu : journée libre.";
}

/** Notification du plan due : à l'heure réglée, une fois par jour, dans les 3 h qui suivent. */
export function planDu(d: JourneeData, now: number, jour: string): boolean {
  if (!d.reglages.actif || d.envoyes.includes(jour)) return false;
  const t = heure(jour, d.reglages.heureH, d.reglages.heureM);
  return now >= t && now < t + 3 * 3_600_000;
}

export function marquerEnvoye(d: JourneeData, jour: string): JourneeData {
  return { ...d, envoyes: [...d.envoyes.filter((j) => j !== jour), jour].slice(-30) };
}

/** Temps estimé pour les révisions d'une app (minutes) : au moins 10 min dès qu'il reste quelque chose. */
export function minutesRevision(id: "revision" | "hifz" | "ouvertures" | "memoire", total: number): number {
  if (total <= 0) return 0;
  const parElement = { revision: 0.3, hifz: 6, ouvertures: 1, memoire: 2 }[id];
  return Math.max(10, Math.round(total * parElement / 5) * 5);
}
