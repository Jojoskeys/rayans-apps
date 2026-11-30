// Les macros affichées dans l'app : textes, réglages et compteurs du journal.
import imagePeche from "./images/peche.webp";
import imageCercles from "./images/cercles.webp";
import imageCalibrage from "./images/calibrage.webp";
import miniPeche from "./images/peche-mini.webp";
import miniCercles from "./images/cercles-mini.webp";
import miniCalibrage from "./images/calibrage-mini.webp";

// Chaque `id` correspond à un script de python/ (voir script_de dans src-tauri/src/scripts.rs).

export type Reglage = {
  nom: string; // devient la variable MACRO_<nom> lue par le script (fonction reglage de commun.py)
  titre: string;
  aide: string;
  defaut: number;
  min: number;
  max: number;
  pas: number;
  unite?: string;
  oui_non?: boolean; // case à cocher : 1 = oui, 0 = non
};

export type Compteur = { titre: string; motif: RegExp };

export type Macro = {
  id: string;
  nom: string;
  image: string; // bannière de la fiche (src/images)
  mini: string; // vignette de l'onglet
  jeu: string;
  resume: string;
  avant: string[]; // à préparer dans le jeu
  etapes: string[]; // ce que fait la macro, dans l'ordre
  conseils: string[]; // si ça rate
  reglages: Reglage[];
  compteurs: Compteur[];
  outil?: boolean; // pas une macro de jeu (calibrage)
};

