// Suivi des jours : séries, calendrier et totaux.
import type { Db } from "./model.ts";
import { ajouterJours } from "./temps.ts";

export const fait = (db: Db, jour: string, cat: string) => (db.faits[jour]?.[cat] ?? 0) > 0;

/**
 * Série en cours pour une catégorie : jours d'affilée où elle a été faite, en finissant aujourd'hui
 * (ou hier, si aujourd'hui n'est pas encore fait : la série n'est pas perdue avant la fin de la journée).
 */
export function serie(db: Db, cat: string, aujourdhui: string): number {
  let j = fait(db, aujourdhui, cat) ? aujourdhui : ajouterJours(aujourdhui, -1);
  let n = 0;
  while (fait(db, j, cat)) {
    n++;
    j = ajouterJours(j, -1);
  }
  return n;
}

/** Plus longue série jamais faite pour une catégorie. */
export function meilleureSerie(db: Db, cat: string): number {
  const jours = Object.keys(db.faits).filter((j) => fait(db, j, cat)).sort();
  let best = 0, cur = 0;
  let prev: string | null = null;
  for (const j of jours) {
    cur = prev && ajouterJours(prev, 1) === j ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = j;
  }
  return best;
}

/** Nombre de jours (sur les `n` derniers, aujourd'hui compris) où la catégorie a été faite. */
export function joursFaits(db: Db, cat: string, aujourdhui: string, n: number): number {
  let c = 0;
  for (let i = 0; i < n; i++) if (fait(db, ajouterJours(aujourdhui, -i), cat)) c++;
  return c;
}

/** Les `semaines` dernières semaines, du lundi au dimanche, la dernière contenant aujourd'hui. */
export function calendrier(aujourdhui: string, semaines: number): string[][] {
  const [y, m, d] = aujourdhui.split("-").map(Number);
  const jourSemaine = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // 0 = lundi
  const lundi = ajouterJours(aujourdhui, -jourSemaine - 7 * (semaines - 1));
  return Array.from({ length: semaines }, (_, s) => Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, s * 7 + i)));
}

/** Total du tasbih libre d'un jour (toutes formules) et depuis le début. */
export const tasbihDuJour = (db: Db, jour: string) => Object.values(db.tasbih[jour] ?? {}).reduce((s, n) => s + n, 0);
export const tasbihTotal = (db: Db) => Object.keys(db.tasbih).reduce((s, j) => s + tasbihDuJour(db, j), 0);
