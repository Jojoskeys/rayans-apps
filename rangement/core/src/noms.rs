//! Reconnaître un document (type, organisme, personne, date, ou matière et numéro de TD) et lui donner un nom
//! précis. Tout est local. Les règles sont dans `commun/noms-documents.json`, partagées avec Rayan's Outils
//! (`outils/src/core/nommer.ts`) ; les deux versions passent les mêmes exemples.

use crate::themes::tokens;
use serde::Deserialize;
use std::sync::OnceLock;

#[derive(Deserialize)]
pub struct TypeDoc {
    pub nom: String,
    pub theme: Option<String>,
    #[serde(default)]
    forts: Vec<String>,
    #[serde(default)]
    faibles: Vec<String>,
    #[serde(default)]
    ensemble: Vec<Vec<String>>,
    #[serde(default)]
    entreprise: bool,
    date: Option<String>,
}

#[derive(Deserialize)]
struct Sigle {
    sigle: String,
    phrases: Vec<String>,
}

#[derive(Deserialize)]
struct Nomme {
    nom: String,
    phrases: Vec<String>,
}

#[derive(Deserialize)]
struct Regles {
    types: Vec<TypeDoc>,
    cours: Vec<Sigle>,
    matieres: Vec<Nomme>,
    organismes: Vec<Nomme>,
    titres_ecartes: Vec<String>,
    mots_flous: Vec<String>,
}

fn regles() -> &'static Regles {
    static R: OnceLock<Regles> = OnceLock::new();
    R.get_or_init(|| serde_json::from_str(include_str!("../../../commun/noms-documents.json")).expect("noms-documents.json"))
}

const MOIS: [&str; 12] =
    ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const VIDES: [&str; 9] = ["de", "du", "des", "d", "la", "le", "les", "l", "et"];
/// Nombre de mots considérés comme la tête de la page.
const TETE: usize = 40;
/// Début de page où une phrase sûre (« avis d'impôt ») suffit.
const DEBUT: usize = 100;

fn utiles(m: &[String]) -> Vec<String> {
    m.iter().filter(|x| !VIDES.contains(&x.as_str())).cloned().collect()
}

fn colle(m: &[String]) -> String {
    format!(" {} ", m.join(" "))
}

fn tete(m: &[String]) -> &[String] {
    &m[..m.len().min(TETE)]
}

fn contient(texte: &str, phrase: &str) -> bool {
    texte.contains(&format!(" {phrase} "))
}

fn nombre(s: Option<&String>, min: usize, max: usize) -> Option<u32> {
    s.filter(|s| (min..=max).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_digit())).and_then(|s| s.parse().ok())
}

fn annee(s: Option<&String>) -> Option<u32> {
    nombre(s, 4, 4).filter(|a| (1990..=2100).contains(a))
}

#[derive(Clone, Copy)]
struct DateLue {
    a: u32,
    m: u32,
    j: Option<u32>,
    force: u8,
}

