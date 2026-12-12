use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use tauri::State;
use zip::result::ZipResult;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::asset_store::{AssetStore, is_asset_key};

const MAP_ENTRY: &str = "map.json";
const ASSETS_DIR: &str = "assets/";

// Written to a sibling file first so a crash mid-save never leaves a truncated map behind.
fn write_map(path: &Path, map_json: &str, assets: &[String], store: &AssetStore) -> ZipResult<()> {
    let partial = path.with_extension("mapmaker.partial");
    let mut zip = ZipWriter::new(File::create(&partial)?);
    zip.start_file(MAP_ENTRY, SimpleFileOptions::default())?;
    zip.write_all(map_json.as_bytes())?;
    // Images are already compressed, so deflating them again only costs time.
    let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    for key in assets {
        zip.start_file(format!("{ASSETS_DIR}{key}"), stored)?;
        zip.write_all(&store.read(key)?)?;
    }
    zip.finish()?;
    fs::rename(&partial, path)?;
    Ok(())
}

fn read_map(path: &Path, store: &AssetStore) -> ZipResult<String> {
    let mut archive = ZipArchive::new(File::open(path)?)?;
    let mut map_json = String::new();
    archive.by_name(MAP_ENTRY)?.read_to_string(&mut map_json)?;
    for index in 0..archive.len() {
        let mut entry = archive.by_index(index)?;
        let Some(key) = entry.name()?.strip_prefix(ASSETS_DIR).map(str::to_owned) else {
            continue;
        };
        if !is_asset_key(&key) {
            continue;
        }
        let mut bytes = Vec::new();
        entry.read_to_end(&mut bytes)?;
        store.write(&key, &bytes)?;
    }
    Ok(map_json)
}

#[tauri::command]
pub fn save_map(store: State<AssetStore>, path: PathBuf, map_json: String, assets: Vec<String>) -> Result<(), String> {
    write_map(&path, &map_json, &assets, &store).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn load_map(store: State<AssetStore>, path: PathBuf) -> Result<String, String> {
    read_map(&path, &store).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn carries_used_assets_to_another_machine() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("tree.png"), b"tree pixels").unwrap();
        let home = AssetStore::new(dir.path().join("home-store"));
        let key = home.import(&dir.path().join("tree.png")).unwrap();
        let map_path = dir.path().join("forest.mapmaker");
        let map_json = r#"{"version":1,"name":"Forest"}"#;

        write_map(&map_path, map_json, std::slice::from_ref(&key), &home).unwrap();
        let elsewhere = AssetStore::new(dir.path().join("other-store"));
        let loaded = read_map(&map_path, &elsewhere).unwrap();

        assert_eq!(loaded, map_json);
        assert_eq!(elsewhere.read(&key).unwrap(), b"tree pixels");
    }

    #[test]
    fn fails_on_a_file_that_is_not_a_map() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("notes.mapmaker");
        fs::write(&path, "plain text").unwrap();

        assert!(read_map(&path, &AssetStore::new(dir.path().join("store"))).is_err());
    }
}
