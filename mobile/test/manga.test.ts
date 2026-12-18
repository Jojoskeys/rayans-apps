import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { mergeText } from "../src/shared/merge.ts";
import {
  ajouterSerie, aReprendre, chapitreSuivant, devinerTitre, lireNombre, livresDe, MANGA_VIDE, modifierSerie, nettoyerManga, noterPosition,
  noterSuivi, positionDe, poserLivre, seriesTriees, suiviDe, supprimerLivre, supprimerSerie, tailleLisible, texteSuivi, type Livre, type MangaData,
} from "../src/shared/manga.ts";
import { crc32, extraire, genre, LIMITES, listerZip, mesurerImage } from "../src/shared/manga-zip.ts";

// ----- Fichiers fabriqués pour les tests -----------------------------------------------------------------
const png = (l: number, h: number, remplissage = 0) => {
  const o = new Uint8Array(33 + remplissage);
  o.set([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const v = new DataView(o.buffer); v.setUint32(16, l); v.setUint32(20, h);
  return o;
};
interface F { nom: string; o: Uint8Array; methode?: number; drapeaux?: number; crc?: number; taille?: number }
function zip(fs: F[]): Blob {
  const morceaux: Uint8Array[] = [], centre: Uint8Array[] = [];
  let pos = 0;
  for (const f of fs) {
    const nom = new TextEncoder().encode(f.nom), m = f.methode ?? 8, c = m === 8 ? new Uint8Array(deflateRawSync(f.o)) : f.o;
    const champs = (v: DataView, p: number) => {
      v.setUint16(p, 20, true); v.setUint16(p + 2, 0x800 | (f.drapeaux ?? 0), true); v.setUint16(p + 4, m, true);
      v.setUint32(p + 10, f.crc ?? crc32(f.o), true); v.setUint32(p + 14, c.length, true); v.setUint32(p + 18, f.taille ?? f.o.length, true); v.setUint16(p + 22, nom.length, true);
    };
    const h = new Uint8Array(30 + nom.length), vh = new DataView(h.buffer); vh.setUint32(0, 0x04034b50, true); champs(vh, 4); h.set(nom, 30);
    const k = new Uint8Array(46 + nom.length), vk = new DataView(k.buffer); vk.setUint32(0, 0x02014b50, true); champs(vk, 6); vk.setUint32(42, pos, true); k.set(nom, 46);
    morceaux.push(h, c); centre.push(k); pos += h.length + c.length;
  }
  const taille = centre.reduce((t, x) => t + x.length, 0), e = new Uint8Array(22), v = new DataView(e.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, fs.length, true); v.setUint16(10, fs.length, true); v.setUint32(12, taille, true); v.setUint32(16, pos, true);
  return new Blob([...morceaux, ...centre, e] as BlobPart[]);
}

test("CBZ : images seules, dans l'ordre naturel, contenu retrouvé (compressé ou non)", async () => {
  const f = zip([
    { nom: "ch 1/page10.png", o: png(10, 1) }, { nom: "ch 1/page2.png", o: png(2, 1), methode: 0 }, { nom: "ch 1/page1.PNG", o: png(1, 1, 5000) },
    { nom: "ComicInfo.xml", o: new Uint8Array(3) }, { nom: "__MACOSX/ch 1/._page1.png", o: png(9, 9) }, { nom: "ch 10/page1.png", o: png(11, 1) },
  ]);
  assert.equal(await genre(f), "zip");
  const es = await listerZip(f);
  const largeurs = [];
  for (const e of es) largeurs.push(mesurerImage(await extraire(f, e)).l);
  assert.deepEqual(largeurs, [1, 2, 10, 11]);
});

test("CBZ refusé : abîmé, verrouillé, menteur sur la taille, trop gros, sans image", async () => {
  const bon = zip([{ nom: "1.png", o: png(1, 1, 2000) }]);
  await assert.rejects(listerZip(bon.slice(0, bon.size - 30)), /abîmé/);
  await assert.rejects(listerZip(zip([{ nom: "1.png", o: png(1, 1), drapeaux: 1 }])), /verrou/);
  await assert.rejects(listerZip(zip([{ nom: "lisez.txt", o: png(1, 1) }])), /Aucune image/);
  await assert.rejects(listerZip(zip([{ nom: "1.png", o: png(1, 1), taille: LIMITES.page + 1 }])), /trop lourde/);
  // Sommaire démesuré annoncé par un fichier piégé : refusé avant d'être chargé.
  const gros = new Uint8Array(LIMITES.sommaire + 23), v = new DataView(gros.buffer, gros.length - 22);
  v.setUint32(0, 0x06054b50, true); v.setUint16(10, 1, true); v.setUint32(12, LIMITES.sommaire + 1, true);
  await assert.rejects(listerZip(new Blob([gros])), /abîmé/);
  for (const c of [{ taille: 40 }, { taille: 9000 }, { crc: 1 }]) {
    const f = zip([{ nom: "1.png", o: png(1, 1, 2000), ...c }]);
    await assert.rejects(extraire(f, (await listerZip(f))[0]), /abîmé/);
  }
  assert.equal(await genre(new Blob(["%PDF-1.7"])), "pdf");
  assert.equal(await genre(new Blob(["Rar!\x1a\x07"])), "rar");
});

test("Dimensions lues dans l'en-tête : PNG, GIF, WebP, AVIF, JPEG (y compris photo tournée)", () => {
  assert.deepEqual(mesurerImage(png(800, 1200)), { type: "image/png", l: 800, h: 1200 });
  const gif = new Uint8Array(16); gif.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x20, 3, 0xb0, 4]);
  assert.deepEqual(mesurerImage(gif), { type: "image/gif", l: 800, h: 1200 });
  const texte = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const webp = new Uint8Array(30); webp.set(texte("RIFF")); webp.set(texte("WEBPVP8X"), 8); webp.set([0x1f, 3, 0, 0xaf, 4, 0], 24);
  assert.deepEqual(mesurerImage(webp), { type: "image/webp", l: 800, h: 1200 });
  const avif = new Uint8Array(60); avif.set(texte("ftypavif"), 4); avif.set(texte("ispe"), 30); new DataView(avif.buffer).setUint32(38, 800); new DataView(avif.buffer).setUint32(42, 1200);
  assert.deepEqual(mesurerImage(avif), { type: "image/avif", l: 800, h: 1200 });
  const sof = [0xff, 0xc0, 0, 11, 8, 4, 0xb0, 3, 0x20, 1, 1, 0x11, 0];
  assert.deepEqual(mesurerImage(new Uint8Array([0xff, 0xd8, ...sof])), { type: "image/jpeg", l: 800, h: 1200 });
  const exif = [0xff, 0xe1, 0, 34, ...texte("Exif"), 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
  assert.deepEqual(mesurerImage(new Uint8Array([0xff, 0xd8, ...exif, ...sof])), { type: "image/jpeg", l: 1200, h: 800 });
  assert.throws(() => mesurerImage(png(9000, 9000)), /trop grande/);
  assert.throws(() => mesurerImage(new Uint8Array(40)), /lisible/);
  assert.throws(() => mesurerImage(new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0])), /lisible/);
});