/// Dates du document avec leur vraisemblance (« fait le » compte plus) ; les dates de naissance sont écartées.
fn dates(m: &[String]) -> Vec<DateLue> {
    let mut out = Vec::new();
    let mut ajoute = |i: usize, a: u32, mo: u32, j: Option<u32>| {
        if !(1..=12).contains(&mo) || j.is_some_and(|j| !(1..=31).contains(&j)) {
            return;
        }
        let avant = &m[i.saturating_sub(5)..i];
        let un_de = |l: &[&str]| avant.iter().any(|x| l.contains(&x.as_str()));
        if un_de(&["ne", "nee", "naissance"]) {
            return;
        }
        let force = if un_de(&["limite", "echeance", "avant"]) {
            0
        } else if un_de(&["fait", "date", "emis", "emise", "edite", "etabli", "delivre"]) {
            3
        } else if avant.last().is_some_and(|x| x == "le") {
            2
        } else {
            1
        };
        out.push(DateLue { a, m: mo, j, force });
    };
    for i in 0..m.len() {
        let mois = MOIS.iter().position(|x| tokens(x)[0] == m[i]).map(|p| p as u32 + 1);
        if let (Some(mo), Some(a)) = (mois, annee(m.get(i + 1))) {
            let k = if i >= 1 && m[i - 1] == "er" { i.checked_sub(2) } else { i.checked_sub(1) };
            let j = nombre(k.and_then(|k| m.get(k)), 1, 2);
            ajoute(if j.is_some() { k.unwrap_or(i) } else { i }, a, mo, j);
        } else if let (Some(j), Some(mo)) = (nombre(m.get(i), 1, 2), nombre(m.get(i + 1), 1, 2)) {
            let court = nombre(m.get(i + 2), 2, 2).filter(|_| i > 0 && ["le", "date"].contains(&m[i - 1].as_str())).map(|a| 2000 + a);
            if let Some(a) = annee(m.get(i + 2)).or(court) {
                ajoute(i, a, mo, Some(j));
            }
        } else if let (Some(a), Some(mo), Some(j)) = (annee(m.get(i)), nombre(m.get(i + 1), 2, 2), nombre(m.get(i + 2), 2, 2)) {
            ajoute(i, a, mo, Some(j));
        }
    }
    out
}

fn date_selon(genre: Option<&str>, m: &[String]) -> Option<String> {
    let genre = genre?;
    let d = dates(m);
    let mut b: Option<DateLue> = None;
    for x in &d {
        if b.map(|b| x.force > b.force).unwrap_or(true) {
            b = Some(*x);
        }
    }
    let au_mois = |x: DateLue| format!("{} {}", MOIS[x.m as usize - 1], x.a);
    match genre {
        "revenus" => {
            let u = utiles(m);
            let an = u.iter().zip(u.iter().skip(1)).find(|(x, y)| *x == "revenus" && y.starts_with("20") && annee(Some(y)).is_some());
            an.map(|(_, y)| format!("revenus {y}")).or(b.map(|b| b.a.to_string()))
        }
        "annee" => b.map(|b| b.a.to_string()),
        "mois" => d.iter().find(|x| x.j.is_none()).copied().or(b).map(au_mois),
        _ => {
            if genre == "scolaire" {
                let an = m.iter().zip(m.iter().skip(1)).find(|(x, y)| {
                    x.starts_with("20") && annee(Some(x)).is_some_and(|a| annee(Some(y)) == Some(a + 1))
                });
                if let Some((x, y)) = an {
                    return Some(format!("{x}-{y}"));
                }
            }
            b.map(|b| match b.j {
                Some(j) => format!("{}-{:02}-{:02}", b.a, b.m, j),
                None => au_mois(b),
            })
        }
    }
}

/// Type reconnu (et phrase trouvée) : phrase sûre près du début, ou simple mot de l'en-tête.
fn type_dans(m: &[String], en_tete: bool) -> Option<(&'static TypeDoc, &'static str)> {
    let u = utiles(m);
    let types = &regles().types;
    if en_tete {
        let tete = colle(tete(&u));
        return types.iter().find_map(|t| t.faibles.iter().find(|p| contient(&tete, p)).map(|p| (t, p.as_str())));
    }
    let tout = colle(&u);
    if let Some(t) = types.iter().find(|t| t.ensemble.iter().any(|e| e.iter().all(|p| contient(&tout, p)))) {
        return Some((t, t.nom.as_str()));
    }
    let debut = colle(&u[..u.len().min(DEBUT)]);
    types
        .iter()
        .flat_map(|t| t.forts.iter().map(move |p| (t, p.as_str())))
        .filter_map(|(t, p)| debut.find(&format!(" {p} ")).map(|i| (i, (t, p))))
        .min_by_key(|(i, _)| *i)
        .map(|(_, x)| x)
}

