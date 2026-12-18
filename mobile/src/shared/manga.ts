// Rayan's Manga : séries suivies, livres importés et positions de lecture. Fonctions pures (l'heure et les
// identifiants sont passés en paramètre). Les pages elles-mêmes ne passent jamais par ici ni par la synchro :
// elles restent dans le téléphone (manga-fichiers.ts).
import { mergeById } from "./merge.ts";

export type Sens = "vertical" | "droite-gauche" | "gauche-droite";
export type Statut = "en-cours" | "en-pause" | "terminee";
export const SENS: { id: Sens; nom: string }[] = [
  { id: "vertical", nom: "Défilement vertical" },
  { id: "droite-gauche", nom: "Droite à gauche (manga)" },
  { id: "gauche-droite", nom: "Gauche à droite (BD)" },
];
export const STATUTS: { id: Statut; nom: string }[] = [
  { id: "en-cours", nom: "En cours" }, { id: "en-pause", nom: "En pause" }, { id: "terminee", nom: "Terminée" },
];

/** Plateformes et éditeurs officiels proposés en lien (jamais de site qui diffuse sans autorisation). */
export const PLATEFORMES: { id: string; nom: string; url: string }[] = [
  { id: "mangaplus", nom: "MANGA Plus", url: "https://mangaplus.shueisha.co.jp/" },
  { id: "webtoon", nom: "WEBTOON", url: "https://www.webtoons.com/fr/" },
  { id: "mangas-io", nom: "Mangas.io", url: "https://www.mangas.io/" },
  { id: "izneo", nom: "izneo", url: "https://www.izneo.com/fr/" },
  { id: "crunchyroll", nom: "Crunchyroll", url: "https://www.crunchyroll.com/fr/" },
  { id: "delcourt", nom: "Delcourt / Tonkam", url: "https://www.editions-delcourt.fr/mangas" },
  { id: "glenat", nom: "Glénat", url: "https://www.glenat.com/glenat-manga/" },
  { id: "kana", nom: "Kana", url: "https://www.kana.fr/" },
  { id: "ki-oon", nom: "Ki-oon", url: "https://www.ki-oon.com/" },
  { id: "pika", nom: "Pika", url: "https://www.pika.fr/" },
];
export const plateforme = (id: string) => PLATEFORMES.find((p) => p.id === id);

// Quatre listes fusionnées séparément : renommer une série sur un appareil n'efface pas la lecture faite sur un autre.
export interface Serie { id: string; nom: string; sens: Sens; statut: Statut; plateforme: string; cree: number; maj: number }
/** Où j'en suis quand je lis ailleurs (papier, site) : noté à la main. `id` = celui de la série. */
export interface Suivi { id: string; tome: number | null; chapitre: number | null; page: number | null; maj: number }
/** `id` = empreinte des pages : réimporter le même fichier retrouve la position. */
export interface Livre { id: string; serie: string; titre: string; tome: number | null; pages: number; ajoute: number; maj: number }
/** `id` = celui du livre ; `page` à partir de 0 ; `part` = avancée dans la page (défilement vertical). */
export interface Position { id: string; page: number; part: number; fini: boolean; maj: number }
export interface MangaData { series: Serie[]; suivis: Suivi[]; livres: Livre[]; positions: Position[] }
export const MANGA_VIDE: MangaData = { series: [], suivis: [], livres: [], positions: [] };

