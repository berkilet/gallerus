# Taslak

Whimsical-style desktop app for diagrams, wireframes and cards (Tauri 2 + React + React Flow). Fully offline.
The project brief is in [SPEC.md](SPEC.md); design decisions in [DECISIONS.md](DECISIONS.md); host-launcher integration in [INTEGRATION.md](INTEGRATION.md).

**Status:** Phase 1 (core editor and export) complete.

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
```

## Build the portable exe
```bash
npm install
npm run tauri build -- --no-bundle
```
Output: `src-tauri/target/release/taslak.exe` (Windows). No installer; copy it anywhere. See INTEGRATION.md.

## Command line
`taslak.exe [--theme=light|dark|system] [--file=<path.taslak>] [--settings=<path.json>]` — unknown arguments are ignored.

## Keyboard shortcuts (implemented so far)
| Key | Action |
|---|---|
| V / H | Select / hand tool |
| R / O / D / T / N | Box / ellipse / diamond / text / sticky note (then click on the canvas) |
| Double-click empty canvas | New rounded box, typing immediately |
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
| Ctrl+Shift+E | Export (PNG, JPG, PDF) |
| Ctrl+Tab | Next tab |

## Architecture (summary)
```
src/app       shell: ModuleBar, file menu, mode switcher, tabs, webview guards
src/host      HostSettingsProvider, ModuleLauncher, Tauri backend wrapper (files, dialogs)
src/model     document types, defaults, geometry, .taslak (de)serialization + migrations
src/style     tokens.ts (single source), palette, color resolution, themes, global CSS
src/text      FontRegistry, TextLayout (the only text measuring / line breaking)
src/shapes    pure SVG element component + shape outlines (screen AND export)
src/canvas    React Flow integration: nodes, handles, inline text editor, tools, clipboard, shortcuts
src/store     app store (tabs) + per-document store with Immer-patch undo/redo, commands
src/export    model → SVG → PNG/JPG (canvas) / PDF (jsPDF + svg2pdf, embedded TTFs)
src/ui        contextual toolbar, color picker, tool rail, export dialog
src/i18n      Turkish (default) / English strings
src-tauri     Rust shell: CLI args, paths, single instance, module launcher, WebView2 check
```
