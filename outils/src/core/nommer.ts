// « Renommer d'après le contenu » : à partir du texte lu dans un scan, une photo ou un PDF (OCR de Windows),
// propose un nom précis, par exemple « Attestation de paiement - CAF - 2026-11-03.pdf ». Fonctions pures.
// Les règles sont dans commun/noms-documents.json et servent aussi à Rayan's Rangement (core/src/noms.rs) :
// les deux versions passent les mêmes exemples (commun/noms-documents.cas.json).
import regles from "../../../commun/noms-documents.json" with { type: "json" };

interface TypeDoc { nom: string; theme: string | null; forts?: string[]; faibles?: string[]; ensemble?: string[][]; entreprise?: boolean; date: string | null }
const TYPES = regles.types as TypeDoc[];

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const plier = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/gi, "oe").toLowerCase();
const MOIS_PLIES = MOIS.map(plier);
const VIDES = new Set(["de", "du", "des", "d", "la", "le", "les", "l", "et"]);
/** Nombre de mots considérés comme la tête de la page, et début de page pour les phrases sûres. */
const TETE = 40, DEBUT = 100;

/** Mots sans accents ; lettres et chiffres collés sont séparés (« TD4 » → « td », « 4 »). */
const mots = (s: string): string[] => plier(s).match(/[a-z]+|[0-9]+/g) ?? [];
const utiles = (m: string[]) => m.filter((x) => !VIDES.has(x));
const colle = (m: string[]) => ` ${m.join(" ")} `;
const contient = (texte: string, phrase: string) => texte.includes(` ${phrase} `);

interface DateLue { a: number; m: number; j: number | null; force: number }

/** Dates du document avec leur vraisemblance (« fait le » compte plus) ; les dates de naissance sont écartées. */
function dates(m: string[]): DateLue[] {
  const out: DateLue[] = [];
  const an = (s: string | undefined) => (s && /^\d{4}$/.test(s) && +s >= 1990 && +s <= 2100 ? +s : null);
  const ajoute = (i: number, a: number, mo: number, j: number | null) => {
    if (mo < 1 || mo > 12 || (j !== null && (j < 1 || j > 31))) return;
    const avant = m.slice(Math.max(0, i - 5), i);
    if (avant.some((x) => ["ne", "nee", "naissance"].includes(x))) return;
    const force = avant.some((x) => ["limite", "echeance", "avant"].includes(x)) ? 0
      : avant.some((x) => ["fait", "date", "emis", "emise", "edite", "etabli", "delivre"].includes(x)) ? 3
      : avant.at(-1) === "le" ? 2 : 1;
    out.push({ a, m: mo, j, force });
  };
  for (let i = 0; i < m.length; i++) {
    const mois = MOIS_PLIES.indexOf(m[i]) + 1;
    if (mois && an(m[i + 1])) {
      const k = m[i - 1] === "er" ? i - 2 : i - 1;
      const j = /^\d{1,2}$/.test(m[k] ?? "") ? +m[k] : null;
      ajoute(j === null ? i : k, an(m[i + 1])!, mois, j);
    } else if (/^\d{1,2}$/.test(m[i]) && /^\d{1,2}$/.test(m[i + 1] ?? "")) {
      const court = /^\d{2}$/.test(m[i + 2] ?? "") && ["le", "date"].includes(m[i - 1]) ? 2000 + +m[i + 2] : null;
      const a = an(m[i + 2]) ?? court;
      if (a) ajoute(i, a, +m[i + 1], +m[i]);
    } else if (an(m[i]) && /^\d{2}$/.test(m[i + 1] ?? "") && /^\d{2}$/.test(m[i + 2] ?? "")) ajoute(i, +m[i], +m[i + 1], +m[i + 2]);
  }
  return out;
}

