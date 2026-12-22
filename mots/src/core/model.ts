// Les données de Rayan's Mots (un seul fichier JSON, synchronisé avec l'iPhone).
// N'importe que d'autres fichiers .ts de src/core (le dossier mobile charge ce fichier avec node --test).
import { appliquerEffacement, effacementCommun, lireEffacement } from "../../../commun/effacement.ts";
import { ETAPES_JOURS } from "./espacement.ts";

/** Un mot en cours d'apprentissage (ou déjà connu). */
export interface Carte {
  id: string;
  /** Étape de révision ; voir espacement.ts. */
  etape: number;
  /** Prochaine révision (horodatage), ou null : acquis, ou déjà connu. */
  due: number | null;
  vues: number;
  justes: number;
  /** « Je le connais déjà » : le mot n'est pas proposé. */
  connu: boolean;
  ajoutee: number;
  /** Dernière modification : sert à la fusion PC ↔ iPhone. */
  maj: number;
}

/** Une phrase (ou un petit texte) écrite par Rayan. */
export interface Phrase { id: string; mots: string[]; texte: string; at: number }

/** Un mot ajouté à la main (trouvé dans un livre, entendu…). */
export interface MotPerso { id: string; mot: string; definition: string; phrase: string; retire: boolean; maj: number }

export interface Jour { nouveaux: string[]; fin?: number }

export interface Reglages {
  /** L'heure à laquelle un nouveau jour commence. */
  heureJour: number;
  sons: boolean;
  /** Nouveaux mots par jour. */
  parJour: 1 | 2 | 3;
  introVue: boolean;
  maj: number;
}

export interface Reponse { id: string; carte: string; at: number; note: "reussi" | "doute" | "rate" }

export interface Db {
  /** Date du dernier « Tout effacer » (voir commun/effacement.ts). */
  effaceLe?: number;
  format: "rayans-mots";
  version: 1;
  cartes: Carte[];
  phrases: Phrase[];
  perso: MotPerso[];
  reponses: Reponse[];
  jours: Record<string, Jour>;
  reglages: Reglages;
}

export function emptyDb(): Db {
  return { format: "rayans-mots", version: 1, cartes: [], phrases: [], perso: [], reponses: [], jours: {}, reglages: { heureJour: 4, sons: true, parJour: 1, introVue: false, maj: 0 } };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown, d: number): number => (typeof x === "number" && Number.isFinite(x) ? x : d);
const str = (x: unknown, max = 200): string => (typeof x === "string" ? x.slice(0, max) : "");
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const JOUR = /^\d{4}-\d\d-\d\d$/;

/** Longueur gardée pour une phrase ou un petit texte (la saisie s'arrête là aussi). */
export const MAX_TEXTE = 2000;

