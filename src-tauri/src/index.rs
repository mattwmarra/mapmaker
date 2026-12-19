use std::cmp::Reverse;
use std::collections::HashMap;
use std::fs;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::SystemTime;

use serde::Serialize;

use crate::classify::Category;
use crate::library::{LibraryAsset, Source, is_within, scan, scan_pack};
use crate::pack::{PackTag, Packs, is_pack};
use crate::tokens::{Token, family_key, natural_key, pack_version, tokens, words};

// Folders that sort a pack without saying what is in them, so matching them would only add noise.
const NOISE_FOLDERS: [&str; 6] = ["decor", "structure", "clutter", "misc", "modular", "normal"];

pub struct Folder {
    pub path: String,
    pub words: Vec<u32>,
}

// Words, codes, tags, folders and families are numbered within their source, so a search works each one out once
// instead of once per asset.
pub struct Asset {
    pub path: PathBuf,
    pub name: String,
    pub folder: u32,
    pub category: Category,
    pub size: Option<String>,
    // In the order of the name, so the first is the head noun.
    pub words: Vec<u32>,
    pub codes: Vec<u32>,
    pub tags: Vec<u32>,
    pub family: u32,
    // The kind and the path inside the source, which another version of the same pack shares.
    copy_key: u64,
}

pub struct SourceIndex {
    pub path: PathBuf,
    // From a pack's file name, so the newer of two versions wins.
    version: Option<(u32, u32)>,
    // A pack's modified time when it was read, so a pack replaced by an update is read again.
    pub modified: Option<SystemTime>,
    pub vocabulary: Vec<String>,
    pub folders: Vec<Folder>,
    // The words of each tag.
    pub tags: Vec<Vec<u32>>,
    // How many assets each family holds.
    pub families: Vec<u32>,
    pub assets: Vec<Asset>,
}

#[derive(Default)]
struct Vocabulary {
    words: Vec<String>,
    ids: HashMap<String, u32>,
}

impl Vocabulary {
    fn id(&mut self, word: String) -> u32 {
        if let Some(&id) = self.ids.get(&word) {
            return id;
        }
        let id = self.words.len() as u32;
        self.ids.insert(word.clone(), id);
        self.words.push(word);
        id
    }
}

// DungeonDraft tags read like "[FA] Seating - Chairs"; the bracketed pack prefix says nothing about the asset.
fn tag_words(tag: &str) -> impl Iterator<Item = String> {
    let tag = tag.strip_prefix('[').and_then(|rest| rest.split_once(']')).map_or(tag, |(_, rest)| rest);
    words(tag)
}

fn copy_key(source: &Source, asset: &LibraryAsset) -> u64 {
    let inside = asset.path.strip_prefix(&source.path).unwrap_or(&asset.path);
    let inside = inside.to_string_lossy().replace('\\', "/").to_lowercase();
    let stem = inside.rsplit_once('.').map_or(inside.as_str(), |(stem, _)| stem);
    let mut hasher = DefaultHasher::new();
    (asset.category, stem).hash(&mut hasher);
    hasher.finish()
}

impl SourceIndex {
    pub fn build(packs: &Packs, source: &Source) -> io::Result<Self> {
        if !is_pack(&source.path) {
            return Ok(Self::new(source, scan(source), &[], None));
        }
        let modified = fs::metadata(&source.path)?.modified()?;
        // A pack whose tag file cannot be read is still searched by its names and folders.
        let tags = packs.get(&source.path)?.tags().map(|tags| tags.tags).unwrap_or_default();
        Ok(Self::new(source, scan_pack(packs, source)?, &tags, Some(modified)))
    }