// ----- Suivi ---------------------------------------------------------------------------------------------
const livre = (id: string, serie: string, tome: number | null, pages = 20): Livre => ({ id, serie, titre: `Tome ${tome}`, tome, pages, ajoute: 1, maj: 1 });
const lu = (d: MangaData, id: string, page: number, maj: number, fini = false) => noterPosition(d, { id, page, part: 0.5, fini, maj });

test("Suivi à la main : chapitres décimaux, chapitre suivant, texte", () => {
  let d = ajouterSerie(MANGA_VIDE, "  Ma   série ", 1, "s");
  assert.equal(d.series[0].nom, "Ma série");
  assert.equal(d.series[0].sens, "vertical");
  d = chapitreSuivant(d, "s", 2);
  assert.equal(suiviDe(d, "s").chapitre, 1);
  d = noterSuivi(d, "s", { tome: 3, chapitre: 12.5, page: 8 }, 3);
  assert.equal(texteSuivi(suiviDe(d, "s")), "tome 3, chapitre 12,5, page 8");
  d = chapitreSuivant(d, "s", 4);
  assert.equal(texteSuivi(suiviDe(d, "s")), "tome 3, chapitre 13");
  assert.deepEqual(["12,5", " 7 ", "", "-1", "abc"].map(lireNombre), [12.5, 7, null, null, null]);
});

test("Titre et tome devinés d'après le nom du fichier", () => {
  assert.deepEqual(devinerTitre("Ma série - T03.cbz"), { titre: "Ma série - T03", serie: "Ma série", tome: 3 });
  assert.deepEqual(devinerTitre("Ma_série_tome 12.zip"), { titre: "Ma série tome 12", serie: "Ma série", tome: 12 });
  assert.deepEqual(devinerTitre("Ma série (Vol. 4).cbz"), { titre: "Ma série (Vol. 4)", serie: "Ma série", tome: 4 });
  assert.deepEqual(devinerTitre("Boot 2 nuit.cbz"), { titre: "Boot 2 nuit", serie: "Boot 2 nuit", tome: null });
  assert.equal(devinerTitre("T01.cbz").serie, "T01");
});

