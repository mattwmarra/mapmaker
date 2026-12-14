use std::fs::{self, File};
use std::io::{BufWriter, Seek, Write};
use std::path::PathBuf;
use std::sync::Mutex;

use image::RgbaImage;
use tauri::State;
use vp8_encoder::{Encoder, EncoderConfig, Picture};
use webm_muxer::{Muxer, Options, TrackId, VideoCodec, VideoTrack};

use crate::export::ExportImage;

// The video being written, with the path it goes to, so a cancelled export can take its partial file away.
#[derive(Default)]
pub struct AnimatedExport(Mutex<Option<(WebmWriter<BufWriter<File>>, PathBuf)>>);

// Each frame is encoded as it arrives, so a long loop at a large size never holds more than one frame.
pub struct WebmWriter<W: Write + Seek> {
    encoder: Encoder,
    muxer: Muxer<W>,
    track: TrackId,
    fps: u32,
    frames: u64,
}

// A quarter of a bit per pixel keeps the map's fine lines crisp; the encoder spends less where little changes.
fn bitrate(width: u32, height: u32, fps: u32) -> u32 {
    (u64::from(width) * u64::from(height) * u64::from(fps) / 4).clamp(1, u64::from(u32::MAX)) as u32
}

// Browsers read VP8 as BT.601 with limited range. Each chroma sample averages the 2 by 2 pixels it covers, and the map is
// opaque, so alpha is dropped.
fn to_i420(image: &RgbaImage) -> Vec<u8> {
    let (width, height) = (image.width() as usize, image.height() as usize);
    let (chroma_width, chroma_height) = (width.div_ceil(2), height.div_ceil(2));
    let mut yuv = vec![0; width * height + 2 * chroma_width * chroma_height];
    let (luma, chroma) = yuv.split_at_mut(width * height);
    let (u_plane, v_plane) = chroma.split_at_mut(chroma_width * chroma_height);
    for (x, y, pixel) in image.enumerate_pixels() {
        let [r, g, b, _] = pixel.0.map(f32::from);
        luma[y as usize * width + x as usize] = (16.0 + 0.257 * r + 0.504 * g + 0.098 * b).round() as u8;
    }
    for cy in 0..chroma_height {
        for cx in 0..chroma_width {
            let mut sum = [0.0; 3];
            let mut count = 0.0;
            for y in cy * 2..(cy * 2 + 2).min(height) {
                for x in cx * 2..(cx * 2 + 2).min(width) {
                    let pixel = image.get_pixel(x as u32, y as u32).0;
                    for (total, channel) in sum.iter_mut().zip(pixel) {
                        *total += f32::from(channel);
                    }
                    count += 1.0;
                }
            }
            let [r, g, b] = sum.map(|total| total / count);
            u_plane[cy * chroma_width + cx] = (128.0 - 0.148 * r - 0.291 * g + 0.439 * b).round() as u8;
            v_plane[cy * chroma_width + cx] = (128.0 + 0.439 * r - 0.368 * g - 0.071 * b).round() as u8;
        }
    }
    yuv
}

impl<W: Write + Seek> WebmWriter<W> {
    pub fn new(out: W, width: u32, height: u32, fps: u32) -> Result<Self, String> {
        let mut config = EncoderConfig::new(width, height, fps, bitrate(width, height, fps));
        // Rate control skips frames to stay under its ceiling, and a skipped frame would stutter on every loop.
        config.max_bitrate_bps = u32::MAX;
        let encoder = Encoder::new(config).map_err(|e| e.to_string())?;
        let mut muxer = Muxer::new_seekable(out, Options::new()).map_err(|e| e.to_string())?;
        let track = muxer.add_video_track(VideoTrack::new(VideoCodec::Vp8, width, height)).map_err(|e| e.to_string())?;
        Ok(Self { encoder, muxer, track, fps, frames: 0 })
    }

