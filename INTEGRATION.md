# Integration handbook (host launcher → Taslak)

For whoever adds Taslak to a launcher as a module. Everything below works **without changing Taslak's code**: only
configuration files and the command line. Updated at the end of every phase (current: **Phase 6**).

## 1. Building and what you get
```bash
npm install
npm run tauri build -- --no-bundle     # on Windows
```
Result: **one file**, `src-tauri/target/release/taslak.exe`. No installer. It needs only the Microsoft Edge WebView2
runtime (preinstalled on Windows 10/11; if missing the app shows a Turkish message and exits with code 10).
All fonts, icons and scripts are inside the exe (no network access), including the elkjs layout Web Worker script. Optional files next to it:

| File | Purpose |
|---|---|
| `Taslak-Data/` | created automatically (portable data folder, see §6) |
| `modules.json` | launcher shortcut list (§4) — may also live in `Taslak-Data/` |
| `host-settings-map.json` | key mapping for an external settings file (§3.3) |

> The Windows exe must be built on Windows (or with a Windows cross toolchain). Phase 0 was verified on Linux
> (release build, run under Xvfb) and the Windows-specific Rust code was type-checked with
> `cargo check --target x86_64-pc-windows-gnu`.

## 2. Command line and exit codes
```
taslak.exe [--theme=light|dark|system] [--file=<path.taslak>] [--settings=<path.json>]
```
| Argument | Meaning |
|---|---|
| `--theme=` | Forces the theme for this run. If absent: external settings (when `--settings` is given) → the app's own saved setting → `system`. Invalid values are ignored. |
| `--file=` | Opens the `.taslak` file in a tab. A bare `path.taslak` argument works too. Relative paths resolve against the caller's working directory. |
| `--settings=` | Path to an external JSON settings file read through the key mapping (§3.3). |
| anything else | Ignored silently. `--key value` is accepted as well as `--key=value`. |

`.taslak` files are UTF-8 JSON: `{ "app": "taslak", "schemaVersion": 1, "id": "…", "elements": [ … ] }` (elements ordered by z).
Older versions are migrated on open; files from a newer schema are refused with a message.

**Single instance:** starting Taslak while it is running does not open a second window. The existing window is raised
and a `--file` is opened in a **new tab**. The second process exits immediately with code 0.
(On Linux this needs a D-Bus session; Windows needs nothing.)

| Exit code | Meaning |
|---|---|
| 0 | Normal exit |
| 10 | WebView2 runtime missing (a Turkish message box is shown first) |
| 11 | Startup failure (details on stderr) |

## 3. Settings
### 3.1 `HostSettingsProvider` (`src/host/types.ts`)
```ts
interface HostSettingsProvider { id: string; load(): Promise<HostSettings>; save?(patch: HostSettings): Promise<void> }
interface HostSettings { theme?: 'light'|'dark'|'system'; language?: 'tr'|'en' }
```
- `OwnSettingsProvider` (default): reads/writes `Taslak-Data/settings.json`.
- `ExternalFileSettingsProvider`: read-only, active when `--settings=<path>` is passed.

### 3.2 Precedence
`--theme` > external file (if `--settings`) > own `settings.json` > `system`. Language: external > own > `tr`.
A theme change made inside Taslak is saved to its own settings only (the external file is never written).

### 3.3 Mapping a host's settings file (`host-settings-map.json`)
Dotted paths address nested JSON; `*Values` translate host values. Example (`examples/host-settings-map.json`):
```json
{ "theme": "appearance.theme", "themeValues": { "DARK": "dark", "LIGHT": "light" }, "language": "locale" }
```
for a host file like `{ "appearance": { "theme": "DARK" }, "locale": "tr_TR" }` (language uses the first two letters).
Default mapping when no map exists: keys `theme` and `language` at the top level.

