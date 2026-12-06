"""La « salle de contrôle » de Rayan's Équipe : jeux, demandes au Lead, marché Roblox, bibliothèque, réglages.

Tout reste local (dossier de l'équipe, 127.0.0.1). Seules sorties réseau : les API publiques de Roblox
(classements, chiffres d'un jeu), lues par le serveur et gardées en cache.
"""
from __future__ import annotations

import json
import re
import subprocess
import threading
import time
import urllib.request
import uuid
from pathlib import Path

import equipe

# ----- Réglages ------------------------------------------------------------------------------------

STUDIOS = ("off", "1", "2", "tous")
ETAPES = ["Idée", "Prototype", "Contenu", "Test", "Publié", "Live"]
DEFAUT = {"nom": "Rayan", "studios": "1", "pause": False, "jeux": {}}


def chemin_reglages() -> Path:
    return equipe.dossier() / "reglages.json"


def reglages() -> dict:
    try:
        r = json.loads(chemin_reglages().read_text("utf-8"))
    except (OSError, json.JSONDecodeError):
        r = {}
    out = {**DEFAUT, **{k: v for k, v in r.items() if k in DEFAUT}}
    if not isinstance(out["jeux"], dict):
        out["jeux"] = {}
    if out["studios"] not in STUDIOS:
        out["studios"] = "1"
    return out


def changer_reglage(cle: str, valeur) -> dict:
    r = reglages()
    if cle == "studios":
        if valeur not in STUDIOS:
            raise ValueError(f"studios parmi {list(STUDIOS)}")
    elif cle == "genre":  # valeur = {"projet": ..., "genre": "Simulation", "mots": ["throw", …]}
        p = str(valeur.get("projet", ""))
        if not equipe.NOM_OK.fullmatch(p):
            raise ValueError("projet invalide")
        mots = valeur.get("mots", [])
        if isinstance(mots, str):
            mots = mots.split(",")
        jeu = r["jeux"].setdefault(p, {})
        jeu["genre"] = str(valeur.get("genre", "")).strip()[:60]
        jeu["mots"] = [m.strip().lower() for m in mots if str(m).strip()][:20]
        cle, valeur = "jeux", r["jeux"]
    elif cle == "pause":
        valeur = bool(valeur)
    elif cle == "nom":
        valeur = str(valeur).strip()[:40] or "Rayan"
    elif cle == "etape":  # valeur = {"projet": ..., "etape": n}
        p, n = str(valeur.get("projet", "")), int(valeur.get("etape", 0))
        if not equipe.NOM_OK.fullmatch(p) or not 0 <= n < len(ETAPES):
            raise ValueError("étape invalide")
        r["jeux"].setdefault(p, {})["etape"] = n
        cle, valeur = "jeux", r["jeux"]
    else:
        raise ValueError("réglage inconnu")
    r[cle] = valeur
    chemin_reglages().parent.mkdir(parents=True, exist_ok=True)
    equipe.ecrire(chemin_reglages(), r)
    return r


# ----- Demandes au Lead ----------------------------------------------------------------------------

ETATS_DEMANDE = ("en_file", "en_cours", "fait", "annulee")


def chemin_demandes() -> Path:
    return equipe.dossier() / "demandes.json"


def demandes() -> list[dict]:
    try:
        d = json.loads(chemin_demandes().read_text("utf-8"))
        return d if isinstance(d, list) else []
    except (OSError, json.JSONDecodeError):
        return []


_verrou = threading.Lock()


def _sauver_demandes(ds: list[dict]) -> None:
    chemin_demandes().parent.mkdir(parents=True, exist_ok=True)
    tmp = chemin_demandes().with_suffix(".tmp")
    tmp.write_text(json.dumps(ds, ensure_ascii=False, indent=2), "utf-8")
    tmp.replace(chemin_demandes())


def demander(texte: str, projet: str = "") -> dict:
    texte = str(texte).strip()
    if not texte:
        raise ValueError("demande vide")
    if projet and not equipe.NOM_OK.fullmatch(projet):
        raise ValueError("projet invalide")
    with _verrou:
        ds = demandes()
        d = {"id": time.strftime("%Y%m%d-%H%M%S") + f"-{len(ds) + 1}", "projet": projet, "texte": texte[:4000],
             "etat": "en_file", "reponse": "", "lu": True, "cree": time.strftime("%Y-%m-%d %H:%M"),
             "maj": time.strftime("%Y-%m-%d %H:%M")}
        ds.append(d)
        _sauver_demandes(ds)
    return d


