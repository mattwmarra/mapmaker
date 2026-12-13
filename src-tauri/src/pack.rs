use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fs::{self, File};
use std::io::{self, BufReader, Read, Seek, SeekFrom};
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use serde::{Deserialize, Serialize};

use crate::library::is_image;

pub const PACK_EXTENSION: &str = "dungeondraft_pack";
// Objects are what DungeonDraft places as props, patterns the tiles it fills floors with, walls the strips it repeats
// along a wall and portals its doors and windows. The pack's other textures are terrain and paths.
pub const OBJECTS_DIR: &str = "textures/objects/";
pub const PATTERNS_DIR: &str = "textures/patterns/";
pub const WALLS_DIR: &str = "textures/walls/";
pub const PORTALS_DIR: &str = "textures/portals/";
const TAGS_FILE: &str = "data/default.dungeondraft_tags";
// Paths are short; anything longer means the file is not a pack, and would otherwise be a huge allocation.
const MAX_PATH_LENGTH: usize = 4096;

// A DungeonDraft pack is a Godot 3 PCK file: a header, an index of every file's path and place, then the files.
pub struct Pack {
    path: PathBuf,
    // When the file was last changed as of reading it, so a replaced pack is read again.
    modified: SystemTime,
    // Keyed by the path inside the pack, such as textures/objects/Barrel.webp.
    entries: HashMap<String, (u64, u64)>,
}

#[derive(Serialize)]
pub struct PackTag {
    name: String,
    paths: Vec<PathBuf>,
}

// DungeonDraft groups tags into sets, such as a Furniture set holding Beds, Chairs and Tables.
#[derive(Serialize)]
pub struct PackSet {
    name: String,
    tags: Vec<String>,
}

#[derive(Serialize)]
pub struct PackTags {
    tags: Vec<PackTag>,
    sets: Vec<PackSet>,
}

#[derive(Deserialize)]
struct TagFile {
    #[serde(default)]
    tags: BTreeMap<String, Vec<String>>,
    #[serde(default)]
    sets: BTreeMap<String, Vec<String>>,
}

fn invalid(message: impl Into<String>) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, message.into())
}

fn read_u32(reader: &mut impl Read) -> io::Result<u32> {
    let mut bytes = [0; 4];
    reader.read_exact(&mut bytes)?;
    Ok(u32::from_le_bytes(bytes))
}

fn read_u64(reader: &mut impl Read) -> io::Result<u64> {
    let mut bytes = [0; 8];
    reader.read_exact(&mut bytes)?;
    Ok(u64::from_le_bytes(bytes))
}

fn without_extension(path: &str) -> &str {
    path.rsplit_once('.').map_or(path, |(stem, _)| stem)
}

// Godot reads JSON loosely, and DungeonDraft's tag files lean on that with commas before closing brackets.
fn strip_trailing_commas(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut in_string = false;
    let mut escaped = false;
    for (i, &byte) in bytes.iter().enumerate() {
        if in_string {
            if escaped {
                escaped = false;
            } else if byte == b'\\' {
                escaped = true;
            } else if byte == b'"' {
                in_string = false;
            }
        } else if byte == b'"' {
            in_string = true;
        } else if byte == b',' {
            let next = bytes[i + 1..].iter().find(|b| !b.is_ascii_whitespace());
            if matches!(next, Some(b']' | b'}')) {
                continue;
            }
        }
        out.push(byte);
    }
    String::from_utf8(out).expect("only ASCII commas were removed")
}

impl Pack {
    pub fn open(path: &Path) -> io::Result<Self> {
        let file = File::open(path)?;
        let modified = file.metadata()?.modified()?;
        let mut file = BufReader::new(file);
        let mut magic = [0; 4];
        file.read_exact(&mut magic)?;
        if &magic != b"GDPC" {
            return Err(invalid(format!("{} is not a DungeonDraft pack", path.display())));
        }
        let version = read_u32(&mut file)?;
        if version != 1 {
            return Err(invalid(format!("Unsupported pack format version {version}")));
        }
        // The Godot version that wrote the pack, then 16 reserved words.
        file.seek_relative(3 * 4 + 16 * 4)?;
        let count = read_u32(&mut file)?;
        let mut entries = HashMap::new();
        for _ in 0..count {
            let length = read_u32(&mut file)? as usize;
            if length > MAX_PATH_LENGTH {
                return Err(invalid(format!("{} has a damaged file index", path.display())));
            }
            let mut name = vec![0; length];
            file.read_exact(&mut name)?;
            let offset = read_u64(&mut file)?;
            let size = read_u64(&mut file)?;
            // Each entry ends with an MD5 of the file, which is not needed to read it.
            file.seek_relative(16)?;
            let name = String::from_utf8_lossy(&name);
            // Files live under res://packs/<pack id>/; the copy of pack.json beside that folder is skipped.
            let inner = name.trim_end_matches('\0').strip_prefix("res://packs/").and_then(|rest| rest.split_once('/'));
            if let Some((_, inner)) = inner {
                entries.insert(inner.to_string(), (offset, size));
            }
        }
        Ok(Self { path: path.to_path_buf(), modified, entries })
    }

