use std::path::Path;

// What a name, tag or folder holds once split up for searching.
#[derive(Debug, PartialEq)]
pub enum Token {
    Word(String),
    // A variant code such as A1 or 07, or a lone letter, which tells the images of one thing apart.
    Code(String),
    // An object's footprint in squares, such as 2x3.
    Size(String),
}

// Splits between the words of CamelCase, so HandAxe gives Hand and Axe, and an acronym keeps to itself, so FAChair
// gives FA and Chair.
fn camel_words(piece: &str) -> Vec<&str> {
    let chars: Vec<(usize, char)> = piece.char_indices().collect();
    let mut words = Vec::new();
    let mut start = 0;
    for i in 1..chars.len() {
        let (at, c) = chars[i];
        let previous = chars[i - 1].1;
        let next_is_lower = chars.get(i + 1).is_some_and(|&(_, next)| next.is_lowercase());
        if c.is_uppercase() && (previous.is_lowercase() || previous.is_uppercase() && next_is_lower) {
            words.push(&piece[start..at]);
            start = at;
        }
    }
    words.push(&piece[start..]);
    words
}

fn pieces(text: &str) -> impl Iterator<Item = &str> {
    text.split(|c: char| !c.is_alphanumeric()).filter(|piece| !piece.is_empty()).flat_map(camel_words)
}

fn is_number(text: &str) -> bool {
    !text.is_empty() && text.chars().all(|c| c.is_ascii_digit())
}

fn is_size(piece: &str) -> bool {
    piece.split_once('x').is_some_and(|(across, down)| is_number(across) && is_number(down))
}

fn is_code(piece: &str) -> bool {
    let letter = |c: char| c.is_ascii_lowercase();
    let digits = piece.strip_prefix(letter).unwrap_or(piece);
    let digits = digits.strip_suffix(letter).unwrap_or(digits);
    is_number(digits) || piece.chars().count() == 1 && piece.chars().all(char::is_alphabetic)
}

// Chairs, Boxes and Berries are found by chair, box and berry. Words that only look plural, such as Glass or Cactus,
// are left alone.
pub fn singular(word: &str) -> String {
    if let Some(stem) = word.strip_suffix("ies")
        && stem.len() > 1
    {
        return format!("{stem}y");
    }
    if let Some(stem) = word.strip_suffix("es")
        && ["ss", "x", "z", "ch", "sh"].iter().any(|end| stem.ends_with(end))
    {
        return stem.to_string();
    }
    if let Some(stem) = word.strip_suffix('s')
        && stem.len() > 2
        && !["s", "u", "i"].iter().any(|end| stem.ends_with(end))
    {
        return stem.to_string();
    }
    word.to_string()
}

pub fn tokens(text: &str) -> impl Iterator<Item = Token> {
    pieces(text).map(|piece| {
        let piece = piece.to_lowercase();
        if is_size(&piece) {
            Token::Size(piece)
        } else if is_code(&piece) {
            Token::Code(piece)
        } else {
            Token::Word(singular(&piece))
        }
    })
}

pub fn words(text: &str) -> impl Iterator<Item = String> {
    tokens(text).filter_map(|token| match token {
        Token::Word(word) => Some(word),
        _ => None,
    })
}

// The name with what tells the variants of one thing apart taken out: codes, the size, Lit or Unlit and trailing
// numbers. Colors and materials stay, since picking between them is a real choice.
pub fn family_key(name: &str) -> String {
    let words: Vec<String> = pieces(name)
        .map(str::to_lowercase)
        .filter(|piece| !is_size(piece) && !is_code(piece) && piece != "lit" && piece != "unlit")
        .map(|piece| piece.trim_end_matches(|c: char| c.is_ascii_digit()).to_string())
        .filter(|piece| !piece.is_empty())
        .collect();
    words.join("_")
}

// Sorts the way the browser's Intl.Collator does with numeric on: case ignored, numbers by their value, punctuation
// before digits and digits before letters.
pub fn natural_key(text: &str) -> Vec<u8> {
    let mut key = Vec::with_capacity(text.len() + 4);
    let mut chars = text.chars().peekable();
    let mut buffer = [0; 4];
    while let Some(c) = chars.next() {
        if c.is_ascii_digit() {
            let mut digits = String::from(c);
            while let Some(&next) = chars.peek()
                && next.is_ascii_digit()
            {
                digits.push(next);
                chars.next();
            }
            let digits = digits.trim_start_matches('0');
            key.push(2);
            key.push(digits.len().min(u8::MAX as usize) as u8);
            key.extend(digits.bytes());
        } else if c.is_alphanumeric() {
            for lower in c.to_lowercase() {
                key.extend(lower.encode_utf8(&mut buffer).bytes());
            }
        } else {
            key.push(1);
            key.extend(c.encode_utf8(&mut buffer).bytes());
        }
    }
    key
}

