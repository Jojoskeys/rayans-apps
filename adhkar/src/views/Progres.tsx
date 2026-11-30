// Suivi des jours : séries du matin, du soir et du coucher, calendrier des 6 dernières semaines, tasbih.
import { calendrier, fait, joursFaits, meilleureSerie, serie, tasbihDuJour, tasbihTotal } from "../core/stats";
import { Carte, jourDe, plural, useApp } from "../ui";

const PRINCIPALES = [
  { id: "matin", titre: "Matin", classe: "p-matin" },
  { id: "soir", titre: "Soir", classe: "p-soir" },
  { id: "dormir", titre: "Avant de dormir", classe: "p-dormir" },
];

export default function PageProgres() {
  const { db, aller } = useApp();
  const jour = jourDe(db);
  const semaines = calendrier(jour, 6);
  const rien = Object.keys(db.faits).length === 0;
  return (
    <div className="pile">
      <header>
        <h1>Progrès</h1>
        <p className="muted">La régularité compte plus que la quantité : « l'acte le plus aimé d'Allah est le plus régulier, même s'il est petit » (Bukhari, Muslim).</p>
      </header>
      {rien && <Carte><p>Rien de noté pour l'instant. Termine les adhkar du matin ou du soir et ils s'afficheront ici.</p><button className="btn primary" onClick={() => aller("lecture", "matin")}>Commencer le matin</button></Carte>}
      <div className="series">
        {PRINCIPALES.map((c) => (
          <Carte key={c.id} className={`serie ${c.classe}`}>
            <h2>{c.titre}</h2>
            <b className="grand-chiffre">{serie(db, c.id, jour)}</b>
            <span className="muted petit">{serie(db, c.id, jour) > 1 ? "jours d'affilée" : "jour d'affilée"}{fait(db, jour, c.id) ? " · fait aujourd'hui" : ""}</span>
            <ul className="petit muted mini-liste">
              <li>Meilleure série : {plural(meilleureSerie(db, c.id), "jour", "jours")}</li>
              <li>Sur 30 jours : {joursFaits(db, c.id, jour, 30)} / 30</li>
            </ul>
          </Carte>
        ))}
      </div>
      <Carte titre="Les 6 dernières semaines">
        <div className="legende petit">
          {PRINCIPALES.map((c) => <span key={c.id}><i className={`point ${c.classe}`} /> {c.titre}</span>)}
        </div>
        <div className="calendrier" role="table" aria-label="Calendrier des adhkar">
          {["L", "M", "M", "J", "V", "S", "D"].map((j, i) => <span key={i} className="entete muted petit">{j}</span>)}
          {semaines.flat().map((j) => (
            <div key={j} className={`case ${j === jour ? "aujourdhui" : ""} ${j > jour ? "futur" : ""}`} title={j}>
              <span className="num">{Number(j.slice(8))}</span>
              <span className="points">{PRINCIPALES.map((c) => <i key={c.id} className={`point ${c.classe} ${fait(db, j, c.id) ? "" : "vide"}`} />)}</span>
            </div>
          ))}
        </div>
      </Carte>
      <Carte titre="Tasbih">
        <p>Aujourd'hui : <b>{tasbihDuJour(db, jour)}</b> · depuis le début : <b>{tasbihTotal(db)}</b></p>
      </Carte>
    </div>
  );
}
