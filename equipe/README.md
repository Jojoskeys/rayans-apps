# Rayan's Équipe

Une équipe d'agents Claude pour tous les projets, et la page où tu valides leur travail. Le chef (la session
Claude Code) découpe le travail et le donne aux agents à rôle du projet (interface, gameplay, artiste…).
Ils travaillent sur des branches locales et des copies de test, puis déposent des **propositions**.
**Rien n'arrive dans le projet partagé tant que tu n'as pas cliqué sur Approuver.**

Outil local (Python, sans dépendance). Les propositions restent sur le PC, dans `Documents\Rayan's Équipe`.

**L'ouvrir** : menu Démarrer → **Rayans Equipe** (icône violette). Elle s'ouvre dans sa propre fenêtre et
s'arrête quand on la ferme. Pour créer ou recréer le raccourci : `python installer.py` (`--retirer` pour l'enlever).

## La salle de contrôle

La page est une salle de contrôle sombre, avec une barre de gauche (Espace : Accueil, Lead, Équipe, Tâches, Review ;
Studio : Jeux, Pitches, Market, Bibliothèque ; la grille des agents, allumés quand ils travaillent) et un onglet par jeu
en haut.

- **Accueil** : ce qui t'attend (fiches à valider, réponses du Lead), la barre « Demander au Lead », et à droite les
  agents en direct, où en est chaque jeu (version, étape, sprint, bouton pour jouer) et les Studios permis aux agents.
- **Lead** / **Tâches** : tes demandes au Lead (file `demandes.json`), lues par le skill (`equipe.py demandes`).
- **Review** : galerie des propositions (images et vidéos, code et notes), filtres par état.
- **Pitches** : les idées (`type: idee`), avec « en quoi c'est différent » et les chiffres du marché (`marche`).
- **Market** : classements publics Roblox (Tendances, Les plus joués…), avec l'écart de joueurs depuis la dernière lecture.
- **Bibliothèque** : les notes de chaque jeu que lisent les agents (règles, DA, leçons, backlog, vault `docs/`). Les
  fichiers privés (`*.local.*`, « secret ») ne sont jamais montrés.
- **Jeux** : chiffres Roblox du jeu, dernier commit, sprint, étape (cliquable).

Réglages (`reglages.json` dans le dossier de l'équipe) : ton nom, `studios` (off, 1, 2, tous), `pause`, et pour chaque
jeu son `dossier`, `placeId`, `universeId` et son `etape`. Réseau : seules les API publiques de Roblox sont lues
(classements, chiffres du jeu, icônes), par le serveur, avec un cache de 10 min.

## L'équipe en direct

L'onglet par défaut de la page montre en direct les agents Claude qui travaillent : le **directeur** (la
session principale) et chaque **sous-agent** lancé par lui (rôle, icône et couleur, ce qu'il fait à
l'instant, au travail / en attente / terminé, nombre d'actions, durée), avec à droite le fil d'activité
(rafraîchi toutes les 1,5 s), un filtre par projet et « Terminés aujourd'hui » en bas.

Les données viennent de **hooks Claude Code** (`~/.claude/settings.json`) qui lancent `journal_hook.py` à
chaque événement (SessionStart/End, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure,
SubagentStart/Stop, Stop), en arrière-plan (`async`), sans jamais bloquer Claude (toujours code 0).
- **Journal** : `Documents/Rayan's Équipe/activite/AAAA-MM-JJ.jsonl`, une ligne par événement.
- **Rien de sensible** : seulement un résumé court (nom de fichier sans contenu, description de la commande,
  requête de recherche, nom de l'outil MCP) ; les suites ressemblant à une clé ou un mot de passe sont masquées.
- **API** : `/api/activite?depuis=<n>` (événements du jour, incrémental) et `/api/agents` (état calculé).
- **Couper** : retirer de `~/.claude/settings.json` les blocs de hooks dont la commande contient
  `journal_hook.py` (ou supprimer le dossier `activite` pour effacer l'historique). Les hooks ne sont lus
  qu'au démarrage d'une session Claude Code : les sessions déjà ouvertes ne sont pas suivies.
- `EQUIPE_PORT` change le port de la page (8766 par défaut), utile pour tester à côté de l'appli ouverte.

## S'en servir

Dans Claude Code, dans le dossier d'un projet :
- `/equipe <demande>` : le chef répartit la demande entre les agents, qui déposent leurs propositions.
- `/equipe nuit` : travail autonome (à lancer le soir, ou par une tâche planifiée).
- `/equipe appliquer` : applique ce que tu as approuvé, et transforme tes refus en leçons pour les agents.
- `/equipe installer` : équipe un nouveau projet (rôles, règles, leçons).

La page : `python equipe.py page`, puis http://127.0.0.1:8766. Onglets L'équipe en direct, À valider, Changements demandés,
Approuvées, Appliquées, Refusées ; une note par proposition (ce qu'il faut changer, pourquoi tu refuses).

## Où sont les choses

- Le skill `/equipe` : `~/.claude/skills/equipe/SKILL.md` (le même pour tous les projets).
- Dans chaque projet : `.claude/equipe.md` (rôles, règles, travail de nuit, comment appliquer),
  `.claude/agents/<rôle>.md` (un agent par rôle) et un fichier de **leçons** par rôle, qui grossit à chaque
  refus ou remarque : c'est la mémoire de l'équipe.

## Commandes (surtout pour Claude)

```
python equipe.py proposer <fiche.json>
python equipe.py etat [--projet P] [--etat attente|approuvee|refusee|changements|appliquee] [--json]
python equipe.py marquer <projet> <id> <etat> [--note "…"]
python equipe.py demandes [--etat en_file|en_cours|fait|annulee]
python equipe.py demande <id> <etat> [--reponse "…"]
python equipe.py reglage studios|pause|nom
python equipe.py page [--sans-navigateur]
```
Réglage : `EQUIPE_DOSSIER` pour un autre dossier que `Documents\Rayan's Équipe`.

## Tests

```
python -m unittest discover -s tests
```
