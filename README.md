# Diyagram Oluşturucu

Product name **Diyagram Oluşturucu** (code name `taslak`: exe, `.taslak` file format, `Taslak-Data` folder). Whimsical-style desktop app for diagrams, wireframes and cards (Tauri 2 + React + React Flow). Fully offline.
The project brief is in [SPEC.md](SPEC.md); design decisions in [DECISIONS.md](DECISIONS.md); host-launcher integration in [INTEGRATION.md](INTEGRATION.md).

**Status:** Phase 7 (charts, icons, SVG / multi-page PDF, diagram from text) complete. Windows builds: `.github/workflows/release.yml` (portable exe; a `v*` tag publishes a release).

## Requirements
- Node.js LTS (22+), npm
- Rust (stable) and the Tauri 2 prerequisites
  - Windows: Microsoft C++ Build Tools, WebView2 (preinstalled on Windows 10/11)
  - Linux: `libwebkit2gtk-4.1-dev build-essential libssl-dev librsvg2-dev libxdo-dev`

## Develop
```bash
npm install
npm run tauri dev      # desktop app with hot reload
npm run dev            # frontend only, in a browser (http://localhost:1420, e.g. ?theme=dark)
npm test               # frontend unit tests (Vitest)
(cd src-tauri && cargo test)
npm run tokens         # regenerate tokens.json from src/style/tokens.ts
npm run templates      # regenerate the built-in templates (src/templates/files) from src/templates/definitions.ts
```

## Build the portable exe
```bash
npm install
npm run tauri build -- --no-bundle
```
Output: `src-tauri/target/release/taslak.exe` (Windows). No installer; copy it anywhere. See INTEGRATION.md.

## Command line
`taslak.exe [--theme=light|dark|system] [--file=<path.taslak>] [--settings=<path.json>]` — unknown arguments are ignored.

## Start screen
New tabs open on the start screen: blank canvas per mode, recent files, the template gallery (16 built-in templates + your own) and, after a crash or an unsaved close, the recovery offer. Unsaved work is autosaved every 30 seconds to the data folder.

## Charts, icons and diagrams from text
- **Charts**: copy two or more columns in Excel and paste them on the canvas (Ctrl+V) — a column chart appears; double-click it to edit the data or switch to bar, line, area, pie or donut. Charts are also in the library.
- **Icons**: the library's "İkonlar" section and search (Turkish or English words: "terazi", "sözleşme", "building").
- **Diagram from text**: File → "Metinden diyagram…" (or paste) accepts a Mermaid flowchart (`flowchart TD`, `A[Başvuru] --> B{Uygun mu?}`, `subgraph … end`).
- **Export**: PNG, JPG, PDF (vector; one page per frame if wanted) and SVG, with a live preview and the output size/page count. Enter exports, Esc closes; the last settings are remembered.
- **Copy to clipboard** (Ctrl+Shift+C, File menu, command palette, export dialog): the selection — or the whole page — as a sharp PNG (2x, white background, 16 px margin) to paste straight into Word, Outlook or PowerPoint. It pastes at its on-screen size. Ctrl+C still copies elements inside the app.

## Keyboard shortcuts
| Key | Action |
|---|---|
| V / H | Select / hand tool |
| R / O / D / T / N | Box / ellipse / diamond / text / sticky note (then click on the canvas) |
| A | Arrow tool: drag from a shape (or anywhere) to another shape |
| Ctrl + Arrow keys | Add a connected copy of the selected shape in that direction (also while typing) |
| "+" around a selected shape | Click: connected copy · drag: place it yourself |
| Drag a hover dot on a shape edge | Draw an arrow; drop on empty canvas → quick shape picker (1–9) |
| Double-click / type on a selected arrow | Edit its label; drag the label to slide it along the line |
| Drag an arrow's middle segment | Manual route (toolbar → "Otomatik yönlendir" resets) |
| Alt while dragging an arrow end | Do not snap to shapes |
| Double-click empty canvas | New rounded box, typing immediately |
| Drag from the left library (or click a tile) | Insert flowchart / general / swimlane / org / mind map / sequence elements |
| C / S (card mode) | Card / kanban column |
| Double-click a card | Card editor (title, bold, italic, underline, lists, checklist, link) |
| Click a checklist box on a card | Toggle it |
| Wireframe mode: B / I / X / O | Button / text input / image placeholder / avatar |
| Ctrl+Shift+L | Auto layout (selection of 2+ or whole page; direction in the inspector) |
| Tab / Enter on a mind-map node | Add child / sibling (also while typing) |
| Drop a shape inside a swimlane / frame / group | It becomes a child and moves with the container |
| Double-click shape, Enter, or just start typing | Edit text (Esc or click elsewhere to finish) |
| Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y | Undo / redo |
| Ctrl+C / X / V, Ctrl+D | Copy / cut / paste, duplicate |
| Ctrl+Alt+C / Ctrl+Alt+V | Copy / paste style |
| Ctrl+A, Delete | Select all, delete |
| Arrow keys (Shift) | Nudge 1 px (8 px) |
| Ctrl+] / Ctrl+[ | Bring to front / send to back |
| Shift while resizing / rotating | Keep aspect ratio / 15° steps |
| Alt (hold) | Temporarily disable grid snapping |
| Wheel, Space+drag, middle drag | Pan |
| Ctrl + wheel | Zoom |
| Shift + 1 | Fit all |
| Ctrl+N / O / S / Shift+S / W | New tab / open / save / save as / close tab |
| Ctrl+Shift+E | Export (PNG, JPG, PDF, SVG) |
| Ctrl+Shift+C | Copy selection (or page) to the clipboard as an image |
| Ctrl+Tab | Next tab |
| Ctrl+K | Command palette: commands, elements, templates (e.g. "karar", "swimlane", "PDF olarak dışa aktar") |
| File › Şablon olarak kaydet | Save the document as a user template (start screen › Şablonlarım) |

## Architecture (summary)
```
src/app       shell: ModuleBar, file menu, mode switcher, tabs, webview guards
src/host      HostSettingsProvider, ModuleLauncher, Tauri backend wrapper (files, dialogs)
src/model     document types, defaults, geometry, .taslak (de)serialization + migrations
src/style     tokens.ts (single source), palette, color resolution, themes, global CSS
src/text      FontRegistry, TextLayout (the only text measuring / line breaking)
src/shapes    pure SVG element component + shape outlines, composite and wireframe renderers (screen AND export)
src/canvas    React Flow integration: nodes, handles, inline editors, tools, clipboard, smart guides, shortcuts
src/connectors anchors, orthogonal A* router, route geometry, connector SVG (screen + export)
src/store     app store (tabs) + per-document store with Immer-patch undo/redo, commands
src/export    model → SVG → PNG/JPG (canvas) / PDF (jsPDF + svg2pdf, embedded TTFs)
src/ui        contextual toolbar, color picker, tool rail, inspector, export dialog
src/library   element library (items, search, panel)
src/layout    elkjs (Web Worker) auto layout, sequence/swimlane layouts
src/i18n      Turkish (default) / English strings
src-tauri     Rust shell: CLI args, paths, single instance, module launcher, WebView2 check
```
