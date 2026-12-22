// Rayan's Manga sur l'iPhone : mes séries et où j'en suis, mes propres fichiers (CBZ, ZIP, images) lisibles sans
// connexion. Rien n'est téléchargé depuis un site : l'app ne lit que des fichiers choisis sur le téléphone.
import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { store } from "../shared/sync.ts";
import { mountChrome } from "../shared/chrome.ts";
import {
  ajouterSerie, aReprendre, chapitreSuivant, devinerTitre, lireNombre, livresDe, livreSuivant, modifierSerie, nettoyerManga, noterPosition,
  noterSuivi, plateforme, PLATEFORMES, poserLivre, positionDe, SENS, serieNommee, seriesTriees, STATUTS, suiviDe, supprimerLivre, supprimerSerie,
  tailleLisible, texteSuivi, type Livre, type MangaData, type Position, type Sens, type Serie, type Statut,
} from "../shared/manga.ts";
import { effacerFiche, importer, listerFiches, nettoyerRestes, type Fiche } from "../shared/manga-fichiers.ts";
import { FichierRefuse } from "../shared/manga-zip.ts";
import { Lecteur } from "./manga-lecteur.tsx";
import "./telecommande.css";
import "./petites.css";
import "./manga.css";

const FICHIER = "manga";
/** Positions écrites sans cesse pendant la lecture, une par livre ; versées dans les données synchronisées en quittant. */
const EN_COURS = "rm:manga:lecture";
const nouvelId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const lireTexte = (t: string | null) => { try { return nettoyerManga(t ? JSON.parse(t) : null); } catch { return nettoyerManga(null); } };
/** Données à jour sur l'appareil : la synchro a pu les compléter depuis l'affichage. */
const lireLocal = () => lireTexte(localStorage.getItem(`rm:data:${FICHIER}`));
const lireEnCours = (): Record<string, Position> => { try { return JSON.parse(localStorage.getItem(EN_COURS) ?? "{}"); } catch { return {}; } };
const avecEnCours = (d: MangaData) => Object.values(lireEnCours()).reduce(noterPosition, d);

