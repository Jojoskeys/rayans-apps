// Accueil, séance du jour, présentation du premier lancement.
import { useCallback, useState } from "react";
import type { Mot } from "../core/banque";
import type { Note } from "../core/espacement";
import { dayKey } from "../core/model";
import { sansCrochets } from "../core/phrase";
import { ajouterPhrase, decouvrir, dejaConnu, finirJour, motsRestants, noter, resteAFaire, serie, trouverMot, TROP_DE_REVISIONS, type Etape } from "../core/seance";
import { Barre, Carte, plural, useApp } from "../ui";
import { Ecrire, Fiche, Rappel, Sens } from "./Exercices";

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Un nouveau mot : deviner, comprendre, deux phrases à trou, puis sa propre phrase. */
function Nouveau({ mot, onFini, onConnu }: { mot: Mot; onFini: (phrase: string | null) => void; onConnu: () => void }) {
  const aDesPhrases = mot.phrases.length >= 3;
  const [pas, setPas] = useState(aDesPhrases ? 0 : 1);
  const [idee, setIdee] = useState("");
  if (pas === 0)
    return (
      <>
        <p className="consigne-exo">D'après cette phrase, que veut dire « {mot.mot} » ?</p>
        <p className="phrase-exo">{sansCrochets(mot.phrases[0])}</p>
        <textarea autoFocus rows={2} value={idee} onChange={(e) => setIdee(e.target.value)} placeholder="Ton idée, même approximative" aria-label="Ton idée" />
        <div className="actions">
          <button className="btn primary" onClick={() => setPas(1)}>{idee.trim() ? "Voir la définition" : "Je ne sais pas"}</button>
          <button className="btn" onClick={onConnu}>Je le connais déjà</button>
        </div>
      </>
    );
  if (pas === 1)
    return (
      <>
        <Fiche mot={mot} />
        {idee.trim() && <p className="muted">Ton idée : « {idee.trim()} »</p>}
        <div className="actions">
          <button className="btn primary" autoFocus onClick={() => setPas(aDesPhrases ? 2 : 4)}>J'ai compris</button>
          {!aDesPhrases && <button className="btn" onClick={onConnu}>Je le connais déjà</button>}
        </div>
      </>
    );
  if (pas === 2 || pas === 3) return <Rappel key={pas} mot={mot} phrase={mot.phrases[pas - 1]} aide={pas === 2} definition={false} onFin={() => setPas(pas + 1)} />;
  return (
    <>
      <Ecrire mots={[mot]} noter={false} onFin={(t) => onFini(t)} />
      <button className="lien-discret" onClick={() => onFini(null)}>Passer l'écriture pour aujourd'hui</button>
    </>
  );
}

const TITRES: Record<Etape["type"], string> = { revision: "Révision", nouveau: "Mot du jour", texte: "Petit texte de la semaine" };
type EtapeFile = Etape & { reprise?: boolean };

function Deroule({ depart, onFin }: { depart: Etape[]; onFin: () => void }) {
  const { db, maj } = useApp();
  // File figée au départ ; un mot raté revient à la fin, sans compter une seconde fois.
  const [file, setFile] = useState<EtapeFile[]>(depart);
  const [i, setI] = useState(0);
  const suivant = (ajout?: EtapeFile) => {
    const f = ajout ? [...file, ajout] : file;
    if (ajout) setFile(f);
    window.scrollTo({ top: 0 });
    if (i + 1 >= f.length) { maj((d) => finirJour(d, Date.now())); onFin(); } else setI(i + 1);
  };
  const e = file[i];

  const corps = () => {
    if (e.type === "texte") {
      const mots = e.ids.map((id) => trouverMot(db, id)).filter((m): m is Mot => !!m);
      return (
        <>
          <Ecrire mots={mots} noter={false} onFin={(t) => { maj((d) => ajouterPhrase(d, e.ids, t, Date.now(), newId())); suivant(); }} />
          <button className="lien-discret" onClick={() => suivant()}>Passer cette fois</button>
        </>
      );
    }
    const mot = trouverMot(db, e.id);
    if (!mot) return <><p>Ce mot a été retiré.</p><button className="btn primary" onClick={() => suivant()}>Continuer</button></>;
    if (e.type === "nouveau")
      return (
        <Nouveau mot={mot}
          onFini={(t) => { maj((d) => { const n = decouvrir(d, e.id, Date.now()); return t ? ajouterPhrase(n, [e.id], t, Date.now(), newId()) : n; }); suivant(); }}
          onConnu={() => {
            const { db: suite, remplacant } = dejaConnu(db, e.id, Date.now());
            maj(() => suite);
            if (remplacant) setFile(file.map((x, k): EtapeFile => (k === i ? { type: "nouveau", id: remplacant } : x))); else suivant();
          }} />
      );
    const fin = (note: Note, texte?: string) => {
      if (!e.reprise) maj((d) => noter(d, e.id, note, Date.now(), newId()));
      if (texte) maj((d) => ajouterPhrase(d, [e.id], texte, Date.now(), newId()));
      suivant(note === "rate" && !e.reprise ? { type: "revision", id: e.id, exo: "mot", reprise: true } : undefined);
    };
    switch (e.exo) {
      case "sens": return <Sens mot={mot} onFin={(n) => fin(n)} />;
      case "phrase": return <Ecrire mots={[mot]} noter onFin={(t, n) => fin(n, t)} />;
      case "mot": return <Rappel mot={mot} onFin={(n) => fin(n)} />;
      case "trou-aide": return <Rappel mot={mot} phrase={mot.phrases[0]} aide onFin={(n) => fin(n)} />;
      case "trou": return <Rappel mot={mot} phrase={mot.phrases[mot.phrases.length - 1]} onFin={(n) => fin(n)} />;
    }
  };

  return (
    <div className="pile">
      <div className="partie-tete"><h2>{e.type === "revision" && e.reprise ? "Encore une fois" : TITRES[e.type]}</h2><span className="progression">{i + 1} / {file.length}</span><button className="btn petit" onClick={onFin}>Arrêter</button></div>
      <Barre part={i / file.length} />
      <Carte className="exercice" key={`${i}-${e.type === "texte" ? "texte" : e.id}`}>{corps()}</Carte>
    </div>
  );
}

