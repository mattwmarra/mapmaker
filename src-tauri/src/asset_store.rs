use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use tauri::State;

use crate::library::{IMAGE_EXTENSIONS, Library, is_image};
use crate::pack::{Packs, read_asset};

// Assets are stored under the hash of their bytes, so a key always means the same image no matter where it came from.
pub struct AssetStore {
    dir: PathBuf,
}

pub fn is_asset_key(key: &str) -> bool {
    match key.split_once('.') {
        Some((hash, ext)) => hash.len() == 64 && hash.chars().all(|c| c.is_ascii_hexdigit()) && IMAGE_EXTENSIONS.contains(&ext),
        None => false,
    }
}

impl AssetStore {
    pub fn new(dir: PathBuf) -> Self {
        Self { dir }
    }

    pub fn import(&self, source: &Path, bytes: &[u8]) -> io::Result<String> {
        let ext = source.extension().unwrap_or_default().to_string_lossy().to_ascii_lowercase();
        let ext = if ext == "jpeg" { "jpg".to_string() } else { ext };
        let key = format!("{}.{ext}", blake3::hash(bytes).to_hex());
        self.write(&key, bytes)?;
        Ok(key)
    }

    pub fn read(&self, key: &str) -> io::Result<Vec<u8>> {
        fs::read(self.path(key)?)
    }

    pub fn write(&self, key: &str, bytes: &[u8]) -> io::Result<()> {
        let path = self.path(key)?;
        if path.exists() {
            return Ok(());
        }
        fs::create_dir_all(&self.dir)?;
        fs::write(path, bytes)
    }

    fn path(&self, key: &str) -> io::Result<PathBuf> {
        if !is_asset_key(key) {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("invalid asset key {key}")));
        }
        Ok(self.dir.join(key))
    }
}

#[tauri::command(async)]
pub fn import_asset(
    library: State<Library>,
    packs: State<Packs>,
    store: State<AssetStore>,
    path: PathBuf,
) -> Result<String, String> {
    if !is_image(&path) || !library.contains(&path) {
        return Err(format!("{} is not an image in a library folder", path.display()));
    }
    let bytes = read_asset(&packs, &path).map_err(|e| e.to_string())?;
    store.import(&path, &bytes).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identical_images_share_one_key() {
        let dir = tempfile::tempdir().unwrap();
        let store = AssetStore::new(dir.path().join("store"));

        let first = store.import(Path::new("a.png"), b"same bytes").unwrap();
        let second = store.import(Path::new("b.PNG"), b"same bytes").unwrap();

        assert_eq!(first, second);
        assert_eq!(store.read(&first).unwrap(), b"same bytes");
    }

    #[test]
    fn rejects_keys_that_could_escape_the_store() {
        let dir = tempfile::tempdir().unwrap();
        let store = AssetStore::new(dir.path().to_path_buf());

        assert!(store.read("../library.json").is_err());
        assert!(store.write("x.png", b"").is_err());
    }
}
