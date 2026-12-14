use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AssetSort {
    #[default]
    Name,
    Recent,
}

// The assets picked most recently for each kind of art, newest first, and how the browser sorts.
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Recent {
    #[serde(default)]
    sort: AssetSort,
    #[serde(default)]
    kinds: BTreeMap<String, Vec<PathBuf>>,
}

// Kept for the app rather than a map, like asset groups, so the assets in use carry over from map to map.
pub struct RecentAssets {
    config_path: PathBuf,
    recent: Mutex<Recent>,
}

impl RecentAssets {
    pub fn load(config_path: PathBuf) -> Self {
        // A missing or unreadable file means nothing has been picked yet.
        let recent = fs::read_to_string(&config_path)
            .ok()
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default();
        Self { config_path, recent: Mutex::new(recent) }
    }

    pub fn get(&self) -> Recent {
        self.recent.lock().unwrap().clone()
    }

    pub fn replace(&self, recent: Recent) -> io::Result<()> {
        if let Some(dir) = self.config_path.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(&self.config_path, serde_json::to_string_pretty(&recent)?)?;
        *self.recent.lock().unwrap() = recent;
        Ok(())
    }
}

#[tauri::command]
pub fn recent_assets(recent: State<RecentAssets>) -> Recent {
    recent.get()
}

#[tauri::command]
pub fn save_recent_assets(store: State<RecentAssets>, recent: Recent) -> Result<(), String> {
    store.replace(recent).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recent_assets_and_the_sort_load_back_in_a_new_session() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("recent.json");
        let recent = Recent {
            sort: AssetSort::Recent,
            kinds: BTreeMap::from([("objects".to_string(), vec![PathBuf::from("C:/assets/oak.png")])]),
        };
        RecentAssets::load(path.clone()).replace(recent).unwrap();

        let loaded = RecentAssets::load(path).get();
        assert!(matches!(loaded.sort, AssetSort::Recent));
        assert_eq!(loaded.kinds["objects"], [PathBuf::from("C:/assets/oak.png")]);
    }

    #[test]
    fn starts_sorted_by_name_with_nothing_recent() {
        let dir = tempfile::tempdir().unwrap();

        let recent = RecentAssets::load(dir.path().join("recent.json")).get();

        assert!(matches!(recent.sort, AssetSort::Name));
        assert!(recent.kinds.is_empty());
    }
}
