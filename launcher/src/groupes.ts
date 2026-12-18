// Rangement des applications par section, les mêmes que sur l'iPhone (mobile/src/shared/apps.ts).
import type { AppView } from "./api";

const GROUPES: [nom: string, ids: string[]][] = [
  ["Au quotidien", ["rayans-aujourdhui", "rayans-chrono-app", "rayans-journal", "rayans-recettes"]],
  ["Foi", ["rayans-priere", "rayans-hifz", "rayans-adhkar"]],
  ["Apprendre", ["rayans-mots", "rayans-revision", "rayans-memoire", "rayans-langues", "rayans-culture", "rayans-lecture", "rayans-calcul", "rayans-focus"]],
  ["Bien-être", ["rayans-sommeil", "rayans-calme"]],
  ["Échecs", ["rayans-ouvertures", "rayans-echecs-vision", "analyse-echecs"]],
  ["PC et outils", ["rayans-outils", "rayans-macros", "rayans-rangement", "rayans-sauve", "rayans-telecommande", "rayans-bosse"]],
];

/** Applications regroupées, sans section vide ; une application inconnue va dans « Autres ». L'ordre reçu est gardé. */
export function ranger(apps: AppView[]): { nom: string; apps: AppView[] }[] {
  const connus = new Set(GROUPES.flatMap(([, ids]) => ids));
  return [
    ...GROUPES.map(([nom, ids]) => ({ nom, apps: apps.filter((a) => ids.includes(a.id)) })),
    { nom: "Autres", apps: apps.filter((a) => !connus.has(a.id)) },
  ].filter((g) => g.apps.length > 0);
}
