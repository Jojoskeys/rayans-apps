import { useEffect, useMemo, useState } from "react";
import { dateCourte } from "../core/donnees.ts";
import { correspond, etiquettes, NOMS_ETIQUETTES, remarques } from "../core/lecture.ts";
import type { Action, Etiquettes, Recette } from "../core/types.ts";
import type { Etat } from "./api-types.ts";
import { Courses, type Source } from "./Courses.tsx";
import { MonPlan } from "./Plan.tsx";
// Icône de l'app (icones/fabriquer.py), en 64 px dans le code.
const LOGO = "data:image/png;base64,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";


type Vue = "recettes" | "plan" | "courses" | "ajouter";
type Filtre = "tout" | keyof Etiquettes;
const api = window.recettes;

export function App() {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [vue, setVue] = useState<Vue>("recettes");
  const [choisie, setChoisie] = useState<string | null>(null);
  const [source, setSource] = useState<Source>({ type: "panier" });

  useEffect(() => {
    api.getState().then(setEtat);
    return api.onChange(() => api.getState().then(setEtat));
  }, []);

  if (!etat) return <div className="chargement">Chargement…</div>;
  const toutes = [...etat.donnees.perso, ...etat.recettes];
  const agir = async (a: Action) => setEtat(await api.dispatch(a));
  const panier = toutes.filter((r) => etat.donnees.panier.includes(r.id));

  return (
    <div className="app">
      <nav className="navigation-principale">
        <div className="marque"><img className="logo" src={LOGO} alt="" />Rayan's Recettes</div>
        <button className={vue === "recettes" ? "actif" : ""} data-testid="nav-recettes" onClick={() => setVue("recettes")}>
          Recettes <span className="compte">{toutes.length}</span>
        </button>
        <button className={vue === "plan" ? "actif" : ""} data-testid="nav-plan" onClick={() => setVue("plan")}>
          Mon plan
        </button>
        <button className={vue === "courses" ? "actif" : ""} data-testid="nav-courses" onClick={() => setVue("courses")}>
          Liste de courses {panier.length > 0 && <span className="compte plein">{panier.length}</span>}
        </button>
        <button className={vue === "ajouter" ? "actif" : ""} data-testid="nav-ajouter" onClick={() => setVue("ajouter")}>
          Ajouter une recette
        </button>
        <div className="pied">
          {!etat.trouve && <p className="aide">Dossier de Rayan's Favoris introuvable. Les recettes ajoutées à la main restent disponibles.</p>}
          {etat.illisibles.length > 0 && <p className="aide">{etat.illisibles.length} fiche(s) illisible(s) sautée(s).</p>}
          <button className="lien" onClick={async () => setEtat(await api.actualiser())}>↻ Relire les recettes</button>
          <button className="lien" onClick={() => api.ouvrirDossier()}>Ouvrir le dossier des favoris</button>
          <small>Version {etat.version}</small>
        </div>
      </nav>
      <main className="contenu">
        {etat.warning && <p className="bandeau">{etat.warning}</p>}
        {vue === "recettes" && <Recettes etat={etat} toutes={toutes} choisie={choisie} setChoisie={setChoisie} agir={agir} />}
        {vue === "plan" && <MonPlan etat={etat} toutes={toutes} agir={agir}
          voirRecette={(id) => { setChoisie(id); setVue("recettes"); }}
          voirCourses={(s) => { setSource(s); setVue("courses"); }} />}
        {vue === "courses" && <Courses etat={etat} toutes={toutes} panier={panier} source={source} setSource={setSource} agir={agir} />}
        {vue === "ajouter" && <Ajouter onAjout={async (r) => { await agir({ type: "ajouterPerso", recette: r }); setChoisie(r.id); setVue("recettes"); }} />}
      </main>
    </div>
  );
}

// ----- Liste et détail ---------------------------------------------------------------------------

function Recettes({ etat, toutes, choisie, setChoisie, agir }: {
  etat: Etat; toutes: Recette[]; choisie: string | null; setChoisie: (id: string) => void; agir: (a: Action) => void;
}) {
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tout");
  const [favorisSeuls, setFavorisSeuls] = useState(false);
  const d = etat.donnees;
  const tags = useMemo(() => new Map(toutes.map((r) => [r.id, etiquettes(r)])), [toutes]);
  const visibles = toutes.filter((r) =>
    correspond(r, recherche) && (filtre === "tout" || tags.get(r.id)![filtre]) && (!favorisSeuls || d.favoris.includes(r.id)));
  const actuelle = visibles.find((r) => r.id === choisie) ?? visibles[0] ?? null;

  return (
    <div className="grille">
      <section className="colonne-liste">
        <input type="search" placeholder="Chercher une recette, un ingrédient…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        <div className="puces">
          {(["tout", "proteines", "rapide", "collation", "repas"] as Filtre[]).map((f) => (
            <button key={f} className={`puce ${filtre === f ? "actif" : ""}`} onClick={() => setFiltre(f)}>
              {f === "tout" ? "Tout" : NOMS_ETIQUETTES[f]}
            </button>
          ))}
          <button className={`puce ${favorisSeuls ? "actif" : ""}`} onClick={() => setFavorisSeuls(!favorisSeuls)}>★ Favoris</button>
        </div>
        {visibles.length === 0 && <p className="vide">{toutes.length ? "Aucune recette ne correspond." : "Aucune recette pour l'instant. Rayan's Favoris les ajoute quand il trouve une vidéo de recette."}</p>}
        <ul className="liste">
          {visibles.map((r) => {
            const t = tags.get(r.id)!;
            const faites = d.faites[r.id]?.length ?? 0;
            return (
              <li key={r.id} data-testid="carte-recette" className={`carte-recette ${actuelle?.id === r.id ? "choisie" : ""}`} onClick={() => setChoisie(r.id)}>
                <input type="checkbox" title="Ajouter à la liste de courses" data-testid="panier" checked={d.panier.includes(r.id)}
                  onClick={(e) => e.stopPropagation()} onChange={(e) => agir({ type: "panier", id: r.id, dedans: e.target.checked })} />
                <div className="carte-texte">
                  <div className="carte-titre">{d.favoris.includes(r.id) && <span className="etoile">★</span>}{r.titre}</div>
                  <div className="mini-tags">
                    {(Object.keys(NOMS_ETIQUETTES) as (keyof Etiquettes)[]).filter((k) => t[k]).map((k) => <span key={k}>{NOMS_ETIQUETTES[k]}</span>)}
                    {r.origine === "perso" && <span className="perso">Ajoutée à la main</span>}
                    {faites > 0 && <span className="faite">Faite ×{faites}</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="colonne-detail">
        {actuelle ? <Detail r={actuelle} etat={etat} tags={tags.get(actuelle.id)!} agir={agir} /> : <p className="vide">Choisissez une recette.</p>}
      </section>
    </div>
  );
}

function Detail({ r, etat, tags, agir }: { r: Recette; etat: Etat; tags: Etiquettes; agir: (a: Action) => void }) {
  const d = etat.donnees;
  const favori = d.favoris.includes(r.id);
  const dates = d.faites[r.id] ?? [];
  const rq = remarques(r);
  return (
    <article className="carte detail">
      <header>
        <h1>{r.titre}</h1>
        <div className="mini-tags">
          {(Object.keys(NOMS_ETIQUETTES) as (keyof Etiquettes)[]).filter((k) => tags[k]).map((k) => <span key={k}>{NOMS_ETIQUETTES[k]}</span>)}
          {r.portions && <span className="neutre">{r.portions}</span>}
          {r.kcal !== undefined && <span className="neutre">≈ {r.kcal} kcal / portion</span>}
          {r.proteines !== undefined && <span className="neutre">≈ {r.proteines} g de protéines / portion</span>}
        </div>
      </header>
      <div className="actions">
        <button className={`bouton secondaire ${favori ? "favori" : ""}`} onClick={() => agir({ type: "favori", id: r.id })}>{favori ? "★ En favori" : "☆ Favori"}</button>
        <button className="bouton" data-testid="faite" onClick={() => agir({ type: "faite", id: r.id, at: Date.now() })}>✓ Je l'ai faite</button>
        <label className="bouton secondaire">
          <input type="checkbox" checked={d.panier.includes(r.id)} onChange={(e) => agir({ type: "panier", id: r.id, dedans: e.target.checked })} /> Liste de courses
        </label>
        {r.lien && <button className="bouton secondaire" onClick={() => api.ouvrirLien(r.lien!)}>▶ Voir la vidéo</button>}
        {r.origine === "perso" && <button className="lien danger" onClick={() => { if (confirm(`Supprimer « ${r.titre} » ?`)) agir({ type: "supprimerPerso", id: r.id }); }}>Supprimer</button>}
      </div>
      {dates.length > 0 && (
        <p className="faites">
          Faite {dates.length} fois :{" "}
          {dates.slice().reverse().map((t) => (
            <span key={t} className="date">{dateCourte(t)}<button title="Retirer cette date" onClick={() => agir({ type: "annulerFaite", id: r.id, at: t })}>×</button></span>
          ))}
        </p>
      )}
      <div className="remarques" data-testid="remarques">
        <div className="remarque halal">
          <h3>Halal</h3>
          {rq.halal.map((p) => <p key={p}>{p}</p>)}
          {rq.aVerifier.map((i) => <p key={i} className="alerte">À vérifier : {i}</p>)}
          {!rq.halal.length && !rq.aVerifier.length && <p className="discret">Rien de signalé. Vérifie quand même la viande et les produits transformés.</p>}
        </div>
        <div className="remarque seche">
          <h3>Sèche et sport</h3>
          {rq.seche.map((p) => <p key={p}>{p}</p>)}
          {!rq.seche.length && <p className="discret">Pas de remarque dans la fiche.</p>}
        </div>
      </div>
      <div className="deux-colonnes">
        <div>
          <h2>Ingrédients</h2>
          <ul className="ingredients">{r.ingredients.map((i, n) => <li key={n}>{i}</li>)}</ul>
        </div>
        <div>
          <h2>Étapes</h2>
          {r.etapes.length ? <ol className="etapes">{r.etapes.map((e, n) => <li key={n}>{e}</li>)}</ol> : <p className="discret">Pas d'étapes notées.</p>}
        </div>
      </div>
      {r.resume && <p className="resume"><b>La vidéo :</b> {r.resume}</p>}
    </article>
  );
}

// ----- Ajouter une recette ---------------------------------------------------------------------------

function Ajouter({ onAjout }: { onAjout: (r: Recette) => void }) {
  const [f, setF] = useState({ titre: "", lien: "", portions: "", ingredients: "", etapes: "", remarques: "", kcal: "", proteines: "" });
  const champ = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const lignes = (s: string) => s.split("\n").map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);
  const ok = f.titre.trim() && lignes(f.ingredients).length;
  return (
    <form className="carte formulaire" onSubmit={(e) => {
      e.preventDefault();
      if (!ok) return;
      onAjout({
        id: `perso-${crypto.randomUUID()}`, titre: f.titre.trim(), portions: f.portions.trim() || undefined,
        ingredients: lignes(f.ingredients), etapes: lignes(f.etapes), lien: f.lien.trim() || undefined,
        pourRayan: f.remarques.trim() || undefined, origine: "perso",
        ...(Number(f.kcal) > 0 ? { kcal: Math.round(Number(f.kcal)) } : {}),
        ...(Number(f.proteines) > 0 ? { proteines: Math.round(Number(f.proteines)) } : {}),
      });
    }}>
      <h1>Ajouter une recette</h1>
      <label>Nom<input {...champ("titre")} placeholder="Ex. Bowl poulet riz" required /></label>
      <div className="deux-colonnes">
        <label>Lien de la vidéo (facultatif)<input {...champ("lien")} placeholder="https://…" /></label>
        <label>Portions (facultatif)<input {...champ("portions")} placeholder="Ex. 2 personnes" /></label>
      </div>
      <div className="deux-colonnes">
        <label>Ingrédients (un par ligne)<textarea rows={8} {...champ("ingredients")} placeholder={"150 g de poulet halal\n80 g de riz"} /></label>
        <label>Étapes (une par ligne)<textarea rows={8} {...champ("etapes")} placeholder={"Cuire le riz\nGriller le poulet"} /></label>
      </div>
      <div className="deux-colonnes">
        <label>kcal par portion (facultatif, si tu les connais)<input type="number" min="0" {...champ("kcal")} /></label>
        <label>Protéines par portion en g (facultatif)<input type="number" min="0" {...champ("proteines")} /></label>
      </div>
      <label>Remarques (halal, sèche…)<textarea rows={3} {...champ("remarques")} /></label>
      <div><button className="bouton" type="submit" disabled={!ok}>Ajouter</button></div>
    </form>
  );
}
