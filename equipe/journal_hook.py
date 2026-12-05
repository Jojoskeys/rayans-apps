"""Hook Claude Code : ajoute UNE ligne au journal d'activité de l'équipe (lu par la page « L'équipe en direct »).

Lit le JSON de l'événement sur stdin, écrit dans <dossier>/activite/<AAAA-MM-JJ>.jsonl.
Ne bloque jamais : sort toujours avec le code 0, toute erreur est avalée.
Ne journalise que des résumés courts et sûrs : jamais le contenu d'un fichier, d'un prompt ou d'une sortie.
Pour couper : retirer les hooks « journal_hook.py » de ~/.claude/settings.json (voir README).
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
from pathlib import Path

MAX = 90

# Suites qui ressemblent à une clé ou un jeton : préfixes connus, longues suites alphanumériques, hexadécimal.
MASQUES = [
    re.compile(r"(?i)\b(sk|pk|ghp|gho|ghs|github_pat|xox[a-z]|AKIA|AIza|ya29|glpat)[-_A-Za-z0-9]{8,}"),
    re.compile(r"(?i)(password|passwd|mot de passe|mdp|secret|token|api[_-]?key|apikey|authorization|bearer)\s*[=:]?\s*\S+"),
    re.compile(r"[A-Za-z0-9+/_\-]{24,}={0,2}"),
    re.compile(r"\b[0-9a-fA-F]{20,}\b"),
]


def masquer(texte: str) -> str:
    for m in MASQUES:
        texte = m.sub("***", texte)
    return texte


def court(texte, n: int = MAX) -> str:
    t = " ".join(str(texte or "").split())
    t = masquer(t)
    return t if len(t) <= n else t[: n - 1] + "…"


def nom_outil(outil: str) -> str:
    """Nom d'outil : jamais masqué (les noms d'outils MCP sont longs), juste filtré."""
    return re.sub(r"[^A-Za-z0-9_.:-]", "", str(outil or ""))[:80]


def nom_fichier(chemin) -> str:
    s = str(chemin or "").replace("\\", "/").rstrip("/")
    return court(s.rsplit("/", 1)[-1], 60)


def resume(outil: str, entree: dict) -> str:
    """Résumé court et sûr de l'action. Jamais de contenu de fichier."""
    if not isinstance(entree, dict):
        entree = {}
    if outil == "Bash" or outil == "PowerShell":
        return court(entree.get("description") or entree.get("command"), 80)
    if outil in ("Read", "Edit", "Write", "MultiEdit", "NotebookEdit"):
        return nom_fichier(entree.get("file_path") or entree.get("notebook_path"))
    if outil in ("Grep", "Glob"):
        return court(entree.get("pattern"), 60)
    if outil == "WebSearch":
        return court(entree.get("query"))
    if outil == "WebFetch":
        m = re.match(r"https?://([^/\s]+)", str(entree.get("url", "")))
        return m.group(1)[:60] if m else ""
    if outil in ("Agent", "Task"):
        d = court(entree.get("description"), 70)
        t = court(entree.get("subagent_type"), 30)
        return f"{t} : {d}" if t else d
    if outil.startswith("mcp__"):
        return nom_outil(outil)[5:].replace("__", " : ", 1)[:70]
    return ""


def dossier() -> Path:
    env = os.environ.get("EQUIPE_DOSSIER")
    return Path(env) if env else Path.home() / "Documents" / "Rayan's Équipe"


def ligne(d: dict, maintenant: float | None = None) -> dict:
    ev = str(d.get("hook_event_name") or "")
    outil = str(d.get("tool_name") or "")
    cwd = str(d.get("cwd") or "").replace("\\", "/").rstrip("/")
    projet = cwd.rsplit("/", 1)[-1] if cwd else ""
    agent_id = str(d.get("agent_id") or "")
    role = str(d.get("agent_type") or "") if agent_id or ev.startswith("Subagent") else ""
    if ev.startswith("Subagent") and not agent_id:
        agent_id = str(d.get("subagent_id") or d.get("agent_id") or "")
    if ev == "UserPromptSubmit":
        txt = "nouvelle demande"
    elif ev in ("SessionStart", "SessionEnd"):
        txt = court(d.get("source") or d.get("reason") or "", 30)
    elif ev == "SubagentStop":
        txt = "terminé"
    elif ev == "SubagentStart":
        txt = "démarre"
    elif ev == "Stop":
        txt = "attend"
    else:
        txt = resume(outil, d.get("tool_input"))
    res = {
        "t": round(maintenant if maintenant is not None else time.time(), 2),
        "ev": court(ev, 30),
        "sid": nom_outil(d.get("session_id"))[:40],
        "projet": court(projet, 40),
        "agent": nom_outil(agent_id)[:40],
        "role": nom_outil(role)[:40] if agent_id else "directeur",
        "outil": nom_outil(outil),
        "texte": txt,
        "echec": ev == "PostToolUseFailure",
    }
    if outil in ("Agent", "Task") and isinstance(d.get("tool_input"), dict):
        res["cible"] = court(d["tool_input"].get("subagent_type"), 30)
        res["mission"] = court(d["tool_input"].get("description"), 90)
    return res


def ecrire(l: dict, base: Path | None = None) -> None:
    rep = (base or dossier()) / "activite"
    rep.mkdir(parents=True, exist_ok=True)
    jour = time.strftime("%Y-%m-%d", time.localtime(l["t"]))
    with open(rep / f"{jour}.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(l, ensure_ascii=False) + "\n")


def main() -> int:
    try:
        brut = sys.stdin.buffer.read(200_000).decode("utf-8", "replace")
        d = json.loads(brut)
        if isinstance(d, dict) and d.get("hook_event_name"):
            ecrire(ligne(d))
    except BaseException:  # noqa: BLE001 : ne jamais gêner Claude Code
        pass
    return 0


if __name__ == "__main__":
    main()
    sys.exit(0)