const lireRoute = () => { const m = location.hash.match(/^#(serie|lire)\/(.+)$/); return m ? { vue: m[1], id: decodeURIComponent(m[2]) } : { vue: "", id: "" }; };
const aller = (h: string) => { location.hash = h; };
const estImage = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|avif)$/i.test(f.name);

type Changer = (f: (d: MangaData) => MangaData) => void;
type Msg = { ok: boolean; texte: string } | null;

function App() {
  const [d, setD] = useState<MangaData | null>(null);
  const [fiches, setFiches] = useState<Fiche[] | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [route, setRoute] = useState(lireRoute);
  const [travail, setTravail] = useState("");
  const recharger = useCallback(async () => {
    try { setFiches(await listerFiches()); } catch {
      setFiches((f) => f ?? []);
      setMsg({ ok: false, texte: "Les fichiers du téléphone ne sont pas accessibles. Ferme l'app et rouvre-la." });
    }
  }, []);
  const changer: Changer = useCallback((f) => {
    const avant = lireLocal(), n = f(avant);
    if (n !== avant) store.save(FICHIER, JSON.stringify(n));
    setD(n);
  }, []);
  const garder = useCallback(() => changer(avecEnCours), [changer]);

  useEffect(() => {
    void store.load(FICHIER).then(garder);
    void recharger().then(() => nettoyerRestes(Date.now()).catch(() => {}));
    const h = () => { garder(); setRoute(lireRoute()); setMsg(null); };
    addEventListener("hashchange", h);
    return () => removeEventListener("hashchange", h);
  }, [recharger, garder]);

  // App mise en arrière-plan ou fermée : la position rejoint les données synchronisées. En capture, pour passer avant
  // l'envoi automatique de chrome.ts.
  useEffect(() => {
    const h = () => { if (document.visibilityState === "hidden") garder(); };
    document.addEventListener("visibilitychange", h, { capture: true });
    addEventListener("pagehide", garder);
    return () => { document.removeEventListener("visibilitychange", h, { capture: true }); removeEventListener("pagehide", garder); };
  }, [garder]);

  if (!d || !fiches) return <div className="tc"><h1>Manga</h1><section className="carte"><p>Chargement…</p></section></div>;

  const ajouterFichiers = async (choisis: File[], serieId?: string) => {
    if (!choisis.length || travail) return;
    setMsg(null);
    setTravail("Préparation…");
    // Demande au téléphone de ne pas effacer les fichiers de lui-même (accordé ou non par iOS).
    void navigator.storage?.persist?.().catch(() => false);
    const images = choisis.filter(estImage);
    const sources: (File | File[])[] = [...choisis.filter((f) => !estImage(f)), ...(images.length ? [images] : [])];
    let faits = 0;
    const soucis: string[] = [];
    for (const s of sources) {
      const { titre, serie, tome } = devinerTitre(Array.isArray(s) ? (serieId ? `${s.length} image${s.length > 1 ? "s" : ""}` : "Mes images") : s.name);
      try {
        const { fiche, deja } = await importer(s, titre, (i, n) => setTravail(`${titre} : page ${i} sur ${n}`));
        changer((x) => {
          const now = Date.now(), connu = x.livres.find((l) => l.id === fiche.id);
          let cible = serieId && x.series.some((y) => y.id === serieId) ? serieId : connu?.serie ?? serieNommee(x, serie)?.id;
          if (!cible) { cible = nouvelId(); x = ajouterSerie(x, serie, now, cible); }
          if (connu && connu.serie !== cible) soucis.push(`« ${connu.titre} » est maintenant rangé dans « ${x.series.find((y) => y.id === cible)!.nom} ».`);
          if (connu) return connu.serie === cible ? x : { ...x, livres: x.livres.map((l) => (l === connu ? { ...l, serie: cible!, maj: now } : l)) };
          return poserLivre(x, { id: fiche.id, serie: cible, titre, tome, pages: fiche.pages.length, ajoute: now, maj: now });
        });
        if (deja) soucis.push(`« ${titre} » était déjà sur ce téléphone.`); else faits++;
      } catch (e) {
        soucis.push(`« ${titre} » : ${e instanceof FichierRefuse ? e.message : "l'import n'a pas marché. Réessaie."}`);
      }
    }
    setTravail("");
    await recharger();
    const s = faits > 1 ? "s" : "";
    setMsg({ ok: !soucis.length, texte: [faits > 0 && `${faits} fichier${s} ajouté${s}, lisible${s} sans connexion.`, ...soucis].filter(Boolean).join(" ") });
  };
  const effacer = async (f: Fiche) => {
    try { await effacerFiche(f); } catch { setMsg({ ok: false, texte: "Le fichier n'a pas pu être supprimé. Réessaie." }); }
    await recharger();
  };

  const presents = new Set(fiches.map((f) => f.id));
  const livre = route.vue === "lire" ? d.livres.find((l) => l.id === route.id) : undefined;
  const fiche = livre && fiches.find((f) => f.id === livre.id);
  const serie = d.series.find((s) => s.id === (route.vue === "serie" ? route.id : livre?.serie));

  if (livre && fiche && serie) {
    const suivant = livreSuivant(d, livre.id);
    return (
      <Lecteur key={livre.id} fiche={fiche} titre={livre.titre} sens={serie.sens} depart={positionDe(d, livre.id)}
        noter={(p) => { try { localStorage.setItem(EN_COURS, JSON.stringify({ ...lireEnCours(), [livre.id]: { id: livre.id, ...p, maj: Date.now() } })); } catch { /* stockage plein */ } }}
        changerSens={(sens) => changer((x) => modifierSerie(x, serie.id, { sens }, Date.now()))}
        suivant={suivant && presents.has(suivant.id) ? { titre: suivant.titre, ouvrir: () => location.replace(`#lire/${suivant.id}`) } : undefined}
        fermer={() => location.replace(`#serie/${serie.id}`)} />
    );
  }
  const commun = { d, changer, fiches, presents, travail, ajouterFichiers, effacer };
  return (
    <div className="tc manga">
      {serie ? <PageSerie key={serie.id} {...commun} s={serie} /> : <Bibliotheque {...commun} />}
      {travail && <p className="toast" role="status">{travail}</p>}
      {msg && <p className={`toast ${msg.ok ? "ok" : "ko"}`} role="status" onClick={() => setMsg(null)}>{msg.texte}</p>}
    </div>
  );
}

interface Commun {
  d: MangaData; changer: Changer; fiches: Fiche[]; presents: Set<string>; travail: string;
  ajouterFichiers: (f: File[], serie?: string) => Promise<void>; effacer: (f: Fiche) => Promise<void>;
}

/** Pas de filtre de type : iOS griserait les .cbz, qu'il ne connaît pas. */
function BoutonImport({ occupe, choisir, texte }: { occupe: boolean; choisir: (f: File[]) => void; texte: string }) {
  return (
    <label className={`bouton secondaire import${occupe ? " occupe" : ""}`}>{texte}
      <input type="file" multiple className="fichier-cache" disabled={occupe} data-testid="import"
        onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; choisir(f); }} />
    </label>
  );
}