/// Première entrée citée dans le texte (la plus proche du début ; à égalité, l'ordre de la liste).
fn premier(liste: impl IntoIterator<Item = &'static Nomme>, texte: &str) -> Option<&'static str> {
    let mut best: Option<(usize, &str)> = None;
    for o in liste {
        for p in &o.phrases {
            if let Some(i) = texte.find(&format!(" {p} ")) {
                if best.map(|(b, _)| i < b).unwrap_or(true) {
                    best = Some((i, &o.nom));
                }
            }
        }
    }
    best.map(|(_, n)| n)
}

/// « TD4 », « CC2 »…
fn numero_cours(m: &[String]) -> Option<String> {
    let u = utiles(m);
    for c in &regles().cours {
        for p in &c.phrases {
            let pm: Vec<&str> = p.split(' ').collect();
            for i in 0..u.len().saturating_sub(pm.len()) {
                if !pm.iter().enumerate().all(|(k, x)| u[i + k] == *x) {
                    continue;
                }
                let k = i + pm.len();
                let apres = if ["n", "no", "numero"].contains(&u[k].as_str()) { u.get(k + 1) } else { u.get(k) };
                if let Some(n) = nombre(apres, 1, 2) {
                    return Some(format!("{}{}{n}", c.sigle, if c.sigle == "Examen" { " " } else { "" }));
                }
            }
        }
    }
    None
}

/// Première ligne qui ressemble au titre d'un cours (ni université, ni matière seule, ni « TD 4 »).
fn titre_cours(texte: &str) -> Option<&str> {
    texte.lines().take(15).map(str::trim).find(|l| {
        let n = l.chars().count();
        let lettres = l.chars().filter(|c| c.is_alphabetic()).count();
        if lettres < 6 || lettres * 10 <= n * 6 || n > 60 || l.contains(['@']) || l.to_lowercase().contains("www.") || l.contains("http") {
            return false;
        }
        let lm = tokens(l);
        let u = utiles(&lm);
        let sans_numero = u.iter().skip_while(|x| x.bytes().all(|b| b.is_ascii_digit())).cloned().collect::<Vec<_>>();
        let t = colle(&sans_numero);
        let seul = |phrases: &[String]| phrases.iter().any(|p| p == t.trim());
        !(sans_numero.len() < 2
            || !l.trim_start_matches(|c: char| c.is_ascii_digit() || c.is_whitespace() || ".–-".contains(c)).starts_with(char::is_uppercase)
            || l.contains(['•', '●', '{', '}', '´', 'ˆ', '`'])
            || lm.iter().any(|x| x.len() >= 5 && x.bytes().all(|b| b.is_ascii_digit()))
            || regles().titres_ecartes.iter().any(|d| t.starts_with(&format!(" {d} ")))
            || contient(&t, "universite")
            || numero_cours(&lm).is_some()
            || regles().matieres.iter().any(|x| seul(&x.phrases))
            || regles().cours.iter().any(|x| seul(&x.phrases)))
    })
}

fn nom_cours(texte: &str, fichier: &str, m: &[String]) -> Option<String> {
    let numero = numero_cours(&tokens(fichier)).or_else(|| numero_cours(tete(m)))?;
    let matiere = premier(&regles().matieres, &colle(tete(&utiles(m))));
    let titre = titre_cours(texte).map(|t| t.trim_start_matches(|c: char| c.is_ascii_digit() || c.is_whitespace() || ".–-".contains(c)));
    if matiere.is_none() && titre.is_none() {
        return None;
    }
    Some([matiere, Some(numero.as_str()), titre].into_iter().flatten().collect::<Vec<_>>().join(" - "))
}

/// Le prénom connu cité dans le document, s'il n'y en a qu'un.
fn personne<'a>(m: &[String], personnes: &'a [String]) -> Option<&'a str> {
    let t = colle(m);
    let mut vus = personnes.iter().map(|p| p.trim()).filter(|p| {
        let pm = tokens(p);
        !pm.is_empty() && contient(&t, &pm.join(" "))
    });
    let p = vus.next()?;
    vus.next().is_none().then_some(p)
}