def marquer_demande(ident: str, etat: str | None = None, reponse: str | None = None, lu: bool | None = None) -> dict:
    if etat is not None and etat not in ETATS_DEMANDE:
        raise ValueError(f"etat parmi {list(ETATS_DEMANDE)}")
    with _verrou:
        ds = demandes()
        for d in ds:
            if d["id"] == ident:
                if etat is not None:
                    d["etat"] = etat
                if reponse is not None:
                    d["reponse"] = str(reponse).strip()[:8000]
                    d["lu"] = False  # une nouvelle réponse du Lead attend d'être lue
                if lu is not None:
                    d["lu"] = bool(lu)
                d["maj"] = time.strftime("%Y-%m-%d %H:%M")
                _sauver_demandes(ds)
                return d
    raise ValueError("demande introuvable")


# ----- Jeux (projets) ------------------------------------------------------------------------------

def _git(dossier: Path, *args: str) -> str:
    try:
        r = subprocess.run(["git", "-C", str(dossier), *args], capture_output=True, text=True, encoding="utf-8",
                           timeout=5, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return r.stdout.strip() if r.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        return ""


def lire_sprint(dossier: Path) -> dict | None:
    p = dossier / "docs" / "equipe" / "SPRINT.md"
    try:
        texte = p.read_text("utf-8")
    except OSError:
        return None
    premier = texte.split("\n---", 1)[0]
    m = re.search(r"^#\s+(.+)$", premier, re.M)
    obj = re.search(r"^##\s+Objectif\s*\n+(.+?)(?:\n\n|\n##)", premier, re.S | re.M)
    stories = []
    for ligne in premier.splitlines():
        cols = [c.strip() for c in ligne.strip().strip("|").split("|")]
        if len(cols) >= 4 and re.match(r"US-\w+", cols[1] if len(cols) > 1 else ""):
            stories.append({"story": cols[1], "etat": cols[-1]})
    faites = sum(1 for s in stories if s["etat"].lower().startswith("fait"))
    return {"titre": m.group(1).strip() if m else "Sprint", "objectif": " ".join(obj.group(1).split()) if obj else "",
            "stories": stories, "faites": faites}


def jeux() -> list[dict]:
    """Un jeu par projet connu : réglages + projets des fiches et de l'activité."""
    r = reglages()
    projets = set(r["jeux"]) | {f["projet"] for f in equipe.toutes()}
    fiches = equipe.toutes()
    res = []
    for p in sorted(projets):
        cfg = r["jeux"].get(p, {})
        d = Path(cfg["dossier"]) if cfg.get("dossier") else None
        j = {"projet": p, "nom": cfg.get("nom") or p.replace("-", " ").title(), "etape": cfg.get("etape", 1),
             "genre": cfg.get("genre", ""), "mots": cfg.get("mots", []), "placeId": cfg.get("placeId"), "universeId": cfg.get("universeId"), "dossier": str(d) if d else "",
             "fiches": {e: sum(1 for f in fiches if f["projet"] == p and f["etat"] == e) for e in equipe.ETATS}}
        if d and d.is_dir():
            j["version"] = _git(d, "rev-list", "--count", "HEAD")
            j["dernier"] = _git(d, "log", "-1", "--format=%ct|%s")
            j["sprint"] = lire_sprint(d)
        res.append(j)
    return res


# ----- Équipe (rôles) ------------------------------------------------------------------------------

def _entete(texte: str) -> dict:
    m = re.match(r"---\s*\n(.*?)\n---", texte, re.S)
    out = {}
    if m:
        for ligne in m.group(1).splitlines():
            if ":" in ligne and not ligne.startswith(" "):
                k, v = ligne.split(":", 1)
                out[k.strip()] = v.strip().strip('"')
    return out


def roles() -> list[dict]:
    res = []
    for j in reglages()["jeux"].items():
        p, cfg = j
        d = Path(cfg.get("dossier", ""))
        if not cfg.get("dossier") or not (d / ".claude" / "agents").is_dir():
            continue
        for f in sorted((d / ".claude" / "agents").glob("*.md")):
            try:
                e = _entete(f.read_text("utf-8"))
            except OSError:
                continue
            lecons = d / "docs" / "equipe" / f"{f.stem}.md"
            n = 0
            if lecons.is_file():
                n = sum(1 for ligne in lecons.read_text("utf-8").splitlines() if ligne.lstrip().startswith("- "))
            res.append({"role": e.get("name", f.stem), "projet": p, "description": e.get("description", ""),
                        "modele": e.get("model", ""), "lecons": n})
    return res


# ----- Bibliothèque (les notes que lisent les agents) ----------------------------------------------

EXCLUS = re.compile(r"(secret|\.local\.|credential|token|\.env)", re.I)
MAX_NOTE = 2 * 1024 * 1024


def _notes_de(dossier: Path) -> list[Path]:
    ps: list[Path] = []
    for motif in ("*.md", "docs/**/*.md", ".claude/*.md", ".claude/agents/*.md", ".claude/skills/*/SKILL.md"):
        ps.extend(dossier.glob(motif))
    vus, res = set(), []
    for p in ps:
        rel = p.relative_to(dossier).as_posix()
        if rel in vus or EXCLUS.search(rel) or "node_modules" in rel or not p.is_file():
            continue
        vus.add(rel)
        res.append(p)
    return res


def _rubrique(rel: str) -> str:
    if rel.startswith(".claude/agents/"):
        return "Agents"
    if rel.startswith(".claude/"):
        return "Recettes et règles de l'équipe"
    if rel.startswith("docs/equipe/"):
        return "Leçons, backlog et sprint"
    if rel.startswith("docs/apprentissage/"):
        return "Apprentissage"
    if rel.startswith("docs/"):
        return "Vault du jeu"
    return "Règles et références"


def bibliotheque() -> list[dict]:
    res = []
    for p, cfg in reglages()["jeux"].items():
        d = Path(cfg.get("dossier", ""))
        if not cfg.get("dossier") or not d.is_dir():
            continue
        for f in _notes_de(d):
            rel = f.relative_to(d).as_posix()
            try:
                texte = f.read_text("utf-8", errors="replace")
            except OSError:
                continue
            titre = re.search(r"^#\s+(.+)$", texte, re.M)
            res.append({"projet": p, "chemin": rel, "titre": titre.group(1).strip() if titre else f.stem,
                        "rubrique": _rubrique(rel), "mots": len(texte.split()),
                        "maj": time.strftime("%Y-%m-%d", time.localtime(f.stat().st_mtime))})
    res.sort(key=lambda n: (n["projet"], n["rubrique"], n["chemin"]))
    return res


def lire_note(projet: str, chemin: str) -> str:
    cfg = reglages()["jeux"].get(projet)
    if not cfg or not cfg.get("dossier"):
        raise ValueError("projet inconnu")
    d = Path(cfg["dossier"]).resolve()
    autorises = {f.relative_to(Path(cfg["dossier"])).as_posix(): f for f in _notes_de(Path(cfg["dossier"]))}
    f = autorises.get(chemin)
    if f is None or not f.resolve().is_relative_to(d) or f.stat().st_size > MAX_NOTE:
        raise ValueError("note introuvable")
    return f.read_text("utf-8", errors="replace")


# ----- Marché Roblox (API publiques, en cache) -----------------------------------------------------

CACHE_MARCHE = 10 * 60
_cache: dict[str, tuple[float, object]] = {}


def _get_json(url: str, timeout: float = 12):
    req = urllib.request.Request(url, headers={"User-Agent": "rayans-equipe/1.0", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read(5_000_000))


def _icones(universes: list[int]) -> dict[int, str]:
    res: dict[int, str] = {}
    for i in range(0, len(universes), 100):
        lot = ",".join(str(u) for u in universes[i:i + 100])
        try:
            d = _get_json(f"https://thumbnails.roblox.com/v1/games/icons?universeIds={lot}&size=150x150"
                          "&format=Png&isCircular=false")
            for x in d.get("data", []):
                if x.get("imageUrl"):
                    res[x["targetId"]] = x["imageUrl"]
        except (OSError, ValueError):
            pass
    return res


def marche(forcer: bool = False) -> dict:
    """Classements Roblox (Top Playing Now, Trending…), avec l'écart de joueurs depuis la dernière lecture."""
    t, val = _cache.get("marche", (0.0, None))
    if val is not None and not forcer and time.time() - t < CACHE_MARCHE:
        return val  # type: ignore[return-value]
    d = _get_json("https://apis.roblox.com/explore-api/v1/get-sorts?sessionId="
                  f"{uuid.uuid4()}&device=computer&country=all")
    precedent_p = equipe.dossier() / "marche" / "precedent.json"
    try:
        precedent = json.loads(precedent_p.read_text("utf-8"))
    except (OSError, json.JSONDecodeError):
        precedent = {"t": 0, "joueurs": {}}
    sorts, joueurs, univers = [], {}, set()
    for s in d.get("sorts", []):
        games = s.get("games") or []
        if not games:
            continue
        lignes = []
        for rang, g in enumerate(games, 1):
            u = g.get("universeId")
            up, down = g.get("totalUpVotes") or 0, g.get("totalDownVotes") or 0
            avant = precedent["joueurs"].get(str(u))
            lignes.append({"rang": rang, "universeId": u, "placeId": g.get("rootPlaceId"), "nom": g.get("name", ""),
                           "joueurs": g.get("playerCount") or 0, "likes": round(100 * up / (up + down), 1) if up + down else None,
                           "votes": up + down, "genre": g.get("genreL1") or "",
                           "ecart": (g.get("playerCount") or 0) - avant if avant is not None else None})
            joueurs[str(u)] = g.get("playerCount") or 0
            univers.add(u)
        sorts.append({"id": s.get("sortId"), "nom": s.get("sortDisplayName") or s.get("sortId"), "jeux": lignes})
    icones = _icones(sorted(u for u in univers if u))
    for s in sorts:
        for g in s["jeux"]:
            g["icone"] = icones.get(g["universeId"], "")
    maintenant = time.time()
    if maintenant - precedent.get("t", 0) > 30 * 60:  # l'écart se mesure sur au moins 30 min
        precedent_p.parent.mkdir(parents=True, exist_ok=True)
        equipe.ecrire(precedent_p, {"t": maintenant, "joueurs": joueurs})
    val = {"sorts": sorts, "lu": maintenant, "depuis": precedent.get("t") or None}
    _cache["marche"] = (maintenant, val)
    return val


def stats_jeu(universe_id: int) -> dict:
    cle = f"jeu-{universe_id}"
    t, val = _cache.get(cle, (0.0, None))
    if val is not None and time.time() - t < 120:
        return val  # type: ignore[return-value]
    out: dict = {}
    try:
        g = _get_json(f"https://games.roblox.com/v1/games?universeIds={int(universe_id)}").get("data", [])
        if g:
            out = {"joueurs": g[0].get("playing", 0), "visites": g[0].get("visits", 0),
                   "favoris": g[0].get("favoritedCount", 0), "maj_jeu": g[0].get("updated", "")}
        v = _get_json(f"https://games.roblox.com/v1/games/votes?universeIds={int(universe_id)}").get("data", [])
        if v:
            up, down = v[0].get("upVotes", 0), v[0].get("downVotes", 0)
            out["likes"] = round(100 * up / (up + down), 1) if up + down else None
    except (OSError, ValueError):
        pass
    _cache[cle] = (time.time(), out)
    return out


def concurrents(projet: str, forcer: bool = False) -> dict:
    """Les jeux du classement Roblox de la même catégorie que le jeu (genre), et ceux dont le nom contient un de
    ses mots-clés (concurrents directs, quel que soit leur genre). Un jeu présent dans plusieurs classements
    n'apparaît qu'une fois, avec la liste des classements où il est."""
    cfg = reglages()["jeux"].get(projet)
    if cfg is None:
        raise ValueError("jeu inconnu")
    genre, mots = cfg.get("genre", ""), [m.lower() for m in cfg.get("mots", [])]
    if not genre and not mots:
        raise ValueError("ce jeu n'a pas encore de catégorie (genre) : choisis-la dans Jeux")
    m = marche(forcer)
    vus: dict = {}
    for s in m["sorts"]:
        for g in s["jeux"]:
            nom = g["nom"].lower()
            proche = [x for x in mots if x and x in nom]
            if g["genre"] != genre and not proche:
                continue
            j = vus.get(g["universeId"])
            if j is None:
                j = vus[g["universeId"]] = {**g, "classements": [], "proche": proche}
            j["classements"].append(f"{s['nom']} #{g['rang']}")
    jeux_ = sorted(vus.values(), key=lambda g: (not g["proche"], -g["joueurs"]))
    for g in jeux_:
        g.pop("rang", None)
    tous = {g["universeId"]: g for s in m["sorts"] for g in s["jeux"]}
    total = sum(g["joueurs"] for g in tous.values())
    du_genre = sum(g["joueurs"] for g in tous.values() if g["genre"] == genre)
    return {"projet": projet, "genre": genre, "mots": mots, "jeux": jeux_, "lu": m["lu"],
            "part": round(100 * du_genre / total, 1) if total else None,
            "genres": sorted({g["genre"] for g in tous.values() if g["genre"]})}
