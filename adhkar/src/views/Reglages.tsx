// Réglages : affichage, compteur, lieu pour les heures de prière, rappels, sauvegarde.
import { LIEU_PAR_DEFAUT, METHODS, VILLES } from "../core/horaires";
import type { Reglages } from "../core/model";
import { saveExportFile } from "../storage";
import { Carte, Choix, horairesDuJour, fmtH, useApp } from "../ui";

export default function PageReglages() {
  const { db, maj, priere } = useApp();
  const r = db.reglages;
  const set = (p: Partial<Reglages>) => maj((d) => ({ ...d, reglages: { ...d.reglages, ...p, maj: Date.now() } }));
  const lieu = r.lieu ?? LIEU_PAR_DEFAUT;
  const { h, p } = horairesDuJour(db, priere);

  const exporter = async () => {
    const jour = new Date().toISOString().slice(0, 10);
    await saveExportFile(`rayans-adhkar-${jour}.json`, JSON.stringify(db, null, 2));
  };

  return (
    <div className="pile">
      <h1>Réglages</h1>
      <Carte titre="Affichage">
        <label className="case-a-cocher"><input type="checkbox" checked={r.phonetique} onChange={(e) => set({ phonetique: e.target.checked })} /> Phonétique (le texte arabe en lettres latines)</label>
        <label className="case-a-cocher"><input type="checkbox" checked={r.sens} onChange={(e) => set({ sens: e.target.checked })} /> Sens en français</label>
        <div className="ligne-champ">
          <span>Taille du texte arabe</span>
          <Choix valeur={r.taille} options={[{ v: 0, t: "Normal" }, { v: 1, t: "Grand" }, { v: 2, t: "Très grand" }]} onChange={(v) => set({ taille: v })} />
        </div>
      </Carte>
      <Carte titre="Compteur">
        <label className="case-a-cocher"><input type="checkbox" checked={r.avanceAuto} onChange={(e) => set({ avanceAuto: e.target.checked })} /> Passer tout seul au dhikr suivant quand le compteur arrive à zéro</label>
        <label className="case-a-cocher"><input type="checkbox" checked={r.vibrer} onChange={(e) => set({ vibrer: e.target.checked })} /> Vibrer à chaque appui (sur les téléphones qui le permettent)</label>
      </Carte>
      <Carte titre="Heures de prière">
        <p className="muted petit">Elles servent à ouvrir l'app sur le bon moment (matin, soir ou avant de dormir) et à afficher Fajr, le lever du soleil, 'Asr et Maghrib.</p>
        {priere && (
          <label className="case-a-cocher"><input type="checkbox" checked={r.source === "priere"} onChange={(e) => set({ source: e.target.checked ? "priere" : "perso" })} /> Reprendre le lieu et la méthode de Rayan's Prière ({priere.lieu})</label>
        )}
        {(!priere || r.source === "perso") && (
          <div className="grille-champs">
            <label className="champ">Ville
              <select value={lieu.name} onChange={(e) => { const v = VILLES.find((x) => x.name === e.target.value); if (v) set({ lieu: v }); }}>
                {VILLES.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
              </select>
            </label>
            <label className="champ">Méthode
              <select value={r.methode} onChange={(e) => set({ methode: e.target.value })}>
                {METHODS.filter((m) => m.id !== "perso").map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          </div>
        )}
        <p className="petit">{h ? <>Aujourd'hui à {p.lieu} : Fajr {fmtH(h.fajr)} · lever {fmtH(h.lever)} · 'Asr {fmtH(h.asr)} · Maghrib {fmtH(h.maghrib)} · Isha {fmtH(h.isha)}</> : "Heures indisponibles pour ce lieu."}</p>
      </Carte>
      <Carte titre="Rappels">
        <p className="petit">Les rappels du matin (après Fajr) et du soir (entre 'Asr et Maghrib) sont envoyés par <b>Rayan's Aujourd'hui</b>, sur le PC et sur l'iPhone. Quand tu termines le matin ou le soir ici, la case du jour y est cochée toute seule et le rappel ne revient pas.</p>
      </Carte>
      <Carte titre="Mes données">
        <p className="muted petit">Tout reste sur cet appareil (et sur ton iPhone par la synchronisation de Rayan's Mobile). Une copie est faite chaque jour sur le PC.</p>
        <button className="btn" onClick={() => void exporter()}>Exporter une copie (JSON)</button>
      </Carte>
    </div>
  );
}