    pub fn read(&self, inner: &str) -> io::Result<Vec<u8>> {
        let &(offset, size) = self
            .entries
            .get(inner)
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, format!("{inner} is not in the pack")))?;
        let mut file = File::open(&self.path)?;
        file.seek(SeekFrom::Start(offset))?;
        let mut bytes = vec![0; size as usize];
        file.read_exact(&mut bytes)?;
        Ok(bytes)
    }

    pub fn images(&self, dir: &str) -> Vec<&str> {
        let mut images: Vec<&str> = self
            .entries
            .keys()
            .map(String::as_str)
            .filter(|inner| inner.starts_with(dir) && is_image(Path::new(inner)))
            .collect();
        images.sort_unstable();
        images
    }

    // Tags without any asset in the pack are left out, along with sets left empty by that.
    pub fn tags(&self) -> io::Result<PackTags> {
        if !self.entries.contains_key(TAGS_FILE) {
            return Ok(PackTags { tags: Vec::new(), sets: Vec::new() });
        }
        let text = String::from_utf8_lossy(&self.read(TAGS_FILE)?).into_owned();
        let file: TagFile = serde_json::from_str(&strip_trailing_commas(&text)).map_err(|e| invalid(e.to_string()))?;
        // Tag files name images as they were before packing, often .png where the pack holds .webp.
        let objects: HashMap<&str, &str> = self.images(OBJECTS_DIR).into_iter().map(|inner| (without_extension(inner), inner)).collect();
        let tags: Vec<PackTag> = file
            .tags
            .into_iter()
            .map(|(name, tagged)| {
                let members: BTreeSet<&str> =
                    tagged.iter().filter_map(|t| objects.get(without_extension(t)).copied()).collect();
                PackTag { name, paths: members.into_iter().map(|inner| self.path.join(inner)).collect() }
            })
            .filter(|tag| !tag.paths.is_empty())
            .collect();
        let sets = file
            .sets
            .into_iter()
            .map(|(name, set_tags)| PackSet {
                name,
                tags: set_tags.into_iter().filter(|t| tags.iter().any(|tag| &tag.name == t)).collect(),
            })
            .filter(|set| !set.tags.is_empty())
            .collect();
        Ok(PackTags { tags, sets })
    }
}

// A pack's assets are addressed as if the pack were a folder: the pack's path, then the path inside it.
pub fn split_pack_path(path: &Path) -> Option<(&Path, String)> {
    let pack = path
        .ancestors()
        .skip(1)
        .find(|a| a.extension().is_some_and(|ext| ext.eq_ignore_ascii_case(PACK_EXTENSION)))?;
    let rest = path.strip_prefix(pack).ok()?;
    if !rest.components().all(|c| matches!(c, Component::Normal(_))) {
        return None;
    }
    let inner: Vec<_> = rest.components().map(|c| c.as_os_str().to_string_lossy()).collect();
    Some((pack, inner.join("/")))
}

pub fn is_pack(path: &Path) -> bool {
    path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case(PACK_EXTENSION))
}

// Reading an index means reading every entry, which takes a moment for a large pack, so each is read once.
#[derive(Clone, Default)]
pub struct Packs(Arc<Mutex<HashMap<PathBuf, Arc<Pack>>>>);

impl Packs {
    // Opened by its canonical path, the same one the library keeps, so asset paths built from the pack match the
    // library's however the caller spelled the path.
    pub fn get(&self, path: &Path) -> io::Result<Arc<Pack>> {
        let path = dunce::canonicalize(path)?;
        let modified = fs::metadata(&path)?.modified()?;
        let mut packs = self.0.lock().unwrap();
        if let Some(pack) = packs.get(&path)
            && pack.modified == modified
        {
            return Ok(pack.clone());
        }
        let pack = Arc::new(Pack::open(&path)?);
        packs.insert(path, pack.clone());
        Ok(pack)
    }
}

