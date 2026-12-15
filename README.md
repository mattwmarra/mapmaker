# Mapmaker

A desktop battlemap editor for D&D and other tabletop RPGs. Draw rooms, light them, furnish them with the art you already own, and export to print or to your virtual tabletop.

> **Disclosure:** AI (Claude) was used in engineering this app. No artists' assets are included or bundled - Mapmaker ships with no art. You bring your own: it reads the asset folders and Dungeondraft packs you already own.

![A lit dungeon in Mapmaker: joined rooms with walls and doors, warm lights casting shadows from the walls, and the grid over the top](docs/images/hero.png)

## Why Mapmaker

- **Rooms build their own walls.** Drag out a rectangle, ellipse or polygon and you get a room with walls around it. Draw one touching another and they join into one structure, and Mapmaker asks whether the shared wall gets a door. Click a wall to put a door or window in it, snapped to whole squares. Those same walls, doors and windows stop light and sight and go straight into the VTT export - you never trace walls a second time.
- **Real dynamic lighting.** Circle, line, cone and gradient lights, plus shadow "lights" for magical darkness. Local lights are stopped by walls, closed doors and any object you mark as blocking light, with shadows cast from the object's actual outline. Windows let light through. Shadows are computed on the GPU, so they update as you drag.
- **Paths, water and labels.** Lay roads, rivers and fences along smooth curves that fade into the ground. Draw ponds, seas, swamps and lava with a shoreline that deepens toward the middle, foam and rippling light. Add room numbers and place names in four fonts, on layers you can mark GM only.
- **Soft painting and a paint bucket.** Paint layers blend textures into each other with soft edges and adjustable opacity, for mud over grass or moss over stone. Floor layers fill crisply. Paint with a brush, rectangle, ellipse, polygon or freehand lasso, or click once to fill a whole patch with the bucket.
- **Scatter brushes.** Paint a forest or a rubble field in one stroke. Set density, minimum spacing, and random rotation, scale, flip, shade and fade, with a live preview of one brush dab. The eraser clears whatever is under the brush.
- **Uses the art you already own.** Add any folder of images or any Dungeondraft `.dungeondraft_pack` file. Mapmaker sorts every image into objects, floors and textures, walls, doors and windows from the pack's layout and the folder and file names, and you can override any folder from its right-click menu. Browse as a folder tree or search, sorted A-Z or by recently used across every source. Import a pack's tags as nested asset groups.
- **Exports that work at the table.** A high-resolution PNG, JPEG or lossless WEBP, or an animated WebM loop of flickering and pulsing lights, at up to 1024 pixels per square, rendered in tiles so a huge map never hits a GPU texture limit. Or Universal VTT (`.dd2vtt`) with walls, doors (open or closed), windows, lights and light-blocking objects, ready to import into your virtual tabletop.
- **Photoshop-style layers.** Blend modes (normal, multiply, screen, overlay, add, darken, lighten), opacity, hide and lock, drag to reorder, with thumbnails. Lighting is a layer too, multiplied over the map with its own ambient color.
- **Your work survives.** Unsaved changes are kept on disk a second after every edit, so a crash or a closed window loses nothing - Mapmaker offers to restore them next launch. It asks before closing over unsaved work, and File lists your recent maps.
- **Maps that travel.** A `.mapmaker` file carries every image it uses, so it opens on another machine without the original packs.
- **Desktop-native and GPU-rendered.** A Rust core reads packs, builds thumbnails and encodes exports. PixiJS draws the map on the GPU, on demand, and the grid stays crisp at any zoom.

## A tour by mode

The mode bar over the canvas runs in the order a map is built: 1 Paint, 2 Structure, 3 Path, 4 Place, 5 Scatter, 6 Light, with Tab for Edit. Tap a number to switch, or hold it to use that mode until you let go. Press the current mode's number again to step through its tools. Each mode works on its own kind of layer and moves you to one, creating it if the map has none. New layers stack from the ground up: textures, rooms, then paint, water and paths over the room floors, with the walls still standing over them.

### Paint

![Two textures blended softly into each other on a paint layer](docs/images/paint.png)

On a paint layer, textures blend softly with adjustable softness and opacity. On a floor layer they fill crisply. Draw with the brush, rectangle, ellipse, polygon, lasso, or the paint bucket, and erase with any of them.

