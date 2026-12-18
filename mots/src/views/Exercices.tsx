// Les exercices : phrase à trou, retrouver le mot, retrouver le sens, écrire une phrase ; et la fiche d'un mot.
import { useState, type FormEvent } from "react";
import type { Mot } from "../core/banque";
import type { Note } from "../core/espacement";
import { MAX_TEXTE } from "../core/model";
import { controlerPhrase, corriger, decouper, demandeAvis, sansCrochets, type Controle, type Verdict } from "../core/phrase";
import { copier, sonFaux, sonJuste, useApp } from "../ui";

export function Fiche({ mot, titre = true }: { mot: Mot; titre?: boolean }) {
  return (
    <div className="fiche-mot">
      {titre && <p className="mot-vedette">{mot.mot} {mot.theme !== "perso" && <small>{mot.nature}</small>}</p>}
      <p className="definition">{mot.definition}</p>
      {mot.nuance && <p><b>La nuance.</b> {mot.nuance}</p>}
      {mot.associations.length > 0 && <p className="associations">{mot.associations.map((a) => <span key={a} className="pastille">{a}</span>)}</p>}
      {mot.erreur && <p className="piege"><b>À éviter.</b> « {mot.erreur.phrase} » {mot.erreur.pourquoi}</p>}
    </div>
  );
}

/** Le mot à taper : dans une phrase à trou, ou à partir de sa seule définition. */
export function Rappel({ mot, phrase, aide, definition = true, onFin }: { mot: Mot; phrase?: string; aide?: boolean; definition?: boolean; onFin: (note: Note) => void }) {
  const { db } = useApp();
  const [texte, setTexte] = useState("");
  const [v, setV] = useState<Verdict | null>(null);
  const trou = phrase ? decouper(phrase) : null;
  const attendu = trou?.forme || mot.mot;
  const valider = (reponse: string) => {
    const r = corriger(mot, attendu, reponse);
    (r.juste ? sonJuste : sonFaux)(db.reglages.sons);
    setV(r);
  };
  const envoyer = (e: FormEvent) => { e.preventDefault(); if (!v && texte.trim()) valider(texte); };
  return (
    <>
      <p className="consigne-exo">{trou ? "Quel mot manque ?" : "Quel mot a ce sens ?"}</p>
      {definition && <p className="definition">{mot.definition}</p>}
      {trou && <p className="phrase-exo">{trou.avant}<span className={`trou ${v ? "rempli" : ""}`}>{v ? attendu : aide ? `${attendu.slice(0, 1)}…` : "…"}</span>{trou.apres}</p>}
      <form className="saisie" onSubmit={envoyer}>
        <input autoFocus value={texte} onChange={(e) => setTexte(e.target.value)} readOnly={!!v} placeholder={aide ? `Commence par « ${attendu.slice(0, 1)} »` : "Ta réponse"} aria-label="Ta réponse" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
        {!v && <button className="btn primary" type="submit" disabled={!texte.trim()}>Vérifier</button>}
        {!v && <button className="btn" type="button" onClick={() => valider("")}>Je ne sais plus</button>}
      </form>
      {v && (
        <div className="retour-question" role="status">
          <p className={`verdict ${v.juste ? "ok" : "ko"}`}>{v.juste ? "Bien retrouvé !" : `C'était « ${attendu} ».`}</p>
          {v.remarque && <p>{v.remarque}</p>}
          {!v.juste && mot.nuance && <p className="muted">{mot.nuance}</p>}
          <button className="btn primary" autoFocus onClick={() => onFin(v.juste ? "reussi" : "rate")}>Continuer</button>
        </div>
      )}
    </>
  );
}

const NOTES: { id: Note; nom: string; aide: string }[] = [
  { id: "reussi", nom: "Réussi", aide: "j'en suis sûr" },
  { id: "doute", nom: "J'ai un doute", aide: "revoir demain" },
  { id: "rate", nom: "À revoir", aide: "reprendre du début" },
];

function Autonote({ onFin }: { onFin: (n: Note) => void }) {
  return (
    <div className="autonote">
      {NOTES.map((n) => <button key={n.id} className="btn" onClick={() => onFin(n.id)}><b>{n.nom}</b><small>{n.aide}</small></button>)}
    </div>
  );
}

