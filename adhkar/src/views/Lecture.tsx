// Lecture d'une catégorie : un dhikr à la fois, du moins répété au plus répété, avec un gros compteur.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Categorie } from "../core/donnees";
import type { Horaires } from "../core/horaires";
import type { EnCours } from "../core/model";
import { aller as allerA, compter, etat, lectureDuJour, nouvelleLecture, totalRepetitions } from "../core/seance";
import { serie } from "../core/stats";
import { Barre, Carte, categorie, EtiquetteDegre, fmtH, fois, horairesDuJour, jourDe, plural, useApp, vibrer } from "../ui";

/** Une phrase sur le bon moment, avec les heures du jour si on les connaît. */
function quand(cat: Categorie, h: Horaires | null): string {
  if (!h) return cat.quand;
  if (cat.id === "matin") return `${cat.quand} Aujourd'hui : Fajr ${fmtH(h.fajr)}, lever du soleil ${fmtH(h.lever)}.`;
  if (cat.id === "soir") return `${cat.quand} Aujourd'hui : 'Asr ${fmtH(h.asr)}, Maghrib ${fmtH(h.maghrib)}.`;
  return cat.quand;
}

export default function PageLecture() {
  const { arg, aller } = useApp();
  const cat = categorie(arg);
  if (!cat) return <Carte><p>Catégorie introuvable.</p><button className="btn" onClick={() => aller("moments")}>Autres moments</button></Carte>;
  return <Lecture key={cat.id} cat={cat} />;
}