const avancement = (d: MangaData, l: Livre) => { const p = positionDe(d, l.id); return !p ? `${l.pages} page${l.pages > 1 ? "s" : ""}` : p.fini ? "Lu" : `Page ${p.page + 1} sur ${l.pages}`; };
function resume(d: MangaData, s: Serie) {
  const t = texteSuivi(suiviDe(d, s.id));
  if (t) return t[0].toUpperCase() + t.slice(1);
  const n = livresDe(d, s.id).length;
  return n ? `${n} fichier${n > 1 ? "s" : ""}` : "Pas encore commencée";
}

function Bibliotheque({ d, changer, fiches, presents, travail, ajouterFichiers, effacer }: Commun) {
  const [nom, setNom] = useState("");
  const reprise = aReprendre(d, presents);
  const creer = () => {
    const deja = serieNommee(d, nom);
    if (deja) return aller(`serie/${deja.id}`);
    const id = nouvelId();
    changer((x) => ajouterSerie(x, nom, Date.now(), id));
    aller(`serie/${id}`);
  };
  return (
    <>
      <h1>Manga</h1>
      {reprise && (
        <section className="carte reprise">
          <div className="texte"><small>À reprendre</small><b>{reprise.titre}</b><small>{avancement(d, reprise)}</small></div>
          <button className="bouton" onClick={() => aller(`lire/${reprise.id}`)}>Reprendre</button>
        </section>
      )}
      {d.series.length > 0 && (
        <section className="carte">
          <h2>Mes séries</h2>
          <ul className="liste">
            {seriesTriees(d).map((s) => (
              <li key={s.id}><a className="rang" href={`#serie/${s.id}`}>
                <span className="texte"><b>{s.nom}</b><small>{resume(d, s)}</small></span>
                {s.statut !== "en-cours" && <span className="puce">{STATUTS.find((x) => x.id === s.statut)!.nom}</span>}
                <span className="fleche" aria-hidden="true">›</span>
              </a></li>
            ))}
          </ul>
        </section>
      )}
      <form className="carte" onSubmit={(e) => { e.preventDefault(); if (nom.trim()) creer(); }}>
        <h2>Ajouter une série</h2>
        <p className="petit">Pour noter où tu en es, même si tu lis ailleurs ou sur papier.</p>
        <input aria-label="Nom de la série" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Nom de la série" autoCorrect="off" enterKeyHint="done" />
        <button className="bouton" disabled={!nom.trim()}>Ajouter la série</button>
      </form>
      <section className="carte">
        <h2>Lire mes fichiers</h2>
        <p className="petit">CBZ, ZIP ou images qui t'appartiennent. Plusieurs images choisies ensemble forment un seul livre.</p>
        <BoutonImport occupe={!!travail} choisir={(f) => void ajouterFichiers(f)} texte="Choisir des fichiers" />
      </section>
      {fiches.length > 0 && <Place d={d} changer={changer} fiches={fiches} effacer={effacer} />}
    </>
  );
}