const n = (x: unknown, defaut = 0) => (typeof x === "number" && Number.isFinite(x) ? x : defaut);
const nombre = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
const propre = (s: unknown, max = 120) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const borner = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** Données relues (ou fusionnées) : valeurs vérifiées, éléments sans série ou sans livre retirés. */
export function nettoyerManga(brut: unknown): MangaData {
  const b = (brut ?? {}) as Record<string, unknown>;
  const liste = (k: string) => (Array.isArray(b[k]) ? (b[k] as any[]) : []).filter((x) => x && typeof x.id === "string" && x.id);
  const series = liste("series").filter((s) => propre(s.nom)).map((s): Serie => ({
    id: s.id, nom: propre(s.nom), sens: SENS.some((x) => x.id === s.sens) ? s.sens : "vertical",
    statut: STATUTS.some((x) => x.id === s.statut) ? s.statut : "en-cours",
    plateforme: plateforme(s.plateforme) ? s.plateforme : "", cree: n(s.cree), maj: n(s.maj),
  }));
  // Même série ajoutée sur le PC et sur le téléphone : réunie sous la plus ancienne des deux.
  const memeSerie = new Map<string, string>(), gardees: Serie[] = [];
  for (const s of [...series].sort((a, b) => a.cree - b.cree || (a.id < b.id ? -1 : 1))) {
    const deja = gardees.find((x) => ordreNaturel(x.nom, s.nom) === 0);
    if (deja) memeSerie.set(s.id, deja.id); else gardees.push(s);
  }
  const ids = new Set(gardees.map((s) => s.id));
  const suivis = new Map<string, Suivi>();
  for (const s of liste("suivis")) {
    const id = memeSerie.get(s.id) ?? s.id;
    if (ids.has(id) && n(s.maj) >= (suivis.get(id)?.maj ?? 0)) suivis.set(id, { id, tome: nombre(s.tome), chapitre: nombre(s.chapitre), page: nombre(s.page), maj: n(s.maj) });
  }
  // Livre déplacé : un peu plus récent, pour que ce rangement l'emporte aussi sur l'autre appareil.
  const livres = liste("livres").map((l) => (memeSerie.has(l.serie) ? { ...l, serie: memeSerie.get(l.serie), maj: n(l.maj) + 1 } : l)).filter((l) => ids.has(l.serie) && n(l.pages) >= 1).map((l): Livre => ({
    id: l.id, serie: l.serie, titre: propre(l.titre) || "Sans titre", tome: nombre(l.tome), pages: Math.floor(l.pages), ajoute: n(l.ajoute), maj: n(l.maj),
  }));
  const pages = new Map(livres.map((l) => [l.id, l.pages]));
  return {
    series: series.filter((s) => ids.has(s.id)), livres, suivis: [...suivis.values()],
    positions: liste("positions").filter((p) => pages.has(p.id)).map((p): Position => ({
      id: p.id, page: borner(Math.floor(n(p.page)), 0, pages.get(p.id)! - 1), part: borner(n(p.part), 0, 1), fini: p.fini === true, maj: n(p.maj),
    })),
  };
}

export function mergeManga(base: MangaData | undefined, local: MangaData, distant: MangaData): MangaData {
  const f = <T extends { id: string; maj: number }>(k: keyof MangaData) =>
    mergeById<T>(base?.[k] as T[] | undefined, (local[k] ?? []) as unknown as T[], (distant[k] ?? []) as unknown as T[], (x) => x.id, (a, b) => a.maj > b.maj);
  return nettoyerManga({ series: f("series"), suivis: f("suivis"), livres: f("livres"), positions: f("positions") });
}

const poser = <T extends { id: string }>(liste: T[], x: T) => (liste.some((y) => y.id === x.id) ? liste.map((y) => (y.id === x.id ? x : y)) : [...liste, x]);

export function ajouterSerie(d: MangaData, nom: string, maj: number, id: string): MangaData {
  return propre(nom) ? { ...d, series: [...d.series, { id, nom: propre(nom), sens: "vertical", statut: "en-cours", plateforme: "", cree: maj, maj }] } : d;
}
export function modifierSerie(d: MangaData, id: string, c: Partial<Pick<Serie, "nom" | "sens" | "statut" | "plateforme">>, maj: number): MangaData {
  return { ...d, series: d.series.map((s) => (s.id === id ? { ...s, ...c, nom: propre(c.nom ?? s.nom) || s.nom, maj } : s)) };
}
/** Retire la série, son suivi, ses livres et leurs positions (les fichiers sont effacés à part). */
export function supprimerSerie(d: MangaData, id: string): MangaData {
  return nettoyerManga({ ...d, series: d.series.filter((s) => s.id !== id) });
}
export const suiviDe = (d: MangaData, id: string): Suivi => d.suivis.find((s) => s.id === id) ?? { id, tome: null, chapitre: null, page: null, maj: 0 };
export function noterSuivi(d: MangaData, id: string, c: Partial<Omit<Suivi, "id" | "maj">>, maj: number): MangaData {
  return { ...d, suivis: poser(d.suivis, { ...suiviDe(d, id), ...c, maj }) };
}
/** Chapitre suivant : 12 → 13, 12,5 → 13 ; la page repart de zéro. */
export function chapitreSuivant(d: MangaData, id: string, maj: number): MangaData {
  return noterSuivi(d, id, { chapitre: Math.floor(suiviDe(d, id).chapitre ?? 0) + 1, page: null }, maj);
}
export function poserLivre(d: MangaData, l: Livre): MangaData {
  return d.livres.some((x) => x.id === l.id) ? d : { ...d, livres: [...d.livres, l] };
}
export function supprimerLivre(d: MangaData, id: string): MangaData {
  return nettoyerManga({ ...d, livres: d.livres.filter((l) => l.id !== id) });
}
export const positionDe = (d: MangaData, id: string) => d.positions.find((p) => p.id === id);
/** Une position plus ancienne que celle déjà notée est ignorée. */
export function noterPosition(d: MangaData, p: Position): MangaData {
  if (!d.livres.some((l) => l.id === p.id) || (positionDe(d, p.id)?.maj ?? -1) >= p.maj) return d;
  return { ...d, positions: poser(d.positions, p) };
}

