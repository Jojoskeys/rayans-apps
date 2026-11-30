# Icônes des apps

- `pictos/apps/<app>.png` : le dessin de chaque app (blanc sur transparent, 512 px).
- `pictos/ui/<nom>.png` : les pictos des menus et des titres (128 px), copiés dans `<app>/public/pictos/`.
- `fabriquer.py` : pose le dessin sur un carré arrondi de la couleur de l'app et réécrit toutes ses icônes
  (PNG, ICO, ICNS, logo.svg) à leur taille actuelle. `python icones/fabriquer.py [app…]` (Pillow requis).

Nouvelle app : ajouter son dessin dans `pictos/apps/` et sa couleur dans `COULEURS`, puis lancer le script.
Les dessins viennent d'un générateur d'images (planche unique pour garder un style commun), découpés à la main.