function Lecture({ cat }: { cat: Categorie }) {
    const { db, maj, priere, aller } = useApp();
    const jour = jourDe(db);
    const stockee = lectureDuJour(db, cat, jour);
    // Nouvelle journée (ou première fois) : nouvel ordre, enregistré tout de suite pour qu'il ne change plus.
    const [nouvelle] = useState(() => nouvelleLecture(cat, jour, Date.now(), db.enCours[cat.id]?.graine));
    const enCours: EnCours = stockee ?? nouvelle;
    useEffect(() => { if (!stockee) maj((d) => ({ ...d, enCours: { ...d.enCours, [cat.id]: nouvelle } })); }, [stockee === null]);
    const e = etat(cat, enCours);
    const [liste, setListe] = useState(false);
    const [flash, setFlash] = useState(false);
    const timer = useRef<number | null>(null);
    const { h } = horairesDuJour(db, priere);
    const principale = ["matin", "soir", "dormir"].includes(cat.id);

    const enregistrer = useCallback((n: EnCours, fin = false) => {
      maj((d) => {
        const out = { ...d, enCours: { ...d.enCours, [cat.id]: n } };
        if (fin && !d.faits[jour]?.[cat.id]) out.faits = { ...d.faits, [jour]: { ...(d.faits[jour] ?? {}), [cat.id]: Date.now() } };
        return out;
      });
    }, [cat.id, jour]);

    const suivant = useCallback((n: EnCours) => {
      const s = allerA(cat, n, n.index + 1, Date.now());
      enregistrer(s, s.index >= cat.adhkar.length);
    }, [cat, enregistrer]);

    const appui = useCallback(() => {
      if (e.fini || flash || enCours.restant === 0) return;
      vibrer(db);
      const n = compter(cat, enCours, Date.now(), false);
      if (n.restant > 0) return enregistrer(n);
      if (!db.reglages.avanceAuto) return enregistrer(n);
      // Dernière répétition : petit signe « fait », puis le dhikr suivant.
      vibrer(db, 30);
      setFlash(true);
      enregistrer(n);
      timer.current = window.setTimeout(() => { setFlash(false); suivant(n); }, 450);
    }, [e.fini, flash, enCours, cat, enregistrer, suivant]);

    useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

    // Clavier : Espace ou Entrée = compter, flèches = précédent / suivant.
    useEffect(() => {
      const onKey = (ev: KeyboardEvent) => {
        const t = ev.target as HTMLElement | null;
        if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
        if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); appui(); }
        else if (ev.key === "ArrowRight" && !e.fini) enregistrer(allerA(cat, enCours, enCours.index + 1, Date.now()), enCours.index + 1 >= cat.adhkar.length);
        else if (ev.key === "ArrowLeft" && enCours.index > 0) enregistrer(allerA(cat, enCours, enCours.index - 1, Date.now()));
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, [appui, enCours, e.fini]);

    const recommencer = () => enregistrer(nouvelleLecture(cat, jour, Date.now(), enCours.graine));
    const d = e.actuel;
    const total = totalRepetitions(cat);
    const minutes = Math.max(1, Math.round(total * 4 / 60 + cat.adhkar.length * 0.4));

    return (
      <div className="pile">
        <header className="tete-lecture">
          <div>
            <h1>{cat.titre}</h1>
            <p className="muted petit">{quand(cat, principale ? h : null)}</p>
          </div>
          <div className="avancement">
            <b>{Math.min(e.termines + (e.fini ? 0 : 1), e.liste.length)} / {e.liste.length}</b>
            <span className="muted petit">{plural(e.liste.length, "dhikr", "adhkar")}, environ {minutes} min</span>
          </div>
        </header>
        <Barre part={e.termines / Math.max(1, e.liste.length)} />

        {e.fini ? (
          <Carte className="fin centre">
            <p className="arabe moyen" lang="ar" dir="rtl">الْحَمْدُ لِلَّهِ</p>
            <h2>{cat.titre} : c'est fait.</h2>
            {principale && <p className="muted">Série : {plural(serie(db, cat.id, jour), "jour", "jours")} d'affilée.</p>}
            <div className="choix">
              <button className="btn" onClick={() => setListe(true)}>Revoir la liste</button>
              <button className="btn" onClick={recommencer}>Relire (nouvel ordre)</button>
              {cat.id !== "dormir" && <button className="btn primary" onClick={() => aller("lecture", cat.id === "matin" ? "soir" : "dormir")}>{cat.id === "matin" ? "Voir le soir" : "Avant de dormir"}</button>}
            </div>
          </Carte>
        ) : d && (
          <>
            {/* Loin du compteur : un appui à côté, les yeux fermés, ne doit jamais changer de dhikr. */}
            <div className="nav-dhikr">
              <button className="btn" disabled={enCours.index === 0} onClick={() => enregistrer(allerA(cat, enCours, enCours.index - 1, Date.now()))} aria-label="Dhikr précédent">‹ Précédent</button>
              {enCours.restant === 0 && !flash
                ? <button className="btn primary" onClick={() => suivant(enCours)}>Suivant ›</button>
                : <button className="btn" onClick={() => suivant(enCours)} aria-label="Passer ce dhikr">Passer ›</button>}
            </div>
            <Carte className="dhikr">
              <div className="dhikr-tete">
                <h2>{d.titre}</h2>
                <span className="badge-fois">{fois(d.fois)}</span>
              </div>
              <p className={`arabe taille-${db.reglages.taille}`} lang="ar" dir="rtl">{d.arabe}</p>
              {db.reglages.phonetique && <p className="phonetique">{d.phonetique}</p>}
              {db.reglages.sens && <p className="sens-fr">{d.sens}</p>}
              {d.note && <p className="alerte petit">{d.note}</p>}
              {d.vertu && <p className="vertu petit"><b>Vertu :</b> {d.vertu}</p>}
              <p className="source petit muted"><EtiquetteDegre degre={d.degre} /> {d.source} · Citadelle du musulman, p. {d.page}</p>
            </Carte>

            <p className="muted petit centre aide-clavier">Espace ou Entrée pour compter, flèches pour changer.</p>
          </>
        )}

        <div className="choix gauche">
          <button className="lien" onClick={() => setListe((x) => !x)}>{liste ? "Cacher la liste" : "Voir la liste dans l'ordre du jour"}</button>
          {!e.fini && enCours.index > 0 && <button className="lien" onClick={recommencer}>Recommencer avec un nouvel ordre</button>}
        </div>
        {liste && (
          <Carte titre="L'ordre d'aujourd'hui">
            <p className="muted petit">Du moins répété au plus répété. À nombre égal, l'ordre change à chaque lecture.</p>
            <ol className="liste-ordre">
              {e.liste.map((x, i) => (
                <li key={x.id} className={i === enCours.index && !e.fini ? "actuel" : i < enCours.index ? "lu" : ""}>
                  <button className="ligne" onClick={() => { enregistrer(allerA(cat, enCours, i, Date.now())); setListe(false); }}>
                    <span>{x.titre}</span><em>{fois(x.fois)}</em>
                  </button>
                </li>
              ))}
            </ol>
          </Carte>
        )}
        {/* Toujours en dernier : il reste exactement au même endroit d'un dhikr à l'autre. */}
        {!e.fini && d && (
          <div className="zone-compteur">
            <button className={`compteur ${flash ? "flash" : ""} ${enCours.restant === 0 ? "zero" : ""}`} onClick={appui} aria-label={`Compter : il reste ${enCours.restant}`}>
              <b>{flash || enCours.restant === 0 ? "✓" : enCours.restant}</b>
              <span>{d.fois > 1 ? `${e.faites} / ${d.fois}` : "Appuie une fois lu"}</span>
            </button>
          </div>
        )}
      </div>
    );
  }
