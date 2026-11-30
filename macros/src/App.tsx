import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { MACROS, formaterValeur, reglagesAEnvoyer, type Macro } from "./macros";
import { ajouterLigne, duree, expliquerErreur, noteSysteme, sessionVide, type Session } from "./journal";

type InfoPython = { trouve: boolean; version: string | null; commande: string | null; manquants: string[]; dossier: string };
type Valeurs = Record<string, Record<string, number>>;

const DANS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const CLE_REGLAGES = "rayans-macros:reglages";
const CLE_ONGLET = "rayans-macros:onglet";
const COMPTE_A_REBOURS = 3;

function lireReglages(): Valeurs {
  try {
    return JSON.parse(localStorage.getItem(CLE_REGLAGES) ?? "{}") as Valeurs;
  } catch {
    return {};
  }
}

export default function App() {
  const [python, setPython] = useState<InfoPython | null>(null);
  const [verification, setVerification] = useState(false);
  const [onglet, setOnglet] = useState(() => {
    const o = localStorage.getItem(CLE_ONGLET);
    return MACROS.some((m) => m.id === o) ? o! : MACROS[0].id;
  });
  const [sessions, setSessions] = useState<Record<string, Session>>(() =>
    Object.fromEntries(MACROS.map((m) => [m.id, sessionVide(m)])),
  );
  const [installation, setInstallation] = useState<{ enCours: boolean; lignes: string[]; fini: string | null }>({
    enCours: false,
    lignes: [],
    fini: null,
  });
  const [valeurs, setValeurs] = useState<Valeurs>(lireReglages);
  const [compte, setCompte] = useState<{ id: string; reste: number } | null>(null);
  const [, setTic] = useState(0);
  const smokeFait = useRef(false);

  const majSession = useCallback((id: string, f: (s: Session, m: Macro) => Session) => {
    const m = MACROS.find((x) => x.id === id);
    if (!m) return;
    setSessions((tout) => ({ ...tout, [id]: f(tout[id], m) }));
  }, []);

  const verifier = useCallback(async () => {
    if (!DANS_TAURI) {
      setPython({ trouve: false, version: null, commande: null, manquants: [], dossier: "" });
      return;
    }
    setVerification(true);
    try {
      setPython(await invoke<InfoPython>("verifier_python"));
    } catch (e) {
      setPython({ trouve: false, version: null, commande: null, manquants: [], dossier: String(e) });
    } finally {
      setVerification(false);
    }
  }, []);

  // Démarrage : vérification de Python, puis signal du test de lancement (CI).
  useEffect(() => {
    void verifier();
  }, [verifier]);
  useEffect(() => {
    if (!python || smokeFait.current || !DANS_TAURI) return;
    smokeFait.current = true;
    const resume = { ui: "ok", macros: MACROS.length, onglets: document.querySelectorAll(".onglet").length, dossier: python.dossier };
    invoke("smoke_ready", { summary: JSON.stringify(resume) }).catch(() => {});
  }, [python]);

  // Lignes et fin des programmes Python.
  useEffect(() => {
    if (!DANS_TAURI) return;
    const arrets: Array<() => void> = [];
    let annule = false;
    void listen<{ id: string; ligne: string; erreur: boolean }>("macro-ligne", (e) => {
      const { id, ligne, erreur } = e.payload;
      if (id === "installation") {
        setInstallation((s) => ({ ...s, lignes: [...s.lignes, ligne].slice(-200) }));
        return;
      }
      majSession(id, (s, m) => {
        let r = ajouterLigne(s, m, ligne, erreur);
        const aide = erreur ? expliquerErreur(ligne) : null;
        if (aide) r = noteSysteme(r, aide, true);
        return r;
      });
    }).then((u) => (annule ? u() : arrets.push(u)));
    void listen<{ id: string; code: number | null }>("macro-fin", (e) => {
      const { id, code } = e.payload;
      if (id === "installation") {
        setInstallation((s) => ({ ...s, enCours: false, fini: code === 0 ? "ok" : "erreur" }));
        void verifier();
        return;
      }
      majSession(id, (s) =>
        noteSysteme({ ...s, statut: "arret", debut: null }, code === 0 ? "Macro arrêtée." : `La macro s'est arrêtée (code ${code ?? "?"}).`, code !== 0),
      );
    }).then((u) => (annule ? u() : arrets.push(u)));
    return () => {
      annule = true;
      arrets.forEach((u) => u());
    };
  }, [majSession, verifier]);

  // Compte à rebours avant le lancement, puis horloge de la durée.
  useEffect(() => {
    if (!compte) return;
    if (compte.reste <= 0) {
      const id = compte.id;
      setCompte(null);
      void demarrer(id);
      return;
    }
    const t = setTimeout(() => setCompte((c) => (c ? { ...c, reste: c.reste - 1 } : c)), 1000);
    return () => clearTimeout(t);
  }, [compte]);
  useEffect(() => {
    const t = setInterval(() => setTic((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => localStorage.setItem(CLE_ONGLET, onglet), [onglet]);
  useEffect(() => localStorage.setItem(CLE_REGLAGES, JSON.stringify(valeurs)), [valeurs]);

  async function demarrer(id: string) {
    const m = MACROS.find((x) => x.id === id)!;
    try {
      await invoke("lancer", { id, reglages: reglagesAEnvoyer(m, valeurs[id]) });
      majSession(id, (s) => noteSysteme({ ...s, statut: "actif", debut: Date.now() }, "Macro lancée."));
    } catch (e) {
      majSession(id, (s) => noteSysteme({ ...s, statut: "arret" }, String(e), true));
    }
  }

  function lancer(id: string) {
    majSession(id, (s) => ({ ...s, statut: "compte" }));
    setCompte({ id, reste: COMPTE_A_REBOURS });
  }

  function annulerCompte(id: string) {
    setCompte(null);
    majSession(id, (s) => ({ ...s, statut: "arret" }));
  }

  async function envoyer(id: string, cmd: "pause" | "reprendre") {
    try {
      await invoke("envoyer", { id, cmd });
    } catch (e) {
      majSession(id, (s) => noteSysteme(s, String(e), true));
    }
  }

  async function arreter(id: string) {
    majSession(id, (s) => noteSysteme(s, "Arrêt demandé…"));
    await invoke("arreter", { id }).catch(() => {});
  }

  async function installer() {
    setInstallation({ enCours: true, lignes: [], fini: null });
    try {
      await invoke("installer_bibliotheques");
    } catch (e) {
      setInstallation({ enCours: false, lignes: [String(e)], fini: "erreur" });
    }
  }

  function changerReglage(id: string, nom: string, v: number) {
    setValeurs((t) => ({ ...t, [id]: { ...t[id], [nom]: v } }));
  }

  function remettreReglages(id: string) {
    setValeurs((t) => {
      const r = { ...t };
      delete r[id];
      return r;
    });
  }

  const macro = MACROS.find((m) => m.id === onglet)!;
  const pret = !!python?.trouve && python.manquants.length === 0;

  return (
    <div className="app">
      <header className="entete">
        <div className="marque">
          <img src="/logo.svg" alt="" width={30} height={30} />
          <span>Rayan's Macros</span>
        </div>
        <EtatPython python={python} verification={verification} onVerifier={verifier} />
      </header>

      {python && !pret && (
        <Preparation python={python} installation={installation} onInstaller={installer} onVerifier={verifier} />
      )}

      <nav className="onglets" role="tablist">
        {MACROS.map((m) => {
          const st = sessions[m.id].statut;
          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={m.id === onglet}
              className={`onglet${m.id === onglet ? " choisi" : ""}${m.outil ? " outil" : ""}`}
              onClick={() => setOnglet(m.id)}
            >
              <img className="onglet-image" src={m.mini} alt="" aria-hidden />
              {m.nom}
              {st !== "arret" && <span className={`point ${st}`} title={libelleStatut(st)} />}
            </button>
          );
        })}
      </nav>

      <Fiche
        key={macro.id}
        macro={macro}
        session={sessions[macro.id]}
        pret={pret}
        compte={compte?.id === macro.id ? compte.reste : null}
        valeurs={valeurs[macro.id] ?? {}}
        onLancer={() => lancer(macro.id)}
        onAnnuler={() => annulerCompte(macro.id)}
        onPause={() => envoyer(macro.id, "pause")}
        onReprendre={() => envoyer(macro.id, "reprendre")}
        onArreter={() => arreter(macro.id)}
        onReglage={(nom, v) => changerReglage(macro.id, nom, v)}
        onRemettre={() => remettreReglages(macro.id)}
        onVider={() => majSession(macro.id, (s, m) => ({ ...sessionVide(m), statut: s.statut, debut: s.debut }))}
        onDossier={() => invoke("ouvrir_dossier").catch(() => {})}
      />
    </div>
  );
}

function libelleStatut(st: Session["statut"]): string {
  return { arret: "À l'arrêt", compte: "Démarrage…", actif: "En marche", pause: "En pause" }[st];
}

function EtatPython(p: { python: InfoPython | null; verification: boolean; onVerifier: () => void }) {
  const { python } = p;
  let classe = "attente";
  let texte = "Vérification de Python…";
  if (python && !p.verification) {
    if (!python.trouve) [classe, texte] = ["ko", "Python introuvable"];
    else if (python.manquants.length) [classe, texte] = ["alerte", `Il manque ${python.manquants.length} bibliothèque${python.manquants.length > 1 ? "s" : ""}`];
    else [classe, texte] = ["ok", `Python ${python.version ?? ""} prêt`];
  }
  return (
    <button className={`pastille ${classe}`} onClick={p.onVerifier} title="Vérifier de nouveau">
      <span className="rond" />
      {texte}
    </button>
  );
}

function Preparation(p: {
  python: InfoPython;
  installation: { enCours: boolean; lignes: string[]; fini: string | null };
  onInstaller: () => void;
  onVerifier: () => void;
}) {
  const { python, installation } = p;
  const fin = useRef<HTMLPreElement>(null);
  useEffect(() => {
    fin.current?.scrollTo({ top: fin.current.scrollHeight });
  }, [installation.lignes.length]);
  if (!python.trouve) {
    return (
      <section className="bandeau ko">
        <div>
          <strong>Python n'est pas installé (ou pas trouvé).</strong>
          <p>
            Les macros sont écrites en Python. Installe-le depuis python.org (coche « Add python.exe to PATH » pendant
            l'installation), puis clique sur « Vérifier ».
          </p>
        </div>
        <button className="btn" onClick={p.onVerifier}>Vérifier</button>
      </section>
    );
  }
  return (
    <section className="bandeau alerte">
      <div className="bandeau-texte">
        <strong>Une étape avant la première utilisation</strong>
        <p>
          Il manque : {python.manquants.join(", ")}. Un clic les installe (une minute environ, il faut Internet).
        </p>
        {(installation.enCours || installation.lignes.length > 0) && (
          <pre className="mini-journal" ref={fin}>{installation.lignes.join("\n") || "Démarrage…"}</pre>
        )}
        {installation.fini === "erreur" && <p className="ko-texte">L'installation a échoué : lis les dernières lignes ci-dessus.</p>}
      </div>
      <button className="btn primaire" onClick={p.onInstaller} disabled={installation.enCours}>
        {installation.enCours ? "Installation…" : "Installer les bibliothèques"}
      </button>
    </section>
  );
}

function Fiche(p: {
  macro: Macro;
  session: Session;
  pret: boolean;
  compte: number | null;
  valeurs: Record<string, number>;
  onLancer: () => void;
  onAnnuler: () => void;
  onPause: () => void;
  onReprendre: () => void;
  onArreter: () => void;
  onReglage: (nom: string, v: number) => void;
  onRemettre: () => void;
  onVider: () => void;
  onDossier: () => void;
}) {
  const { macro: m, session: s } = p;
  const [reglagesOuverts, setReglagesOuverts] = useState(false);
  const modifies = m.reglages.filter((g) => p.valeurs[g.nom] !== undefined && p.valeurs[g.nom] !== g.defaut).length;
  return (
    <main className="fiche">
      <div className="colonne">
        <div className="banniere">
          <img src={m.image} alt="" />
          <div className="banniere-texte">
            <p className="jeu">{m.jeu}</p>
            <h1>{m.nom}</h1>
          </div>
        </div>
        <p className="resume">{m.resume}</p>

        <Commandes {...p} />

        <section className="bloc">
          <h2>Avant de lancer</h2>
          <ul className="coches">
            {m.avant.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </section>

        <section className="bloc">
          <h2>{m.outil ? "Comment s'en servir" : "Ce qu'elle fait"}</h2>
          <ol className="etapes">
            {m.etapes.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ol>
        </section>

        {m.reglages.length > 0 && (
          <section className="bloc">
            <button className="depliant" onClick={() => setReglagesOuverts((o) => !o)} aria-expanded={reglagesOuverts}>
              <span>{reglagesOuverts ? "▾" : "▸"}</span> Réglages
              {modifies > 0 && <span className="badge">{modifies} modifié{modifies > 1 ? "s" : ""}</span>}
            </button>
            {reglagesOuverts && (
              <div className="reglages">
                {m.reglages.map((g) => {
                  const v = p.valeurs[g.nom] ?? g.defaut;
                  return (
                    <label key={g.nom} className="reglage">
                      <div className="reglage-tete">
                        <span>{g.titre}</span>
                        {g.oui_non ? (
                          <input type="checkbox" checked={!!v} onChange={(e) => p.onReglage(g.nom, e.target.checked ? 1 : 0)} />
                        ) : (
                          <strong>{formaterValeur(g, v)}</strong>
                        )}
                      </div>
                      {!g.oui_non && (
                        <input
                          type="range"
                          min={g.min}
                          max={g.max}
                          step={g.pas}
                          value={v}
                          onChange={(e) => p.onReglage(g.nom, Number(e.target.value))}
                        />
                      )}
                      <span className="aide">{g.aide}</span>
                    </label>
                  );
                })}
                <p className="aide">
                  Pris en compte au prochain lancement.{" "}
                  {modifies > 0 && (
                    <button className="lien" onClick={p.onRemettre}>Remettre les valeurs d'origine</button>
                  )}
                </p>
              </div>
            )}
          </section>
        )}

        <section className="bloc">
          <h2>Si ça rate</h2>
          <ul className="conseils">
            {m.conseils.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      </div>

      <Journal session={s} macro={m} onVider={p.onVider} onDossier={p.onDossier} />
    </main>
  );
}

function Commandes(p: {
  macro: Macro;
  session: Session;
  pret: boolean;
  compte: number | null;
  onLancer: () => void;
  onAnnuler: () => void;
  onPause: () => void;
  onReprendre: () => void;
  onArreter: () => void;
}) {
  const st = p.session.statut;
  return (
    <section className={`commandes ${st}`}>
      <div className="commandes-boutons">
        {st === "arret" && (
          <button className="btn primaire gros" onClick={p.onLancer} disabled={!p.pret}>
            ▶ Lancer
          </button>
        )}
        {st === "compte" && (
          <>
            <div className="decompte">
              <span className="chiffre">{p.compte ?? 0}</span>
              <span>Reviens sur Roblox…</span>
            </div>
            <button className="btn" onClick={p.onAnnuler}>Annuler</button>
          </>
        )}
        {(st === "actif" || st === "pause") && (
          <>
            <button className="btn danger gros" onClick={p.onArreter}>■ Arrêter</button>
            {!p.macro.outil &&
              (st === "actif" ? (
                <button className="btn gros" onClick={p.onPause}>❚❚ Pause</button>
              ) : (
                <button className="btn gros" onClick={p.onReprendre}>▶ Reprendre</button>
              ))}
          </>
        )}
      </div>
      <p className="raccourcis">
        {st === "arret" && !p.pret && "Python doit être prêt (bandeau en haut) avant de lancer. "}
        {st === "arret" && p.pret && `Après le clic, tu as ${COMPTE_A_REBOURS} s pour revenir sur Roblox. `}
        {p.macro.outil ? (
          <>En jeu : <kbd>F8</kbd> note un point, <kbd>F7</kbd> arrête.</>
        ) : (
          <>En jeu : <kbd>F6</kbd> pause / reprise, <kbd>F7</kbd> arrêt.</>
        )}
      </p>
    </section>
  );
}

function Journal(p: { session: Session; macro: Macro; onVider: () => void; onDossier: () => void }) {
  const { session: s, macro: m } = p;
  const boite = useRef<HTMLDivElement>(null);
  const colle = useRef(true);
  useEffect(() => {
    const b = boite.current;
    if (b && colle.current) b.scrollTop = b.scrollHeight;
  }, [s.lignes.length]);
  return (
    <aside className="journal">
      <div className="journal-tete">
        <div>
          <span className={`etat ${s.statut}`}>
            <span className="rond" /> {libelleStatut(s.statut)}
          </span>
          {s.debut !== null && <span className="muet"> · depuis {duree(s.debut)}</span>}
        </div>
        <div className="journal-actions">
          <button className="btn petit" onClick={p.onDossier} title="Captures, calibrage.txt et scripts">Ouvrir le dossier</button>
          <button className="btn petit" onClick={p.onVider} disabled={s.lignes.length === 0}>Vider</button>
        </div>
      </div>
      {m.compteurs.length > 0 && (
        <div className="compteurs">
          {m.compteurs.map((c, i) => (
            <div key={c.titre} className="compteur">
              <strong>{s.compteurs[i]}</strong>
              <span>{c.titre}</span>
            </div>
          ))}
        </div>
      )}
      <div
        className="lignes"
        ref={boite}
        onScroll={(e) => {
          const b = e.currentTarget;
          colle.current = b.scrollHeight - b.scrollTop - b.clientHeight < 30;
        }}
      >
        {s.lignes.length === 0 ? (
          <p className="vide">Ce que fait la macro s'affichera ici en direct.</p>
        ) : (
          s.lignes.map((l) => (
            <div key={l.n} className={`ligne${l.erreur ? " erreur" : ""}${l.texte.startsWith("—") ? " systeme" : ""}`}>
              <span className="heure">{l.heure}</span>
              <span>{l.texte}</span>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
