//! Couche Tauri de Rayan's Macros : trouve Python, installe les bibliothèques, lance chaque macro sans
//! fenêtre noire, envoie Pause / Reprendre / Arrêter sur son entrée standard et renvoie ce qu'elle affiche
//! à l'interface (événements `macro-ligne` et `macro-fin`).
//!
//! Les scripts sont embarqués dans l'exe et recopiés dans `%APPDATA%\fr.rayan.macros\scripts`
//! (ou `MACROS_DATA_DIR\scripts`), qui reçoit aussi les captures de diagnostic des macros.

mod scripts;

use scripts::{
    code_verification, installer_scripts, ligne_propre, paquets_manquants, reglage_valide, script_de, BIBLIOTHEQUES,
    COMMANDES,
};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

/// CREATE_NO_WINDOW : Python tourne sans fenêtre de console.
#[cfg(windows)]
const SANS_FENETRE: u32 = 0x0800_0000;

struct EnCours {
    child: Arc<Mutex<Child>>,
    stdin: Option<ChildStdin>,
}

#[derive(Default)]
struct Etat {
    /// Commande qui lance Python (`python` ou `py -3`), trouvée par `verifier_python`.
    python: Mutex<Option<Vec<String>>>,
    en_cours: Mutex<HashMap<String, EnCours>>,
}

#[derive(Clone, serde::Serialize)]
struct Ligne {
    id: String,
    ligne: String,
    erreur: bool,
}

#[derive(Clone, serde::Serialize)]
struct Fin {
    id: String,
    code: Option<i32>,
}

#[derive(serde::Serialize)]
struct InfoPython {
    trouve: bool,
    version: Option<String>,
    commande: Option<String>,
    manquants: Vec<String>,
    dossier: String,
}

fn commande(prog: &[String]) -> Command {
    let mut c = Command::new(&prog[0]);
    c.args(&prog[1..]);
    #[cfg(windows)]
    c.creation_flags(SANS_FENETRE);
    c
}

fn dossier_scripts(app: &AppHandle) -> Result<PathBuf, String> {
    let base = match std::env::var("MACROS_DATA_DIR") {
        Ok(d) if !d.is_empty() => PathBuf::from(d),
        _ => app.path().app_data_dir().map_err(|e| format!("Dossier de données introuvable : {e}"))?,
    };
    Ok(base.join("scripts"))
}

#[tauri::command]
async fn verifier_python(app: AppHandle, etat: State<'_, Etat>) -> Result<InfoPython, String> {
    let dossier = dossier_scripts(&app)?;
    installer_scripts(&dossier)?;
    let dossier_txt = dossier.display().to_string();
    let candidats: [&[&str]; 2] = [&["python"], &["py", "-3"]];
    for cand in candidats {
        let prog: Vec<String> = cand.iter().map(|s| s.to_string()).collect();
        let mut c = commande(&prog);
        c.arg("-c").arg(code_verification()).stdin(Stdio::null());
        let Ok(sortie) = c.output() else { continue };
        if !sortie.status.success() {
            continue;
        }
        let texte = String::from_utf8_lossy(&sortie.stdout);
        let Some(json) = texte.lines().rev().find_map(|l| serde_json::from_str::<serde_json::Value>(l).ok()) else {
            continue;
        };
        let modules: Vec<String> = json["manquants"]
            .as_array()
            .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
            .unwrap_or_default();
        *etat.python.lock().unwrap() = Some(prog.clone());
        return Ok(InfoPython {
            trouve: true,
            version: json["version"].as_str().map(String::from),
            commande: Some(prog.join(" ")),
            manquants: paquets_manquants(&modules),
            dossier: dossier_txt,
        });
    }
    *etat.python.lock().unwrap() = None;
    Ok(InfoPython { trouve: false, version: None, commande: None, manquants: vec![], dossier: dossier_txt })
}

fn python(etat: &Etat) -> Result<Vec<String>, String> {
    etat.python
        .lock()
        .unwrap()
        .clone()
        .ok_or_else(|| "Python est introuvable : installe-le puis clique sur « Vérifier ».".to_string())
}

/// Lit la sortie de Python ligne par ligne et l'envoie à l'interface.
fn lecteur<R: Read + Send + 'static>(app: AppHandle, id: String, flux: R, erreur: bool) -> thread::JoinHandle<()> {
    thread::spawn(move || {
        let mut r = BufReader::new(flux);
        let mut buf = Vec::new();
        loop {
            buf.clear();
            match r.read_until(b'\n', &mut buf) {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    let ligne = ligne_propre(&buf);
                    if !ligne.is_empty() {
                        let _ = app.emit("macro-ligne", Ligne { id: id.clone(), ligne, erreur });
                    }
                }
            }
        }
    })
}

fn demarrer(app: &AppHandle, etat: &Etat, id: String, mut c: Command) -> Result<(), String> {
    let mut en_cours = etat.en_cours.lock().unwrap();
    if en_cours.contains_key(&id) {
        return Err("Elle tourne déjà.".into());
    }
    c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = c.spawn().map_err(|e| format!("Lancement de Python impossible : {e}"))?;
    let stdin = child.stdin.take();
    let mut lecteurs = Vec::new();
    if let Some(o) = child.stdout.take() {
        lecteurs.push(lecteur(app.clone(), id.clone(), o, false));
    }
    if let Some(e) = child.stderr.take() {
        lecteurs.push(lecteur(app.clone(), id.clone(), e, true));
    }
    let child = Arc::new(Mutex::new(child));
    en_cours.insert(id.clone(), EnCours { child: child.clone(), stdin });
    drop(en_cours);

    // Surveille la fin du programme, puis prévient l'interface (après les dernières lignes).
    let app = app.clone();
    thread::spawn(move || {
        let code = loop {
            thread::sleep(Duration::from_millis(150));
            match child.lock().unwrap().try_wait() {
                Ok(Some(s)) => break s.code(),
                Ok(None) => continue,
                Err(_) => break None,
            }
        };
        for l in lecteurs {
            let _ = l.join();
        }
        app.state::<Etat>().en_cours.lock().unwrap().remove(&id);
        let _ = app.emit("macro-fin", Fin { id, code });
    });
    Ok(())
}

