// Les données de Rayan's Adhkar (un seul fichier JSON, synchronisé avec l'iPhone).
import { dayKey, estJour } from "./temps.ts";

export { dayKey };

/** Une lecture commencée et pas encore finie : on la reprend au même endroit, dans le même ordre. */
export interface EnCours {
  /** Jour (AAAA-MM-JJ) où elle a commencé : le lendemain, on repart de zéro avec un nouvel ordre. */
  jour: string;
  /** Graine du mélange : même graine, même ordre. */
  graine: number;
  /** Position dans la liste ordonnée. */
  index: number;
  /** Répétitions qui restent pour le dhikr en cours. */
  restant: number;
  maj: number;
}

export interface Lieu { name: string; lat: number; lng: number; tz: string }

export interface Reglages {
  /** Afficher la phonétique et le sens sous le texte arabe. */
  phonetique: boolean;
  sens: boolean;
  /** Taille du texte arabe : 0 (normal), 1 (grand), 2 (très grand). */
  taille: 0 | 1 | 2;
  /** Passer tout seul au dhikr suivant quand le compteur arrive à zéro. */
  avanceAuto: boolean;
  /** Petite vibration à chaque appui (téléphone). */
  vibrer: boolean;
  /** D'où viennent le lieu et la méthode : de Rayan's Prière si possible, sinon des réglages ci-dessous. */
  source: "priere" | "perso";
  lieu: Lieu | null;
  methode: string;
  /** L'heure à laquelle un nouveau jour commence (les adhkar du coucher après minuit comptent pour la veille). */
  heureJour: number;
  maj: number;
}

export interface Db {
  format: "rayans-adhkar";
  version: 1;
  /** Catégories finies, par jour : { "2026-11-30": { matin: <instant>, soir: <instant> } }. */
  faits: Record<string, Record<string, number>>;
  /** Lectures en cours, par catégorie. */
  enCours: Record<string, EnCours>;
  /** Tasbih libre : total par jour et par formule (ne fait que monter, pour une fusion simple). */
  tasbih: Record<string, Record<string, number>>;
  reglages: Reglages;
}

export const REGLAGES_DEFAUT: Reglages = {
  phonetique: true, sens: true, taille: 1, avanceAuto: true, vibrer: true,
  source: "priere", lieu: null, methode: "uoif", heureJour: 4, maj: 0,
};

export function emptyDb(): Db {
  return { format: "rayans-adhkar", version: 1, faits: {}, enCours: {}, tasbih: {}, reglages: { ...REGLAGES_DEFAUT } };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown, d: number): number => (typeof x === "number" && Number.isFinite(x) ? x : d);
const borne = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const idOk = (k: string) => /^[a-z0-9-]{1,40}$/.test(k);

/** Lit le fichier de données, en complétant ce qui manque. Lève une erreur si ce n'est pas un fichier Adhkar. */
export function parseDb(text: string): Db {
  const raw: unknown = JSON.parse(text);
  if (!isObj(raw) || raw.format !== "rayans-adhkar") throw new Error("Ce n'est pas un fichier de Rayan's Adhkar.");
  return normaliserDb(raw);
}

/** Table jour → (id → nombre positif). */
function tableJours(x: unknown): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  if (!isObj(x)) return out;
  for (const [jour, v] of Object.entries(x)) {
    if (!estJour(jour) || !isObj(v)) continue;
    const t: Record<string, number> = {};
    for (const [id, n] of Object.entries(v)) if (idOk(id) && typeof n === "number" && Number.isFinite(n) && n > 0) t[id] = n;
    if (Object.keys(t).length) out[jour] = t;
  }
  return out;
}

export function normaliserDb(raw: Record<string, unknown>): Db {
  const d = emptyDb();
  d.faits = tableJours(raw.faits);
  d.tasbih = tableJours(raw.tasbih);
  if (isObj(raw.enCours))
    for (const [cat, v] of Object.entries(raw.enCours)) {
      if (!idOk(cat) || !isObj(v) || typeof v.jour !== "string" || !estJour(v.jour)) continue;
      d.enCours[cat] = {
        jour: v.jour,
        graine: Math.floor(num(v.graine, 1)) >>> 0,
        index: borne(Math.floor(num(v.index, 0)), 0, 999),
        restant: borne(Math.floor(num(v.restant, 1)), 0, 1000),
        maj: num(v.maj, 0),
      };
    }
  if (isObj(raw.reglages)) {
    const r = raw.reglages;
    const l = r.lieu;
    const df = REGLAGES_DEFAUT;
    d.reglages = {
      phonetique: r.phonetique !== false,
      sens: r.sens !== false,
      taille: borne(Math.round(num(r.taille, df.taille)), 0, 2) as Reglages["taille"],
      avanceAuto: r.avanceAuto !== false,
      vibrer: r.vibrer !== false,
      source: r.source === "perso" ? "perso" : "priere",
      lieu: isObj(l) && typeof l.name === "string" && Number.isFinite(l.lat) && Number.isFinite(l.lng) && typeof l.tz === "string"
        ? { name: l.name.slice(0, 80), lat: borne(l.lat as number, -89.9, 89.9), lng: borne(l.lng as number, -180, 180), tz: l.tz }
        : null,
      methode: typeof r.methode === "string" ? r.methode : df.methode,
      heureJour: borne(Math.round(num(r.heureJour, df.heureJour)), 0, 12),
      maj: num(r.maj, 0),
    };
  }
  return d;
}

// ---------------------------------------------------------------------------------------------------------------
// Fusion de deux versions (PC et iPhone modifiés chacun de leur côté) : rien n'est perdu.

/** Jour par jour : on garde, pour chaque id, la plus grande valeur (instant de fin ou total du tasbih). */
function fusionTable(a: Record<string, Record<string, number>>, b: Record<string, Record<string, number>>, garder: (x: number, y: number) => number) {
  const out: Record<string, Record<string, number>> = {};
  for (const jour of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[jour] ?? {};
    const y = b[jour] ?? {};
    const t: Record<string, number> = {};
    for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) t[id] = id in x && id in y ? garder(x[id], y[id]) : (x[id] ?? y[id]);
    out[jour] = t;
  }
  return out;
}

export function fusionner(local: Db, distant: Db): Db {
  const out = emptyDb();
  // Fin d'une catégorie : la première fois compte. Tasbih : le plus grand total (il ne fait que monter).
  out.faits = fusionTable(local.faits, distant.faits, Math.min);
  out.tasbih = fusionTable(local.tasbih, distant.tasbih, Math.max);
  for (const cat of new Set([...Object.keys(local.enCours), ...Object.keys(distant.enCours)])) {
    const a = local.enCours[cat];
    const b = distant.enCours[cat];
    out.enCours[cat] = !a ? b : !b ? a : a.maj >= b.maj ? a : b;
  }
  out.reglages = local.reglages.maj >= distant.reglages.maj ? local.reglages : distant.reglages;
  return out;
}

function lireTexte(t: string | null): Db | null {
  if (t === null) return null;
  try { return parseDb(t); } catch { return null; }
}

/** Fusion au format texte, pour la synchronisation de Rayan's Mobile. */
export function fusionnerTexte(local: string | null, distant: string | null): string | null {
  const a = lireTexte(local);
  const b = lireTexte(distant);
  if (!a && !b) return local ?? distant;
  if (!a) return JSON.stringify(b);
  if (!b) return JSON.stringify(a);
  return JSON.stringify(fusionner(a, b));
}
