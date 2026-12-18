// Les apps disponibles sur l'iPhone. `files` : fichiers synchronisés (nom de fichier dans le dépôt, sans .json).
export type Groupe = "quotidien" | "foi" | "apprendre" | "bienetre" | "echecs" | "outils";

/** Sections de l'accueil, dans l'ordre (les mêmes que dans Rayan's Launcher, launcher/src/groupes.ts). */
export const GROUPES: { id: Groupe; nom: string }[] = [
  { id: "quotidien", nom: "Au quotidien" },
  { id: "foi", nom: "Foi" },
  { id: "apprendre", nom: "Apprendre" },
  { id: "bienetre", nom: "Bien-être" },
  { id: "echecs", nom: "Échecs" },
  { id: "outils", nom: "PC et outils" },
];

export interface MobileApp {
  id: string;
  groupe: Groupe;
  name: string;
  tagline: string;
  icon: string;
  color: string;
  files: string[];
}

export const APPS: MobileApp[] = [
  { id: "aujourdhui", groupe: "quotidien", name: "Aujourd'hui", tagline: "Ma journée, cours, échéances", icon: "☀", color: "#E3A33B", files: ["routine", "fac", "objectifs", "bilan", "sport"] },
  { id: "revision", groupe: "apprendre", name: "Révision", tagline: "Cartes et fiches de cours", icon: "▣", color: "#5B8DEF", files: ["revision"] },
  { id: "hifz", groupe: "foi", name: "Hifz", tagline: "Mémorisation du Coran", icon: "☾", color: "#D9B25F", files: ["hifz"] },
  { id: "priere", groupe: "foi", name: "Prière", tagline: "Horaires du jour", icon: "◷", color: "#4FC08D", files: ["priere"] },
  { id: "chrono", groupe: "quotidien", name: "Chrono", tagline: "Pomodoro et temps passé", icon: "◔", color: "#E8594F", files: ["chrono"] },
  { id: "ouvertures", groupe: "echecs", name: "Ouvertures", tagline: "Positions d'échecs à rejouer", icon: "♞", color: "#9B7BEA", files: ["ouvertures", "ouvertures-donnees"] },
  { id: "telecommande", groupe: "outils", name: "Télécommande", tagline: "Piloter le PC, fichiers", icon: "⌘", color: "#3D8BFD", files: [] },
  { id: "demain", groupe: "quotidien", name: "Demain", tagline: "Heure de réveil, Fajr", icon: "☼", color: "#F08A4B", files: [] },
  { id: "actu", groupe: "quotidien", name: "Ton monde", tagline: "L'actu du monde ce matin", icon: "◍", color: "#4A9FD8", files: ["actu"] },
  { id: "arene", groupe: "outils", name: "Arène", tagline: "Bourse en argent fictif", icon: "◈", color: "#E3A33B", files: [] },
  { id: "courses", groupe: "quotidien", name: "Courses", tagline: "Liste par rayon", icon: "✓", color: "#3BA776", files: ["courses"] },
  { id: "memoire", groupe: "apprendre", name: "Mémoire", tagline: "Palais, jeux, séance du jour", icon: "🏛", color: "#8B7CF6", files: ["memoire"] },
  { id: "adhkar", groupe: "foi", name: "Adhkar", tagline: "Matin, soir, avant de dormir", icon: "☪", color: "#2B8C78", files: ["adhkar", "priere"] },
  { id: "sommeil", groupe: "bienetre", name: "Sommeil", tagline: "Coucher selon Fajr, journal", icon: "☾", color: "#7C8CF8", files: ["sommeil", "priere"] },
  { id: "focus", groupe: "apprendre", name: "Focus", tagline: "Attention, travail profond", icon: "◎", color: "#3FB7D9", files: ["focus"] },
  { id: "calcul", groupe: "apprendre", name: "Calcul mental", tagline: "Astuces, entraînement, défis", icon: "∑", color: "#F2994A", files: ["calcul"] },
  { id: "calme", groupe: "bienetre", name: "Calme", tagline: "Respirer, souffler, nommer", icon: "≈", color: "#5FB3A8", files: ["calme"] },
  { id: "langues", groupe: "apprendre", name: "Langues", tagline: "Chinois et arabe, 10 min par jour", icon: "文", color: "#E0665A", files: ["langues"] },
  { id: "mots", groupe: "apprendre", name: "Mots", tagline: "Un mot par jour, à savoir employer", icon: "❝", color: "#D4679A", files: ["mots"] },
  { id: "lecture", groupe: "apprendre", name: "Lecture", tagline: "Lire mieux, comprendre autant", icon: "❡", color: "#3FBF9F", files: ["lecture"] },
  { id: "culture", groupe: "apprendre", name: "Culture", tagline: "Quiz du jour, culture et actu", icon: "✦", color: "#C9A227", files: ["culture"] },
  { id: "echecs-vision", groupe: "echecs", name: "Échecs Vision", tagline: "Voir l'échiquier de tête", icon: "♞", color: "#8E7CC3", files: ["echecs-vision"] },
  { id: "memo", groupe: "quotidien", name: "Mémo", tagline: "Idées et notes rapides", icon: "✎", color: "#C77DDB", files: ["memos"] },
  { id: "manga", groupe: "quotidien", name: "Manga", tagline: "Mes séries, lecture hors ligne", icon: "▥", color: "#C8704F", files: ["manga"] },
  { id: "papiers", groupe: "outils", name: "Papiers", tagline: "Documents retrouvables", icon: "▤", color: "#7A8BA6", files: [] },
  { id: "recettes", groupe: "quotidien", name: "Recettes", tagline: "Plan du jour, courses", icon: "✿", color: "#F472B6", files: [] },
  { id: "favoris", groupe: "outils", name: "Favoris", tagline: "Vidéos à analyser", icon: "★", color: "#C95B7F", files: [] },
  { id: "bonnes-affaires", groupe: "outils", name: "Bonnes affaires", tagline: "Occasions sous leur prix", icon: "€", color: "#2E9E6A", files: [] },
  { id: "montre", groupe: "bienetre", name: "Montre", tagline: "Eau, séances, humeur, pas", icon: "⌚", color: "#26A69A", files: [] },
];
