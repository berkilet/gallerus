# Design decisions

Format: **decision** — reason.

## Phase 0
- **React 19** (spec says 18+) — current stable; React Flow 12+ supports it.
- **Fonts**: screen WOFF2 from `@fontsource/*` (latin + latin-ext subsets only, which cover Turkish); PDF TTFs copied from `@expo-google-fonts/*` into `src/assets/fonts` and committed (static weights: Inter 400/500/700, others 400/700). Fontsource ships no TTF.
- **Palette "Dolu" style in dark theme**: the spec says "white text on stroke fill". Dark-theme strokes are light pastels, where white text would fail WCAG AA (≈2:1). `autoTextColor()` therefore picks white or near-black by contrast (spec 6.1 also asks for automatic text color). Light theme uses white text; all pairs ≥ 4.5:1 (unit tested).
- **Palette numbers**: unit tests also enforce a "no neon" rule (RGB chroma limits), not only contrast.
- **Own Rust arg parser** instead of `tauri-plugin-cli` — the plugin errors on unknown args; spec requires they be ignored. Also accepts `--key value` and a bare `*.taslak` path (file association friendly).
- **modules.json keys are English** (`id, name, icon, command, args, cwd`); the Turkish names from the spec (`ad, ikon, komut, argümanlar, çalışma dizini`) are accepted as aliases. Extra: `position: "left"|"right"` places the shortcuts.
- **ModuleLauncher security**: the frontend only sends a module `id`; the Rust side looks the command up in `modules.json`. The config file is the allow-list, so no generic "run any command" API exists (no shell plugin needed).
- **Data folder**: `TASLAK_DATA_DIR` env → `<exe dir>/Taslak-Data` if writable (portable) → OS app-data folder. Resolved only in `src-tauri/src/paths.rs`. `modules.json` / `host-settings-map.json` are searched in the data folder first, then next to the exe.
- **Single instance** uses `tauri-plugin-single-instance` (Linux needs a D-Bus session; Windows uses a named mutex/window message). The second launch's args are forwarded as the `second-instance` event.
- **WebView2 check** runs in Rust before the webview is created (registry probe), shows a native Turkish `MessageBoxW`, exits with code 10. The text lives in Rust, not in the i18n files, because it must work before any UI exists.
- **Window chrome**: native OS title bar kept (no custom titlebar) — less risk, the ModuleBar sits directly under it.
- **Tabs in Phase 0** hold the raw parsed JSON only; the document model arrives in Phase 1.
- **Mode switcher** only stores the mode in Phase 0; the library panel and mode defaults arrive in Phase 3+.
- **Canvas interaction**: wheel pans, Ctrl+wheel zooms, Space/middle/right drag pans, left-drag is selection (per spec shortcuts).
- **TypeScript 5.9** (not 7) and **Vite 8 / Vitest 5** — TS 7 is the native port and ecosystem typings are not settled.
- **No Playwright yet** — optional in spec; Phase 0 visual checks were done with Chromium screenshots and a real Tauri binary under Xvfb.
