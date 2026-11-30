//! Scripts Python embarqués et petites règles sans dépendance à Tauri (testées par tests/scripts.rs, qui
//! n'embarque pas Tauri : un exe de test lié à Tauri ne démarre pas sous Windows sans manifeste).

use std::fs;
use std::path::Path;

/// Les macros, copiées à côté des données de l'app au démarrage (toujours la version livrée avec l'app).
pub const SCRIPTS: [(&str, &str); 4] = [
    ("commun.py", include_str!("../../python/commun.py")),
    ("peche.py", include_str!("../../python/peche.py")),
    ("cercles.py", include_str!("../../python/cercles.py")),
    ("calibrer.py", include_str!("../../python/calibrer.py")),
];

/// Paquets pip nécessaires, et le nom sous lequel Python les importe.
pub const BIBLIOTHEQUES: [(&str, &str); 6] = [
    ("mss", "mss"),
    ("numpy", "numpy"),
    ("pydirectinput", "pydirectinput"),
    ("pynput", "pynput"),
    ("opencv-python", "cv2"),
    ("pillow", "PIL"),
];

/// Commandes que la macro comprend sur son entrée standard (voir `ecouter_application` dans commun.py).
pub const COMMANDES: [&str; 3] = ["pause", "reprendre", "quitter"];

pub fn script_de(id: &str) -> Option<&'static str> {
    match id {
        "peche" => Some("peche.py"),
        "cercles" => Some("cercles.py"),
        "calibrer" => Some("calibrer.py"),
        _ => None,
    }
}

/// Un réglage devient la variable MACRO_<NOM> : nom en majuscules, valeur numérique courte.
pub fn reglage_valide(nom: &str, valeur: &str) -> bool {
    !nom.is_empty()
        && nom.len() <= 40
        && nom.chars().all(|c| c.is_ascii_uppercase() || c == '_')
        && !valeur.is_empty()
        && valeur.len() <= 20
        && valeur.chars().all(|c| c.is_ascii_digit() || c == '.' || c == '-')
}

/// Écrit les scripts dans `dir` quand ils manquent ou diffèrent de la version livrée.
pub fn installer_scripts(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("Impossible de créer {} : {e}", dir.display()))?;
    for (nom, contenu) in SCRIPTS {
        let f = dir.join(nom);
        if fs::read_to_string(&f).ok().as_deref() != Some(contenu) {
            fs::write(&f, contenu).map_err(|e| format!("Écriture de {} impossible : {e}", f.display()))?;
        }
    }
    Ok(())
}

/// Code Python qui affiche la version et les modules manquants, en JSON.
pub fn code_verification() -> String {
    let modules: Vec<String> = BIBLIOTHEQUES.iter().map(|(_, m)| format!("'{m}'")).collect();
    format!(
        "import json,sys,importlib.util\nm=[n for n in [{}] if importlib.util.find_spec(n) is None]\nprint(json.dumps({{'version':sys.version.split()[0],'manquants':m}}))",
        modules.join(",")
    )
}

/// Noms pip des modules manquants (dans l'ordre de BIBLIOTHEQUES).
pub fn paquets_manquants(modules: &[String]) -> Vec<String> {
    BIBLIOTHEQUES
        .iter()
        .filter(|(_, m)| modules.iter().any(|x| x == m))
        .map(|(p, _)| p.to_string())
        .collect()
}

/// Ligne lue sur la sortie de Python : texte UTF-8 (caractères invalides remplacés), sans fin de ligne.
pub fn ligne_propre(octets: &[u8]) -> String {
    String::from_utf8_lossy(octets).trim_end_matches(['\r', '\n']).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scripts_connus() {
        assert_eq!(script_de("peche"), Some("peche.py"));
        assert_eq!(script_de("cercles"), Some("cercles.py"));
        assert_eq!(script_de("../commun"), None);
        for (nom, _) in SCRIPTS {
            assert!(nom.ends_with(".py"));
        }
        // Chaque macro lancée existe bien dans les scripts embarqués.
        for id in ["peche", "cercles", "calibrer"] {
            let f = script_de(id).unwrap();
            assert!(SCRIPTS.iter().any(|(n, _)| *n == f));
        }
    }

    #[test]
    fn reglages() {
        assert!(reglage_valide("ANTICIPATION", "0.06"));
        assert!(reglage_valide("CONTACT", "-3"));
        assert!(!reglage_valide("anticipation", "1"));
        assert!(!reglage_valide("PATH", "C:\\x"));
        assert!(!reglage_valide("CONTACT", "1; rm"));
        assert!(!reglage_valide("", "1"));
    }

    #[test]
    fn verification_et_paquets() {
        let code = code_verification();
        assert!(code.contains("'cv2'") && code.contains("'PIL'"));
        let p = paquets_manquants(&["cv2".into(), "PIL".into()]);
        assert_eq!(p, vec!["opencv-python".to_string(), "pillow".to_string()]);
        assert_eq!(ligne_propre(b"Lancer n\xc2\xb01\r\n"), "Lancer n°1");
    }

    #[test]
    fn ecriture_des_scripts() {
        let dir = std::env::temp_dir().join(format!("macros-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        installer_scripts(&dir).unwrap();
        fs::write(dir.join("peche.py"), "ancien").unwrap();
        installer_scripts(&dir).unwrap();
        assert_eq!(fs::read_to_string(dir.join("peche.py")).unwrap(), SCRIPTS[1].1);
        assert!(dir.join("commun.py").exists());
        fs::remove_dir_all(&dir).unwrap();
    }
}
