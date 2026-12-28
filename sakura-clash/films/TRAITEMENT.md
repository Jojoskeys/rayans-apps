# Sakura Clash : traitement des trois films

**Idée** : quatre combattants se partagent un sanctuaire au couchant ; en trois minutes, celui qui débutait devient celui qu'on redoute.
**Message** : « En trois minutes, deviens le combattant que tout le sanctuaire redoute. »
**Vérité** : toutes les images viennent du jeu. Adversaires = robots, dit à l'écran dans la bande-annonce (« Adversaires : robots »). Aucun chiffre sauf « 3 minutes » (`Config.RoundTime = 180`), « 4 combattants » et « 16 techniques » (`Config.Roster`). Aucun faux avis, aucun nombre de joueurs.
**Ce qui n'est pas vrai et ne doit pas être dit** : « en ligne maintenant » (le jeu n'est pas publié), « rejoins des milliers de joueurs ». Appel à l'action provisoire : « Entre dans le sanctuaire ».

## Repères
- Génériques de films de sabre (années 60) : contre-jour, immobilité longue, un seul geste. À prendre : l'attente avant le coup. À laisser : plans, musique.
- Affiches d'estampe : grands aplats, silhouette d'abord. À laisser : tout motif copié.

## Structures envisagées
1. Montage de coups sur la musique : refusé pour le teaser, tout y est montré, rien n'est attendu.
2. **Attente, un seul coup, titre** : choisi pour le teaser, l'arène au couchant donne déjà les silhouettes.
3. Compte à rebours de la manche : essayé, puis remplacé par la couronne, qui est l'idée du jeu.

## Réglages
Horloge : grille musicale à 100 BPM (temps 0,6 s, mesure 2,4 s) · 1920×1080, 30 i/s (la capture de Studio ne donne pas mieux).
Accent : rose sakura `#FFB8D2` = le jeu lui-même (titre et rien d'autre). Texte blanc chaud `#FFF6F2`.
Musique : composée en code (taiko, corde pincée, souffle grave). Celle du jeu vient de la bibliothèque Roblox : droit hors de Roblox non établi, donc non utilisée.

## Teaser, 12 s
| t | Image | À lire | Son | Ne pas |
|---|---|---|---|---|
| 0,0–2,4 | Les quatre silhouettes sur le ponton, soleil derrière, lente avancée | « DEVIENS CELUI QU'ON REDOUTE » | souffle, un taiko à 0 | ouvrir sur un logo |
| 2,4–3,6 | Shiden de profil, main au sabre | qui frappe | taiko | montrer un effet |
| 3,6–4,8 | L'adversaire en face, au loin | la distance | taiko, puis plus rien | |
| 4,8–7,2 | Plan large de côté, personne ne bouge | l'attente | lame à 6,0 puis silence | musique |
| 7,2–8,4 | Éclair Tranchant complet, dans le même plan | le coup | choc le plus fort à 7,2 | couper avant la fin du geste |
| 8,4–11,4 | Titre SAKURA CLASH sur le ciel du jeu, pétales | le nom | gong, corde | |
| 11,4–12,0 | Noir | | queue du son | |

## Bande-annonce, 40,8 s (17 mesures) : quatre rois, quatre mondes
| t | Image | Texte |
|---|---|---|
| 0–2,4 | Homura rate son coup et tombe | |
| 2,4–7,2 | L'arène au couchant | EN TROIS MINUTES, DEVIENS CELUI QU'ON REDOUTE · Adversaires : robots |
| 7,2–9,6 | La couronne tombe | BATS LE ROI, DEVIENS ROI |
| 9,6–28,8 | Chaque roi impose sa saison (4,8 s chacun) | nom, saison, règle |
| 28,8–32,4 | Montée : plans de plus en plus courts | |
| 32,4–33,6 | Silence, l'Éveil d'Homura | |
| 33,6–36,0 | Ultime Soleil Levant | |
| 36,0–40,8 | Titre | SAKURA CLASH · Entre dans le sanctuaire |

Les plans du teaser et de la bande-annonce sont mis en scène dans le jeu (`essais/Plans.luau`) : vraies techniques, vrais effets, positions choisies.

## Accueil Roblox, 21,6 s
Parties jouées au clavier, caméra et interface du joueur, aucun texte ajouté, aucune position arrangée. Seule retouche : le joueur s'appelle « Toi » au lieu du nom du compte. Cinq extraits, deux de la même partie (`vrai4`).
| t | Extrait (prise, début) | Contenu |
|---|---|---|
| 0–3,6 | acc1 : dojo-brut, 3,35 s | dojo : quatre coups, Poing Comète |
| 3,6–7,2 | acc2 : vrai4, 4,3 s | mêlée, un adversaire projeté |
| 7,2–10,8 | acc3 : vrai2, 14,1 s | la saison des orages arrive |
| 10,8–15,6 | acc4 : vrai4, 13,3 s | Pilier Ardent, éclipse, K.O. |
| 15,6–21,6 | acc5 : vrai6, 10,2 s | hiver, Éveil, ultime |

Chaque extrait est ramené en 1920×1080, 30 i/s, sans son, dans `films/prises`.

## Refaire un film
Dans `films/` : `py -3 son.py accueil`, puis `PYTHONUTF8=1 py -3 monter.py accueil` (ou `teaser`, `bande-annonce`). Son ramené à −14 LUFS, crête sous −1 dBTP.

## Avis de Codex (28/12)
Accord et corrigé : la promesse n'était pas montrée (d'où l'ouverture sur une défaite), la mention des robots venait trop tard, le titre du teaser durait trop longtemps. Pas de désaccord. Limite dite : le film ne mesure pas une vraie progression.