// The version in a pack's file name, such as 3.54 in FA_Objects_A_v3.54.dungeondraft_pack.
pub fn pack_version(path: &Path) -> Option<(u32, u32)> {
    let name = path.file_name()?.to_str()?.to_lowercase();
    let number = |text: &str| {
        let end = text.find(|c: char| !c.is_ascii_digit()).unwrap_or(text.len());
        Some((text[..end].parse::<u32>().ok()?, end))
    };
    name.match_indices("_v")
        .filter_map(|(at, _)| {
            let rest = &name[at + 2..];
            let (major, end) = number(rest)?;
            let (minor, _) = number(rest[end..].strip_prefix('.')?)?;
            Some((major, minor))
        })
        .last()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn word(text: &str) -> Token {
        Token::Word(text.into())
    }

    fn code(text: &str) -> Token {
        Token::Code(text.into())
    }

    #[test]
    fn splits_names_on_underscores_and_camel_case() {
        let found: Vec<_> = tokens("Throne_Leather_DarkBrown HandAxe-Wood/FAChair").collect();

        let expected = ["throne", "leather", "dark", "brown", "hand", "axe", "wood", "fa", "chair"].map(word);
        assert_eq!(found, expected);
    }

    #[test]
    fn reads_sizes_and_variant_codes_apart_from_words() {
        let found: Vec<_> = tokens("Boulder_Stone_D17_2x3").collect();
        assert_eq!(found, [word("boulder"), word("stone"), code("d17"), Token::Size("2x3".into())]);

        let found: Vec<_> = tokens("Stone_Tiles_Cracked_D3_Z_01").collect();
        assert_eq!(found, [word("stone"), word("tile"), word("cracked"), code("d3"), code("z"), code("01")]);

        let found: Vec<_> = tokens("PatternA").collect();
        assert_eq!(found, [word("pattern"), code("a")]);
    }

    #[test]
    fn folds_plurals_to_the_word_they_count() {
        let cases = [
            ("chairs", "chair"),
            ("boxes", "box"),
            ("torches", "torch"),
            ("glasses", "glass"),
            ("berries", "berry"),
            ("houses", "house"),
            ("lightsources", "lightsource"),
            ("glass", "glass"),
            ("cactus", "cactus"),
            ("gas", "gas"),
            ("pies", "pie"),
        ];

        for (plural, single) in cases {
            assert_eq!(singular(plural), single, "{plural}");
        }
    }

    #[test]
    fn a_family_drops_codes_sizes_lighting_and_trailing_numbers_but_keeps_colors() {
        assert_eq!(family_key("Vine_Green_A31_1x2"), "vine_green");
        assert_eq!(family_key("Vine_Green_A1_2x2"), "vine_green");
        assert_eq!(family_key("Vine_Red_A1_1x2"), "vine_red");
        assert_eq!(family_key("Torch_Wall_Lit_B2_1x1"), family_key("Torch_Wall_Unlit_B1_1x1"));
        assert_eq!(family_key("Tree02"), "tree");
        assert_eq!(family_key("Gravel_01_E"), "gravel");
    }

    #[test]
    fn natural_order_compares_numbers_by_value_and_ignores_case() {
        let mut names = ["barrel_10", "Barrel_2", "barrel", "Barrel_A", "BarrelStack", "Barrel_02b"];

        names.sort_by_key(|name| natural_key(name));

        assert_eq!(names, ["barrel", "Barrel_2", "Barrel_02b", "barrel_10", "Barrel_A", "BarrelStack"]);
    }

    #[test]
    fn reads_the_version_from_a_packs_file_name() {
        assert_eq!(pack_version(Path::new("C:/packs/FA_Objects_A_v3.54.dungeondraft_pack")), Some((3, 54)));
        assert_eq!(pack_version(Path::new("C:/packs/Vines_V2.1.dungeondraft_pack")), Some((2, 1)));
        assert_eq!(pack_version(Path::new("C:/packs/Furniture.dungeondraft_pack")), None);
    }
}