pub fn read_asset(packs: &Packs, path: &Path) -> io::Result<Vec<u8>> {
    match split_pack_path(path) {
        Some((pack, inner)) => packs.get(pack)?.read(&inner),
        None => fs::read(path),
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::io::Write;

    // Writes a pack the way DungeonDraft does, with every file under res://packs/<id>/.
    pub fn write_pack(path: &Path, files: &[(&str, &[u8])]) {
        let names: Vec<String> = files.iter().map(|(name, _)| format!("res://packs/TEST01/{name}")).collect();
        let index_size: usize = names.iter().map(|n| 4 + n.len() + 8 + 8 + 16).sum();
        let mut offset = (4 + 4 + 12 + 64 + 4 + index_size) as u64;
        let mut out = Vec::new();
        out.extend_from_slice(b"GDPC");
        out.extend_from_slice(&1u32.to_le_bytes());
        for word in [3u32, 4, 2].into_iter().chain([0; 16]) {
            out.extend_from_slice(&word.to_le_bytes());
        }
        out.extend_from_slice(&(files.len() as u32).to_le_bytes());
        for (name, (_, bytes)) in names.iter().zip(files) {
            out.extend_from_slice(&(name.len() as u32).to_le_bytes());
            out.extend_from_slice(name.as_bytes());
            out.extend_from_slice(&offset.to_le_bytes());
            out.extend_from_slice(&(bytes.len() as u64).to_le_bytes());
            out.extend_from_slice(&[0; 16]);
            offset += bytes.len() as u64;
        }
        for (_, bytes) in files {
            out.extend_from_slice(bytes);
        }
        File::create(path).unwrap().write_all(&out).unwrap();
    }

    const TAGS: &str = r#"{
        "tags": {
            "Barrels": ["textures/objects/Barrel.png", "textures/objects/Keg.png",],
            "Crates": ["textures/objects/Crates/Crate.png"],
            "Unused, really": [],
        },
        "sets": { "Storage": ["Barrels", "Crates",], },
    }"#;

    fn sample_pack(dir: &Path) -> PathBuf {
        let path = dir.join("Props.dungeondraft_pack");
        write_pack(
            &path,
            &[
                ("pack.json", b"{}"),
                ("textures/objects/Barrel.webp", b"barrel"),
                ("textures/objects/Crates/Crate.webp", b"crate"),
                ("textures/terrain/Grass.webp", b"grass"),
                (TAGS_FILE, TAGS.as_bytes()),
            ],
        );
        path
    }

    #[test]
    fn lists_object_images_and_reads_them_from_the_pack() {
        let dir = tempfile::tempdir().unwrap();
        let pack = Pack::open(&sample_pack(dir.path())).unwrap();

        assert_eq!(pack.images(OBJECTS_DIR), ["textures/objects/Barrel.webp", "textures/objects/Crates/Crate.webp"]);
        assert_eq!(pack.read("textures/objects/Crates/Crate.webp").unwrap(), b"crate");
    }

    #[test]
    fn matches_tagged_assets_whatever_their_extension_and_drops_empty_tags() {
        let dir = tempfile::tempdir().unwrap();
        let path = sample_pack(dir.path());
        let PackTags { tags, sets } = Pack::open(&path).unwrap().tags().unwrap();

        let found: Vec<_> = tags.iter().map(|t| (t.name.as_str(), t.paths.clone())).collect();
        assert_eq!(
            found,
            [
                ("Barrels", vec![path.join("textures/objects/Barrel.webp")]),
                ("Crates", vec![path.join("textures/objects/Crates/Crate.webp")]),
            ]
        );
        assert_eq!(sets.len(), 1);
        assert_eq!((sets[0].name.as_str(), sets[0].tags.clone()), ("Storage", vec!["Barrels".into(), "Crates".into()]));
    }

    #[test]
    fn reads_assets_through_a_path_into_the_pack() {
        let dir = tempfile::tempdir().unwrap();
        let path = sample_pack(dir.path());

        let bytes = read_asset(&Packs::default(), &path.join("textures/objects/Barrel.webp")).unwrap();

        assert_eq!(bytes, b"barrel");
    }

    #[test]
    fn refuses_paths_that_climb_out_of_a_pack() {
        let pack = Path::new("C:/maps/Props.dungeondraft_pack");

        assert_eq!(split_pack_path(&pack.join("textures/objects/a.webp")).unwrap().1, "textures/objects/a.webp");
        assert!(split_pack_path(&pack.join("../secret.png")).is_none());
        assert!(split_pack_path(pack).is_none());
    }

    #[test]
    fn rejects_files_that_are_not_packs() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("fake.dungeondraft_pack");
        fs::write(&path, b"PK\x03\x04 not a pack").unwrap();

        assert!(Pack::open(&path).is_err());
    }

    #[test]
    fn drops_only_commas_that_close_a_list_or_object() {
        assert_eq!(strip_trailing_commas(r#"{"a, ]": [1, 2, ], }"#), r#"{"a, ]": [1, 2 ] }"#);
    }
}
