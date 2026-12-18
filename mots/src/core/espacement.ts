// Révisions espacées (même principe que les autres apps) : 1, 3, 7, 14, 30 puis 60 jours après la révision précédente.
// Réussi → étape suivante ; doute → même étape, demain ; raté → on repart à demain. Après la dernière étape, le mot est
// « acquis ». Ces écarts sont un choix pratique : la recherche prouve l'intérêt d'espacer, pas un calendrier précis.
import type { Carte } from "./model.ts";

export const ETAPES_JOURS = [1, 3, 7, 14, 30, 60];

export type Note = "reussi" | "doute" | "rate";

/** Début du jour `jours` jours après `now` (à l'heure de début de journée). */
export function debutJourDans(now: number, jours: number, heureJour: number): number {
  const d = new Date(now - heureJour * 3600_000);
  d.setHours(heureJour, 0, 0, 0);
  d.setDate(d.getDate() + jours);
  return d.getTime();
}

/** Découverte d'un mot : première révision demain, quoi qu'il arrive. */
export function apresDecouverte(id: string, now: number, heureJour: number): Carte {
  return { id, etape: 0, due: debutJourDans(now, ETAPES_JOURS[0], heureJour), vues: 1, justes: 0, connu: false, ajoutee: now, maj: now };
}

export function apresRevision(c: Carte, note: Note, now: number, heureJour: number): Carte {
  const etape = note === "reussi" ? c.etape + 1 : note === "doute" ? c.etape : 0;
  const fini = etape >= ETAPES_JOURS.length;
  return {
    ...c, etape,
    due: fini ? null : debutJourDans(now, note === "reussi" ? ETAPES_JOURS[etape] : 1, heureJour),
    vues: c.vues + 1, justes: c.justes + (note === "reussi" ? 1 : 0), maj: now,
  };
}

export const estAcquis = (c: Carte) => !c.connu && c.due === null;
export const cartesDues = (cartes: Carte[], now: number): Carte[] =>
  cartes.filter((c) => c.due !== null && c.due <= now).sort((a, b) => a.due! - b.due! || (a.id < b.id ? -1 : 1));
