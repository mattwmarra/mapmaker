use std::fs::File;
use std::io::{BufWriter, Seek, Write};
use std::path::PathBuf;
use std::sync::Mutex;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::PngEncoder;
use image::codecs::webp::WebPEncoder;
use image::{DynamicImage, ExtendedColorType, ImageEncoder, ImageResult, RgbaImage};
use serde::Deserialize;
use tauri::State;
use tauri::ipc::{InvokeBody, Request};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

// The map image being put together tile by tile, since the GPU cannot render a large map in one piece.
#[derive(Default)]
pub struct ExportImage(pub Mutex<Option<RgbaImage>>);

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ImageFormat {
    Png,
    Jpeg,
    Webp,
}

// Rows are copied whole. A tile can come back a pixel larger than asked from rounding, so it is clipped to the image.
fn paste_tile(image: &mut RgbaImage, x: u32, y: u32, width: u32, pixels: &[u8]) {
    let image_width = image.width() as usize;
    let image_height = image.height() as usize;
    let (x, y, width) = (x as usize, y as usize, width as usize);
    let copied = width.min(image_width.saturating_sub(x)) * 4;
    let buffer: &mut [u8] = image;
    for (row, line) in pixels.chunks_exact(width * 4).enumerate() {
        if y + row >= image_height {
            break;
        }
        let start = ((y + row) * image_width + x) * 4;
        buffer[start..start + copied].copy_from_slice(&line[..copied]);
    }
}

// JPEG has no alpha channel. WEBP is lossless, the only kind the image crate writes.
fn encode(image: RgbaImage, format: ImageFormat, quality: u8, out: impl Write) -> ImageResult<()> {
    let (width, height) = image.dimensions();
    match format {
        ImageFormat::Png => PngEncoder::new(out).write_image(&image, width, height, ExtendedColorType::Rgba8),
        ImageFormat::Webp => WebPEncoder::new_lossless(out).write_image(&image, width, height, ExtendedColorType::Rgba8),
        ImageFormat::Jpeg => {
            let rgb = DynamicImage::ImageRgba8(image).into_rgb8();
            JpegEncoder::new_with_quality(out, quality).write_image(&rgb, width, height, ExtendedColorType::Rgb8)
        }
    }
}

// A UniversalVTT file carries its map image inline, as a base64 PNG.
fn embed_image(mut vtt: serde_json::Value, image: RgbaImage) -> ImageResult<serde_json::Value> {
    let mut png = Vec::new();
    encode(image, ImageFormat::Png, 100, &mut png)?;
    vtt["image"] = serde_json::Value::String(STANDARD.encode(png));
    Ok(vtt)
}

// A Foundry scene beside its map image, in the folders they go in under Foundry's Data folder, so the scene's
// background path finds the image once the zip is extracted there.
fn write_foundry_zip(out: impl Write + Seek, scene: &serde_json::Value, image_path: &str, image: RgbaImage) -> Result<(), String> {
    let mut webp = Vec::new();
    encode(image, ImageFormat::Webp, 100, &mut webp).map_err(|e| e.to_string())?;
    let scene_path = match image_path.rsplit_once('/') {
        Some((folder, _)) => format!("{folder}/scene.json"),
        None => "scene.json".to_string(),
    };
    let mut zip = ZipWriter::new(out);
    // The image is already compressed, so deflating it again only costs time.
    zip.start_file(image_path, SimpleFileOptions::default().compression_method(CompressionMethod::Stored))
        .map_err(|e| e.to_string())?;
    zip.write_all(&webp).map_err(|e| e.to_string())?;
    zip.start_file(scene_path, SimpleFileOptions::default()).map_err(|e| e.to_string())?;
    serde_json::to_writer(&mut zip, scene).map_err(|e| e.to_string())?;
    zip.finish().map_err(|e| e.to_string())?;
    Ok(())
}

fn header(request: &Request, name: &str) -> Result<u32, String> {
    request
        .headers()
        .get(name)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse().ok())
        .ok_or_else(|| format!("Tile is missing its {name}"))
}

pub fn take_image(image: &State<ExportImage>) -> Result<RgbaImage, String> {
    image.0.lock().unwrap().take().ok_or_else(|| "No export in progress".to_string())
}

#[tauri::command]
pub fn begin_export(image: State<ExportImage>, width: u32, height: u32) {
    *image.0.lock().unwrap() = Some(RgbaImage::new(width, height));
}

