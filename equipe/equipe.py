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
PORT = 8766
TYPES = ("code", "asset", "idee", "doc")
ETATS = ("attente", "approuvee", "refusee", "changements", "appliquee")
CHAMPS_TEXTE = ("pourquoi", "risques", "tests", "branche")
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


def marquer(projet: str, ident: str, etat: str, note: str | None = None) -> dict:
    if etat not in ETATS:
        raise ValueError(f"etat parmi {list(ETATS)}")
    p = chemin_fiche(projet, ident)
    f = lire(p)
    f["etat"] = etat
    if note is not None:
        f["note"] = note.strip()[:4000]
    f["maj"] = time.strftime("%Y-%m-%d %H:%M")
    ecrire(p, f)
    return f


# ----- Page ----------------------------------------------------------------------------------------

TYPES_PIECES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
                ".webp": "image/webp", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8",
                ".diff": "text/plain; charset=utf-8", ".patch": "text/plain; charset=utf-8"}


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
        if u.path == "/api/fiches":
            return self._json(toutes())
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
        if urlparse(self.path).path != "/api/marquer":
            return self._envoyer(404, b"", "text/plain")
        n = int(self.headers.get("Content-Length") or 0)
        try:
            d = json.loads(self.rfile.read(min(n, 100_000)) or b"{}")
            if d.get("etat") not in ("attente", "approuvee", "refusee", "changements"):
                raise ValueError("état refusé")
            f = marquer(str(d.get("projet")), str(d.get("id")), d["etat"], str(d.get("note", "")))
        except (OSError, ValueError, KeyError, json.JSONDecodeError) as e:
            return self._json({"erreur": str(e)}, 400)
        self._json(f)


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
        elif args.cmd == "page":
            page(not args.sans_navigateur)
    except (ValueError, OSError, json.JSONDecodeError) as e:
        print(e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
