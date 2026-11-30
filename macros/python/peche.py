"""
Macro de peche : barre avec une zone jaune.

Deux modes (choisis celui qui correspond a ton jeu) :
  "relacher" : on maintient le clic, le curseur avance dans la barre,
               et on relache quand il est dans le jaune.
  "suivre"   : maintenir fait bouger le curseur dans un sens, relacher dans l'autre ;
               la macro garde le curseur dans la zone jaune jusqu'a la fin.

F6 = marche/pause, F7 = quitter.
Remplis les reglages ci-dessous avec calibrer.py.
"""
import time

import numpy as np
import pydirectinput

from commun import Interrupteur, reglage, capture, masque_couleur, nouveau_sct

# ===================== REGLAGES =====================
MODE = "suivre"                   # "relacher" ou "suivre" (Beyond Nen = "suivre")

# Rectangle qui contient la barre : (gauche, haut, largeur, hauteur) en pixels ecran.
# Plus large que haut = barre horizontale, sinon verticale.
# Beyond Nen, ecran 1920x1080 : barre de x=580 a 1338, milieu vers y=737.
BARRE = (580, 728, 758, 18)

COULEUR_JAUNE = (213, 177, 103)   # zone beige de Beyond Nen
TOL_JAUNE = 40
COULEUR_CURSEUR = (252, 255, 255) # curseur blanc
TOL_CURSEUR = 35
MIN_PIXELS = 3                    # pixels minimum pour considerer qu'une couleur est vue

# Mode "suivre" : dans quel sens va le curseur quand on maintient le clic ?
SENS_MAINTIEN = "droite"          # "droite", "gauche", "haut" ou "bas"
ANTICIPATION = reglage("ANTICIPATION", 0.06)               # s : la macro vise ou sera le curseur dans 0,06 s (il va vite).
                                  # Si le curseur oscille trop autour de la zone, augmente (0.1).

# Mode "relacher"
MARGE = 0.25                      # 0 = n'importe ou dans le jaune, 0.4 = tout pres du centre
TEMPS_MAX_MAINTIEN = 6.0          # securite : relache au bout de X secondes
PAUSE_ENTRE_LANCERS = 2.5         # attente apres un relachement avant de recommencer
REPETER = True                    # relance automatiquement apres chaque prise

# Lancer automatique (mode AFK)
LANCER_AUTO = reglage("LANCER_AUTO", True)                # clique pour lancer la ligne quand il n'y a pas de barre
ATTENTE_APRES_PRISE = reglage("ATTENTE_APRES_PRISE", 3.0)         # s d'attente apres une prise (animation du poisson) avant de relancer
ATTENTE_TOUCHE_MAX = reglage("ATTENTE_TOUCHE_MAX", 30.0)         # s : si rien ne mord pendant ce temps, on relance
DUREE_CLIC_LANCER = 0.1           # s : duree du clic de lancer

BARRE_LONGUE = 12.0               # s : au-dela, la macro prend une capture pour diagnostic

DEBUG = False                     # True = affiche ce que la macro voit
# ====================================================

pydirectinput.PAUSE = 0
horizontal = BARRE[2] >= BARRE[3]


def positions(masque):
    """Positions (le long de la barre) des pixels detectes."""
    ys, xs = np.nonzero(masque)
    return xs if horizontal else ys


def lire_barre(sct):
    img = capture(sct, BARRE)
    jaune = positions(masque_couleur(img, COULEUR_JAUNE, TOL_JAUNE))
    curseur = positions(masque_couleur(img, COULEUR_CURSEUR, TOL_CURSEUR))
    zone = (int(jaune.min()), int(jaune.max())) if jaune.size >= MIN_PIXELS else None
    pos = float(np.median(curseur)) if curseur.size >= MIN_PIXELS else None
    if DEBUG:
        print(f"zone jaune={zone}  curseur={pos}")
    return zone, pos


def dans_zone(zone, pos):
    debut, fin = zone
    m = (fin - debut) * MARGE
    return debut + m <= pos <= fin - m


def mode_relacher(sct, inter):
    pydirectinput.mouseDown()
    t0 = time.time()
    while inter.actif and not inter.quitter:
        zone, pos = lire_barre(sct)
        if zone and pos is not None and dans_zone(zone, pos):
            break
        if time.time() - t0 > TEMPS_MAX_MAINTIEN:
            print("Temps max atteint, je relache.")
            break
        time.sleep(0.002)
    pydirectinput.mouseUp()
    print("Relache.")
    time.sleep(PAUSE_ENTRE_LANCERS)
    if not REPETER:
        inter.actif = False


