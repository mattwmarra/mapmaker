mod map_file;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![map_file::save_map, map_file::load_map])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
