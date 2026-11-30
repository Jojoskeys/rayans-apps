"""
Outil de calibrage : donne la position de la souris et la couleur du pixel dessous.

  F8  -> affiche (x, y) et la couleur RGB sous la souris (et l'ajoute dans calibrage.txt)
  F7  -> quitter

Utilise-le pour trouver :
  - les coins de la barre de peche / de la zone ou apparaissent les cercles
  - la couleur du jaune, du curseur, du cercle cible, du cercle qui retrecit
"""
from pynput import keyboard, mouse

from commun import ecouter_application, nouveau_sct

souris = mouse.Controller()
sct = nouveau_sct()


def couleur_sous_souris():
    x, y = souris.position
    img = sct.grab({"left": int(x), "top": int(y), "width": 1, "height": 1})
    b, g, r = img.raw[0], img.raw[1], img.raw[2]
    return int(x), int(y), (r, g, b)


def on_press(key):
    if key == keyboard.Key.f8:
        x, y, rgb = couleur_sous_souris()
        ligne = f"position=({x}, {y})  couleur={rgb}"
        print(ligne, flush=True)
        with open("calibrage.txt", "a", encoding="utf-8") as f:
            f.write(ligne + "\n")
    elif key == keyboard.Key.f7:
        print("Fin.")
        return False


print("Survole un point dans le jeu et appuie sur F8. F7 pour quitter.", flush=True)
with keyboard.Listener(on_press=on_press) as l:
    ecouter_application(lambda c: l.stop() if c == "quitter" else None)
    l.join()
