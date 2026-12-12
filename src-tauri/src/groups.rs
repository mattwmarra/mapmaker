use std::fs;
use std::io;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupMember {
    path: PathBuf,
    weight: f32,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetGroup {
    id: String,
    name: String,
    // Groups saved before sub-groups existed have no parent.
    #[serde(default)]
    parent_id: Option<String>,
    members: Vec<GroupMember>,
}

// Groups belong to the app rather than a map, so a list of favorite trees carries over to every map.
pub struct AssetGroups {
    config_path: PathBuf,
    groups: Mutex<Vec<AssetGroup>>,
}

impl AssetGroups {
    pub fn load(config_path: PathBuf) -> Self {
        // A missing or unreadable file means no groups have been made yet.
        let groups = fs::read_to_string(&config_path)
            .ok()
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default();
        Self { config_path, groups: Mutex::new(groups) }
    }

    pub fn list(&self) -> Vec<AssetGroup> {
        self.groups.lock().unwrap().clone()
    }

    pub fn replace(&self, groups: Vec<AssetGroup>) -> io::Result<()> {
        if let Some(dir) = self.config_path.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(&self.config_path, serde_json::to_string_pretty(&groups)?)?;
        *self.groups.lock().unwrap() = groups;
        Ok(())
    }
}

#[tauri::command]
pub fn asset_groups(groups: State<AssetGroups>) -> Vec<AssetGroup> {
    groups.list()
}

#[tauri::command]
pub fn save_asset_groups(store: State<AssetGroups>, groups: Vec<AssetGroup>) -> Result<(), String> {
    store.replace(groups).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saved_groups_load_back_in_a_new_session() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("groups.json");
        let trees = AssetGroup {
            id: "trees".into(),
            name: "Favorite trees".into(),
            parent_id: None,
            members: vec![GroupMember { path: "C:/assets/oak.png".into(), weight: 2.0 }],
        };
        AssetGroups::load(path.clone()).replace(vec![trees]).unwrap();

        let loaded = AssetGroups::load(path).list();
        assert_eq!(loaded.len(), 1);
        assert_eq!(loaded[0].name, "Favorite trees");
        assert_eq!(loaded[0].members[0].weight, 2.0);
    }

    #[test]
    fn starts_empty_without_a_file() {
        let dir = tempfile::tempdir().unwrap();
        assert!(AssetGroups::load(dir.path().join("groups.json")).list().is_empty());
    }

    #[test]
    fn loads_groups_saved_before_sub_groups_as_top_level_groups() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("groups.json");
        fs::write(&path, r#"[{"id":"trees","name":"Trees","members":[]}]"#).unwrap();

        let loaded = AssetGroups::load(path).list();

        assert_eq!(loaded[0].parent_id, None);
    }
}
