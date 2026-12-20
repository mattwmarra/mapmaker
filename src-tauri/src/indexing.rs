use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::SystemTime;

use tauri::{AppHandle, Emitter, State};

use crate::classify::Category;
use crate::index::{FoundAsset, LibraryFolder, Snapshot, SourceIndex};
use crate::library::{Library, Source};
use crate::pack::Packs;

pub const LIBRARY_CHANGED: &str = "library-changed";

struct Indexed {
    path: PathBuf,
    // Counts the builds started, so one that finishes after a newer one started is thrown away.
    builds: u64,
    building: bool,
    index: Option<Arc<SourceIndex>>,
}

#[derive(Default)]
struct Indexes {
    // In the library's order, which breaks ties between copies of an asset.
    sources: Vec<Indexed>,
    // Counts the changes, so a snapshot of sources that have changed since it was started is not put in place.
    changes: u64,
    snapshot: Arc<Snapshot>,
}

// Searches read a snapshot, so they never wait on a source being indexed.
#[derive(Clone, Default)]
pub struct LibraryIndex(Arc<Mutex<Indexes>>);

impl LibraryIndex {
    // The source keeps the index it had until the new one is ready.
    pub fn build(&self, app: &AppHandle, packs: &Packs, source: Source) {
        let build = {
            let mut indexes = self.0.lock().unwrap();
            let at = match indexes.sources.iter().position(|s| s.path == source.path) {
                Some(at) => at,
                None => {
                    let path = source.path.clone();
                    indexes.sources.push(Indexed { path, builds: 0, building: false, index: None });
                    indexes.sources.len() - 1
                }
            };
            let indexed = &mut indexes.sources[at];
            indexed.builds += 1;
            indexed.building = true;
            indexed.builds
        };
        let (library_index, app, packs) = (self.clone(), app.clone(), packs.clone());
        thread::spawn(move || {
            // A source that cannot be read, such as a pack deleted since it was added, is left out until rescanned.
            let index = SourceIndex::build(&packs, &source).ok().map(Arc::new);
            library_index.change(&app, |indexes| {
                if let Some(indexed) = indexes.sources.iter_mut().find(|s| s.path == source.path && s.builds == build) {
                    indexed.building = false;
                    indexed.index = index;
                }
            });
        });
    }

    pub fn remove(&self, app: &AppHandle, path: &Path) {
        self.change(app, |indexes| indexes.sources.retain(|s| s.path != path));
    }

    // Packs are replaced whole when they update, which only shows in their modified time.
    pub fn rebuild_replaced_packs(&self, app: &AppHandle, packs: &Packs, sources: &[Source]) {
        let read: Vec<(PathBuf, SystemTime)> = {
            let indexes = self.0.lock().unwrap();
            let idle = indexes.sources.iter().filter(|s| !s.building);
            idle.filter_map(|s| Some((s.path.clone(), s.index.as_ref()?.modified?))).collect()
        };
        for (path, modified) in read {
            let current = fs::metadata(&path).and_then(|file| file.modified()).ok();
            if current != Some(modified)
                && let Some(source) = sources.iter().find(|s| s.path == path)
            {
                self.build(app, packs, source.clone());
            }
        }
    }

    // While any source is still being indexed, a search may miss some of its assets.
    pub fn snapshot(&self) -> (Arc<Snapshot>, bool) {
        let indexes = self.0.lock().unwrap();
        (indexes.snapshot.clone(), indexes.sources.iter().any(|s| s.building))
    }

    // Sorting every asset by name takes a moment, so the snapshot is made outside the lock.
    fn change(&self, app: &AppHandle, change: impl FnOnce(&mut Indexes)) {
        let (changes, built) = {
            let mut indexes = self.0.lock().unwrap();
            change(&mut indexes);
            indexes.changes += 1;
            (indexes.changes, indexes.sources.iter().filter_map(|s| s.index.clone()).collect())
        };
        let snapshot = Arc::new(Snapshot::new(built));
        let mut indexes = self.0.lock().unwrap();
        if indexes.changes == changes {
            indexes.snapshot = snapshot;
            drop(indexes);
            let _ = app.emit(LIBRARY_CHANGED, ());
        }
    }
}

#[tauri::command]
pub async fn asset_variants(
    index: State<'_, LibraryIndex>,
    path: PathBuf,
    categories: Vec<Category>,
) -> Result<Vec<FoundAsset>, String> {
    let index = index.inner().clone();
    tauri::async_runtime::spawn_blocking(move || index.snapshot().0.variants(&path, &categories))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn library_folders(
    library: State<'_, Library>,
    index: State<'_, LibraryIndex>,
    categories: Vec<Category>,
) -> Result<Vec<LibraryFolder>, String> {
    let sources = library.sources();
    let index = index.inner().clone();
    tauri::async_runtime::spawn_blocking(move || index.snapshot().0.folders(&sources, &categories))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn rescan_library_source(
    app: AppHandle,
    library: State<Library>,
    packs: State<Packs>,
    index: State<LibraryIndex>,
    path: PathBuf,
) -> Result<(), String> {
    let source = library.sources().into_iter().find(|s| s.path == path);
    let source = source.ok_or_else(|| format!("{} is not a library folder", path.display()))?;
    index.build(&app, &packs, source);
    Ok(())
}

