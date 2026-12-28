# Sakura Clash

Jeu de combat en arène libre pour Roblox (« battlegrounds »), dans l'esprit d'Anime Battle Arena, avec des personnages inventés.
Six combattants par manche de 3 minutes ; des robots prennent les places vides.

## La Couronne des saisons

Le premier K.O. donne la couronne. Le roi impose sa saison à toute l'arène : été de braises, orages, hiver ou nuit d'éclipse.
La saison frappe le sol par zones, annoncées 1,5 s avant ; seul le roi est épargné. Un K.O. rapporte 1 point ; battre le roi en rapporte 2 et prend sa couronne.

## Jouer dans Studio

Ouvrir `SakuraClash.rbxlx` dans Roblox Studio, puis F5. Un nouveau joueur commence par le dojo (six gestes à apprendre).

| Geste | Clavier | Manette |
| --- | --- | --- |
| Frapper (5 coups ; saut + coup au 3e, 4e ou 5e = soulève, écrase, envoie en l'air) | clic gauche | X |
| Garder (au dernier moment : parade) | F | LT |
| Esquiver, ou se dégager quand on est sonné | A (Q en QWERTY) | B |
| Techniques 1 à 3, ultime | 1 2 3 4 | Y RB LB RT |
| Éveil, quand la jauge dorée est pleine | G | haut |
| Verrouiller une cible | R | clic stick droit |
| Changer de combattant | N | bas |

L'Éveil transforme le combattant : une courte scène où il est intouchable, une nouvelle forme et de nouvelles techniques (Homura pour l'instant).
Le bouton FR / EN du menu change la langue.

Sur téléphone, tout passe par des boutons autour du bouton de saut.

## Combattants

- **Homura** (feu) et **Shiden** (foudre) : gratuits.
- **Setsu** (glace) : 400 éclats. **Kage** (ombre) : 800 éclats. Au dojo, on peut les essayer avant de les acheter.

Les éclats se gagnent en jouant. Rien ne se paie en argent réel.

## Modifier

- `src/shared/Config.luau` : tous les réglages (dégâts, durées, prix).
- `src/server` : règles du combat, robots, manches, sauvegarde, carte. Le serveur décide de chaque coup.
- `src/client` : commandes, animations, effets, interface, sons.
- `recharger.ps1` : refabrique la place et rouvre Studio. Avec `-Essais`, ajoute la prise d'essai du dossier `essais/`, à ne jamais publier.

L'état des tests et les défauts connus sont dans `REPRISE.md`.
