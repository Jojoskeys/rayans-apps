// Rayan's Aujourd'hui sur l'iPhone : l'interface de l'app Windows, branchée sur un « faux processus principal »
// qui travaille sur les données synchronisées (routine, fac) au lieu des fichiers du PC.
// Ce qui reste propre au PC : le téléchargement d'ADE (le serveur de la fac refuse les autres sites ; le PC publie
// l'emploi du temps dans la synchro), les notifications Windows et le démarrage avec Windows.
import "../shared/sync.ts";
import { store } from "../shared/sync.ts";
import { mountChrome } from "../shared/chrome.ts";
import { hifzCount, hifzDetail, ouverturesCount, ouverturesDetail, revisionCount, revisionDetail, todayISO, type SourceCount, type SourceId } from "../../../aujourdhui/src/core/counts.ts";
import { addItem, EMPTY_ROUTINE, isDone, itemsForDay, removeItem, sanitizeRoutine, streak, toggleDone, updateItem, type RoutineData } from "../../../aujourdhui/src/core/routine.ts";
import {
  acceptProposal, addMail, displayCourses, EMPTY_FAC, ignoreProposal, prune, removeDeadline, removedCourses, removeMail,
  removeOverride, resolveConflict, sanitizeFac, type FacData,
} from "../../../aujourdhui/src/core/fac.ts";
import { parseMailInput } from "../../../aujourdhui/src/core/mail.ts";
import { avancement, catalogue, changer, cocher, journee, nettoyerObjectifs, OBJECTIFS_VIDES, preparer, reglerObjectifs, saisir, serie, type Mesures, type ObjectifsData } from "../../../aujourdhui/src/core/objectifs.ts";
import { mesures } from "../../../aujourdhui/src/core/mesures.ts";
import { aRemplir, BILAN_VIDE, cocherAdhkar, cocherPrevu, moments, nettoyerBilan, noterMatin, noterSoir, reglerBilan, type BilanData } from "../../../aujourdhui/src/core/bilan.ts";
import { cinqPrieres, heuresDePriere } from "../../../aujourdhui/src/core/prieres.ts";
import { ajouterJours, ajouterTache, cocherTache, JOURNEE_VIDE, minutesRevision, modifierTache, nettoyerJournee, planDuJour, reglerJournee, supprimerTache, textePlan, type JourneeData } from "../../../aujourdhui/src/core/journee.ts";
import { citationsDuJour } from "../../../aujourdhui/src/core/citations.ts";
import { ajouterPerf, ajuster, creneau, enregistrer, nettoyerSport, regler, reglerSemaine, resumeSport, seanceDuJour, SPORT_DEPART, type SportData } from "../../../aujourdhui/src/core/sport.ts";
import { sportView } from "../../../aujourdhui/src/core/sportvue.ts";
import type { AujourdhuiApi, BilanView, FacView, JourneeView, ObjectifsView, RoutineView, Settings, State } from "../../../aujourdhui/src/renderer/api-types.ts";

const WEBMAIL = "https://partage.univ-rennes.fr/";
const DAY = 86_400_000;
let routine: RoutineData = { ...EMPTY_ROUTINE, done: {}, sent: [] };
let fac: FacData = { ...EMPTY_FAC };
let counts: SourceCount[] = [];
let objectifs: ObjectifsData = OBJECTIFS_VIDES;
let bilan: BilanData = BILAN_VIDE;
let m: Mesures = {};
let priereRaw: unknown;
let sport: SportData = SPORT_DEPART;
let journeeData: JourneeData = JOURNEE_VIDE;
let updatedAt = Date.now();
const listeners = new Set<(s: State) => void>();
const settings: Settings = { reminder: false, reminderHour: 19, reminderMinute: 0, startWithWindows: false, closeToTray: false };

const parse = (t: string | null) => { try { return t ? JSON.parse(t) : undefined; } catch { return undefined; } };

