use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::State;
use walkdir::WalkDir;

use crate::pack::{OBJECTS_DIR, PATTERNS_DIR, PORTALS_DIR, PackTags, Packs, WALLS_DIR, is_pack, split_pack_path};

pub const IMAGE_EXTENSIONS: [&str; 4] = ["png", "webp", "jpg", "jpeg"];

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub path: PathBuf,
    pub pixels_per_cell: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryAsset {
    path: PathBuf,
    name: String,
    folder: String,
}

// What the asset is used for: objects are placed as stamps, patterns tile across floors, walls repeat along a
// structure's walls and doors and windows sit in them.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AssetKind {
    Objects,
    Patterns,
    Walls,
    Doors,
    Windows,
}

impl AssetKind {
    fn pack_dir(self) -> &'static str {
        match self {
            AssetKind::Objects => OBJECTS_DIR,
            AssetKind::Patterns => PATTERNS_DIR,
            AssetKind::Walls => WALLS_DIR,
            AssetKind::Doors | AssetKind::Windows => PORTALS_DIR,
        }
    }

    // Packs keep doors and windows together under portals, told apart only by their folder or file names.
    fn includes(self, relative: &str) -> bool {
        let window = relative.to_lowercase().contains("window");
        match self {
            AssetKind::Doors => !window,
            AssetKind::Windows => window,
            _ => true,
        }
    }
}

pub struct Library {
    config_path: PathBuf,
    sources: Mutex<Vec<Source>>,
}

impl Library {
    pub fn load(config_path: PathBuf) -> Self {
        // A missing or unreadable config means the user has not added any folders yet.
        let sources = fs::read_to_string(&config_path)
            .ok()
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default();
        Self { config_path, sources: Mutex::new(sources) }
    }

    pub fn sources(&self) -> Vec<Source> {
        self.sources.lock().unwrap().clone()
    }

    pub fn add(&self, path: &Path, pixels_per_cell: u32) -> io::Result<Vec<Source>> {
        let path = dunce::canonicalize(path)?;
        let mut sources = self.sources.lock().unwrap();
        match sources.iter_mut().find(|s| s.path == path) {
            Some(source) => source.pixels_per_cell = pixels_per_cell,
            None => sources.push(Source { path, pixels_per_cell }),
        }
        self.save(&sources)?;
        Ok(sources.clone())
    }

    pub fn remove(&self, path: &Path) -> io::Result<Vec<Source>> {
        let mut sources = self.sources.lock().unwrap();
        sources.retain(|s| s.path != path);
        self.save(&sources)?;
        Ok(sources.clone())
    }

    // Canonicalizing first stops `..` segments from escaping a library folder. An asset in a pack is checked by the
    // pack's own path, since the asset is not a file of its own.
    pub fn contains(&self, path: &Path) -> bool {
        let path = match split_pack_path(path) {
            Some((pack, inner)) => dunce::canonicalize(pack).map(|pack| pack.join(inner)),
            None => dunce::canonicalize(path),
        };
        let Ok(path) = path else {
            return false;
        };
        self.sources.lock().unwrap().iter().any(|s| path.starts_with(&s.path))
    }

    fn save(&self, sources: &[Source]) -> io::Result<()> {
        if let Some(dir) = self.config_path.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(&self.config_path, serde_json::to_string_pretty(sources)?)
    }
}

pub fn is_image(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| IMAGE_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()))
}

fn scan(root: &Path) -> Vec<LibraryAsset> {
    WalkDir::new(root)
        .sort_by_file_name()
        .into_iter()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_file() && is_image(entry.path()))
        .map(|entry| {
            let path = entry.path();
            let folder = path
                .parent()
                .and_then(|parent| parent.strip_prefix(root).ok())
                .map(|relative| relative.to_string_lossy().replace('\\', "/"))
                .unwrap_or_default();
            let name = path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            LibraryAsset { path: path.to_path_buf(), name, folder }
        })
        .collect()
}

// Folders inside a pack are shown from the objects or patterns folder down, as DungeonDraft shows them.
fn scan_pack(packs: &Packs, path: &Path, kind: AssetKind) -> std::io::Result<Vec<LibraryAsset>> {
    let pack = packs.get(path)?;
    let dir = kind.pack_dir();
    let assets = pack
        .images(dir)
        .into_iter()
        .filter(|inner| kind.includes(&inner[dir.len()..]))
        .map(|inner| {
            let relative = &inner[dir.len()..];
            let (folder, file) = relative.rsplit_once('/').unwrap_or(("", relative));
            let name = file.rsplit_once('.').map_or(file, |(stem, _)| stem).to_string();
            LibraryAsset { path: path.join(inner), name, folder: folder.to_string() }
        })
        .collect();
    Ok(assets)
}

#[tauri::command]
pub fn library_sources(library: State<Library>) -> Vec<Source> {
    library.sources()
}

