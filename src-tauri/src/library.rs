use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};
use walkdir::WalkDir;

use crate::classify::{Category, classify};
use crate::indexing::{LIBRARY_CHANGED, LibraryIndex};
use crate::pack::{PackTags, Packs, TEXTURES_DIR, is_pack, split_pack_path};

pub const IMAGE_EXTENSIONS: [&str; 4] = ["png", "webp", "jpg", "jpeg"];

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub path: PathBuf,
    pub pixels_per_cell: u32,
    // The kinds the user set on folders, keyed by the folder inside the source and "" for the source itself. Sources
    // saved before kinds could be set have none.
    #[serde(default)]
    pub folder_kinds: BTreeMap<String, Category>,
    // Left out of searches across the whole library, though still searchable on its own.
    #[serde(default)]
    pub excluded: bool,
    // Folders inside the source left out the same way, their subfolders with them.
    #[serde(default)]
    pub excluded_folders: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryAsset {
    pub path: PathBuf,
    pub name: String,
    pub folder: String,
    pub category: Category,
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
            None => sources.push(Source { path, pixels_per_cell, ..Source::default() }),
        }
        self.save(&sources)?;
        Ok(sources.clone())
    }

    // Without a kind the folder goes back to being sorted by its names.
    pub fn set_folder_kind(&self, path: &Path, folder: String, kind: Option<Category>) -> io::Result<Vec<Source>> {
        self.update(path, |source| {
            match kind {
                Some(kind) => source.folder_kinds.insert(folder, kind),
                None => source.folder_kinds.remove(&folder),
            };
        })
    }

    pub fn set_source_excluded(&self, path: &Path, excluded: bool) -> io::Result<Vec<Source>> {
        self.update(path, |source| source.excluded = excluded)
    }

    // A folder decides for everything below it, so the folders set inside it before are dropped either way. Otherwise
    // including a folder again could leave one of its subfolders hidden without the user seeing why.
    pub fn set_folder_excluded(&self, path: &Path, folder: String, excluded: bool) -> io::Result<Vec<Source>> {
        self.update(path, |source| {
            source.excluded_folders.retain(|f| !is_within(f, &folder));
            if excluded {
                source.excluded_folders.push(folder);
                source.excluded_folders.sort();
            }
        })
    }

    fn update(&self, path: &Path, change: impl FnOnce(&mut Source)) -> io::Result<Vec<Source>> {
        let mut sources = self.sources.lock().unwrap();
        let source = sources
            .iter_mut()
            .find(|s| s.path == path)
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, format!("{} is not a library folder", path.display())))?;
        change(source);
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

// Compared a segment at a time, so Rocks does not hold Rocks-Large. Every folder is within "", the source itself.
pub fn is_within(folder: &str, parent: &str) -> bool {
    parent.is_empty() || folder.strip_prefix(parent).is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}

fn folder_asset(source: &Source, path: &Path) -> LibraryAsset {
    let relative = path.strip_prefix(&source.path).unwrap_or(path).to_string_lossy().replace('\\', "/");
    let folder = relative.rsplit_once('/').map_or("", |(folder, _)| folder);
    let name = path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let category = classify(&relative, &source.folder_kinds);
    LibraryAsset { path: path.to_path_buf(), name, folder: folder.to_string(), category }
}

// Folders inside a pack are shown from the objects or patterns folder down, as DungeonDraft shows them.
fn pack_asset(source: &Source, inner: &str) -> LibraryAsset {
    let below = inner.strip_prefix(TEXTURES_DIR).and_then(|rest| rest.split_once('/')).map_or(inner, |(_, below)| below);
    let (folder, file) = below.rsplit_once('/').unwrap_or(("", below));
    let name = file.rsplit_once('.').map_or(file, |(stem, _)| stem).to_string();
    let category = classify(inner, &source.folder_kinds);
    LibraryAsset { path: source.path.join(inner), name, folder: folder.to_string(), category }
}

pub fn scan(source: &Source) -> Vec<LibraryAsset> {
    WalkDir::new(&source.path)
        .sort_by_file_name()
        .into_iter()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_file() && is_image(entry.path()))
        .map(|entry| folder_asset(source, entry.path()))
        .collect()
}