def lancer_si_besoin(etat, t):
    """Relance la ligne quand la prise est finie, ou si rien n'a mordu depuis longtemps."""
    vu_barre = etat.get("vu_barre", -1e9)
    lance = etat.get("lance", -1e9)
    if t - vu_barre < ATTENTE_APRES_PRISE:
        return  # la prise vient de finir : on laisse l'animation du poisson se terminer
    if lance > vu_barre and t - lance < ATTENTE_TOUCHE_MAX:
        return  # ligne deja lancee, on attend que ca morde
    if lance > vu_barre:
        print("Rien n'a mordu, je relance.")
    pydirectinput.mouseDown()
    time.sleep(DUREE_CLIC_LANCER)
    pydirectinput.mouseUp()
    etat["lance"] = time.perf_counter()
    etat["nb_lancers"] = etat.get("nb_lancers", 0) + 1
    print(f"Lancer n°{etat['nb_lancers']}")


def mode_suivre(sct, inter, etat):
    zone, pos = lire_barre(sct)
    t = time.perf_counter()
    if zone is not None and pos is None:
        # la barre est la mais le curseur n'est pas vu cet instant : on garde sa derniere position
        avant = etat.get("avant")
        if avant and t - avant[0] < 0.5:
            pos = avant[1]
        else:
            time.sleep(0.005)
            return  # on ne lance surtout pas pendant qu'une barre est affichee
    if zone is None or pos is None:
        # barre absente : on relache
        if etat["appuye"]:
            pydirectinput.mouseUp()
            etat["appuye"] = False
        if LANCER_AUTO:
            lancer_si_besoin(etat, t)
        time.sleep(0.02)
        return
    if t - etat.get("vu_barre", -1e9) > 1.0:
        etat["debut_barre"] = t  # nouvelle barre
        etat["photo"] = 0
        etat["t_photo"] = 0.0
        etat["nb_prises"] = etat.get("nb_prises", 0) + 1
        print(f"Poisson ! Barre n°{etat['nb_prises']}, je garde le curseur dans la zone.")
    etat["vu_barre"] = t
    duree = t - etat["debut_barre"]
    if duree > BARRE_LONGUE and etat["photo"] < 10 and t - etat["t_photo"] > 0.3:
        # la barre dure anormalement longtemps (blocage a 99 % ?) : serie de captures pour comprendre
        import os
        from PIL import Image
        os.makedirs("debug_peche", exist_ok=True)
        img = sct.grab({"left": 540, "top": 640, "width": 840, "height": 200})
        etat["photo"] += 1
        nom = f"debug_peche/blocage_{time.strftime('%H%M%S')}_{etat['photo']:02d}.png"
        Image.frombytes("RGB", img.size, img.rgb).save(nom)
        print(f"Barre depuis {duree:.0f}s : {nom} zone={zone} curseur={pos:.0f} appuye={etat['appuye']}")
        etat["t_photo"] = time.perf_counter()
    vitesse = 0.0
    if etat.get("avant") and 0 < t - etat["avant"][0] < 0.1:
        vitesse = (pos - etat["avant"][1]) / (t - etat["avant"][0])
    etat["avant"] = (t, pos)
    prevu = pos + vitesse * ANTICIPATION  # ou sera le curseur bientot
    centre = (zone[0] + zone[1]) / 2
    vers_plus = SENS_MAINTIEN in ("droite", "bas")  # maintenir augmente la position
    doit_appuyer = prevu < centre if vers_plus else prevu > centre
    if doit_appuyer and not etat["appuye"]:
        pydirectinput.mouseDown()
        etat["appuye"] = True
    elif not doit_appuyer and etat["appuye"]:
        pydirectinput.mouseUp()
        etat["appuye"] = False
    time.sleep(0.005)


def main():
    sct = nouveau_sct()
    inter = Interrupteur("peche")
    etat = {"appuye": False}
    while not inter.quitter:
        if not inter.actif:
            if etat["appuye"]:
                pydirectinput.mouseUp()
                etat["appuye"] = False
            time.sleep(0.05)
            continue
        if MODE == "relacher":
            mode_relacher(sct, inter)
        else:
            mode_suivre(sct, inter, etat)
    if etat["appuye"]:
        pydirectinput.mouseUp()


if __name__ == "__main__":
    main()



