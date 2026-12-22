// Fichiers de données (JSON) des apps Electron : jamais d'écrasement silencieux d'un fichier abîmé.
import fs from "node:fs";
import path from "node:path";

/** Lit un fichier JSON. Abîmé : il est mis de côté (« .abime ») et la copie de secours (« .bak ») prend le relais.
 *  Renvoie undefined s'il n'y a rien à lire (premier lancement). */
export function lireJson(fichier: string): unknown {
  for (const f of [fichier, `${fichier}.bak`]) {
    let texte: string;
    try { texte = fs.readFileSync(f, "utf8"); } catch { continue; } // absent ou verrouillé : le secours
    try { return JSON.parse(texte); } catch {
      if (f === fichier) try { fs.copyFileSync(f, `${fichier}.abime`); } catch { /* disque plein : on continue */ }
    }
  }
  return undefined;
}

/** Écrit d'un coup (fichier temporaire puis renommage) ; la version précédente, si elle est lisible, devient « .bak ». */
export function ecrireTexte(fichier: string, texte: string): void {
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  try { JSON.parse(fs.readFileSync(fichier, "utf8")); fs.copyFileSync(fichier, `${fichier}.bak`); } catch { /* absent ou abîmé : garder l'ancien secours */ }
  fs.writeFileSync(`${fichier}.tmp`, texte);
  fs.renameSync(`${fichier}.tmp`, fichier);
}