export const MACROS: Macro[] = [
  {
    id: "peche",
    nom: "Pêche AFK",
    image: imagePeche,
    mini: miniPeche,
    jeu: "Beyond Nen · Roblox",
    resume:
      "Lance la ligne, garde le curseur blanc dans la zone beige pendant tout le combat, puis relance après chaque prise. Tu peux la laisser tourner sans rien toucher.",
    avant: [
      "Roblox en plein écran sur l'écran principal (1920×1080).",
      "La canne à pêche équipée, face à l'eau.",
      "La souris posée sur le jeu (la macro clique là où elle se trouve).",
    ],
    etapes: [
      "Elle clique pour lancer la ligne.",
      "Quand un poisson mord, la barre apparaît : elle maintient ou relâche le clic pour garder le curseur dans le beige.",
      "La prise finie, elle attend la fin de l'animation puis relance.",
      "Si rien ne mord pendant un moment, elle relance la ligne.",
    ],
    conseils: [
      "Le curseur fait des allers-retours autour de la zone : augmente l'anticipation (0,08 à 0,1).",
      "Le curseur sort souvent de la zone par le haut ou le bas : baisse l'anticipation.",
      "Elle relance pendant l'animation du poisson : augmente l'attente après une prise.",
      "Si une barre reste plus de 12 s, elle enregistre des captures dans le dossier debug_peche (bouton « Ouvrir le dossier »).",
    ],
    reglages: [
      { nom: "ANTICIPATION", titre: "Anticipation du curseur", aide: "La macro vise là où sera le curseur dans ce temps.", defaut: 0.06, min: 0, max: 0.2, pas: 0.01, unite: "s" },
      { nom: "ATTENTE_APRES_PRISE", titre: "Attente après une prise", aide: "Le temps de l'animation du poisson avant de relancer.", defaut: 3, min: 1, max: 8, pas: 0.5, unite: "s" },
      { nom: "ATTENTE_TOUCHE_MAX", titre: "Relancer si rien ne mord après", aide: "Au-delà, la ligne est relancée.", defaut: 30, min: 10, max: 120, pas: 5, unite: "s" },
      { nom: "LANCER_AUTO", titre: "Lancer la ligne toute seule", aide: "Décoche pour lancer toi-même (la macro ne fait que la barre).", defaut: 1, min: 0, max: 1, pas: 1, oui_non: true },
    ],
    compteurs: [
      { titre: "Lancers", motif: /^Lancer n°/ },
      { titre: "Poissons", motif: /^Poisson !/ },
      { titre: "Relances à vide", motif: /^Rien n'a mordu/ },
    ],
  },
  {
    id: "cercles",
    nom: "Training Ten (cercles)",
    image: imageCercles,
    mini: miniCercles,
    jeu: "Beyond Nen · Roblox",
    resume:
      "Repère chaque rond bleu à bord blanc, suit l'anneau qui rétrécit vers lui et clique sur le rond au moment où l'anneau le touche.",
    avant: [
      "Roblox en plein écran sur l'écran principal (1920×1080).",
      "L'entraînement Ten commencé, les ronds en train d'apparaître.",
    ],
    etapes: [
      "Elle cherche un rond bleu avec un liseré blanc (l'aura bleue du perso est ignorée).",
      "Elle mesure l'anneau autour et sa vitesse.",
      "Elle prévoit l'instant du contact et clique sur le rond à ce moment-là, une seule fois par rond.",
    ],
    conseils: [
      "Les clics arrivent trop tôt : baisse le contact (0, voire -3).",
      "Les clics arrivent trop tard : augmente le contact (5 ou 6) ou l'avance.",
      "Pour comprendre un raté, coche « Images de chaque clic » : elles vont dans le dossier debug.",
    ],
    reglages: [
      { nom: "CONTACT", titre: "Contact", aide: "Clique quand l'anneau est à cette distance du bord du rond.", defaut: 3, min: -6, max: 12, pas: 1, unite: "px" },
      { nom: "LATENCE", titre: "Avance", aide: "Compense le délai du PC et de Roblox.", defaut: 0.03, min: 0, max: 0.12, pas: 0.01, unite: "s" },
      { nom: "IMAGES_DEBUG", titre: "Images de chaque clic", aide: "Enregistre ce que la macro a vu, pour comprendre un raté.", defaut: 0, min: 0, max: 1, pas: 1, oui_non: true },
    ],
    compteurs: [{ titre: "Clics", motif: /^Appui !/ }],
  },
  {
    id: "calibrer",
    nom: "Calibrage",
    image: imageCalibrage,
    mini: miniCalibrage,
    jeu: "Outil · si l'écran ou le jeu change",
    resume:
      "Donne la position et la couleur du point sous la souris. Sert à régler les macros si l'interface du jeu change ou si l'écran n'est pas en 1920×1080.",
    avant: ["Roblox ouvert sur l'écran à mesurer."],
    etapes: [
      "Survole un point dans le jeu (un coin de la barre, la zone beige, le curseur…).",
      "Appuie sur F8 : la position et la couleur s'affichent ici et sont notées dans calibrage.txt.",
      "Envoie ces valeurs à Claude pour qu'il mette les macros à jour.",
    ],
    conseils: ["Prends plusieurs points pour une même couleur : elle varie un peu avec la lumière du jeu."],
    reglages: [],
    compteurs: [{ titre: "Points notés", motif: /^position=/ }],
    outil: true,
  },
];

/** Valeurs à envoyer au script : seulement celles qui diffèrent de la valeur écrite dans le script. */
export function reglagesAEnvoyer(m: Macro, valeurs: Record<string, number> | undefined): Record<string, string> {
  const r: Record<string, string> = {};
  for (const g of m.reglages) {
    const v = valeurs?.[g.nom];
    if (v === undefined || !Number.isFinite(v) || v === g.defaut) continue;
    const borne = Math.min(g.max, Math.max(g.min, v));
    r[g.nom] = String(Number(borne.toFixed(4)));
  }
  return r;
}

export function formaterValeur(g: Reglage, v: number): string {
  if (g.oui_non) return v ? "Oui" : "Non";
  const decimales = g.pas < 0.1 ? 2 : g.pas < 1 ? 1 : 0;
  return `${v.toFixed(decimales).replace(".", ",")}${g.unite ? " " + g.unite : ""}`;
}
