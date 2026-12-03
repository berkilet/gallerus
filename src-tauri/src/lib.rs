//! Taslak desktop shell: CLI arguments, portable data folders, single instance, module launching,
//! host-settings access and the WebView2 check. All app logic lives in the web frontend.

mod cli;
mod clipboard;
mod datafiles;
mod modules;
mod paths;
mod webview2;

use cli::LaunchArgs;
use paths::AppPaths;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager, State};

/// Exit code for any startup failure other than a missing WebView2 runtime.
const EXIT_STARTUP_FAILED: i32 = 11;

struct Launch(LaunchArgs);

#[tauri::command]
fn get_launch_args(state: State<Launch>) -> LaunchArgs {
    state.0.clone()
}

#[tauri::command]
fn get_paths(app: AppHandle) -> AppPaths {
    paths::get(&app).clone()
}

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map(|t| t.trim_start_matches('\u{feff}').to_string()).map_err(|e| e.to_string())
}

/// Reads an external host settings file; `None` when it does not exist.
#[tauri::command]
fn read_host_settings(path: String) -> Result<Option<String>, String> {
    read_optional(Path::new(&path))
}

/// Reads `host-settings-map.json` (key mapping for external settings) from the data folder or next to the exe.
#[tauri::command]
fn read_settings_map(app: AppHandle) -> Result<Option<String>, String> {
    let p = paths::get(&app);
    match paths::find_config(&p.data_dir, &p.exe_dir, "host-settings-map.json") {
        Some(f) => read_optional(&f),
        None => Ok(None),
    }
}

#[tauri::command]
fn read_app_settings(app: AppHandle) -> Result<Option<String>, String> {
    read_optional(&paths::get(&app).settings_file)
}

#[tauri::command]
fn write_app_settings(app: AppHandle, json: String) -> Result<(), String> {
    let file = &paths::get(&app).settings_file;
    write_atomic(file, json.as_bytes())
}

/// Writes a user-chosen document (.taslak). Atomic, so a crash never leaves a truncated file.
#[tauri::command]
fn write_text_file(path: String, content: String) -> Result<(), String> {
    write_atomic(Path::new(&path), content.as_bytes())
}

/// Writes export output (PNG/JPG/PDF) sent from the frontend as base64.
#[tauri::command]
fn write_binary_file(path: String, base64: String) -> Result<(), String> {
    use base64::Engine as _;
    let bytes = base64::engine::general_purpose::STANDARD.decode(base64).map_err(|e| e.to_string())?;
    write_atomic(Path::new(&path), &bytes)
}

/// Puts a PNG (sent as base64) on the system clipboard with the given pixel density.
#[tauri::command]
fn copy_png_to_clipboard(base64: String, dpi: u32) -> Result<(), String> {
    use base64::Engine as _;
    let bytes = base64::engine::general_purpose::STANDARD.decode(base64).map_err(|e| e.to_string())?;
    clipboard::write_png(&bytes, dpi)
}

/// Reads an app-owned file in the data folder (recent list, user template, recovery); None if absent.
#[tauri::command]
fn read_data_file(app: AppHandle, name: String) -> Result<Option<String>, String> {
    read_optional(&datafiles::resolve(&paths::get(&app).data_dir, &name)?)
}

#[tauri::command]
fn write_data_file(app: AppHandle, name: String, content: String) -> Result<(), String> {
    write_atomic(&datafiles::resolve(&paths::get(&app).data_dir, &name)?, content.as_bytes())
}

#[tauri::command]
fn delete_data_file(app: AppHandle, name: String) -> Result<(), String> {
    match fs::remove_file(datafiles::resolve(&paths::get(&app).data_dir, &name)?) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn list_data_files(app: AppHandle, dir: String) -> Result<Vec<String>, String> {
    datafiles::list(&paths::get(&app).data_dir, &dir)
}

#[tauri::command]
fn load_modules(app: AppHandle) -> modules::ModulesConfig {
    modules::load(paths::get(&app).modules_file.as_deref())
}

#[tauri::command]
fn launch_module(app: AppHandle, id: String) -> Result<(), String> {
    modules::launch(paths::get(&app).modules_file.as_deref(), &id)
}

fn read_optional(path: &Path) -> Result<Option<String>, String> {
    match fs::read_to_string(path) {
        Ok(t) => Ok(Some(t.trim_start_matches('\u{feff}').to_string())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Writes via a temp file + rename so a crash never leaves a half-written file.
fn write_atomic(file: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(dir) = file.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut name = file.file_name().map(|n| n.to_os_string()).unwrap_or_default();
    name.push(".tmp");
    let tmp: PathBuf = file.with_file_name(name);
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, file).map_err(|e| e.to_string())
}

pub fn run() {
    if !webview2::is_installed() {
        webview2::show_missing_message();
        eprintln!("WebView2 runtime not found");
        std::process::exit(webview2::EXIT_WEBVIEW2_MISSING);
    }

    let argv: Vec<String> = std::env::args().collect();
    let cwd = std::env::current_dir().ok();
    let launch = cli::parse(&argv, cwd.as_deref());

    let builder = tauri::Builder::default();

    // Single instance (SPEC 2.6): focus the running window and forward `--file` to it.
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
        let args = cli::parse(&argv, Some(Path::new(&cwd)));
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.unminimize();
            let _ = w.show();
            let _ = w.set_focus();
        }
        let _ = app.emit("second-instance", args);
    }));

    let result = builder
        .plugin(tauri_plugin_dialog::init())
        .manage(Launch(launch))
        .invoke_handler(tauri::generate_handler![
            get_launch_args,
            get_paths,
            read_text_file,
            read_host_settings,
            read_settings_map,
            read_app_settings,
            write_app_settings,
            write_text_file,
            write_binary_file,
            copy_png_to_clipboard,
            read_data_file,
            write_data_file,
            delete_data_file,
            list_data_files,
            load_modules,
            launch_module
        ])
        .run(tauri::generate_context!());

    if let Err(e) = result {
        eprintln!("Taslak failed to start: {e}");
        std::process::exit(EXIT_STARTUP_FAILED);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn write_atomic_creates_dirs_and_replaces_content() {
        let dir = std::env::temp_dir().join(format!("taslak-write-{}", std::process::id()));
        let file = dir.join("sub").join("doc.taslak");
        write_atomic(&file, b"one").unwrap();
        write_atomic(&file, "İkinci çğış".as_bytes()).unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "İkinci çğış");
        assert!(!dir.join("sub").join("doc.taslak.tmp").exists());
        assert_eq!(read_optional(&dir.join("missing.json")).unwrap(), None);
        let _ = fs::remove_dir_all(&dir);
    }
}
