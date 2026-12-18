import { describe, expect, it } from "vitest";
import { BANQUE } from "../src/core/banque.ts";
import { apresDecouverte, apresRevision, cartesDues, debutJourDans, ETAPES_JOURS } from "../src/core/espacement.ts";
import { FICHES, SOURCES } from "../src/core/methode.ts";
import { dayKey, emptyDb, fusionner, fusionnerTexte, parseDb, type Db } from "../src/core/model.ts";
import { contient, controlerPhrase, corriger, decouper } from "../src/core/phrase.ts";
import { ajouterMot, ajouterPhrase, bilan, motPerso, decouvrir, dejaConnu, finirJour, motsRestants, noter, preparerJour, resteAFaire, serie, TROP_DE_REVISIONS } from "../src/core/seance.ts";

const JOUR = 86400_000;
const T = new Date(2026, 0, 10, 9).getTime();
const mot = (id: string) => BANQUE.find((m) => m.id === id)!;

describe("banque", () => {
  it("a au moins 100 mots différents", () => {
    expect(BANQUE.length).toBeGreaterThanOrEqual(100);
    expect(new Set(BANQUE.map((m) => m.id)).size).toBe(BANQUE.length);
  });
  it("reconnaît chaque mot, dans sa fiche et dans ses trois phrases", () => {
    for (const m of BANQUE) {
      expect(contient(m, m.mot), m.mot).toBe(true);
      expect(m.phrases.length).toBe(3);
      for (const p of m.phrases) {
        const d = decouper(p);
        expect(d.forme, p).not.toBe("");
        expect(contient(m, d.forme), `${m.mot} : ${p}`).toBe(true);
        expect(contient(m, `${d.avant} ${d.apres}`), `le mot est donné hors du trou : ${p}`).toBe(false);
      }
      expect(m.definition.length && m.nuance.length && m.controle.length && m.erreur!.pourquoi.length).toBeTruthy();
    }
  });
  it("ne confond pas avec des mots voisins", () => {
    for (const [id, t] of [["objecter", "Mon objectif est clair."], ["temperer", "La température monte."], ["optimiser", "Il reste optimiste."], ["dementir", "C'est démentiel."], ["etayer", "Il étale la pâte."], ["opportun", "Un opportuniste."], ["integre", "Il est intégral."]] as const)
      expect(contient(mot(id), t), t).toBe(false);
  });
  it("cite des sources qui existent", () => {
    for (const f of FICHES) for (const s of f.sources) expect(SOURCES[s]?.lien).toMatch(/^https:/);
  });
});

describe("réponses tapées", () => {
  const c = mot("corroborer");
  it("accepte l'exact, une autre forme, une petite faute ; refuse le reste", () => {
    expect(corriger(c, "corroborent", "Corroborent")).toEqual({ juste: true, remarque: "" });
    expect(corriger(c, "corroborent", "corroborer").juste).toBe(true);
    expect(corriger(c, "corroborent", "coroborent").juste).toBe(true);
    expect(corriger(c, "corroborent", "confirment").juste).toBe(false);
    expect(corriger(c, "corroborent", "  ").juste).toBe(false);
    expect(corriger(mot("etayer"), "étayer", "etayer").remarque).toContain("étayer");
  });
  it("ne confond pas les faux jumeaux", () => {
    expect(corriger(mot("proscrire"), "proscrire", "prescrire").juste).toBe(false);
    expect(corriger(mot("judicieux"), "judicieux", "judiciaire").juste).toBe(false);
    expect(corriger(mot("discerner"), "discerner", "décerner").juste).toBe(false);
  });
});

describe("phrases", () => {
  const c = mot("corroborer");
  it("vérifie la présence, la longueur et la copie", () => {
    expect(controlerPhrase([c], "Les relevés de la montre corroborent mes sensations pendant la course.").ok).toBe(true);
    expect(controlerPhrase([c], "Il corrobore.").ok).toBe(false);
    expect(controlerPhrase([c], "Je confirme tout ce que mon voisin vient de raconter.").ok).toBe(false);
    expect(controlerPhrase([c], "Aucun document ne vient corroborer cette rumeur.").ok).toBe(false);
    const t = "Mes notes corroborent ce que le prof a dit hier.";
    expect(controlerPhrase([c], t, [t]).ok).toBe(false);
  });
});

describe("espacement", () => {
  it("avance, reste ou recommence", () => {
    let c = apresDecouverte("x", T, 4);
    expect(c.due).toBe(debutJourDans(T, 1, 4));
    c = apresRevision(c, "reussi", T, 4);
    expect([c.etape, c.due]).toEqual([1, debutJourDans(T, 3, 4)]);
    expect(apresRevision(c, "doute", T, 4)).toMatchObject({ etape: 1, due: debutJourDans(T, 1, 4) });
    expect(apresRevision(c, "rate", T, 4)).toMatchObject({ etape: 0, due: debutJourDans(T, 1, 4) });
    for (let i = 1; i < ETAPES_JOURS.length; i++) c = apresRevision(c, "reussi", T, 4);
    expect(c.due).toBeNull();
  });
});