## 4. Module bar and launcher
`ModuleBar` (`src/app/ModuleBar.tsx`) is the band under the title bar: app icon/name, mode switcher, **shortcuts**, theme button.
Shortcuts come from `modules.json` (looked up in `Taslak-Data/` first, then next to the exe). Default: no file → no shortcuts.
```json
{
  "position": "right",
  "modules": [
    { "id": "notepad", "name": "Not Defteri", "icon": "notebook", "command": "notepad.exe", "args": [], "cwd": "C:\\Temp" }
  ]
}
```
| Field | Notes |
|---|---|
| `id` | unique; this is all the UI sends to the backend |
| `name` | label (Turkish alias `ad`) |
| `icon` | built-in name (`app book calculator calendar code document folder globe mail notebook presentation table terminal`; alias `ikon`) **or** a `.png/.svg/.jpg/.ico` path relative to `modules.json` (inlined, <512 KB) |
| `command` | executable (alias `komut`). A bare name is searched on `PATH`; a path with separators is resolved relative to the `modules.json` folder |
| `args` | argument array (alias `argümanlar`); no shell, no quoting issues |
| `cwd` | working directory (alias `çalışma dizini`), relative → `modules.json` folder |
| `position` | `"left"` or `"right"` (default) |

`ModuleLauncher.launch(module)` starts the command as a **separate, detached process** (the backend `launch_module` command).
`modules.json` is the allow-list: the backend refuses ids that are not in it, and there is no API to run arbitrary commands.
With an empty list the launcher is a no-op. Errors are shown as a toast.

## 4a. Design tokens (`src/style/tokens.ts` → `tokens.json`)
All chrome colors, fonts and sizes live in **`src/style/tokens.ts`** (single source). `npm run tokens` regenerates
`tokens.json` (chrome light/dark, fonts, spacing, radius, motion, ready-made CSS variables, diagram palette).
To match a launcher's look, edit only the values in `tokens.ts` (the `light` / `dark` objects) and rebuild.

| Token | Used for |
|---|---|
| `appBg` | window background behind panels, tab strip |
| `surface`, `surfaceHover`, `surfaceActive` | panels, popovers, zoom controls; hover/pressed states |
| `border`, `borderStrong` | hairlines, inputs |
| `text`, `textMuted`, `textOnAccent` | body text, secondary text, text on accent buttons |
| `accent`, `accentHover`, `accentSoft` | **the single selection/primary color** (focus rings, selection box, active controls) |
| `danger` | error toast border |
| `surface` + `border` | also the contextual toolbar, tool rail, popovers, dialogs and the library / inspector side panels |
| `canvasBg`, `canvasDot` | infinite canvas and its dot grid |
| `barBg`, `barText`, `barBorder` | ModuleBar band |
| `shadow` | very light shadows |
| `guide` | smart alignment guides / equal-gap markers while dragging |
| `font.ui` etc. | Inter by default (matches the launcher) |

The diagram palette (`src/style/palette.ts`, 10 hues × `bg/fill/stroke/text`) is **independent** of these tokens by design.

## 5. Data and settings folders
Resolved in one place (`src-tauri/src/paths.rs`), in this order:
1. env var `TASLAK_DATA_DIR`
2. `<folder of the exe>/Taslak-Data` (portable; used whenever that folder is writable)
3. OS per-user app-data folder (`%APPDATA%\app.taslak.desktop`) if the exe folder is read-only

Contents (all written by Taslak itself):
- `settings.json` — own settings (theme, language)
- `recent.json` — recent files (max 10)
- `templates/*.taslak` — user templates ("Şablon olarak kaydet"); ordinary documents with `meta.category = "mine"`, so a host can also drop shared templates here
- `recovery/recovery.json` — autosave of unsaved tabs (every 30 s and on close); removed when nothing is unsaved

The frontend reaches these only through `read_data_file` / `write_data_file` / `delete_data_file` / `list_data_files`, which accept relative names inside the data folder only.

