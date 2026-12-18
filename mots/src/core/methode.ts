// Ce que dit la recherche, et ce que l'app en fait. Seules des pages réellement consultées sont citées.
export interface Point { statut: "ok" | "discute"; texte: string }
export interface Fiche { titre: string; points: Point[]; dansLApp: string; sources: string[] }

export const SOURCES: Record<string, { texte: string; lien: string }> = {
  folse: { texte: "Folse (2006), effet du type d'exercice écrit sur la mémorisation de mots (langue étrangère)", lien: "https://stars.library.ucf.edu/facultybib2000/6135" },
  mallahi: { texte: "Mallahi (2023), textes à trous et écriture comparés (langue étrangère)", lien: "https://doaj.org/article/03544f6a19fe499e9fb6979e1eae8cfa" },
  latimier: { texte: "Méta-analyse de 29 études sur l'espacement des rappels, Educational Psychology Review", lien: "https://link.springer.com/10.1007/s10648-020-09572-8" },
  kim: { texte: "Kim, thèse avec une méta-analyse de 48 expériences sur l'apprentissage espacé de mots", lien: "https://ir.lib.uwo.ca/etd/8600/" },
  beck: { texte: "Beck, McKeown et Kucan, enseignement approfondi du vocabulaire (université de Pittsburgh)", lien: "https://researchsites.pitt.edu/ifl/news/robust-vocab" },
};

export const FICHES: Fiche[] = [
  { titre: "Quels mots apprendre ?", points: [
    { statut: "ok", texte: "Les plus utiles à travailler sont les mots de l'écrit qui servent dans beaucoup de domaines (« corroborer », « inhérent »), plutôt que les mots de tous les jours ou les termes très spécialisés." },
    { statut: "discute", texte: "Aucune liste parfaite n'existe : le choix et l'ordre des mots ont été faits pour l'app." },
  ], dansLApp: "des mots soutenus mais utiles partout, et tes propres mots passent en premier.", sources: ["beck"] },
  { titre: "Se tester plutôt que relire", points: [
    { statut: "ok", texte: "Retrouver un mot de mémoire aide à le retenir, et le nombre de rappels compte beaucoup." },
    { statut: "discute", texte: "Dans l'étude de Folse, trois phrases à trou ont mieux marché qu'une seule phrase écrite. Une autre étude n'a pas trouvé de vraie différence." },
  ], dansLApp: "jamais de réponses à choisir : tu retrouves le mot toi-même, et les phrases à trou viennent avant l'écriture libre.", sources: ["folse", "mallahi"] },
  { titre: "Espacer les révisions", points: [
    { statut: "ok", texte: "Des rappels étalés dans le temps donnent une meilleure mémoire à long terme que les mêmes rappels à la suite." },
    { statut: "discute", texte: "Aucun calendrier précis n'est prouvé meilleur que les autres : 1, 3, 7, 14, 30 puis 60 jours est un choix pratique." },
  ], dansLApp: "chaque mot revient de plus en plus tard. Raté : il revient demain.", sources: ["latimier", "kim"] },
  { titre: "Écrire ses propres phrases", points: [
    { statut: "ok", texte: "Rencontrer et manier un mot dans des situations variées approfondit sa connaissance." },
    { statut: "discute", texte: "Ces études portent surtout sur des élèves ou sur une langue étrangère, peu sur des adultes dans leur propre langue." },
  ], dansLApp: "une phrase à la découverte, deux autres au fil des révisions, et un petit texte avec trois mots chaque semaine.", sources: ["beck", "folse"] },
];
