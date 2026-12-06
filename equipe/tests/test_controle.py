import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import controle  # noqa: E402
import equipe  # noqa: E402


class TestControle(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        os.environ["EQUIPE_DOSSIER"] = str(Path(self.tmp.name) / "file")
        self.projet = Path(self.tmp.name) / "jeu"
        (self.projet / "docs" / "equipe").mkdir(parents=True)
        (self.projet / ".claude" / "agents").mkdir(parents=True)
        equipe.dossier().mkdir(parents=True)
        equipe.ecrire(controle.chemin_reglages(), {"jeux": {"jeu-test": {"nom": "Jeu", "dossier": str(self.projet)}}})

    def tearDown(self):
        os.environ.pop("EQUIPE_DOSSIER", None)
        self.tmp.cleanup()

    def test_demandes(self):
        d = controle.demander("Fais une vignette", "jeu-test")
        self.assertEqual(d["etat"], "en_file")
        controle.marquer_demande(d["id"], "fait", "C'est fait")
        d2 = controle.demandes()[0]
        self.assertEqual((d2["etat"], d2["reponse"], d2["lu"]), ("fait", "C'est fait", False))
        controle.marquer_demande(d["id"], lu=True)
        self.assertTrue(controle.demandes()[0]["lu"])
        with self.assertRaises(ValueError):
            controle.demander("   ")
        with self.assertRaises(ValueError):
            controle.marquer_demande(d["id"], "nimporte")

    def test_reglages(self):
        self.assertEqual(controle.reglages()["studios"], "1")
        controle.changer_reglage("studios", "off")
        controle.changer_reglage("pause", True)
        controle.changer_reglage("etape", {"projet": "jeu-test", "etape": 3})
        r = controle.reglages()
        self.assertEqual((r["studios"], r["pause"], r["jeux"]["jeu-test"]["etape"]), ("off", True, 3))
        self.assertEqual(r["jeux"]["jeu-test"]["nom"], "Jeu")  # le reste du jeu est gardé
        with self.assertRaises(ValueError):
            controle.changer_reglage("studios", "99")
        with self.assertRaises(ValueError):
            controle.changer_reglage("autre", 1)

    def test_sprint(self):
        (self.projet / "docs" / "equipe" / "SPRINT.md").write_text(
            "# Sprint 1 : la base\n\n## Objectif\nTout finir.\n\n## Stories\n\n| Ordre | Story | Taille | État |\n|---|---|---|---|\n"
            "| 1 | US-B01 · Menus | M | fait (le 05/12) |\n| 2 | US-B02 · Lancer | S | en cours |\n\n---\n\n# Sprint 2\n| 1 | US-X · Autre | S | fait |\n",
            "utf-8")
        s = controle.lire_sprint(self.projet)
        self.assertEqual(s["titre"], "Sprint 1 : la base")
        self.assertEqual(s["objectif"], "Tout finir.")
        self.assertEqual(len(s["stories"]), 2)
        self.assertEqual(s["faites"], 1)

    def test_bibliotheque_et_securite(self):
        (self.projet / "DA.md").write_text("# Direction\nun deux trois", "utf-8")
        (self.projet / "docs" / "Secrets.md").write_text("cle", "utf-8")
        (self.projet / "CLAUDE.local.md").write_text("prive", "utf-8")
        (self.projet / ".claude" / "agents" / "artiste.md").write_text("---\nname: artiste\ndescription: dessine\n---\n", "utf-8")
        (self.projet / "docs" / "equipe" / "artiste.md").write_text("# Leçons\n- pas de blanc sur jaune\n- autre\n", "utf-8")
        notes = {n["chemin"] for n in controle.bibliotheque()}
        self.assertIn("DA.md", notes)
        self.assertNotIn("docs/Secrets.md", notes)
        self.assertNotIn("CLAUDE.local.md", notes)
        self.assertIn("un deux", controle.lire_note("jeu-test", "DA.md"))
        for mauvais in ("../jeu/DA.md", "CLAUDE.local.md", "docs/Secrets.md", "C:/Windows/win.ini"):
            with self.assertRaises(ValueError):
                controle.lire_note("jeu-test", mauvais)
        r = controle.roles()
        self.assertEqual((r[0]["role"], r[0]["lecons"]), ("artiste", 2))

    def test_pitch_avec_chiffres(self):
        ident = equipe.proposer({"projet": "jeu-test", "agent": "marche", "type": "idee", "titre": "Gâteaux", "resume": "Un jeu.",
                                 "difference": "PNJ", "marche": {"joueurs": 12000, "likes": 95, "pirate": "x"}})
        f = equipe.lire(equipe.chemin_fiche("jeu-test", ident))
        self.assertEqual(f["marche"], {"joueurs": 12000, "likes": 95})
        self.assertEqual(f["difference"], "PNJ")
        f = equipe.marquer("jeu-test", ident, "approuvee", "", titre="Gâteaux 2", resume="  ")
        self.assertEqual((f["titre"], f["resume"], f["etat"]), ("Gâteaux 2", "Un jeu.", "approuvee"))

    def test_concurrents(self):
        faux = {"lu": 1.0, "sorts": [
            {"nom": "Top", "jeux": [
                {"rang": 1, "universeId": 1, "nom": "Steal An Egg", "genre": "Simulation", "joueurs": 900},
                {"rang": 2, "universeId": 2, "nom": "Throw Food", "genre": "Simulation", "joueurs": 100},
                {"rang": 3, "universeId": 3, "nom": "Rivals", "genre": "Shooter", "joueurs": 1000},
                {"rang": 4, "universeId": 4, "nom": "Throw Ball Obby", "genre": "Obby & Platformer", "joueurs": 5}]},
            {"nom": "Trending", "jeux": [{"rang": 7, "universeId": 2, "nom": "Throw Food", "genre": "Simulation", "joueurs": 100}]}]}
        controle.marche, vrai = (lambda forcer=False: faux), controle.marche
        try:
            with self.assertRaises(ValueError):
                controle.concurrents("jeu-test")  # pas encore de catégorie
            controle.changer_reglage("genre", {"projet": "jeu-test", "genre": "Simulation", "mots": "Throw, capsule"})
            c = controle.concurrents("jeu-test")
        finally:
            controle.marche = vrai
        noms = [g["nom"] for g in c["jeux"]]
        self.assertEqual(noms[:2], ["Throw Food", "Throw Ball Obby"])  # concurrents directs en premier
        self.assertIn("Steal An Egg", noms)
        self.assertNotIn("Rivals", noms)
        self.assertEqual(c["jeux"][0]["classements"], ["Top #2", "Trending #7"])
        self.assertEqual(c["part"], 49.9)  # 1000 / 2005

    def test_jeux(self):
        js = controle.jeux()
        self.assertEqual(js[0]["projet"], "jeu-test")
        self.assertEqual(js[0]["nom"], "Jeu")


if __name__ == "__main__":
    unittest.main()
