import { test } from "node:test";
import assert from "node:assert/strict";
import { elaguer, part, totaliser, type Dossier } from "../src/core/disque.ts";
import { dateDuTexte, nomLibre, nomPropre, nomReconnu, proposerNom } from "../src/core/nommer.ts";
import cas from "../../commun/noms-documents.cas.json" with { type: "json" };
import { parse } from "../src/core/commands.ts";

const d = (nom: string, ici: number, enfants: Dossier[] = []): Dossier => ({ nom, chemin: `/${nom}`, taille: 0, fichiers: ici ? 1 : 0, enfants, ici });

test("disque : tailles additionnées de bas en haut, plus gros d'abord, petits dossiers écartés", () => {
  const arbre = totaliser(d("racine", 10, [d("petit", 5), d("gros", 100, [d("sous", 400)]), d("vide", 0)]));
  assert.equal(arbre.taille, 515);
  assert.equal(arbre.fichiers, 4);
  const e = elaguer(arbre, 1);
  assert.deepEqual(e.enfants.map((x) => x.nom), ["gros"]);
  assert.equal(e.enfants[0].taille, 500);
  assert.equal(part(500, 515), 97);
  assert.equal(part(1, 0), 0);
});

test("nommer : exemples partagés avec Rayan's Rangement", () => {
  for (const c of cas as { fichier: string; texte: string; personnes?: string[]; attendu: string | null }[]) assert.equal(nomReconnu(c.texte, c.fichier, c.personnes), c.attendu, c.texte);
  assert.equal(proposerNom("Quittance de loyer\nPériode : mars 2026", ".PDF"), "Quittance de loyer - mars 2026.pdf");
});

test("nommer : sans mot connu, la première ligne qui ressemble à un titre ; sinon rien", () => {
  assert.equal(proposerNom("12 rue des Lilas 35000 Rennes\nCompte rendu de réunion\nblabla", ".pdf"), "Compte rendu de réunion.pdf");
  assert.equal(proposerNom("", ".pdf"), null);
  assert.equal(proposerNom("1234 5678\n@@@", ".jpg"), null);
});

test("nommer : dates, caractères interdits, noms déjà pris", () => {
  assert.equal(dateDuTexte("le 5/2/26 à Rennes"), "2026-02-05");
  assert.equal(dateDuTexte("version 99/99/9999"), null);
  assert.equal(dateDuTexte("Fait en AOÛT 2025"), "août 2025");
  assert.equal(nomPropre('Facture: "EDF" / mars?. '), "Facture EDF mars");
  const pris = new Set(["Facture.pdf", "Facture (2).pdf"]);
  assert.equal(nomLibre("Facture.pdf", (n) => pris.has(n)), "Facture (3).pdf");
  assert.equal(nomLibre("Autre.pdf", (n) => pris.has(n)), "Autre.pdf");
});

test("commandes : disque, brut et nomme reconnus, avec leurs synonymes", () => {
  assert.deepEqual(parse("disque"), { tool: "disque" });
  assert.deepEqual(parse("place"), { tool: "disque" });
  assert.deepEqual(parse("brut"), { tool: "brut" });
  assert.deepEqual(parse("renommer"), { tool: "nomme" });
});