pub fn scan_pack(packs: &Packs, source: &Source) -> io::Result<Vec<LibraryAsset>> {
    let pack = packs.get(&source.path)?;
    Ok(pack.images(TEXTURES_DIR).into_iter().map(|inner| pack_asset(source, inner)).collect())
}

// None once the asset is gone from its folder or pack, or its source from the library.
fn find(packs: &Packs, sources: &[Source], path: &Path) -> Option<LibraryAsset> {
    let source = sources.iter().find(|s| path.starts_with(&s.path))?;
    if !is_pack(&source.path) {
        return path.is_file().then(|| folder_asset(source, path));
    }
    let (_, inner) = split_pack_path(path)?;
    packs.get(&source.path).ok()?.contains(&inner).then(|| pack_asset(source, &inner))
}

#[tauri::command]
pub fn library_sources(library: State<Library>) -> Vec<Source> {
    library.sources()
}

#[tauri::command]
pub fn add_library_source(
    app: AppHandle,
    library: State<Library>,
    packs: State<Packs>,
    index: State<LibraryIndex>,
    path: PathBuf,
    pixels_per_cell: u32,
) -> Result<Vec<Source>, String> {
    // Opening a pack up front turns away a file that only has the extension.
    if is_pack(&path) {
        packs.get(&path).map_err(|e| e.to_string())?;
    }
    let known = library.sources().len();
    let sources = library.add(&path, pixels_per_cell).map_err(|e| e.to_string())?;
    // Adding a source again only changes its pixels per cell, which the index does not hold.
    if sources.len() > known
        && let Some(source) = sources.last()
    {
        index.build(&app, &packs, source.clone());
    }
    Ok(sources)
}

#[tauri::command]
pub fn remove_library_source(
    app: AppHandle,
    library: State<Library>,
    index: State<LibraryIndex>,
    path: PathBuf,
) -> Result<Vec<Source>, String> {
    let sources = library.remove(&path).map_err(|e| e.to_string())?;
    index.remove(&app, &path);
    Ok(sources)
}

// The kind is worked out while indexing, so the source is indexed again.
#[tauri::command]
pub fn set_folder_kind(
    app: AppHandle,
    library: State<Library>,
    packs: State<Packs>,
    index: State<LibraryIndex>,
    path: PathBuf,
    folder: String,
    kind: Option<Category>,
) -> Result<Vec<Source>, String> {
    let sources = library.set_folder_kind(&path, folder, kind).map_err(|e| e.to_string())?;
    if let Some(source) = sources.iter().find(|s| s.path == path) {
        index.build(&app, &packs, source.clone());
    }
    Ok(sources)
}

// Searches leave excluded assets out as they run, so the index stays as it is and open searches only run again.
#[tauri::command]
pub fn set_source_excluded(
    app: AppHandle,
    library: State<Library>,
    path: PathBuf,
    excluded: bool,
) -> Result<Vec<Source>, String> {
    let sources = library.set_source_excluded(&path, excluded).map_err(|e| e.to_string())?;
    app.emit(LIBRARY_CHANGED, ()).map_err(|e| e.to_string())?;
    Ok(sources)
}

#[tauri::command]
pub fn set_folder_excluded(
    app: AppHandle,
    library: State<Library>,
    path: PathBuf,
    folder: String,
    excluded: bool,
) -> Result<Vec<Source>, String> {
    let sources = library.set_folder_excluded(&path, folder, excluded).map_err(|e| e.to_string())?;
    app.emit(LIBRARY_CHANGED, ()).map_err(|e| e.to_string())?;
    Ok(sources)
}

