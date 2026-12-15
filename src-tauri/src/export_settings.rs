use std::fs;
use std::io;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::print::Paper;

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    Png,
    Jpeg,
    Webp,
    Uvtt,
    Foundry,
    Webm,
    Pdf,
}

// Who an export is for. Settings saved before the choice existed export for the players, like a first export does.
#[derive(Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Audience {
    Gm,
    #[default]
    Player,
}

// The export dialog's choices, as last used.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportSettings {
    format: ExportFormat,
    pixels_per_square: u32,
    quality: u8,
    grid: bool,
    bake_lighting: bool,
    include_lights: bool,
    #[serde(default)]
    audience: Audience,
    // Animated WebM only. Settings saved before it existed start from the dialog's defaults.
    #[serde(default = "default_loop_seconds")]
    loop_seconds: u32,
    #[serde(default = "default_fps")]
    fps: u32,
    // Print only. Settings saved before printing existed start from the dialog's defaults.
    #[serde(default)]
    paper: Paper,
    #[serde(default)]
    landscape: bool,
    #[serde(default = "default_overlap_mm")]
    overlap_mm: f64,
    #[serde(default)]
    ink_saver: bool,
}

const fn default_loop_seconds() -> u32 {
    4
}

const fn default_fps() -> u32 {
    24
}

const fn default_overlap_mm() -> f64 {
    5.0
}

// Kept for the app rather than a map, since a tabletop wants the same kind of export from every map.
pub struct LastExport {
    config_path: PathBuf,
    settings: Mutex<Option<ExportSettings>>,
}

impl LastExport {
    pub fn load(config_path: PathBuf) -> Self {
        // A missing or unreadable file means nothing has been exported yet, so the dialog starts from its defaults.
        let settings = fs::read_to_string(&config_path).ok().and_then(|json| serde_json::from_str(&json).ok());
        Self { config_path, settings: Mutex::new(settings) }
    }

    pub fn get(&self) -> Option<ExportSettings> {
        self.settings.lock().unwrap().clone()
    }

    pub fn replace(&self, settings: ExportSettings) -> io::Result<()> {
        if let Some(dir) = self.config_path.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(&self.config_path, serde_json::to_string_pretty(&settings)?)?;
        *self.settings.lock().unwrap() = Some(settings);
        Ok(())
    }
}

#[tauri::command]
pub fn export_settings(last: State<LastExport>) -> Option<ExportSettings> {
    last.get()
}

#[tauri::command]
pub fn save_export_settings(last: State<LastExport>, settings: ExportSettings) -> Result<(), String> {
    last.replace(settings).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_last_export_settings_load_back_in_a_new_session() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("export.json");
        let settings = ExportSettings {
            format: ExportFormat::Uvtt,
            pixels_per_square: 100,
            quality: 80,
            grid: false,
            bake_lighting: false,
            include_lights: true,
            loop_seconds: 6,
            fps: 30,
            audience: Audience::Gm,
            paper: Paper::A4,
            landscape: true,
            overlap_mm: 8.0,
            ink_saver: true,
        };
        LastExport::load(path.clone()).replace(settings).unwrap();

        let loaded = LastExport::load(path).get().unwrap();
        assert!(matches!(loaded.format, ExportFormat::Uvtt));
        assert_eq!(loaded.pixels_per_square, 100);
        assert!(!loaded.bake_lighting);
        assert!(matches!(loaded.audience, Audience::Gm));
        assert!(matches!(loaded.paper, Paper::A4));
        assert!(loaded.landscape && loaded.ink_saver);
    }

    #[test]
    fn has_no_settings_before_the_first_export() {
        let dir = tempfile::tempdir().unwrap();

        assert!(LastExport::load(dir.path().join("export.json")).get().is_none());
    }

    #[test]
    fn reads_the_settings_the_dialog_sends() {
        let json = r#"{"format":"webp","pixelsPerSquare":140,"quality":90,"grid":true,"bakeLighting":true,"includeLights":false}"#;

        let settings: ExportSettings = serde_json::from_str(json).unwrap();

        assert!(matches!(settings.format, ExportFormat::Webp));
        assert!(settings.grid && !settings.include_lights);
    }

    #[test]
    fn settings_saved_before_animated_export_get_its_defaults() {
        let json = r#"{"format":"webp","pixelsPerSquare":140,"quality":90,"grid":true,"bakeLighting":true,"includeLights":false}"#;

        let settings: ExportSettings = serde_json::from_str(json).unwrap();

        assert_eq!((settings.loop_seconds, settings.fps), (4, 24));
    }

    #[test]
    fn reads_the_animation_settings_the_dialog_sends() {
        let json = r#"{"format":"webm","pixelsPerSquare":70,"quality":90,"grid":false,"bakeLighting":true,"includeLights":true,"loopSeconds":8,"fps":15}"#;

        let settings: ExportSettings = serde_json::from_str(json).unwrap();

        assert!(matches!(settings.format, ExportFormat::Webm));
        assert_eq!((settings.loop_seconds, settings.fps), (8, 15));
    }

    #[test]
    fn settings_saved_before_the_gm_and_player_choice_export_for_players() {
        let json = r#"{"format":"png","pixelsPerSquare":140,"quality":90,"grid":false,"bakeLighting":true,"includeLights":true}"#;

        let settings: ExportSettings = serde_json::from_str(json).unwrap();

        assert!(matches!(settings.audience, Audience::Player));
    }

    #[test]
    fn settings_saved_before_printing_get_its_defaults() {
        let json = r#"{"format":"png","pixelsPerSquare":140,"quality":90,"grid":false,"bakeLighting":true,"includeLights":true}"#;

        let settings: ExportSettings = serde_json::from_str(json).unwrap();

        assert!(matches!(settings.paper, Paper::Letter));
        assert_eq!(settings.overlap_mm, 5.0);
        assert!(!settings.landscape && !settings.ink_saver);
    }
}
