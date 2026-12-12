use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use image::{ImageFormat, ImageResult};

use crate::pack::{Packs, read_asset, split_pack_path};

const THUMBNAIL_SIZE: u32 = 128;

pub struct Thumbnails {
    dir: PathBuf,
}

impl Thumbnails {
    pub fn new(dir: PathBuf) -> Self {
        Self { dir }
    }

    // Keyed on size and modified time as well as path, so an edited image gets a fresh thumbnail. An image in a pack
    // goes by the pack's file.
    pub fn get(&self, image_path: &Path, packs: &Packs) -> ImageResult<Vec<u8>> {
        let file = split_pack_path(image_path).map_or(image_path, |(pack, _)| pack);
        let meta = fs::metadata(file)?;
        let modified = meta.modified()?.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs());
        let key = blake3::hash(format!("{}|{}|{}", image_path.display(), meta.len(), modified).as_bytes());
        let cached = self.dir.join(format!("{}.png", key.to_hex()));
        if let Ok(bytes) = fs::read(&cached) {
            return Ok(bytes);
        }

        let mut bytes = Vec::new();
        image::load_from_memory(&read_asset(packs, image_path)?)?
            .thumbnail(THUMBNAIL_SIZE, THUMBNAIL_SIZE)
            .write_to(&mut Cursor::new(&mut bytes), ImageFormat::Png)?;
        fs::create_dir_all(&self.dir)?;
        fs::write(&cached, &bytes)?;
        Ok(bytes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{GenericImageView, RgbaImage};

    #[test]
    fn shrinks_large_images_and_keeps_aspect_ratio() {
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("rug_2x1.png");
        RgbaImage::new(400, 200).save(&source).unwrap();
        let thumbnails = Thumbnails::new(dir.path().join("cache"));

        let bytes = thumbnails.get(&source, &Packs::default()).unwrap();

        assert_eq!(image::load_from_memory(&bytes).unwrap().dimensions(), (128, 64));
    }
}
