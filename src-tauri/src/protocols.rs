use std::fs;
use std::path::{Path, PathBuf};

use percent_encoding::percent_decode_str;
use tauri::http::{Request, Response};
use tauri::{AppHandle, Manager, UriSchemeContext, UriSchemeResponder, Wry};

use crate::asset_store::AssetStore;
use crate::library::{Library, is_image};
use crate::pack::Packs;
use crate::thumbnails::Thumbnails;

fn mime_type(file_name: &str) -> &'static str {
    match file_name.rsplit('.').next().map(str::to_ascii_lowercase).as_deref() {
        Some("webp") => "image/webp",
        Some("jpg" | "jpeg") => "image/jpeg",
        _ => "image/png",
    }
}

fn respond(status: u16, mime: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    // Pixi uploads these as WebGL textures, which needs CORS clearance from the webview origin.
    Response::builder()
        .status(status)
        .header("Content-Type", mime)
        .header("Access-Control-Allow-Origin", "*")
        .body(body)
        .expect("static headers are valid")
}

fn decoded_path(request: &Request<Vec<u8>>) -> String {
    percent_decode_str(request.uri().path().trim_start_matches('/'))
        .decode_utf8_lossy()
        .into_owned()
}

fn thumbnail_response(app: &AppHandle, path: PathBuf) -> Response<Vec<u8>> {
    if !app.state::<Library>().contains(&path) {
        return respond(403, "text/plain", b"not in a library folder".to_vec());
    }
    match app.state::<Thumbnails>().get(&path, &app.state::<Packs>()) {
        Ok(bytes) => respond(200, "image/png", bytes),
        Err(e) => respond(500, "text/plain", e.to_string().into_bytes()),
    }
}

pub fn thumbnail(ctx: UriSchemeContext<'_, Wry>, request: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let app = ctx.app_handle().clone();
    let path = PathBuf::from(decoded_path(&request));
    tauri::async_runtime::spawn_blocking(move || responder.respond(thumbnail_response(&app, path)));
}

// A trace image can be any picture on disk, such as a photo of a hand-drawn map, so unlike library assets it is served
// by path, as long as it is an image.
fn trace_response(path: &Path) -> Response<Vec<u8>> {
    if !is_image(path) {
        return respond(403, "text/plain", b"not an image".to_vec());
    }
    match fs::read(path) {
        Ok(bytes) => respond(200, mime_type(&path.to_string_lossy()), bytes),
        Err(e) => respond(404, "text/plain", e.to_string().into_bytes()),
    }
}

pub fn trace(_ctx: UriSchemeContext<'_, Wry>, request: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let path = PathBuf::from(decoded_path(&request));
    tauri::async_runtime::spawn_blocking(move || responder.respond(trace_response(&path)));
}

pub fn asset(ctx: UriSchemeContext<'_, Wry>, request: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let app = ctx.app_handle().clone();
    let key = decoded_path(&request);
    tauri::async_runtime::spawn_blocking(move || {
        let response = match app.state::<AssetStore>().read(&key) {
            Ok(bytes) => respond(200, mime_type(&key), bytes),
            Err(e) => respond(404, "text/plain", e.to_string().into_bytes()),
        };
        responder.respond(response);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serves_a_trace_image_from_anywhere_on_disk() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Sketch.JPG");
        fs::write(&path, b"sketch pixels").unwrap();

        let response = trace_response(&path);

        assert_eq!(response.status(), 200);
        assert_eq!(response.headers()["Content-Type"], "image/jpeg");
        assert_eq!(response.body(), b"sketch pixels");
    }

    #[test]
    fn refuses_trace_files_that_are_not_images() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.json");
        fs::write(&path, b"{}").unwrap();

        assert_eq!(trace_response(&path).status(), 403);
    }

    #[test]
    fn reports_a_missing_trace_image() {
        let dir = tempfile::tempdir().unwrap();

        assert_eq!(trace_response(&dir.path().join("moved.png")).status(), 404);
    }
}
