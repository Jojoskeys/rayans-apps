// La séance du jour : révisions dues (toujours de mémoire, jamais de choix proposés), nouveau mot, puis une fois par
// semaine un petit texte avec trois mots déjà vus.
import { BANQUE, type Mot } from "./banque.ts";
import { apresDecouverte, apresRevision, cartesDues, estAcquis, ETAPES_JOURS, type Note } from "./espacement.ts";
import { dayKey, type Db, type MotPerso } from "./model.ts";
import { normaliser } from "./phrase.ts";

export type Exercice = "trou-aide" | "sens" | "trou" | "phrase" | "mot";
/** Exercice selon l'étape : de plus en plus difficile, en finissant par l'emploi libre. */
export const EXERCICES: Exercice[] = ["trou-aide", "sens", "trou", "phrase", "mot", "phrase"];

export type Etape =
  | { type: "revision"; id: string; exo: Exercice }
  | { type: "nouveau"; id: string }
  | { type: "texte"; ids: string[] };

/** Au-delà, pas de nouveau mot : on consolide d'abord. */
export const TROP_DE_REVISIONS = 12;
export const MAX_REVISIONS = 20;
export const JOURS_ENTRE_TEXTES = 7;

/** Un mot ajouté à la main, sous la même forme que ceux de la banque. */
export function motPerso(p: MotPerso): Mot {
  const n = normaliser(p.mot).slice(1, -1);
  // Fin du mot retirée pour accepter pluriels et conjugaisons (au moins 4 lettres gardées).
  const racine = n.length > 5 ? n.slice(0, Math.max(4, n.length - 2)) : n;
  // Le mot entier (ou son pluriel, son féminin) : pas « art » dans « artiste ».
  const trou = new RegExp(`(^|[^\\p{L}\\p{N}])(${p.mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:es|e|s|x)?)(?![\\p{L}\\p{N}])`, "iu");
  const phrase = trou.test(p.phrase) ? p.phrase.replace(/[[\]]/g, "").replace(trou, "$1[$2]") : "";
  return { id: p.id, mot: p.mot, nature: "locution", theme: "perso", definition: p.definition, nuance: "", associations: [], phrases: phrase ? [phrase] : [], controle: "Le sens de ta phrase correspond-il bien à la définition ?", formes: [racine] };
}

const INDEX = new Map(BANQUE.map((m) => [m.id, m]));
export function trouverMot(db: Db, id: string): Mot | undefined {
  const b = INDEX.get(id);
  if (b) return b;
  const p = db.perso.find((x) => x.id === id && !x.retire);
  return p && motPerso(p);
}

/** Mots jamais vus : d'abord ceux que Rayan a ajoutés, puis la banque dans l'ordre. */
export function motsRestants(db: Db): string[] {
  const vus = new Set(db.cartes.map((c) => c.id));
  return [...db.perso.filter((p) => !p.retire).map((p) => p.id), ...BANQUE.map((m) => m.id)].filter((id) => !vus.has(id));
}

const dues = (db: Db, now: number) => cartesDues(db.cartes, now).filter((c) => trouverMot(db, c.id));

/** Prépare la journée : choisit les nouveaux mots une fois pour toutes. */
export function preparerJour(db: Db, now: number): Db {
  const jour = dayKey(now, db.reglages.heureJour);
  if (db.jours[jour]) return db;
  const nouveaux = dues(db, now).length > TROP_DE_REVISIONS ? [] : motsRestants(db).slice(0, db.reglages.parJour);
  return { ...db, jours: { ...db.jours, [jour]: { nouveaux } } };
}

/** Les trois mots du petit texte de la semaine (les moins récemment employés), ou aucun. */
function motsDuTexte(db: Db, now: number): string[] {
  const textes = db.phrases.filter((p) => p.mots.length > 1);
  const dernier = Math.max(0, ...textes.map((p) => p.at));
  if (now - dernier < JOURS_ENTRE_TEXTES * 86400_000 - 12 * 3600_000) return [];
  const emploi = (id: string) => Math.max(0, ...db.phrases.filter((p) => p.mots.includes(id)).map((p) => p.at));
  const vus = db.cartes.filter((c) => !c.connu && c.etape >= 2 && trouverMot(db, c.id));
  return vus.length < 3 ? [] : vus.map((c) => ({ id: c.id, at: emploi(c.id) })).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).slice(0, 3).map((x) => x.id);
}

export function exerciceDe(db: Db, id: string, etape: number): Exercice {
  const exo = EXERCICES[Math.min(etape, EXERCICES.length - 1)];
  // Mot ajouté sans phrase d'exemple : on le retrouve à partir de sa définition.
  return exo.startsWith("trou") && !trouverMot(db, id)?.phrases.length ? "mot" : exo;
}

/** Ce qu'il reste à faire aujourd'hui (recalculé : on peut s'arrêter et reprendre, même sur l'autre appareil). */
export function resteAFaire(db: Db, now: number): Etape[] {
  const d = preparerJour(db, now);
  const jour = d.jours[dayKey(now, d.reglages.heureJour)];
  const vus = new Set(d.cartes.map((c) => c.id));
  const nouveaux = jour.nouveaux.filter((id) => !vus.has(id) && trouverMot(d, id));
  const texte = jour.fin ? [] : motsDuTexte(d, now);
  return [
    ...dues(d, now).slice(0, MAX_REVISIONS).map((c): Etape => ({ type: "revision", id: c.id, exo: exerciceDe(d, c.id, c.etape) })),
    ...nouveaux.map((id): Etape => ({ type: "nouveau", id })),
    ...(texte.length ? [{ type: "texte", ids: texte } as Etape] : []),
  ];
}

