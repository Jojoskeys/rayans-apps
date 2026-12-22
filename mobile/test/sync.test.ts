import { test } from "node:test";
import assert from "node:assert/strict";

// Faux téléphone (localStorage) et faux GitHub : aucun réseau.
const memoire = new Map<string, string>();
const poser = (k: string, v: unknown) => Object.defineProperty(globalThis, k, { value: v, configurable: true });
poser("localStorage", { getItem: (k: string) => memoire.get(k) ?? null, setItem: (k: string, v: string) => void memoire.set(k, v), removeItem: (k: string) => void memoire.delete(k) });
poser("navigator", { onLine: true });
poser("location", { hostname: "exemple.test" });

let pendantEnvoi = () => {};
let envois = 0;
let distant: { content: string; sha: string } | null = null;
poser("fetch", async (_url: string, init: RequestInit = {}) => {
  if (init.method !== "PUT") return distant ? Response.json({ ...distant, encoding: "base64" }) : new Response("{}", { status: 404 });
  pendantEnvoi();
  distant = { content: JSON.parse(String(init.body)).content, sha: `v${++envois}` };
  return Response.json({ content: { sha: distant.sha } });
});

test("Synchro : un changement fait pendant l'envoi reste marqué « à envoyer », puis part", async () => {
  const { setConfig, store, syncApp } = await import("../src/shared/sync.ts");
  setConfig({ repo: "a/b", token: "essai", key: Buffer.alloc(32, 7).toString("base64") });
  memoire.set("rm:data:priere", '{"a":1}');
  memoire.set("rm:dirty:priere", "1");
  pendantEnvoi = () => { memoire.set("rm:data:priere", '{"a":2}'); };
  await syncApp("priere");
  assert.equal(memoire.get("rm:data:priere"), '{"a":2}');
  assert.equal(store.isDirty("priere"), true);

  pendantEnvoi = () => {};
  await syncApp("priere");
  assert.equal(envois, 2);
  assert.equal(memoire.get("rm:data:priere"), '{"a":2}');
  assert.equal(store.isDirty("priere"), false);
});

test("Synchro : une app restée ouverte n'écrase ni ne supprime ce qui est arrivé d'un autre appareil", async () => {
  const { store } = await import("../src/shared/sync.ts");
  const { mergeText } = await import("../src/shared/merge.ts");
  const lire = () => JSON.parse(memoire.get("rm:data:revision")!);
  const db = (cartes: string[], nom = "A") => JSON.stringify({ decks: [{ id: "p", name: nom, created: 1 }], cards: cartes.map((id) => ({ id, updated: 1 })), reviews: [], settings: {} });
  distant = null;
  memoire.set("rm:data:revision", db(["a"]));
  await store.load("revision");
  // Une synchro en arrière-plan apporte la carte « b » ; l'app ouverte ne connaît que « a », et ajoute « c » puis « d ».
  memoire.set("rm:data:revision", db(["a", "b"]));
  memoire.set("rm:base:revision", db(["a", "b"]));
  store.save("revision", db(["a", "c"]));
  assert.deepEqual(lire().cards.map((c: { id: string }) => c.id).sort(), ["a", "b", "c"]);
  store.save("revision", db(["a", "c", "d"]));
  assert.deepEqual(lire().cards.map((c: { id: string }) => c.id).sort(), ["a", "b", "c", "d"]);
  // Une vraie suppression dans l'app reste une suppression.
  store.save("revision", db(["c", "d"]));
  assert.deepEqual(lire().cards.map((c: { id: string }) => c.id).sort(), ["b", "c", "d"]);
  // Paquet renommé ici, inchangé ailleurs : le nouveau nom est gardé, dans les deux sens.
  assert.equal(JSON.parse(mergeText("revision", db([]), db([], "B"), db([]))!).decks[0].name, "B");
  assert.equal(JSON.parse(mergeText("revision", db([]), db([]), db([], "B"))!).decks[0].name, "B");
});

test("Hifz : un verset changé d'un seul côté garde ce changement", async () => {
  const { mergeText } = await import("../src/shared/merge.ts");
  const v = (s: string) => JSON.stringify({ verses: { "1:1": s }, cards: {}, activity: {}, settings: {} });
  assert.equal(JSON.parse(mergeText("hifz", v("en-cours"), v("su"), v("en-cours"))!).verses["1:1"], "su");
  assert.equal(JSON.parse(mergeText("hifz", v("en-cours"), v("en-cours"), v("su"))!).verses["1:1"], "su");
});