async function loadAll() {
  const [r, f, rev, hifz, ouv, obj, bil, pri, chr, spo, jou] = await Promise.all(["routine", "fac", "revision", "hifz", "ouvertures", "objectifs", "bilan", "priere", "chrono", "sport", "journee"].map((a) => store.load(a)));
  routine = sanitizeRoutine(parse(r) ?? {});
  fac = sanitizeFac(parse(f) ?? {});
  bilan = nettoyerBilan(parse(bil) ?? {});
  priereRaw = parse(pri);
  sport = spo ? nettoyerSport(parse(spo)) : SPORT_DEPART;
  journeeData = nettoyerJournee(parse(jou) ?? {});
  const now = Date.now();
  const src = (id: SourceId, raw: unknown, fn: () => { total: number; detail: string }): SourceCount => {
    if (raw === undefined) return { id, total: 0, detail: "Pas encore de données sur ce téléphone", missing: true, error: null };
    try { const c = fn(); return { id, total: c.total, detail: c.detail, missing: false, error: null }; } catch (e) { return { id, total: null, detail: "Données illisibles", missing: false, error: String(e) }; }
  };
  const revRaw = parse(rev), hifzRaw = parse(hifz), ouvRaw = parse(ouv);
  counts = [
    src("revision", revRaw, () => { const c = revisionCount(revRaw, now); return { total: c.total, detail: revisionDetail(c) }; }),
    src("hifz", hifzRaw, () => { const c = hifzCount(hifzRaw, now); return { total: c.total, detail: hifzDetail(c) }; }),
    src("ouvertures", ouvRaw, () => { const c = ouverturesCount(Object.values(ouvRaw as object), now); return { total: c.total, detail: ouverturesDetail(c) }; }),
  ];
  // Objectifs : mesurés ici avec Révision et Chrono (synchronisés) ; jeux et coucher sont mesurés sur le PC.
  m = { ...mesures({ revision: revRaw, chrono: parse(chr), sport, counts }), sansAdhkar: bilan.reglages.adhkar };
  const avant = parse(obj) ?? {};
  objectifs = preparer(nettoyerObjectifs(avant), m, now);
  if (JSON.stringify(objectifs) !== JSON.stringify(nettoyerObjectifs(avant))) store.save("objectifs", JSON.stringify(objectifs));
  updatedAt = now;
  emit();
}

function objectifsView(): ObjectifsView {
  const now = Date.now();
  const jour = journee(now);
  return {
    jour,
    objectifs: (objectifs.jours[jour] ?? []).map((o) => ({ ...o, avancement: avancement(o, m, jour, false) })),
    serie: serie(objectifs, m, now),
    reglages: objectifs.reglages,
    catalogue: catalogue(objectifs),
    sources: { journal: true, chrono: !!m.chronoMin, revision: !!m.revisionCartes },
  };
}

function bilanView(): BilanView {
  const now = Date.now();
  const p = priereRaw ? heuresDePriere(priereRaw, now) : null;
  const jour = todayISO(now);
  const historique = Object.entries(bilan.jours)
    .filter(([k, j]) => k <= jour && (j.matin || j.soir))
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 14)
    .map(([k, j]) => ({ jour: k, matin: j.matin ?? null, soir: j.soir ?? null }));
  return {
    jour, aujourdhui: bilan.jours[jour] ?? {}, demain: bilan.jours[todayISO(now + DAY)]?.prevu ?? [],
    aRemplir: aRemplir(bilan, now, p), moments: moments(bilan, now, p), prieres: p, reglages: bilan.reglages, historique,
    citations: citationsDuJour(jour),
  };
}

function routineView(): RoutineView {
  const now = Date.now();
  return { items: routine.items, today: itemsForDay(routine, now).map((i) => ({ ...i, done: isDone(routine, i.id, now) })), streak: streak(routine, now), day: todayISO(now) };
}

function facView(): FacView {
  const now = Date.now();
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return {
    configured: !!fac.icsUrl,
    url: fac.icsUrl ? "relié sur le PC" : "",
    lastFetch: fac.lastFetch,
    lastError: fac.lastError,
    fetching: false,
    courses: displayCourses(fac).filter((c) => c.end > start && c.start < start + 8 * DAY),
    removed: removedCourses(fac).filter((c) => c.start > start && c.start < start + 8 * DAY),
    mails: fac.mails,
    deadlines: fac.deadlines,
    allowedSenders: fac.allowedSenders,
    groups: fac.groups,
    availableGroups: fac.availableGroups.filter((g) => g.count >= 3 || fac.groups.includes(g.name)),
    webmail: WEBMAIL,
  };
}

