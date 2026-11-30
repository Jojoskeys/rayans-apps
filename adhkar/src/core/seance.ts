// Une lecture d'une catégorie : l'ordre (du moins répété au plus répété, mélangé à nombre égal) et le compteur.
import type { Categorie, Dhikr } from "./donnees.ts";
import type { Db, EnCours } from "./model.ts";
import { makeRng, randomSeed, shuffle } from "./rng.ts";

/**
 * Ordre de lecture : par nombre de répétitions croissant (1, puis 3, puis 7… jusqu'à 100). À nombre égal, l'ordre
 * dépend de la graine : une nouvelle graine à chaque lecture, pour ne pas toujours réciter dans le même ordre.
 */
export function ordonner(adhkar: readonly Dhikr[], graine: number): Dhikr[] {
  const rng = makeRng(graine);
  const groupes = new Map<number, Dhikr[]>();
  for (const d of adhkar) groupes.set(d.fois, [...(groupes.get(d.fois) ?? []), d]);
  return [...groupes.keys()].sort((a, b) => a - b).flatMap((n) => shuffle(rng, groupes.get(n)!));
}

/** Une graine différente de la précédente (deux lectures de suite n'ont jamais la même). */
export function nouvelleGraine(precedente?: number): number {
  let g = randomSeed();
  while (g === precedente) g = randomSeed();
  return g;
}

/** La lecture de `cat` d'aujourd'hui (finie ou non) ; null s'il faut en commencer une nouvelle (autre jour ou aucune). */
export function lectureDuJour(db: Db, cat: Categorie, jour: string): EnCours | null {
  const e = db.enCours[cat.id];
  return e && e.jour === jour ? e : null;
}

export function nouvelleLecture(cat: Categorie, jour: string, now: number, anciennegraine?: number): EnCours {
  const graine = nouvelleGraine(anciennegraine);
  return { jour, graine, index: 0, restant: ordonner(cat.adhkar, graine)[0]?.fois ?? 0, maj: now };
}

export interface Etat {
  liste: Dhikr[];
  actuel: Dhikr | null;
  /** Répétitions déjà faites pour le dhikr en cours. */
  faites: number;
  /** Adhkar terminés (sur la liste). */
  termines: number;
  fini: boolean;
}

export function etat(cat: Categorie, e: EnCours): Etat {
  const liste = ordonner(cat.adhkar, e.graine);
  const actuel = liste[e.index] ?? null;
  return { liste, actuel, faites: actuel ? actuel.fois - e.restant : 0, termines: Math.min(e.index, liste.length), fini: e.index >= liste.length };
}

/** Un appui sur le compteur : une répétition de moins ; à zéro, on passe au suivant si `avance`. */
export function compter(cat: Categorie, e: EnCours, now: number, avance: boolean): EnCours {
  const liste = ordonner(cat.adhkar, e.graine);
  if (e.index >= liste.length) return e;
  const restant = Math.max(0, e.restant - 1);
  if (restant === 0 && avance) return aller(cat, e, e.index + 1, now);
  return { ...e, restant, maj: now };
}

/** Va au dhikr `index` (en arrière ou en avant), compteur plein. `index` = longueur : lecture finie. */
export function aller(cat: Categorie, e: EnCours, index: number, now: number): EnCours {
  const liste = ordonner(cat.adhkar, e.graine);
  const i = Math.max(0, Math.min(liste.length, index));
  return { ...e, index: i, restant: liste[i]?.fois ?? 0, maj: now };
}

/** Total des répétitions d'une catégorie (pour afficher la durée approximative). */
export const totalRepetitions = (cat: Categorie) => cat.adhkar.reduce((s, d) => s + d.fois, 0);
