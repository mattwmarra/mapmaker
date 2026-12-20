mod animated_export;
mod asset_store;
mod classify;
mod config_file;
mod export;
mod export_settings;
mod groups;
mod index;
mod indexing;
mod keymap;
mod library;
mod map_file;
mod pack;
mod pdf;
mod print;
mod protocols;
mod query;
mod recent;
mod search;
mod session;
mod thumbnails;
mod tokens;

use tauri::Manager;

use animated_export::AnimatedExport;
use asset_store::AssetStore;
use export::ExportImage;
use export_settings::LastExport;
use groups::AssetGroups;
use indexing::LibraryIndex;
use keymap::Keymap;
use library::Library;
use pack::Packs;
use recent::RecentAssets;
use session::Session;
use thumbnails::Thumbnails;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let cache_dir = app.path().app_cache_dir()?;
            let library = Library::load(data_dir.join("library.json"));
            let packs = Packs::default();
            let index = LibraryIndex::default();
            for source in library.sources() {
                index.build(app.handle(), &packs, source);
            }
            app.manage(library);
            app.manage(packs);
            app.manage(index);
            app.manage(AssetGroups::load(data_dir.join("groups.json")));
            app.manage(RecentAssets::load(data_dir.join("recent.json")));
            app.manage(Keymap::load(data_dir.join("keymap.json")));
            app.manage(LastExport::load(data_dir.join("export.json")));
            app.manage(Session::load(&data_dir));
            app.manage(AssetStore::new(data_dir.join("assets")));
            app.manage(Thumbnails::new(cache_dir.join("thumbnails")));
            app.manage(ExportImage::default());
            app.manage(AnimatedExport::default());
            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol("thumb", protocols::thumbnail)
        .register_asynchronous_uri_scheme_protocol("mapasset", protocols::asset)
        .register_asynchronous_uri_scheme_protocol("trace", protocols::trace)
        .invoke_handler(tauri::generate_handler![
            map_file::save_map,
            map_file::load_map,
            library::library_sources,
            library::add_library_source,
            library::remove_library_source,
            library::set_folder_kind,
            library::set_source_excluded,
            library::set_folder_excluded,
            library::scan_library_source,
            library::find_library_assets,
            library::pack_tags,
            search::search_library,
            search::library_range,
            indexing::asset_variants,
            indexing::library_folders,
            indexing::rescan_library_source,
            groups::asset_groups,
            groups::save_asset_groups,
            recent::recent_assets,
            recent::save_recent_assets,
            keymap::keymap,
            keymap::save_keymap,
            session::keep_recovery,
            session::recovered_map,
            session::forget_recovery,
            session::recent_maps,
            session::map_opened,
            session::map_missing,
            asset_store::import_asset,
            export::begin_export,
            export::export_tile,
            export::finish_image_export,
            export::finish_vtt_export,
            print::finish_print_export,
            export::finish_foundry_export,
            animated_export::begin_animated_export,
            animated_export::add_animation_frame,
            animated_export::finish_animated_export,
            animated_export::cancel_animated_export,
            export_settings::export_settings,
            export_settings::save_export_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