// Plan de demain : comme sur le PC (cours, prières, séance, révisions, tâches). Les repas de Rayan's Recettes et
// les demandes à l'IA restent sur le PC ; les tâches ajoutées ici vivent sur ce téléphone.
const NOMS_SOURCES: Record<string, string> = { revision: "Révision", hifz: "Hifz", ouvertures: "Ouvertures", memoire: "Mémoire" };
function journeeView(): JourneeView {
  const now = Date.now();
  const demain = ajouterJours(todayISO(now), 1);
  const [a, mo, j] = demain.split("-").map(Number);
  const prieres = priereRaw ? (() => { try { return cinqPrieres(priereRaw, new Date(a, mo - 1, j, 12).getTime()); } catch { return null; } })() : null;
  const cours = displayCourses(fac).filter((c) => !c.cancelled);
  let seance = null;
  try {
    const s = seanceDuJour(sport, demain, now);
    const c = s.type === "repos" || s.faite ? null : creneau(demain, s.dureeMin, cours.map((x) => ({ start: x.start, end: x.end })));
    if (c) seance = { titre: s.titre, debut: c.debut, dureeMin: s.dureeMin, detail: s.course ? undefined : s.blocs.filter((b) => b.ex !== "echauffement-epaule").map((b) => b.nom).join(", ") || undefined };
  } catch { /* séance illisible : pas de sport dans le plan */ }
  const plan = planDuJour({
    jour: demain,
    cours: cours.map((x) => ({ start: x.start, end: x.end, title: x.title, room: x.room })),
    prieres,
    sport: seance,
    revisions: counts.filter((x) => (x.total ?? 0) > 0).map((x) => ({ nom: NOMS_SOURCES[x.id] ?? x.id, total: x.total ?? 0, minutes: minutesRevision(x.id, x.total ?? 0) })),
    taches: journeeData.taches,
    examens: fac.deadlines.map((x) => ({ titre: x.title, at: x.at, kind: x.kind })),
    repas: [],
    preparerLeSoir: [],
  });
  return { plan, ceSoir: [], aAcheter: [], taches: journeeData.taches, reglages: journeeData.reglages, recettesErreur: null, changements: [], ia: { modele: "" }, texte: textePlan(plan, [], []) } as JourneeView;
}

function state(): State {
  return { settings, counts, updatedAt, version: "mobile", dataDir: "iPhone (synchronisé)", paths: { revision: "revision.json", hifz: "hifz.json", ouvertures: "ouvertures.json" }, today: todayISO(Date.now()), fac: facView(), routine: routineView(), objectifs: objectifsView(), bilan: bilanView(), sport: vueSport(), journee: journeeView() };
}
function emit() { const s = state(); for (const l of listeners) l(s); }

const commitRoutine = (r: RoutineData) => { routine = r; store.save("routine", JSON.stringify(r)); emit(); return routineView(); };
const commitFac = (f: FacData) => { fac = prune(f, Date.now()); store.save("fac", JSON.stringify(fac)); emit(); return facView(); };
const occupations = () => displayCourses(fac).filter((c) => !c.cancelled).map((c) => ({ start: c.start, end: c.end }));
const vueSport = () => sportView(sport, occupations(), Date.now());
const commitSport = (s: SportData) => {
  sport = s;
  store.save("sport", JSON.stringify(s));
  // Séance enregistrée : les objectifs (séance du jour, pompes, tractions) se mettent à jour.
  m = { ...m, ...resumeSport(s) };
  emit();
  return vueSport();
};
const commitObjectifs = (o: ObjectifsData) => { objectifs = o; store.save("objectifs", JSON.stringify(o)); emit(); return objectifsView(); };
const commitJournee = (d: JourneeData) => { journeeData = d; store.save("journee", JSON.stringify(d)); emit(); return journeeView(); };
const commitBilan = (b: BilanData) => { bilan = b; store.save("bilan", JSON.stringify(b)); emit(); return bilanView(); };
const pcOnly = () => Promise.reject(new Error("réglage disponible dans l'app Windows (le PC télécharge l'emploi du temps ADE)"));

