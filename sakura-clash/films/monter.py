"""Monte un film à partir des prises, des cartons et de la bande-son. usage : py -3 monter.py teaser|bande-annonce|accueil
Les plans et les textes sont décrits dans FILMS ; les temps doivent suivre timeline.json (vérifié au lancement)."""
import json, math, pathlib, re, subprocess, sys
import numpy as np
from PIL import Image
from cartons import carton, BLANC, ROSE
ICI = pathlib.Path(__file__).parent; W, H, F = 1920, 1080, 30
# plan : (début dans le film, prise, début dans la prise, instant du choc dans le film ou None)
# texte : (de, à, [lignes])
def bas(s, px=118, y=930, **k): return dict(s=s, px=px, y=y, espace=4, **k)
def nom(n, saison, regle): return [dict(s=n, px=150, y=812, x=110, espace=6), dict(s=saison, px=66, y=925, x=114, espace=3), dict(s=regle, px=50, y=1000, x=114, espace=1)]
FILMS = {
    "accueil": dict(textes=[],  # jeu réel, sans texte ni secousse ajoutés
        plans=[(0, "acc1", 0, None), (3.6, "acc2", 0, None), (7.2, "acc3", 0, None), (10.8, "acc4", 0, None), (15.6, "acc5", 0, None)]),
    "teaser": dict(
        plans=[(0, "silhouettes", .3, None), (2.4, "shiden", .4, None), (3.6, "face", .4, None), (4.8, "coup", 0, 7.2), (8.4, "ciel", .3, None), (11.4, None, 0, None)],
        textes=[(0, 2.4, [bas("DEVIENS CELUI QU'ON REDOUTE")]), (8.5, 11.4, [dict(s="SAKURA CLASH", px=250, y=470, coul=ROSE, espace=10)])]),
    "bande-annonce": dict(
        plans=[(0, "defaite", 0.03, 1.2), (2.4, "arene", .2, None), (7.2, "couronne", .1, None),
               (9.6, "roiHomura", 0.1, 10.8), (12.6, "zonesHomura", 1.17, 13.2), (14.4, "roiShiden", 0, 15.6), (17.4, "zonesShiden", 1.07, 18.0),
               (19.2, "roiSetsu", 0.1, 20.4), (22.2, "zonesSetsu", 1.1, 22.8), (24.0, "roiKage", 0.33, 25.2), (27.0, "zonesKage", 1, 27.6),
               (28.8, "homura3", 0.33, 29.4), (30.0, "shiden3", 0.84, 30.13), (30.6, "setsu2", 0.74, 30.73), (31.2, "kage2", 0.93, 31.28), (31.5, "mille", 1.8, 31.57), (31.8, "hiver", 1.83, 31.87), (32.1, "eclipse", 1.73, 32.17),
               (32.4, "eveil", 0.23, 33.0), (33.6, "soleil", 0.17, 34.8), (36.0, "ete", .3, None)],
        textes=[(2.6, 7.2, [bas("EN TROIS MINUTES,", 104, 130), bas("DEVIENS CELUI QU'ON REDOUTE", 104, 250), dict(s="Adversaires : robots", px=54, y=1010, espace=1)]),
                (7.35, 9.6, [bas("BATS LE ROI, DEVIENS ROI", 118, 940)]),
                (10.85, 14.4, nom("HOMURA", "ÉTÉ DE BRAISES", "Le sol crache le feu")), (15.65, 19.2, nom("SHIDEN", "SAISON DES ORAGES", "La foudre cherche une proie")),
                (20.45, 24.0, nom("SETSU", "HIVER ÉTERNEL", "Le givre te fige")), (25.25, 28.8, nom("KAGE", "NUIT D'ÉCLIPSE", "Les noms et les vies disparaissent")),
                (36.1, 40.8, [dict(s="SAKURA CLASH", px=250, y=440, coul=ROSE, espace=10)]), (36.9, 40.8, [dict(s="ENTRE DANS LE SANCTUAIRE", px=80, y=640, espace=6)])]),
}
def lire(prise, debut, n):
    if prise is None: return iter([np.zeros((H, W, 3), np.uint8)] * n)
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{debut:.3f}", "-i", str(ICI / "prises" / (prise + ".mp4")), "-frames:v", str(n), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE, stdin=subprocess.DEVNULL)
    def gen():
        der, eu = None, 0
        for _ in range(n):
            b = p.stdout.read(W * H * 3)
            if len(b) == W * H * 3: der = np.frombuffer(b, np.uint8).reshape(H, W, 3); eu += 1
            yield der
        if eu < n: print(f"ATTENTION {prise} : {n - eu} images figées à la fin")
    return gen()
