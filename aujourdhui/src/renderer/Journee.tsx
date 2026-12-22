// Plan de demain : la journée heure par heure (calculée sans IA), ce qu'il faut préparer ce soir et acheter, et les
// tâches (devoirs, projets) qui le remplissent.
import { useState } from "react";
import { DUREES, hm, type TypeBloc } from "../core/journee.ts";
import type { JourneeView } from "./api-types.ts";

const api = window.aujourdhui;
const errText = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
const pad = (n: number) => String(n).padStart(2, "0");
const ICONES: Record<TypeBloc, string> = { cours: "🎓", occupe: "📌", priere: "🕌", repas: "🍽️", sport: "🏋️", revision: "📚", tache: "💼", preparation: "🥣" };
const dureeTexte = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${pad(m % 60)}` : ""}`);
const dateCourte = (j: string) => { const [a, m, d] = j.split("-").map(Number); return new Date(a, m - 1, d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }); };

export function JourneeDemain({ j, notify }: { j: JourneeView; notify: (t: string) => void }) {
  const [taches, setTaches] = useState(false);
  const p = j.plan;
  return (
    <section className="carte journee" data-testid="plan-demain">
      <div className="titre-ligne">
        <h2>Demain · {dateCourte(p.jour)} {p.travailMin > 0 && <span className="aide">· {dureeTexte(p.travailMin)} de travail</span>}</h2>
        <button className={`lien ${taches ? "actif" : ""}`} data-testid="gerer-taches" onClick={() => setTaches(!taches)}>{taches ? "Terminé" : `Tâches (${j.taches.filter((t) => !t.fait).length})`}</button>
      </div>
      <Assistant notify={notify} />
      {j.changements.length > 0 && (
        <div className="journee-changements" data-testid="changements">
          {j.changements.map((c) => <span key={c} className="badge">{c}</span>)}
          <button className="lien" onClick={() => api.journee.resetChanges().then(() => notify("Plan de demain remis comme calculé.")).catch((e) => notify(errText(e)))}>Annuler les changements</button>
        </div>
      )}
      {(j.ceSoir.length > 0 || j.aAcheter.length > 0) && (
        <div className="journee-soir">
          {j.ceSoir.length > 0 && <p><b>Ce soir, préparer :</b> {j.ceSoir.join(", ")}</p>}
          {j.aAcheter.length > 0 && <p><b>À acheter :</b> {j.aAcheter.join(", ")}</p>}
        </div>
      )}
      {p.nonPlace.length > 0 && <p className="journee-alerte">Pas de place demain pour : {p.nonPlace.join(", ")}. Réduis une autre tâche ou décale-la.</p>}
      {p.blocs.length === 0 ? <p className="aide">Rien de prévu : journée libre. Ajoute tes devoirs et projets dans « Tâches ».</p> : (
        <ol className="journee-liste">
          {p.blocs.map((b, i) => (
            <li key={i} className={`bloc-${b.type}`}>
              <span className="journee-heure">{hm(b.debut)}</span>
              <span className="journee-icone" aria-hidden="true">{ICONES[b.type]}</span>
              <span className="journee-titre">{b.titre}{b.detail && <small>{b.detail}</small>}</span>
              <span className="journee-duree">{dureeTexte(Math.round((b.fin - b.debut) / 60_000))}</span>
            </li>
          ))}
        </ol>
      )}
      {j.recettesErreur && <p className="aide">{j.recettesErreur}</p>}
      {taches && <Taches j={j} notify={notify} />}
    </section>
  );
}

