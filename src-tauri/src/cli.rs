//! Command line parsing (SPEC 2.1). Tolerant by design: unknown arguments are ignored, never an error.

use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Default, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchArgs {
    /// `light`, `dark` or `system` (validated by the frontend; anything else is ignored there).
    pub theme: Option<String>,
    /// A `.taslak` file to open.
    pub file: Option<String>,
    /// External host settings file.
    pub settings: Option<String>,
}

/// Parses `argv` (including the program name at index 0). `cwd` resolves relative paths.
/// Accepts `--key=value` and `--key value`; a bare `*.taslak` argument is treated as `--file`.
pub fn parse(argv: &[String], cwd: Option<&Path>) -> LaunchArgs {
    let mut out = LaunchArgs::default();
    let mut i = 1;
    while i < argv.len() {
        let a = &argv[i];
        let (key, inline) = match a.strip_prefix("--") {
            Some(rest) => match rest.split_once('=') {
                Some((k, v)) => (Some(k), Some(v.to_string())),
                None => (Some(rest), None),
            },
            None => (None, None),
        };
        match key {
            Some(k @ ("theme" | "file" | "settings")) => {
                let value = match inline {
                    Some(v) => Some(v),
                    None => {
                        // `--key value` form: consume the next argument unless it is another flag.
                        match argv.get(i + 1) {
                            Some(n) if !n.starts_with("--") => {
                                i += 1;
                                Some(n.clone())
                            }
                            _ => None,
                        }
                    }
                };
                if let Some(v) = value.filter(|v| !v.is_empty()) {
                    match k {
                        "theme" => out.theme = Some(v.to_lowercase()),
                        "file" => out.file = Some(absolutize(&v, cwd)),
                        _ => out.settings = Some(absolutize(&v, cwd)),
                    }
                }
            }
            Some(_) => {} // unknown flag: ignore
            None => {
                if a.to_lowercase().ends_with(".taslak") && out.file.is_none() {
                    out.file = Some(absolutize(a, cwd));
                }
            }
        }
        i += 1;
    }
    out
}

fn absolutize(p: &str, cwd: Option<&Path>) -> String {
    let path = PathBuf::from(p);
    if path.is_absolute() {
        return p.to_string();
    }
    match cwd {
        Some(c) => c.join(path).to_string_lossy().into_owned(),
        None => p.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(items: &[&str]) -> Vec<String> {
        items.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn parses_equals_form() {
        let a = parse(&v(&["taslak", "--theme=dark", "--file=/tmp/a.taslak", "--settings=/tmp/s.json"]), None);
        assert_eq!(a.theme.as_deref(), Some("dark"));
        assert_eq!(a.file.as_deref(), Some("/tmp/a.taslak"));
        assert_eq!(a.settings.as_deref(), Some("/tmp/s.json"));
    }

    #[test]
    fn parses_space_form_and_bare_file() {
        let a = parse(&v(&["taslak", "--theme", "LIGHT", "/x/y.taslak"]), None);
        assert_eq!(a.theme.as_deref(), Some("light"));
        assert_eq!(a.file.as_deref(), Some("/x/y.taslak"));
    }

    #[test]
    fn ignores_unknown_arguments() {
        let a = parse(&v(&["taslak", "--wat", "--foo=bar", "positional", "--theme=dark"]), None);
        assert_eq!(a.theme.as_deref(), Some("dark"));
        assert_eq!(a.file, None);
    }

    #[test]
    fn resolves_relative_paths_against_cwd() {
        let a = parse(&v(&["taslak", "--file=rel.taslak"]), Some(Path::new("/work")));
        assert_eq!(a.file.as_deref(), Some(Path::new("/work").join("rel.taslak").to_string_lossy().as_ref()));
    }

    #[test]
    fn empty_and_dangling_values_are_ignored() {
        let a = parse(&v(&["taslak", "--theme=", "--file"]), None);
        assert_eq!(a, LaunchArgs::default());
    }
}