def secousse(im, dt):  # coup de zoom et tremblement qui s'éteignent en 0,35 s
    if not 0 <= dt < .35: return im
    k = (1 - dt / .35) ** 2; z = 1 + .055 * k; dx, dy = 13 * k * math.sin(dt * 95), 9 * k * math.cos(dt * 120); w, h = W / z, H / z
    x, y = np.clip((W - w) / 2 + dx, 0, W - w), np.clip((H - h) / 2 + dy, 0, H - h)
    return im.resize((W, H), Image.BICUBIC, box=(x, y, x + w, y + h))
def coller(im, c, k, glisse):
    img, bb = c
    if k <= 0: return
    a = img if k >= 1 else Image.merge("RGBA", (*img.split()[:3], img.getchannel("A").point(lambda v: int(v * k))))
    im.paste(a, (bb[0], bb[1] + round(glisse)), a)
def mesure(f):
    e = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(f), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True, stdin=subprocess.DEVNULL).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", e)[-1]), float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", e)[-1])
def main(nomf):
    film, dossier = FILMS[nomf], ICI / nomf; tl = json.loads((dossier / "timeline.json").read_text("utf8")); dur = tl["meta"]["dur"]; N = round(dur * F)
    coupes = [p[0] for p in film["plans"]][1:]
    assert np.allclose(coupes, tl["cuts"]), f"les coupes diffèrent de la chronologie : {coupes} / {tl['cuts']}"
    gain, son = 0.0, dossier / "son-final.wav"
    for _ in range(4):  # -14 LUFS, crête sous -1 dB
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(dossier / "son.wav"), "-af", f"volume={gain}dB,aresample=192000,alimiter=limit=0.82:level=false:attack=2:release=60,aresample=48000", str(son)], check=True, stdin=subprocess.DEVNULL)
        i, tp = mesure(son); print(f"son : {i} LUFS, crête {tp} dB")
        if abs(i + 14) < .2: break
        gain += -14 - i
    cartes = []
    for de, a, lignes in film["textes"]:
        img, boites = carton(lignes); bb = img.getbbox(); cartes.append((de, a, (img.crop(bb), bb))); print(de, a, [l["s"] for l in lignes], boites)
        assert bb[0] >= 60 and bb[2] <= W - 60, "texte trop large"
    sortie = dossier / f"sakura-clash-{nomf}.mp4"
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(F), "-i", "-", "-i", str(son), "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-t", str(dur), str(sortie)], stdin=subprocess.PIPE)
    i = 0; plans = film["plans"]
    for k, (deb, prise, dans, choc) in enumerate(plans):
        fin = round((plans[k + 1][0] if k + 1 < len(plans) else dur) * F)
        for im in lire(prise, dans, fin - i):
            t = i / F; im = Image.fromarray(im)
            if choc is not None: im = secousse(im, t - choc)
            for de, a, c in cartes:
                if de - 1e-6 <= t < a: x = min(1, (t - de) / .15) if de > 0 else 1; coller(im, c, x, 26 * (1 - x) ** 2)
            enc.stdin.write(im.tobytes()); i += 1
    enc.stdin.close(); assert enc.wait() == 0 and i == N; print(sortie, mesure(sortie))
if __name__ == "__main__": main(sys.argv[1])