// Every image comes back with its category, so the browser can switch between kinds without scanning again.
#[tauri::command]
pub async fn scan_library_source(
    library: State<'_, Library>,
    packs: State<'_, Packs>,
    path: PathBuf,
) -> Result<Vec<LibraryAsset>, String> {
    let Some(source) = library.sources().into_iter().find(|s| s.path == path) else {
        return Err(format!("{} is not a library folder", path.display()));
    };
    let packs = packs.inner().clone();
    tauri::async_runtime::spawn_blocking(move || if is_pack(&path) { scan_pack(&packs, &source) } else { Ok(scan(&source)) })
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

// Assets by path from any source, such as the recently used ones, in the order asked for.
#[tauri::command]
pub async fn find_library_assets(
    library: State<'_, Library>,
    packs: State<'_, Packs>,
    paths: Vec<PathBuf>,
) -> Result<Vec<LibraryAsset>, String> {
    let sources = library.sources();
    let packs = packs.inner().clone();
    tauri::async_runtime::spawn_blocking(move || paths.iter().filter_map(|path| find(&packs, &sources, path)).collect())
        .await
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

    fn source(path: &Path) -> Source {
        Source { path: path.to_path_buf(), pixels_per_cell: 256, ..Source::default() }
    }

    fn listed(assets: &[LibraryAsset]) -> Vec<(&str, &str, Category)> {
        assets.iter().map(|a| (a.folder.as_str(), a.name.as_str(), a.category)).collect()
    }

    #[test]
    fn finds_images_in_nested_folders_and_skips_other_files() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir_all(root.path().join("Clutter/Paper")).unwrap();
        fs::write(root.path().join("Clutter/Paper/Ledger_1x1.png"), b"").unwrap();
        fs::write(root.path().join("Barrel.WEBP"), b"").unwrap();
        fs::write(root.path().join("readme.txt"), b"").unwrap();

        let assets = scan(&source(root.path()));

        let found: Vec<_> = assets.iter().map(|a| (a.folder.as_str(), a.name.as_str())).collect();
        assert_eq!(found, [("", "Barrel"), ("Clutter/Paper", "Ledger_1x1")]);
    }

    #[test]
    fn sorts_a_folders_images_by_kind_with_the_kinds_set_on_its_folders() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir_all(root.path().join("Walls")).unwrap();
        fs::create_dir_all(root.path().join("Rugs")).unwrap();
        fs::write(root.path().join("Walls/Stone.png"), b"").unwrap();
        fs::write(root.path().join("Rugs/Red.png"), b"").unwrap();
        let mut rugs = source(root.path());
        rugs.folder_kinds.insert("Rugs".into(), Category::Patterns);

        let assets = scan(&rugs);

        assert_eq!(listed(&assets), [("Rugs", "Red", Category::Patterns), ("Walls", "Stone", Category::Walls)]);
    }

    #[test]
    fn keeps_folder_kinds_across_restarts_and_clears_them_on_auto() {
        let config = tempfile::tempdir().unwrap();
        let folder = tempfile::tempdir().unwrap();
        let library = library_in(config.path());
        let path = library.add(folder.path(), 256).unwrap()[0].path.clone();

        library.set_folder_kind(&path, "Rugs".into(), Some(Category::Patterns)).unwrap();
        assert_eq!(library_in(config.path()).sources()[0].folder_kinds.get("Rugs"), Some(&Category::Patterns));

        let sources = library.set_folder_kind(&path, "Rugs".into(), None).unwrap();
        assert!(sources[0].folder_kinds.is_empty());
    }

    #[test]
    fn loads_sources_saved_before_folder_kinds() {
        let config = tempfile::tempdir().unwrap();
        fs::write(config.path().join("library.json"), r#"[{"path":"C:/assets","pixelsPerCell":200}]"#).unwrap();

        let sources = library_in(config.path()).sources();

        assert_eq!(sources[0].pixels_per_cell, 200);
        assert!(sources[0].folder_kinds.is_empty());
    }

    #[test]
    fn loads_sources_saved_before_exclusions_as_included() {
        let config = tempfile::tempdir().unwrap();
        fs::write(config.path().join("library.json"), r#"[{"path":"C:/assets","pixelsPerCell":200}]"#).unwrap();

        let sources = library_in(config.path()).sources();

        assert!(!sources[0].excluded);
        assert!(sources[0].excluded_folders.is_empty());
    }

    #[test]
    fn keeps_an_excluded_source_across_restarts() {
        let config = tempfile::tempdir().unwrap();
        let folder = tempfile::tempdir().unwrap();
        let library = library_in(config.path());
        let path = library.add(folder.path(), 256).unwrap()[0].path.clone();

        library.set_source_excluded(&path, true).unwrap();
        assert!(library_in(config.path()).sources()[0].excluded);

        assert!(!library.set_source_excluded(&path, false).unwrap()[0].excluded);
    }

    #[test]
    fn excluding_a_folder_takes_in_the_subfolders_excluded_before() {
        let config = tempfile::tempdir().unwrap();
        let folder = tempfile::tempdir().unwrap();
        let library = library_in(config.path());
        let path = library.add(folder.path(), 256).unwrap()[0].path.clone();

        library.set_folder_excluded(&path, "Flora/Trees".into(), true).unwrap();
        library.set_folder_excluded(&path, "Flora-Old".into(), true).unwrap();
        library.set_folder_excluded(&path, "Flora".into(), true).unwrap();

        assert_eq!(library_in(config.path()).sources()[0].excluded_folders, ["Flora", "Flora-Old"]);
    }

    #[test]
    fn including_a_folder_again_includes_its_subfolders_too() {
        let config = tempfile::tempdir().unwrap();
        let folder = tempfile::tempdir().unwrap();
        let library = library_in(config.path());
        let path = library.add(folder.path(), 256).unwrap()[0].path.clone();
        library.set_folder_excluded(&path, "Flora".into(), true).unwrap();
        library.set_folder_excluded(&path, "Rocks/Small".into(), true).unwrap();

        let sources = library.set_folder_excluded(&path, "Rocks".into(), false).unwrap();

        assert_eq!(sources[0].excluded_folders, ["Flora"]);
    }

    #[test]
    fn a_folder_is_within_itself_and_the_folders_above_it() {
        assert!(is_within("Flora/Trees", "Flora"));
        assert!(is_within("Flora", "Flora"));
        assert!(is_within("Flora", ""));
        assert!(!is_within("Flora-Old", "Flora"));
        assert!(!is_within("Flora", "Flora/Trees"));
    }

    #[test]
    fn finds_recent_assets_in_any_source_and_skips_ones_that_are_gone() {
        let dir = tempfile::tempdir().unwrap();
        let folder = dir.path().join("Loose");
        fs::create_dir(&folder).unwrap();
        fs::write(folder.join("Oak.png"), b"").unwrap();
        let pack = dir.path().join("Props.dungeondraft_pack");
        crate::pack::tests::write_pack(&pack, &[("textures/objects/Crates/Crate_2x2.webp", b"")]);
        let sources = [source(&folder), source(&pack)];

        let paths = [
            pack.join("textures/objects/Crates/Crate_2x2.webp"),
            folder.join("Deleted.png"),
            folder.join("Oak.png"),
            pack.join("textures/objects/Gone.webp"),
            dir.path().join("Elsewhere.png"),
        ];
        let found: Vec<_> = paths.iter().filter_map(|p| find(&Packs::default(), &sources, p)).collect();

        assert_eq!(listed(&found), [("Crates", "Crate_2x2", Category::Objects), ("", "Oak", Category::Objects)]);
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

        let assets = scan_pack(&Packs::default(), &source(&path)).unwrap();

        assert_eq!(listed(&assets), [("", "Barrel", Category::Objects), ("Crates", "Crate_2x2", Category::Objects)]);
        assert_eq!(assets[0].path, path.join("textures/objects/Barrel.webp"));
    }

    #[test]
    fn lists_every_kind_in_a_pack_from_its_own_folder_down() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Castle.dungeondraft_pack");
        crate::pack::tests::write_pack(
            &path,
            &[
                ("data/default.dungeondraft_tags", b"{}"),
                ("preview.png", b""),
                ("textures/objects/Barrel.webp", b""),
                ("textures/patterns/normal/Wood/Planks_A.webp", b""),
                ("textures/terrain/Mud.png", b""),
                ("textures/walls/Brick_A.png", b""),
                ("textures/portals/Doors/Door_Wood_A_1x1.webp", b""),
                ("textures/portals/Windows/Window_Glass_A_1x1.webp", b""),
                ("textures/paths/Road.png", b""),
            ],
        );

        let assets = scan_pack(&Packs::default(), &source(&path)).unwrap();

        assert_eq!(
            listed(&assets),
            [
                ("", "Barrel", Category::Objects),
                ("", "Road", Category::Paths),
                ("normal/Wood", "Planks_A", Category::Patterns),
                ("Doors", "Door_Wood_A_1x1", Category::Doors),
                ("Windows", "Window_Glass_A_1x1", Category::Windows),
                ("", "Mud", Category::Terrain),
                ("", "Brick_A", Category::Walls),
            ]
        );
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