export function decouvrir(db: Db, id: string, now: number): Db {
  if (db.cartes.some((c) => c.id === id)) return db;
  return { ...db, cartes: [...db.cartes, apresDecouverte(id, now, db.reglages.heureJour)] };
}

/** « Je le connais déjà » : le mot est mis de côté et remplacé par le suivant. */
export function dejaConnu(db: Db, id: string, now: number): { db: Db; remplacant: string | null } {
  const avec: Db = { ...db, cartes: [...db.cartes.filter((c) => c.id !== id), { id, etape: 0, due: null, vues: 0, justes: 0, connu: true, ajoutee: now, maj: now }] };
  const jour = dayKey(now, db.reglages.heureJour);
  const prevus = avec.jours[jour]?.nouveaux ?? [];
  const remplacant = motsRestants(avec).find((x) => !prevus.includes(x)) ?? null;
  const nouveaux = prevus.filter((x) => x !== id).concat(remplacant ?? []);
  return { db: { ...avec, jours: { ...avec.jours, [jour]: { ...avec.jours[jour], nouveaux } } }, remplacant };
}

/** Remet un mot « déjà connu » dans les révisions, dès demain. */
export function reprendre(db: Db, id: string, now: number): Db {
  return { ...db, cartes: db.cartes.map((c) => (c.id === id ? { ...apresDecouverte(id, now, db.reglages.heureJour), vues: c.vues, justes: c.justes, ajoutee: c.ajoutee } : c)) };
}

export function noter(db: Db, id: string, note: Note, now: number, idReponse: string): Db {
  if (!db.cartes.some((c) => c.id === id)) return db;
  return {
    ...db,
    cartes: db.cartes.map((c) => (c.id === id ? apresRevision(c, note, now, db.reglages.heureJour) : c)),
    reponses: [...db.reponses, { id: idReponse, carte: id, at: now, note }],
  };
}

export function ajouterPhrase(db: Db, mots: string[], texte: string, now: number, id: string): Db {
  return { ...db, phrases: [...db.phrases, { id, mots, texte: texte.trim(), at: now }] };
}

export function ajouterMot(db: Db, mot: string, definition: string, phrase: string, now: number): { db: Db; erreur: string | null } {
  const propre = mot.trim().replace(/\s+/g, " ");
  if (!propre || !definition.trim()) return { db, erreur: "Il faut au moins le mot et sa définition." };
  const cle = normaliser(propre);
  if (cle === "--") return { db, erreur: "Ce mot ne contient aucune lettre." };
  if (BANQUE.some((m) => normaliser(m.mot) === cle)) return { db, erreur: `« ${propre} » est déjà dans la banque : il viendra tout seul.` };
  const id = `perso:${cle.slice(1, -1)}`;
  if (db.perso.some((p) => p.id === id && !p.retire)) return { db, erreur: `Tu as déjà ajouté « ${propre} ».` };
  return { db: { ...db, perso: [...db.perso.filter((p) => p.id !== id), { id, mot: propre, definition: definition.trim(), phrase: phrase.trim(), retire: false, maj: now }] }, erreur: null };
}

export function finirJour(db: Db, now: number): Db {
  const d = preparerJour(db, now);
  const jour = dayKey(now, d.reglages.heureJour);
  return d.jours[jour].fin ? d : { ...d, jours: { ...d.jours, [jour]: { ...d.jours[jour], fin: now } } };
}

/** Jours de suite avec une séance finie (aujourd'hui pas encore fait : la série tient). */
export function serie(db: Db, now: number): number {
  let n = 0;
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  if (new Date(now).getHours() < db.reglages.heureJour) d.setDate(d.getDate() - 1);
  const fait = () => !!db.jours[dayKey(d.getTime(), 0)]?.fin;
  if (!fait()) d.setDate(d.getDate() - 1);
  while (fait()) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export interface Bilan { appris: number; acquis: number; connus: number; phrases: number; reussite30: number | null; aVenir: number[]; parEtape: number[] }
export function bilan(db: Db, now: number): Bilan {
  const actives = db.cartes.filter((c) => !c.connu && trouverMot(db, c.id));
  const r = db.reponses.filter((x) => now - x.at < 30 * 86400_000);
  const aVenir = Array.from({ length: 7 }, () => 0);
  const jours = aVenir.map((_, i) => { const d = new Date(now); d.setDate(d.getDate() + i); return dayKey(d.getTime(), db.reglages.heureJour); });
  for (const c of actives) if (c.due !== null) { const i = c.due <= now ? 0 : jours.indexOf(dayKey(c.due, db.reglages.heureJour)); if (i >= 0) aVenir[i]++; }
  return {
    appris: actives.length, acquis: actives.filter(estAcquis).length, connus: db.cartes.filter((c) => c.connu).length, phrases: db.phrases.length,
    reussite30: r.length ? r.filter((x) => x.note === "reussi").length / r.length : null,
    aVenir, parEtape: Array.from({ length: ETAPES_JOURS.length + 1 }, (_, i) => actives.filter((c) => c.etape === i).length),
  };
}