/** Le mot est donné : dire son sens, puis comparer. */
export function Sens({ mot, onFin }: { mot: Mot; onFin: (n: Note) => void }) {
  const [texte, setTexte] = useState("");
  const [vu, setVu] = useState(false);
  return (
    <>
      <p className="consigne-exo">Que veut dire ce mot ?</p>
      <p className="mot-vedette">{mot.mot}</p>
      <textarea autoFocus rows={2} value={texte} onChange={(e) => setTexte(e.target.value)} readOnly={vu} placeholder="Explique-le avec tes mots" aria-label="Ta définition" />
      {!vu ? <button className="btn primary" onClick={() => setVu(true)}>{texte.trim() ? "Comparer" : "Voir la réponse"}</button> : (
        <div className="retour-question">
          <Fiche mot={mot} titre={false} />
          <p><b>As-tu dit la même idée ?</b></p>
          <Autonote onFin={onFin} />
        </div>
      )}
    </>
  );
}

/** Écrire une phrase (un mot) ou un petit texte (plusieurs mots) : forme vérifiée, sens jugé par soi-même. */
export function Ecrire({ mots, noter, onFin }: { mots: Mot[]; noter: boolean; onFin: (texte: string, n: Note) => void }) {
  const { db } = useApp();
  const [texte, setTexte] = useState("");
  const [c, setC] = useState<Controle | null>(null);
  const [copie, setCopie] = useState<string | null>(null);
  const [rappel, setRappel] = useState(false);
  const plusieurs = mots.length > 1;
  return (
    <>
      <p className="consigne-exo">{plusieurs ? "Écris un petit texte (2 à 4 phrases) avec ces mots" : "Écris une phrase à toi, sur ta vie, tes études ou l'actualité"}</p>
      <p className="mot-vedette">{mots.map((m) => m.mot).join(" · ")}</p>
      {(noter || plusieurs) && !c?.ok && (rappel
        ? mots.map((m) => <p key={m.id} className="muted">{plusieurs && <b>{m.mot} : </b>}{m.definition}</p>)
        : <button className="btn petit" onClick={() => setRappel(true)}>Revoir le sens</button>)}
      <textarea autoFocus maxLength={MAX_TEXTE} rows={plusieurs ? 5 : 3} value={texte} onChange={(e) => { setTexte(e.target.value); setC(null); setCopie(null); }} placeholder={plusieurs ? "Ton texte" : "Ta phrase"} aria-label={plusieurs ? "Ton texte" : "Ta phrase"} spellCheck lang="fr" />
      {!c?.ok && <button className="btn primary" disabled={!texte.trim()} onClick={() => setC(controlerPhrase(mots, texte, db.phrases.map((p) => p.texte)))}>Vérifier</button>}
      {c && c.bloquants.length > 0 && <ul className="ko-texte" role="alert">{c.bloquants.map((b) => <li key={b}>{b}</li>)}</ul>}
      {c?.ok && (
        <div className="retour-question">
          <p className="ok-texte"><b>La forme est bonne.</b> {c.conseils.join(" ")}</p>
          <p>L'app ne peut pas juger le sens : à toi de vérifier.</p>
          {mots.map((m) => (
            <div key={m.id} className="controle">
              <p><b>{plusieurs ? `${m.mot} : ` : ""}{m.controle}</b></p>
              {m.phrases.length > 0 && <p className="muted petit">Bon emploi : « {sansCrochets(m.phrases[m.phrases.length - 1])} »</p>}
              {m.erreur && <p className="muted petit">À éviter : « {m.erreur.phrase} » {m.erreur.pourquoi}</p>}
            </div>
          ))}
          <button className="btn petit" onClick={async () => setCopie((await copier(demandeAvis(mots, texte))) ? "Copié : colle-le dans ChatGPT ou Claude." : "Copie refusée par l'appareil.")}>Copier pour demander un avis à une IA</button>
          {copie && <p className="muted petit" role="status">{copie}</p>}
          {noter ? <Autonote onFin={(n) => onFin(texte, n)} /> : <p><button className="btn primary" onClick={() => onFin(texte, "reussi")}>{plusieurs ? "Garder ce texte" : "Garder cette phrase"}</button></p>}
        </div>
      )}
    </>
  );
}
