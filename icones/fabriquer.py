# Fabrique les icônes de toutes les apps à partir des pictogrammes de icones/pictos/apps/<app>.png
# (dessin blanc sur transparent) : un carré arrondi dans la couleur de l'app, le dessin blanc au centre.
# Chaque fichier d'icône déjà présent dans l'app est réécrit à sa taille actuelle (PNG, ICO, ICNS) ;
# les logo.svg (interface et favicon des apps Tauri) deviennent un SVG qui contient l'image.
# Usage : python icones/fabriquer.py   (Pillow requis ; les fichiers produits sont versionnés)
import base64, io, sys
from pathlib import Path
from PIL import Image, ImageDraw

RACINE = Path(__file__).resolve().parent.parent
PICTOS = RACINE / "icones" / "pictos" / "apps"

COULEURS = {
    "aujourdhui": "#E3A33B", "revision": "#5B8DEF", "coran-memorisation": "#C9A24E", "priere": "#3FA97A",
    "chrono": "#E8594F", "echecs-ouvertures": "#9B7BEA", "echecs-analyse": "#5E60CE", "telecommande": "#3D8BFD",
    "memoire": "#8B7CF6", "sommeil": "#6F7FEA", "focus": "#2FA7CB", "calcul": "#F2994A", "calme": "#4FA398",
    "langues": "#E0665A", "lecture": "#2FAF8F", "culture": "#C9A227", "echecs-vision": "#8E7CC3",
    "recettes": "#EC5FA6", "bosse": "#D98E2B", "outils": "#5A6B85", "sauve": "#2E9E6A", "rangement": "#E99A2C",
    "journal": "#D9725B", "macros": "#5B6CF0", "launcher": "#E0569B", "adhkar": "#2B8C78", "mots": "#D4679A",
}

# Fichiers d'icône d'application (jamais les icônes de la zone de notification, tray*.png).
MODELES = ["build/icon.png", "assets/icon.png", "assets/icone.png", "src-tauri/icons/32x32.png",
           "src-tauri/icons/128x128.png", "src-tauri/icons/128x128@2x.png", "src-tauri/icons/icon.png",
           "src-tauri/icons/icon.ico", "src-tauri/icons/icon.icns", "src-tauri/icons/icone.svg",
           "public/logo.svg", "assets/logo.svg",
           "assets/hangar-logo.png", "assets/hangar-logo.svg"]


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def melange(c, cible, t):
    return tuple(round(a + (b - a) * t) for a, b in zip(c, cible))


def icone(app, taille):
    """Icône carrée de `taille` px, dessinée à 1024 px puis réduite (bords nets à toutes les tailles)."""
    T = 1024
    base = hex_rgb(COULEURS[app])
    haut, bas = melange(base, (255, 255, 255), 0.18), melange(base, (0, 0, 0), 0.22)
    # Dégradé en diagonale, du coin haut-gauche (plus clair) au coin bas-droit (plus sombre).
    deg = Image.new("RGB", (2, 2))
    deg.putdata([haut, melange(haut, bas, 0.5), melange(haut, bas, 0.5), bas])
    fond = deg.resize((T, T), Image.BILINEAR)
    masque = Image.new("L", (T, T), 0)
    marge = round(T * 0.04)
    ImageDraw.Draw(masque).rounded_rectangle((marge, marge, T - marge, T - marge), radius=round(T * 0.22), fill=255)
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    img.paste(fond, (0, 0), masque)
    # Liseré clair très léger en haut, pour le relief.
    reflet = Image.new("L", (T, T), 0)
    ImageDraw.Draw(reflet).rounded_rectangle((marge, marge, T - marge, T - marge), radius=round(T * 0.22), outline=60, width=round(T * 0.008))
    img.paste(Image.new("RGBA", (T, T), (255, 255, 255, 255)), (0, 0), Image.composite(reflet, Image.new("L", (T, T), 0), masque))
    picto = Image.open(PICTOS / f"{app}.png").convert("RGBA")
    cote = round(T * 0.58)
    picto = picto.resize((cote, cote), Image.LANCZOS)
    img.alpha_composite(picto, ((T - cote) // 2, (T - cote) // 2))
    return img.resize((taille, taille), Image.LANCZOS)


def svg(app):
    tampon = io.BytesIO()
    icone(app, 256).save(tampon, "PNG", optimize=True)
    donnees = base64.b64encode(tampon.getvalue()).decode()
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">'
            f'<image width="256" height="256" href="data:image/png;base64,{donnees}"/></svg>\n')


def fabriquer(app):
    faits = []
    for rel in MODELES:
        f = RACINE / app / rel
        if not f.exists():
            continue
        if f.suffix == ".svg":
            f.write_text(svg(app), encoding="utf-8")
        elif f.suffix == ".ico":
            icone(app, 256).save(f, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
        elif f.suffix == ".icns":
            icone(app, 1024).save(f)
        else:
            with Image.open(f) as ancien:
                taille = ancien.size[0]
            icone(app, taille).save(f, optimize=True)
        faits.append(rel)
    return faits


if __name__ == "__main__":
    apps = sys.argv[1:] or sorted(COULEURS)
    for app in apps:
        print(f"{app}: {', '.join(fabriquer(app)) or 'aucun fichier trouvé'}")
