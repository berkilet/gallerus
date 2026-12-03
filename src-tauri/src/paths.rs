//! All data/settings folder paths are resolved HERE and nowhere else (SPEC 2.7).
//!
//! Resolution order for the data folder:
//! 1. `TASLAK_DATA_DIR` environment variable
//! 2. `<exe folder>/Taslak-Data` when that folder exists or can be created (portable mode)
//! 3. the OS per-user app data folder (e.g. `%APPDATA%\app.taslak.desktop`)

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tauri::{AppHandle, Manager};

pub const DATA_DIR_NAME: &str = "Taslak-Data";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPaths {
    pub exe_dir: PathBuf,
    pub data_dir: PathBuf,
    pub settings_file: PathBuf,
    /// `modules.json` if one was found (data folder first, then next to the exe).
    pub modules_file: Option<PathBuf>,
    pub recovery_dir: PathBuf,
    pub templates_dir: PathBuf,
    pub portable: bool,
}

static PATHS: OnceLock<AppPaths> = OnceLock::new();

pub fn get(app: &AppHandle) -> &'static AppPaths {
    PATHS.get_or_init(|| {
        let exe_dir = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let (data_dir, portable) = resolve_data_dir(&exe_dir, || app.path().app_data_dir().ok());
        let modules_file = find_config(&data_dir, &exe_dir, "modules.json");
        AppPaths {
            settings_file: data_dir.join("settings.json"),
            recovery_dir: data_dir.join("recovery"),
            templates_dir: data_dir.join("templates"),
            modules_file,
            exe_dir,
            data_dir,
            portable,
        }
    })
}

pub fn resolve_data_dir(exe_dir: &Path, fallback: impl FnOnce() -> Option<PathBuf>) -> (PathBuf, bool) {
    if let Some(env) = std::env::var_os("TASLAK_DATA_DIR").filter(|v| !v.is_empty()) {
        let p = PathBuf::from(env);
        let _ = fs::create_dir_all(&p);
        return (p, false);
    }
    let portable = exe_dir.join(DATA_DIR_NAME);
    if fs::create_dir_all(&portable).is_ok() && is_writable(&portable) {
        return (portable, true);
    }
    let fb = fallback().unwrap_or_else(|| std::env::temp_dir().join(DATA_DIR_NAME));
    let _ = fs::create_dir_all(&fb);
    (fb, false)
}

fn is_writable(dir: &Path) -> bool {
    let probe = dir.join(".write-test");
    let ok = fs::write(&probe, b"").is_ok();
    let _ = fs::remove_file(&probe);
    ok
}

/// Looks for a config file in the data folder first, then next to the executable.
pub fn find_config(data_dir: &Path, exe_dir: &Path, name: &str) -> Option<PathBuf> {
    [data_dir.join(name), exe_dir.join(name)].into_iter().find(|p| p.is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn find_config_prefers_data_dir() {
        let base = std::env::temp_dir().join(format!("taslak-test-{}", std::process::id()));
        let data = base.join("data");
        let exe = base.join("exe");
        fs::create_dir_all(&data).unwrap();
        fs::create_dir_all(&exe).unwrap();
        assert_eq!(find_config(&data, &exe, "modules.json"), None);
        fs::write(exe.join("modules.json"), "{}").unwrap();
        assert_eq!(find_config(&data, &exe, "modules.json"), Some(exe.join("modules.json")));
        fs::write(data.join("modules.json"), "{}").unwrap();
        assert_eq!(find_config(&data, &exe, "modules.json"), Some(data.join("modules.json")));
        let _ = fs::remove_dir_all(&base);
    }
}
