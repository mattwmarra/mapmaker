use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

// What an image is for: objects are placed as stamps, patterns tile across floors, terrain blends softly in paint
// layers, paths run along a drawn curve, walls repeat along a structure's walls and doors and windows sit in them. Other
// covers DungeonDraft's lights and tilesets, which no tool uses.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Category {
    Objects,
    Patterns,
    Terrain,
    Paths,
    Walls,
    Doors,
    Windows,
    Other,
}

// DungeonDraft keeps doors and windows together under portals, told apart only by their folder or file names.
fn portal(path: &str) -> Category {
    if path.to_lowercase().contains("window") { Category::Windows } else { Category::Doors }
}

fn pack_dir(dir: &str, below: &str) -> Option<Category> {
    let category = match dir.to_lowercase().as_str() {
        "objects" => Category::Objects,
        "patterns" => Category::Patterns,
        "terrain" => Category::Terrain,
        "paths" => Category::Paths,
        "walls" => Category::Walls,
        "portals" => portal(below),
        "lights" | "tilesets" | "caves" | "materials" => Category::Other,
        _ => return None,
    };
    Some(category)
}

// Split on anything but letters, so "Doors_02" and "Castle Doors" both hold the word "doors".
fn words(name: &str) -> impl Iterator<Item = String> + '_ {
    name.split(|c: char| !c.is_alphabetic()).filter(|w| !w.is_empty()).map(str::to_lowercase)
}

fn opening_word(folder: &str, path: &str) -> Option<Category> {
    words(folder).find_map(|word| match word.as_str() {
        "door" | "doors" | "portal" | "portals" => Some(portal(path)),
        "window" | "windows" => Some(Category::Windows),
        _ => None,
    })
}

fn art_word(folder: &str) -> Option<Category> {
    words(folder).find_map(|word| match word.as_str() {
        "wall" | "walls" => Some(Category::Walls),
        "pattern" | "patterns" | "texture" | "textures" | "tile" | "tiles" | "seamless" | "floor" | "floors" | "ground" => {
            Some(Category::Patterns)
        }
        "terrain" => Some(Category::Terrain),
        "path" | "paths" => Some(Category::Paths),
        _ => None,
    })
}

// DungeonDraft names objects by how many squares they cover, such as Torch_1x1.
fn has_size_suffix(stem: &str) -> bool {
    let Some((_, size)) = stem.rsplit_once('_') else {
        return false;
    };
    let Some((across, down)) = size.split_once(['x', 'X']) else {
        return false;
    };
    let digits = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit());
    digits(across) && digits(down)
}

// Sorts an image by its path inside the source, with forward slashes. The first rule that fits wins: the kind the user
// set on its folder or the nearest folder above, DungeonDraft's layout, a door or window folder, an object's size in
// its name, words in its folders, then its file type. Folder words are read from the deepest folder up.
pub fn classify(relative: &str, folder_kinds: &BTreeMap<String, Category>) -> Category {
    let (folder, file) = relative.rsplit_once('/').unwrap_or(("", relative));

    let mut at = folder;
    loop {
        if let Some(&kind) = folder_kinds.get(at) {
            return kind;
        }
        if at.is_empty() {
            break;
        }
        at = at.rsplit_once('/').map_or("", |(parent, _)| parent);
    }

    let folders: Vec<&str> = folder.split('/').filter(|f| !f.is_empty()).collect();
    if let Some(i) = folders.iter().position(|f| f.eq_ignore_ascii_case("textures"))
        && let Some(dir) = folders.get(i + 1)
        && let Some(kind) = pack_dir(dir, &[&folders[i + 2..], &[file]].concat().join("/"))
    {
        return kind;
    }

    if let Some(kind) = folders.iter().rev().find_map(|f| opening_word(f, relative)) {
        return kind;
    }

    let (stem, extension) = file.rsplit_once('.').unwrap_or((file, ""));
    if has_size_suffix(stem) {
        return Category::Objects;
    }

    if let Some(kind) = folders.iter().rev().find_map(|f| art_word(f)) {
        return kind;
    }

    if extension.eq_ignore_ascii_case("jpg") || extension.eq_ignore_ascii_case("jpeg") {
        return Category::Patterns;
    }
    Category::Objects
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sorts_images_by_where_they_sit_and_what_they_are_called() {
        let cases = [
            ("textures/objects/Crates/Crate_2x2.webp", Category::Objects),
            ("textures/patterns/normal/Wood/Planks_A.webp", Category::Patterns),
            ("textures/terrain/Mud.png", Category::Terrain),
            ("textures/walls/Brick_A.png", Category::Walls),
            ("textures/portals/Doors/Door_Wood_A_1x1.webp", Category::Doors),
            ("textures/portals/Window_Glass_A_1x1.webp", Category::Windows),
            ("textures/paths/Road.png", Category::Paths),
            ("textures/tilesets/simple/Cave.png", Category::Other),
            ("Castle Pack/textures/walls/Stone.png", Category::Walls),
            ("Wooden Doors/Oak_Door.png", Category::Doors),
            ("Castle/Windows/Arch.png", Category::Windows),
            ("Portals/Arched Window.png", Category::Windows),
            ("Wall_Decor/Torch_1x1.png", Category::Objects),
            ("Doors/Hinge_1x1.png", Category::Doors),
            ("Walls/Stone.png", Category::Walls),
            ("Floors/Wood.png", Category::Patterns),
            ("Seamless/Grass.webp", Category::Patterns),
            ("Terrain/Mud.png", Category::Terrain),
            ("Paths/River.png", Category::Paths),
            ("Tiles2/Slate.png", Category::Patterns),
            ("Doorknobs/Brass.png", Category::Objects),
            ("Walls/Floor Tiles/Slate.png", Category::Patterns),
            ("Photos/Grass.JPG", Category::Patterns),
            ("Trees/Oak.png", Category::Objects),
            ("Barrel.png", Category::Objects),
        ];

        for (path, expected) in cases {
            assert_eq!(classify(path, &BTreeMap::new()), expected, "{path}");
        }
    }

    #[test]
    fn a_kind_set_on_a_folder_wins_and_carries_to_its_subfolders() {
        let folder_kinds = BTreeMap::from([
            ("Props".to_string(), Category::Patterns),
            ("Props/Rugs".to_string(), Category::Objects),
            ("".to_string(), Category::Walls),
        ]);

        assert_eq!(classify("Props/Barrel_1x1.png", &folder_kinds), Category::Patterns);
        assert_eq!(classify("Props/Stone/Floor.png", &folder_kinds), Category::Patterns);
        assert_eq!(classify("Props/Rugs/Red.jpg", &folder_kinds), Category::Objects);
        assert_eq!(classify("Doors/Oak.png", &folder_kinds), Category::Walls);
        assert_eq!(classify("Loose.png", &folder_kinds), Category::Walls);
    }
}
