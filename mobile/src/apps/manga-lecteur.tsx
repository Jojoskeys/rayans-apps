// Le lecteur de Rayan's Manga : défilement vertical, ou page par page dans les deux sens ; zoom à deux doigts.
// Seules les pages proches de l'écran sont chargées : une planche décodée prend des dizaines de Mo sur l'iPhone.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent as Clic } from "react";
import { borner, SENS, type Position, type Sens } from "../shared/manga.ts";
import { lirePage, type Fiche } from "../shared/manga-fichiers.ts";

type Lieu = Pick<Position, "page" | "part" | "fini">;
const ZOOM_MAX = 4;

function PageImage({ fiche, i, charger }: { fiche: Fiche; i: number; charger: boolean }) {
  const [url, setUrl] = useState("");
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);
  useEffect(() => {
    if (!charger) return;
    let u = "", fini = false;
    setErreur(false);
    lirePage(fiche, i).then((b) => { if (!fini) setUrl(u = URL.createObjectURL(b)); }, () => { if (!fini) setErreur(true); });
    return () => { fini = true; setUrl(""); if (u) URL.revokeObjectURL(u); };
  }, [fiche, i, charger, essai]);
  if (erreur) return <button className="page-ko" onClick={(e) => { e.stopPropagation(); setEssai((x) => x + 1); }}>La page {i + 1} ne s'affiche pas. Réessayer</button>;
  return url ? <img src={url} alt={`Page ${i + 1}`} draggable={false} decoding="async" onError={() => setErreur(true)} /> : null;
}

