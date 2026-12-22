// « Tout effacer » dans une app synchronisée : la date de l'effacement voyage avec les données. À la fusion, l'appareil
// qui ne l'a pas encore reçue perd ce qui date d'avant (sinon tout reviendrait), et garde ce qui a été fait après.

type Obj = Record<string, unknown>;
export interface Effacable { effaceLe?: number }

const estObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const CHAMPS_DATE = ["maj", "updatedAt", "at", "debut", "fin", "ajoutee", "createdAt"];
const JOUR = /(\d{4}-\d{2}-\d{2})$/;

/** Date la plus récente d'un élément, ou null s'il n'en porte pas. */
function dateDe(x: Obj): number | null {
  const dates = CHAMPS_DATE.map((c) => x[c]).filter((v): v is number => typeof v === "number");
  return dates.length ? Math.max(...dates) : null;
}
function jourDe(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** À mettre dans les données relues : la date d'effacement, si elle existe. */
export function lireEffacement(raw: Obj): Effacable {
  return typeof raw.effaceLe === "number" && raw.effaceLe > 0 ? { effaceLe: raw.effaceLe } : {};
}
/** Date d'effacement des données fusionnées : la plus récente des deux. */
export function effacementCommun(a: Effacable, b: Effacable): Effacable {
  const t = Math.max(a.effaceLe ?? 0, b.effaceLe ?? 0);
  return t ? { effaceLe: t } : {};
}

function garderApres(v: unknown, vide: unknown, t: number): unknown {
  if (Array.isArray(v)) return v.filter((x) => (typeof x === "string" ? (JOUR.exec(x)?.[1] ?? "") > jourDe(t) : estObj(x) && (dateDe(x) ?? 0) >= t));
  if (!estObj(v)) return typeof v === "number" && v < t ? vide : v;
  const date = dateDe(v);
  if (date !== null) return date >= t ? v : vide;
  const out: Obj = {};
  for (const [k, x] of Object.entries(v)) {
    const jour = JOUR.exec(k)?.[1];
    if (jour) { if (jour > jourDe(t) || (estObj(x) && (dateDe(x) ?? 0) >= t)) out[k] = x; }
    else out[k] = garderApres(x, estObj(vide) ? vide[k] : undefined, t);
  }
  return out;
}

/** Les deux côtés prêts à être fusionnés : celui qui n'a pas reçu le dernier effacement oublie ce qui date d'avant. */
export function appliquerEffacement<T extends Effacable>(a: T, b: T, vide: T): [T, T] {
  const ta = a.effaceLe ?? 0, tb = b.effaceLe ?? 0;
  const oublier = (d: T, t: number): T => {
    const out: Obj = {};
    for (const [k, v] of Object.entries(d)) out[k] = k === "format" || k === "version" ? v : garderApres(v, (vide as Obj)[k], t);
    return { ...out, effaceLe: t } as T;
  };
  return ta === tb ? [a, b] : ta > tb ? [a, oublier(b, ta)] : [oublier(a, tb), b];
}
