"""Cartons de texte des films (PNG transparents). Police du jeu : Oswald (licence libre OFL)."""
import glob, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
POLICE = sorted(glob.glob(os.environ["LOCALAPPDATA"] + "/Roblox/Versions/*/content/fonts/Oswald-Bold.ttf"))[-1]
BLANC, ROSE, ENCRE = (255, 246, 242), (255, 184, 210), (22, 14, 28)
def texte(img, s, px, y, coul=BLANC, espace=0, x=None, ancre="m"):
    f = ImageFont.truetype(POLICE, px)
    larg = [f.getlength(c) + espace for c in s]; tot = sum(larg) - espace
    x0 = (img.width - tot) / 2 if x is None else x - (tot if ancre == "r" else 0)
    ombre = Image.new("RGBA", img.size); d, o = ImageDraw.Draw(img), ImageDraw.Draw(ombre)
    xs = [x0 + sum(larg[:i]) for i in range(len(s))]
    for c, a in zip(s, xs): o.text((a, y), c, font=f, fill=ENCRE + (235,), anchor="lm", stroke_width=max(3, px // 22))
    img.alpha_composite(ombre.filter(ImageFilter.GaussianBlur(px / 14))); img.alpha_composite(ombre.filter(ImageFilter.GaussianBlur(2)))
    d = ImageDraw.Draw(img)
    for c, a in zip(s, xs): d.text((a, y), c, font=f, fill=coul + (255,), anchor="lm")
    return [round(x0), round(y - px * .45), round(tot), round(px * .9)]
def carton(lignes, w=1920, h=1080):
    img = Image.new("RGBA", (w, h)); boites = [texte(img, **l) for l in lignes]
    return img, boites
ACCROCHE = [dict(s="DEVIENS CELUI QU'ON REDOUTE", px=118, y=900, espace=4)]
TITRE = [dict(s="SAKURA CLASH", px=250, y=520, coul=ROSE, espace=10)]
