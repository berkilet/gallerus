//! `modules.json` loading and the process launcher (SPEC 2.4 / 2.5).
//!
//! The configuration file is the allow-list: the frontend only sends a module `id`, and the command that is
//! started is always the one written in `modules.json`. With no file (or an empty list) nothing can be launched.

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

/// Field aliases accept the Turkish names used in the specification.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleEntry {
    pub id: String,
    #[serde(alias = "ad")]
    pub name: String,
    #[serde(alias = "ikon", default)]
    pub icon: Option<String>,
    #[serde(skip_deserializing, default)]
    pub icon_data_url: Option<String>,
    #[serde(alias = "komut")]
    pub command: String,
    #[serde(alias = "argümanlar", alias = "argumanlar", default)]
    pub args: Vec<String>,
    #[serde(alias = "çalışma dizini", alias = "calisma_dizini", alias = "workingDir", default)]
    pub cwd: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ModulesConfig {
    /// `left` or `right`.
    #[serde(default = "default_position")]
    pub position: String,
    #[serde(default)]
    pub modules: Vec<ModuleEntry>,
}

fn default_position() -> String {
    "right".into()
}

impl Default for ModulesConfig {
    fn default() -> Self {
        Self { position: default_position(), modules: vec![] }
    }
}

/// Parses `modules.json` text. Invalid entries (empty id/command) are dropped; icon images are inlined.
pub fn parse_config(text: &str, base_dir: &Path) -> Result<ModulesConfig, String> {
    let mut cfg: ModulesConfig = serde_json::from_str(text).map_err(|e| format!("modules.json: {e}"))?;
    if cfg.position != "left" {
        cfg.position = "right".into();
    }
    cfg.modules.retain(|m| !m.id.trim().is_empty() && !m.command.trim().is_empty());
    for m in &mut cfg.modules {
        m.icon_data_url = m.icon.as_deref().and_then(|i| image_data_url(base_dir, i));
        if m.icon_data_url.is_some() {
            m.icon = None;
        }
    }
    Ok(cfg)
}

pub fn load(file: Option<&Path>) -> ModulesConfig {
    let Some(file) = file else { return ModulesConfig::default() };
    let base = file.parent().unwrap_or_else(|| Path::new("."));
    fs::read_to_string(file)
        .map_err(|e| e.to_string())
        .and_then(|t| parse_config(t.trim_start_matches('\u{feff}'), base))
        .unwrap_or_default()
}

fn image_data_url(base: &Path, icon: &str) -> Option<String> {
    let lower = icon.to_lowercase();
    let mime = [(".png", "image/png"), (".svg", "image/svg+xml"), (".jpg", "image/jpeg"), (".jpeg", "image/jpeg"), (".ico", "image/x-icon")]
        .iter()
        .find(|(ext, _)| lower.ends_with(ext))?
        .1;
    let path = resolve_path(base, icon);
    let bytes = fs::read(path).ok().filter(|b| b.len() < 512 * 1024)?;
    Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

/// Relative paths resolve against the folder that holds `modules.json` (never an absolute assumption).
fn resolve_path(base: &Path, p: &str) -> PathBuf {
    let path = PathBuf::from(p);
    if path.is_absolute() { path } else { base.join(path) }
}

/// A bare command name (`notepad.exe`) is looked up on PATH by the OS; a relative path with separators is
/// resolved against the modules.json folder.
fn resolve_command(base: &Path, cmd: &str) -> PathBuf {
    if cmd.contains('/') || cmd.contains('\\') { resolve_path(base, cmd) } else { PathBuf::from(cmd) }
}

/// Starts the module with the given id as a detached, separate process.
pub fn launch(file: Option<&Path>, id: &str) -> Result<(), String> {
    let file = file.ok_or("modules.json bulunamadı")?;
    let base = file.parent().unwrap_or_else(|| Path::new("."));
    let cfg = load(Some(file));
    let m = cfg.modules.iter().find(|m| m.id == id).ok_or_else(|| format!("Bilinmeyen modül: {id}"))?;

    let mut cmd = Command::new(resolve_command(base, &m.command));
    cmd.args(&m.args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    if let Some(cwd) = m.cwd.as_deref().filter(|c| !c.is_empty()) {
        cmd.current_dir(resolve_path(base, cwd));
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        cmd.creation_flags(CREATE_NEW_PROCESS_GROUP);
    }
    let mut child = cmd.spawn().map_err(|e| format!("{}: {e}", m.command))?;
    // Reap the child in the background so it never lingers as a zombie; the launcher does not wait for it.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_config_has_no_modules() {
        let c = parse_config("{}", Path::new(".")).unwrap();
        assert!(c.modules.is_empty());
        assert_eq!(c.position, "right");
    }

    #[test]
    fn parses_english_and_turkish_keys() {
        let text = r#"{ "position": "left", "modules": [
            {"id":"a","name":"A","icon":"notebook","command":"notepad.exe","args":["x"],"cwd":"C:\\"},
            {"id":"b","ad":"B","ikon":"app","komut":"calc.exe","argümanlar":["y"],"çalışma dizini":"D:\\"},
            {"id":"","name":"bad","command":"x"}
        ]}"#;
        let c = parse_config(text, Path::new(".")).unwrap();
        assert_eq!(c.position, "left");
        assert_eq!(c.modules.len(), 2);
        assert_eq!(c.modules[1].name, "B");
        assert_eq!(c.modules[1].args, vec!["y"]);
        assert_eq!(c.modules[1].cwd.as_deref(), Some("D:\\"));
    }

    #[test]
    fn launch_rejects_unknown_ids_and_missing_config() {
        assert!(launch(None, "x").is_err());
        let dir = std::env::temp_dir().join(format!("taslak-mod-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let f = dir.join("modules.json");
        fs::write(&f, r#"{"modules":[{"id":"ok","name":"Ok","command":"true"}]}"#).unwrap();
        assert!(launch(Some(&f), "nope").is_err());
        #[cfg(unix)]
        assert!(launch(Some(&f), "ok").is_ok());
        let _ = fs::remove_dir_all(&dir);
    }
}
