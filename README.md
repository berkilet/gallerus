# Taslak

Whimsical-style desktop app for diagrams, wireframes and cards (Tauri 2 + React + React Flow). Fully offline.
The project brief is in [SPEC.md](SPEC.md); design decisions in [DECISIONS.md](DECISIONS.md); host-launcher integration in [INTEGRATION.md](INTEGRATION.md).

**Status:** Phase 0 (skeleton, design system, integration hooks) complete.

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
| Wheel | Pan |
| Ctrl + wheel | Zoom |
| Space + drag | Pan |
| Shift + 1 | Fit all |

Tool shortcuts (V, H, R, O, D, A, T, N, C, P), Ctrl+K etc. arrive with their phases.

## Architecture (summary)
```
src/app       shell: ModuleBar, mode switcher, tabs, webview guards
src/host      HostSettingsProvider, ModuleLauncher, Tauri backend wrapper
src/style     tokens.ts (single source), palette, themes, global CSS
src/text      FontRegistry (TextLayout comes in Phase 1)
src/canvas    React Flow canvas
src/store     Zustand app store
src/i18n      Turkish (default) / English strings
src-tauri     Rust shell: CLI args, paths, single instance, module launcher, WebView2 check
```