describe("séance", () => {
  it("propose un mot, le garde toute la journée, puis passe au suivant demain", () => {
    let d: Db = preparerJour(emptyDb(), T);
    expect(resteAFaire(d, T)).toEqual([{ type: "nouveau", id: BANQUE[0].id }]);
    d = finirJour(decouvrir(d, BANQUE[0].id, T), T);
    expect(resteAFaire(d, T + 3600_000)).toEqual([]);
    const demain = resteAFaire(d, T + JOUR);
    expect(demain.map((x) => x.type)).toEqual(["revision", "nouveau"]);
    expect(demain[1]).toMatchObject({ id: BANQUE[1].id });
  });
  it("remplace un mot déjà connu", () => {
    const r = dejaConnu(preparerJour(emptyDb(), T), BANQUE[0].id, T);
    expect(r.remplacant).toBe(BANQUE[1].id);
    expect(resteAFaire(r.db, T)).toEqual([{ type: "nouveau", id: BANQUE[1].id }]);
  });
  it("suspend les nouveaux mots quand les révisions s'accumulent", () => {
    let d = emptyDb();
    for (const m of BANQUE.slice(0, TROP_DE_REVISIONS + 1)) d = decouvrir(d, m.id, T);
    expect(preparerJour(d, T + JOUR).jours[dayKey(T + JOUR)].nouveaux).toEqual([]);
  });
  it("simule 400 jours : tout est vu, rien ne s'accumule, des textes sont proposés", () => {
    let d = emptyDb();
    let n = 0, max = 0, textes = 0;
    for (let j = 0; j < 400; j++) {
      const now = T + j * JOUR;
      d = preparerJour(d, now);
      const file = resteAFaire(d, now);
      max = Math.max(max, file.length);
      for (const e of file) {
        if (e.type === "revision") d = noter(d, e.id, n++ % 7 === 0 ? "rate" : "reussi", now, `r${n}`);
        else if (e.type === "nouveau") d = decouvrir(d, e.id, now);
        else { textes++; d = ajouterPhrase(d, e.ids, "texte", now, `t${j}`); }
      }
      d = finirJour(d, now);
      expect(resteAFaire(d, now)).toEqual([]);
    }
    expect(motsRestants(d)).toEqual([]);
    expect(max).toBeLessThan(16);
    expect(textes).toBeGreaterThan(45);
    expect(serie(d, T + 399 * JOUR)).toBe(400);
    expect(bilan(d, T + 399 * JOUR).acquis).toBeGreaterThan(80);
  });
  it("fait passer les mots ajoutés en premier, sans doublon", () => {
    const a = ajouterMot(emptyDb(), "Sérendipité", "Trouver par hasard ce qu'on ne cherchait pas.", "La sérendipité a aidé ce chercheur.", T);
    expect(a.erreur).toBeNull();
    expect(resteAFaire(a.db, T)).toEqual([{ type: "nouveau", id: "perso:serendipite" }]);
    expect(ajouterMot(a.db, "sérendipité", "x", "", T).erreur).toBeTruthy();
    expect(ajouterMot(a.db, "Corroborer", "x", "", T).erreur).toBeTruthy();
  });
});

describe("données", () => {
  it("relit ce qu'elle écrit et refuse un autre fichier", () => {
    const d = finirJour(decouvrir(preparerJour(emptyDb(), T), BANQUE[0].id, T), T);
    expect(parseDb(JSON.stringify(d))).toEqual(d);
    expect(() => parseDb('{"format":"rayans-culture"}')).toThrow();
    expect(cartesDues(parseDb('{"format":"rayans-mots","cartes":[{"id":"corroborer","etape":2}]}').cartes, T).length).toBe(1);
  });
  it("fusionne PC et iPhone sans rien perdre, dans les deux sens", () => {
    const base = decouvrir(preparerJour(emptyDb(), T), BANQUE[0].id, T);
    const pc = ajouterPhrase(noter(base, BANQUE[0].id, "reussi", T + JOUR, "a"), [BANQUE[0].id], "Du PC.", T + JOUR, "p1");
    const tel = ajouterPhrase(decouvrir(base, BANQUE[1].id, T + 5), [BANQUE[1].id], "Du téléphone.", T + 5, "p2");
    const x = fusionner(pc, tel);
    expect(x.cartes.length).toBe(2);
    expect(x.cartes.find((c) => c.id === BANQUE[0].id)!.etape).toBe(1);
    expect(x.phrases.map((p) => p.id)).toEqual(["p2", "p1"]);
    expect(fusionner(tel, pc)).toEqual(x);
    expect(fusionnerTexte(null, "a")).toBe("a");
  });
});

describe("relecture", () => {
  it("n'accepte pas un autre mot de la même famille", () => {
    const refuses: [string, string][] = [["intrinsequement", "intrinsèque"], ["integre", "intégrité"], ["vraisemblablement", "vraisemblable"], ["magnanime", "magnanimité"], ["corroborer", "corroboration"]];
    for (const [id, r] of refuses) expect(corriger(mot(id), mot(id).mot, r).juste, `${id} / ${r}`).toBe(false);
    expect(corriger(mot("corroborer"), "corrobore", "corroborions").juste).toBe(true);
    expect(corriger(mot("magnanime"), "magnanimes", "magnanime").juste).toBe(true);
  });
  it("chaque mot de la banque est reconnu dans ses propres phrases, jamais pris pour un autre", () => {
    for (const m of BANQUE) {
      for (const p of m.phrases) expect(contient(m, decouper(p).forme), `${m.mot} : ${p}`).toBe(true);
      for (const n of BANQUE) if (n !== m) expect(contient(m, n.mot), `${m.mot} accepte ${n.mot}`).toBe(false);
    }
  });
  it("mot ajouté : le trou cache le mot entier", () => {
    const art = (phrase: string) => motPerso({ id: "perso:art", mot: "art", definition: "d", phrase, retire: false, maj: 0 }).phrases;
    expect(art("Cet artiste aime l'art.")).toEqual(["Cet artiste aime l'[art]."]);
    expect(art("Les arts anciens.")).toEqual(["Les [arts] anciens."]);
    expect(art("Un artiste.")).toEqual([]);
  });
});
