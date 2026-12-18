// Lecture d'un CBZ (un ZIP d'images) morceau par morceau, sans charger l'archive entière en mémoire, et lecture des
// dimensions d'une image dans son en-tête. Un fichier abîmé, verrouillé ou démesuré est refusé avec un message clair.
import { ordreNaturel } from "./manga.ts";

export const LIMITES = { archive: 1e9, entrees: 3000, sommaire: 8e6, page: 40e6, total: 1.5e9, pixels: 40e6 };
export class FichierRefuse extends Error {}
const refuser = (m: string): never => { throw new FichierRefuse(m); };
const ABIME = "Ce fichier est abîmé ou incomplet.";

export interface Entree { nom: string; methode: number; crc: number; compresse: number; taille: number; debut: number }

const lire = async (f: Blob, a: number, b: number) => (a < 0 || b > f.size || a > b ? refuser(ABIME) : new DataView(await f.slice(a, b).arrayBuffer()));
const IMAGE = /\.(jpe?g|png|gif|webp|avif)$/i;

/** Type réel d'après les premiers octets. */
export async function genre(f: Blob): Promise<"zip" | "image" | "pdf" | "rar" | "autre"> {
  const o = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const t = String.fromCharCode(...o);
  if (t.startsWith("PK\x03\x04") || t.startsWith("PK\x05\x06")) return "zip";
  if (t.startsWith("%PDF")) return "pdf";
  if (t.startsWith("Rar!")) return "rar";
  return typeImage(o) ? "image" : "autre";
}

/** Images de l'archive, dans l'ordre de lecture. */
export async function listerZip(f: Blob): Promise<Entree[]> {
  if (f.size > LIMITES.archive) refuser("Ce fichier dépasse 1 Go : découpe-le en plusieurs tomes.");
  const debutFin = Math.max(0, f.size - 65557);
  const fin = await lire(f, debutFin, f.size);
  let p = fin.byteLength - 22;
  while (p >= 0 && !(fin.getUint32(p, true) === 0x06054b50 && p + 22 + fin.getUint16(p + 20, true) === fin.byteLength)) p--;
  if (p < 0) refuser(ABIME);
  const nb = fin.getUint16(p + 10, true), taille = fin.getUint32(p + 12, true), debut = fin.getUint32(p + 16, true);
  if (nb === 0xffff || debut === 0xffffffff || fin.getUint16(p + 4, true) !== 0) refuser("Ce type de ZIP (très grand ou en plusieurs morceaux) n'est pas pris en charge.");
  if (nb > LIMITES.entrees) refuser(`Ce fichier contient trop d'éléments (${nb}).`);
  if (debut + taille > debutFin + p || taille > LIMITES.sommaire) refuser(ABIME);
  const v = await lire(f, debut, debut + taille);
  const images: Entree[] = [];
  let total = 0;
  for (let i = 0, q = 0; i < nb; i++) {
    if (q + 46 > v.byteLength || v.getUint32(q, true) !== 0x02014b50) refuser(ABIME);
    const drapeaux = v.getUint16(q + 8, true), lnom = v.getUint16(q + 28, true);
    const suite = q + 46 + lnom + v.getUint16(q + 30, true) + v.getUint16(q + 32, true);
    if (suite > v.byteLength) refuser(ABIME);
    const nom = new TextDecoder(drapeaux & 0x800 ? "utf-8" : "windows-1252").decode(new Uint8Array(v.buffer, q + 46, lnom)).replaceAll("\\", "/");
    const e = { nom, methode: v.getUint16(q + 10, true), crc: v.getUint32(q + 16, true), compresse: v.getUint32(q + 20, true), taille: v.getUint32(q + 24, true), debut: v.getUint32(q + 42, true) };
    q = suite;
    // Fichiers cachés et doublons « ressources » ajoutés par macOS.
    if (!IMAGE.test(nom) || nom.split("/").some((x) => x.startsWith(".") || x === "__MACOSX")) continue;
    if (drapeaux & 1) refuser("Ce fichier est protégé par un mot de passe ou un verrou : il ne peut pas être importé.");
    if (e.methode !== 0 && e.methode !== 8) refuser("Ce fichier utilise une compression non prise en charge.");
    if (e.taille > LIMITES.page) refuser(`Une page est trop lourde (${nom}).`);
    if ((total += e.taille) > LIMITES.total) refuser("Ce fichier est trop gros une fois ouvert : découpe-le en plusieurs tomes.");
    images.push(e);
  }
  if (!images.length) refuser("Aucune image trouvée dans ce fichier.");
  return images.sort((a, b) => ordreNaturel(a.nom, b.nom));
}

