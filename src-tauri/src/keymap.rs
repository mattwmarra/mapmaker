use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::State;

// Only the keys the user changed, by action id, so new defaults in a later release still reach everyone else. An empty
// list leaves that action without a key.
pub struct Keymap {
    config_path: PathBuf,
    changes: Mutex<BTreeMap<String, Vec<String>>>,
}

impl Keymap {
    pub fn load(config_path: PathBuf) -> Self {
        // A missing or unreadable file means every action keeps its default keys.
        let changes = fs::read_to_string(&config_path)
            .ok()
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default();
        Self { config_path, changes: Mutex::new(changes) }
    }

    pub fn get(&self) -> BTreeMap<String, Vec<String>> {
        self.changes.lock().unwrap().clone()
    }

    pub fn replace(&self, changes: BTreeMap<String, Vec<String>>) -> io::Result<()> {
        if let Some(dir) = self.config_path.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(&self.config_path, serde_json::to_string_pretty(&changes)?)?;
        *self.changes.lock().unwrap() = changes;
        Ok(())
    }
}

#[tauri::command]
pub fn keymap(keymap: State<Keymap>) -> BTreeMap<String, Vec<String>> {
    keymap.get()
}

#[tauri::command]
pub fn save_keymap(keymap: State<Keymap>, changes: BTreeMap<String, Vec<String>>) -> Result<(), String> {
    keymap.replace(changes).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn changed_keys_load_back_in_a_new_session() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("keymap.json");
        let changes = BTreeMap::from([("history.undo".to_string(), vec!["Ctrl+KeyU".to_string()])]);
        Keymap::load(path.clone()).replace(changes).unwrap();

        assert_eq!(Keymap::load(path).get()["history.undo"], ["Ctrl+KeyU"]);
    }

    #[test]
    fn starts_with_every_default() {
        let dir = tempfile::tempdir().unwrap();

        assert!(Keymap::load(dir.path().join("keymap.json")).get().is_empty());
    }

    #[test]
    fn an_action_without_a_key_stays_without_one() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("keymap.json");
        Keymap::load(path.clone()).replace(BTreeMap::from([("view.pan".to_string(), vec![])])).unwrap();

        assert!(Keymap::load(path).get()["view.pan"].is_empty());
    }
}