const meilleure = (d: DateLue[]) => d.reduce<DateLue | null>((b, x) => (!b || x.force > b.force ? x : b), null);
const deux = (n: number) => String(n).padStart(2, "0");
const ecrite = (d: DateLue | null) => (!d ? null : d.j === null ? `${MOIS[d.m - 1]} ${d.a}` : `${d.a}-${deux(d.m)}-${deux(d.j)}`);

/** Année scolaire écrite dans le texte : « 2026/2027 » → « 2026-2027 ». */
function anneeScolaire(m: string[]): string | null {
  for (let i = 0; i + 1 < m.length; i++) if (/^20\d\d$/.test(m[i]) && +m[i + 1] === +m[i] + 1) return `${m[i]}-${m[i + 1]}`;
  return null;
}

function dateSelon(genre: string | null, m: string[]): string | null {
  if (!genre) return null;
  const d = dates(m);
  if (genre === "revenus") {
    const u = utiles(m);
    const i = u.findIndex((x, k) => x === "revenus" && /^20\d\d$/.test(u[k + 1] ?? ""));
    if (i >= 0) return `revenus ${u[i + 1]}`;
  }
  if (genre === "scolaire") { const s = anneeScolaire(m); if (s) return s; }
  const b = meilleure(d);
  if (genre === "mois") { const x = d.find((y) => y.j === null) ?? b; return x && `${MOIS[x.m - 1]} ${x.a}`; }
  if (genre === "annee" || genre === "revenus") return b && String(b.a);
  return ecrite(b);
}

/** Meilleure date du document (« 2026-11-03 », ou « novembre 2026 » si le jour n'est pas écrit). */
export const dateDuTexte = (texte: string): string | null => ecrite(meilleure(dates(mots(texte))));

/** Caractères interdits dans un nom de fichier Windows, espaces en trop, longueur raisonnable. */
export function nomPropre(nom: string): string {
  return nom.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120).replace(/[. ]+$/, "");
}

/** Première ligne qui ressemble à un titre (assez de lettres, pas une adresse ni un numéro). */
function ligneTitre(texte: string, ecarter: (ligne: string) => boolean = () => false): string | null {
  for (const brute of texte.split(/\r?\n/).slice(0, 15)) {
    const l = brute.trim();
    const lettres = (l.match(/\p{L}/gu) ?? []).length;
    if (lettres >= 6 && lettres / l.length > 0.6 && l.length <= 60 && !/\d{5}|@|www\.|https?:/i.test(l) && !ecarter(l)) return l;
  }
  return null;
}

function typeDans(m: string[], enTete: boolean): TypeDoc | null {
  const u = utiles(m), tout = colle(u);
  if (enTete) { const tete = colle(u.slice(0, TETE)); return TYPES.find((t) => (t.faibles ?? []).some((p) => contient(tete, p))) ?? null; }
  const debut = colle(u.slice(0, DEBUT));
  return TYPES.find((t) => (t.ensemble ?? []).some((e) => e.every((p) => contient(tout, p))))
    ?? premier(TYPES.map((t) => ({ nom: t, phrases: t.forts ?? [] })), debut);
}

/** Première entrée citée dans le texte (la plus proche du début ; à égalité, l'ordre de la liste). */
function premier<T>(liste: { nom: T; phrases: string[] }[], texte: string): T | null {
  let pos = Infinity, nom: T | null = null;
  for (const o of liste) for (const p of o.phrases) { const i = texte.indexOf(` ${p} `); if (i >= 0 && i < pos) { pos = i; nom = o.nom; } }
  return nom;
}

/** « TD4 », « CC2 »… cherché dans le nom actuel, puis en tête de page. */
function numeroCours(m: string[]): string | null {
  const u = utiles(m);
  for (const c of regles.cours) for (const p of c.phrases) {
    const pm = p.split(" ");
    for (let i = 0; i + pm.length < u.length; i++) {
      if (!pm.every((x, k) => u[i + k] === x)) continue;
      const k = i + pm.length, n = ["n", "no", "numero"].includes(u[k]) ? u[k + 1] : u[k];
      if (/^\d{1,2}$/.test(n ?? "")) return `${c.sigle}${/^Examen$/.test(c.sigle) ? " " : ""}${+n!}`;
    }
  }
  return null;
}

