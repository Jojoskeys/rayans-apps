# Rayan's Mots

Un mot par jour pour enrichir son vocabulaire français, sur le PC (Tauri) et l'iPhone (tuile « Mots » de Rayan's Mobile).

- **Banque** (`src/core/banque.ts`) : mots soutenus utiles partout, avec définition, nuance, associations, trois phrases,
  une erreur à éviter et une question de contrôle. L'ordre du fichier est l'ordre d'apprentissage. On peut ajouter ses mots.
- **Nouveau mot** : deviner le sens, lire la fiche, deux phrases à trou, une phrase personnelle.
- **Révisions** (`espacement.ts`, `seance.ts`) : 1, 3, 7, 14, 30 puis 60 jours, avec un exercice plus dur à chaque étape
  (trou avec aide, sens, trou, phrase, mot seul, phrase). Raté : retour à demain. Plus de 12 révisions : pas de nouveau mot.
- **Petit texte** : une fois par semaine, trois mots déjà vus à réunir.
- **Phrases** (`phrase.ts`) : l'app vérifie la forme (mot présent, longueur, pas une copie) et le dit ; le sens est jugé
  par Rayan, avec une question, un bon emploi et l'erreur classique. Aucune IA : un bouton copie une demande d'avis.
- **Synchronisation** : fichier `mots`, fusionné par `model.ts` (PC par Rayan's Aujourd'hui, iPhone par Rayan's Mobile).

```bash
npm ci
npm test          # types + règles
npm run dev:ui    # interface seule, http://127.0.0.1:1445
npm run build:windows && npm run smoke -- "src-tauri/target/release/Rayans Mots.exe"
```
