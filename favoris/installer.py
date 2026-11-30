"""Installe Rayan's Favoris sur le PC : icône, raccourci « Rayans Favoris » dans le menu Démarrer.

  python installer.py            crée (ou met à jour) le raccourci
  python installer.py --retirer  l'enlève
Rien d'autre n'est modifié : pas de registre, pas de démarrage automatique.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
ICONE = ICI / "icone.ico"
ROSE, FOND = (232, 161, 184), (32, 26, 29)  # thème Sakura


def dessiner_icone(chemin: Path = ICONE) -> Path:
    """Une étoile rose sur un carré sombre arrondi (dessinée une fois, gardée dans le dépôt)."""
    import math
    from PIL import Image, ImageDraw
    taille = 256
    img = Image.new("RGBA", (taille, taille), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((8, 8, taille - 8, taille - 8), radius=56, fill=FOND)
    cx, cy, r1, r2 = taille / 2, taille / 2 + 6, 92, 38
    points = [(cx + (r1 if i % 2 == 0 else r2) * math.sin(math.pi * i / 5),
               cy - (r1 if i % 2 == 0 else r2) * math.cos(math.pi * i / 5)) for i in range(10)]
    d.polygon(points, fill=ROSE)
    img.save(chemin, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    return chemin


def raccourci() -> Path:
    return Path(os.environ["APPDATA"]) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Rayans Favoris.lnk"


# Script fixe : les chemins ne sont JAMAIS collés dans le texte. PowerShell les lit
# dans des variables d'environnement, donc une apostrophe dans un chemin ne peut ni
# casser le raccourci ni injecter une commande.
SCRIPT_RACCOURCI = (
    "$w = New-Object -ComObject WScript.Shell; "
    "$s = $w.CreateShortcut($env:FAV_LIEN); "
    "$s.TargetPath = $env:FAV_CIBLE; "
    "$s.Arguments = '\"' + $env:FAV_LANCEUR + '\"'; "
    "$s.WorkingDirectory = $env:FAV_DOSSIER; "
    "$s.IconLocation = $env:FAV_ICONE; "
    "$s.Description = \"Rayan's Favoris : vidéos enregistrées triées et vérifiées\"; "
    "$s.Save()"
)


def commande_raccourci(lien: Path, pythonw: Path) -> tuple[list[str], dict[str, str]]:
    """Arguments et environnement pour PowerShell (séparé pour pouvoir le tester sans le lancer)."""
    env = dict(os.environ)
    env.update({
        "FAV_LIEN": str(lien),
        "FAV_CIBLE": str(pythonw),
        "FAV_LANCEUR": str(ICI / "lancer.pyw"),
        "FAV_DOSSIER": str(ICI),
        "FAV_ICONE": str(ICONE),
    })
    args = ["powershell", "-NoProfile", "-NonInteractive", "-Command", SCRIPT_RACCOURCI]
    return args, env


def installer() -> Path:
    if not ICONE.exists():
        dessiner_icone()
    pythonw = Path(sys.executable).with_name("pythonw.exe")
    lien = raccourci()
    args, env = commande_raccourci(lien, pythonw)
    subprocess.run(args, env=env, check=True)
    return lien


if __name__ == "__main__":
    if "--retirer" in sys.argv:
        raccourci().unlink(missing_ok=True)
        print("Raccourci retiré.")
    else:
        print("Raccourci créé :", installer())
