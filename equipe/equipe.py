"""Rayan's Équipe : la file de validation des agents Claude, pour tous les projets.

Les agents (lancés par /equipe dans Claude Code, le jour ou la nuit) ne touchent à rien de partagé :
ils déposent des propositions ici. Rien n'est appliqué tant que Rayan n'a pas cliqué sur Approuver.

  python equipe.py proposer <fiche.json>                  déposer une proposition (agents)
  python equipe.py etat [--projet P] [--etat E] [--json]  ce qui attend, ce qui est approuvé… (Claude)
  python equipe.py marquer <projet> <id> <etat> [--note "…"]
  python equipe.py page                                   la page sur http://127.0.0.1:8766

Une fiche (JSON) : projet, agent, type (code, asset, idee, doc), titre, resume, et si besoin pourquoi,
risques, tests, branche (pour du code fait sur une branche locale), fichiers (liste), pieces (chemins
d'images ou de fichiers à joindre, copiés dans la file).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import time
import unicodedata
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

ICI = Path(__file__).resolve().parent
PORT = int(os.environ.get("EQUIPE_PORT", "8766"))
TYPES = ("code", "asset", "idee", "doc")
ETATS = ("attente", "approuvee", "refusee", "changements", "appliquee")
CHAMPS_TEXTE = ("pourquoi", "risques", "tests", "branche", "difference")
CHIFFRES_PITCH = ("rang", "joueurs", "likes", "votes_jour", "comparables")
MAX_PIECE = 50 * 1024 * 1024


def dossier() -> Path:
    env = os.environ.get("EQUIPE_DOSSIER")
    if env:
        return Path(env)
    return Path.home() / "Documents" / "Rayan's Équipe"


def slug(texte: str, n: int = 40) -> str:
    sans_accents = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z0-9]+", "-", sans_accents.lower()).strip("-")
    return (s[:n].strip("-")) or "proposition"


NOM_OK = re.compile(r"[a-z0-9][a-z0-9-]{0,60}")


# ----- Fiches --------------------------------------------------------------------------------------

def verifier(f: dict) -> list[str]:
    pb = []
    if not isinstance(f.get("projet"), str) or not NOM_OK.fullmatch(f["projet"]):
        pb.append("projet : identifiant court (minuscules, chiffres, tirets), ex. throw-a-streamer")
    if not isinstance(f.get("agent"), str) or not NOM_OK.fullmatch(f["agent"]):
        pb.append("agent : nom de l'agent (minuscules, chiffres, tirets)")
    if f.get("type") not in TYPES:
        pb.append(f"type parmi {list(TYPES)}")
    for k in ("titre", "resume"):
        if not str(f.get(k, "")).strip():
            pb.append(f"{k} vide")
    if f.get("type") == "code" and not str(f.get("branche", "")).strip():
        pb.append("branche : une proposition de code doit nommer sa branche locale")
    for k in ("fichiers", "pieces"):
        if k in f and not (isinstance(f[k], list) and all(isinstance(x, str) for x in f[k])):
            pb.append(f"{k} : liste de chemins")
    return pb


def chemin_fiche(projet: str, ident: str) -> Path:
    if not NOM_OK.fullmatch(projet) or not NOM_OK.fullmatch(ident):
        raise ValueError("projet ou id invalide")
    return dossier() / projet / ident / "fiche.json"


def lire(p: Path) -> dict:
    return json.loads(p.read_text("utf-8"))


def ecrire(p: Path, f: dict) -> None:
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(f, ensure_ascii=False, indent=2), "utf-8")
    tmp.replace(p)


def proposer(f: dict, base: Path | None = None) -> str:
    pb = verifier(f)
    if pb:
        raise ValueError("Fiche incomplète :\n- " + "\n- ".join(pb))
    ident = time.strftime("%Y%m%d-%H%M") + "-" + slug(f["titre"])
    rep = dossier() / f["projet"] / ident
    n = 2
    while rep.exists():
        rep = dossier() / f["projet"] / f"{ident}-{n}"
        n += 1
    rep.mkdir(parents=True)
    pieces = []
    for src in f.get("pieces", []):
        p = Path(src) if Path(src).is_absolute() or base is None else base / src
        if not p.is_file() or p.stat().st_size > MAX_PIECE:
            continue
        nom = re.sub(r"[^A-Za-z0-9._-]+", "_", p.name)
        shutil.copy2(p, rep / nom)
        pieces.append(nom)
    fiche = {
        "id": rep.name,
        "projet": f["projet"],
        "agent": f["agent"],
        "type": f["type"],
        "titre": f["titre"].strip(),
        "resume": f["resume"].strip(),
        **{k: str(f[k]).strip() for k in CHAMPS_TEXTE if str(f.get(k, "")).strip()},
        "fichiers": f.get("fichiers", []),
        "pieces": pieces,
        **({"marche": {k: f["marche"][k] for k in CHIFFRES_PITCH if k in f["marche"]}}
           if isinstance(f.get("marche"), dict) else {}),
        "etat": "attente",
        "note": "",
        "cree": time.strftime("%Y-%m-%d %H:%M"),
        "maj": time.strftime("%Y-%m-%d %H:%M"),
    }
    ecrire(rep / "fiche.json", fiche)
    return rep.name


def toutes(projet: str | None = None, etat: str | None = None) -> list[dict]:
    racine = dossier()
    if not racine.exists():
        return []
    res = []
    for p in racine.glob("*/*/fiche.json"):
        try:
            f = lire(p)
        except (OSError, json.JSONDecodeError):
            continue
        if projet and f.get("projet") != projet:
            continue
        if etat and f.get("etat") != etat:
            continue
        res.append(f)
    res.sort(key=lambda f: f.get("id", ""), reverse=True)
    return res


def marquer(projet: str, ident: str, etat: str, note: str | None = None,
            titre: str | None = None, resume: str | None = None) -> dict:
    if etat not in ETATS:
        raise ValueError(f"etat parmi {list(ETATS)}")
    p = chemin_fiche(projet, ident)
    f = lire(p)
    f["etat"] = etat
    if titre and titre.strip():  # « Modifier et approuver »
        f["titre"] = titre.strip()[:300]
    if resume and resume.strip():
        f["resume"] = resume.strip()[:8000]
    if note is not None:
        f["note"] = note.strip()[:4000]
    f["maj"] = time.strftime("%Y-%m-%d %H:%M")
    ecrire(p, f)
    return f


# ----- Activité des agents (journal écrit par journal_hook.py) -------------------------------------

ATTENTE_APRES = 90      # secondes sans événement : un agent « travaille » passe à « attend »
DIRECTEUR_FINI_APRES = 3 * 3600
SOUS_AGENT_FINI_APRES = 600   # un sous-agent silencieux depuis 10 min est considéré fini


def lire_activite(depuis: int = 0, jour: str | None = None) -> tuple[list[dict], int]:
    """Événements du jour à partir de la ligne `depuis` ; renvoie (événements, prochain curseur)."""
    p = dossier() / "activite" / f"{jour or time.strftime('%Y-%m-%d')}.jsonl"
    if not p.is_file():
        return [], 0
    evs: list[dict] = []
    n = 0
    try:
        with open(p, encoding="utf-8", errors="replace") as fh:
            for n, brut in enumerate(fh, 1):
                if n <= depuis:
                    continue
                try:
                    e = json.loads(brut)
                except json.JSONDecodeError:
                    continue
                if isinstance(e, dict) and "t" in e:
                    e["n"] = n
                    evs.append(e)
    except OSError:
        return [], depuis
    return evs, n


def etat_agents(evs: list[dict], maintenant: float | None = None) -> list[dict]:
    """Un agent par session (directeur) et par sous-agent, avec statut travaille / attend / fini."""
    now = maintenant if maintenant is not None else time.time()
    agents: dict[tuple, dict] = {}
    missions: dict[tuple, list[str]] = {}
    for e in evs:
        sid, aid, ev = e.get("sid", ""), e.get("agent", ""), e.get("ev", "")
        cle = (sid, aid)
        a = agents.get(cle)
        if a is None:
            a = agents[cle] = {
                "id": f"{sid}:{aid}" if aid else sid, "sid": sid, "projet": e.get("projet", ""),
                "role": e.get("role") or ("directeur" if not aid else "agent"),
                "directeur": not aid, "parent": sid if aid else "", "mission": "",
                "debut": e["t"], "dernier": e["t"], "actions": 0, "action": "", "outil": "",
                "fini": False, "attend": False, "echecs": 0,
            }
            if aid:
                file = missions.get((sid, a["role"]))
                if file:
                    a["mission"] = file.pop(0)
        if e.get("role") and not a["directeur"]:
            a["role"] = e["role"]
        a["dernier"] = e["t"]
        if e.get("projet"):
            a["projet"] = e["projet"]
        if ev in ("PreToolUse", "PostToolUse", "PostToolUseFailure"):
            if ev == "PreToolUse":
                a["actions"] += 1
                a["action"], a["outil"] = e.get("texte", ""), e.get("outil", "")
                if e.get("cible"):
                    missions.setdefault((sid, e["cible"]), []).append(e.get("mission", ""))
            if ev == "PostToolUseFailure":
                a["echecs"] += 1
            a["fini"] = a["attend"] = False
        elif ev in ("UserPromptSubmit", "SubagentStart", "SessionStart"):
            a["fini"] = a["attend"] = False
            a["action"] = {"UserPromptSubmit": "reçoit une demande", "SubagentStart": "démarre",
                           "SessionStart": "session ouverte"}[ev]
            if ev == "SessionStart":
                a["attend"] = True
        elif ev == "Stop":
            a["attend"], a["action"], a["outil"] = True, "attend la suite", ""
        elif ev in ("SubagentStop", "SessionEnd"):
            a["fini"], a["action"], a["outil"] = True, "terminé", ""
            if ev == "SessionEnd":  # la session finie, ses sous-agents le sont aussi
                for (s, _), b in agents.items():
                    if s == sid:
                        b["fini"] = True
    res = []
    for a in agents.values():
        age = now - a["dernier"]
        if a["fini"]:
            statut = "fini"
        elif age > (DIRECTEUR_FINI_APRES if a["directeur"] else SOUS_AGENT_FINI_APRES):
            statut = "fini"
        elif a["attend"] or age > ATTENTE_APRES:
            statut = "attend"
        else:
            statut = "travaille"
        a["statut"], a["age"] = statut, round(age, 1)
        a["duree"] = round(a["dernier"] - a["debut"] if statut == "fini" else now - a["debut"], 1)
        del a["fini"], a["attend"]
        res.append(a)
    res.sort(key=lambda a: (not a["directeur"], a["debut"]))
    return res


# ----- Page ----------------------------------------------------------------------------------------

TYPES_PIECES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
                ".webp": "image/webp", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8",
                ".diff": "text/plain; charset=utf-8", ".patch": "text/plain; charset=utf-8",
                ".mp4": "video/mp4", ".webm": "video/webm"}


class Page(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _envoyer(self, code: int, corps: bytes, type_: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", type_)
        self.send_header("Content-Length", str(len(corps)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(corps)

    def _json(self, obj, code=200):
        self._envoyer(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _hote_ok(self) -> bool:
        hote = (self.headers.get("Host") or "").split(":")[0]
        return hote in ("127.0.0.1", "localhost")

    def do_GET(self):
        if not self._hote_ok():
            return self._envoyer(403, b"", "text/plain")
        u = urlparse(self.path)
        if u.path == "/":
            return self._envoyer(200, (ICI / "page.html").read_bytes(), "text/html; charset=utf-8")
        if u.path == "/api/activite":
            try:
                depuis = max(0, int(parse_qs(u.query).get("depuis", ["0"])[0]))
            except ValueError:
                depuis = 0
            evs, suivant = lire_activite(depuis)
            return self._json({"evenements": evs, "suivant": suivant, "maintenant": time.time()})
        if u.path == "/api/agents":
            evs, _ = lire_activite(0)
            return self._json({"agents": etat_agents(evs), "maintenant": time.time()})
        if u.path == "/api/fiches":
            return self._json(toutes())
        if u.path.startswith("/api/") and u.path[5:] in ROUTES_CONTROLE:
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            try:
                return self._json(ROUTES_CONTROLE[u.path[5:]](q))
            except (OSError, ValueError) as e:
                return self._json({"erreur": str(e)}, 502 if isinstance(e, OSError) else 400)
        m = re.fullmatch(r"/piece/([a-z0-9-]+)/([a-z0-9-]+)/([A-Za-z0-9._-]+)", u.path)
        if m:
            projet, ident, nom = m.groups()
            nom = unquote(nom)
            try:
                f = lire(chemin_fiche(projet, ident))
            except (OSError, ValueError, json.JSONDecodeError):
                return self._envoyer(404, b"", "text/plain")
            ext = Path(nom).suffix.lower()
            if nom not in f.get("pieces", []) or ext not in TYPES_PIECES:
                return self._envoyer(404, b"", "text/plain")
            return self._envoyer(200, (chemin_fiche(projet, ident).parent / nom).read_bytes(), TYPES_PIECES[ext])
        self._envoyer(404, b"", "text/plain")

    def do_POST(self):
        if not self._hote_ok() or self.headers.get("Origin") not in (None, f"http://127.0.0.1:{PORT}",
                                                                      f"http://localhost:{PORT}"):
            return self._envoyer(403, b"", "text/plain")
        chemin = urlparse(self.path).path
        if chemin not in ("/api/marquer", "/api/lead", "/api/demande", "/api/reglage"):
            return self._envoyer(404, b"", "text/plain")
        n = int(self.headers.get("Content-Length") or 0)
        try:
            d = json.loads(self.rfile.read(min(n, 100_000)) or b"{}")
            if chemin == "/api/marquer":
                if d.get("etat") not in ("attente", "approuvee", "refusee", "changements"):
                    raise ValueError("état refusé")
                f = marquer(str(d.get("projet")), str(d.get("id")), d["etat"], str(d.get("note", "")),
                            d.get("titre"), d.get("resume"))
            elif chemin == "/api/lead":
                f = controle.demander(d.get("texte", ""), str(d.get("projet") or ""))
            elif chemin == "/api/demande":
                if d.get("etat") not in (None, "annulee", "en_file"):
                    raise ValueError("état refusé")
                f = controle.marquer_demande(str(d.get("id")), d.get("etat"), None, d.get("lu"))
            else:
                f = controle.changer_reglage(str(d.get("cle")), d.get("valeur"))
        except (OSError, ValueError, KeyError, TypeError, json.JSONDecodeError) as e:
            return self._json({"erreur": str(e)}, 400)
        self._json(f)


import controle  # noqa: E402  (après les fonctions dont il se sert)

ROUTES_CONTROLE = {
    "jeux": lambda q: controle.jeux(),
    "roles": lambda q: controle.roles(),
    "demandes": lambda q: controle.demandes(),
    "reglages": lambda q: {**controle.reglages(), "etapes": controle.ETAPES},
    "bibliotheque": lambda q: controle.bibliotheque(),
    "note": lambda q: {"texte": controle.lire_note(q.get("projet", ""), q.get("chemin", ""))},
    "marche": lambda q: controle.marche(q.get("forcer") == "1"),
    "concurrents": lambda q: controle.concurrents(q.get("projet", ""), q.get("forcer") == "1"),
    "stats-jeu": lambda q: controle.stats_jeu(int(q.get("universe", "0"))),
}


def page(ouvrir: bool = True) -> None:
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Page)
    url = f"http://127.0.0.1:{PORT}"
    print(f"Rayan's Équipe : {url}  (Ctrl+C pour arrêter)")
    if ouvrir:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


# ----- Ligne de commande ---------------------------------------------------------------------------

def main(argv=None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Rayan's Équipe")
    sp = ap.add_subparsers(dest="cmd", required=True)
    a = sp.add_parser("proposer")
    a.add_argument("fiche")
    a = sp.add_parser("etat")
    a.add_argument("--projet")
    a.add_argument("--etat", choices=ETATS)
    a.add_argument("--json", action="store_true")
    a = sp.add_parser("marquer")
    a.add_argument("projet")
    a.add_argument("id")
    a.add_argument("etat", choices=ETATS)
    a.add_argument("--note")
    a = sp.add_parser("demandes", help="les demandes faites au Lead depuis la page")
    a.add_argument("--etat", choices=("en_file", "en_cours", "fait", "annulee"))
    a = sp.add_parser("demande", help="mettre à jour une demande (le Lead la prend, y répond)")
    a.add_argument("id")
    a.add_argument("etat", choices=("en_file", "en_cours", "fait", "annulee"))
    a.add_argument("--reponse")
    a = sp.add_parser("marche", help="les jeux Roblox de la même catégorie qu'un de nos jeux (pour l'agent marché)")
    a.add_argument("projet")
    a.add_argument("--json", action="store_true")
    a = sp.add_parser("reglage", help="lire un réglage (studios : off, 1, 2, tous)")
    a.add_argument("cle", choices=("studios", "nom", "pause"))
    a = sp.add_parser("page")
    a.add_argument("--sans-navigateur", action="store_true")
    args = ap.parse_args(argv)

    try:
        if args.cmd == "proposer":
            p = Path(args.fiche)
            print("Déposée :", proposer(lire(p), p.parent))
        elif args.cmd == "etat":
            fs = toutes(args.projet, args.etat)
            if args.json:
                print(json.dumps(fs, ensure_ascii=False, indent=2))
            else:
                for f in fs:
                    note = f"  note : {f['note']}" if f.get("note") else ""
                    print(f"[{f['etat']}] {f['projet']} / {f['id']} ({f['agent']}, {f['type']}) {f['titre']}{note}")
                if not fs:
                    print("Rien.")
        elif args.cmd == "marquer":
            f = marquer(args.projet, args.id, args.etat, args.note)
            print(f"{f['id']} : {f['etat']}")
        elif args.cmd == "demandes":
            ds = [d for d in controle.demandes() if not args.etat or d["etat"] == args.etat]
            for d in ds:
                print(f"[{d['etat']}] {d['id']} ({d['projet'] or 'tous'}) {d['texte']}")
            if not ds:
                print("Rien.")
        elif args.cmd == "demande":
            d = controle.marquer_demande(args.id, args.etat, args.reponse)
            print(f"{d['id']} : {d['etat']}")
        elif args.cmd == "marche":
            c = controle.concurrents(args.projet)
            if args.json:
                print(json.dumps(c, ensure_ascii=False, indent=2))
            else:
                print(f"Catégorie de {args.projet} : {c['genre'] or '?'} ({c['part']} % des joueurs du classement)"
                      f" · mots-clés : {', '.join(c['mots']) or 'aucun'}")
                print(f"{len(c['jeux'])} jeux du classement Roblox de la même catégorie (lu le "
                      f"{time.strftime('%d/%m %H:%M', time.localtime(c['lu']))}) :")
                for g in c["jeux"]:
                    likes = f"{g['likes']} %" if g["likes"] is not None else "?"
                    proche = f"  [concurrent direct : {', '.join(g['proche'])}]" if g["proche"] else ""
                    print(f"- {g['nom']} : {g['joueurs']} joueurs, {likes} de likes, {g['votes']} votes, "
                          f"{g['genre']} · {' ; '.join(g['classements'])} · "
                          f"https://www.roblox.com/games/{g['placeId']}{proche}")
        elif args.cmd == "reglage":
            print(controle.reglages()[args.cle])
        elif args.cmd == "page":
            page(not args.sans_navigateur)
    except (ValueError, OSError, json.JSONDecodeError) as e:
        print(e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