/// Caractères interdits par Windows retirés, longueur raisonnable.
fn nom_propre(nom: &str) -> String {
    let s: String = nom.chars().map(|c| if "\\/:*?\"<>|".contains(c) || c.is_control() { ' ' } else { c }).collect();
    let s: String = s.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(120).collect();
    s.trim_end_matches(['.', ' ']).to_string()
}

pub struct Reconnu {
    /// Nom proposé, sans extension.
    pub nom: String,
    pub theme: Option<&'static str>,
}

/// Document reconnu avec certitude d'après le texte de sa première page, sinon `None`.
pub fn reconnaitre(texte: &str, fichier: &str, personnes: &[String]) -> Option<Reconnu> {
    let m = tokens(texte);
    let fort = type_dans(&m, false);
    if fort.is_none() {
        if let Some(c) = nom_cours(texte, fichier, &m) {
            return Some(Reconnu { nom: nom_propre(&c), theme: Some("Cours - École") });
        }
    }
    let (t, _) = fort.or_else(|| type_dans(&m, true))?;
    let date = date_selon(t.date.as_deref(), &m);
    let u = utiles(&m);
    // Une lettre porte le nom de l'entreprise écrite en tête, pas celui de l'université citée plus bas.
    let organisme = if t.entreprise {
        premier(regles().organismes.iter().filter(|o| !o.nom.starts_with("Université")), &colle(tete(&u)))
    } else {
        premier(&regles().organismes, &colle(&u))
    };
    let nom = [Some(t.nom.as_str()), organisme, personne(&m, personnes), date.as_deref()]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join(" - ");
    Some(Reconnu { nom: nom_propre(&nom), theme: t.theme.as_deref() })
}

/// Type de document écrit dans le nom du fichier : (nom du type, thème, nombre de mots reconnus).
pub fn type_du_nom(fichier: &str) -> Option<(&'static str, &'static str, usize)> {
    let m = tokens(fichier);
    let (t, phrase) = type_dans(&m, false).or_else(|| type_dans(&m, true))?;
    Some((t.nom.as_str(), t.theme.as_deref()?, phrase.split(' ').count()))
}

/// Le nom actuel dit-il trop peu de choses ? (« scan_0042 », « document (3) », « certificat », « td4 »)
pub fn nom_flou(fichier: &str) -> bool {
    let r = regles();
    let connus: Vec<Vec<String>> = r.types.iter().map(|t| tokens(&t.nom)).collect();
    let mots = utiles(&tokens(fichier));
    mots.iter()
        .filter(|x| {
            x.len() >= 3
                && !x.bytes().all(|b| b.is_ascii_digit())
                && !r.mots_flous.contains(x)
                && !connus.iter().any(|t| t.contains(x))
        })
        .count()
        < 2
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    struct Cas {
        fichier: String,
        texte: String,
        #[serde(default)]
        personnes: Vec<String>,
        attendu: Option<String>,
    }

    /// Mêmes exemples que `outils/test/fichiers.test.ts`.
    #[test]
    fn exemples_partages() {
        let cas: Vec<Cas> = serde_json::from_str(include_str!("../../../commun/noms-documents.cas.json")).unwrap();
        for c in cas {
            let r = reconnaitre(&c.texte, &c.fichier, &c.personnes).map(|r| r.nom);
            assert_eq!(r, c.attendu, "{}", c.texte);
        }
    }

    #[test]
    fn noms_flous() {
        for n in ["scan_0042", "document (3)", "certificat_de_scolarite (2)", "td4_sujet", "IMG_2034", "20261103"] {
            assert!(nom_flou(n), "{n}");
        }
        for n in ["Facture_EDF_mars", "Lettre de motivation Boulanger vendeur", "recette gateau chocolat"] {
            assert!(!nom_flou(n), "{n}");
        }
    }
}
