use std::cmp::Reverse;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, State};

use crate::index::{FoundAsset, Snapshot};
use crate::indexing::LibraryIndex;
use crate::library::{Library, Source};
use crate::pack::Packs;
use crate::query::{LibraryQuery, Relevance, Scope, Sort, Terms};

#[derive(Clone, Copy)]
struct Hit {
    source: usize,
    asset: usize,
    rank: u32,
    relevance: Relevance,
    excluded: bool,
}

#[derive(Clone, Copy)]
pub struct Row {
    pub source: usize,
    pub asset: usize,
    pub variants: u32,
}

pub struct Found {
    pub rows: Vec<Row>,
    pub excluded_matches: usize,
}

// True when a copy of the asset that ranks above it, such as the same image in a newer version of its pack, is shown.
fn shadowed(snapshot: &Snapshot, hit: &Hit, shown: &impl Fn(usize, usize) -> bool) -> bool {
    let Some(copies) = snapshot.placements[hit.source][hit.asset].copies else {
        return false;
    };
    snapshot.copies[copies as usize]
        .iter()
        .take_while(|&&copy| copy != (hit.source, hit.asset))
        .any(|&(source, asset)| source != hit.source && shown(source, asset))
}

fn row_count(snapshot: &Snapshot, hits: &[Hit], collapse: bool) -> usize {
    if !collapse {
        return hits.len();
    }
    let mut seen: Vec<Vec<bool>> = snapshot.sources.iter().map(|index| vec![false; index.families.len()]).collect();
    let mut count = 0;
    for hit in hits {
        let family = snapshot.asset(hit.source, hit.asset).family as usize;
        if !seen[hit.source][family] {
            seen[hit.source][family] = true;
            count += 1;
        }
    }
    count
}

fn arrange(snapshot: &Snapshot, mut hits: Vec<Hit>, query: &LibraryQuery, has_words: bool) -> Vec<Row> {
    match query.sort {
        Sort::Relevance if has_words => hits.sort_by_key(|hit| Reverse(hit.relevance)),
        Sort::Recent => {
            let recent: HashMap<&Path, usize> =
                query.recent.iter().enumerate().map(|(at, path)| (path.as_path(), at)).collect();
            let used = |hit: &Hit| recent.get(snapshot.asset(hit.source, hit.asset).path.as_path()).copied();
            hits.sort_by_key(|hit| used(hit).unwrap_or(usize::MAX));
        }
        _ => {}
    }
    if !query.collapse {
        return hits.iter().map(|hit| Row { source: hit.source, asset: hit.asset, variants: 1 }).collect();
    }
    let mut rows: Vec<(Row, u32)> = Vec::new();
    let mut family_rows: Vec<Vec<Option<usize>>> =
        snapshot.sources.iter().map(|index| vec![None; index.families.len()]).collect();
    for hit in &hits {
        let index = &snapshot.sources[hit.source];
        let family = index.assets[hit.asset].family as usize;
        match family_rows[hit.source][family] {
            // A family stands where its best match ranks, shown by its first member in name order. In the recent sort
            // the member used last stands for it instead, so the asset just used does not turn into another.
            Some(at) => {
                let (row, rank) = &mut rows[at];
                if query.sort != Sort::Recent && hit.rank < *rank {
                    row.asset = hit.asset;
                    *rank = hit.rank;
                }
            }
            None => {
                family_rows[hit.source][family] = Some(rows.len());
                let row = Row { source: hit.source, asset: hit.asset, variants: index.families[family] };
                rows.push((row, hit.rank));
            }
        }
    }
    rows.into_iter().map(|(row, _)| row).collect()
}

