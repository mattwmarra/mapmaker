use std::cmp::Reverse;
use std::iter;
use std::path::PathBuf;

use serde::Deserialize;

use crate::classify::Category;
use crate::index::{Asset, SourceIndex};
use crate::library::{Source, is_within};
use crate::tokens::{Token, tokens};

const SYNONYMS: [(&str, &str); 5] =
    [("gray", "grey"), ("rug", "carpet"), ("crate", "box"), ("torch", "lightsource"), ("pot", "pottery")];

const EXACT: u8 = 3;
const PREFIX: u8 = 2;
const PART: u8 = 1;
const HEAD_NOUN: u32 = 5;

#[derive(Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Sort {
    Relevance,
    Name,
    Recent,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryQuery {
    pub categories: Vec<Category>,
    pub query: String,
    pub source: Option<PathBuf>,
    pub folder: Option<String>,
    pub sort: Sort,
    pub recent: Vec<PathBuf>,
    pub collapse: bool,
}

#[derive(Debug, PartialEq)]
enum Term {
    // A word and its synonyms.
    Word(Vec<String>),
    Code(String),
    Size(String),
}

#[derive(Default)]
pub struct Terms {
    required: Vec<Term>,
    left_out: Vec<Term>,
    // Any of them will do, since an asset has one size and sits in one source.
    sizes: Vec<String>,
    packs: Vec<String>,
}

fn term(token: Token) -> Term {
    match token {
        Token::Word(word) => {
            let synonyms = SYNONYMS.iter().filter_map(|&(one, other)| {
                if word == one {
                    Some(other)
                } else if word == other {
                    Some(one)
                } else {
                    None
                }
            });
            Term::Word(iter::once(word.clone()).chain(synonyms.map(String::from)).collect())
        }
        Token::Code(code) => Term::Code(code),
        Token::Size(size) => Term::Size(size),
    }
}

impl Terms {
    pub fn parse(query: &str) -> Self {
        let mut terms = Self::default();
        // Words keep their case until they are split, so a query can be pasted from a CamelCase name.
        for part in query.split_whitespace() {
            let lower = part.to_lowercase();
            if let Some(size) = lower.strip_prefix("size:") {
                terms.sizes.push(size.to_string());
            } else if let Some(pack) = lower.strip_prefix("pack:") {
                terms.packs.push(pack.to_string());
            } else if let Some(word) = part.strip_prefix('-') {
                terms.left_out.extend(tokens(word).map(term));
            } else {
                for term in tokens(part).map(term) {
                    match term {
                        Term::Size(size) => terms.sizes.push(size),
                        term => terms.required.push(term),
                    }
                }
            }
        }
        terms
    }

    // Without words to rank by, a relevance sort falls back to name order.
    pub fn has_words(&self) -> bool {
        !self.required.is_empty()
    }
}

fn quality(word: &str, wanted: &str) -> u8 {
    if word == wanted {
        EXACT
    } else if word.starts_with(wanted) {
        PREFIX
    } else if wanted.len() >= 3 && word.contains(wanted) {
        PART
    } else {
        0
    }
}

fn best(qualities: &[u8], ids: &[u32]) -> u8 {
    ids.iter().map(|&id| qualities[id as usize]).max().unwrap_or(0)
}

// How well one term matches each word, tag and folder of a source, worked out once per search.
struct Matcher<'a> {
    term: &'a Term,
    words: Vec<u8>,
    tags: Vec<u8>,
    folders: Vec<u8>,
}

impl<'a> Matcher<'a> {
    fn new(term: &'a Term, index: &SourceIndex) -> Self {
        let words: Vec<u8> = match term {
            Term::Word(alternatives) => index
                .vocabulary
                .iter()
                .map(|word| alternatives.iter().map(|wanted| quality(word, wanted)).max().unwrap_or(0))
                .collect(),
            Term::Code(code) => index.vocabulary.iter().map(|word| if word == code { EXACT } else { 0 }).collect(),
            Term::Size(_) => Vec::new(),
        };
        let (tags, folders) = match term {
            Term::Word(_) => (
                index.tags.iter().map(|tag| best(&words, tag)).collect(),
                index.folders.iter().map(|folder| best(&words, &folder.words)).collect(),
            ),
            _ => (Vec::new(), Vec::new()),
        };
        Self { term, words, tags, folders }
    }

    // How well the name matches, and the score of the best match weighted name over tag over folder. A score of zero
    // means the term misses the asset.
    fn score(&self, asset: &Asset) -> (u8, u32) {
        let name = match self.term {
            Term::Word(_) => best(&self.words, &asset.words),
            Term::Code(_) => best(&self.words, &asset.codes),
            Term::Size(size) => if asset.size.as_ref() == Some(size) { EXACT } else { 0 },
        };
        if !matches!(self.term, Term::Word(_)) {
            return (name, u32::from(name) * 10);
        }
        let tag = asset.tags.iter().map(|&tag| self.tags[tag as usize]).max().unwrap_or(0);
        let folder = self.folders[asset.folder as usize];
        (name, (u32::from(name) * 10).max(u32::from(tag) * 2).max(u32::from(folder)))
    }
}

