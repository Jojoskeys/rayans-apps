// Rayan's Manga : ajouter une série ou noter où on en est depuis le PC. Le fichier est ensuite fusionné avec l'iPhone
// par Rayan's Aujourd'hui (aujourdhui/src/main/sync.ts), au plus tard 15 minutes après.
// Usage : node mobile/scripts/manga-suivi.mjs                          (liste)
//         node mobile/scripts/manga-suivi.mjs "Ma série" chapitre=12 [tome=3] [page=8] [site=delcourt]
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { ajouterSerie, lireNombre, modifierSerie, nettoyerManga, noterSuivi, plateforme, serieNommee, seriesTriees, suiviDe, texteSuivi } from "../src/shared/manga.ts";

const fichier = process.env.MANGA_FICHIER || join(homedir(), "Documents", "Rayan's Manga", "manga.json");
const [nom, ...champs] = process.argv.slice(2);
// Un fichier illisible arrête tout : il ne doit jamais être remplacé par une liste vide.
let d = nettoyerManga(existsSync(fichier) ? JSON.parse(readFileSync(fichier, "utf8")) : null);

if (nom) {
  const suivi = {};
  let site;
  for (const c of champs) {
    const [k, v = ""] = c.split("=");
    if (k === "site" && plateforme(v)) site = v;
    else if (["tome", "chapitre", "page"].includes(k) && lireNombre(v) !== null) suivi[k] = lireNombre(v);
    else { console.error(`Je ne comprends pas « ${c} ».`); process.exit(2); }
  }
  const maintenant = Date.now();
  if (!serieNommee(d, nom)) d = ajouterSerie(d, nom, maintenant, randomUUID());
  const { id } = serieNommee(d, nom);
  if (site) d = modifierSerie(d, id, { plateforme: site }, maintenant);
  if (Object.keys(suivi).length) d = noterSuivi(d, id, suivi, maintenant);
  mkdirSync(dirname(fichier), { recursive: true });
  writeFileSync(`${fichier}.tmp`, JSON.stringify(d));
  renameSync(`${fichier}.tmp`, fichier);
}
for (const s of seriesTriees(d)) console.log(`${s.nom} : ${texteSuivi(suiviDe(d, s.id)) || "pas encore commencée"}`);