Switch to **Water** to draw ponds, rivers, seas and flooded rooms with the same shapes. Water drawn touching a body joins it, and the shore width, colors, foam and ripples are set on the bar, with Pond, Sea, Swamp and Lava presets.

### Structure

![Structure mode: two joined rooms with a door in the shared wall, a window, and the structure editor open](docs/images/structure.png)

- **Room** draws a room as a rectangle, ellipse, polygon or corridor (a path with a width), with walls around it and a live size readout in squares and feet. **When rooms touch** decides once how a new room joins its neighbors: ask, a door, a solid wall, or open, which merges them into one room for L-shapes and alcoves. A room drawn inside another splits it.
- **Door** and **Window** click into a wall, curved walls included. Without art, a door draws a plain leaf and a window a thin pane.
- **Select** picks a room, door or window and opens the structure editor, where you set floor, wall, door and window art and whether each door starts open. Drag a room to move it or its handles to resize it, and its doors and windows follow.
- **Floor** paints floors with no walls, for paths and yards.
- **Sight walls** draws free-standing walls and doors that block sight with no art, and that can block light or let it through.

### Path

Pick path art and click points to lay it along a curve; drag while placing a point to watch the curve bend, and double-click, press Enter or click the first point to finish. Set the width, smooth or straight, faded ends, and whether the path blocks light like a wall. In Edit mode, drag a path's points, and change its width and light blocking from the panel.

### Place

Pick an object in the asset browser and click to place it. Stamps snap to the grid by their footprint, and the placement scale sets how big they land. Ctrl+click or Shift+click several assets to place from a random mix of them, or press Ctrl+G to save the mix as an asset group. Press R to turn the next stamp a quarter turn (Shift+R back, Alt+R by 15 degrees) and F to flip it before it lands. With nothing picked, Place selects and moves stamps like Edit. Hold Ctrl to borrow Edit mode without leaving Place.

### Scatter

![Scatter mode painting a field of stamps with random rotation, scale and spacing, with the one-dab preview open](docs/images/scatter.png)

A brush that drops the picked assets as you paint. Density, spacing, rotation, scale, flip, shade and fade are all adjustable, and the preview shows one dab with the current settings. `[` and `]` resize the brush.

### Light

![Warm lights in a dark dungeon, with shadows cast by walls and a closed door and light spilling through a window](docs/images/lighting.png)

Drag to draw a light, or click for one of the default size. Choose circle, line, cone or gradient; light or shadow; global (like the sun, never stopped) or local (stopped by walls and closed doors). Set color, intensity, softness, and a cone's spread or a line's width. Click anywhere a light shines to select and edit it; where lights overlap, the one shining from nearest the click wins. Alt+click or Alt+drag adds a light inside another. Tick **Blocks light** on the Place or Scatter bar, or on any stamp in Edit mode, and it casts a shadow from its true outline, drop shadow excluded. Turn on **Vision** (or hold V) to see exactly what can be seen from the pointer. Sight walls and doors show faintly in every mode, and Edit can trace sight walls from a stamp's outline.

### Edit

Edit works on whatever layer is active: stamps, paint strokes, texture patches, rooms, lights, paths, water and labels. Click to select, Shift+click and box-select to add, drag to move, use the handles to scale and rotate, press F to flip, nudge with the arrow keys, and cut, copy, paste and duplicate with Ctrl+X, Ctrl+C, Ctrl+V and Ctrl+D. The properties panel edits the selection, such as a stamp's tint and opacity or a label's text and font. Double-click a label layer to add a label. Tab jumps into Edit mode and back.

### Export

![The export dialog over a finished map, with format, pixels per square and the grid option](docs/images/export.png)

File > Export (Ctrl+E) writes PNG, JPEG, lossless WEBP, an animated WebM loop or Universal VTT. GM-only label layers are left out unless you keep them. Lighting can be baked into the image, written into the file as dynamic lights, or both, and light-blocking stamps go into the file as line of sight. Before exporting, the dialog lists anything the format drops or approximates. It remembers your last settings, and starts at 140 pixels per square, which suits most tabletops. Virtual tabletops draw their own grid, so it is left out unless you include it.

## Getting started

Prerequisites:

