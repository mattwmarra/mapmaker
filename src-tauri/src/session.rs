use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::State;

const RECENT_MAP_COUNT: usize = 8;

// The map as it stood after its last change, and the file it belongs to, if it has one. The map's images are already in
// the app's asset store, so the map alone is enough to bring it back.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Recovery {
    map_json: String,
    path: Option<PathBuf>,
}

// What carries over between runs of the app: unsaved work, so a crash, a reload or a closed window loses nothing, and
// the maps opened most recently, newest first.
pub struct Session {
    recovery_path: PathBuf,
    recent_path: PathBuf,
    recent: Mutex<Vec<PathBuf>>,
}

// Written beside the target first, so a crash mid-write never leaves a half-written file to recover from.
fn write_whole(path: &Path, contents: &str) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let partial = path.with_extension("partial");
    fs::write(&partial, contents)?;
    fs::rename(&partial, path)
}

impl Session {
    pub fn load(dir: &Path) -> Self {
        let recent_path = dir.join("recent-maps.json");
        // A missing or unreadable file means no map has been opened yet.
        let recent = fs::read_to_string(&recent_path)
            .ok()
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default();
        Self { recovery_path: dir.join("recovery.json"), recent_path, recent: Mutex::new(recent) }
    }

    pub fn keep(&self, recovery: &Recovery) -> io::Result<()> {
        write_whole(&self.recovery_path, &serde_json::to_string(recovery)?)
    }

    pub fn recovered(&self) -> Option<Recovery> {
        let json = fs::read_to_string(&self.recovery_path).ok()?;
        serde_json::from_str(&json).ok()
    }

    pub fn forget(&self) -> io::Result<()> {
        match fs::remove_file(&self.recovery_path) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
            _ => Ok(()),
        }
    }

    pub fn recent_maps(&self) -> Vec<PathBuf> {
        self.recent.lock().unwrap().clone()
    }

    pub fn opened(&self, path: PathBuf) -> io::Result<Vec<PathBuf>> {
        let mut recent = self.recent.lock().unwrap();
        recent.retain(|p| p != &path);
        recent.insert(0, path);
        recent.truncate(RECENT_MAP_COUNT);
        write_whole(&self.recent_path, &serde_json::to_string_pretty(&*recent)?)?;
        Ok(recent.clone())
    }

    pub fn dropped(&self, path: &Path) -> io::Result<Vec<PathBuf>> {
        let mut recent = self.recent.lock().unwrap();
        recent.retain(|p| p != path);
        write_whole(&self.recent_path, &serde_json::to_string_pretty(&*recent)?)?;
        Ok(recent.clone())
    }
}

#[tauri::command]
pub fn keep_recovery(session: State<Session>, recovery: Recovery) -> Result<(), String> {
    session.keep(&recovery).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn recovered_map(session: State<Session>) -> Option<Recovery> {
    session.recovered()
}

#[tauri::command]
pub fn forget_recovery(session: State<Session>) -> Result<(), String> {
    session.forget().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn recent_maps(session: State<Session>) -> Vec<PathBuf> {
    session.recent_maps()
}

#[tauri::command]
pub fn map_opened(session: State<Session>, path: PathBuf) -> Result<Vec<PathBuf>, String> {
    session.opened(path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn map_missing(session: State<Session>, path: PathBuf) -> Result<Vec<PathBuf>, String> {
    session.dropped(&path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn recovery(name: &str) -> Recovery {
        Recovery { map_json: format!("{{\"name\":\"{name}\"}}"), path: None }
    }

    #[test]
    fn unsaved_work_comes_back_in_a_new_session() {
        let dir = tempfile::tempdir().unwrap();
        Session::load(dir.path()).keep(&recovery("Crypt")).unwrap();

        let recovered = Session::load(dir.path()).recovered().unwrap();

        assert_eq!(recovered.map_json, "{\"name\":\"Crypt\"}");
    }

    #[test]
    fn forgetting_recovery_leaves_nothing_to_restore() {
        let dir = tempfile::tempdir().unwrap();
        let session = Session::load(dir.path());
        session.keep(&recovery("Crypt")).unwrap();

        session.forget().unwrap();

        assert!(session.recovered().is_none());
        session.forget().unwrap();
    }

    #[test]
    fn a_reopened_map_moves_to_the_front_of_the_recent_list() {
        let dir = tempfile::tempdir().unwrap();
        let session = Session::load(dir.path());
        session.opened(PathBuf::from("a.mapmaker")).unwrap();
        session.opened(PathBuf::from("b.mapmaker")).unwrap();

        session.opened(PathBuf::from("a.mapmaker")).unwrap();

        assert_eq!(Session::load(dir.path()).recent_maps(), [PathBuf::from("a.mapmaker"), PathBuf::from("b.mapmaker")]);
    }

    #[test]
    fn keeps_only_the_most_recent_maps() {
        let dir = tempfile::tempdir().unwrap();
        let session = Session::load(dir.path());

        for i in 0..10 {
            session.opened(PathBuf::from(format!("{i}.mapmaker"))).unwrap();
        }

        assert_eq!(session.recent_maps().len(), RECENT_MAP_COUNT);
        assert_eq!(session.recent_maps()[0], PathBuf::from("9.mapmaker"));
    }
}
