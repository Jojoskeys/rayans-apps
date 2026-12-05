"""Installe Rayan's Équipe sur le PC : icône, raccourci « Rayans Equipe » dans le menu Démarrer.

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
ROSE, FOND = (167, 123, 255), (18, 18, 24)  # violet de la page


def dessiner_icone(chemin: Path = ICONE) -> Path:
    """Trois personnes (une équipe) violettes sur un carré sombre arrondi (dessinée une fois, gardée dans le dépôt)."""
    from PIL import Image, ImageDraw
    taille = 256
    img = Image.new("RGBA", (taille, taille), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((8, 8, taille - 8, taille - 8), radius=56, fill=FOND)
    gens = Image.new("RGBA", (taille, taille), (0, 0, 0, 0))
    d = ImageDraw.Draw(gens)
    doux = tuple(int(c * 0.55 + f * 0.45) for c, f in zip(ROSE, FOND))
    # deux coéquipiers derrière, le chef devant : tête ronde + buste en demi-ellipse
    for cx, tete_y, r, couleur in ((76, 92, 24, doux), (180, 92, 24, doux), (128, 104, 32, ROSE)):
        if couleur == ROSE:  # liseré sombre pour détacher le chef des deux autres
            d.ellipse((cx - r - 8, tete_y - r - 8, cx + r + 8, tete_y + r + 8), fill=FOND)
            d.ellipse((cx - 2.2 * r - 8, tete_y + r + 2, cx + 2.2 * r + 8, tete_y + r + 18 + 4.4 * r), fill=FOND)
        d.ellipse((cx - r, tete_y - r, cx + r, tete_y + r), fill=couleur)
        d.ellipse((cx - 2.2 * r, tete_y + r + 10, cx + 2.2 * r, tete_y + r + 10 + 4.4 * r), fill=couleur)
    d.rectangle((0, 204, taille, taille), fill=(0, 0, 0, 0))  # bustes coupés net en bas
    img.alpha_composite(gens)
    img.save(chemin, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    return chemin


def raccourci() -> Path:
    return Path(os.environ["APPDATA"]) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Rayans Equipe.lnk"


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
    "$s.Description = \"Rayan's Équipe : valider le travail des agents Claude\"; "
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
