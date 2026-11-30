# Rayan's Échecs Vision

Application Windows (Tauri + React + TypeScript) pour entraîner sa « vision » aux échecs, sans promettre plus que
la recherche.

## Ce qu'elle contient

- **Séance du jour** (~10 min) en trois étapes qui s'adaptent au niveau (2 réussites de suite → plus dur,
  1 échec → plus facile).
- **Mémoire de position** : une vraie position s'affiche quelques secondes, puis on la replace sur un échiquier vide.
- **Vision sans échiquier** : la position n'est donnée qu'en texte ; réponses vérifiées par chess.js.
- **Tactiques en révision espacée** : mats en 1, fourchettes, clouages, pièces en prise, découvertes, qui reviennent
  à J+1, J+3, J+7, J+14… (toutes les positions sont vérifiées automatiquement).
- **Fiches** (prouvé / discuté / mythe), **quiz vrai ou faux** et page **Progrès**.
- **Réglages** : sons, coordonnées au bord de l'échiquier, heure de début du jour, export JSON.

## Développer

```
npm install
npm run dev:ui     # interface seule dans le navigateur
npm run dev        # application Tauri
npm test           # vérification des types + tests
```

- `src/core/` : la logique sans interface (testée) ; `src/exercices.tsx` et `src/views/` : l'interface.
- Données : `%APPDATA%\fr.rayan.echecs-vision\echecs-vision.json`, avec copie de secours et copie par jour.
- Licence : GPL-3.0-or-later (chessground, pièces « cburnett ») ; chess.js est sous licence BSD-2.
