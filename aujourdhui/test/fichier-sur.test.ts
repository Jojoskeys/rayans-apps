import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ecrireTexte, lireJson } from "../../commun/fichier-sur.ts";

test("fichier de données abîmé : mis de côté, copie de secours lue et jamais remplacée par l'abîmé", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fichier-sur-"));
  const f = path.join(dir, "sous-dossier", "d.json");
  assert.equal(lireJson(f), undefined);
  ecrireTexte(f, '{"n":1}');
  ecrireTexte(f, '{"n":2}');
  assert.deepEqual(lireJson(f), { n: 2 });
  fs.writeFileSync(f, '{"n":'); // coupure de courant pendant l'écriture
  assert.deepEqual(lireJson(f), { n: 1 });
  assert.equal(fs.readFileSync(`${f}.abime`, "utf8"), '{"n":');
  ecrireTexte(f, '{"n":3}');
  assert.equal(fs.readFileSync(`${f}.bak`, "utf8"), '{"n":1}');
  fs.rmSync(f);
  assert.deepEqual(lireJson(f), { n: 1 });
  fs.rmSync(dir, { recursive: true });
});