test("Reprendre : dernier livre ouvert, puis le suivant quand il est fini ; jamais un fichier absent", () => {
  let d = ajouterSerie(ajouterSerie(MANGA_VIDE, "A", 1, "a"), "B", 1, "b");
  for (const l of [livre("a10", "a", 10), livre("a2", "a", 2), livre("a1", "a", 1), livre("b1", "b", 1)]) d = poserLivre(d, l);
  const tous = new Set(["a1", "a2", "a10", "b1"]);
  assert.deepEqual(livresDe(d, "a").map((l) => l.id), ["a1", "a2", "a10"]);
  assert.equal(aReprendre(d, tous), undefined);
  assert.equal(aReprendre(d, tous, "a")?.id, "a1");
  d = lu(lu(d, "b1", 3, 5), "a1", 19, 6, true);
  assert.equal(aReprendre(d, tous)?.id, "a2");
  assert.equal(aReprendre(d, tous, "b")?.id, "b1");
  assert.equal(aReprendre(d, new Set(["a1", "b1"]))?.id, "b1");
  assert.equal(lu(d, "b1", 1, 4), d); // plus ancien que ce qui est noté : ignoré
  assert.deepEqual(seriesTriees(modifierSerie(d, "a", { statut: "terminee" }, 9)).map((s) => s.id), ["b", "a"]);
});

test("Supprimer un livre ou une série ne laisse aucun reste ; données abîmées réparées", () => {
  let d = lu(poserLivre(ajouterSerie(MANGA_VIDE, "A", 1, "a"), livre("a1", "a", 1)), "a1", 3, 2);
  assert.equal(supprimerLivre(d, "a1").positions.length, 0);
  d = supprimerSerie(noterSuivi(d, "a", { tome: 1 }, 3), "a");
  assert.deepEqual(d, MANGA_VIDE);
  assert.deepEqual(nettoyerManga("n'importe quoi"), MANGA_VIDE);
  const r = nettoyerManga({ series: [{ id: "a", nom: "A", sens: "?", plateforme: "site-inconnu" }, null], livres: [livre("a1", "a", 1, 5)], positions: [{ id: "a1", page: 99, part: 7 }, { id: "zzz", page: 1 }] });
  assert.equal(r.series[0].sens, "vertical");
  assert.equal(r.series[0].plateforme, "");
  assert.deepEqual(r.positions, [{ id: "a1", page: 4, part: 1, fini: false, maj: 0 }]);
});

test("Fusion : renommer ici et lire là-bas sont gardés tous les deux ; une suppression se propage", () => {
  const base = lu(poserLivre(ajouterSerie(MANGA_VIDE, "A", 1, "a"), livre("a1", "a", 1)), "a1", 3, 2);
  const ici = modifierSerie(base, "a", { nom: "Renommée", sens: "droite-gauche" }, 10);
  const ailleurs = noterSuivi(lu(base, "a1", 9, 5), "a", { chapitre: 4 }, 6);
  const fusion = (l: MangaData, r: MangaData) => JSON.parse(mergeText("manga", JSON.stringify(base), JSON.stringify(l), JSON.stringify(r))!) as MangaData;
  for (const m of [fusion(ici, ailleurs), fusion(ailleurs, ici)]) {
    assert.equal(m.series[0].nom, "Renommée");
    assert.equal(m.series[0].sens, "droite-gauche");
    assert.equal(positionDe(m, "a1")?.page, 9);
    assert.equal(suiviDe(m, "a").chapitre, 4);
  }
  assert.deepEqual(fusion(supprimerSerie(base, "a"), base), MANGA_VIDE);
});

test("Même série ajoutée sur le PC et le téléphone : une seule, au suivi le plus récent, livres gardés partout", () => {
  const tel = lu(poserLivre(noterSuivi(ajouterSerie(MANGA_VIDE, "Ma Série", 5, "t"), "t", { chapitre: 100 }, 6), livre("t1", "t", 1)), "t1", 4, 7);
  const pc = noterSuivi(ajouterSerie(MANGA_VIDE, "ma série", 2, "p"), "p", { chapitre: 108 }, 9);
  const f = (b: MangaData | null, l: MangaData, r: MangaData) => JSON.parse(mergeText("manga", b && JSON.stringify(b), JSON.stringify(l), JSON.stringify(r))!) as MangaData;
  // Deuxième passage : le téléphone, déjà synchronisé sous l'ancien rangement, reçoit la version réunie.
  for (const m of [f(null, pc, tel), f(null, tel, pc), f(tel, tel, f(null, pc, tel))]) {
    assert.deepEqual(m.series.map((s) => s.id), ["p"]);
    assert.equal(suiviDe(m, "p").chapitre, 108);
    assert.equal(m.livres[0].serie, "p");
    assert.equal(positionDe(m, "t1")?.page, 4);
  }
});

test("Tailles lisibles", () => {
  assert.deepEqual([0, 500, 2_400_000, 1_250_000_000].map(tailleLisible), ["0 Ko", "1 Ko", "2 Mo", "1,3 Go"]);
});