    fn new(source: &Source, listed: Vec<LibraryAsset>, pack_tags: &[PackTag], modified: Option<SystemTime>) -> Self {
        let mut vocabulary = Vocabulary::default();
        let tags = pack_tags.iter().map(|tag| tag_words(&tag.name).map(|word| vocabulary.id(word)).collect()).collect();
        let mut tagged: HashMap<&Path, Vec<u32>> = HashMap::new();
        for (id, tag) in pack_tags.iter().enumerate() {
            for path in &tag.paths {
                tagged.entry(path).or_default().push(id as u32);
            }
        }
        let mut folders = Vec::new();
        let mut folder_ids = HashMap::new();
        let mut families = Vec::new();
        let mut family_ids = HashMap::new();
        let mut assets = Vec::with_capacity(listed.len());
        for asset in listed {
            let folder = *folder_ids.entry(asset.folder.clone()).or_insert_with(|| {
                let words = words(&asset.folder).filter(|word| !NOISE_FOLDERS.contains(&word.as_str()));
                let words = words.map(|word| vocabulary.id(word)).collect();
                folders.push(Folder { path: asset.folder.clone(), words });
                folders.len() as u32 - 1
            });
            let (mut name_words, mut codes, mut size) = (Vec::new(), Vec::new(), None);
            for token in tokens(&asset.name) {
                match token {
                    Token::Word(word) => name_words.push(vocabulary.id(word)),
                    Token::Code(code) => codes.push(vocabulary.id(code)),
                    Token::Size(footprint) => size = Some(footprint),
                }
            }
            let family = *family_ids.entry((asset.category, folder, family_key(&asset.name))).or_insert_with(|| {
                families.push(0);
                families.len() as u32 - 1
            });
            families[family as usize] += 1;
            assets.push(Asset {
                copy_key: copy_key(source, &asset),
                tags: tagged.get(asset.path.as_path()).cloned().unwrap_or_default(),
                path: asset.path,
                name: asset.name,
                folder,
                category: asset.category,
                size,
                words: name_words,
                codes,
                family,
            });
        }
        Self {
            path: source.path.clone(),
            version: pack_version(&source.path),
            modified,
            vocabulary: vocabulary.words,
            folders,
            tags,
            families,
            assets,
        }
    }
}

// Where an asset stands in the library as a whole.
#[derive(Clone, Copy)]
pub struct Placement {
    // Its position in name order across every source, so results can be put in name order without comparing names.
    pub rank: u32,
    // Its copies in other sources, such as an older version of the same pack.
    pub copies: Option<u32>,
}

// Every source's index as of one moment, with what needs all of them worked out once.
#[derive(Default)]
pub struct Snapshot {
    pub sources: Vec<Arc<SourceIndex>>,
    pub placements: Vec<Vec<Placement>>,
    // Each set of copies, the one to keep first: the newest version, then the source added last.
    pub copies: Vec<Vec<(usize, usize)>>,
}

impl Snapshot {
    pub fn new(sources: Vec<Arc<SourceIndex>>) -> Self {
        let mut everything: Vec<(usize, usize)> = sources
            .iter()
            .enumerate()
            .flat_map(|(source, index)| (0..index.assets.len()).map(move |asset| (source, asset)))
            .collect();
        everything.sort_by_cached_key(|&(source, asset)| {
            let index = &sources[source];
            let asset = &index.assets[asset];
            (natural_key(&asset.name), natural_key(&index.folders[asset.folder as usize].path), source)
        });
        let mut placements: Vec<Vec<Placement>> =
            sources.iter().map(|index| vec![Placement { rank: 0, copies: None }; index.assets.len()]).collect();
        for (rank, &(source, asset)) in everything.iter().enumerate() {
            placements[source][asset].rank = rank as u32;
        }

        let mut keyed: Vec<(u64, usize, usize)> =
            everything.iter().map(|&(source, asset)| (sources[source].assets[asset].copy_key, source, asset)).collect();
        keyed.sort_unstable();
        let mut copies = Vec::new();
        for same in keyed.chunk_by(|a, b| a.0 == b.0) {
            if same.iter().all(|&(_, source, _)| source == same[0].1) {
                continue;
            }
            let mut members: Vec<(usize, usize)> = same.iter().map(|&(_, source, asset)| (source, asset)).collect();
            members.sort_by_key(|&(source, _)| Reverse((sources[source].version, source)));
            for &(source, asset) in &members {
                placements[source][asset].copies = Some(copies.len() as u32);
            }
            copies.push(members);
        }
        Self { sources, placements, copies }
    }

    pub fn asset(&self, source: usize, asset: usize) -> &Asset {
        &self.sources[source].assets[asset]
    }

