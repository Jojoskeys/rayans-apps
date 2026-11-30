// Les autres moments de la journée : réveil, maison, mosquée, repas, voyage, colère, pluie…
import { CATEGORIES, type Groupe } from "../core/donnees";
import { fait } from "../core/stats";
import { Carte, fois, jourDe, plural, useApp } from "../ui";

const GROUPES: { id: Groupe; titre: string }[] = [
  { id: "journee", titre: "Dans la journée" },
  { id: "priere", titre: "Autour de la prière" },
  { id: "epreuve", titre: "Épreuves et émotions" },
  { id: "nature", titre: "Le temps qu'il fait et le reste" },
];

export default function PageMoments() {
  const { db, aller } = useApp();
  const jour = jourDe(db);
  return (
    <div className="pile">
      <header>
        <h1>Autres moments</h1>
        <p className="muted">Les invocations à dire à un moment précis. Touche un moment pour les lire une à une avec le compteur.</p>
      </header>
      {GROUPES.map((g) => {
        const cats = CATEGORIES.filter((c) => c.groupe === g.id);
        if (!cats.length) return null;
        return (
          <section key={g.id} className="pile serre">
            <h2 className="titre-groupe">{g.titre}</h2>
            <div className="grille-moments">
              {cats.map((c) => (
                <button key={c.id} className="moment" onClick={() => aller("lecture", c.id)}>
                  <b>{c.titre}{fait(db, jour, c.id) && <span className="coche" title="Lu aujourd'hui"> ✓</span>}</b>
                  <span className="muted petit">{c.quand}</span>
                  <em className="petit">{plural(c.adhkar.length, "invocation", "invocations")}{c.adhkar.some((d) => d.fois > 1) ? `, jusqu'à ${fois(Math.max(...c.adhkar.map((d) => d.fois)))}` : ""}</em>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      <Carte>
        <p className="muted petit">Matin, soir et avant de dormir sont dans le menu. Pour un dhikr libre (SubhanAllah, Astaghfirullah…), va dans « Tasbih ».</p>
      </Carte>
    </div>
  );
}
