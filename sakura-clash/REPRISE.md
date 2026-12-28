# Sakura Clash : note de reprise (28/12/2026)

## But
Jeu Roblox complet, professionnel et esthétique, de type « battlegrounds » (arène de combat libre) dans l'esprit d'ABA (Anime Battle Arena). Claude gère tout. Personnages inventés, car ceux d'ABA appartiennent à leurs ayants droit. Règle retenue de la vidéo de référence : les premières minutes doivent être très faciles (dojo, adversaires doux pour débutants).

## Décisions prises
- Manches de 180 s + 10 s de résultats, robots jusqu'à 6 combattants, dojo séparé avec tutoriel en 6 étapes, monnaie « éclats ».
- 4 combattants : Homura (feu) et Shiden (foudre, katana) gratuits, Setsu (glace) 400, Kage (ombre) 800. 3 techniques + 1 ultime chacun ; l'ultime ne marche que pendant l'Éveil (100 d'énergie).
- Le client prédit le geste, le serveur valide tout (touches, temps de recharge, vitesse, compensation du délai limitée à environ 120 ms).
- Animations calculées en code (`Clips.luau`, `Animate.luau`), aucune animation envoyée sur Roblox.
- Avis de Codex déjà demandé : accord sur la priorité au coup de base, au serveur qui commande et au dojo ; désaccord sur le retrait de l'Éveil, de la monnaie et de deux combattants, gardés car un jeu complet est demandé.

## Fichiers
- `src/shared` : `Config` (tous les réglages), `Lang` (FR/EN), `Rig` (personnages).
- `src/server` : `Main.server`, `Combat`, `Skills`, `Bots`, `Data`, `Map`.
- `src/client` : `Main.client`, `Animate`, `Clips`, `Fx`, `Hud`, `Menu`, `Sfx`, `Ui`.
- `build.sh` construit `SakuraClash.rbxlx`. `recharger.ps1` ferme seulement le Studio SakuraClash, reconstruit et rouvre (environ 15 s ; l'identifiant du Studio change, refaire `list_roblox_studios`).

## Point du 28/12, deuxième séance
- Corrigé et revu à l'écran : lumière du menu, titre lisible.
- Corrigé dans le code, PAS encore revu à l'écran : texte « à droite », panneau du tutoriel remonté, taille des noms limitée, flèche sur le mannequin visé, combattant devant la caméra rendu transparent, Éclair Tranchant arrêté juste derrière la cible, tatamis plus clairs, jauge d'Éveil rechargée aux étapes 5 et 6, visage par défaut effacé.
- Essais automatiques (`essais/combat.luau`) : 25 sur 26 conformes. Techniques et ultimes des quatre combattants, contre, garde, garde de dos, parade, garde brisée, quatre coups, uppercut puis coup aérien, dégagement, esquive. L'essai du K.O. était faussé par la régénération de la cible : corrigé, à relancer.
- Lancer les essais : `recharger.ps1 -Essais`, démarrer le test, puis côté serveur `game.ServerStorage.Essai:Invoke(game.ServerStorage.EssaiCombat.Source)`.
- Clics de l'outil : les coordonnées sont celles d'AbsolutePosition (sans les 58 px du haut), pas celles de la capture. À confirmer.
- Studio a planté (erreur interne « RSL - panic ») à l'entrée du joueur dans le dojo, mémoire du PC presque pleine, deux Studio ouverts. Un seul Studio à la fois. Si le plantage revient avec de la mémoire libre, chercher du côté de l'apparition du personnage.

## Vérifié en jeu
- Menu, arène, robots qui se battent, classement, chrono, aucune erreur de script.
- Enchaînement de 4 coups (14 dégâts), compteur, énergie, esquive (tutoriel passé de l'étape 2 à 3).
- Pilier Ardent (Homura 3) et Éclair Tranchant (Shiden 1 : le mannequin perd de la vie, l'énergie monte, recharge affichée).
- La pose de garde et son bouclier s'affichent. Bloquer un vrai coup n'est PAS vérifié.
- Environ 60 images/s dans le dojo.

## Défauts vus, à corriger
1. Tutoriel étape 3 : le texte dit « à gauche », mais le mannequin « J'attaque » est à DROITE.
2. Le panneau du tutoriel frôle ou couvre le nom « Frappe-moi ».
3. De très près, les noms et barres de vie des mannequins deviennent énormes : les limiter en taille.
4. Après une technique qui traverse la cible, la caméra regarde de face et les mannequins cachent le combattant.
5. Les tatamis paraissent brun foncé.
6. L'épée en course et au repos n'a pas été bien regardée.
7. Lumière du menu baissée à 0,45, pas revue depuis.
8. Avertissements d'images (`203785492 Asset type does not match`, `No asset content representation found`), origine inconnue, les textures s'affichent quand même.

## Pas encore testé
Manette ; plusieurs vrais joueurs ; délai réseau ; vraie sauvegarde (en Studio elle reste en mémoire) ; sons jugés à l'oreille ; vrai téléphone (seulement simulé).

## Pièges
- `execute_luau` remet la caméra à zéro : faire les changements de zone dans `task.delay`.
- Déplacer le personnage par `CFrame` côté client n'a pas marché en test (cause non vérifiée, peut-être l'anti-triche) : le placer côté serveur ou marcher au clavier.
- Clavier AZERTY : dans l'outil, envoyer `Q` pour l'esquive affichée « A ».
- Commandes et bindings hors de PlayerGui, sinon elles meurent à la réapparition.

## Reste à faire
1. Corriger et tester les listes ci-dessus, y compris une manche entière et l'écran de téléphone.
2. README court du jeu, une ligne dans le `README.md` principal.
3. Commit des seuls fichiers du jeu, envoi sur `studio` puis `main`. Rien n'est encore enregistré dans git.
4. Images ou petit film à montrer, puis bilan honnête et reframe complet.
5. Mise en ligne sur Roblox : seulement avec l'accord du propriétaire.

## Reframe : définitions déjà vérifiées
- Hitbox, hitstun, active, recovery, juggle : https://en.wiktionary.org/wiki/Appendix:Glossary_of_fighting_games
- Server authority, prédiction, rollback : https://create.roblox.com/docs/projects/server-authority.md
- M1, uppercut, downslam, block, dash, ultimate : https://games.gg/roblox/guides/the-strongest-battlegrounds-combat-guide/
- Game feel : https://en.wikipedia.org/wiki/Game_feel
- Lag compensation : https://en.wikipedia.org/wiki/Netcode
- Difficulté dynamique : https://en.wikipedia.org/wiki/Dynamic_game_difficulty_balancing
- Onboarding : https://create.roblox.com/docs/production/game-design/onboarding.md
- Core loop : https://create.roblox.com/docs/production/game-design/core-loops
- Platform fighter : https://en.wikipedia.org/wiki/Platform_fighter
- Non confirmés, ne pas citer : startup, okizeme, hitstop, burst, juice, knockback.

## Demande ajoutée le 28/12 : bande-annonce et teaser (à faire APRÈS les tests et le push du jeu)
Trois films distincts, montés avec de vraies images du jeu, jamais publiés sans accord :
1. Teaser, 10 à 15 s : silhouettes, un seul coup montré en entier, titre, coupe nette. Donner envie sans tout montrer.
2. Bande-annonce de jeu, 35 à 45 s, 16:9 : ouverture à froid sur un coup, genre compris tout de suite, accroche avant 10 s, un moment par combattant, montée, silence, ultime, titre, « Joue maintenant ».
3. Vidéo de jeu pour l'accueil Roblox, 20 à 30 s : jeu réel seulement, ni texte publicitaire, ni voix, ni paroles, ni mise en scène (règles : https://devforum.roblox.com/t/4842601).
- Ne montrer que ce qui existe et marche. Ne pas laisser croire que les robots sont de vrais joueurs.
- Musique : vérifier le droit de l'utiliser hors de Roblox, sinon en composer une. Tout téléchargement est à demander.
- Capturer en 16:9 net : la vue de Studio était en 1633x545.

## Point du 28/12, troisième séance

Vérifié en jeu, dans Studio, un seul joueur :
- essai automatique du K.O. : conforme (l'échec d'avant venait de l'essai) ;
- tutoriel joué en entier au clavier, étapes 1 à 6, puis 150 éclats et arrivée dans l'arène ;
- verrouillage, K.O. (+25 éclats), mort et réapparition (K.O. gardés), fin de manche, classement, manche suivante, retour au menu ;
- achat de Setsu puis de Kage : 1250 éclats, puis 50.
- Pas d'erreur de script ; seulement les avertissements d'images déjà connus. L'entrée au dojo n'a pas replanté après le redémarrage du PC.

Retouches écrites mais PAS encore vues en jeu : flèche du mannequin plus basse et visible de plus loin (Hud), annonces de K.O. cachées hors de l'arène (Hud), feuillage qui s'efface contre la caméra (Main.client).
Reste à tester : ces trois retouches, écran de téléphone, sons, manette, plusieurs joueurs, délai réseau, vraie sauvegarde.
Studio : jamais deux ouverts à la fois ; la session « Trailer et teaser du jeu de lumières » filme dans jeu.rbxlx et prévient quand elle a fini.

## Point du 28/12, quatrième séance : la Couronne des saisons
Demande de Rayan : une idée originale, amusante, inspirée d'UN animé, avec des personnages inventés, sans bug. Il veut que le travail continue sans s'arrêter.
- Idée retenue (Codex d'accord) : premier K.O. = la couronne ; le roi impose SA saison à toute l'arène ; des zones annoncées 1,5 s au sol frappent tout le monde sauf lui ; battre le roi vaut 2 points et change le monde. Désaccord avec Codex : il voulait 1 point par 15 s de règne et aucun avantage au roi ; gardé plus simple, et le roi est épargné par ses propres zones.
- Animé repère : Demon Slayer, seulement pour l'encre et l'estampe. Ne rien prendre de ses personnages, costumes, techniques, musiques.
- Recherche du 28/12 : aucun jeu trouvé où l'arène dépend du porteur d'une couronne. Dire « pas trouvé ailleurs », jamais « jamais fait ». Proches : couronne du mieux classé, cartes saisonnières et pluie au hasard dans The Strongest Battlegrounds.
- Lancé et vérifié en Studio : `src/server/Seasons.luau`, `src/client/World.luau`, et les retouches de Config, Combat, Bots, Main, Map, Fx, Hud, Menu.
- Essais à lancer : `game.ServerStorage.Essai:Invoke(game.ServerStorage.EssaiSaisons.Source)`, puis `EssaiCombat`.
- Résultats : saisons 16/16, combat 26/26, aucune erreur de script. Vus en jeu : les quatre saisons, passage de couronne entre robots et vers le joueur, Éveil et ultime avec les vraies touches, fin de manche aux points, dojo, menu ordinateur et téléphone simulé.
- Fluidité dans l'arène : 60 images par seconde, image la plus lente 20 ms, 389 appels de dessin.
- Piège : un `BillboardGui` posé dans PlayerGui avec `AlwaysOnTop = true` ne s'affichait pas ; il faut l'enlever et l'avancer avec `StudsOffset`.
- Films : `films/TRAITEMENT.md`, chronologies et `films/son.py` prêts pour le teaser et la bande-annonce ; plateau de tournage dans `essais/Plans.luau` (`workspace:SetAttribute("Plan", "coup")` ; un éclair blanc marque le début du plan ; l'enregistreur s'arrête à 30 s ; `films/decoupe.py` coupe la prise).

## Point du 28/12, cinquième séance : jeu et films finis (LIRE D'ABORD CE POINT)

### Fait
- Trois films finis et montrés à Rayan : teaser 12 s, bande-annonce 40,8 s, vidéo d'accueil 21,6 s (`films/TRAITEMENT.md` dit comment les refaire ; les mp4 restent sur le PC, hors de GitHub).
- Corrigé et vérifié en jeu : dalles qui clignotaient ; soleil noir gris ; piliers de feu, lanternes, pavillon, glace et poteaux de portique qui bouchaient la vue ; Poing Comète qui dépassait sa cible ; caméra qui tournait autour de la cible verrouillée ; verrouillage qui passe à l'adversaire suivant après un K.O.
- Version finale : `EssaiSaisons` 16/16, `EssaiCombat` 26/26, aucune erreur de script (seul l'avertissement d'image 203785492).

### Pas testé
Manette, vrai téléphone, plusieurs vrais joueurs, délai réseau, vraie sauvegarde (demande un jeu publié), sons jugés à l'oreille, équilibre entre combattants par de vrais joueurs.

### Défauts connus
- En mêlée serrée, les noms et les dégâts se superposent au-dessus des têtes.
- La vidéo d'accueil ne montre qu'Homura.

### Ensuite
Publier en privé depuis Studio (Rayan seulement), essayer avec des amis, puis régler dégâts et prix d'après leurs retours.

### Mode d'emploi du tournage
- Avant Play, en Edit : `SetDeviceAsync("hd_1080")` (téléphone : `"iphone_13"`). `video_capture` côté Client s'arrête à 30 s ; fichiers dans `tmp-capture-storage\mcp` du dossier local de Roblox.
- Plans : `workspace:SetAttribute("Plan", nom)` côté serveur, éclair blanc au départ, interface retirée tant que Plan est rempli. Pas plus de 3 plans longs par prise. `films/decoupe.py prise.mp4 plan:durée …`.
- Le clic simulé n'atteint pas le combat : dans l'essai seulement, ajouter côté Client un `InputBinding` de touche J dans `ReplicatedStorage.Combat.Frappe`. Entrer en jeu par `Net.Ask:FireServer("play","Homura","arena")` dans un `task.delay`.
- Le nom du compte ne doit pas paraître : côté serveur, mettre l'attribut `Label` du combattant du joueur à « Toi ».
- Filmer `kage2` avant `setsu2` (le mur de glace reste).
- `qa_video.py` signale à tort des coupes en trop sur la bande-annonce (il prend les impacts pour des coupes) ; `monter.py` contrôle les vraies coupes.

## Point du 28/12, sixième séance : combos et transformations à la manière d'Anime Battle Arena (ABA)
Demande de Rayan : combos fluides, trouvables après quelques essais, au plus près d'ABA ; personnages refaits, au niveau professionnel ; vraie transformation avec de beaux effets. Mécaniques reprises, jamais les personnages, noms, animations ou effets d'ABA.

### Observé dans ABA (wiki et vidéos)
- Coups de base : 5. La touche saut, pressée après 1, 2, 3 ou 4 coups, choisit la suite : envoyer en l'air, rabattre au sol, éjecter ou soulever. Après 3 coups + saut, le rabat n'éjecte pas : c'est la base des combos.
- Recette : coups de base + technique qui relance + coups de base + technique qui relance + technique de fin. Chaque technique est étiquetée « départ », « relance » ou « fin ».
- Un combo regardé image par image : environ 8 s, 17 touches, un coup de base toutes les 0,34 s environ.
- Transformation : touche G, 3 à 6 s, joueur intouchable ; gros plan, fond uni, silhouette noire, nouvelle coiffure et nouveau visage, retour au jeu ; quatre nouvelles techniques et une musique.

### Causes trouvées dans notre jeu
- `Main.client.luau` : une touche pressée pendant un geste (`ready()` faux) est perdue ; pas de mémoire de touche.
- `Combat.knock` : le 4e coup et le rabat aérien mettent au sol avec 1,6 s d'intouchabilité ; le combo est coupé de force.
- `Combat.skill` : impossible d'annuler la fin d'un coup de base par une technique.
- `Combat.awaken` : mêmes vêtements, mêmes trois techniques ; seulement une colonne, une boule et une aura.
- `Rig.luau` : habits en blocs soudés ; silhouettes trop proches.

### Prévu
1. Combos : mémoire de touche, annulation, cinq coups, quatre suites avec saut, étiquettes départ/relance/fin, limite de combo remplacée par des dégâts dégressifs, essais automatiques des combos.
2. Homura refait et transformé, comme modèle test à montrer à Rayan, avant les trois autres.
3. Les trois autres, puis refaire les films (ils montrent les anciens personnages).

## Point du 28/12, septième séance : le nouvel Homura, sa transformation, l'anglais
Fait et vérifié dans Studio (un seul joueur) :
- Homura refait d'après deux dessins de ChatGPT (forme normale, forme éveillée). Chaîne : dessin -> maillage local TRELLIS.2 -> `modeles/fabrique.sh` (squelette, poids, couleurs, photo) -> `src/client/Modeles` -> `Skin.luau` (maillage à os plié par les poses d'`Animate`, os souples pour cheveux et étoffes). Points du squelette relevés sur le dessin : `modeles/normal.json`, `modeles/eveil.json`.
- Transformation de 3,1 s (`Eveil.luau`) : gros plan, silhouettes à l'encre, colonne de feu, atterrissage, titre. Intouchable pendant la scène. Quatre techniques propres à l'Éveil (Croc du Soleil, Pluie de Comètes, Couronne Ardente, Soleil Levant).
- Français et anglais : bouton FR / EN du menu, choix gardé dans la sauvegarde ; sans choix, la langue de Roblox décide (`Lang.luau`).
- Essais : combat complet et 12 combos conformes, saisons 16 sur 16, 60 images par seconde dans l'arène pleine.

À savoir :
- Les modèles sont construits chez le joueur à partir de données (`EditableMesh`). Dans un jeu publié, Roblox demande une autorisation du compte pour cela ; sinon il faut envoyer les modèles sur le compte Roblox (à demander à Rayan). Sans modèle, l'ancien corps en blocs réapparaît, rien ne casse.
- Prises d'essai en 1080p : `StudioDeviceSimulatorService:SetDeviceAsync("hd_1080")` en Edit avant Play.

Reste : accord de Rayan sur Homura, puis Shiden, Setsu et Kage de la même façon, puis refaire les trois films. Pas testé : manette, vrai téléphone, plusieurs vrais joueurs, délai réseau, son à l'oreille.
