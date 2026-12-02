//! App-owned files inside the data folder: recent files, user templates and the recovery file (SPEC 8, 10).
//! The frontend only passes RELATIVE names; anything that could escape the data folder is refused.

use std::fs;
use std::path::{Component, Path, PathBuf};

const ALLOWED_DIRS: [&str; 2] = ["templates", "recovery"];
const ALLOWED_EXT: [&str; 2] = ["json", "taslak"];

/// Resolves `rel` (e.g. `recent.json`, `templates/Onay süreci.taslak`) inside `data_dir`, or refuses it.
pub fn resolve(data_dir: &Path, rel: &str) -> Result<PathBuf, String> {
    let p = Path::new(rel);
    let parts: Vec<_> = p.components().collect();
    let ok_parts = parts.iter().all(|c| matches!(c, Component::Normal(_)));
    if !ok_parts || parts.is_empty() || parts.len() > 2 || rel.contains('\\') {
        return Err(format!("Geçersiz dosya adı: {rel}"));
    }
    if parts.len() == 2 {
        let dir = parts[0].as_os_str().to_string_lossy();
        if !ALLOWED_DIRS.contains(&dir.as_ref()) {
            return Err(format!("Geçersiz klasör: {dir}"));
        }
    }
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    if !ALLOWED_EXT.contains(&ext.as_str()) {
        return Err(format!("Geçersiz uzantı: {rel}"));
    }
    Ok(data_dir.join(p))
}

/// File names (not paths) in an allowed sub folder, sorted.
pub fn list(data_dir: &Path, dir: &str) -> Result<Vec<String>, String> {
    if !ALLOWED_DIRS.contains(&dir) {
        return Err(format!("Geçersiz klasör: {dir}"));
    }
    let mut out: Vec<String> = match fs::read_dir(data_dir.join(dir)) {
        Ok(rd) => rd
            .filter_map(|e| e.ok())
            .filter(|e| e.path().is_file())
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|n| ALLOWED_EXT.iter().any(|x| n.to_lowercase().ends_with(&format!(".{x}"))))
            .collect(),
        Err(_) => vec![],
    };
    out.sort();
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_names_inside_the_data_folder() {
        let d = Path::new("/data");
        assert_eq!(resolve(d, "recent.json").unwrap(), d.join("recent.json"));
        assert_eq!(resolve(d, "templates/Onay süreci.taslak").unwrap(), d.join("templates/Onay süreci.taslak"));
        assert_eq!(resolve(d, "recovery/recovery.json").unwrap(), d.join("recovery/recovery.json"));
    }

    #[test]
    fn refuses_escapes_and_other_files() {
        let d = Path::new("/data");
        for bad in ["../x.json", "/etc/passwd.json", "templates/../../x.json", "other/x.json", "a/b/c.json", "x.exe", "templates\\..\\x.json", ""] {
            assert!(resolve(d, bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn lists_only_allowed_files() {
        let base = std::env::temp_dir().join(format!("taslak-df-{}", std::process::id()));
        fs::create_dir_all(base.join("templates")).unwrap();
        fs::write(base.join("templates/a.taslak"), "{}").unwrap();
        fs::write(base.join("templates/b.txt"), "").unwrap();
        assert_eq!(list(&base, "templates").unwrap(), vec!["a.taslak".to_string()]);
        assert!(list(&base, "..").is_err());
        assert_eq!(list(&base, "recovery").unwrap(), Vec::<String>::new());
        let _ = fs::remove_dir_all(&base);
    }
}
