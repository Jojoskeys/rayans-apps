// Éléments communs de l'interface : accès aux données, heures du jour, petits composants.
import { createContext, useContext, type ReactNode } from "react";
import { CATEGORIES, type Categorie, type Degre } from "./core/donnees";
import { horaires, params, type Horaires, type Params } from "./core/horaires";
import { dayKey, type Db } from "./core/model";

export type Page = "lecture" | "moments" | "tasbih" | "progres" | "reglages" | "sources";

export interface AppApi {
  db: Db;
  /** Modifie les données (copie) et les enregistre. */
  maj: (f: (db: Db) => Db) => void;
  aller: (p: Page, arg?: string) => void;
  arg: string | undefined;
  /** Réglages lus dans Rayan's Prière (null si absents). */
  priere: Params | null;
}

export const AppContext = createContext<AppApi | null>(null);
export function useApp(): AppApi {
  const a = useContext(AppContext);
  if (!a) throw new Error("AppContext manquant");
  return a;
}

export const categorie = (id: string | undefined): Categorie | undefined => CATEGORIES.find((c) => c.id === id);

/** Le jour en cours pour le suivi (il commence à l'heure réglée, 4 h par défaut). */
export const jourDe = (db: Db, now = Date.now()) => dayKey(now, db.reglages.heureJour);

/** Heures de prière du jour ; null si le calcul échoue (lieu près des pôles, par exemple). */
export function horairesDuJour(db: Db, priere: Params | null, now = Date.now()): { h: Horaires | null; p: Params } {
  const p = params(db.reglages, priere);
  try {
    const h = horaires(p.calc, now);
    return { h: Number.isFinite(h.fajr) && Number.isFinite(h.asr) ? h : null, p };
  } catch {
    return { h: null, p };
  }
}

/** Heure locale « 08:12 » d'un instant. */
export const fmtH = (ms: number) =>
  Number.isFinite(ms) ? new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—";

export const plural = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

export const fois = (n: number) => (n === 1 ? "1 fois" : `${n} fois`);

export function Carte({ titre, children, className }: { titre?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`carte ${className ?? ""}`}>
      {titre && <h2>{titre}</h2>}
      {children}
    </section>
  );
}

export function Barre({ part }: { part: number }) {
  return <div className="barre"><div style={{ width: `${Math.round(Math.min(1, Math.max(0, part)) * 100)}%` }} /></div>;
}

/** Groupe de boutons « un seul choix ». */
export function Choix<T extends string | number>({ valeur, options, onChange }: { valeur: T; options: { v: T; t: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segments" role="radiogroup">
      {options.map((o) => (
        <button key={String(o.v)} type="button" role="radio" aria-checked={valeur === o.v} className={valeur === o.v ? "actif" : ""} onClick={() => onChange(o.v)}>{o.t}</button>
      ))}
    </div>
  );
}

export function EtiquetteDegre({ degre }: { degre: Degre }) {
  return degre === "authentique"
    ? <span className="preuve prouve" title="Coran, ou hadith jugé authentique (sahih) ou bon (hasan)">authentique</span>
    : <span className="preuve discute" title="Les savants ne sont pas d'accord sur l'authenticité de ce hadith">discuté</span>;
}

export const Picto = ({ nom }: { nom: string }) => <i className="picto" style={{ ["--img" as string]: `url(pictos/${nom}.png)` }} />;

/** Petite vibration (téléphone), si le réglage est activé et si l'appareil sait faire. */
export function vibrer(db: Db, ms = 12) {
  if (db.reglages.vibrer) try { navigator.vibrate?.(ms); } catch { /* pas de vibreur */ }
}
