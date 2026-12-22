// Mes mots, Phrases, Progrès, Méthode, Réglages.
import { useRef, useState, type FormEvent } from "react";
import { BANQUE, THEMES } from "../core/banque";
import { ETAPES_JOURS } from "../core/espacement";
import { FICHES, SOURCES } from "../core/methode";
import { emptyDb, fusionner, parseDb, type Carte as CarteMot, type Reglages as TReglages } from "../core/model";
import { normaliser } from "../core/phrase";
import { ajouterMot, bilan, motsRestants, reprendre, serie, trouverMot } from "../core/seance";
import { saveExportFile } from "../storage";
import { Barre, Barres, Carte, pct, plural, Statut, useApp } from "../ui";
import { Fiche } from "./Exercices";

const dateCourte = (t: number) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
function etat(c: CarteMot): string {
  if (c.connu) return "déjà connu";
  if (c.due === null) return "acquis";
  return c.due <= Date.now() ? "à revoir" : `revient le ${dateCourte(c.due)}`;
}

// ----- Mes mots -----------------------------------------------------------------------------------------------
function Ajouter() {
  const { db, maj } = useApp();
  const [mot, setMot] = useState("");
  const [definition, setDefinition] = useState("");
  const [phrase, setPhrase] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    const r = ajouterMot(db, mot, definition, phrase, Date.now());
    if (r.erreur) { setMsg({ ok: false, t: r.erreur }); return; }
    maj(() => r.db);
    setMsg({ ok: true, t: `« ${mot.trim()} » ajouté : il sera proposé avant ceux de la banque.` });
    setMot(""); setDefinition(""); setPhrase("");
  };
  return (
    <details className="carte ajouter">
      <summary>Ajouter un mot que j'ai croisé</summary>
      <form onSubmit={envoyer}>
        <label className="champ">Le mot<input value={mot} onChange={(e) => setMot(e.target.value)} maxLength={60} autoCapitalize="none" /></label>
        <label className="champ">Sa définition<textarea rows={2} value={definition} onChange={(e) => setDefinition(e.target.value)} maxLength={500} /></label>
        <label className="champ">Une phrase où tu l'as vu (facultatif)<textarea rows={2} value={phrase} onChange={(e) => setPhrase(e.target.value)} maxLength={500} /></label>
        <button className="btn primary" type="submit">Ajouter</button>
        {msg && <p className={msg.ok ? "ok-texte" : "ko-texte"} role="status">{msg.t}</p>}
      </form>
    </details>
  );
}