export function Lecteur({ fiche, titre, sens, depart, noter, changerSens, suivant, fermer }: {
  fiche: Fiche; titre: string; sens: Sens; depart?: Lieu; noter: (l: Lieu) => void; changerSens: (s: Sens) => void;
  suivant?: { titre: string; ouvrir: () => void }; fermer: () => void;
}) {
  const total = fiche.pages.length, vertical = sens === "vertical";
  // Un livre fini se rouvre au début ; sinon là où la lecture s'est arrêtée.
  const lieu = useRef<Lieu>(depart && !depart.fini ? { page: depart.page, part: depart.part, fini: false } : { page: 0, part: 0, fini: false });
  /** Page affichée ; vaut `total` sur l'écran de fin. */
  const [page, setPage] = useState(lieu.current.page);
  const [barres, setBarres] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [proches, setProches] = useState<Set<number>>(new Set());
  const cadre = useRef<HTMLDivElement>(null);
  const noterRef = useRef(noter);
  noterRef.current = noter;

  useEffect(() => { document.body.classList.add("lecture"); return () => document.body.classList.remove("lecture"); }, []);

  const marquer = useCallback((l: Lieu) => {
    lieu.current = l;
    setPage(l.fini ? total : l.page);
    noterRef.current(l);
  }, [total]);

  // ----- Défilement vertical -----
  const placer = useCallback(() => {
    const c = cadre.current, el = c?.querySelector<HTMLElement>(`[data-page="${lieu.current.page}"]`);
    if (c && el) c.scrollTop = el.offsetTop + lieu.current.part * el.offsetHeight;
  }, []);
  useLayoutEffect(() => {
    const c = cadre.current!;
    setZoom(1);
    setPage(lieu.current.page);
    c.scrollTo(0, 0);
    if (!vertical) return;
    placer();
    // Rotation du téléphone : on reste au même endroit de la même page.
    let largeur = c.clientWidth, hauteur = c.clientHeight;
    const ro = new ResizeObserver(() => {
      if (c.clientWidth === largeur && c.clientHeight === hauteur) return;
      largeur = c.clientWidth; hauteur = c.clientHeight;
      placer();
    });
    ro.observe(c);
    const pages = [...c.querySelectorAll<HTMLElement>("[data-page]")];
    const io = new IntersectionObserver((es) => setProches((p) => {
      const n = new Set(p);
      for (const e of es) { const i = Number((e.target as HTMLElement).dataset.page); if (e.isIntersecting) n.add(i); else n.delete(i); }
      return n;
    }), { root: c, rootMargin: "100% 0px" });
    for (const p of pages) io.observe(p);
    let prevu = 0;
    const defile = () => {
      prevu = 0;
      // Page en haut de l'écran, cherchée par moitiés (les pages sont dans l'ordre).
      let a = 0, b = pages.length - 1;
      while (a < b) { const m = (a + b + 1) >> 1; if (pages[m].offsetTop <= c.scrollTop + 1) a = m; else b = m - 1; }
      const fin = pages[total - 1].offsetTop + pages[total - 1].offsetHeight;
      marquer({
        page: a, part: borner((c.scrollTop - pages[a].offsetTop) / pages[a].offsetHeight, 0, 1),
        fini: c.scrollTop > 0 && c.scrollTop + c.clientHeight >= fin,
      });
    };
    const h = () => { if (!prevu) prevu = requestAnimationFrame(defile); };
    c.addEventListener("scroll", h, { passive: true });
    return () => { if (prevu) cancelAnimationFrame(prevu); c.removeEventListener("scroll", h); ro.disconnect(); io.disconnect(); setProches(new Set()); };
  }, [vertical, marquer, placer, total]);

  // ----- Page par page -----
  const allerPage = useCallback((p: number) => {
    const cible = borner(p, 0, total);
    if (vertical) { lieu.current = { page: Math.min(cible, total - 1), part: 0, fini: false }; placer(); return; }
    setZoom(1);
    cadre.current?.scrollTo(0, 0);
    marquer({ page: Math.min(cible, total - 1), part: 0, fini: cible >= total });
  }, [vertical, total, placer, marquer]);
  const avancer = (n: number) => allerPage(page + n);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") return fermer();
      if (vertical || /^(INPUT|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      const s = sens === "droite-gauche" ? -1 : 1;
      if (e.key === "ArrowRight") avancer(s); else if (e.key === "ArrowLeft") avancer(-s);
    };
    addEventListener("keydown", h);
    return () => removeEventListener("keydown", h);
  });

  // ----- Zoom : le point situé entre les doigts reste en place -----
  const zoomRef = useRef(1), ancre = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const zoomer = useCallback((z: number, x?: number, y?: number) => {
    const c = cadre.current!, v = borner(z, 1, ZOOM_MAX), px = x ?? c.clientWidth / 2, py = y ?? c.clientHeight / 2;
    if (v === zoomRef.current) return;
    ancre.current = { x: px, y: py, cx: (c.scrollLeft + px) / zoomRef.current, cy: (c.scrollTop + py) / zoomRef.current };
    setZoom(v);
  }, []);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
    const c = cadre.current!, a = ancre.current;
    ancre.current = null;
    if (a) { c.scrollLeft = a.cx * zoom - a.x; c.scrollTop = a.cy * zoom - a.y; }
  }, [zoom]);

  const geste = useRef<{ x: number; y: number; t: number; ecart: number; zoom: number; deux: boolean } | null>(null);
  const actions = useRef({ avancer, sens, vertical });
  actions.current = { avancer, sens, vertical };
  useEffect(() => {
    const c = cadre.current!;
    const ecart = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const debut = (e: TouchEvent) => {
      if (e.touches.length === 2) geste.current = { x: 0, y: 0, t: 0, ecart: ecart(e) || 1, zoom: zoomRef.current, deux: true };
      else if (e.touches.length === 1) geste.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), ecart: 0, zoom: zoomRef.current, deux: false };
    };
    const bouge = (e: TouchEvent) => {
      const g = geste.current;
      if (!g?.deux || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      zoomer(g.zoom * ecart(e) / g.ecart, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
    };
    const fin = (e: TouchEvent) => {
      const g = geste.current, a = actions.current;
      if (e.touches.length) return; // encore un doigt posé : ce n'est pas la fin du geste
      geste.current = null;
      // Glisser ne tourne la page que sans zoom ; agrandie, l'image se déplace.
      if (e.type === "touchcancel" || !g || g.deux || a.vertical || zoomRef.current > 1.01 || Date.now() - g.t > 800) return;
      const dx = e.changedTouches[0].clientX - g.x, dy = e.changedTouches[0].clientY - g.y;
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (e.cancelable) e.preventDefault(); // pas de « clic » en plus
      a.avancer((dx < 0 ? 1 : -1) * (a.sens === "droite-gauche" ? -1 : 1));
    };
    c.addEventListener("touchstart", debut, { passive: true });
    c.addEventListener("touchmove", bouge, { passive: false });
    c.addEventListener("touchend", fin, { passive: false });
    c.addEventListener("touchcancel", fin);
    return () => { c.removeEventListener("touchstart", debut); c.removeEventListener("touchmove", bouge); c.removeEventListener("touchend", fin); c.removeEventListener("touchcancel", fin); };
  }, [zoomer]);

  const toucher = (e: Clic) => {
    const x = e.clientX / innerWidth;
    if (vertical || zoom > 1.01 || barres || (x > 0.3 && x < 0.7)) return setBarres((b) => !b);
    avancer((x >= 0.7 ? 1 : -1) * (sens === "droite-gauche" ? -1 : 1));
  };

  const finDuLivre = (
    <div className="fin" onClick={(e) => e.stopPropagation()}>
      <b>Fin de « {titre} »</b>
      {suivant && <button className="bouton" onClick={suivant.ouvrir}>Lire {suivant.titre}</button>}
      <button className="bouton secondaire" onClick={fermer}>Retour à la série</button>
    </div>
  );
  const affichee = Math.min(page + 1, total);
  return (
    <div className="lecteur">
      <div ref={cadre} className={`cadre ${vertical ? "vertical" : zoom > 1.01 ? "pagine" : "pagine fixe"}`} style={{ "--zoom": zoom } as CSSProperties} onClick={toucher} data-testid="cadre">
        {vertical ? (
          <div className="bande">
            {fiche.pages.map((p, i) => <div key={i} data-page={i} className="planche" style={{ aspectRatio: `${p.l} / ${p.h}` }}><PageImage fiche={fiche} i={i} charger={proches.has(i)} /></div>)}
            {finDuLivre}
          </div>
        ) : page >= total ? finDuLivre : (
          <div className="feuille">
            {/* La page suivante est préparée, cachée, pour tourner sans attendre. */}
            {[page, page + 1].filter((i) => i < total).map((i) => <div key={i} className={i === page ? "visible" : "prete"}><PageImage fiche={fiche} i={i} charger /></div>)}
          </div>
        )}
      </div>
      {barres && (
        <>
          <header className="barre haut">
            <button className="lien" onClick={fermer}>‹ Fermer</button>
            <b>{titre}</b>
            <button className="lien" aria-label="Changer le zoom" onClick={() => zoomer(zoom < 1.45 ? 1.5 : zoom < 1.95 ? 2 : zoom < 2.95 ? 3 : 1)}>Zoom {Math.round(zoom * 100)} %</button>
          </header>
          <footer className="barre bas">
            <input type="range" aria-label="Page" min={1} max={total} value={affichee} dir={sens === "droite-gauche" ? "rtl" : "ltr"} onChange={(e) => allerPage(Number(e.target.value) - 1)} />
            <div>
              <span data-testid="numero">Page {affichee} sur {total}</span>
              <select aria-label="Sens de lecture" value={sens} onChange={(e) => changerSens(e.target.value as Sens)}>{SENS.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}</select>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
