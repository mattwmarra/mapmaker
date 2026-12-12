use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use zip::result::ZipResult;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

const MAP_ENTRY: &str = "map.json";

// Written to a sibling file first so a crash mid-save never leaves a truncated map behind.
fn write_map(path: &Path, map_json: &str) -> ZipResult<()> {
    let partial = path.with_extension("mapmaker.partial");
    let mut zip = ZipWriter::new(File::create(&partial)?);
    zip.start_file(MAP_ENTRY, SimpleFileOptions::default())?;
    zip.write_all(map_json.as_bytes())?;
    zip.finish()?;
    fs::rename(&partial, path)?;
    Ok(())
}

fn read_map(path: &Path) -> ZipResult<String> {
    let mut archive = ZipArchive::new(File::open(path)?)?;
    let mut map_json = String::new();
    archive.by_name(MAP_ENTRY)?.read_to_string(&mut map_json)?;
    Ok(map_json)
}

#[tauri::command]
pub fn save_map(path: PathBuf, map_json: String) -> Result<(), String> {
    write_map(&path, &map_json).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn load_map(path: PathBuf) -> Result<String, String> {
    read_map(&path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_back_what_it_wrote() {
        let path = std::env::temp_dir().join("mapmaker-roundtrip-test.mapmaker");
        let map_json = r#"{"version":1,"name":"Crypt"}"#;

        write_map(&path, map_json).unwrap();
        let loaded = read_map(&path).unwrap();
        fs::remove_file(&path).unwrap();

        assert_eq!(loaded, map_json);
    }

    #[test]
    fn fails_on_a_file_that_is_not_a_map() {
        let path = std::env::temp_dir().join("mapmaker-not-a-map-test.mapmaker");
        fs::write(&path, "plain text").unwrap();

        let result = read_map(&path);
        fs::remove_file(&path).unwrap();

        assert!(result.is_err());
    }
}
