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
