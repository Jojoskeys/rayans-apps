"""Découpe une prise de Studio en plans : chaque plan commence à la fin de son clap blanc.
py -3 decoupe.py prise.mp4 plan1:durée plan2:durée ...  -> prises/<plan>.mp4 (1920x1080, 30 i/s) et prises/<plan>.png (planche)"""
import subprocess, sys, os
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); SORTIE = os.path.join(ICI, "prises")
prise, plans = sys.argv[1], [p.split(":") for p in sys.argv[2:]]
FPS = 60
brut = subprocess.run(["ffmpeg", "-v", "error", "-i", prise, "-vf", f"fps={FPS},scale=32:18,format=gray", "-f", "rawvideo", "-"], capture_output=True, stdin=subprocess.DEVNULL).stdout
im = np.frombuffer(brut, np.uint8).reshape(-1, 18 * 32).astype(float)
blanc = (im.min(1) > 246)
fins = [i + 1 for i in range(len(blanc) - 1) if blanc[i] and not blanc[i + 1]]
gardes = []
for f in fins:
    if not gardes or f - gardes[-1] > FPS: gardes.append(f)
print("claps", [round(f / FPS, 2) for f in gardes], "durée", round(len(im) / FPS, 1))
plans = plans[:len(gardes)]
for (nom, dur), f in zip(plans, gardes):
    s = os.path.join(SORTIE, nom)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{f / FPS + 0.02:.3f}", "-i", prise, "-t", dur, "-an", "-vf", "fps=30,scale=1920:1080:flags=lanczos", "-c:v", "libx264", "-crf", "12", "-preset", "fast", "-pix_fmt", "yuv420p", s + ".mp4"], check=True, stdin=subprocess.DEVNULL)
    n = 6
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", s + ".mp4", "-vf", f"fps={n / float(dur)},scale=480:-1,tile={n}x1", "-frames:v", "1", s + ".png"], check=True, stdin=subprocess.DEVNULL)
