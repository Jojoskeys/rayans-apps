"""Animatique du teaser : dessins simples, vrai rythme, vraie musique."""
import json, subprocess, pathlib, math
from PIL import Image, ImageDraw
from cartons import *
ICI = pathlib.Path(__file__).parent; W, H, F = 1280, 720, 24
tl = json.loads((ICI / "teaser/timeline.json").read_text("utf8")); S = {s["id"]: s for s in tl["scenes"]}; CHOC = S["coup"]["beats"]["choc"]
def ciel(soleil=(640, 400), r=90):
    im = Image.new("RGBA", (W, H)); d = ImageDraw.Draw(im)
    for y in range(H): k = y / H; d.line([(0, y), (W, y)], fill=(int(92 + 163 * k), int(58 + 100 * k), int(116 + 10 * k), 255))
    d.ellipse([soleil[0] - r, soleil[1] - r, soleil[0] + r, soleil[1] + r], fill=(255, 226, 170, 255)); return im
N = (24, 14, 32, 255)
def perso(d, x, sol, h, sens=1, sabre=False, fente=0):
    u = h / 8; t = sol - h
    d.ellipse([x - u * .7 + fente * u, t, x + u * .7 + fente * u, t + u * 1.4], fill=N)
    d.polygon([(x - u * 1.1 + fente * u, t + u * 1.5), (x + u * 1.1 + fente * u, t + u * 1.5), (x + u * .7, t + u * 4.5), (x - u * .7, t + u * 4.5)], fill=N)
    for k in (-1, 1): d.line([(x, t + u * 4.3), (x + k * u * (1 + fente), sol)], fill=N, width=int(u * .9))
    d.line([(x + fente * u, t + u * 2), (x + sens * u * 1.8, t + u * 4)], fill=N, width=int(u * .6))
    if sabre: d.line([(x + sens * u * 1.6, t + u * 4.2), (x - sens * u * 2.6, t + u * 5.4)], fill=N, width=int(max(3, u * .22)))
def image(t):
    sc = next((s for s in tl["scenes"] if s["start"] <= t < s["end"]), tl["scenes"][-1])["id"]
    if sc == "noir": return Image.new("RGBA", (W, H), (0, 0, 0, 255))
    im = ciel(); d = ImageDraw.Draw(im); sol = 560
    if sc == "silhouettes":
        z = 1 + .05 * t; d.rectangle([0, sol, W, H], fill=N)
        for i, x in enumerate((-330, -110, 110, 330)): perso(d, 640 + x * z, sol + 5, 250 * z, 1, i in (1, 3))
        im.alpha_composite(carton(ACCROCHE)[0].resize((W, H)))
    elif sc == "shiden": perso(d, 560, 1150, 1000, 1, True)
    elif sc == "face": d.rectangle([0, 500, W, H], fill=N); perso(d, 700, 505, 170, -1, True); perso(d, 300, 1100, 900, 1, True)
    elif sc == "coup":
        d.rectangle([0, sol, W, H], fill=N); a, b = 330, 940
        if t < CHOC: perso(d, a, sol + 5, 190, 1, True); perso(d, b, sol + 5, 190, -1, True)
        else:
            k = t - CHOC; perso(d, b + 110, sol + 5, 190, 1, True, .8); perso(d, b, sol + 5 - 50 * math.sin(min(1, k * 2) * 3.14), 190, -1)
            if k < .3: d.line([(a, sol - 110), (b + 110, sol - 110)], fill=(235, 245, 255, 255), width=int(26 * (1 - k / .3)) + 2)
            if k < 1 / 12: im = Image.blend(im, Image.new("RGBA", im.size, (255, 255, 255, 255)), .6)
    elif sc == "titre": im.alpha_composite(carton(TITRE)[0].resize((W, H)))
    ImageDraw.Draw(im).text((24, 20), "ANIMATIQUE · dessins provisoires", font=ImageFont.truetype(POLICE, 24), fill=(255, 255, 255, 190))
    return im
out = ICI / "teaser/animatique.mp4"
p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(F), "-i", "-", "-i", str(ICI / "teaser/son.wav"), "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", str(out)], stdin=subprocess.PIPE)
cache = {}
for i in range(int(tl["meta"]["dur"] * F)): p.stdin.write(image(i / F).convert("RGB").tobytes())
p.stdin.close(); print(p.wait(), out)
