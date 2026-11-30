# Rayan's Adhkar

Application Windows (Tauri + React + TypeScript), aussi dans Rayan's Mobile (tuile « Adhkar »), pour réciter les
adhkar du matin, du soir, avant de dormir et des autres moments de la journée.

## Ce qu'elle contient

- **Matin, Soir, Avant de dormir** : un dhikr à la fois, texte arabe avec voyelles (police Amiri Quran), phonétique,
  sens en français, nombre de fois, vertu, référence du hadith, étiquette « authentique » ou « discuté » et page de la
  Citadelle du musulman. Gros compteur (clic, Espace ou Entrée) qui passe tout seul au suivant.
- **Ordre** : du moins répété au plus répété (1, 3, 4, 7… 100). À nombre égal, l'ordre est tiré au hasard à chaque
  nouvelle lecture (une par jour, ou « Relire »), et ne change pas en cours de route : on reprend là où on s'est arrêté.
- **Ouverture sur le bon moment** : matin après Fajr, soir après 'Asr, coucher après Isha, avec les heures du jour
  (lieu et méthode repris de Rayan's Prière, sinon ville au choix).
- **Autres moments** (19) : réveil, habits, toilettes, ablutions, maison, mosquée, adhan, après la prière, repas,
  voyage, nuit, angoisse, colère, malade, péché, pluie, éternuement, fin d'assemblée, istikhara.
- **Tasbih** : 8 formules, compteur avec objectif (33 ou 100) et total du jour.
- **Progrès** : séries du matin, du soir et du coucher, meilleure série, calendrier des 6 dernières semaines.
- **Rappels** : ceux de Rayan's Aujourd'hui (après Fajr, entre 'Asr et Maghrib). Aujourd'hui lit `adhkar.json` et coche
  tout seul la case du jour quand le matin ou le soir est fini ici.

## Textes

`src/core/donnees.ts` : 128 adhkar en 22 catégories, d'après « La Citadelle du musulman » (Hisn al-Muslim), vérifiés
avec les recueils de hadith et le Mushaf (lecture de Hafs). Les textes jugés faibles sont écartés (liste en fin de
fichier) ; ceux dont l'authenticité est débattue sont marqués « discute ». Le sens en français est reformulé.

## Développer

```
npm install
npm run dev:ui     # interface seule dans le navigateur (données dans localStorage), port 1444
npm run dev        # application Tauri
npm test           # vérification des types + tests (données, ordre, compteur, suivi, fusion, moment du jour)
```

Données : `%APPDATA%\fr.rayan.adhkar\adhkar.json`, avec `adhkar.bak.json` et une copie par jour (14 jours).
Police : Amiri Quran (SIL Open Font License 1.1, `public/fonts/OFL.txt`).
