// Vérifications faites sur l'appareil, sans IA : la forme seulement. Le sens, c'est Rayan qui le juge, aidé par une
// question, de bons exemples et l'erreur classique (l'app ne fait jamais croire qu'elle a compris la phrase).
import type { Mot } from "./banque.ts";

/** Minuscules, sans accents, tout le reste en tirets : « L'étayer ! » → « -l-etayer- ». */
export const normaliser = (s: string): string =>
  `-${s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-`;

/** Fins qui font un autre mot de la même famille : « intégrité » n'est pas « intègre ». */
const AUTRE_MOT = { verbe: /(ations?|ements?|ateurs?|atrices?)$/, reste: /(ites?|ments?|ances?|ences?|ions?|ismes?|er)$/ };

/** Le mot (sous n'importe quelle forme) est-il dans le texte ? */
export function contient(mot: Mot, texte: string): boolean {
  const t = normaliser(texte), base = normaliser(mot.mot).slice(1, -1);
  const famille = mot.nature === "verbe" ? AUTRE_MOT.verbe : AUTRE_MOT.reste;
  const bonneFin = (w: string) =>
    mot.nature === "locution" || [base, `${base}e`, `${base}s`, `${base}es`].includes(w) || (mot.nature === "adverbe" && base.endsWith("ment") ? w.endsWith("ment") : !famille.test(w) || famille.test(base));
  return mot.formes.some((f) => {
    if (f.endsWith("$")) return t.includes(`-${f.slice(0, -1)}-`);
    return [...t.matchAll(new RegExp(`-(${f}[a-z0-9]*)`, "g"))].some((r) => bonneFin(r[1]));
  });
}

/** Nombre de modifications d'une lettre entre deux mots. */
export function distance(a: string, b: string): number {
  let l = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    l = n;
  }
  return l[b.length];
}

/** Sépare une phrase de la banque autour du mot entre crochets. */
export function decouper(phrase: string): { avant: string; forme: string; apres: string } {
  const r = /^(.*?)\[(.+?)\](.*)$/.exec(phrase);
  return r ? { avant: r[1], forme: r[2], apres: r[3] } : { avant: phrase, forme: "", apres: "" };
}
export const sansCrochets = (p: string) => p.replace(/[[\]]/g, "");

/** Faux jumeaux à une lettre près : un autre mot, pas une faute de frappe. */
const FAUX_JUMEAUX = /^-(prescri|decern|alleg[ei]|allegea|premiss)/;

export interface Verdict { juste: boolean; remarque: string }

/** Réponse tapée : accents oubliés, autre forme du mot et petite faute sont acceptés, mais signalés. */
export function corriger(mot: Mot, attendu: string, reponse: string): Verdict {
  const brut = (s: string) => s.trim().toLowerCase().replace(/’/g, "'");
  if (!reponse.trim()) return { juste: false, remarque: "" };
  if (brut(reponse) === brut(attendu)) return { juste: true, remarque: "" };
  const a = normaliser(attendu), r = normaliser(reponse);
  if (a === r) return { juste: true, remarque: `Bon mot ! Attention à l'orthographe : « ${attendu} ».` };
  if (r.length <= a.length + 8 && contient(mot, reponse)) return { juste: true, remarque: `Bon mot ! La forme attendue ici : « ${attendu} ».` };
  if (a.length >= 8 && distance(a, r) === 1 && !FAUX_JUMEAUX.test(r)) return { juste: true, remarque: `Presque : ça s'écrit « ${attendu} ».` };
  return { juste: false, remarque: "" };
}

const motsDe = (s: string) => normaliser(s).split("-").filter(Boolean);

/** Part des mots de `a` qui se retrouvent dans `b`. */
function recouvrement(a: string, b: string): number {
  const x = motsDe(a), y = new Set(motsDe(b));
  return x.length ? x.filter((w) => y.has(w)).length / x.length : 0;
}

export interface Controle { ok: boolean; bloquants: string[]; conseils: string[] }

/** Contrôle de forme d'une phrase (ou d'un petit texte avec plusieurs mots). */
export function controlerPhrase(mots: Mot[], texte: string, dejaEcrites: string[] = []): Controle {
  const bloquants: string[] = [], conseils: string[] = [];
  const t = texte.trim();
  for (const m of mots) if (!contient(m, t)) bloquants.push(`Il manque le mot « ${m.mot} ».`);
  const mini = mots.length > 1 ? 15 : 6;
  if (motsDe(t).length < mini) bloquants.push(`Un peu court : au moins ${mini} mots, pour que le sens se voie.`);
  if (mots.some((m) => m.phrases.some((p) => recouvrement(t, sansCrochets(p)) > 0.8))) bloquants.push("C'est presque la phrase d'exemple : invente la tienne, sur ta vie ou ton travail.");
  else if (dejaEcrites.some((p) => recouvrement(t, p) > 0.9)) bloquants.push("Tu as déjà écrit cette phrase : change de situation.");
  if (t && !/^[«"“\s—-]*[\p{Lu}\d]/u.test(t)) conseils.push("Commence par une majuscule.");
  if (t && !/[.!?…»"”]$/.test(t)) conseils.push("Termine par un point.");
  return { ok: bloquants.length === 0, bloquants, conseils };
}

/** Message à coller dans ChatGPT ou Claude pour un avis extérieur (rien n'est envoyé par l'app). */
export function demandeAvis(mots: Mot[], texte: string): string {
  return `Je suis francophone et j'enrichis mon vocabulaire. Juge l'emploi de ${mots.map((m) => `« ${m.mot} » (${m.definition})`).join(", ")} dans mon texte :\n\n« ${texte.trim()} »\n\nRéponds en 4 lignes : 1) le sens est-il juste ? 2) la construction est-elle correcte ? 3) est-ce naturel ? 4) une version améliorée, en gardant mon idée. Sois franc.`;
}
