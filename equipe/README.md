# Rayan's Équipe

Une équipe d'agents Claude pour tous les projets, et la page où tu valides leur travail. Le chef (la session
Claude Code) découpe le travail et le donne aux agents à rôle du projet (interface, gameplay, artiste…).
Ils travaillent sur des branches locales et des copies de test, puis déposent des **propositions**.
**Rien n'arrive dans le projet partagé tant que tu n'as pas cliqué sur Approuver.**

Outil local (Python, sans dépendance). Les propositions restent sur le PC, dans `Documents\Rayan's Équipe`.

**L'ouvrir** : menu Démarrer → **Rayans Equipe** (icône violette). Elle s'ouvre dans sa propre fenêtre et
s'arrête quand on la ferme. Pour créer ou recréer le raccourci : `python installer.py` (`--retirer` pour l'enlever).

## S'en servir

Dans Claude Code, dans le dossier d'un projet :
- `/equipe <demande>` : le chef répartit la demande entre les agents, qui déposent leurs propositions.
- `/equipe nuit` : travail autonome (à lancer le soir, ou par une tâche planifiée).
- `/equipe appliquer` : applique ce que tu as approuvé, et transforme tes refus en leçons pour les agents.
- `/equipe installer` : équipe un nouveau projet (rôles, règles, leçons).

La page : `python equipe.py page`, puis http://127.0.0.1:8766. Onglets À valider, Changements demandés,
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
python equipe.py page [--sans-navigateur]
```
Réglage : `EQUIPE_DOSSIER` pour un autre dossier que `Documents\Rayan's Équipe`.

## Tests

```
python -m unittest discover -s tests
```