function Taches({ j, notify }: { j: JourneeView; notify: (t: string) => void }) {
  const [titre, setTitre] = useState("");
  const [echeance, setEcheance] = useState("");
  const [duree, setDuree] = useState(60);
  const add = () => api.journee.add(titre, echeance || null, duree).then(() => { setTitre(""); setEcheance(""); setDuree(60); notify("Tâche ajoutée : le plan de demain est refait."); }).catch((e) => notify(errText(e)));
  const r = j.reglages;
  return (
    <div className="journee-taches" data-testid="taches">
      <div className="ligne">
        <input className="large" data-testid="titre-journee" placeholder="Ex. Projet de stats" value={titre} onChange={(e) => setTitre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && titre.trim() && add()} />
        <input type="date" data-testid="echeance-journee" value={echeance} onChange={(e) => setEcheance(e.target.value)} title="Date limite (facultatif)" />
        <select value={duree} onChange={(e) => setDuree(Number(e.target.value))} title="Temps de travail qu'il reste">
          {DUREES.map((d) => <option key={d} value={d}>{dureeTexte(d)}</option>)}
        </select>
        <button className="bouton" data-testid="ajouter-journee" onClick={add} disabled={!titre.trim()}>Ajouter</button>
      </div>
      <p className="aide">Le plan place d'abord ce qui est à rendre demain, puis les révisions, puis le reste par date limite. Indique le temps qu'il reste : change-le quand tu as avancé.</p>
      {j.taches.length > 0 && (
        <ul className="journee-gestion">
          {j.taches.map((t) => (
            <li key={t.id} className={t.fait ? "fait" : ""}>
              <input type="checkbox" checked={t.fait} title="Fait" onChange={() => api.journee.toggle(t.id).catch((e) => notify(errText(e)))} />
              <input defaultValue={t.titre} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== t.titre && void api.journee.update(t.id, { titre: e.target.value })} />
              <input type="date" value={t.echeance ?? ""} onChange={(e) => void api.journee.update(t.id, { echeance: e.target.value || null })} />
              <select value={DUREES.includes(t.dureeMin) ? t.dureeMin : ""} onChange={(e) => void api.journee.update(t.id, { dureeMin: Number(e.target.value) })}>
                {!DUREES.includes(t.dureeMin) && <option value="">{dureeTexte(t.dureeMin)}</option>}
                {DUREES.map((d) => <option key={d} value={d}>{dureeTexte(d)}</option>)}
              </select>
              <button className="lien danger" onClick={() => api.journee.remove(t.id).then(() => notify(`« ${t.titre} » supprimée.`)).catch((e) => notify(errText(e)))}>Supprimer</button>
            </li>
          ))}
        </ul>
      )}
      <label className="case"><input type="checkbox" checked={r.actif} onChange={(e) => void api.journee.settings({ actif: e.target.checked })} />
        <span>M'envoyer le plan de demain chaque soir<small>Une notification Windows, une fois par jour.</small></span></label>
      <label className="champ-ligne">Heure
        <input type="time" value={`${pad(r.heureH)}:${pad(r.heureM)}`} disabled={!r.actif}
          onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (Number.isInteger(h) && Number.isInteger(m)) void api.journee.settings({ heureH: h, heureM: m }); }} />
      </label>
    </div>
  );
}

/** Zone où Rayan parle à l'IA locale : une phrase, l'IA la traduit en actions, le plan se refait. */
function Assistant({ notify }: { notify: (t: string) => void }) {
  const [phrase, setPhrase] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [retour, setRetour] = useState<{ reponse: string; faits: string[]; sautees: string[] } | null>(null);
  const envoyer = () => {
    if (!phrase.trim() || enCours) return;
    setEnCours(true);
    setRetour(null);
    api.journee.ask(phrase)
      .then((r) => { setRetour(r); setPhrase(""); })
      .catch((e) => notify(errText(e)))
      .finally(() => setEnCours(false));
  };
  return (
    <div className="journee-assistant" data-testid="assistant">
      <div className="ligne">
        <input className="large" data-testid="phrase-assistant" placeholder="Ex. je suis crevé, décale la salle à 19 h · projet de stats pour vendredi"
          value={phrase} disabled={enCours} onChange={(e) => setPhrase(e.target.value)} onKeyDown={(e) => e.key === "Enter" && envoyer()} />
        <button className="bouton" onClick={envoyer} disabled={!phrase.trim() || enCours}>{enCours ? "Je réfléchis…" : "Envoyer"}</button>
      </div>
      {retour && (
        <div className="journee-retour" data-testid="retour-assistant">
          <p>{retour.reponse}</p>
          {retour.faits.length > 0 && <ul>{retour.faits.map((f) => <li key={f}>✓ {f}</li>)}</ul>}
          {retour.sautees.length > 0 && <p className="aide">Pas fait : {retour.sautees.join(", ")}.</p>}
        </div>
      )}
    </div>
  );
}
