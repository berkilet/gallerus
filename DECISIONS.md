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

## Phase 1
- **Colors in the model are hue references** (`style.color = "blue"`) plus a fill style (`tint | solid | outline | transparent`). Roles (`bg/fill/stroke/text`) are resolved at render time per theme — equivalent to storing `"blue.fill"` tokens but keeps one field instead of three. Custom colors store a hex and derive the four roles (`style/resolve.ts`).
- **React Flow is only the viewport/selection/drag engine.** The document lives in our Zustand store (per tab); nodes are derived from it (cached per element object, so unchanged elements keep their node). Node size is set from the model (`width/height`), not measured.
- **Own resize/rotate handles** instead of `NodeResizer`: they work in the element's rotated frame (`resizeRect` keeps the opposite edge fixed in world space, unit tested). Shift = keep aspect ratio / snap rotation to 15°; resize edges snap to the 8px grid unless Alt is held; rotation softly snaps to 0/90/180/270.
- **Gestures**: drag, resize, rotate and an inline-text session each become ONE undo step (`beginGesture/endGesture`, Immer patches concatenated). Creating a text element and abandoning it empty is cancelled without leaving history.
- **Text alignment uses TextLayout widths** (`<tspan x>` computed per line, always `text-anchor: start`), never the renderer's own measurement. Screen, PNG and PDF therefore share a single measuring source. Fonts are measured with `canvas.measureText` after `document.fonts.ready`.
- **Weights**: only Inter ships 500; other families map 500 → 400 (`effectiveWeight`) in both layout and rendering, so nothing is synthesized.
- **Auto-grow** only grows shapes (in 8px steps); text elements fit their height exactly. Width never changes automatically.
- **Typing with exactly one element selected edits its text**, even for letters that are tool shortcuts (R, O, …). Tool letters act when nothing (or several things) is selected. Enter edits with all text selected; Esc / Ctrl+Enter / clicking elsewhere finishes.
- **Color picker** merges "hue × role" into a grid of hue × fill style (Açık ton / Dolu / Yalnızca kenar) — one click sets both. Then transparent + stroke style, custom hex (native color input + hex field) and the last 8 custom colors (localStorage).
- **PDF**: `jsPDF` (unit pt, 1 px = 0.75 pt) + `svg2pdf.js`. Fonts are registered as `addFont(file, family, 'normal', weight)` so jsPDF's style key (`normal`/`bold`/`500normal`) matches what svg2pdf looks up; `putOnlyUsedFonts` keeps the file clean. A4/A3 scale the drawing down to fit inside a 28 pt margin (never up).
- **PNG/JPG**: the SVG embeds the used TTFs as base64 `@font-face` before being drawn into a scaled canvas. JPG never has transparency: "transparent" falls back to white.
- **File writing** goes through two Rust commands (`write_text_file`, `write_binary_file` – base64) with atomic temp-file + rename. Paths come only from native dialogs (`tauri-plugin-dialog`).
- **Unsaved changes**: closing a tab or the window asks (native dialog). An empty untitled tab never asks.
- **Group (Ctrl+G) and the inspector** are not in Phase 1's list; grouping arrives with Phase 2/3 tooling, the inspector in Phase 3.
- Browser fallback (`npm run dev` without Tauri): open uses a file input, save/export download the file. Only for development.