export function Carnet() {
  const { db, maj } = useApp();
  const [q, setQ] = useState("");
  const [ouvert, setOuvert] = useState<string | null>(null);
  const cle = normaliser(q).slice(1, -1);
  const lignes = db.cartes
    .flatMap((c) => { const m = trouverMot(db, c.id); return m ? [{ c, m }] : []; })
    .filter((x) => !cle || normaliser(`${x.m.mot} ${x.m.definition}`).includes(cle))
    .sort((a, b) => b.c.ajoutee - a.c.ajoutee);
  const attente = db.perso.filter((p) => !p.retire && !db.cartes.some((c) => c.id === p.id));
  const retirer = (id: string) => maj((d) => ({ ...d, perso: d.perso.map((p) => (p.id === id ? { ...p, retire: true, maj: Date.now() } : p)) }));
  return (
    <div className="pile">
      <h1>Mes mots</h1>
      <Ajouter />
      {attente.length > 0 && <p className="muted">En attente : {attente.map((p) => p.mot).join(", ")}.</p>}
      {db.cartes.length > 0 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un mot ou un sens" aria-label="Chercher un mot" />}
      {lignes.length === 0 && <p className="muted">{db.cartes.length === 0 ? "Tes mots apparaîtront ici après ta première séance." : "Aucun mot ne correspond."}</p>}
      {lignes.map(({ c, m }) => (
        <section key={c.id} className="carte ligne-mot">
          <button className="ligne-mot-tete" aria-expanded={ouvert === c.id} onClick={() => setOuvert(ouvert === c.id ? null : c.id)}>
            <b>{m.mot}</b><span>{m.definition}</span><em>{etat(c)}</em>
          </button>
          {ouvert === c.id && (
            <div>
              <Fiche mot={m} titre={false} />
              {db.phrases.filter((p) => p.mots.includes(c.id)).map((p) => <blockquote key={p.id}>{p.texte}</blockquote>)}
              <div className="actions">
                {(c.connu || c.due === null) && <button className="btn petit" onClick={() => maj((d) => reprendre(d, c.id, Date.now()))}>Remettre dans mes révisions</button>}
                {m.theme === "perso" && <button className="btn petit" onClick={() => { if (confirm(`Retirer « ${m.mot} » ?`)) retirer(c.id); }}>Retirer ce mot</button>}
              </div>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

// ----- Phrases ------------------------------------------------------------------------------------------------
export function MesPhrases() {
  const { db } = useApp();
  const liste = [...db.phrases].reverse();
  return (
    <div className="pile">
      <h1>Mes phrases</h1>
      {liste.length === 0 && <p className="muted">Chaque phrase que tu écris sera gardée ici.</p>}
      {liste.map((p) => (
        <Carte key={p.id}>
          <p className="phrase-gardee">{p.texte}</p>
          <p className="muted petit">{p.mots.map((id) => trouverMot(db, id)?.mot).filter(Boolean).join(", ")} · {dateCourte(p.at)}</p>
        </Carte>
      ))}
    </div>
  );
}

// ----- Progrès ------------------------------------------------------------------------------------------------
export function Progres() {
  const { db } = useApp();
  const b = bilan(db, Date.now());
  const noms = [...ETAPES_JOURS.map((j) => `revu après ${plural(j, "jour", "jours")}`), "acquis"];
  return (
    <div className="pile">
      <h1>Progrès</h1>
      <div className="chiffres-cles">
        <div><b>{b.appris}</b><span>mots étudiés</span></div>
        <div><b>{b.acquis}</b><span>mots acquis</span></div>
        <div><b>{b.phrases}</b><span>phrases écrites</span></div>
        <div><b>{pct(b.reussite30)}</b><span>réussite (30 jours)</span></div>
        <div><b>{serie(db, Date.now())}</b><span>jours de suite</span></div>
      </div>
      {b.appris > 0 && (
        <>
          <Carte titre="Où en sont tes mots">
            <div className="stats-types">{b.parEtape.map((n, i) => <div key={i} className="stat-type"><span>{noms[i]}</span><Barre part={n / b.appris} /><b>{n}</b></div>)}</div>
            <p className="muted petit">Plus l'écart est long, mieux le mot est installé.</p>
          </Carte>
          <Carte titre="Révisions des 7 prochains jours"><Barres valeurs={b.aVenir} etiquettes={["auj.", "dem.", "J+2", "J+3", "J+4", "J+5", "J+6"]} /></Carte>
        </>
      )}
      <Carte titre="La banque">
        <p>{BANQUE.length} mots : {THEMES.map((t) => `${t.nom.toLowerCase()} (${BANQUE.filter((m) => m.theme === t.id).length})`).join(", ")}.</p>
        <p className="muted petit">{plural(motsRestants(db).length, "mot encore à découvrir", "mots encore à découvrir")}{b.connus > 0 ? ` · ${plural(b.connus, "mot déjà connu", "mots déjà connus")}` : ""}.</p>
      </Carte>
    </div>
  );
}

// ----- Méthode ------------------------------------------------------------------------------------------------
export function Methode() {
  return (
    <div className="pile">
      <h1>Pourquoi cette méthode</h1>
      {FICHES.map((f) => (
        <Carte key={f.titre} titre={f.titre}>
          <ul className="points">{f.points.map((p) => <li key={p.texte}><Statut s={p.statut} /> <span>{p.texte}</span></li>)}</ul>
          <p className="dans-app">Dans l'app : {f.dansLApp}</p>
          <ul className="sources">{f.sources.map((id) => <li key={id}><a href={SOURCES[id].lien} target="_blank" rel="noreferrer">{SOURCES[id].texte}</a></li>)}</ul>
        </Carte>
      ))}
    </div>
  );
}

// ----- Réglages -----------------------------------------------------------------------------------------------
export function Reglages() {
  const { db, maj } = useApp();
  const [msg, setMsg] = useState("");
  const fichier = useRef<HTMLInputElement>(null);
  const set = (r: Partial<TReglages>) => maj((d) => ({ ...d, reglages: { ...d.reglages, ...r, maj: Date.now() } }));
  const exporter = async () => {
    const f = await saveExportFile(`rayans-mots-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(db, null, 2));
    if (f) setMsg(`Copie enregistrée : ${f}`);
  };
  const importer = async (f: File | undefined) => {
    if (!f) return;
    try {
      const autre = parseDb(await f.text());
      maj((d) => fusionner(d, autre));
      setMsg(`Copie importée : ${plural(autre.cartes.length, "mot", "mots")}.`);
    } catch (err) { setMsg(`Import impossible : ${(err as Error).message}`); }
  };
  return (
    <div className="pile">
      <h1>Réglages</h1>
      <Carte>
        <label className="champ">Nouveaux mots par jour (dès demain)
          <select value={db.reglages.parJour} onChange={(e) => set({ parJour: Number(e.target.value) as TReglages["parJour"] })}>
            <option value={1}>1 mot (conseillé)</option><option value={2}>2 mots</option><option value={3}>3 mots</option>
          </select>
        </label>
        <label className="champ">Un nouveau jour commence à
          <select value={db.reglages.heureJour} onChange={(e) => set({ heureJour: Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5, 6].map((h) => <option key={h} value={h}>{h} h</option>)}</select>
        </label>
        <label className="case-a-cocher"><input type="checkbox" checked={db.reglages.sons} onChange={(e) => set({ sons: e.target.checked })} /> Sons discrets</label>
        <button className="btn petit" onClick={() => set({ introVue: false })}>Revoir la présentation</button>
      </Carte>
      <Carte titre="Mes données">
        <p className="muted petit">Importer une copie ajoute son contenu au tien, sans rien effacer.</p>
        <div className="actions">
          <button className="btn" onClick={() => void exporter()}>Enregistrer une copie</button>
          <button className="btn" onClick={() => fichier.current?.click()}>Importer une copie</button>
          <input ref={fichier} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void importer(f); }} />
          <button className="btn" onClick={() => { if (confirm("Effacer tous tes mots et toutes tes phrases sur cet appareil ? C'est définitif.")) maj(() => ({ ...emptyDb(), effaceLe: Date.now(), reglages: { ...db.reglages, maj: Date.now() } })); }}>Tout effacer</button>
        </div>
        {msg && <p className="muted petit" role="status">{msg}</p>}
      </Carte>
    </div>
  );
}