pub fn search(snapshot: &Snapshot, settings: &[Source], query: &LibraryQuery) -> Found {
    let terms = Terms::parse(&query.query);
    let scopes: Vec<Option<Scope>> =
        snapshot.sources.iter().map(|index| Scope::new(index, settings, query, &terms)).collect();
    let mut hits = Vec::new();
    for (source, scope) in scopes.iter().enumerate() {
        let Some(scope) = scope else {
            continue;
        };
        for (at, asset) in scope.index.assets.iter().enumerate() {
            let folder = asset.folder as usize;
            if !query.categories.contains(&asset.category) || !scope.in_folder[folder] {
                continue;
            }
            if let Some(relevance) = scope.relevance(asset) {
                let rank = snapshot.placements[source][at].rank;
                let excluded = scope.excluded || scope.excluded_folders[folder];
                hits.push(Hit { source, asset: at, rank, relevance, excluded });
            }
        }
    }
    hits.sort_unstable_by_key(|hit| hit.rank);

    let shown_in = |source: usize, asset: usize| {
        let folder = snapshot.asset(source, asset).folder as usize;
        scopes[source].as_ref().is_some_and(|scope| !scope.excluded && !scope.excluded_folders[folder])
    };
    let shown: Vec<Hit> =
        hits.iter().filter(|hit| !hit.excluded && !shadowed(snapshot, hit, &shown_in)).copied().collect();
    let excluded_matches = if shown.len() == hits.len() {
        0
    } else {
        let searched = |source: usize, _| scopes[source].is_some();
        let everything: Vec<Hit> = hits.iter().filter(|hit| !shadowed(snapshot, hit, &searched)).copied().collect();
        row_count(snapshot, &everything, query.collapse).saturating_sub(row_count(snapshot, &shown, query.collapse))
    };
    Found { rows: arrange(snapshot, shown, query, terms.has_words()), excluded_matches }
}

