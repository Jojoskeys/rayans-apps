"""Bande-son des films, composée en code : aucun son de la bibliothèque Roblox.
usage : py -3 son.py teaser|bande-annonce|accueil"""
import sys, json, pathlib, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR = 48000
ICI = pathlib.Path(__file__).parent
rng = np.random.default_rng(142)
def t_(d): return np.arange(int(d * SR)) / SR
def filt(x, lo=None, hi=None):
    if lo: x = sosfilt(butter(2, lo, "hp", fs=SR, output="sos"), x)
    if hi: x = sosfilt(butter(2, hi, "lp", fs=SR, output="sos"), x)
    return x
def taiko(f=62, d=1.6, dur=1.0):
    t = t_(d)
    ph = 2 * np.pi * np.cumsum(f * (1 + 1.1 * np.exp(-t * 38))) / SR
    corps = np.sin(ph) * np.exp(-t * 3.4) + 0.42 * np.sin(ph * 1.59 + 1) * np.exp(-t * 6.5) + 0.22 * np.sin(ph * 2.14) * np.exp(-t * 9)
    peau = filt(rng.standard_normal(len(t)), 180, 2600) * np.exp(-t * 55) * 0.9 * dur
    return np.tanh(1.7 * (corps + peau)) * np.minimum(1, t / 0.0015)
def kane(d=0.25):  # bord du tambour
    t = t_(d)
    return (np.sin(2 * np.pi * 1180 * t) * 0.4 + np.sin(2 * np.pi * 1890 * t) * 0.3 + filt(rng.standard_normal(len(t)), 900, 6000) * 0.8) * np.exp(-t * 45)
def koto(f, d=2.6, dur=0.5):  # corde pincée (Karplus-Strong)
    n = int(SR / f)
    b = filt(rng.uniform(-1, 1, n), None, 2500 + 6000 * dur)
    out = np.empty(int(d * SR))
    for i in range(0, len(out), n):
        k = min(n, len(out) - i); out[i:i + k] = b[:k]
        b = 0.4985 * (b + np.roll(b, 1))
    return out * np.minimum(1, t_(d)[:len(out)] / 0.001) * np.exp(-t_(d)[:len(out)] * 0.9)
def souffle(f, d):  # flûte grave
    t = t_(d); vib = 1 + 0.006 * np.sin(2 * np.pi * 4.7 * t) * np.clip(t - 0.4, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    air = filt(rng.standard_normal(len(t)), f * 1.5, f * 7) * 0.35
    env = np.minimum(1, t / 0.18) * np.minimum(1, (d - t) / 0.35).clip(0)
    return (np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph) + air) * env
def bourdon(f, d):
    t = t_(d); x = sum(np.sin(2 * np.pi * f * k * (1 + e) * t + k) / k for k in (1, 2, 3, 5) for e in (-0.0015, 0.0017))
    return filt(x, None, 420) * np.minimum(1, t / 0.7) * np.minimum(1, (d - t) / 0.5).clip(0)
def gong(d=5):
    t = t_(d); x = 0
    for r, a, k in ((1, 1, .7), (1.48, .7, .9), (2.03, .6, 1.2), (2.74, .5, 1.7), (3.41, .35, 2.2), (4.63, .25, 3), (6.1, .15, 4)):
        x = x + a * np.sin(2 * np.pi * 98 * r * t + 3 * r) * np.exp(-t * k) * np.minimum(1, t / (0.004 * r))
    return x
