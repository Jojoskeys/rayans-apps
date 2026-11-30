// D'où viennent les textes, comment ils ont été vérifiés, et comment lire la phonétique.
import { CATEGORIES } from "../core/donnees";
import { Carte, useApp } from "../ui";

export default function PageSources() {
  const { aller } = useApp();
  const tous = CATEGORIES.flatMap((c) => c.adhkar);
  const discutes = tous.filter((d) => d.degre === "discute");
  return (
    <div className="pile">
      <h1>Sources</h1>
      <Carte titre="Le livre">
        <p><b>La Citadelle du musulman</b> (<i>Ḥiṣn al-Muslim</i>), recueil d'invocations du Coran et de la Sunna réuni par Saʿīd ibn ʿAlī ibn Wahf al-Qaḥṭānī. Chaque dhikr de l'app indique la page de la traduction française.</p>
        <p>L'app contient {tous.length} adhkar dans {CATEGORIES.length} catégories. Le sens en français est une reformulation simple ; pour le Coran, c'est une traduction du sens, pas le Coran lui-même.</p>
      </Carte>
      <Carte titre="Vérification">
        <ul className="guide">
          <li>Les versets (Ayat al-Kursi, les trois dernières sourates, la fin d'al-Baqara…) ont été comparés mot à mot au Mushaf (lecture de Ḥafṣ).</li>
          <li>Chaque hadith porte sa référence (Bukhari, Muslim, Abu Dawud, Tirmidhi…) et une étiquette : <span className="preuve prouve">authentique</span> (Coran, hadith sahih ou hasan) ou <span className="preuve discute">discuté</span> (les savants ne sont pas d'accord).</li>
          <li>Les textes jugés faibles par les spécialistes du hadith ont été laissés de côté.</li>
          <li>{discutes.length ? `${discutes.length} dhikr ${discutes.length > 1 ? "sont marqués" : "est marqué"} « discuté » : tu peux les lire, en sachant que leur authenticité n'est pas certaine.` : "Aucun dhikr n'est marqué « discuté »."}</li>
        </ul>
        <p className="muted petit">En cas de doute sur un texte, demande à un imam ou à une personne de science de confiance.</p>
      </Carte>
      <Carte titre="Lire la phonétique">
        <ul className="guide">
          <li><b>â, î, û</b> : voyelle longue (on la tient un peu plus).</li>
          <li><b>ḥ</b> : h soufflé du fond de la gorge ; <b>kh</b> : comme la jota espagnole ; <b>gh</b> : r grasseyé.</li>
          <li><b>ʿ</b> : la lettre ʿayn, serrée dans la gorge ; <b>'</b> : petit arrêt de la voix (hamza).</li>
          <li><b>ṣ, ḍ, ṭ, ẓ</b> : s, d, t, z « lourds » ; <b>q</b> : k du fond de la gorge ; <b>th</b> : comme en anglais <i>think</i> ; <b>dh</b> : comme <i>this</i>.</li>
        </ul>
        <p className="muted petit">La phonétique aide à démarrer ; pour bien prononcer, le mieux reste d'écouter quelqu'un réciter.</p>
      </Carte>
      <Carte titre="Ordre de lecture">
        <p>Dans chaque catégorie, les adhkar viennent du moins répété au plus répété (1 fois, puis 3, 4, 7, 10… jusqu'à 100). À nombre égal, l'ordre est tiré au hasard à chaque nouvelle lecture, pour ne pas réciter toujours de la même façon. L'ordre ne change pas en cours de lecture : tu reprends là où tu t'étais arrêté.</p>
      </Carte>
      <Carte titre="Police arabe">
        <p className="petit">Amiri Quran, de Khaled Hosny, sous licence SIL Open Font License 1.1 (fichier <code>fonts/OFL.txt</code>).</p>
        <button className="btn petit" onClick={() => aller("moments")}>Voir les autres moments</button>
      </Carte>
    </div>
  );
}