// Both ends included, whichever comes first. Empty when either is not among the results.
fn range(snapshot: &Snapshot, settings: &[Source], query: &LibraryQuery, from: &Path, to: &Path) -> Vec<PathBuf> {
    let rows = search(snapshot, settings, query).rows;
    let paths: Vec<&Path> = rows.iter().map(|row| snapshot.asset(row.source, row.asset).path.as_path()).collect();
    let (Some(from), Some(to)) = (paths.iter().position(|&p| p == from), paths.iter().position(|&p| p == to)) else {
        return Vec::new();
    };
    paths[from.min(to)..=from.max(to)].iter().map(|path| path.to_path_buf()).collect()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryPage {
    total: usize,
    assets: Vec<FoundAsset>,
    excluded_matches: usize,
    indexing: bool,
}

// A limit of 0 only counts, which the browser uses to show how much an excluded source or folder holds.
fn page(snapshot: &Snapshot, settings: &[Source], query: &LibraryQuery, offset: usize, limit: usize) -> LibraryPage {
    let found = search(snapshot, settings, query);
    let shown = found.rows.iter().skip(offset).take(limit);
    let assets = shown.map(|row| snapshot.found(row.source, row.asset, row.variants)).collect();
    LibraryPage { total: found.rows.len(), assets, excluded_matches: found.excluded_matches, indexing: false }
}

#[tauri::command]
pub async fn search_library(
    app: AppHandle,
    library: State<'_, Library>,
    packs: State<'_, Packs>,
    index: State<'_, LibraryIndex>,
    query: LibraryQuery,
    offset: usize,
    limit: usize,
) -> Result<LibraryPage, String> {
    let sources = library.sources();
    let (index, packs) = (index.inner().clone(), packs.inner().clone());
    tauri::async_runtime::spawn_blocking(move || {
        index.rebuild_replaced_packs(&app, &packs, &sources);
        let (snapshot, indexing) = index.snapshot();
        LibraryPage { indexing, ..page(&snapshot, &sources, &query, offset, limit) }
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn library_range(
    library: State<'_, Library>,
    index: State<'_, LibraryIndex>,
    query: LibraryQuery,
    from: PathBuf,
    to: PathBuf,
) -> Result<Vec<PathBuf>, String> {
    let sources = library.sources();
    let index = index.inner().clone();
    tauri::async_runtime::spawn_blocking(move || range(&index.snapshot().0, &sources, &query, &from, &to))
        .await
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::sync::Arc;

    use super::*;
    use crate::classify::Category;
    use crate::index::SourceIndex;
    use crate::pack::tests::write_pack;

    fn folder_source(dir: &Path, files: &[&str]) -> Source {
        for file in files {
            let path = dir.join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, b"").unwrap();
        }
        Source { path: dir.to_path_buf(), pixels_per_cell: 256, ..Source::default() }
    }

    fn pack_source(path: &Path, files: &[&str], tags: &str) -> Source {
        let mut contents: Vec<(&str, &[u8])> = files.iter().map(|file| (*file, &b""[..])).collect();
        contents.push(("data/default.dungeondraft_tags", tags.as_bytes()));
        write_pack(path, &contents);
        // The library keeps sources by their canonical path, which a temp folder such as CI's C:\Users\RUNNER~1 is not.
        Source { path: dunce::canonicalize(path).unwrap(), pixels_per_cell: 256, ..Source::default() }
    }

    fn snapshot(sources: &[Source]) -> Snapshot {
        let indexes = sources.iter().map(|source| Arc::new(SourceIndex::build(&Packs::default(), source).unwrap()));
        Snapshot::new(indexes.collect())
    }

    fn query(text: &str) -> LibraryQuery {
        LibraryQuery {
            categories: vec![Category::Objects],
            query: text.into(),
            source: None,
            folder: None,
            sort: Sort::Relevance,
            recent: Vec::new(),
            collapse: false,
        }
    }

    fn names(sources: &[Source], query: &LibraryQuery) -> Vec<String> {
        let snapshot = snapshot(sources);
        let rows = search(&snapshot, sources, query).rows;
        rows.iter().map(|row| snapshot.asset(row.source, row.asset).name.clone()).collect()
    }

    fn collapsed(sources: &[Source], query: &LibraryQuery) -> Vec<(String, u32)> {
        let snapshot = snapshot(sources);
        let rows = search(&snapshot, sources, &LibraryQuery { collapse: true, ..query.clone() }).rows;
        rows.iter().map(|row| (snapshot.asset(row.source, row.asset).name.clone(), row.variants)).collect()
    }

    // The file name of the source each result came from.
    fn found_in(sources: &[Source], query: &LibraryQuery) -> Vec<String> {
        let snapshot = snapshot(sources);
        let rows = search(&snapshot, sources, query).rows;
        let file_name = |row: &Row| snapshot.sources[row.source].path.file_name().unwrap().to_owned();
        rows.iter().map(|row| file_name(row).to_string_lossy().into_owned()).collect()
    }

    fn furniture(dir: &Path) -> Source {
        folder_source(
            dir,
            &[
                "Furniture/Seating/Chair_Wood_A1_1x1.png",
                "Furniture/Seating/Chair_Stone_A1_1x1.png",
                "Furniture-Old/Chair_Rotten_A1_1x1.png",
                "Flora/Tree_Oak_A1_2x2.png",
                "Clutter/Bottle_A1_1x1.png",
            ],
        )
    }

    fn vines(dir: &Path) -> Source {
        folder_source(
            dir,
            &[
                "Vine_Green_A10_1x1.png",
                "Vine_Green_A2_1x1.png",
                "Vine_Green_A1_1x1.png",
                "Vine_Red_A1_1x1.png",
                "Barrel_A1_1x1.png",
            ],
        )
    }

    #[test]
    fn ranks_whole_words_in_the_name_first_and_tag_only_matches_last() {
        let dir = tempfile::tempdir().unwrap();
        let tags = r#"{"tags": {"[FA] Seating - Chairs": [
            "textures/objects/Furniture/Throne_Leather_Green_B1_1x2.png",
            "textures/objects/Furniture/Chair_Wood_A1_1x1.png",
        ]}}"#;
        let files = [
            "textures/objects/Furniture/Table_Chair_Set_A1_2x2.webp",
            "textures/objects/Furniture/Chair_Leg_Broken_A1_1x1.webp",
            "textures/objects/Furniture/Throne_Leather_Green_B1_1x2.webp",
            "textures/objects/Furniture/Armchair_Red_A1_1x1.webp",
            "textures/objects/Furniture/Chair_Wood_A1_1x1.webp",
            "textures/objects/Furniture/Barrel_A1_1x1.webp",
        ];
        let source = pack_source(&dir.path().join("Furniture.dungeondraft_pack"), &files, tags);

        assert_eq!(
            names(&[source], &query("chair")),
            [
                "Chair_Wood_A1_1x1",
                "Chair_Leg_Broken_A1_1x1",
                "Table_Chair_Set_A1_2x2",
                "Armchair_Red_A1_1x1",
                "Throne_Leather_Green_B1_1x2",
            ]
        );
    }

    #[test]
    fn every_word_must_match_in_the_name_or_a_folder() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [furniture(dir.path())];

        assert_eq!(names(&sources, &query("seating wood")), ["Chair_Wood_A1_1x1"]);
        let chairs = ["Chair_Rotten_A1_1x1", "Chair_Stone_A1_1x1", "Chair_Wood_A1_1x1"];
        assert_eq!(names(&sources, &query("furniture")), chairs);
        assert!(names(&sources, &query("clutter")).is_empty());
    }

    #[test]
    fn filters_by_size_and_leaves_out_words_after_a_minus() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [furniture(dir.path())];

        assert_eq!(names(&sources, &query("size:2x2")), ["Tree_Oak_A1_2x2"]);
        assert_eq!(names(&sources, &query("seating 1x1")), ["Chair_Stone_A1_1x1", "Chair_Wood_A1_1x1"]);
        assert_eq!(names(&sources, &query("chair -stone -rotten")), ["Chair_Wood_A1_1x1"]);
    }

    #[test]
    fn a_code_only_matches_that_exact_code() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [folder_source(dir.path(), &["Vine_A1_1x1.png", "Vine_A12_1x1.png", "Vine_B1_1x1.png"])];

        assert_eq!(names(&sources, &query("vine a1")), ["Vine_A1_1x1"]);
        assert_eq!(names(&sources, &query("-a12 -b1")), ["Vine_A1_1x1"]);
    }

    #[test]
    fn finds_synonyms_and_plurals() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [folder_source(dir.path(), &["Carpet_Red_A1_2x2.png", "Crate_Gray_A1_1x1.png"])];

        assert_eq!(names(&sources, &query("rugs")), ["Carpet_Red_A1_2x2"]);
        assert_eq!(names(&sources, &query("grey boxes")), ["Crate_Gray_A1_1x1"]);
    }

    #[test]
    fn keeps_sources_whose_file_name_holds_the_pack_text() {
        let dir = tempfile::tempdir().unwrap();
        let barrel = ["textures/objects/Barrel_A1_1x1.webp"];
        let sources = [
            pack_source(&dir.path().join("FA_Objects.dungeondraft_pack"), &barrel, "{}"),
            pack_source(&dir.path().join("Tom_Cartos.dungeondraft_pack"), &barrel, "{}"),
        ];

        assert_eq!(found_in(&sources, &query("barrel pack:Tom")), ["Tom_Cartos.dungeondraft_pack"]);
    }

    #[test]
    fn sorts_by_name_with_numbers_by_value_when_there_is_nothing_to_rank() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [folder_source(dir.path(), &["Barrel_10.png", "b/Barrel_2.png", "barrel_1.png"])];
        let by_name = LibraryQuery { sort: Sort::Name, ..query("barrel") };

        assert_eq!(names(&sources, &query("")), ["barrel_1", "Barrel_2", "Barrel_10"]);
        assert_eq!(names(&sources, &by_name), ["barrel_1", "Barrel_2", "Barrel_10"]);
    }

    #[test]
    fn keeps_the_newer_version_of_an_asset_in_two_versions_of_a_pack() {
        let dir = tempfile::tempdir().unwrap();
        let newer = ["textures/objects/Barrel_A1_1x1.webp"];
        let older = ["textures/objects/Barrel_A1_1x1.png", "textures/objects/Crate_Old_A1_1x1.png"];
        let mut sources = [
            pack_source(&dir.path().join("FA_Objects_A_v3.54.dungeondraft_pack"), &newer, "{}"),
            pack_source(&dir.path().join("FA_Objects_A_v3.53.dungeondraft_pack"), &older, "{}"),
        ];

        let newest = ["FA_Objects_A_v3.54.dungeondraft_pack", "FA_Objects_A_v3.53.dungeondraft_pack"];
        assert_eq!(names(&sources, &query("")), ["Barrel_A1_1x1", "Crate_Old_A1_1x1"]);
        assert_eq!(found_in(&sources, &query("")), newest);

        sources[0].excluded = true;
        assert_eq!(found_in(&sources, &query("barrel")), ["FA_Objects_A_v3.53.dungeondraft_pack"]);
        assert_eq!(search(&snapshot(&sources), &sources, &query("barrel")).excluded_matches, 0);
    }

    #[test]
    fn keeps_a_pattern_and_terrain_of_the_same_name_apart() {
        let dir = tempfile::tempdir().unwrap();
        let files = ["textures/patterns/Mud_A.png", "textures/patterns/Mud_B.png", "textures/terrain/Mud_A.png"];
        let sources = [
            pack_source(&dir.path().join("Ground_v1.0.dungeondraft_pack"), &files, "{}"),
            pack_source(&dir.path().join("Ground_v1.1.dungeondraft_pack"), &files, "{}"),
        ];
        let ground = LibraryQuery { categories: vec![Category::Patterns, Category::Terrain], ..query("mud") };

        assert_eq!(names(&sources, &ground), ["Mud_A", "Mud_A", "Mud_B"]);
        assert_eq!(found_in(&sources, &ground), ["Ground_v1.1.dungeondraft_pack"; 3]);
        assert_eq!(collapsed(&sources, &ground), [("Mud_A".into(), 2), ("Mud_A".into(), 1)]);
    }

    #[test]
    fn collapses_a_family_into_its_first_member_with_the_count() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [vines(dir.path())];

        let families = [("Vine_Green_A1_1x1".into(), 3), ("Vine_Red_A1_1x1".into(), 1)];
        assert_eq!(collapsed(&sources, &query("vine")), families);
        assert_eq!(collapsed(&sources, &query("vine a10")), [("Vine_Green_A10_1x1".into(), 3)]);
    }

    #[test]
    fn leaves_out_excluded_sources_and_folders_and_counts_what_they_hold() {
        let dir = tempfile::tempdir().unwrap();
        let mut sources = [furniture(&dir.path().join("furniture")), vines(&dir.path().join("vines"))];
        sources[0].excluded_folders = vec!["Furniture".into()];
        sources[1].excluded = true;

        let snapshot = snapshot(&sources);
        let found = search(&snapshot, &sources, &query("a1"));

        let shown: Vec<_> = found.rows.iter().map(|row| snapshot.asset(row.source, row.asset).name.as_str()).collect();
        assert_eq!(shown, ["Bottle_A1_1x1", "Chair_Rotten_A1_1x1", "Tree_Oak_A1_2x2"]);
        assert_eq!(found.excluded_matches, 5);
    }

    #[test]
    fn a_page_of_no_assets_still_counts_the_matches() {
        let dir = tempfile::tempdir().unwrap();
        let mut sources = [furniture(dir.path())];
        sources[0].excluded_folders = vec!["Flora".into()];

        let counted = page(&snapshot(&sources), &sources, &query("a1"), 0, 0);

        assert!(counted.assets.is_empty());
        assert_eq!((counted.total, counted.excluded_matches), (4, 1));
    }

    #[test]
    fn searches_a_source_on_its_own_even_when_it_is_excluded() {
        let dir = tempfile::tempdir().unwrap();
        let mut sources = [furniture(&dir.path().join("furniture")), vines(&dir.path().join("vines"))];
        sources[0].excluded = true;
        sources[0].excluded_folders = vec!["Furniture".into()];
        let only = LibraryQuery { source: Some(sources[0].path.clone()), ..query("chair") };

        let snapshot = snapshot(&sources);
        let found = search(&snapshot, &sources, &only);

        assert_eq!(found.rows.len(), 3);
        assert_eq!(found.excluded_matches, 0);
    }

    #[test]
    fn a_folder_narrows_the_search_to_it_and_its_subfolders() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [furniture(dir.path())];
        let source = Some(sources[0].path.clone());
        let folder = LibraryQuery { source, folder: Some("Furniture".into()), ..query("") };

        assert_eq!(names(&sources, &folder), ["Chair_Stone_A1_1x1", "Chair_Wood_A1_1x1"]);
    }

    #[test]
    fn a_range_runs_between_two_results_whichever_is_picked_first() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [vines(dir.path())];
        let snapshot = snapshot(&sources);
        let path = |name: &str| sources[0].path.join(name);
        let vines = query("vine");

        let forward = range(&snapshot, &sources, &vines, &path("Vine_Green_A2_1x1.png"), &path("Vine_Red_A1_1x1.png"));
        let backward = range(&snapshot, &sources, &vines, &path("Vine_Red_A1_1x1.png"), &path("Vine_Green_A2_1x1.png"));

        let between = [path("Vine_Green_A2_1x1.png"), path("Vine_Green_A10_1x1.png"), path("Vine_Red_A1_1x1.png")];
        assert_eq!(forward, between);
        assert_eq!(backward, between);
        let outside = range(&snapshot, &sources, &vines, &path("Barrel_A1_1x1.png"), &path("Vine_Red_A1_1x1.png"));
        assert!(outside.is_empty());
    }

    #[test]
    fn the_recent_sort_puts_recent_assets_first_and_keeps_them_when_collapsed() {
        let dir = tempfile::tempdir().unwrap();
        let sources = [vines(dir.path())];
        let recent = vec![sources[0].path.join("Vine_Green_A2_1x1.png"), sources[0].path.join("Barrel_A1_1x1.png")];
        let by_recent = LibraryQuery { sort: Sort::Recent, recent, ..query("") };

        assert_eq!(
            names(&sources, &by_recent),
            ["Vine_Green_A2_1x1", "Barrel_A1_1x1", "Vine_Green_A1_1x1", "Vine_Green_A10_1x1", "Vine_Red_A1_1x1"]
        );
        assert_eq!(
            collapsed(&sources, &by_recent),
            [("Vine_Green_A2_1x1".into(), 3), ("Barrel_A1_1x1".into(), 1), ("Vine_Red_A1_1x1".into(), 1)]
        );
    }
}