class Mix:
    def __init__(s, dur): s.L = np.zeros(int(dur * SR)); s.R = s.L.copy(); s.rv = s.L.copy()
    def add(s, x, t, g=1.0, pan=0.0, rev=0.15):
        i = int(round(t * SR)); x = np.asarray(x, float)
        if i < 0: x, i = x[-i:], 0
        x = x[:max(0, len(s.L) - i)] * g; j = i + len(x)
        s.L[i:j] += x * np.cos((pan + 1) * np.pi / 4) * 1.41; s.R[i:j] += x * np.sin((pan + 1) * np.pi / 4) * 1.41; s.rv[i:j] += x * rev
    def fx(s, nom, t, g=1.0, **k):  # calé sur la crête mesurée, pas sur le début du fichier
        sr, x = wavfile.read(ICI / "sons" / (nom + ".wav"))
        x = x.astype(float) / (np.iinfo(x.dtype).max if x.dtype.kind == "i" else 1)
        if x.ndim > 1: x = x.mean(1)
        if sr != SR: x = np.interp(np.arange(int(len(x) * SR / sr)) * sr / SR, np.arange(len(x)), x)
        s.add(x, t - np.argmax(np.abs(x)) / SR, g, **k)
    def coupe(s, a, b, f=0.03):  # vrai silence
        e = np.ones(len(s.L)); i, j, n = int(a * SR), int(b * SR), int(f * SR)
        e[i:j] = 0; e[max(0, i - n):i] = np.linspace(1, 0, min(n, i)); s.trous = getattr(s, "trous", []) + [e]
    def rendre(s, chemin):
        t = t_(2.4); n = lambda: filt(rng.standard_normal(len(t)), 150, 5200) * np.exp(-t * 2.9) * 0.02
        x = np.stack([c + fftconvolve(s.rv, n())[:len(c)] for c in (s.L, s.R)], 1)
        for e in getattr(s, "trous", []): x *= e[:, None]
        x = np.stack([filt(x[:, k], 28) for k in (0, 1)], 1)
        x = np.tanh(x / np.abs(x).max() * 1.25)
        n = int(0.05 * SR); x[-n:] *= np.linspace(1, 0, n)[:, None]
        wavfile.write(chemin, SR, (x * 0.8 * 32767).astype(np.int16))
RE, MIb, SOL, LA, SIb = 146.83, 155.56, 196.0, 220.0, 233.08  # gamme « in » sur ré
def teaser():
    tl = json.loads((ICI / "teaser/timeline.json").read_text("utf8")); b = {s["id"]: s for s in tl["scenes"]}
    m = Mix(tl["meta"]["dur"])
    m.add(bourdon(RE / 2, 4.9), 0, 0.10); m.add(souffle(RE * 2, 2.1), 0.25, 0.16, rev=0.6); m.add(souffle(MIb * 2, 1.9), 2.5, 0.16, rev=0.6)
    for t, g in ((0, .6), (2.4, .6), (3.6, .7)): m.add(taiko(66, 1.2), t, g, rev=.3); m.add(kane(), t, .3, rev=.3)
    for i, t in enumerate((1.2, 1.8, 2.1, 3.0, 3.3, 4.2, 4.5)): m.add(taiko(98, .7, 1.6), t, .22 + .03 * i, pan=(-.3, .3)[i % 2], rev=.25); m.add(kane(), t, .16, pan=(-.3, .3)[i % 2])
    m.add(koto(RE * 2), 2.4, 1.0, -.3, .4); m.add(koto(MIb * 2), 3.6, 1.0, .3, .4)
    m.fx("lame", b["coup"]["beats"]["lame"], .16, rev=.4)
    c = b["coup"]["beats"]["choc"]; m.coupe(6.35, c - .1, 0.12)
    m.fx("lame", c, 1.1); m.fx("choc", c + .02, 1.3, rev=.35); m.add(taiko(60, 2.2, 1.8), c, 1.1, rev=.4); m.fx("foudre", c + .05, .8)
    g = b["titre"]["beats"]["gong"]
    m.add(gong(), g, 0.28, rev=.5); m.add(taiko(66), g, .5, rev=.4); m.add(bourdon(RE / 2, 3), g, .1)
    for i, f in enumerate((RE * 2, SOL * 2, SIb * 2, RE * 4)): m.add(koto(f, 2.4, .7), g + .3 + i * .6, 1.0, (-.4, .4)[i % 2], .45)
    m.rendre(ICI / "teaser/son.wav")
