"""
Macro des cercles de timing (reglee pour Beyond Nen, "Training Ten").

Le rond cible est un disque bleu avec un bord blanc. Un anneau semi-transparent
retrecit vers lui. La macro :
  1. cherche un disque bleu bien rond, de la bonne taille, avec un bord blanc ;
  2. cherche autour de lui un contour circulaire centre sur le rond (l'anneau),
     ce qui marche meme quand le fond est bleu (aura) ;
  3. mesure la vitesse de l'anneau et clique au moment prevu du contact
     (l'anneau devient invisible dans les derniers pixels, d'ou la prevision).

F6 = marche/pause, F7 = quitter.
"""
import math
import os
import time

import cv2
import numpy as np
import pydirectinput

from commun import Interrupteur, reglage, capture, nouveau_sct

# ===================== REGLAGES =====================
# Zone de l'ecran surveillee (gauche, haut, largeur, hauteur). Ecran 1920x1080.
# On evite le haut (barre Roblox), la liste des joueurs a droite et la barre de sorts en bas.
ZONE = (0, 70, 1640, 860)

# Couleur bleue du rond, en HSV OpenCV (teinte 0-180).
TEINTE = (96, 110)
SAT_MIN = 140
VAL_MIN = 140

RAYON_MIN, RAYON_MAX = 35, 80   # rayon du rond cible (mesure : environ 56 px)
BLANC_MIN = 190                 # un pixel du liseré blanc a ses 3 canaux >= cette valeur
BORD_MIN = 0.6                  # part du tour du rond ou le liseré blanc doit etre vu

# --- TIMING : c'est ici qu'on regle si ca clique trop tot / trop tard ---
CONTACT = reglage("CONTACT", 3)        # clique quand l'anneau est a CONTACT px du bord du rond.
                   # Trop tot -> diminue (ex. 0 ou -3). Trop tard -> augmente (ex. 6).
LATENCE = reglage("LATENCE", 0.03)     # secondes d'avance pour compenser le delai du PC et de Roblox

# Detection de l'anneau
SEUIL_CONTOUR = 18      # difference de couleur minimale pour un contour
COUVERTURE_MIN = 0.6    # part du tour ou le contour doit etre vu
CONTRASTE_MIN = 0.3     # l'anneau doit ressortir de ce taux au-dessus du fond
DISTANCE_ARMEMENT = 15  # il faut avoir vu l'anneau a plus de 15 px du rond avant de cliquer
VITESSE_DEFAUT = 90     # px/s si on n'a qu'une mesure (corrigee ensuite automatiquement)

ACTION = "clic"         # "clic" = clique sur le rond, sinon une touche : "space", "e"...
PAUSE_APRES = 0.20      # attente apres un appui

DEBUG = False           # affiche chaque mesure
IMAGES_DEBUG = reglage("IMAGES_DEBUG", False)    # enregistre des images autour de chaque clic dans debug/
# ====================================================

pydirectinput.PAUSE = 0
NB_ANGLES = 180


def masque_bleu(img_rgb):
    hsv = cv2.cvtColor(np.ascontiguousarray(img_rgb), cv2.COLOR_RGB2HSV)
    bas = np.array([TEINTE[0], SAT_MIN, VAL_MIN], np.uint8)
    haut = np.array([TEINTE[1], 255, 255], np.uint8)
    return cv2.inRange(hsv, bas, haut)