function nomCours(texte: string, fichier: string, m: string[]): string | null {
  const numero = numeroCours(mots(fichier)) ?? numeroCours(m.slice(0, TETE));
  if (!numero) return null;
  const matiere = premier(regles.matieres, colle(utiles(m).slice(0, TETE)));
  const titre = ligneTitre(texte, (l) => {
    const t = colle(utiles(mots(l))).replace(/^ (\d+ )+/, " ");
    return !/^[\d.\s–-]*\p{Lu}/u.test(l) || t.trim().split(" ").length < 2 || regles.titres_ecartes.some((x) => t.startsWith(` ${x} `)) || /[•●{}´ˆ`]/.test(l) || contient(t, "universite") || !!numeroCours(mots(l))
      || regles.matieres.some((x) => x.phrases.includes(t.trim())) || regles.cours.some((x) => x.phrases.includes(t.trim()));
  });
  return matiere || titre ? [matiere, numero, titre?.replace(/^[\d.\s–-]+/, "")].filter(Boolean).join(" - ") : null;
}

/** Le prénom connu cité dans le document, s'il n'y en a qu'un. */
function personne(m: string[], personnes: string[]): string | null {
  const t = colle(m);
  const vus = personnes.map((p) => p.trim()).filter((p) => mots(p).length && contient(t, mots(p).join(" ")));
  return vus.length === 1 ? vus[0] : null;
}

/** Nom précis (sans extension) si le document est reconnu avec certitude, sinon null. */
export function nomReconnu(texte: string, fichier: string, personnes: string[] = []): string | null {
  const m = mots(texte);
  const fort = typeDans(m, false);
  const cours = fort ? null : nomCours(texte, fichier, m);
  if (cours) return nomPropre(cours);
  const type = fort ?? typeDans(m, true);
  if (!type) return null;
  // Une lettre porte le nom de l'entreprise écrite en tête, pas celui de l'université citée plus bas.
  const organisme = type.entreprise
    ? premier(regles.organismes.filter((o) => !o.nom.startsWith("Université")), colle(utiles(m).slice(0, TETE)))
    : premier(regles.organismes, colle(utiles(m)));
  return nomPropre([type.nom, organisme, personne(m, personnes), dateSelon(type.date, m)].filter(Boolean).join(" - "));
}

/**
 * Nom proposé (avec extension) pour un fichier dont on a lu le texte : document reconnu, sinon son titre.
 * Renvoie null si rien d'utile n'a été trouvé (on garde alors le nom actuel).
 */
export function proposerNom(texte: string, extension: string, fichier = "", personnes: string[] = []): string | null {
  let base = nomReconnu(texte, fichier, personnes);
  if (!base) { const titre = ligneTitre(texte); if (titre) base = nomPropre([titre, dateDuTexte(texte)].filter(Boolean).join(" - ")); }
  return base ? `${base}${extension.toLowerCase()}` : null;
}

/** Nom libre dans le dossier : « Facture EDF.pdf » → « Facture EDF (2).pdf » si le premier existe déjà. */
export function nomLibre(nom: string, existe: (n: string) => boolean): string {
  if (!existe(nom)) return nom;
  const i = nom.lastIndexOf(".");
  const base = i > 0 ? nom.slice(0, i) : nom, ext = i > 0 ? nom.slice(i) : "";
  for (let k = 2; k < 1000; k++) { const n = `${base} (${k})${ext}`; if (!existe(n)) return n; }
  return `${base} (${Date.now()})${ext}`;
}

export const EXTENSIONS_LISIBLES = [".pdf", ".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".heic", ".gif"];