const api: AujourdhuiApi = {
  getState: async () => state(),
  onState: (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
  refresh: async () => { await loadAll(); return state(); },
  updateSettings: async () => state(),
  openApp: async (id) => { location.href = `../${id === "hifz" ? "hifz" : id}/`; },
  testNotification: async () => false,
  openFolder: () => {},
  quit: () => { location.href = "../"; },
  journee: {
    add: async (t, e, d) => commitJournee(ajouterTache(journeeData, String(t ?? ""), e || null, Number(d), Date.now(), crypto.randomUUID())),
    update: async (id, p) => commitJournee(modifierTache(journeeData, id, p)),
    toggle: async (id) => commitJournee(cocherTache(journeeData, id, Date.now())),
    remove: async (id) => commitJournee(supprimerTache(journeeData, id)),
    settings: async (r) => commitJournee(reglerJournee(journeeData, r)),
    resetChanges: async () => journeeView(),
    ask: () => Promise.reject(new Error("l'assistant est disponible dans l'app Windows")),
  } as AujourdhuiApi["journee"],
  routine: {
    add: async (t, h, d) => commitRoutine(addItem(routine, t, h, d, Date.now())),
    update: async (id, p) => commitRoutine(updateItem(routine, id, p)),
    remove: async (id) => commitRoutine(removeItem(routine, id)),
    toggle: async (id) => commitRoutine(toggleDone(routine, id, Date.now())),
  },
  sport: {
    save: async (s) => commitSport(enregistrer(sport, s)),
    addPerf: async (p) => commitSport(ajouterPerf(sport, p)),
    adjust: async (a) => commitSport(ajuster(sport, a)),
    configure: async (bloc, r) => commitSport(regler(sport, bloc, r)),
    setWeek: async (s) => commitSport(reglerSemaine(sport, s)),
  },
  objectifs: {
    toggle: async (id) => commitObjectifs(cocher(objectifs, id, Date.now())),
    change: async (id) => commitObjectifs(changer(objectifs, m, id, Date.now())),
    count: async (id, total) => commitObjectifs(saisir(objectifs, m, id, total, Date.now())),
    settings: async (r) => commitObjectifs(preparer(reglerObjectifs(objectifs, r), m, Date.now())),
  },
  bilan: {
    morning: async (h, t) => commitBilan(noterMatin(bilan, Date.now(), h, t)),
    evening: async (h, j, r, d) => commitBilan(noterSoir(bilan, Date.now(), h, j, r, d)),
    togglePlanned: async (id) => commitBilan(cocherPrevu(bilan, Date.now(), id)),
    toggleAdhkar: async (q) => commitBilan(cocherAdhkar(bilan, Date.now(), q)),
    settings: async (r) => commitBilan(reglerBilan(bilan, r)),
  },
  fac: {
    setUrl: pcOnly,
    refresh: async () => { await loadAll(); return facView(); },
    addMail: async (text) => commitFac(addMail(fac, parseMailInput(String(text).slice(0, 2_000_000)), Date.now()).data),
    accept: async (m, id) => commitFac(acceptProposal(fac, m, id)),
    ignore: async (m, id) => commitFac(ignoreProposal(fac, m, id)),
    undoCorrection: async (uid) => commitFac(removeOverride(fac, uid)),
    resolveConflict: async (uid, keep) => commitFac(resolveConflict(fac, uid, keep)),
    removeDeadline: async (id) => commitFac(removeDeadline(fac, id)),
    removeMail: async (id) => commitFac(removeMail(fac, id)),
    setSenders: async (l) => commitFac({ ...fac, allowedSenders: [...new Set(l.map((s) => s.trim().toLowerCase()).filter(Boolean))] }),
    setGroups: pcOnly,
    forget: pcOnly,
    openWebmail: async (subject) => { try { await navigator.clipboard.writeText(subject); } catch { /* */ } window.open(WEBMAIL, "_blank"); },
  },
};
window.aujourdhui = api;

mountChrome(["routine", "fac", "objectifs", "bilan", "sport", "journee"]);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void loadAll(); });
void loadAll().then(() => import("../../../aujourdhui/src/renderer/main.tsx"));