def trouver_cible(masque):
    """Disque bleu plein et rond -> (cx, cy, rayon) ou None."""
    plein = cv2.morphologyEx(masque, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, _, stats, centres = cv2.connectedComponentsWithStats(plein)
    meilleur = None
    for i in range(1, n):
        x, y, l, h, aire = stats[i]
        if not (2 * RAYON_MIN <= l <= 2 * RAYON_MAX and 2 * RAYON_MIN <= h <= 2 * RAYON_MAX):
            continue
        if abs(l - h) > 0.2 * max(l, h):
            continue  # pas assez rond
        remplissage = aire / (l * h)  # disque parfait = 0.785
        if not 0.6 <= remplissage <= 0.9:
            continue
        if meilleur is None or aire > meilleur[3]:
            meilleur = (centres[i][0], centres[i][1], (l + h) / 4, aire)
    return meilleur[:3] if meilleur else None


def a_un_bord_blanc(img_rgb, cx, cy, rc):
    """Le vrai rond a un liseré blanc ; l'aura du personnage non."""
    hh, ll = img_rgb.shape[:2]
    vus = blancs = 0
    for k in range(36):
        a = 2 * math.pi * k / 36
        dedans = False
        for dr in range(-4, 7):
            x = int(round(cx + (rc + dr) * math.cos(a)))
            y = int(round(cy + (rc + dr) * math.sin(a)))
            if 0 <= x < ll and 0 <= y < hh:
                dedans = True
                if img_rgb[y, x].min() >= BLANC_MIN:
                    blancs += 1
                    break
        vus += dedans
    return vus > 0 and blancs / vus >= BORD_MIN


def trouver_anneau(img_rgb, cx, cy, rc):
    """Rayon de l'anneau (contour circulaire centre sur le rond), ou None."""
    r_max = int(rc + 230)
    polaire = cv2.warpPolar(np.ascontiguousarray(img_rgb), (r_max, NB_ANGLES),
                            (float(cx), float(cy)), r_max, cv2.WARP_POLAR_LINEAR)
    p = polaire.astype(np.int16)                      # lignes = angles, colonnes = rayon
    contour = np.abs(p[:, 2:] - p[:, :-2]).max(axis=2) > SEUIL_CONTOUR
    # on ne compte que les points du cercle qui sont dans l'image
    hh, ll = img_rgb.shape[:2]
    ang = np.linspace(0, 2 * math.pi, NB_ANGLES, endpoint=False)[:, None]
    r = np.arange(1, r_max - 1)[None, :]
    xs, ys = cx + r * np.cos(ang), cy + r * np.sin(ang)
    valide = (xs >= 1) & (xs < ll - 1) & (ys >= 1) & (ys < hh - 1)
    n_valide = valide.sum(axis=0)
    couv = np.where(n_valide > NB_ANGLES * 0.3, (contour & valide).sum(axis=0) / np.maximum(n_valide, 1), 0)
    debut = int(rc + 6)  # en dessous, on voit le liseré blanc du rond
    seg = couv[debut:]
    if seg.size < 5:
        return None
    k = int(np.argmax(seg))
    if seg[k] < COUVERTURE_MIN or seg[k] - float(np.median(seg)) < CONTRASTE_MIN:
        return None
    return float(debut + k + 1)


def analyser(img_rgb):
    m = masque_bleu(img_rgb)
    cible = trouver_cible(m)
    if cible is None:
        return None
    cx, cy, rc = cible
    if not a_un_bord_blanc(img_rgb, cx, cy, rc):
        return None
    return cx, cy, rc, trouver_anneau(img_rgb, cx, cy, rc)


def appuyer(cx, cy):
    if ACTION == "clic":
        pydirectinput.moveTo(int(ZONE[0] + cx), int(ZONE[1] + cy))
        pydirectinput.click()
    else:
        pydirectinput.press(ACTION)


_num_clic = [0]


def sauver_debug(sct, img_avant, cx, cy, texte):
    """Image au moment du clic + 0,1 s et 0,35 s apres, pour voir la reaction du jeu."""
    from PIL import Image, ImageDraw
    os.makedirs("debug", exist_ok=True)
    _num_clic[0] += 1
    n = _num_clic[0]
    imgs = [img_avant]
    for attente in (0.1, 0.25):
        time.sleep(attente)
        imgs.append(capture(sct, ZONE))
    x0, y0 = int(max(cx - 200, 0)), int(max(cy - 200, 0))
    planche = Image.new("RGB", (1200, 420))
    for k, im in enumerate(imgs):
        morceau = Image.fromarray(np.ascontiguousarray(im[y0:y0 + 400, x0:x0 + 400]))
        planche.paste(morceau, (k * 400, 20))
    ImageDraw.Draw(planche).text((5, 3), f"#{n} {texte}  | clic / +0.1s / +0.35s", fill=(255, 255, 0))
    planche.save(f"debug/clic_{n:03d}.png")


def vitesse_mesuree(points):
    """Pente (px/s, positive = l'anneau se rapproche) par moindres carres sur les mesures."""
    if len(points) < 2:
        return None
    t = np.array([p[0] for p in points])
    r = np.array([p[1] for p in points])
    if t[-1] - t[0] < 0.02:
        return None
    pente = np.polyfit(t - t[0], r, 1)[0]
    v = -pente
    return v if 20 < v < 600 else None


def main():
    sct = nouveau_sct()
    inter = Interrupteur("cercles")
    vitesse_connue = VITESSE_DEFAUT
    suivi = None
    while not inter.quitter:
        if not inter.actif:
            time.sleep(0.05)
            continue
        t = time.perf_counter()
        img = capture(sct, ZONE)
        res = analyser(img)
        if res is None:
            if suivi and t - suivi["vu"] > 0.3:
                suivi = None  # le rond a disparu
            continue
        cx, cy, rc, ra = res

        # nouveau rond (ou rond deplace) -> on recommence le suivi
        if suivi is None or math.hypot(cx - suivi["cx"], cy - suivi["cy"]) > 25:
            suivi = {"cx": cx, "cy": cy, "points": [], "arme": False, "fait": False, "vu": t}
        suivi["vu"] = t
        if suivi["fait"]:
            continue

        pts = suivi["points"]
        if ra is not None:
            # on ignore une mesure qui remonte (l'anneau ne fait que retrecir)
            if not pts or ra <= pts[-1][1] + 3:
                pts.append((t, ra))
                del pts[:-8]
            if ra - rc > DISTANCE_ARMEMENT:
                suivi["arme"] = True

        if not suivi["arme"] or not pts:
            continue

        v = vitesse_mesuree(pts)
        if v is not None:
            vitesse_connue = 0.7 * vitesse_connue + 0.3 * v
        else:
            v = vitesse_connue
        t_der, r_der = pts[-1]
        t_contact = t_der + (r_der - (rc + CONTACT)) / v
        if DEBUG:
            print(f"rc={rc:.0f} anneau={ra} v={v:.0f}px/s contact dans {1000 * (t_contact - t):.0f} ms")

        if t >= t_contact - LATENCE:
            if t - t_contact > 0.25:
                suivi["fait"] = True  # trop tard, on laisse tomber ce rond
                continue
            appuyer(cx, cy)
            texte = f"Appui ! v={v:.0f}px/s, derniere mesure {r_der - rc:.0f}px il y a {1000 * (t - t_der):.0f}ms"
            print(texte)
            suivi["fait"] = True
            if IMAGES_DEBUG:
                sauver_debug(sct, img, cx, cy, texte)
            else:
                time.sleep(PAUSE_APRES)


if __name__ == "__main__":
    main()