/** Contenu d'une entrée, vérifié (taille réellement produite et somme de contrôle). */
export async function extraire(f: Blob, e: Entree): Promise<Uint8Array<ArrayBuffer>> {
  const h = await lire(f, e.debut, e.debut + 30);
  if (h.getUint32(0, true) !== 0x04034b50) refuser(ABIME);
  const d = e.debut + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  if (d + e.compresse > f.size || (e.methode === 0 && e.compresse !== e.taille)) refuser(ABIME);
  const brut = f.slice(d, d + e.compresse);
  const out = new Uint8Array(e.taille);
  let p = 0;
  const lecteur = (e.methode === 8 ? brut.stream().pipeThrough(new DecompressionStream("deflate-raw")) : brut.stream()).getReader();
  try {
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      if (p + value.length > out.length) refuser(ABIME); // plus gros qu'annoncé : on arrête tout de suite
      out.set(value, p);
      p += value.length;
    }
  } catch { void lecteur.cancel().catch(() => {}); refuser(ABIME); }
  if (p !== out.length || crc32(out) !== e.crc) refuser(ABIME);
  return out;
}

const TABLE = Uint32Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
export function crc32(o: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < o.length; i++) c = TABLE[(c ^ o[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function typeImage(o: Uint8Array): string | null {
  const t = String.fromCharCode(...o.subarray(0, 16));
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "image/jpeg";
  if (t.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (t.startsWith("GIF8")) return "image/gif";
  if (t.startsWith("RIFF") && t.slice(8, 12) === "WEBP") return "image/webp";
  if (/^....ftypavi[fs]/s.test(t)) return "image/avif";
  return null;
}

/** Type et dimensions affichées d'une image, lus dans l'en-tête (sans la décoder). */
export function mesurerImage(o: Uint8Array): { type: string; l: number; h: number } {
  const type = typeImage(o);
  const v = new DataView(o.buffer, o.byteOffset, o.byteLength);
  let d: [number, number] | null = null;
  try {
    if (type === "image/png") d = [v.getUint32(16), v.getUint32(20)];
    else if (type === "image/gif") d = [v.getUint16(6, true), v.getUint16(8, true)];
    else if (type === "image/webp") d = webp(v, o);
    else if (type === "image/avif") d = avif(v);
    else if (type === "image/jpeg") d = jpeg(v);
  } catch (e) { if (!(e instanceof RangeError)) throw e; }
  if (!type || !d || !d[0] || !d[1]) return refuser("Une des pages n'est pas une image lisible.");
  if (d[0] * d[1] > LIMITES.pixels) refuser(`Une page est trop grande pour le téléphone (${d[0]} × ${d[1]} pixels).`);
  return { type, l: d[0], h: d[1] };
}

function webp(v: DataView, o: Uint8Array): [number, number] | null {
  const t = String.fromCharCode(...o.subarray(12, 16));
  if (t === "VP8X") return [1 + (v.getUint32(24, true) & 0xffffff), 1 + (v.getUint32(26, true) >>> 8)];
  if (t === "VP8 ") return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
  if (t === "VP8L") { const b = v.getUint32(21, true); return [1 + (b & 0x3fff), 1 + ((b >>> 14) & 0x3fff)]; }
  return null;
}
function avif(v: DataView): [number, number] | null {
  // Boîte « ispe » (dimensions) : la plus grande, car une vignette peut avoir la sienne.
  let m: [number, number] | null = null;
  for (let i = 4; i + 16 <= Math.min(v.byteLength, 65536); i++) {
    if (v.getUint32(i) !== 0x69737065) continue;
    const d: [number, number] = [v.getUint32(i + 8), v.getUint32(i + 12)];
    if (!m || d[0] * d[1] > m[0] * m[1]) m = d;
  }
  return m;
}
function jpeg(v: DataView): [number, number] | null {
  let tourne = false;
  for (let p = 2; p + 4 <= v.byteLength;) {
    if (v.getUint8(p) !== 0xff) return null;
    const m = v.getUint8(p + 1);
    if (m === 0xff) { p++; continue; }
    const fin = p + 2 + v.getUint16(p + 2);
    if (m === 0xe1 && v.getUint32(p + 4) === 0x45786966) {
      // Photo prise au téléphone : l'orientation EXIF 5 à 8 échange largeur et hauteur.
      const t = p + 10, le = v.getUint16(t) === 0x4949, ifd = t + v.getUint32(t + 4, le);
      for (let i = 0; i < v.getUint16(ifd, le); i++) if (v.getUint16(ifd + 2 + i * 12, le) === 0x0112) tourne = v.getUint16(ifd + 10 + i * 12, le) >= 5;
    }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const h = v.getUint16(p + 5), l = v.getUint16(p + 7);
      return tourne ? [h, l] : [l, h];
    }
    p = fin;
  }
  return null;
}
