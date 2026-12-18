// Rayan's Mots : chargement des données, menu, pages.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BANQUE } from "./core/banque";
import type { Db } from "./core/model";
import { preparerJour, resteAFaire } from "./core/seance";
import { loadDb, Saver, saveDb, signalReady } from "./storage";
import { AppContext, type AppApi, type Page } from "./ui";
import { Carnet, MesPhrases, Methode, Progres, Reglages } from "./views/Pages";
import PageSeance, { Presentation } from "./views/Seance";

const MENU: { id: Page; titre: string; icone: string }[] = [
  { id: "seance", titre: "Séance", icone: "seance" },
  { id: "mots", titre: "Mots", icone: "fiches" },
  { id: "phrases", titre: "Phrases", icone: "phrases" },
  { id: "progres", titre: "Progrès", icone: "progres" },
  { id: "methode", titre: "Méthode", icone: "sources" },
  { id: "reglages", titre: "Réglages", icone: "reglages" },
];

export default function App() {
  const [db, setDb] = useState<Db | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState<{ p: Page; n: number }>({ p: "seance", n: 0 });
  const saver = useMemo(() => new Saver((m) => setNotice(m)), []);
  const dbRef = useRef<Db | null>(null);

  const maj = useCallback((f: (d: Db) => Db) => {
    const cur = dbRef.current;
    if (!cur) return;
    const n = f(cur);
    if (n === cur) return;
    dbRef.current = n;
    setDb(n);
    saver.push(n);
  }, [saver]);

  useEffect(() => {
    (async () => {
      const r = await loadDb();
      if (r.notice) setNotice(r.notice);
      const d = preparerJour(r.db, Date.now());
      dbRef.current = d;
      setDb(d);
      if (d !== r.db) await saveDb(d); // enregistré avant le signal du test de lancement
      void signalReady({ ui: "ok", premierDemarrage: r.firstRun, banque: BANQUE.length, seance: resteAFaire(d, Date.now()).length });
    })().catch((e) => setErreur(String(e instanceof Error ? e.message : e)));
  }, []);

  // App laissée ouverte (PC) ou rouverte (iPhone) un autre jour : le mot du nouveau jour est préparé.
  useEffect(() => {
    const reveil = () => { if (!document.hidden) maj((d) => preparerJour(d, Date.now())); };
    document.addEventListener("visibilitychange", reveil);
    window.addEventListener("focus", reveil);
    return () => { document.removeEventListener("visibilitychange", reveil); window.removeEventListener("focus", reveil); };
  }, [maj]);

  const aller = useCallback((p: Page) => {
    setPage((x) => ({ p, n: x.n + 1 }));
    window.scrollTo({ top: 0 });
  }, []);

  if (erreur) return <div className="erreur-globale"><h1>Rayan's Mots</h1><p>{erreur}</p></div>;
  if (!db) return <div className="chargement">Chargement…</div>;
  const api: AppApi = { db, maj, aller };
  return (
    <AppContext.Provider value={api}>
      <div className="app">
        <nav className="menu">
          <div className="marque"><img src="logo.svg" alt="" /> <span>Mots</span></div>
          {MENU.map((m) => (
            <button key={m.id} className={page.p === m.id ? "actif" : ""} aria-current={page.p === m.id ? "page" : undefined} onClick={() => aller(m.id)}>
              <span className="mi"><i className="picto" style={{ ["--img" as string]: `url(pictos/${m.icone}.png)` }} /></span> <span className="mt">{m.titre}</span>
            </button>
          ))}
        </nav>
        <main className="contenu">
          {notice && <div className="notice" onClick={() => setNotice(null)}>{notice} <small>(cliquer pour fermer)</small></div>}
          {!db.reglages.introVue ? <Presentation /> : (
            <div key={`${page.p}-${page.n}`}>
              {page.p === "seance" && <PageSeance />}
              {page.p === "mots" && <Carnet />}
              {page.p === "phrases" && <MesPhrases />}
              {page.p === "progres" && <Progres />}
              {page.p === "methode" && <Methode />}
              {page.p === "reglages" && <Reglages />}
            </div>
          )}
        </main>
      </div>
    </AppContext.Provider>
  );
}