/** Lit le fichier de données, en complétant ce qui manque. Lève une erreur si ce n'est pas un fichier Mots. */
export function parseDb(text: string): Db {
  const raw: unknown = JSON.parse(text);
  if (!isObj(raw) || raw.format !== "rayans-mots") throw new Error("Ce n'est pas un fichier de Rayan's Mots.");
  const d = emptyDb();
  d.cartes = arr(raw.cartes).filter(isObj).map((c): Carte => {
    const etape = Math.min(ETAPES_JOURS.length, Math.max(0, Math.round(num(c.etape, 0))));
    const connu = c.connu === true;
    // Une carte ni connue ni au bout de ses étapes a toujours une révision prévue (fichier abîmé : tout de suite).
    const due = connu || etape >= ETAPES_JOURS.length ? null : num(c.due, 0);
    return { id: str(c.id), etape, due, vues: Math.max(0, num(c.vues, 0)), justes: Math.max(0, num(c.justes, 0)), connu, ajoutee: num(c.ajoutee, 0), maj: num(c.maj, 0) };
  }).filter((c) => c.id);
  d.phrases = arr(raw.phrases).filter(isObj).map((p): Phrase => ({ id: str(p.id), mots: arr(p.mots).map((x) => str(x)).filter(Boolean), texte: str(p.texte, MAX_TEXTE), at: num(p.at, 0) })).filter((p) => p.id && p.texte);
  d.perso = arr(raw.perso).filter(isObj).map((p): MotPerso => ({ id: str(p.id), mot: str(p.mot, 60), definition: str(p.definition, 500), phrase: str(p.phrase, 500), retire: p.retire === true, maj: num(p.maj, 0) })).filter((p) => p.id.startsWith("perso:") && p.mot);
  d.reponses = arr(raw.reponses).filter(isObj).map((r): Reponse => ({ id: str(r.id), carte: str(r.carte), at: num(r.at, 0), note: r.note === "reussi" || r.note === "doute" ? r.note : "rate" })).filter((r) => r.id && r.carte);
  if (isObj(raw.jours))
    for (const [k, v] of Object.entries(raw.jours))
      if (JOUR.test(k) && isObj(v)) d.jours[k] = { nouveaux: arr(v.nouveaux).map((x) => str(x)).filter(Boolean), ...(typeof v.fin === "number" ? { fin: v.fin } : {}) };
  if (isObj(raw.reglages)) {
    const r = raw.reglages;
    d.reglages = { heureJour: Math.min(12, Math.max(0, Math.round(num(r.heureJour, 4)))), sons: r.sons !== false, parJour: r.parJour === 2 || r.parJour === 3 ? r.parJour : 1, introVue: r.introVue === true, maj: num(r.maj, 0) };
  }
  return { ...d, ...lireEffacement(raw) };
}

/** Le jour (AAAA-MM-JJ, heure locale) d'un horodatage, sachant que la journée commence à `heureJour`. */
export function dayKey(ts: number, heureJour = 4): string {
  const d = new Date(ts - heureJour * 3600_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ----- Fusion de deux versions (PC et iPhone modifiés chacun de leur côté) : rien n'est perdu ---------------------
// Cartes, mots ajoutés, réglages : le plus récent. Phrases et réponses : réunies. Jours : réunis.

function plusRecents<T extends { id: string; maj: number }>(a: T[], b: T[]): T[] {
  const m = new Map<string, T>();
  // À dates égales, choix indépendant de l'ordre : les deux appareils arrivent au même résultat.
  for (const x of [...a, ...b]) { const y = m.get(x.id); if (!y || x.maj > y.maj || (x.maj === y.maj && JSON.stringify(x) > JSON.stringify(y))) m.set(x.id, x); }
  return [...m.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
}

function reunir<T extends { id: string; at: number }>(a: T[], b: T[]): T[] {
  return [...new Map([...b, ...a].map((x) => [x.id, x])).values()].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1));
}

export function fusionner(local: Db, distant: Db): Db {
  const jours: Db["jours"] = {};
  for (const k of [...new Set([...Object.keys(local.jours), ...Object.keys(distant.jours)])].sort()) {
    const a = local.jours[k], b = distant.jours[k];
    const fins = [a?.fin, b?.fin].filter((x): x is number => typeof x === "number");
    jours[k] = { nouveaux: [...new Set([...(a?.nouveaux ?? []), ...(b?.nouveaux ?? [])])], ...(fins.length ? { fin: Math.min(...fins) } : {}) };
  }
  return {
    format: "rayans-mots", version: 1, ...effacementCommun(local, distant),
    cartes: plusRecents(local.cartes, distant.cartes), phrases: reunir(local.phrases, distant.phrases),
    perso: plusRecents(local.perso, distant.perso), reponses: reunir(local.reponses, distant.reponses), jours,
    reglages: local.reglages.maj >= distant.reglages.maj ? local.reglages : distant.reglages,
  };
}

/** Fusion au format texte, pour la synchronisation de Rayan's Mobile et de Rayan's Aujourd'hui. */
export function fusionnerTexte(local: string | null, distant: string | null): string | null {
  if (distant === null) return local;
  if (local === null || local === distant) return distant;
  const lire = (t: string): Db | null => { try { return parseDb(t); } catch { return null; } };
  const a = lire(local), b = lire(distant);
  if (!a) return distant;
  if (!b) return local;
  return JSON.stringify(fusionner(...appliquerEffacement(a, b, emptyDb())));
}