function Place({ d, changer, fiches, effacer }: Pick<Commun, "d" | "changer" | "fiches" | "effacer">) {
  const [libre, setLibre] = useState<number | null>(null);
  const [protege, setProtege] = useState(false);
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setLibre(Math.max(0, (e.quota ?? 0) - (e.usage ?? 0)) || null)).catch(() => {});
    void navigator.storage?.persisted?.().then(setProtege).catch(() => {});
  }, [fiches]);
  const relier = (f: Fiche) => changer((x) => {
    const { serie, tome } = devinerTitre(f.titre), now = Date.now();
    let id = serieNommee(x, serie)?.id;
    if (!id) { id = nouvelId(); x = ajouterSerie(x, serie, now, id); }
    return poserLivre(x, { id: f.id, serie: id, titre: f.titre, tome, pages: f.pages.length, ajoute: now, maj: now });
  });
  return (
    <section className="carte">
      <div className="titre-carte"><h2>Place utilisée</h2><span className="puce" data-testid="place">{tailleLisible(fiches.reduce((t, f) => t + f.octets, 0))}</span></div>
      <ul className="liste">
        {[...fiches].sort((a, b) => b.octets - a.octets).map((f) => {
          const range = d.livres.some((l) => l.id === f.id);
          return (
            <li key={f.id}>
              <span className="texte"><b>{f.titre}</b><small>{tailleLisible(f.octets)}{!range && ", hors de tes séries"}</small></span>
              {!range && <button className="lien accent" onClick={() => relier(f)}>Ranger</button>}
              <Confirmer texte="Supprimer" question="Supprimer le fichier" faire={() => void effacer(f)} />
            </li>
          );
        })}
      </ul>
      <p className="petit">
        {libre !== null && `Encore environ ${tailleLisible(libre)} possibles. `}
        {protege ? "Le téléphone garde ces fichiers en priorité. " : "Le téléphone peut effacer ces fichiers s'il manque de place. "}
        Garde les originaux ailleurs. Supprimer un fichier ne change pas où tu en es.
      </p>
    </section>
  );
}

/** Suppression en deux touchers. */
function Confirmer({ texte, question, faire }: { texte: string; question: string; faire: () => void }) {
  const [sur, setSur] = useState(false);
  useEffect(() => { if (!sur) return; const t = setTimeout(() => setSur(false), 4000); return () => clearTimeout(t); }, [sur]);
  return <button className="lien danger" onClick={() => { if (sur) { setSur(false); faire(); } else setSur(true); }}>{sur ? `${question} ?` : texte}</button>;
}

function ChampNombre({ nom, valeur, noter }: { nom: string; valeur: number | null; noter: (n: number | null) => void }) {
  const ecrit = valeur === null ? "" : String(valeur).replace(".", ",");
  const [t, setT] = useState(ecrit);
  // Changée par « Chapitre suivant » ou la synchro, même champ actif (sur iPhone, un bouton ne retire pas le curseur).
  useEffect(() => { setT((x) => (lireNombre(x) === valeur ? x : ecrit)); }, [ecrit, valeur]);
  return (
    <label>{nom}
      <input inputMode="decimal" value={t} placeholder="–" onBlur={() => setT(ecrit)}
        onChange={(e) => { const v = e.target.value, n = lireNombre(v); setT(v); if (n !== null || !v.trim()) noter(n); }} />
    </label>
  );
}