def rythme(m, a, b, force=1.0, cle=RE, melodie=True):
    """Une mesure = 2,4 s : gros tambour sur 1 et 3, petits tambours en croches, corde sur la gamme « in »."""
    notes = [cle * r for r in (2, SOL / RE * 2, LA / RE * 2, SIb / RE * 2, 4, SIb / RE * 2, LA / RE * 2, MIb / RE * 2)]
    for i in range(int(round((b - a) / .3))):
        t = a + i * .3; k = i % 8
        if k in (0, 4): m.add(taiko(62, 1.3), t, .62 * force, rev=.25)
        elif k in (3, 6, 7): m.add(taiko(98, .6, 1.6), t, .36 * force, (-.35, .35)[i % 2], .2)
        m.add(kane(), t, (.18 if k % 2 else .09) * force, (.3, -.3)[i % 2], .1)
        if melodie and k in (0, 2, 3, 5, 6): m.add(koto(notes[(i * 3 + i // 8) % 8], 1.6, .7), t, .62 * force, (-.4, .4)[i % 2], .35)
def bande_annonce():
    tl = json.loads((ICI / "bande-annonce/timeline.json").read_text("utf8")); b = {s["id"]: s["beats"] for s in tl["scenes"]}
    m = Mix(tl["meta"]["dur"])
    rythme(m, 0, 1.2, .8, melodie=False); m.fx("choc", b["defaite"]["ko"], .9, rev=.3); m.add(taiko(60, 2), b["defaite"]["ko"], .8, rev=.4)
    m.add(bourdon(RE / 2, 7.2), 2.4, .11); m.add(souffle(RE * 2, 2.2), 2.5, .15, rev=.6); m.add(souffle(SOL * 2, 2.2), 4.9, .15, rev=.6)
    for i, f in enumerate((RE * 2, LA * 2, SIb * 2, LA * 2, SOL * 2, MIb * 2, RE * 2)): m.add(koto(f, 2.4), 2.4 + i * .6, .8, (-.4, .4)[i % 2], .45)
    rythme(m, 7.2, 9.6, .6)
    for i, (n, c) in enumerate((("homura", RE), ("shiden", RE), ("setsu", RE * 1.122), ("kage", RE * 1.122))):
        a = 9.6 + i * 4.8; rythme(m, a, a + 4.8, .72 + .05 * i, c); m.add(bourdon(c / 2, 4.8), a, .1)
        for k in ("un", "deux"): m.fx("foudre", b[n][k], .45); m.fx("choc", b[n][k] + .02, .62, rev=.25)
    rythme(m, 28.8, 32.4, .95, RE * 1.26)
    for t in b["montee"].values(): m.fx("lame", t, .55); m.add(taiko(70, 1), t, .6)
    m.coupe(32.4, b["eveil"]["eveil"] - .05, .04)
    m.add(taiko(66, 1), b["eveil"]["eveil"], .5, rev=.5); m.add(souffle(RE * 4, 1.6), 33.0, .1, rev=.7)
    c = b["ultime"]["choc"]; m.fx("foudre", c, 1.0); m.fx("choc", c + .02, 1.7, rev=.4); m.add(taiko(56, 2.4, 1.8), c, 1.5, rev=.4)
    g = b["titre"]["gong"]; m.add(gong(), g, .3, rev=.5); m.add(taiko(66), g, .6, rev=.4); m.add(bourdon(RE / 2, 4.6), g, .1)
    for i, f in enumerate((RE * 2, SOL * 2, SIb * 2, RE * 4, LA * 2, RE * 2)): m.add(koto(f, 2.4, .7), g + .3 + i * .6, .95, (-.4, .4)[i % 2], .45)
    m.rendre(ICI / "bande-annonce/son.wav")
def accueil():
    m = Mix(21.6)
    for a, b, k, c in ((0, 3.6, .5, RE), (3.6, 7.2, .65, RE), (7.2, 10.8, .75, RE * 1.122), (10.8, 15.6, .8, RE), (15.6, 18.0, .85, RE * 1.26)): rythme(m, a, b, k, c); m.add(bourdon(c / 2, b - a + .4), a, .1)
    rythme(m, 19.2, 20.1, .8, RE * 1.26)
    for t in (.5, .8, 1.13, 4.67, 4.9, 5.07, 8.77, 9.03, 9.43, 13.1, 13.3): m.fx("choc", t, .28)  # coups portés
    for t in (1.37, 5.2, 9.83, 13.47): m.fx("choc", t, .6, rev=.25)  # quatrièmes coups
    m.fx("choc", 2.87, .75, rev=.3); m.fx("foudre", 8.0, .5, rev=.3); m.fx("choc", 11.37, .85, rev=.3); m.add(taiko(58, 2), 12.8, .9, rev=.4)
    m.add(taiko(66, 1.2), 18.47, .8, rev=.5); m.add(souffle(RE * 4, 1.5), 18.47, .1, rev=.7)
    m.coupe(20.12, 20.26, .03); m.fx("foudre", 20.3, 1.0); m.fx("choc", 20.32, 1.7, rev=.4); m.add(taiko(56, 1.3, 1.8), 20.3, 1.5, rev=.4)
    m.rendre(ICI / "accueil/son.wav")
if __name__ == "__main__": globals()[sys.argv[1].replace("-", "_")]()
