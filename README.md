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
New tabs open on the start screen: blank canvas per mode, recent files, the template gallery (16 built-in templates + your own) and, after a crash or an unsaved close, the recovery offer. Unsaved work is autosaved every 30 seconds to the data folder. The start screen follows the light / dark theme, and sample dates in templates and library items are always around today.

## Charts, icons and diagrams from text
- **Charts**: copy two or more columns in Excel and paste them on the canvas (Ctrl+V) — a column chart appears; double-click it to edit the data or switch to bar, line, area, pie or donut. Charts are also in the library.
- **Icons**: the library's "İkonlar" section and search (Turkish or English words: "terazi", "sözleşme", "building").
- **Diagram from text**: File → "Metinden diyagram…" (or paste) accepts a Mermaid flowchart (`flowchart TD`, `A[Başvuru] --> B{Uygun mu?}`, `subgraph … end`).
- **Export**: PNG, JPG, PDF (vector; one page per frame if wanted) and SVG, with a live preview and the output size/page count. Enter exports, Esc closes; the last settings are remembered.
- **Arrows that share a path**: when arrows split from a shared trunk or run along the same stretch in opposite directions, selecting one shows a small toggle in its toolbar: "Ayrılma noktalarını göster" (a dot where they split) and "Zıt yönlü okları ayır" (opposite arrows side by side). Both are per document, off by default, and also in the inspector's "Belge" section and the command palette.
- **Cards**: a new card is just a title. Select it and click its label, date, flag or avatar to change it, or use the faint "Etiket / Tarih / Kişi / Öncelik" buttons below it for what is missing (also in the card toolbar, for several cards at once). Keys **1 / 2 / 3** set low / medium / high priority, **0** removes it; the priority colours the card's top strip and flag.
- **Ctrl+C into Word, Outlook, PowerPoint**: Ctrl+C copies the selection twice — as editable elements inside the app (Ctrl+V in any tab) and as a sharp PNG picture on the system clipboard (2x, white background, 16 px margin, sized like the 100 % view), so Ctrl+V in Word, Outlook, PowerPoint or Teams pastes the drawing. No element data ever reaches the system clipboard. **Görsel olarak kopyala** (File menu, command palette, export dialog, Ctrl+Shift+C) copies only the picture: the selection, or the whole page when nothing is selected.

## Keyboard shortcuts
Press **F1** (or the ? icon at the top right) for the searchable shortcut guide inside the app.

<!-- shortcuts:start (generated from src/shortcuts/registry.ts; npm run docs:shortcuts) -->
### Basics
| Keys | Action |
|---|---|
| V | Select |
| H | Hand |
| Ctrl+K | Command palette |
| F1 | Keyboard shortcuts |
| Ctrl+Z | Undo |
| Ctrl+Shift+Z / Ctrl+Y | Redo |
| Ctrl+A | Select all |
| Delete / Backspace | Delete |
| Esc | Clear selection |
| Ctrl+C | Copy (pastes into Word and Outlook as a picture) |
| Ctrl+X | Cut |
| Ctrl+V | Paste (an Excel table becomes a chart) |

### Drawing
| Keys | Action |
|---|---|
| R | Box |
| O | Ellipse |
| D | Diamond |
| T | Text |
| N | Sticky note |
| click, drag | Add from the library |
| double-click | New box on empty canvas |
| Enter | Edit text (or just start typing) |
| Esc / Ctrl+Enter | Finish text |
| Tab | Mind map: child |
| Enter | Mind map: sibling |

### Connections
| Keys | Action |
|---|---|
| A | Arrow |
| Ctrl+←↑→↓ | Add a connected copy that way |
| click, drag | Shape's + button: connected copy |
| drag | Draw an arrow from a dot on a shape's edge |
| 1–9 | Pick in the quick shape picker |
| drag | Route an arrow by hand (drag a middle segment) |
| drag | Slide an arrow label along the line |
| Alt + drag | Move an arrow end without snapping |
| double-click | Edit an arrow's label |

### Editing
| Keys | Action |
|---|---|
| Ctrl+D | Duplicate |
| Ctrl+Alt+C | Copy style |
| Ctrl+Alt+V | Paste style |
| ←↑→↓ / Shift+←↑→↓ | Nudge (1 px, 8 px with Shift) |
| Ctrl+] | Bring to front |
| Ctrl+[ | Send to back |
| Ctrl+Shift+L | Auto layout |
| drag | Drop into a swimlane or frame to put it inside |
| Shift + while resizing | Keep ratio, rotate in 15° steps |
| Alt + hold | Temporarily disable grid snapping |

### View
| Keys | Action |
|---|---|
| Space + drag | Pan the canvas (wheel and middle button too) |
| Ctrl + wheel | Zoom in, out |
| Shift+1 | Fit to screen |

### File
| Keys | Action |
|---|---|
| Ctrl+N | New |
| Ctrl+O | Open |
| Ctrl+S | Save |
| Ctrl+Shift+S | Save as |
| Ctrl+W | Close tab |
| Ctrl+Tab / Ctrl+Shift+Tab | Next, previous tab |
| Ctrl+Shift+E | Export |
| Ctrl+Shift+C | Copy as image |

### Wireframe
| Keys | Action |
|---|---|
| B | Button |
| I | Input |
| X | Image |
| click | Open the calendar of a date picker |
| O | Avatar |

### Cards
| Keys | Action |
|---|---|
| C | Card |
| S | Column |
| double-click | Open the card editor |
| click | Tick a checklist box |
| 3 | Card priority: high |
| 2 | Card priority: medium |
| 1 | Card priority: low |
| 0 | Remove card priority |
| click | Edit a card’s label, date, person or flag |
<!-- shortcuts:end -->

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
