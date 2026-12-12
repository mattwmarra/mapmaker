mod asset_store;
mod groups;
mod library;
mod map_file;
mod protocols;
mod thumbnails;

use tauri::Manager;

use asset_store::AssetStore;
use groups::AssetGroups;
use library::Library;
use thumbnails::Thumbnails;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let cache_dir = app.path().app_cache_dir()?;
            app.manage(Library::load(data_dir.join("library.json")));
            app.manage(AssetGroups::load(data_dir.join("groups.json")));
            app.manage(AssetStore::new(data_dir.join("assets")));
            app.manage(Thumbnails::new(cache_dir.join("thumbnails")));
            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol("thumb", protocols::thumbnail)
        .register_asynchronous_uri_scheme_protocol("mapasset", protocols::asset)
        .invoke_handler(tauri::generate_handler![
            map_file::save_map,
            map_file::load_map,
            library::library_sources,
            library::add_library_source,
            library::remove_library_source,
            library::scan_library_source,
            groups::asset_groups,
            groups::save_asset_groups,
            asset_store::import_asset,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
