// node exporte.mjs dossier_du_modele Combattant forme : range modele.bin dans le jeu, compressé et découpé en textes
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'
const [src, id, forme] = process.argv.slice(2)
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/client/Modeles', id, forme)
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true })
const b = zlib.zstdCompressSync(fs.readFileSync(path.join(src, 'modele.bin')), { params: { [zlib.constants.ZSTD_c_compressionLevel]: 19 } }).toString('base64')
for (let i = 0; i * 190000 < b.length; i++) fs.writeFileSync(path.join(out, String(i + 1).padStart(2, '0') + '.txt'), b.slice(i * 190000, (i + 1) * 190000))
console.log(id, forme, Math.round(b.length / 1024), 'Ko')
