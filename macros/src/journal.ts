// Journal d'une macro : lignes affichées, état lu sur les lignes de contrôle « @etat … », compteurs.
import type { Macro } from "./macros";

export type Statut = "arret" | "compte" | "actif" | "pause";

export type LigneJournal = { n: number; heure: string; texte: string; erreur: boolean };

export type Session = {
  statut: Statut;
  lignes: LigneJournal[];
  compteurs: number[];
  debut: number | null; // horodatage du lancement
};

export const MAX_LIGNES = 400;

export function sessionVide(m: Macro): Session {
  return { statut: "arret", lignes: [], compteurs: m.compteurs.map(() => 0), debut: null };
}

let numero = 0;

function heure(d: Date): string {
  return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** Ajoute une ligne venue de Python. Les lignes « @etat actif|pause » changent l'état sans être affichées. */
export function ajouterLigne(s: Session, m: Macro, texte: string, erreur: boolean, maintenant = new Date()): Session {
  const ctrl = /^@etat (actif|pause)$/.exec(texte.trim());
  if (ctrl) {
    if (s.statut === "arret") return s;
    return { ...s, statut: ctrl[1] as Statut };
  }
  const compteurs = s.compteurs.map((c, i) => (m.compteurs[i]?.motif.test(texte) ? c + 1 : c));
  const lignes = [...s.lignes, { n: ++numero, heure: heure(maintenant), texte, erreur }];
  if (lignes.length > MAX_LIGNES) lignes.splice(0, lignes.length - MAX_LIGNES);
  return { ...s, lignes, compteurs };
}

export function noteSysteme(s: Session, texte: string, erreur = false, maintenant = new Date()): Session {
  const lignes = [...s.lignes, { n: ++numero, heure: heure(maintenant), texte: `— ${texte}`, erreur }];
  if (lignes.length > MAX_LIGNES) lignes.splice(0, lignes.length - MAX_LIGNES);
  return { ...s, lignes };
}

/** Explication simple d'une erreur Python courante (bibliothèque manquante, etc.). */
export function expliquerErreur(texte: string): string | null {
  const mod = /No module named '([\w.]+)'/.exec(texte);
  if (mod) return `Il manque la bibliothèque « ${mod[1]} » : clique sur « Installer les bibliothèques » en haut.`;
  if (/ScreenShotError|XGetImage|BitBlt/i.test(texte)) return "Capture d'écran impossible : l'écran est peut-être verrouillé.";
  return null;
}

export function duree(depuis: number | null, maintenant = Date.now()): string {
  if (depuis === null) return "";
  const s = Math.max(0, Math.floor((maintenant - depuis) / 1000));
  const h = Math.floor(s / 3600);
  const min = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h} h ${String(min).padStart(2, "0")}` : `${min} min ${String(sec).padStart(2, "0")}`;
}