function PageSerie({ d, changer, fiches, presents, travail, ajouterFichiers, effacer, s }: Commun & { s: Serie }) {
  const [nom, setNom] = useState(s.nom);
  const suivi = suiviDe(d, s.id), livres = livresDe(d, s.id), reprise = aReprendre(d, presents, s.id), site = plateforme(s.plateforme);
  const modifier = (c: Partial<Serie>) => changer((x) => modifierSerie(x, s.id, c, Date.now()));
  const noter = (c: Parameters<typeof noterSuivi>[2]) => changer((x) => noterSuivi(x, s.id, c, Date.now()));
  return (
    <>
      <a className="lien retour" href="#">‹ Mes séries</a>
      <h1>{s.nom}</h1>
      {reprise && (
        <section className="carte reprise">
          <div className="texte"><b>{reprise.titre}</b><small>{avancement(d, reprise)}</small></div>
          <button className="bouton" onClick={() => aller(`lire/${reprise.id}`)}>{positionDe(d, reprise.id) ? "Reprendre" : "Lire"}</button>
        </section>
      )}
      <section className="carte">
        <h2>Où j'en suis</h2>
        <div className="reglages">
          <ChampNombre nom="Tome" valeur={suivi.tome} noter={(tome) => noter({ tome })} />
          <ChampNombre nom="Chapitre" valeur={suivi.chapitre} noter={(chapitre) => noter({ chapitre })} />
          <ChampNombre nom="Page" valeur={suivi.page} noter={(page) => noter({ page })} />
        </div>
        <button className="bouton" onClick={() => changer((x) => chapitreSuivant(x, s.id, Date.now()))}>Chapitre suivant</button>
        {site && <a className="bouton secondaire" href={site.url} target="_blank" rel="noopener noreferrer">Ouvrir {site.nom}</a>}
      </section>
      <section className="carte">
        <h2>Mes fichiers</h2>
        {livres.length > 0 && (
          <ul className="liste">
            {livres.map((l) => {
              const f = fiches.find((x) => x.id === l.id);
              return (
                <li key={l.id}>
                  {f ? <a className="rang" href={`#lire/${l.id}`}><span className="texte"><b>{l.titre}</b><small>{avancement(d, l)}, {tailleLisible(f.octets)}</small></span></a>
                    : <span className="texte"><b>{l.titre}</b><small>{avancement(d, l)}. Fichier absent : importe-le pour continuer.</small></span>}
                  {f ? <Confirmer texte="Supprimer" question="Supprimer le fichier" faire={() => void effacer(f)} />
                    : <Confirmer texte="Retirer" question="Oublier ma page" faire={() => changer((x) => supprimerLivre(x, l.id))} />}
                </li>
              );
            })}
          </ul>
        )}
        <BoutonImport occupe={!!travail} choisir={(f) => void ajouterFichiers(f, s.id)} texte="Ajouter des fichiers" />
      </section>
      <section className="carte">
        <h2>Réglages de la série</h2>
        <label>Nom<input value={nom} onChange={(e) => setNom(e.target.value)} onBlur={() => { if (!nom.trim()) setNom(s.nom); else if (nom.trim() !== s.nom) modifier({ nom }); }} /></label>
        <label>Sens de lecture<select value={s.sens} onChange={(e) => modifier({ sens: e.target.value as Sens })}>{SENS.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></label>
        <label>État<select value={s.statut} onChange={(e) => modifier({ statut: e.target.value as Statut })}>{STATUTS.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></label>
        <label>Site officiel<select value={s.plateforme} onChange={(e) => modifier({ plateforme: e.target.value })}><option value="">Aucun</option>{PLATEFORMES.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></label>
        <Confirmer texte="Supprimer la série" question="Supprimer la série et ses fichiers" faire={() => {
          const ids = new Set(livres.map((l) => l.id));
          void Promise.all(fiches.filter((f) => ids.has(f.id)).map(effacer));
          changer((x) => supprimerSerie(x, s.id));
          location.replace("#");
        }} />
      </section>
    </>
  );
}

mountChrome([FICHIER]);
createRoot(document.getElementById("racine")!).render(<StrictMode><App /></StrictMode>);
