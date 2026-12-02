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

## Phase 2
- **Connectors are elements** (`type: 'connector'`) with two endpoints. An endpoint is either free (`x, y`) or bound to an element by `side + t` (position along the side, 0.5 = middle) or with `side: null` = "automatic" (best facing side; for straight lines the point where the center-to-center line leaves the outline). Anchors are projected onto the real outline (ellipse, diamond, triangle, hexagon) and follow rotation.
- **Rendering**: each connector is a React Flow node positioned at its route bounds; the node wrapper ignores the pointer and only a 14px transparent stroke along the path is clickable, so connectors never block the shapes beneath. Routes are computed by one pure function (`connectors/route.ts`) shared with export and cached by identity of the connector, its two ends and the obstacles near it.
- **Router**: own A* on a sparse orthogonal grid (obstacle borders inflated by 14px, endpoint stubs of 22px, midpoints, outer frame). Cost = length + 36 per bend (+72 if arriving against the target side); U-turns are not allowed. If no path exists (enclosed), a simple Z route is used. Obstacles are the boxes near the connector (240px around its ends, max 80) — a long arrow across a huge diagram may therefore cross far-away shapes it does not "see"; acceptable for performance.
- **Manual routing**: dragging an inner segment stores `waypoints`; they are kept (and moved along when both attached shapes move together) until "Otomatik yönlendir" resets them. The first/last segments are not draggable because they follow the side normals.
- **Deleting a shape deletes its connectors**; copying keeps connections inside the copied set and turns the others into free ends at their current position.
- **Quick add** (`+` and **Ctrl+Arrow**): same type and style, empty text, 64px gap, aligned; if the spot is taken it shifts sideways (±1, ±2… slots). The new shape is selected, so typing fills it; Ctrl+Arrow also works while typing (finishes the text first). Dragging a `+` shows a ghost and places the shape at the pointer (or connects to a shape it is dropped on). The view pans (160ms) when a new shape would be off screen.
- **Keyboard sink**: while one element is selected an invisible textarea keeps the focus, so text that arrives without a usable keydown (Turkish layouts, dead keys, IME, `İ` via insertText) still starts editing. Keystrokes typed before the editor mounts are buffered; the editor is mounted with `flushSync`.
- **Hover dots** (4 side midpoints) start a connector; dropping on empty canvas opens the quick shape picker (keys 1–9 or click; Esc keeps a free arrow). Holding Alt while dragging an end disables snapping. Snap rules: within 16px of a side midpoint → that midpoint; within 8px of a rectangle's edge → that exact position; anywhere else over the shape → automatic side.
- **Smart guides**: edges and centers of other boxes near the viewport (6 screen px threshold), equal spacing between two neighbours and continuation of a row's gap. Guides override grid snapping on that axis; Alt disables both. Guide color is a chrome token (`guide`).
- **Selected connectors** are drawn in the accent color; caps scale with the line width (S 1, M 1.5, L 2.5).
- Default connector: orthogonal, gray, no start cap, open arrow at the end, label font 12px.
- **Text measurer selection**: at startup the canvas measurer is used only if the canvas demonstrably renders the bundled Inter (Chromium / WebView2 — screen vs PNG mean pixel difference 0.07/255). Otherwise (seen on Linux WebKitGTK) a hidden-DOM-span measurer is used. On WebKitGTK the Caveat handwriting font can still wrap slightly differently; Windows (the target) is unaffected.