const tri = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
/** Ordre naturel : page 2 avant page 10. */
export const ordreNaturel = (a: string, b: string) => tri.compare(a, b);

export const livresDe = (d: MangaData, serie: string) => d.livres.filter((l) => l.serie === serie)
  .sort((a, b) => (a.tome ?? Infinity) - (b.tome ?? Infinity) || ordreNaturel(a.titre, b.titre));
export function livreSuivant(d: MangaData, id: string): Livre | undefined {
  const l = d.livres.find((x) => x.id === id);
  if (!l) return undefined;
  const liste = livresDe(d, l.serie);
  return liste[liste.findIndex((x) => x.id === id) + 1];
}

/** Dernière activité d'une série : suivi à la main ou lecture d'un de ses livres. */
export function derniereLecture(d: MangaData, serie: string): number {
  const livres = new Set(d.livres.filter((l) => l.serie === serie).map((l) => l.id));
  return Math.max(suiviDe(d, serie).maj, d.series.find((s) => s.id === serie)?.cree ?? 0, ...d.positions.filter((p) => livres.has(p.id)).map((p) => p.maj));
}
/** En cours d'abord, puis la plus récemment lue. */
export const seriesTriees = (d: MangaData) => [...d.series].sort((a, b) =>
  Number(b.statut === "en-cours") - Number(a.statut === "en-cours") || derniereLecture(d, b.id) - derniereLecture(d, a.id));

/**
 * Livre à reprendre parmi ceux présents sur le téléphone : le dernier ouvert s'il n'est pas fini, sinon son suivant ;
 * si rien n'a été ouvert, le premier de la série (seulement quand une série est donnée).
 */
export function aReprendre(d: MangaData, presents: Set<string>, serie?: string): Livre | undefined {
  const ouverts = d.positions.filter((p) => { const l = d.livres.find((x) => x.id === p.id); return l && (!serie || l.serie === serie); }).sort((a, b) => b.maj - a.maj);
  for (const p of ouverts) {
    const l = p.fini ? livreSuivant(d, p.id) : d.livres.find((x) => x.id === p.id);
    if (l && presents.has(l.id) && !positionDe(d, l.id)?.fini) return l;
  }
  return serie && !ouverts.length ? livresDe(d, serie).find((l) => presents.has(l.id)) : undefined;
}

export function texteSuivi(s: Suivi): string {
  const f = (x: number) => String(x).replace(".", ",");
  return [s.tome !== null && `tome ${f(s.tome)}`, s.chapitre !== null && `chapitre ${f(s.chapitre)}`, s.page !== null && `page ${f(s.page)}`].filter(Boolean).join(", ");
}
/** Nombre saisi (« 12,5 ») ; vide ou illisible : null. */
export function lireNombre(t: string): number | null {
  const s = t.trim().replace(",", ".");
  return /^\d{1,5}(\.\d{1,2})?$/.test(s) ? Number(s) : null;
}

/** « Ma série - T03.cbz » → série « Ma série », tome 3. */
export function devinerTitre(fichier: string): { titre: string; serie: string; tome: number | null } {
  const titre = propre(fichier.replace(/\.(cbz|zip|jpe?g|png|webp|gif|avif)$/i, "").replace(/_/g, " ")) || "Sans titre";
  const m = titre.match(/(?:^|[\s\-,.([])(?:tome|volume|vol\.?|t|v)\s*\.?\s*(\d{1,4})(?=\D|$)/i);
  const serie = propre((m ? titre.slice(0, m.index) : titre).replace(/[\s\-,.([]+$/, ""));
  return { titre, serie: serie || titre, tome: m ? Number(m[1]) : null };
}
export const serieNommee = (d: MangaData, nom: string) => d.series.find((s) => ordreNaturel(s.nom, propre(nom)) === 0);

export function tailleLisible(o: number): string {
  if (o < 1e6) return `${Math.max(o ? 1 : 0, Math.round(o / 1e3))} Ko`;
  return o < 1e9 ? `${Math.round(o / 1e6)} Mo` : `${(o / 1e9).toFixed(1).replace(".", ",")} Go`;
}
