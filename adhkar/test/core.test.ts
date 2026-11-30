import { describe, expect, it } from "vitest";
import { CATEGORIES, TASBIHS } from "../src/core/donnees";
import { momentDu, type Horaires } from "../src/core/horaires";
import { emptyDb, fusionnerTexte, parseDb, type Db } from "../src/core/model";
import { aller, compter, etat, nouvelleLecture, ordonner } from "../src/core/seance";
import { calendrier, meilleureSerie, serie } from "../src/core/stats";

const cat = (id: string) => CATEGORIES.find((c) => c.id === id)!;

describe("données", () => {
  it("contient matin, soir et avant de dormir en premier, puis une quinzaine d'autres moments", () => {
    expect(CATEGORIES.slice(0, 3).map((c) => c.id)).toEqual(["matin", "soir", "dormir"]);
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(18);
    for (const id of ["matin", "soir", "dormir"]) expect(cat(id).adhkar.length).toBeGreaterThanOrEqual(10);
  });

  it("chaque dhikr est complet et les identifiants sont uniques", () => {
    const ids = new Set<string>();
    for (const c of CATEGORIES) {
      expect(c.id).toMatch(/^[a-z0-9-]{1,40}$/);
      for (const d of c.adhkar) {
        expect(ids.has(d.id), d.id).toBe(false);
        ids.add(d.id);
        expect(d.arabe).toMatch(/[؀-ۿ]/);
        expect(d.phonetique.trim().length, d.id).toBeGreaterThan(2);
        expect(d.sens.trim().length, d.id).toBeGreaterThan(2);
        expect(d.source.trim().length, d.id).toBeGreaterThan(2);
        expect(Number.isInteger(d.fois) && d.fois >= 1 && d.fois <= 100, d.id).toBe(true);
        expect(["authentique", "discute"]).toContain(d.degre);
      }
    }
    expect(TASBIHS.length).toBeGreaterThanOrEqual(6);
  });

  it("le matin et le soir contiennent Ayat al-Kursi et les trois dernières sourates", () => {
    for (const id of ["matin", "soir"]) {
      const texte = cat(id).adhkar.map((d) => d.arabe).join(" ");
      expect(texte).toContain("الْقَيُّومُ");
      expect(texte).toContain("الصَّمَدُ");
      expect(texte).toContain("الْفَلَقِ");
      expect(texte).toContain("النَّاسِ");
    }
  });
});

describe("ordre de lecture", () => {
  it("va du moins répété au plus répété", () => {
    for (const c of CATEGORIES) {
      const l = ordonner(c.adhkar, 42);
      expect(l.length).toBe(c.adhkar.length);
      for (let i = 1; i < l.length; i++) expect(l[i].fois).toBeGreaterThanOrEqual(l[i - 1].fois);
    }
  });

  it("change l'ordre à nombre égal selon la graine, et garde le même ordre pour la même graine", () => {
    const c = cat("matin");
    expect(ordonner(c.adhkar, 7).map((d) => d.id)).toEqual(ordonner(c.adhkar, 7).map((d) => d.id));
    const ordres = new Set(Array.from({ length: 20 }, (_, g) => ordonner(c.adhkar, g + 1).map((d) => d.id).join()));
    expect(ordres.size).toBeGreaterThan(5);
  });
});

describe("compteur", () => {
  it("descend à chaque appui puis passe au suivant, et finit la lecture", () => {
    const c = cat("soir");
    let e = nouvelleLecture(c, "2026-11-30", 0);
    const liste = etat(c, e).liste;
    expect(e.restant).toBe(liste[0].fois);
    let appuis = 0;
    while (!etat(c, e).fini) { e = compter(c, e, 1, true); appuis++; }
    expect(appuis).toBe(c.adhkar.reduce((s, d) => s + d.fois, 0));
    expect(compter(c, e, 2, true)).toBe(e);
  });

  it("sans avance automatique, reste à zéro jusqu'à « suivant »", () => {
    const c = cat("dormir");
    let e = nouvelleLecture(c, "2026-11-30", 0);
    for (let i = etat(c, e).liste[0].fois; i > 0; i--) e = compter(c, e, 1, false);
    expect(e.index).toBe(0);
    expect(e.restant).toBe(0);
    e = aller(c, e, 1, 2);
    expect(e.index).toBe(1);
    expect(e.restant).toBe(etat(c, e).liste[1].fois);
  });
});

describe("données enregistrées", () => {
  it("relit le fichier et refuse un autre format", () => {
    const db = emptyDb();
    db.faits["2026-11-30"] = { matin: 10 };
    expect(parseDb(JSON.stringify(db)).faits).toEqual(db.faits);
    expect(() => parseDb('{"format":"autre"}')).toThrow();
  });

  it("fusionne le PC et l'iPhone sans rien perdre", () => {
    const a: Db = emptyDb();
    const b: Db = emptyDb();
    a.faits["2026-11-29"] = { matin: 5 };
    b.faits["2026-11-29"] = { matin: 3, soir: 8 };
    a.tasbih["2026-11-29"] = { subhanallah: 33 };
    b.tasbih["2026-11-29"] = { subhanallah: 40, astaghfirullah: 5 };
    a.enCours.matin = { jour: "2026-11-30", graine: 1, index: 2, restant: 1, maj: 100 };
    b.enCours.matin = { jour: "2026-11-30", graine: 1, index: 4, restant: 3, maj: 200 };
    const f = parseDb(fusionnerTexte(JSON.stringify(a), JSON.stringify(b))!);
    expect(f.faits["2026-11-29"]).toEqual({ matin: 3, soir: 8 });
    expect(f.tasbih["2026-11-29"]).toEqual({ subhanallah: 40, astaghfirullah: 5 });
    expect(f.enCours.matin.index).toBe(4);
  });
});

describe("suivi des jours", () => {
  it("compte la série, même si aujourd'hui n'est pas encore fait", () => {
    const db = emptyDb();
    for (const j of ["2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]) db.faits[j] = { matin: 1 };
    db.faits["2026-11-20"] = { matin: 1 };
    expect(serie(db, "matin", "2026-11-30")).toBe(4);
    db.faits["2026-11-30"] = { matin: 1 };
    expect(serie(db, "matin", "2026-11-30")).toBe(5);
    expect(serie(db, "matin", "2026-12-02")).toBe(0);
    expect(meilleureSerie(db, "matin")).toBe(5);
  });

  it("le calendrier commence un lundi et finit dans la semaine d'aujourd'hui", () => {
    const c = calendrier("2026-11-30", 6); // lundi 30 novembre 2026
    expect(c.length).toBe(6);
    expect(c[5][0]).toBe("2026-11-30");
    expect(c[0][0]).toBe("2026-10-26");
  });
});

describe("moment de la journée", () => {
  const t = (h: number, m = 0) => new Date(2026, 10, 30, h, m).getTime();
  const h: Horaires = { fajr: t(6, 30), lever: t(8, 10), asr: t(14, 30), maghrib: t(16, 55), isha: t(18, 35) };
  it("propose le matin après Fajr, le soir après 'Asr, le coucher après Isha", () => {
    expect(momentDu(h, t(7), false)).toBe("matin");
    expect(momentDu(h, t(12), false)).toBe("matin");
    expect(momentDu(h, t(12), true)).toBe("soir");
    expect(momentDu(h, t(15), true)).toBe("soir");
    expect(momentDu(h, t(21), true)).toBe("dormir");
    expect(momentDu(h, t(2), false)).toBe("dormir");
    expect(momentDu(null, t(22), false)).toBe("dormir");
  });
});