#[tauri::command]
async fn lancer(
    app: AppHandle,
    etat: State<'_, Etat>,
    id: String,
    reglages: HashMap<String, String>,
) -> Result<(), String> {
    let fichier = script_de(&id).ok_or("Macro inconnue.")?;
    let prog = python(&etat)?;
    let dossier = dossier_scripts(&app)?;
    installer_scripts(&dossier)?;
    let mut c = commande(&prog);
    c.arg("-u")
        .arg(fichier)
        .current_dir(&dossier)
        .env("RAYANS_MACROS", "1")
        .env("PYTHONIOENCODING", "utf-8")
        .env("PYTHONUNBUFFERED", "1");
    for (nom, valeur) in reglages {
        if reglage_valide(&nom, &valeur) {
            c.env(format!("MACRO_{nom}"), valeur);
        }
    }
    demarrer(&app, &etat, id, c)
}

#[tauri::command]
async fn installer_bibliotheques(app: AppHandle, etat: State<'_, Etat>) -> Result<(), String> {
    let prog = python(&etat)?;
    let mut c = commande(&prog);
    c.args(["-m", "pip", "install", "--upgrade", "--disable-pip-version-check"])
        .args(BIBLIOTHEQUES.iter().map(|(p, _)| *p))
        .env("PYTHONIOENCODING", "utf-8");
    demarrer(&app, &etat, "installation".into(), c)
}

fn envoyer_a(etat: &Etat, id: &str, cmd: &str) -> bool {
    let mut en_cours = etat.en_cours.lock().unwrap();
    let Some(p) = en_cours.get_mut(id) else { return false };
    let Some(stdin) = p.stdin.as_mut() else { return false };
    stdin.write_all(format!("{cmd}\n").as_bytes()).and_then(|_| stdin.flush()).is_ok()
}

#[tauri::command]
async fn envoyer(etat: State<'_, Etat>, id: String, cmd: String) -> Result<(), String> {
    if !COMMANDES.contains(&cmd.as_str()) {
        return Err("Commande inconnue.".into());
    }
    if envoyer_a(&etat, &id, &cmd) {
        Ok(())
    } else {
        Err("La macro ne tourne pas.".into())
    }
}

/// Relâche le clic gauche, au cas où une macro arrêtée de force le tenait enfoncé.
fn relacher_souris(prog: &[String]) {
    let mut c = commande(prog);
    c.args(["-c", "import pydirectinput; pydirectinput.mouseUp()"]).stdin(Stdio::null());
    let _ = c.output();
}

/// Arrêt propre (la macro relâche le clic elle-même), puis arrêt forcé au bout de `delai`.
fn arreter_proprement(etat: &Etat, id: &str, delai: Duration) {
    let child = match etat.en_cours.lock().unwrap().get(id) {
        Some(p) => p.child.clone(),
        None => return,
    };
    envoyer_a(etat, id, "quitter");
    let debut = Instant::now();
    while debut.elapsed() < delai {
        if matches!(child.lock().unwrap().try_wait(), Ok(Some(_))) {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
    let _ = child.lock().unwrap().kill();
    if id != "installation" {
        if let Ok(prog) = python(etat) {
            relacher_souris(&prog);
        }
    }
}

#[tauri::command]
async fn arreter(etat: State<'_, Etat>, id: String) -> Result<(), String> {
    arreter_proprement(&etat, &id, Duration::from_secs(4));
    Ok(())
}

#[tauri::command]
async fn ouvrir_dossier(app: AppHandle) -> Result<(), String> {
    let dossier = dossier_scripts(&app)?;
    installer_scripts(&dossier)?;
    Command::new("explorer").arg(&dossier).spawn().map_err(|e| format!("Ouverture du dossier impossible : {e}"))?;
    Ok(())
}

/// Test de lancement (CI) : si `MACROS_SMOKE_FILE` est défini, l'interface appelle cette commande une fois
/// chargée ; on écrit son résumé dans ce fichier puis on ferme l'application. Sinon, ne fait rien.
#[tauri::command]
fn smoke_ready(app: AppHandle, summary: String) -> Result<bool, String> {
    let Some(path) = std::env::var_os("MACROS_SMOKE_FILE").filter(|p| !p.is_empty()) else {
        return Ok(false);
    };
    std::fs::write(&path, summary).map_err(|e| format!("Écriture du résumé de test impossible : {e}"))?;
    let handle = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(300));
        handle.exit(0);
    });
    Ok(true)
}

/// À la fermeture de l'app : chaque macro encore lancée est arrêtée (et le clic relâché).
fn tout_arreter(app: &AppHandle) {
    let etat = app.state::<Etat>();
    let ids: Vec<String> = etat.en_cours.lock().unwrap().keys().cloned().collect();
    for id in ids {
        arreter_proprement(&etat, &id, Duration::from_millis(1500));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .manage(Etat::default())
        .invoke_handler(tauri::generate_handler![
            verifier_python,
            lancer,
            installer_bibliotheques,
            envoyer,
            arreter,
            ouvrir_dossier,
            smoke_ready
        ])
        .build(tauri::generate_context!())
        .expect("erreur au démarrage de Rayan's Macros")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                tout_arreter(app);
            }
        });
}
