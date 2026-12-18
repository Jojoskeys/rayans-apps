// Pages des mangas importés : gardées dans le téléphone seulement (IndexedDB), jamais dans le cache du service worker
// ni dans la synchro. Une page = un enregistrement ; la fiche du livre est écrite en dernier, donc un import interrompu
// ne laisse jamais un livre à moitié lisible.
import { extraire, FichierRefuse, genre, LIMITES, listerZip, mesurerImage } from "./manga-zip.ts";
import { ordreNaturel } from "./manga.ts";

export interface PageInfo { type: string; l: number; h: number }
/** `lot` : clé des pages de cet import. */
export interface Fiche { id: string; lot: string; titre: string; octets: number; pages: PageInfo[] }

const attendre = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const finir = (t: IDBTransaction) => new Promise<void>((ok, ko) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => ko(t.error); });

let ouverte: Promise<IDBDatabase> | null = null;
function base(): Promise<IDBDatabase> {
  return (ouverte ??= (async () => {
    const r = indexedDB.open("rayans-manga", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("livres", { keyPath: "id" }); r.result.createObjectStore("pages"); };
    const db = await attendre(r);
    // iOS ferme parfois la base quand l'app passe en arrière-plan : elle est rouverte au besoin.
    db.onclose = () => { ouverte = null; };
    db.onversionchange = () => { db.close(); ouverte = null; };
    return db;
  })().catch((e) => { ouverte = null; throw e; }));
}
/** Nouvel essai si la connexion a été coupée entre-temps. */
async function avecBase<T>(f: (db: IDBDatabase) => Promise<T>): Promise<T> {
  try { return await f(await base()); } catch (e) {
    if ((e as DOMException)?.name !== "InvalidStateError") throw e;
    ouverte = null;
    return f(await base());
  }
}

export const listerFiches = () => avecBase((db) => attendre(db.transaction("livres").objectStore("livres").getAll() as IDBRequest<Fiche[]>));
export async function lirePage(f: Fiche, i: number): Promise<Blob> {
  const b = await avecBase((db) => attendre(db.transaction("pages").objectStore("pages").get([f.lot, i]) as IDBRequest<ArrayBuffer | undefined>));
  if (!b) throw new Error("page absente du téléphone");
  return new Blob([b], { type: f.pages[i].type });
}
const toutLot = (lot: string) => IDBKeyRange.bound([lot, 0], [lot, Infinity]);
export const effacerFiche = (f: Fiche) => avecBase(async (db) => {
  const t = db.transaction(["livres", "pages"], "readwrite");
  // Réimporté entre-temps dans un autre onglet : la nouvelle fiche, d'un autre lot, n'est pas touchée.
  const livres = t.objectStore("livres"), r = livres.get(f.id) as IDBRequest<Fiche | undefined>;
  r.onsuccess = () => { if (r.result?.lot === f.lot) livres.delete(f.id); };
  t.objectStore("pages").delete(toutLot(f.lot));
  await finir(t);
});
const effacerLot = (lot: string) => avecBase(async (db) => { const t = db.transaction("pages", "readwrite"); t.objectStore("pages").delete(toutLot(lot)); await finir(t); });

/** Retire les pages d'imports interrompus il y a plus d'une heure (un import peut être en cours dans un autre onglet). */
export async function nettoyerRestes(maintenant: number) {
  const gardes = new Set((await listerFiches()).map((f) => f.lot));
  const lots = await avecBase(async (db) => {
    const s = db.transaction("pages").objectStore("pages");
    const trouves: string[] = [];
    // D'un lot au suivant, sans parcourir toutes les pages.
    for (let c = await attendre(s.openKeyCursor()); c;) {
      const lot = (c.key as [string, number])[0];
      trouves.push(lot);
      c = await attendre(s.openKeyCursor(IDBKeyRange.lowerBound([lot, Infinity], true)));
    }
    return trouves;
  });
  for (const lot of lots) if (!gardes.has(lot) && maintenant - Number(lot.split("-")[0]) > 3600_000) await effacerLot(lot);
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Importe une archive, ou plusieurs images qui forment un seul livre. Renvoie la fiche, et si elle était déjà là. */
export async function importer(source: File | File[], titre: string, avance: (fait: number, total: number) => void): Promise<{ fiche: Fiche; deja: boolean }> {
  const lot = `${Date.now()}-${crypto.randomUUID()}`;
  let pages: (() => Promise<Uint8Array<ArrayBuffer>>)[];
  if (Array.isArray(source)) {
    if (source.length > LIMITES.entrees || source.reduce((t, f) => t + f.size, 0) > LIMITES.total) throw new FichierRefuse("Trop d'images d'un coup : choisis-en moins.");
    if (source.some((f) => f.size > LIMITES.page)) throw new FichierRefuse("Une des images est trop lourde.");
    // Tri stable : des photos au même nom gardent l'ordre choisi.
    pages = [...source].sort((a, b) => ordreNaturel(a.name, b.name)).map((f) => async () => new Uint8Array(await f.arrayBuffer()));
  } else {
    const g = await genre(source);
    if (g === "pdf") throw new FichierRefuse("Les PDF ne sont pas encore pris en charge : il faut un CBZ, un ZIP ou des images.");
    if (g === "rar") throw new FichierRefuse("Les CBR ne sont pas pris en charge : il faut un CBZ, un ZIP ou des images.");
    if (g !== "zip") throw new FichierRefuse("Ce fichier n'est ni un CBZ, ni un ZIP, ni une image.");
    pages = (await listerZip(source)).map((e) => () => extraire(source, e));
  }
  try {
    const infos: PageInfo[] = [];
    let octets = 0, empreintes = "";
    for (const [i, lirePageSource] of pages.entries()) {
      const o = await lirePageSource();
      infos.push(mesurerImage(o));
      octets += o.byteLength;
      empreintes += hex(await crypto.subtle.digest("SHA-256", o));
      await avecBase(async (db) => { const t = db.transaction("pages", "readwrite"); t.objectStore("pages").put(o.buffer, [lot, i]); await finir(t); });
      avance(i + 1, pages.length);
    }
    const id = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(empreintes))).slice(0, 32);
    const deja = (await listerFiches()).find((f) => f.id === id);
    if (deja) { await effacerLot(lot); return { fiche: deja, deja: true }; }
    const fiche: Fiche = { id, lot, titre, octets, pages: infos };
    // Un import resté longtemps en pause a pu être nettoyé : le livre n'est publié que si toutes ses pages sont là.
    const complet = await avecBase(async (db) => {
      const t = db.transaction(["livres", "pages"], "readwrite"), r = t.objectStore("pages").count(toutLot(lot));
      r.onsuccess = () => { if (r.result === infos.length) t.objectStore("livres").put(fiche); };
      await finir(t);
      return r.result === infos.length;
    });
    if (!complet) throw new FichierRefuse("L'import a été interrompu. Recommence.");
    return { fiche, deja: false };
  } catch (e) {
    await effacerLot(lot).catch(() => {});
    throw (e as DOMException)?.name === "QuotaExceededError" ? new FichierRefuse("Plus assez de place sur le téléphone : supprime un fichier puis recommence.") : e;
  }
}
