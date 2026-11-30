import type { ReactNode } from "react";

// Emojis des contenus (fiches, exercices, thèmes) → pictogramme dessiné (public/pictos/<nom>.png, blanc sur
// transparent, coloré comme le texte). Un symbole sans dessin (+, ×, %…) reste affiché tel quel.
const PICTOS: Record<string, string> = {  "🎯": "cible",  "⏳": "sablier",  "🌙": "lune",  "💡": "ampoule",  "🔥": "flamme",  "🏛": "palais",  "📝": "prevu",  "🎮": "jeux",  "🔗": "sources",  "📚": "fiches",  "📈": "progres",  "📱": "telecommande",  "🃏": "revision",  "🚀": "launcher",  "🌍": "globe",  "🧠": "cerveau",  "✍": "ecrire",  "📅": "calendrier",  "🎨": "palette",  "🎵": "note",  "💯": "chiffres",  "🔢": "chiffres",  "🔍": "loupe",  "🙂": "visage",  "🙈": "honte",  "🍋": "citron",  "🔑": "cle",  "🔁": "repeter",  "🟦": "blocs",  "⏮": "retour",  "☕": "tasse",  "🧰": "atelier" };

const nomPicto = (e: string | undefined) => (e ? PICTOS[e.replace(/️/g, "")] : undefined);

/** L'icône d'un contenu : le pictogramme s'il existe, sinon le symbole. */
export function Ic({ e }: { e: string | undefined }) {
  const n = nomPicto(e);
  return n ? <i className="picto" aria-hidden="true" style={{ ["--img" as string]: `url(pictos/${n}.png)` }} /> : <>{e}</>;
}

/** Un texte qui commence par un emoji (« 🧠 Mémoire ») : l'emoji devient un pictogramme. */
export function AvecIc({ t }: { t: string }): ReactNode {
  const i = t.indexOf(" ");
  const tete = i > 0 ? t.slice(0, i) : "";
  return nomPicto(tete) ? <><Ic e={tete} />{t.slice(i)}</> : t;
}