#[tauri::command]
pub fn add_library_source(
    library: State<Library>,
    packs: State<Packs>,
    path: PathBuf,
    pixels_per_cell: u32,
) -> Result<Vec<Source>, String> {
    // Opening a pack up front turns away a file that only has the extension.
    if is_pack(&path) {
        packs.get(&path).map_err(|e| e.to_string())?;
    }
    library.add(&path, pixels_per_cell).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn remove_library_source(library: State<Library>, path: PathBuf) -> Result<Vec<Source>, String> {
    library.remove(&path).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn scan_library_source(
    library: State<'_, Library>,
    packs: State<'_, Packs>,
    path: PathBuf,
    kind: AssetKind,
) -> Result<Vec<LibraryAsset>, String> {
    if !library.sources().iter().any(|s| s.path == path) {
        return Err(format!("{} is not a library folder", path.display()));
    }
    let packs = packs.inner().clone();
    // A plain folder has no set layout, so any of its images can be used either way.
    tauri::async_runtime::spawn_blocking(move || if is_pack(&path) { scan_pack(&packs, &path, kind) } else { Ok(scan(&path)) })
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn pack_tags(library: State<'_, Library>, packs: State<'_, Packs>, path: PathBuf) -> Result<PackTags, String> {
    if !is_pack(&path) || !library.sources().iter().any(|s| s.path == path) {
        return Err(format!("{} is not a pack in the library", path.display()));
    }
    let packs = packs.inner().clone();
    tauri::async_runtime::spawn_blocking(move || packs.get(&path)?.tags())
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn library_in(dir: &Path) -> Library {
        Library::load(dir.join("library.json"))
    }

    #[test]
    fn finds_images_in_nested_folders_and_skips_other_files() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir_all(root.path().join("Clutter/Paper")).unwrap();
        fs::write(root.path().join("Clutter/Paper/Ledger_1x1.png"), b"").unwrap();
        fs::write(root.path().join("Barrel.WEBP"), b"").unwrap();
        fs::write(root.path().join("readme.txt"), b"").unwrap();

        let assets = scan(root.path());

        let found: Vec<_> = assets.iter().map(|a| (a.folder.as_str(), a.name.as_str())).collect();
        assert_eq!(found, [("", "Barrel"), ("Clutter/Paper", "Ledger_1x1")]);
    }

    #[test]
    fn remembers_sources_across_restarts() {
        let config = tempfile::tempdir().unwrap();
        let folder = tempfile::tempdir().unwrap();

        library_in(config.path()).add(folder.path(), 200).unwrap();
        let sources = library_in(config.path()).sources();

        assert_eq!(sources.len(), 1);
        assert_eq!(sources[0].pixels_per_cell, 200);
    }

    #[test]
    fn updates_an_existing_source_without_reordering() {
        let config = tempfile::tempdir().unwrap();
        let first = tempfile::tempdir().unwrap();
        let second = tempfile::tempdir().unwrap();
        let library = library_in(config.path());
        library.add(first.path(), 256).unwrap();
        library.add(second.path(), 256).unwrap();

        let sources = library.add(first.path(), 200).unwrap();

        assert_eq!(sources.len(), 2);
        assert_eq!(sources[0].pixels_per_cell, 200);
    }

    #[test]
    fn lists_a_packs_objects_by_their_folder_under_objects() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Props.dungeondraft_pack");
        crate::pack::tests::write_pack(
            &path,
            &[("textures/objects/Barrel.webp", b""), ("textures/objects/Crates/Crate_2x2.webp", b"")],
        );

        let assets = scan_pack(&Packs::default(), &path, AssetKind::Objects).unwrap();

        let found: Vec<_> = assets.iter().map(|a| (a.folder.as_str(), a.name.as_str())).collect();
        assert_eq!(found, [("", "Barrel"), ("Crates", "Crate_2x2")]);
        assert_eq!(assets[0].path, path.join("textures/objects/Barrel.webp"));
    }

    #[test]
    fn lists_a_packs_patterns_apart_from_its_objects() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Floors.dungeondraft_pack");
        crate::pack::tests::write_pack(
            &path,
            &[("textures/objects/Barrel.webp", b""), ("textures/patterns/normal/Wood/Planks_A.webp", b"")],
        );

        let assets = scan_pack(&Packs::default(), &path, AssetKind::Patterns).unwrap();

        let found: Vec<_> = assets.iter().map(|a| (a.folder.as_str(), a.name.as_str())).collect();
        assert_eq!(found, [("normal/Wood", "Planks_A")]);
    }

    #[test]
    fn lists_a_packs_doors_apart_from_its_windows() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Doors.dungeondraft_pack");
        crate::pack::tests::write_pack(
            &path,
            &[
                ("textures/walls/Brick_A.png", b""),
                ("textures/portals/Doors/Door_Wood_A_1x1.webp", b""),
                ("textures/portals/Windows/Window_Glass_A_1x1.webp", b""),
            ],
        );

        let names = |kind| {
            let assets = scan_pack(&Packs::default(), &path, kind).unwrap();
            assets.into_iter().map(|a| (a.folder, a.name)).collect::<Vec<_>>()
        };

        assert_eq!(names(AssetKind::Doors), [("Doors".to_string(), "Door_Wood_A_1x1".to_string())]);
        assert_eq!(names(AssetKind::Windows), [("Windows".to_string(), "Window_Glass_A_1x1".to_string())]);
    }

    #[test]
    fn contains_assets_inside_a_pack_source() {
        let config = tempfile::tempdir().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Props.dungeondraft_pack");
        crate::pack::tests::write_pack(&path, &[("textures/objects/Barrel.webp", b"")]);
        let library = library_in(config.path());
        library.add(&path, 256).unwrap();

        assert!(library.contains(&path.join("textures/objects/Barrel.webp")));
        assert!(!library.contains(&dir.path().join("Other.dungeondraft_pack/textures/objects/Barrel.webp")));
    }

    #[test]
    fn rejects_paths_that_climb_out_of_a_source() {
        let config = tempfile::tempdir().unwrap();
        let parent = tempfile::tempdir().unwrap();
        let folder = parent.path().join("assets");
        fs::create_dir(&folder).unwrap();
        fs::write(parent.path().join("secret.png"), b"").unwrap();
        fs::write(folder.join("tree.png"), b"").unwrap();
        let library = library_in(config.path());
        library.add(&folder, 200).unwrap();

        assert!(library.contains(&folder.join("tree.png")));
        assert!(!library.contains(&folder.join("../secret.png")));
    }
}
