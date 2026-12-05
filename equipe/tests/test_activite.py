import io
import json
import os
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import equipe  # noqa: E402
import journal_hook as jh  # noqa: E402


def ev(t, ev_, sid="s1", agent="", role=None, **k):
    return {"t": t, "ev": ev_, "sid": sid, "agent": agent, "role": role or ("directeur" if not agent else "x"),
            "projet": "jeu", "outil": k.pop("outil", ""), "texte": k.pop("texte", ""), **k}


class TestJournalHook(unittest.TestCase):
    def test_masque_les_cles(self):
        d = {"hook_event_name": "PreToolUse", "session_id": "s", "cwd": "C:/a/projet", "tool_name": "Bash",
             "tool_input": {"command": "curl -H sk-abcdefghijklmnop12345 https://x " + "A1b2C3d4" * 6}}
        l = jh.ligne(d)
        self.assertNotIn("sk-abc", l["texte"])
        self.assertNotIn("A1b2C3d4A1b2", l["texte"])
        self.assertEqual(l["projet"], "projet")
        self.assertEqual(l["role"], "directeur")

    def test_ids_longs_conserves(self):
        sid = "704842b4-0912-49d7-8b21-cad33c6458e8"
        l = jh.ligne({"hook_event_name": "Stop", "session_id": sid, "agent_id": "a13b88aa69f7b5e8f", "agent_type": "testeur"})
        self.assertEqual((l["sid"], l["agent"], l["role"]), (sid, "a13b88aa69f7b5e8f", "testeur"))

    def test_mot_de_passe_masque(self):
        d = {"hook_event_name": "PreToolUse", "tool_name": "Bash", "tool_input": {"command": "login password=hunter2"}}
        self.assertNotIn("hunter2", jh.ligne(d)["texte"])

    def test_fichier_nom_seulement(self):
        d = {"hook_event_name": "PreToolUse", "tool_name": "Write", "cwd": "/p",
             "tool_input": {"file_path": "C:/Users/x/proj/.env".replace("/", chr(92)), "content": "SECRET=abc"}}
        l = jh.ligne(d)
        self.assertEqual(l["texte"], ".env")
        self.assertNotIn("SECRET", json.dumps(l))

    def test_sous_agent_et_agent_tool(self):
        d = {"hook_event_name": "PreToolUse", "tool_name": "Agent", "session_id": "s",
             "tool_input": {"subagent_type": "interface", "description": "Refaire le HUD", "prompt": "long secret"}}
        l = jh.ligne(d)
        self.assertEqual(l["cible"], "interface")
        self.assertNotIn("long secret", json.dumps(l))
        d = {"hook_event_name": "PreToolUse", "tool_name": "Read", "agent_id": "a1", "agent_type": "testeur",
             "tool_input": {"file_path": "/x/y.lua"}}
        l = jh.ligne(d)
        self.assertEqual((l["agent"], l["role"]), ("a1", "testeur"))

    def test_mcp(self):
        d = {"hook_event_name": "PreToolUse", "tool_name": "mcp__roblox-studio__get_console_output",
             "tool_input": {"x": "y"}}
        l = jh.ligne(d)
        self.assertIn("roblox-studio", l["texte"])
        self.assertEqual(l["outil"], "mcp__roblox-studio__get_console_output")

    def test_main_json_invalide_ne_plante_pas(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.dict(os.environ, {"EQUIPE_DOSSIER": t}):
            for brut in (b"", b"{{pas du json", b"[1,2]", b'{"x":1}', b"\xff\xfe"):
                with mock.patch.object(sys, "stdin", mock.Mock(buffer=io.BytesIO(brut))):
                    self.assertEqual(jh.main(), 0)
            self.assertFalse((Path(t) / "activite").exists())

    def test_main_ecrit_une_ligne(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.dict(os.environ, {"EQUIPE_DOSSIER": t}):
            brut = json.dumps({"hook_event_name": "Stop", "session_id": "s", "cwd": "/a/b"}).encode()
            with mock.patch.object(sys, "stdin", mock.Mock(buffer=io.BytesIO(brut))):
                self.assertEqual(jh.main(), 0)
            fichiers = list((Path(t) / "activite").glob("*.jsonl"))
            self.assertEqual(len(fichiers), 1)
            self.assertEqual(len(fichiers[0].read_text("utf-8").splitlines()), 1)


class TestEtatAgents(unittest.TestCase):
    def test_directeur_et_sous_agent(self):
        evs = [
            ev(100, "UserPromptSubmit"),
            ev(101, "PreToolUse", outil="Agent", texte="interface : HUD", cible="interface", mission="Refaire le HUD"),
            ev(102, "SubagentStart", agent="a1", role="interface"),
            ev(103, "PreToolUse", agent="a1", role="interface", outil="Edit", texte="UIKit.luau"),
        ]
        ag = equipe.etat_agents(evs, maintenant=105)
        self.assertEqual([a["role"] for a in ag], ["directeur", "interface"])
        self.assertEqual(ag[1]["parent"], "s1")
        self.assertEqual(ag[1]["mission"], "Refaire le HUD")
        self.assertEqual(ag[1]["statut"], "travaille")
        self.assertEqual(ag[1]["action"], "UIKit.luau")
        self.assertEqual(ag[1]["actions"], 1)

    def test_statuts(self):
        evs = [ev(100, "PreToolUse", outil="Bash", texte="ls"), ev(110, "Stop"),
               ev(100, "SubagentStart", agent="a", role="testeur"), ev(120, "SubagentStop", agent="a", role="testeur")]
        ag = {a["role"]: a for a in equipe.etat_agents(evs, maintenant=130)}
        self.assertEqual(ag["directeur"]["statut"], "attend")
        self.assertEqual(ag["testeur"]["statut"], "fini")
        self.assertEqual(ag["testeur"]["duree"], 20)

    def test_silence_passe_a_attend(self):
        evs = [ev(100, "PreToolUse", outil="Bash", texte="ls")]
        self.assertEqual(equipe.etat_agents(evs, maintenant=110)[0]["statut"], "travaille")
        self.assertEqual(equipe.etat_agents(evs, maintenant=300)[0]["statut"], "attend")

    def test_session_end_termine_les_sous_agents(self):
        evs = [ev(1, "SubagentStart", agent="a", role="map"), ev(2, "SessionEnd")]
        self.assertTrue(all(a["statut"] == "fini" for a in equipe.etat_agents(evs, maintenant=3)))


class TestApi(unittest.TestCase):
    def test_api(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.dict(os.environ, {"EQUIPE_DOSSIER": t}):
            for e in (ev(1, "UserPromptSubmit"), ev(2, "Stop")):
                jh.ecrire({**e, "t": __import__("time").time()}, Path(t))
            srv = equipe.ThreadingHTTPServer(("127.0.0.1", 0), equipe.Page)
            url = f"http://127.0.0.1:{srv.server_address[1]}"
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            try:
                r = json.loads(urllib.request.urlopen(url + "/api/activite?depuis=0").read())
                self.assertEqual(len(r["evenements"]), 2)
                r = json.loads(urllib.request.urlopen(url + f"/api/activite?depuis={r['suivant']}").read())
                self.assertEqual(r["evenements"], [])
                self.assertEqual(len(json.loads(urllib.request.urlopen(url + "/api/agents").read())["agents"]), 1)
                req = urllib.request.Request(url + "/api/agents", headers={"Host": "evil.example"})
                with self.assertRaises(urllib.error.HTTPError):
                    urllib.request.urlopen(req)
            finally:
                srv.shutdown()


if __name__ == "__main__":
    unittest.main()
