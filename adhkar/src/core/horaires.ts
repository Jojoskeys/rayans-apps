// Le bon moment pour chaque catégorie, d'après les heures de prière. Le calcul est celui de Rayan's Prière
// (même dépôt), réutilisé tel quel, avec son lieu et sa méthode s'ils sont réglés.
import { CITIES } from "../../../priere/src/core/cities.ts";
import { computeDay, METHODS, type CalcParams, type MethodId } from "../../../priere/src/core/praytimes.ts";
import { calcParams, normalizeData } from "../../../priere/src/core/settings.ts";
import type { Lieu, Reglages } from "./model.ts";
import { partiesJour } from "./temps.ts";

export { METHODS };

/** Villes de France proposées (celles de Rayan's Prière). */
export const VILLES: Lieu[] = CITIES.filter((c) => c.country === "France").map((c) => ({ name: c.name, lat: c.lat, lng: c.lng, tz: c.tz }));
export const LIEU_PAR_DEFAUT: Lieu = VILLES.find((v) => v.name === "Paris")!;

export interface Params { calc: CalcParams; lieu: string; origine: "priere" | "perso" | "defaut" }

/** Lit le JSON de Rayan's Prière (priere.json) ; null s'il est absent, illisible ou sans lieu choisi. */
export function paramsDepuisPriere(texte: string | null): Params | null {
  if (!texte) return null;
  try {
    const s = normalizeData(JSON.parse(texte)).settings;
    const calc = calcParams(s);
    if (!calc || !s.place) return null;
    return { calc, lieu: s.place.name, origine: "priere" };
  } catch {
    return null;
  }
}

const METHODES_IDS = METHODS.map((m) => m.id) as string[];

/** Prière si disponible et choisie, sinon le lieu des réglages, sinon Paris (méthode UOIF). */
export function params(r: Reglages, priere: Params | null): Params {
  if (r.source === "priere" && priere) return priere;
  const lieu = r.lieu ?? LIEU_PAR_DEFAUT;
  const calc: CalcParams = {
    lat: lieu.lat, lng: lieu.lng, timeZone: lieu.tz,
    method: (METHODES_IDS.includes(r.methode) ? r.methode : "uoif") as MethodId,
    customFajr: 15, customIsha: 15, asr: "shafii", highLat: "angle",
  };
  return { calc, lieu: lieu.name, origine: r.lieu ? "perso" : "defaut" };
}

export interface Horaires { fajr: number; lever: number; asr: number; maghrib: number; isha: number }

/** Heures (instants en ms) du jour civil qui contient `now`. */
export function horaires(calc: CalcParams, now: number): Horaires {
  const d = new Date(now);
  const t = computeDay(calc, d.getFullYear(), d.getMonth() + 1, d.getDate());
  return { fajr: t.fajr, lever: t.lever, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

export type Moment = "matin" | "soir" | "dormir";

/**
 * La catégorie du moment : le matin de Fajr jusqu'à 11 h (les adhkar sont recommandés avant le lever du soleil,
 * on les propose encore ensuite), le soir de 'Asr jusqu'à Isha, avant de dormir après Isha et dans la nuit.
 * Entre 11 h et 'Asr, on propose le matin (s'il n'est pas fait, on peut encore le rattraper) ou le soir à venir.
 */
export function momentDu(h: Horaires | null, now: number, matinFait: boolean): Moment {
  const heure = new Date(now).getHours();
  if (!h || !Number.isFinite(h.fajr)) {
    if (heure >= 21 || heure < 4) return "dormir";
    if (heure >= 15) return "soir";
    return "matin";
  }
  if (now >= h.isha || now < h.fajr) return "dormir";
  if (now >= h.asr) return "soir";
  if (heure < 11 || !matinFait) return "matin";
  return "soir";
}

/** Le jour (AAAA-MM-JJ) d'un instant en heure locale (sans décalage de début de journée). */
export function jourCivil(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export { partiesJour };