- [Node.js](https://nodejs.org/) (a current LTS release)
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- The [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS (WebView2 on Windows, Xcode Command Line Tools on macOS, WebKitGTK on Linux)

```sh
npm install
npm run tauri dev     # run the app with hot reload
npm run tauri build   # build installers into src-tauri/target/release/bundle
```

Then add your art: in the asset browser, add a folder or a Dungeondraft pack. Set pixels per square in the folder settings if your art is not drawn at the map's scale.

## Keyboard shortcuts

On macOS, use Cmd in place of Ctrl.

| Keys | Action |
| --- | --- |
| Ctrl+N | New map |
| Ctrl+O | Open map |
| Ctrl+S / Ctrl+Shift+S | Save / Save as |
| Ctrl+E | Export |
| Ctrl+Z | Undo |
| Ctrl+Shift+Z or Ctrl+Y | Redo |
| Ctrl+A | Select everything on the active layer |
| Ctrl+G | Make an asset group from the selected assets |
| Mouse wheel | Zoom at the cursor |
| Ctrl+= / Ctrl+- | Zoom in / out |
| Ctrl+0 | Fit the map to the window |
| Space+drag or middle-drag | Pan |
| 1 to 6 | Paint, Structure, Path, Place, Scatter, Light; hold to use a mode until you let go, press again to step its tools |
| Tab | Switch to Edit mode and back |
| ` | Go back to the previous mode |
| Shift+Tab | Toggle grid snapping |
| Hold Ctrl | Borrow Edit mode from Place or Scatter |
| `[` / `]` | Shrink / grow the brush (Scatter, Paint, Structure floors) |
| X | Toggle erase (Scatter, Paint, Structure floors), or shadow (Light) |
| G | Toggle a light between global and local (Light) |
| Hold V | Check vision from the pointer (Light) |
| Delete or Backspace | Delete the selection (Edit, Light, Structure), or the last point while drawing a polygon |
| F | Flip the selected stamps (Edit), or the next stamp (Place) |
| R / Shift+R / Alt+R | Turn the next stamp 90 degrees, back 90, or 15 degrees (Place) |
| Ctrl+X / Ctrl+C / Ctrl+V | Cut, copy, paste the selection |
| Ctrl+D | Duplicate the selection one square over |
| Arrow keys | Nudge the selection a square (Shift: five), or a tenth of a square with snapping off |
| Esc | Deselect, cancel the drawing in progress, or stop placing |
| Enter or double-click | Finish a polygon or sight wall |
| Shift while dragging a shape | Square or circle |
| Shift / Alt while rotating | Snap to 15 degree steps / quarter turns |
| Shift+click / Shift+drag | Add to the selection (Edit) |
| Ctrl+click / Shift+click an asset | Pick several assets |
| Alt+click or Alt+drag | Add a light inside another (Light) |
| Right-click | The current tool's context menu |
| Drag a number field | Scrub the value; hold Shift for fine steps |

## Development

```sh
npm run dev       # Vite dev server only, without the Tauri shell
npm run build     # build the frontend
npm run lint      # ESLint
npm run check     # svelte-check type checking
npm test          # Vitest
```

From `src-tauri`:

```sh
cargo test
cargo clippy
```

Before calling a change done: `npm run lint && npm run check && npm run build && npm test`, then `cargo test` and `cargo clippy` in `src-tauri`.

### CI and releases

GitHub Actions runs the same checks on every pull request and every push to `master` (`.github/workflows/ci.yml`): lint, typecheck, tests and the frontend build on Linux, then `cargo test` and `cargo clippy` on Windows. Once they pass on `master`, it builds the Windows installers (MSI and NSIS) and keeps them for 30 days as a build artifact on the workflow run.

To publish a release:

1. Set the same version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, and commit it.
2. Tag the commit and push the tag: `git tag v0.2.0 && git push origin v0.2.0`.

The release workflow (`.github/workflows/release.yml`) checks the tag matches all three versions, runs every check again, builds for Windows, macOS and Linux into a draft release, and publishes it only once all three builds succeed. The builds are not code-signed, so Windows SmartScreen and macOS Gatekeeper warn on first launch.

## Tech stack

- [Tauri 2](https://v2.tauri.app/) desktop shell, with a Rust core for the asset library, Dungeondraft pack reading, thumbnails, map files and export encoding
- [Svelte 5](https://svelte.dev/) and SvelteKit (static adapter) for the interface
- [PixiJS 8](https://pixijs.com/) for GPU rendering, lighting and shadows
- [polygon-clipping](https://github.com/mfogel/polygon-clipping) for floor, paint and room shapes
- TypeScript, Vite, Vitest and ESLint

## License

TBD