// Higher ranks first: every word found in the name, then the better matches, then the fewer words the name adds.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Relevance {
    pub in_name: bool,
    pub score: u32,
    pub fewer_extra: Reverse<usize>,
}

// What one source brings to a search.
pub struct Scope<'a> {
    pub index: &'a SourceIndex,
    // Left out of a search across the library, though its matches still count as excluded ones.
    pub excluded: bool,
    pub excluded_folders: Vec<bool>,
    pub in_folder: Vec<bool>,
    sizes: &'a [String],
    required: Vec<Matcher<'a>>,
    left_out: Vec<Matcher<'a>>,
}

impl<'a> Scope<'a> {
    // None when the query leaves the source out, or it is no longer in the library.
    pub fn new(index: &'a SourceIndex, settings: &[Source], query: &LibraryQuery, terms: &'a Terms) -> Option<Self> {
        let source = settings.iter().find(|s| s.path == index.path)?;
        if query.source.as_ref().is_some_and(|only| *only != index.path) {
            return None;
        }
        let file_name = index.path.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
        if !terms.packs.is_empty() && !terms.packs.iter().any(|pack| file_name.contains(pack.as_str())) {
            return None;
        }
        let whole_library = query.source.is_none();
        let folder = query.folder.as_deref().filter(|_| !whole_library);
        Some(Self {
            index,
            excluded: whole_library && source.excluded,
            excluded_folders: index
                .folders
                .iter()
                .map(|f| whole_library && source.excluded_folders.iter().any(|excluded| is_within(&f.path, excluded)))
                .collect(),
            in_folder: index.folders.iter().map(|f| folder.is_none_or(|folder| is_within(&f.path, folder))).collect(),
            sizes: &terms.sizes,
            required: terms.required.iter().map(|term| Matcher::new(term, index)).collect(),
            left_out: terms.left_out.iter().map(|term| Matcher::new(term, index)).collect(),
        })
    }

    pub fn relevance(&self, asset: &Asset) -> Option<Relevance> {
        if !self.sizes.is_empty() && !asset.size.as_ref().is_some_and(|size| self.sizes.contains(size)) {
            return None;
        }
        if self.left_out.iter().any(|matcher| matcher.score(asset).1 > 0) {
            return None;
        }
        let mut in_name = true;
        let mut score = 0;
        for matcher in &self.required {
            let (name, weighted) = matcher.score(asset);
            if weighted == 0 {
                return None;
            }
            in_name &= name > 0;
            score += weighted;
        }
        let words = || self.required.iter().filter(|matcher| matches!(matcher.term, Term::Word(_)));
        if asset.words.first().is_some_and(|&head| words().any(|matcher| matcher.words[head as usize] >= PREFIX)) {
            score += HEAD_NOUN;
        }
        let unmatched = |word: u32| words().all(|matcher| matcher.words[word as usize] == 0);
        let extra = asset.words.iter().filter(|&&word| unmatched(word)).count();
        Some(Relevance { in_name, score, fewer_extra: Reverse(extra) })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn word(text: &str) -> Term {
        Term::Word(vec![text.into()])
    }

    #[test]
    fn plain_words_are_required_and_split_like_names() {
        let terms = Terms::parse("Wooden_Chairs  HandAxe");

        assert_eq!(terms.required, [word("wooden"), word("chair"), word("hand"), word("axe")]);
    }

    #[test]
    fn reads_sizes_packs_and_left_out_words() {
        let terms = Terms::parse("barrel size:2x3 1x1 pack:FA_Objects -broken -a1");

        assert_eq!(terms.required, [word("barrel")]);
        assert_eq!(terms.sizes, ["2x3", "1x1"]);
        assert_eq!(terms.packs, ["fa_objects"]);
        assert_eq!(terms.left_out, [word("broken"), Term::Code("a1".into())]);
    }

    #[test]
    fn codes_and_lone_letters_are_searched_as_codes() {
        let terms = Terms::parse("vine A31 b");

        assert_eq!(terms.required, [word("vine"), Term::Code("a31".into()), Term::Code("b".into())]);
    }

    #[test]
    fn a_word_brings_its_synonyms_either_way_round() {
        assert_eq!(Terms::parse("grey").required, [Term::Word(vec!["grey".into(), "gray".into()])]);
        assert_eq!(Terms::parse("boxes").required, [Term::Word(vec!["box".into(), "crate".into()])]);
        assert_eq!(Terms::parse("torch").required, [Term::Word(vec!["torch".into(), "lightsource".into()])]);
    }
}