    pub fn found(&self, source: usize, asset: usize, variants: u32) -> FoundAsset {
        let index = &self.sources[source];
        let found = &index.assets[asset];
        FoundAsset {
            path: found.path.clone(),
            name: found.name.clone(),
            folder: index.folders[found.folder as usize].path.clone(),
            category: found.category,
            source: index.path.clone(),
            size: found.size.clone(),
            variants,
        }
    }

    fn find(&self, path: &Path) -> Option<(usize, usize)> {
        self.sources.iter().enumerate().find_map(|(source, index)| {
            index.assets.iter().position(|asset| asset.path == path).map(|asset| (source, asset))
        })
    }

    // Every image in the asset's family, in name order.
    pub fn variants(&self, path: &Path, categories: &[Category]) -> Vec<FoundAsset> {
        let Some((source, asset)) = self.find(path) else {
            return Vec::new();
        };
        let index = &self.sources[source];
        let family = index.assets[asset].family;
        let mut members: Vec<usize> = (0..index.assets.len())
            .filter(|&i| index.assets[i].family == family && categories.contains(&index.assets[i].category))
            .collect();
        members.sort_by_key(|&i| self.placements[source][i].rank);
        members.into_iter().map(|i| self.found(source, i, 1)).collect()
    }

    // Every source is listed by its "" folder, even when it holds nothing of these categories, and every folder above
    // one that holds assets is listed too. A folder is excluded when its source, it or a folder above it is.
    pub fn folders(&self, settings: &[Source], categories: &[Category]) -> Vec<LibraryFolder> {
        let mut found = Vec::new();
        for index in &self.sources {
            let Some(source) = settings.iter().find(|s| s.path == index.path) else {
                continue;
            };
            let mut counts = vec![0; index.folders.len()];
            for asset in index.assets.iter().filter(|asset| categories.contains(&asset.category)) {
                counts[asset.folder as usize] += 1;
            }
            let mut below = HashMap::from([("", 0)]);
            for (folder, &count) in index.folders.iter().zip(&counts).filter(|&(_, &count)| count > 0) {
                let mut at = folder.path.as_str();
                loop {
                    *below.entry(at).or_default() += count;
                    if at.is_empty() {
                        break;
                    }
                    at = at.rsplit_once('/').map_or("", |(parent, _)| parent);
                }
            }
            let mut folders: Vec<(&str, u32)> = below.into_iter().collect();
            folders.sort_by(|(a, _), (b, _)| a.split('/').cmp(b.split('/')));
            found.extend(folders.into_iter().map(|(folder, count)| LibraryFolder {
                source: index.path.clone(),
                folder: folder.to_string(),
                count,
                excluded: source.excluded || source.excluded_folders.iter().any(|excluded| is_within(folder, excluded)),
            }));
        }
        found
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundAsset {
    path: PathBuf,
    name: String,
    folder: String,
    category: Category,
    source: PathBuf,
    size: Option<String>,
    variants: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryFolder {
    source: PathBuf,
    folder: String,
    count: u32,
    excluded: bool,
}

#[cfg(test)]
mod tests {
    use std::time::Instant;

    use super::*;
    use crate::query::{LibraryQuery, Sort};
    use crate::search::search;

    fn folder_source(dir: &Path, files: &[&str]) -> Source {
        for file in files {
            let path = dir.join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, b"").unwrap();
        }
        Source { path: dir.to_path_buf(), pixels_per_cell: 256, ..Source::default() }
    }

    fn snapshot(sources: &[Source]) -> Snapshot {
        let indexes = sources.iter().map(|source| Arc::new(SourceIndex::build(&Packs::default(), source).unwrap()));
        Snapshot::new(indexes.collect())
    }

    #[test]
    fn lists_every_source_and_each_folder_above_an_asset_with_what_it_holds() {
        let dir = tempfile::tempdir().unwrap();
        let mut sources = [
            folder_source(
                &dir.path().join("props"),
                &["Flora/Trees/Oak_1x1.png", "Flora/Trees/Ash_1x1.png", "Rock_1x1.png"],
            ),
            folder_source(&dir.path().join("floors"), &["Tiles/Slate.png"]),
        ];
        sources[0].excluded_folders = vec!["Flora".into()];
        sources[1].excluded = true;

        let folders = snapshot(&sources).folders(&sources, &[Category::Objects]);

        let listed: Vec<_> = folders.iter().map(|f| (f.folder.as_str(), f.count, f.excluded)).collect();
        assert_eq!(listed, [("", 3, false), ("Flora", 2, true), ("Flora/Trees", 2, true), ("", 0, true)]);
        assert_eq!(folders[3].source, sources[1].path);
    }

    #[test]
    fn lists_an_assets_variants_with_itself_in_name_order() {
        let dir = tempfile::tempdir().unwrap();
        let files = ["Vine_A10_1x1.png", "Vine_A2_1x1.png", "Vine_A1_1x1.png", "Vine_Red_A1_1x1.png"];
        let sources = [folder_source(dir.path(), &files)];

        let variants = snapshot(&sources).variants(&dir.path().join("Vine_A2_1x1.png"), &[Category::Objects]);

        let names: Vec<_> = variants.iter().map(|v| v.name.as_str()).collect();
        assert_eq!(names, ["Vine_A1_1x1", "Vine_A2_1x1", "Vine_A10_1x1"]);
    }

    fn synthetic_source(number: usize, count: usize) -> SourceIndex {
        let nouns = ["Chair", "Table", "Barrel", "Crate", "Boulder", "Throne", "Fence", "Torch", "Vine", "Bookshelf"];
        let materials = ["Wood", "Stone", "Leather", "Iron", "Walnut", "Ashen"];
        let colors = ["Green", "DarkBrown", "Gray", "CreamTeal", "Red"];
        let folders = ["Furniture/Seating", "Flora/Vines", "!Core_Settlements/Clutter", "_Themed/Lightsources/Wall"];
        let path = PathBuf::from(format!("C:/packs/Synthetic_{number}_v1.{number}.dungeondraft_pack"));
        let listed = (0..count)
            .map(|i| {
                let name = format!(
                    "{}_{}_{}_{}{}_{}x{}",
                    nouns[i % nouns.len()],
                    materials[i / 10 % materials.len()],
                    colors[i / 60 % colors.len()],
                    ["A", "B", "C", "D"][i / 300 % 4],
                    i / 1200 % 40 + 1,
                    i % 3 + 1,
                    i % 2 + 1
                );
                // Pairs of sources share their paths, like two versions of one pack.
                let folder = format!("{}/Set{}_{}", folders[i / 7 % folders.len()], i / 5000, number / 2);
                LibraryAsset {
                    path: path.join(format!("textures/objects/{folder}/{name}.webp")),
                    name,
                    folder,
                    category: Category::Objects,
                }
            })
            .collect();
        SourceIndex::new(&Source { path, ..Source::default() }, listed, &[], None)
    }

    // Run with `cargo test --release search_speed -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn search_speed() {
        let started = Instant::now();
        let indexes: Vec<_> = (0..6).map(|number| Arc::new(synthetic_source(number, 50_000))).collect();
        let sources: Vec<Source> =
            indexes.iter().map(|index| Source { path: index.path.clone(), ..Source::default() }).collect();
        eprintln!("indexed 300k assets in {:?}", started.elapsed());
        let started = Instant::now();
        let snapshot = Snapshot::new(indexes);
        eprintln!("snapshot in {:?}", started.elapsed());

        for (text, sort, collapse) in [
            ("", Sort::Name, false),
            ("", Sort::Name, true),
            ("chair", Sort::Relevance, false),
            ("chair wood", Sort::Relevance, true),
            ("seating gray a3", Sort::Relevance, false),
            ("ston size:2x2 -green", Sort::Relevance, false),
            ("lightsource", Sort::Recent, true),
        ] {
            let query = LibraryQuery {
                categories: vec![Category::Objects],
                query: text.into(),
                source: None,
                folder: None,
                sort,
                recent: Vec::new(),
                collapse,
            };
            let started = Instant::now();
            let found = search(&snapshot, &sources, &query);
            let took = started.elapsed();
            eprintln!("{text:?} collapse {collapse}: {} rows in {took:?}", found.rows.len());
            assert!(took.as_millis() < 50, "{text:?} took {took:?}");
        }
    }
}
