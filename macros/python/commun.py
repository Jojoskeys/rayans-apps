"""Fonctions partagees par les macros."""
import os
import sys
import threading

import mss
import numpy as np
from pynput import keyboard

# Lancee par Rayan's Macros : l'app envoie des commandes sur l'entree standard et lit ce qu'on affiche.
PILOTE = os.environ.get("RAYANS_MACROS") == "1"


def reglage(nom, defaut):
    """Valeur choisie dans Rayan's Macros (variable MACRO_<NOM>), sinon la valeur ecrite dans le script."""
    v = os.environ.get("MACRO_" + nom)
    if v is None or v == "":
        return defaut
    try:
        if isinstance(defaut, bool):
            return v.strip().lower() in ("1", "true", "oui", "vrai")
        return type(defaut)(float(v)) if isinstance(defaut, int) else type(defaut)(v)
    except ValueError:
        return defaut


def capture(sct, region):
    """region = (gauche, haut, largeur, hauteur) -> tableau numpy RGB (h, l, 3)."""
    g, h, l, ht = region
    img = np.asarray(sct.grab({"left": g, "top": h, "width": l, "height": ht}))
    return img[:, :, 2::-1]  # BGRA -> RGB


def masque_couleur(img, rgb, tol):
    """True la ou le pixel est proche de la couleur rgb (ecart <= tol sur chaque canal)."""
    diff = np.abs(img.astype(np.int16) - np.array(rgb, dtype=np.int16))
    return np.all(diff <= tol, axis=2)


def ecouter_application(sur_commande):
    """Avec Rayan's Macros : lit les commandes (pause, reprendre, quitter) sur l'entree standard.
    Si l'app se ferme, l'entree standard se ferme aussi et la macro s'arrete d'elle-meme."""
    if not PILOTE:
        return

    def lire():
        try:
            for ligne in sys.stdin:
                sur_commande(ligne.strip().lower())
        except (OSError, ValueError):
            pass
        sur_commande("quitter")

    threading.Thread(target=lire, daemon=True).start()


class Interrupteur:
    """F6 = activer/mettre en pause, F7 = quitter (ou les boutons de Rayan's Macros)."""

    def __init__(self, nom, actif=True):
        self.actif = actif
        self.quitter = False
        self.nom = nom
        self._l = keyboard.Listener(on_press=self._touche)
        self._l.daemon = True
        self._l.start()
        ecouter_application(self._commande)
        if PILOTE:
            print(f"[{nom}] {'En marche' if actif else 'En pause'}. En jeu : F6 = pause, F7 = arret.")
            self._signaler()
        else:
            etat = "ACTIVE des maintenant" if actif else "en pause (F6 pour lancer)"
            print(f"[{nom}] {etat}. F6 = marche/pause, F7 = quitter. Mets Roblox au premier plan.")

    def _signaler(self):
        if PILOTE:
            # ligne de controle lue par l'app (elle ne l'affiche pas dans le journal)
            print("@etat " + ("actif" if self.actif else "pause"), flush=True)

    def _basculer(self, actif):
        if self.actif != actif:
            self.actif = actif
            print(f"[{self.nom}] {'Reprise' if actif else 'En pause'}")
            self._signaler()

    def _arreter(self):
        if not self.quitter:
            self.quitter = True
            print(f"[{self.nom}] Arret.")

    def _commande(self, c):
        if c == "pause":
            self._basculer(False)
        elif c == "reprendre":
            self._basculer(True)
        elif c == "quitter":
            self._arreter()

    def _touche(self, key):
        if key == keyboard.Key.f6:
            self._basculer(not self.actif)
        elif key == keyboard.Key.f7:
            self._arreter()
            return False


def nouveau_sct():
    return mss.MSS() if hasattr(mss, "MSS") else mss.mss()
