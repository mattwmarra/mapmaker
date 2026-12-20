use std::fs;
use std::io;
use std::path::Path;

use serde::Serialize;
use serde::de::DeserializeOwned;

// A missing file means the app starts afresh. One that can't be read is set aside rather than left where the next save
// would write over it, so whatever it holds, such as months of asset groups, can still be recovered by hand.
pub fn load<T: DeserializeOwned + Default>(path: &Path) -> T {
    let json = match fs::read_to_string(path) {
        Ok(json) => json,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return T::default(),
        Err(e) => return set_aside(path, &e.to_string()),
    };
    serde_json::from_str(&json).unwrap_or_else(|e| set_aside(path, &e.to_string()))
}

fn set_aside<T: Default>(path: &Path, reason: &str) -> T {
    let unreadable = path.with_extension("unreadable.json");
    eprintln!("{} could not be read ({reason}), moving it to {}", path.display(), unreadable.display());
    if let Err(e) = fs::rename(path, &unreadable) {
        eprintln!("{} could not be moved: {e}", path.display());
    }
    T::default()
}

pub fn save(path: &Path, value: &impl Serialize) -> io::Result<()> {
    write_whole(path, &serde_json::to_string_pretty(value)?)
}

// Written beside the target first, so a crash mid-write never leaves a half-written file behind.
pub fn write_whole(path: &Path, contents: &str) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let partial = path.with_extension("partial");
    fs::write(&partial, contents)?;
    fs::rename(&partial, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn starts_from_the_default_without_a_file() {
        let dir = tempfile::tempdir().unwrap();
        let names: Vec<String> = load(&dir.path().join("names.json"));
        assert!(names.is_empty());
    }

    #[test]
    fn reads_back_what_it_saved_without_leaving_a_partial_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings/names.json");

        save(&path, &vec!["oak", "ash"]).unwrap();

        assert_eq!(load::<Vec<String>>(&path), ["oak", "ash"]);
        assert!(!path.with_extension("partial").exists());
    }

    #[test]
    fn sets_aside_a_file_it_cannot_read_instead_of_losing_it() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("groups.json");
        fs::write(&path, r#"[{"id":"trees","name":"Tre"#).unwrap();

        let groups: Vec<String> = load(&path);
        save(&path, &groups).unwrap();

        assert!(groups.is_empty());
        assert_eq!(fs::read_to_string(dir.path().join("groups.unreadable.json")).unwrap(), r#"[{"id":"trees","name":"Tre"#);
    }
}
