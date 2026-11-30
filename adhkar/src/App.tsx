// Rayan's Adhkar : chargement des données, menu, pages.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, TASBIHS } from "./core/donnees";
import { momentDu, paramsDepuisPriere, type Params } from "./core/horaires";
import type { Db } from "./core/model";
import { fait } from "./core/stats";
import { loadDb, loadPriere, Saver, signalReady } from "./storage";
import { AppContext, horairesDuJour, jourDe, Picto, type AppApi, type Page } from "./ui";
import PageLecture from "./views/Lecture";
import PageMoments from "./views/Moments";
import PageProgres from "./views/Progres";
import PageReglages from "./views/Reglages";
import PageSources from "./views/Sources";
import PageTasbih from "./views/Tasbih";

const MENU: { p: Page; arg?: string; titre: string; court?: string; icone: string }[] = [
  { p: "lecture", arg: "matin", titre: "Matin", icone: "matin" },
  { p: "lecture", arg: "soir", titre: "Soir", icone: "soir" },
  { p: "lecture", arg: "dormir", titre: "Avant de dormir", court: "Dormir", icone: "lune" },
  { p: "moments", titre: "Autres moments", court: "Moments", icone: "livre" },
  { p: "tasbih", titre: "Tasbih", icone: "tasbih" },
  { p: "progres", titre: "Progrès", icone: "progres" },
  { p: "reglages", titre: "Réglages", icone: "reglages" },
  { p: "sources", titre: "Sources", icone: "sources" },
];

export default function App() {
  const [db, setDb] = useState<Db | null>(null);
  const [priere, setPriere] = useState<Params | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState<{ p: Page; arg?: string; n: number } | null>(null);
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
    Promise.all([loadDb(), loadPriere()])
      .then(([r, texte]) => {
        const pr = paramsDepuisPriere(texte);
        dbRef.current = r.db;
        setDb(r.db);
        setPriere(pr);
        // On ouvre sur la catégorie du moment : matin, soir ou avant de dormir.
        const now = Date.now();
        const { h } = horairesDuJour(r.db, pr, now);
        setPage({ p: "lecture", arg: momentDu(h, now, fait(r.db, jourDe(r.db, now), "matin")), n: 0 });
        if (r.notice) setNotice(r.notice);
        const adhkar = CATEGORIES.reduce((s, c) => s + c.adhkar.length, 0);
        void signalReady({ ui: "ok", premierDemarrage: r.firstRun, categories: CATEGORIES.length, adhkar, tasbih: TASBIHS.length });
      })
      .catch((e) => setErreur(String(e instanceof Error ? e.message : e)));
  }, []);

  const aller = useCallback((p: Page, arg?: string) => {
    setPage((x) => ({ p, arg, n: (x?.n ?? 0) + 1 }));
    window.scrollTo({ top: 0 });
  }, []);

  if (erreur) return <div className="erreur-globale"><h1>Rayan's Adhkar</h1><p>{erreur}</p></div>;
  if (!db || !page) return <div className="chargement">Chargement…</div>;
  const api: AppApi = { db, maj, aller, arg: page.arg, priere };
  const estActif = (m: (typeof MENU)[number]) =>
    m.p === page.p && (m.p !== "lecture" || m.arg === page.arg || (m.arg === undefined));
  // Une catégorie « autre moment » ouverte garde « Autres moments » allumé dans le menu.
  const autreMoment = page.p === "lecture" && !["matin", "soir", "dormir"].includes(page.arg ?? "");
  return (
    <AppContext.Provider value={api}>
      <div className="app">
        <nav className="menu">
          <div className="marque"><img src="logo.svg" alt="" /> <span>Adhkar</span></div>
          {MENU.map((m) => (
            <button key={m.titre} className={estActif(m) || (autreMoment && m.p === "moments") ? "actif" : ""} onClick={() => aller(m.p, m.arg)}>
              <span className="mi"><Picto nom={m.icone} /></span> <span className="mt">{m.titre}</span><span className="mt-court">{m.court ?? m.titre}</span>
            </button>
          ))}
        </nav>
        <main className="contenu">
          {notice && <div className="notice" onClick={() => setNotice(null)}>{notice} <small>(cliquer pour fermer)</small></div>}
          <div key={`${page.p}-${page.arg ?? ""}-${page.n}`}>
            {page.p === "lecture" && <PageLecture />}
            {page.p === "moments" && <PageMoments />}
            {page.p === "tasbih" && <PageTasbih />}
            {page.p === "progres" && <PageProgres />}
            {page.p === "reglages" && <PageReglages />}
            {page.p === "sources" && <PageSources />}
          </div>
        </main>
      </div>
    </AppContext.Provider>
  );
}
