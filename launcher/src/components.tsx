import { useEffect, useId, useState } from "react";
import { api, type AppView, type ErrorInfo } from "./api";
import { bytes, phaseLabel, progressPercent } from "./format";

// ----- Icônes (traits simples, dessinées pour Rayan's Launcher) -------------------------------------------

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "catalog":
      return (<svg {...p}><rect x="3" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" /></svg>);
    case "installed":
      return (<svg {...p}><path d="M12 3v11m0 0-4-4m4 4 4-4" /><path d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" /></svg>);
    case "settings":
      return (<svg {...p}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>);
    case "refresh":
      return (<svg {...p}><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 3v5h5" /><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 21v-5h-5" /></svg>);
    case "play":
      return (<svg {...p} fill="currentColor" stroke="none"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg>);
    case "download":
      return (<svg {...p}><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5" /><path d="M5 20h14" /></svg>);
    case "update":
      return (<svg {...p}><path d="M12 20V9m0 0-4.5 4.5M12 9l4.5 4.5" /><path d="M5 4h14" /></svg>);
    case "back":
      return (<svg {...p}><path d="M15 5 8 12l7 7" /></svg>);
    case "alert":
      return (<svg {...p}><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17.5v.01" /></svg>);
    case "offline":
      return (<svg {...p}><path d="M3 3l18 18" /><path d="M8.5 16.5a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5-2.7M14 10.2a10 10 0 0 1 5 2.7M2 9.3a15 15 0 0 1 4.3-2.6M10.7 5.1A15 15 0 0 1 22 9.3" /></svg>);
    case "shield":
      return (<svg {...p}><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" /><path d="m8.8 12 2.2 2.2 4.2-4.4" /></svg>);
    case "close":
      return (<svg {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>);
    case "info":
      return (<svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.8v.2" /></svg>);
    case "check":
      return (<svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>);
    case "box":
      return (<svg {...p}><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z" /><path d="m3 7.5 9 4.5 9-4.5M12 12v9" /></svg>);
    case "plus":
      return (<svg {...p}><path d="M12 5v14M5 12h14" /></svg>);
    case "globe":
      return (<svg {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z" /></svg>);
    case "folder":
      return (<svg {...p}><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.6l2 2h8.4A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-10Z" /></svg>);
    case "edit":
      return (<svg {...p}><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>);
    case "layers":
      return (<svg {...p}><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></svg>);
    case "power":
      return (<svg {...p}><path d="M12 3v8" /><path d="M6.3 6.8a8 8 0 1 0 11.4 0" /></svg>);
    case "trash":
      return (<svg {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>);
    case "copy":
      return (<svg {...p}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" /></svg>);
    case "lock":
      return (<svg {...p}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>);
    case "history":
      return (<svg {...p}><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" /><path d="M3 4v4h4" /><path d="M12 8v4.5l3 2" /></svg>);
    case "disk":
      return (<svg {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M3 14h18" /><circle cx="17" cy="17" r=".8" fill="currentColor" /></svg>);
    case "tool":
      return (<svg {...p}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" /></svg>);
    case "search":
      return (<svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>);
    case "star":
      return (<svg {...p}><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" /></svg>);
    case "grid":
      return (<svg {...p}><rect x="4" y="4" width="6" height="6" rx="1.2" /><rect x="14" y="4" width="6" height="6" rx="1.2" /><rect x="4" y="14" width="6" height="6" rx="1.2" /><rect x="14" y="14" width="6" height="6" rx="1.2" /></svg>);
    case "list":
      return (<svg {...p}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>);
    case "cards":
      return (<svg {...p}><rect x="3" y="4" width="8" height="16" rx="1.5" /><rect x="13" y="4" width="8" height="16" rx="1.5" /></svg>);
    case "pin":
      return (<svg {...p}><path d="M9 4h6l-1 6 3 3H7l3-3-1-6Z" /><path d="M12 13v7" /></svg>);
    default:
      return null;
  }
}

/** Monogramme « R » en dégradé du thème, avec l'étincelle du lancement. */
export function Logo() {
  const id = useId();
  return (
    <svg width="34" height="34" viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={id} x1="8" y1="8" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: "var(--a1)" }} />
          <stop offset=".55" style={{ stopColor: "var(--a2)" }} />
          <stop offset="1" style={{ stopColor: "var(--a3)" }} />
        </linearGradient>
      </defs>
      <path d="M18 52V13h14a11 11 0 0 1 0 22H18" fill="none" stroke={`url(#${id})`} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M31 35l14 17" fill="none" stroke={`url(#${id})`} strokeWidth="7" strokeLinecap="round" />
      <path d="M52 6l1.9 4.6L58.5 12.5l-4.6 1.9L52 19l-1.9-4.6-4.6-1.9 4.6-1.9z" fill={`url(#${id})`} />
    </svg>
  );
}

// ----- Visuels ----------------------------------------------------------------------------------

const imageCache = new Map<string, string>();

function useImage(id: string, kind: "icon" | "image", rev: string | null): string | null {
  const key = `${id}:${kind}`;
  const [src, setSrc] = useState<string | null>(imageCache.get(`${key}:${rev}`) ?? null);
  useEffect(() => {
    const connue = imageCache.get(`${key}:${rev}`);
    if (connue || !rev) {
      setSrc(connue ?? null);
      return;
    }
    let alive = true;
    api.image(id, kind).then((s) => {
      if (s) imageCache.set(`${key}:${rev}`, s);
      if (alive) setSrc(s);
    }).catch(() => {});
    return () => {
      alive = false;
    };
  }, [key, rev, id, kind]);
  return src;
}

export function AppIcon({ app, size = 44 }: { app: AppView; size?: number }) {
  const src = useImage(app.id, "icon", app.iconRev);
  return src ? (
    <img className="app-icon" src={src} width={size} height={size} alt="" />
  ) : (
    <div className="app-icon placeholder" style={{ width: size, height: size }}>{app.name.slice(0, 1)}</div>
  );
}

export function Visual({ app, className }: { app: AppView; className: string }) {
  const src = useImage(app.id, "image", app.imageRev);
  return (
    <div className={`visual ${className}`}>
      {src ? <img src={src} alt="" /> : <div className="visual-fallback"><Icon name="box" size={42} /></div>}
    </div>
  );
}

// ----- Actions ----------------------------------------------------------------------------------

const STEPS: { phase: NonNullable<AppView["task"]>["phase"]; label: string }[] = [
  { phase: "downloading", label: "Téléchargement" },
  { phase: "verifying", label: "Vérification" },
  { phase: "extracting", label: "Extraction" },
  { phase: "finalizing", label: "Contrôle" },
];

export function ProgressBlock({ app }: { app: AppView }) {
  const t = app.task!;
  const pct = progressPercent(t);
  const now = STEPS.findIndex((s) => s.phase === t.phase);
  const detail =
    t.phase === "downloading"
      ? t.total
        ? `${bytes(t.received)} / ${bytes(t.total)}`
        : bytes(t.received)
      : "";
  return (
    <div className="progress" role="status" aria-live="polite">
      <div className="progress-head">
        <span>{t.kind === "update" ? "Mise à jour" : "Installation"} · {phaseLabel(t)}</span>
        {pct != null && <span className="pct">{Math.round(pct)}<small>%</small></span>}
      </div>
      <div className={`bar ${pct == null ? "indeterminate" : ""}`}>
        <div style={{ "--p": pct == null ? 0 : pct / 100 } as React.CSSProperties} />
      </div>
      <ol className="steps" aria-hidden>
        {STEPS.map((s, i) => (
          <li key={s.phase} className={i < now ? "done" : i === now ? "now" : ""} title={s.label} />
        ))}
      </ol>
      {detail && <div className="progress-foot"><span>{detail}</span></div>}
      {t.phase === "downloading" && (
        <button className="btn small ghost" onClick={(e) => { e.stopPropagation(); void api.cancelDownload(app.id); }}>
          <Icon name="close" size={14} /> Annuler le téléchargement
        </button>
      )}
    </div>
  );
}

export function ErrorBox({ error, onRetry, onClose, retryLabel = "Réessayer" }: { error: ErrorInfo; onRetry?: () => void; onClose?: () => void; retryLabel?: string }) {
  return (
    <div className="error-box" role="alert">
      <div className="error-title"><Icon name="alert" size={16} /> Échec</div>
      <p>{error.message}</p>
      <p className="muted">{error.hint}</p>
      <div className="row">
        {onRetry && <button className="btn small" onClick={onRetry}><Icon name="refresh" size={14} /> {retryLabel}</button>}
        {onClose && <button className="btn small ghost" onClick={onClose}>Fermer</button>}
      </div>
    </div>
  );
}

/** Zone d'action d'une application : le bouton principal suit l'état. */
export function Actions({ app, compact = false }: { app: AppView; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const run = (f: () => Promise<unknown>) => async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setBusy(true);
    try {
      await f();
    } catch {
      /* l'erreur est rapportée par le coeur dans app.lastError */
    } finally {
      setBusy(false);
    }
  };
  const install = run(() => api.install(app.id));
  const launch = run(() => api.launch(app.id));

  if (app.task) return <ProgressBlock app={app} />;

  let primary: React.ReactNode;
  let secondary: React.ReactNode = null;
  if (app.running) {
    primary = <button className="btn primary running" disabled><span className="pulse" /> En cours d'exécution</button>;
  } else if (app.installedVersion && app.updateAvailable) {
    primary = <button className="btn primary" onClick={install} disabled={busy}><Icon name="update" /> Mettre à jour</button>;
    secondary = <button className="btn" onClick={launch} disabled={busy} title={`Lancer la version installée ${app.installedVersion}`}><Icon name="play" size={14} /> Lancer la {app.installedVersion}</button>;
  } else if (app.installedVersion) {
    primary = <button className="btn primary" onClick={launch} disabled={busy}><Icon name="play" size={15} /> Lancer</button>;
  } else if (app.inCatalog) {
    primary = <button className="btn primary" onClick={install} disabled={busy}><Icon name="download" /> Installer</button>;
  }
  // Téléchargement annulé ou coupé : le bouton reprend là où il s'était arrêté.
  const partial = app.partialBytes && app.inCatalog && !app.running && (app.updateAvailable || !app.installedVersion);
  if (partial) {
    primary = (
      <button className="btn primary" onClick={install} disabled={busy} title="Reprendre le téléchargement là où il s'était arrêté">
        <Icon name="download" /> Reprendre
      </button>
    );
  }

  const err = app.lastError;
  return (
    <div className="actions" onClick={(e) => e.stopPropagation()}>
      {err && (
        <ErrorBox
          error={err}
          onRetry={err.code === "running" ? undefined : err.code === "launch" ? launch : app.inCatalog ? install : undefined}
          retryLabel={err.code === "tampered" ? "Réinstaller" : "Réessayer"}
          onClose={() => api.dismissError(app.id)}
        />
      )}
      {app.pendingVersion && (
        <div className="note-pending">Version {app.pendingVersion} prête : elle sera activée à la fermeture de l'application.</div>
      )}
      <div className={`row ${compact ? "" : "wrap"}`}>
        {primary}
        {secondary}
      </div>
      {partial && (
        <div className="partial-line">
          <span>{bytes(app.partialBytes!)}{app.size ? ` sur ${bytes(app.size)}` : ""} déjà reçus</span>
          <button className="link small" onClick={run(() => api.discardDownload(app.id))}>Abandonner</button>
        </div>
      )}
    </div>
  );
}

export function VersionLine({ app }: { app: AppView }) {
  return (
    <dl className="versions">
      <div><dt>Installée</dt><dd>{app.installedVersion ?? "—"}</dd></div>
      <div><dt>Disponible</dt><dd className={app.updateAvailable ? "accent" : ""}>{app.availableVersion ?? (app.installedVersion ? "retirée du catalogue" : "—")}</dd></div>
    </dl>
  );
}