## 6. Checklist: adding Taslak to a launcher
1. Build `taslak.exe` (§1) and copy it to the launcher's modules folder.
2. Decide the data location: default `Taslak-Data` next to the exe, or set `TASLAK_DATA_DIR` in the launch environment.
3. Match the look: edit `src/style/tokens.ts` to the launcher colors, `npm run tokens`, rebuild.
4. Theme sync: launch with `--theme=<current theme>`; or pass `--settings=<launcher settings file>` and add
   `host-settings-map.json` (§3.3).
5. Add Taslak's shortcuts to the other modules' `modules.json`/bar (here: write Taslak's own `modules.json` with the
   other modules' commands so its ModuleBar can launch them).
6. Open documents from the launcher with `--file=<path>`; thanks to single-instance, repeated calls open new tabs.
7. Treat exit codes 10/11 as "WebView2 missing"/"startup failure" in the launcher.
8. Verify: cold start from an arbitrary folder, `--theme=dark`, a shortcut click, a second launch with `--file`.

## 4b. Window behaviour relevant to a host
- Closing the window with unsaved documents shows a native confirmation (Yes/No). A launcher that kills the process
  skips it — prefer closing the window normally.
- File dialogs and all file writes happen inside Taslak; the host never needs to provide paths except `--file`.

## Changelog
- **Clipboard fix (PANO.md):** Ctrl+C now writes a picture (through the existing `copy_png_to_clipboard`) instead of element JSON text. No new plugin, command or capability.
- **Polish phase (arrows):** optional document field `settings` (`junctionDots`, `separateOpposite`; written only when on) — additive, schema version unchanged.
- **Polish phase:** "Copy to clipboard" adds the backend command `copy_png_to_clipboard` (writes the Windows clipboard directly: `PNG` + `CF_DIBV5`; no new Tauri plugin or capability). Exported PNGs now carry a pHYs density chunk (96 DPI × scale). No host-facing changes.
- **Name / icon:** product name "Diyagram Oluşturucu" (window title, `productName`), new app icon. Unchanged for hosts: exe `taslak.exe`, `.taslak` files, `Taslak-Data`, identifier `app.taslak.desktop`. Release workflow names the copy `Diyagram-Olusturucu-<version>-portable.exe`.
- **Phase 7:** optional element fields `chart` (`kind`, `labels`, `series`, `showValues`) and `icon` (Lucide name) with new shape kinds `chart` and `icon` — additive, schema version unchanged. Export adds SVG and one-page-per-frame PDF. No new host-facing settings or capabilities.
- **Phase 6:** data folder gains `recent.json`, `templates/`, `recovery/` (see §5) and four restricted data-file commands; optional document field `meta` (`title`, `category`, `mode`) — additive, schema version unchanged. Closing the window also writes the recovery file before the unsaved-changes prompt.
- **Phase 5:** cards (`card` with `body` rich-text JSON, `labels`, `due`, `assignee`, `stripe`) and kanban `column` — additive, schema version unchanged. Inter italic (400/700) added to the bundled fonts.
- **Phase 4:** wireframe components (`shape: 'wf'` with `component/state/variant/value`) and device frames — additive, schema version unchanged. No new host-facing settings.
- **Phase 3:** new shape kinds and optional element fields (`lanes`, `orientation`, `cells`, `tag`, `operator`, connector `role`) — additive, schema version unchanged. Side panels (library / inspector) remember their open state in WebView local storage. Auto layout runs in a Web Worker (CSP `default-src 'self'` covers it).
- **Phase 2:** connectors (new element type in `.taslak`, schema version unchanged — older files simply have none), new chrome token `guide`.
- **Phase 1:** document model + `.taslak` format, editor, save/open dialogs (`tauri-plugin-dialog`), PNG/JPG/PDF export, unsaved-changes prompt. New capabilities: `dialog:allow-open/save/ask`, `core:window:allow-destroy`.
- **Phase 0:** CLI, tokens, `HostSettingsProvider`, `ModuleBar`/`modules.json`, `ModuleLauncher`, single instance, portable paths, WebView2 check.