// Tiles arrive as raw bytes, since a JSON array of millions of numbers is far slower to send.
#[tauri::command(async)]
pub fn export_tile(image: State<ExportImage>, request: Request) -> Result<(), String> {
    let InvokeBody::Raw(pixels) = request.body() else {
        return Err("Tile pixels must be sent as raw bytes".to_string());
    };
    let (x, y, width) = (header(&request, "x")?, header(&request, "y")?, header(&request, "width")?);
    let mut guard = image.0.lock().unwrap();
    let canvas = guard.as_mut().ok_or("No export in progress")?;
    paste_tile(canvas, x, y, width, pixels);
    Ok(())
}

#[tauri::command(async)]
pub fn finish_image_export(image: State<ExportImage>, path: PathBuf, format: ImageFormat, quality: u8) -> Result<(), String> {
    let canvas = take_image(&image)?;
    let file = File::create(&path).map_err(|e| e.to_string())?;
    encode(canvas, format, quality, BufWriter::new(file)).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn finish_vtt_export(image: State<ExportImage>, path: PathBuf, vtt: serde_json::Value) -> Result<(), String> {
    let vtt = embed_image(vtt, take_image(&image)?).map_err(|e| e.to_string())?;
    let file = File::create(&path).map_err(|e| e.to_string())?;
    serde_json::to_writer(BufWriter::new(file), &vtt).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn finish_foundry_export(image: State<ExportImage>, path: PathBuf, scene: serde_json::Value, image_path: String) -> Result<(), String> {
    let canvas = take_image(&image)?;
    let file = File::create(&path).map_err(|e| e.to_string())?;
    write_foundry_zip(BufWriter::new(file), &scene, &image_path, canvas)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;
    use std::io::Read;

    #[test]
    fn pastes_a_tile_at_its_place_and_clips_what_hangs_off_the_edge() {
        let mut image = RgbaImage::new(3, 3);
        let red = [255, 0, 0, 255];
        paste_tile(&mut image, 2, 1, 2, &red.repeat(2 * 3));

        assert_eq!(image.get_pixel(2, 1), &Rgba(red));
        assert_eq!(image.get_pixel(2, 2), &Rgba(red));
        assert_eq!(image.get_pixel(1, 1), &Rgba([0, 0, 0, 0]));
        assert_eq!(image.get_pixel(2, 0), &Rgba([0, 0, 0, 0]));
    }

    #[test]
    fn embeds_the_image_as_a_png_that_decodes_back() {
        let image = RgbaImage::from_pixel(4, 2, Rgba([10, 20, 30, 255]));
        let vtt = embed_image(serde_json::json!({ "format": 0.3 }), image.clone()).unwrap();

        let png = STANDARD.decode(vtt["image"].as_str().unwrap()).unwrap();
        assert_eq!(image::load_from_memory(&png).unwrap().to_rgba8(), image);
        assert_eq!(vtt["format"], 0.3);
    }

    #[test]
    fn writes_jpeg_without_alpha() {
        let mut jpeg = Vec::new();
        encode(RgbaImage::from_pixel(8, 8, Rgba([200, 100, 50, 255])), ImageFormat::Jpeg, 90, &mut jpeg).unwrap();

        let decoded = image::load_from_memory(&jpeg).unwrap();
        assert_eq!(decoded.color(), image::ColorType::Rgb8);
    }

    #[test]
    fn zips_the_scene_beside_its_image_in_the_folder_the_image_is_in() {
        let image = RgbaImage::from_pixel(4, 2, Rgba([10, 20, 30, 255]));
        let scene = serde_json::json!({ "name": "Crypt", "background": { "src": "mapmaker/crypt/map.webp" } });
        let mut zipped = std::io::Cursor::new(Vec::new());
        write_foundry_zip(&mut zipped, &scene, "mapmaker/crypt/map.webp", image.clone()).unwrap();

        let mut archive = zip::ZipArchive::new(zipped).unwrap();
        let mut webp = Vec::new();
        archive.by_name("mapmaker/crypt/map.webp").unwrap().read_to_end(&mut webp).unwrap();
        assert_eq!(image::load_from_memory(&webp).unwrap().to_rgba8(), image);
        let written: serde_json::Value = serde_json::from_reader(archive.by_name("mapmaker/crypt/scene.json").unwrap()).unwrap();
        assert_eq!(written, scene);
    }
}
