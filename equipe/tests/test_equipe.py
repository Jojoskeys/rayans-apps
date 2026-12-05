import json
import os
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import equipe  # noqa: E402


class TestEquipe(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        os.environ["EQUIPE_DOSSIER"] = self.tmp.name
        self.base = Path(self.tmp.name)

    def tearDown(self):
        os.environ.pop("EQUIPE_DOSSIER", None)
        self.tmp.cleanup()

    def fiche(self, **k):
        f = {"projet": "jeu-test", "agent": "interface", "type": "idee", "titre": "Nouveau HUD", "resume": "Un HUD."}
        f.update(k)
        return f

    def test_proposer_et_lister(self):
        ident = equipe.proposer(self.fiche())
        fs = equipe.toutes()
        self.assertEqual(len(fs), 1)
        self.assertEqual(fs[0]["id"], ident)
        self.assertEqual(fs[0]["etat"], "attente")

    def test_fiche_incomplete(self):
        with self.assertRaises(ValueError):
            equipe.proposer(self.fiche(titre=""))
        with self.assertRaises(ValueError):
            equipe.proposer(self.fiche(type="code"))  # sans branche
        with self.assertRaises(ValueError):
            equipe.proposer(self.fiche(projet="../evil"))

    def test_pieces_copiees(self):
        img = self.base / "image.png"
        img.write_bytes(b"\x89PNG")
        ident = equipe.proposer(self.fiche(pieces=[str(img), str(self.base / "absent.png")]))
        f = equipe.toutes()[0]
        self.assertEqual(f["pieces"], ["image.png"])
        self.assertTrue((self.base / "jeu-test" / ident / "image.png").exists())

    def test_marquer(self):
        ident = equipe.proposer(self.fiche())
        equipe.marquer("jeu-test", ident, "changements", "Plus gros")
        self.assertEqual(equipe.toutes(etat="changements")[0]["note"], "Plus gros")
        with self.assertRaises(ValueError):
            equipe.marquer("jeu-test", "../x", "approuvee")

    def test_page(self):
        ident = equipe.proposer(self.fiche())
        srv = equipe.ThreadingHTTPServer(("127.0.0.1", 0), equipe.Page)
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            url = f"http://127.0.0.1:{port}"
            fs = json.loads(urllib.request.urlopen(url + "/api/fiches").read())
            self.assertEqual(fs[0]["id"], ident)
            req = urllib.request.Request(url + "/api/marquer", method="POST",
                                         data=json.dumps({"projet": "jeu-test", "id": ident,
                                                          "etat": "approuvee", "note": "ok"}).encode())
            urllib.request.urlopen(req)
            self.assertEqual(equipe.toutes()[0]["etat"], "approuvee")
            # la page ne peut pas marquer « appliquee » (seul Claude le fait)
            req = urllib.request.Request(url + "/api/marquer", method="POST",
                                         data=json.dumps({"projet": "jeu-test", "id": ident,
                                                          "etat": "appliquee"}).encode())
            with self.assertRaises(urllib.error.HTTPError):
                urllib.request.urlopen(req)
        finally:
            srv.shutdown()


if __name__ == "__main__":
    unittest.main()