    pub fn add_frame(&mut self, image: &RgbaImage) -> Result<(), String> {
        let yuv = to_i420(image);
        let picture = Picture::from_i420(&yuv, image.width(), image.height()).ok_or("Frame is smaller than the video")?;
        let timestamp = self.frames * 1_000_000_000 / u64::from(self.fps);
        self.frames += 1;
        let frame = self.encoder.encode(&picture, false).map_err(|e| e.to_string())?;
        let Some(frame) = frame else { return Ok(()) };
        self.muxer.write_frame(self.track, &frame.data, timestamp, frame.keyframe).map_err(|e| e.to_string())
    }

    pub fn finish(self) -> Result<W, String> {
        self.muxer.finish().map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub async fn begin_animated_export(
    animation: State<'_, AnimatedExport>,
    path: PathBuf,
    width: u32,
    height: u32,
    fps: u32,
) -> Result<(), String> {
    let file = File::create(&path).map_err(|e| e.to_string())?;
    let writer = WebmWriter::new(BufWriter::new(file), width, height, fps)?;
    *animation.0.lock().unwrap() = Some((writer, path));
    Ok(())
}

// Takes the frame its tiles were pasted into by export_tile. Async, so encoding runs off the thread that draws the window.
#[tauri::command]
pub async fn add_animation_frame(image: State<'_, ExportImage>, animation: State<'_, AnimatedExport>) -> Result<(), String> {
    let frame = image.0.lock().unwrap();
    let frame = frame.as_ref().ok_or("No export in progress")?;
    let mut guard = animation.0.lock().unwrap();
    let (writer, _) = guard.as_mut().ok_or("No animated export in progress")?;
    writer.add_frame(frame)
}

#[tauri::command]
pub async fn finish_animated_export(image: State<'_, ExportImage>, animation: State<'_, AnimatedExport>) -> Result<(), String> {
    image.0.lock().unwrap().take();
    let (writer, _) = animation.0.lock().unwrap().take().ok_or("No animated export in progress")?;
    writer.finish()?.flush().map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn cancel_animated_export(image: State<'_, ExportImage>, animation: State<'_, AnimatedExport>) -> Result<(), String> {
    image.0.lock().unwrap().take();
    let Some((writer, path)) = animation.0.lock().unwrap().take() else { return Ok(()) };
    // Windows will not remove a file that is still open.
    drop(writer);
    fs::remove_file(path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;
    use std::io::Cursor;

    #[test]
    fn writes_a_webm_file_with_a_vp8_track() {
        let mut writer = WebmWriter::new(Cursor::new(Vec::new()), 32, 18, 24).unwrap();
        for shade in [40, 120, 200] {
            writer.add_frame(&RgbaImage::from_pixel(32, 18, Rgba([shade, 90, 30, 255]))).unwrap();
        }
        let file = writer.finish().unwrap().into_inner();

        assert_eq!(&file[..4], &[0x1A, 0x45, 0xDF, 0xA3]);
        let contains = |text: &[u8]| file.windows(text.len()).any(|w| w == text);
        assert!(contains(b"webm"));
        assert!(contains(b"V_VP8"));
    }

    #[test]
    fn refuses_a_frame_of_the_wrong_size() {
        let mut writer = WebmWriter::new(Cursor::new(Vec::new()), 32, 18, 24).unwrap();

        assert!(writer.add_frame(&RgbaImage::new(16, 16)).is_err());
    }

    #[test]
    fn converts_white_and_black_to_limited_range_luma_and_neutral_chroma() {
        let mut image = RgbaImage::from_pixel(3, 1, Rgba([255, 255, 255, 255]));
        image.put_pixel(2, 0, Rgba([0, 0, 0, 255]));

        let yuv = to_i420(&image);

        assert_eq!(&yuv[..3], &[235, 235, 16]);
        assert_eq!(&yuv[3..], &[128, 128, 128, 128]);
    }
}