export default function PageSeance() {
  const { db, aller } = useApp();
  const [file, setFile] = useState<Etape[] | null>(null);
  const retour = useCallback(() => setFile(null), []);
  if (file) return <Deroule depart={file} onFin={retour} />;

  const now = Date.now();
  const reste = resteAFaire(db, now);
  const n = serie(db, now);
  const revisions = reste.filter((e) => e.type === "revision").length;
  const nouveaux = reste.filter((e) => e.type === "nouveau");
  const texte = reste.some((e) => e.type === "texte");
  const jour = db.jours[dayKey(now, db.reglages.heureJour)];
  const duJour = (jour?.nouveaux ?? []).map((id) => trouverMot(db, id)).filter((m): m is Mot => !!m);
  const fini = reste.length === 0;
  return (
    <div className="pile">
      <Carte className="hero">
        <div className="hero-tete">
          <div>
            <h1>{fini ? "C'est fait pour aujourd'hui" : nouveaux.length > 1 ? "Tes mots du jour" : nouveaux.length ? "Ton mot du jour" : "Tes révisions"}</h1>
            <p className="muted">{fini ? "À demain : tes mots reviendront au bon moment." : `Environ ${Math.max(2, Math.round(revisions * 0.5 + nouveaux.length * 3 + (texte ? 4 : 0)))} minutes`}</p>
          </div>
          <div className="serie"><b>{n}</b><span>{n > 1 ? "jours de suite" : "jour de suite"}</span></div>
        </div>
        {!fini && (
          <>
            <ul className="etapes-apercu">
              {revisions > 0 && <li>{plural(revisions, "mot à revoir", "mots à revoir")}</li>}
              {nouveaux.map((e) => <li key={e.id}>Nouveau : <b className="nouveau-mot">{trouverMot(db, e.id)?.mot}</b></li>)}
              {texte && <li>Le petit texte de la semaine</li>}
              {jour?.nouveaux.length === 0 && revisions > TROP_DE_REVISIONS && <li className="muted">Pas de nouveau mot aujourd'hui : on consolide d'abord.</li>}
            </ul>
            <button className="btn primary gros" autoFocus onClick={() => setFile(reste)}>Commencer</button>
          </>
        )}
      </Carte>
      {fini && duJour.map((m) => <Carte key={m.id} titre="Le mot du jour"><Fiche mot={m} /><p className="muted">Défi : place « {m.mot} » dans une vraie conversation ou un message aujourd'hui.</p></Carte>)}
      {fini && motsRestants(db).length === 0 && <Carte titre="Tu as vu tous les mots"><p>Ajoute ceux que tu croises dans tes lectures.</p><button className="btn" onClick={() => aller("mots")}>Ajouter un mot</button></Carte>}
    </div>
  );
}

export function Presentation() {
  const { maj } = useApp();
  return (
    <Carte className="hero">
      <h1>Un mot par jour, à savoir employer</h1>
      <p>Environ 5 minutes par jour.</p>
      <ul className="guide">
        <li><b>Découvrir</b> : tu devines le sens, puis tu lis la définition, la nuance et l'erreur à éviter.</li>
        <li><b>Retrouver</b> : tu tapes le mot de mémoire, sans choix proposés.</li>
        <li><b>Employer</b> : tu écris ta propre phrase.</li>
        <li><b>Revoir</b> : le mot revient après 1, 3, 7, 14, 30 puis 60 jours.</li>
      </ul>
      <button className="btn primary gros" onClick={() => maj((d) => ({ ...d, reglages: { ...d.reglages, introVue: true, maj: Date.now() } }))}>C'est parti</button>
    </Carte>
  );
}
