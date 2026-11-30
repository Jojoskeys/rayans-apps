import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MACROS, formaterValeur, reglagesAEnvoyer } from "../src/macros";
import { ajouterLigne, duree, expliquerErreur, MAX_LIGNES, noteSysteme, sessionVide, type Session } from "../src/journal";

const peche = MACROS.find((m) => m.id === "peche")!;
const cercles = MACROS.find((m) => m.id === "cercles")!;

describe("macros", () => {
  it("chaque réglage existe dans son script Python, avec la même valeur d'origine", () => {
    const fichiers: Record<string, string> = { peche: "python/peche.py", cercles: "python/cercles.py" };
    for (const m of MACROS) {
      if (!m.reglages.length) continue;
      const code = readFileSync(fichiers[m.id], "utf8");
      for (const g of m.reglages) {
        const ligne = new RegExp(`^${g.nom} = reglage\\("${g.nom}", ([^)]+)\\)`, "m").exec(code);
        expect(ligne, `${g.nom} dans ${fichiers[m.id]}`).not.toBeNull();
        const v = ligne![1] === "True" ? 1 : ligne![1] === "False" ? 0 : Number(ligne![1]);
        expect(v).toBe(g.defaut);
        expect(g.defaut).toBeGreaterThanOrEqual(g.min);
        expect(g.defaut).toBeLessThanOrEqual(g.max);
      }
    }
  });

  it("n'envoie que les réglages modifiés, bornés et sous forme de nombre", () => {
    expect(reglagesAEnvoyer(peche, undefined)).toEqual({});
    expect(reglagesAEnvoyer(peche, { ANTICIPATION: 0.06 })).toEqual({});
    expect(reglagesAEnvoyer(peche, { ANTICIPATION: 0.1, LANCER_AUTO: 0 })).toEqual({ ANTICIPATION: "0.1", LANCER_AUTO: "0" });
    expect(reglagesAEnvoyer(cercles, { CONTACT: 99 })).toEqual({ CONTACT: "12" });
    expect(reglagesAEnvoyer(cercles, { CONTACT: Number.NaN })).toEqual({});
  });

  it("affiche les valeurs en français", () => {
    expect(formaterValeur(peche.reglages[0], 0.08)).toBe("0,08 s");
    expect(formaterValeur(peche.reglages[1], 3.5)).toBe("3,5 s");
    expect(formaterValeur(cercles.reglages[0], -3)).toBe("-3 px");
    expect(formaterValeur(peche.reglages[3], 1)).toBe("Oui");
  });
});

describe("journal", () => {
  it("compte les lancers et les poissons", () => {
    let s: Session = { ...sessionVide(peche), statut: "actif" };
    s = ajouterLigne(s, peche, "Lancer n°1", false);
    s = ajouterLigne(s, peche, "Poisson ! Barre n°1, je garde le curseur dans la zone.", false);
    s = ajouterLigne(s, peche, "Rien n'a mordu, je relance.", false);
    s = ajouterLigne(s, peche, "Lancer n°2", false);
    expect(s.compteurs).toEqual([2, 1, 1]);
    expect(s.lignes).toHaveLength(4);
  });

  it("lit l'état sur les lignes @etat sans les afficher", () => {
    let s: Session = { ...sessionVide(cercles), statut: "actif" };
    s = ajouterLigne(s, cercles, "@etat pause", false);
    expect(s.statut).toBe("pause");
    expect(s.lignes).toHaveLength(0);
    // Une ligne d'état tardive ne relance pas une macro arrêtée.
    const arretee = ajouterLigne(sessionVide(cercles), cercles, "@etat actif", false);
    expect(arretee.statut).toBe("arret");
  });

  it("garde au plus MAX_LIGNES lignes", () => {
    let s = sessionVide(cercles);
    for (let i = 0; i < MAX_LIGNES + 25; i++) s = noteSysteme(s, `l${i}`);
    expect(s.lignes).toHaveLength(MAX_LIGNES);
    expect(s.lignes[s.lignes.length - 1].texte).toBe(`— l${MAX_LIGNES + 24}`);
  });

  it("explique les erreurs courantes", () => {
    expect(expliquerErreur("ModuleNotFoundError: No module named 'cv2'")).toContain("cv2");
    expect(expliquerErreur("Traceback (most recent call last):")).toBeNull();
  });

  it("formate la durée", () => {
    expect(duree(null)).toBe("");
    expect(duree(0, 65_000)).toBe("1 min 05");
    expect(duree(0, 3_725_000)).toBe("1 h 02");
  });
});
