// Tasbih libre : une formule, un compteur qui monte, un objectif (33 ou 100) et le total du jour.
import { useCallback, useEffect, useState } from "react";
import { TASBIHS } from "../core/donnees";
import { tasbihDuJour } from "../core/stats";
import { Barre, Carte, jourDe, useApp, vibrer } from "../ui";

export default function PageTasbih() {
  const { db, maj } = useApp();
  const [id, setId] = useState(TASBIHS[0]?.id ?? "");
  const [seance, setSeance] = useState(0);
  const t = TASBIHS.find((x) => x.id === id) ?? TASBIHS[0];
  const jour = jourDe(db);
  const duJour = db.tasbih[jour]?.[t?.id ?? ""] ?? 0;

  const appui = useCallback(() => {
    if (!t) return;
    const n = seance + 1;
    setSeance(n);
    vibrer(db, n === t.objectif ? 40 : 12);
    maj((d) => {
      const j = jourDe(d);
      const ligne = d.tasbih[j] ?? {};
      return { ...d, tasbih: { ...d.tasbih, [j]: { ...ligne, [t.id]: (ligne[t.id] ?? 0) + 1 } } };
    });
  }, [t, seance, db, maj]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); appui(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [appui]);

  if (!t) return null;
  const atteint = seance >= t.objectif;
  return (
    <div className="pile">
      <header>
        <h1>Tasbih</h1>
        <p className="muted">Un compteur libre pour le dhikr de tous les jours. Choisis une formule, puis appuie à chaque fois.</p>
      </header>
      <div className="segments formules">
        {TASBIHS.map((x) => (
          <button key={x.id} className={x.id === t.id ? "actif" : ""} onClick={() => { setId(x.id); setSeance(0); }} lang="ar" dir="rtl">{x.arabe}</button>
        ))}
      </div>
      <div className="nav-dhikr">
        <button className="btn" disabled={seance === 0} onClick={() => setSeance(0)}>Remettre à zéro</button>
        <span className="muted petit total-jour">Aujourd'hui : <b>{duJour}</b><br />toutes formules : {tasbihDuJour(db, jour)}</span>
      </div>
      <Barre part={seance / t.objectif} />
      <Carte className="dhikr centre">
        <p className={`arabe taille-${db.reglages.taille}`} lang="ar" dir="rtl">{t.arabe}</p>
        {db.reglages.phonetique && <p className="phonetique">{t.phonetique}</p>}
        {db.reglages.sens && <p className="sens-fr">{t.sens}</p>}
        <p className="source petit muted">{t.source}</p>
      </Carte>
      <div className="zone-compteur">
        <button className={`compteur ${atteint ? "atteint" : ""}`} onClick={appui} aria-label={`Compter : ${seance}`}>
          <b>{seance}</b>
          <span>{atteint ? "Objectif atteint" : `objectif ${t.objectif}`}</span>
        </button>
      </div>
    </div>
  );
}
