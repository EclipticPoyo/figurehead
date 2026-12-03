# Figurehead Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A first release candidate of the Figurehead editor: gallery, direct-manipulation editor, templates, saving, export and the existing branding screen.

**Architecture:** `editor.html` loads classic scripts that share one `FH` global. Our own plain scene model is the source of truth for saving, undo, templates and backups; Fabric.js only draws it and handles manipulation. The demo (`cover-maker.html`, `index.html`) is untouched until the owner approves the candidate.

**Tech Stack:** HTML, CSS, plain JavaScript, Fabric.js 7.4.0 (MIT, vendored), IndexedDB. Tests run in headless Edge driven by Node 20, with no packages.

**Spec:** `docs/superpowers/specs/2026-12-03-figurehead-editor-design.md`

## Global Constraints

- Opens from `file://` and from GitHub Pages. No installs, no build step, no ES module imports.
- Work only on branch `design-tool`. Never merge to `main`. Do not push without the owner's go-ahead (the repo is public).
- Commit messages carry no Claude or co-author lines.
- Images never leave the user's computer.
- No Jellyfin logos or artwork. No "unofficial" notice in the README.
- No 3D lettering, image generation or downloading, accounts or server.
- Not in this candidate: curved text, custom fonts, rotation, shapes, stickers, background removal, Plex and Emby, applying one template to several libraries at once.
- Sizes: Cover 1920×1080, Poster 1000×1500, Banner 1000×185, Custom 16 to 8000 px per side.
- Fonts: Anton (default), Bebas Neue, Oswald 600, League Gothic, Archivo Black, Montserrat 800, Poppins 700, Playfair Display 800, Cinzel 700, Russo One, plus Inter.
- Layout copies `mockups/mockup-editor-layout.html`; copy the layout, not its code. Controls are never hidden behind menus.

## Review Focus

1. A very large photo (8000×6000): it displays, filters and exports without turning blank or freezing the page. (Tasks 4, 6)
2. The tab is closed within a second of an edit: the edit is still there on reopening. (Task 5)
3. The same artwork is open in two tabs: the user is warned, not silently overwritten. (Task 5)
4. Export or thumbnail straight after page load: the chosen font is used, not a fallback. (Task 2)
5. An artwork with an unfilled image slot is exported: no placeholder text or outline appears in the PNG. (Task 4)

## Files

| File | Responsibility |
| --- | --- |
| `editor.html` | Page structure and script tags |
| `src/styles.css` | All styling for the editor and gallery |
| `src/model.js` | Scene model, types, defaults, validation |
| `src/render.js` | Scene to Fabric objects, fonts, PNG export |
| `src/editor.js` | Selection, manipulation, layers, undo |
| `src/panel.js` | Right-hand settings and effects |
| `src/store.js` | IndexedDB, autosave |
| `src/gallery.js` | Gallery and New screen |
| `src/templates.js` | Built-in and user templates |
| `src/backup.js` | Backup file, zip export |
| `src/branding.js` | Branding tab ported from the demo |
| `lib/fabric.min.js`, `lib/LICENSE-fabric.txt` | Vendored library |
| `tests/tests.html`, `tests/run.js` | Browser tests and runner |

## Shared model (defined in Task 2, used everywhere)

```
Scene    { background: '#rrggbb', layers: Layer[] }            // index 0 is the bottom
Layer    { id, type: 'text'|'image'|'fade', name, x, y, hidden, locked }   // x,y = centre, artwork px
 text    + { text, font, size, spacing,                         // spacing in px
             fill: { c1, c2: null|'#rrggbb' },
             outline: { width, color }, shadow: { on, blur, dx, dy, color }, glow: { blur, color } }
 image   + { assetId: null|string, w, h, zoom, px, py,         // assetId null = empty slot; zoom >= 1; px,py 0..1
             adjust: { brightness, contrast, saturation, blur, tintColor, tintAmount } }
 fade    + { w, h, color, opacity }                            // opaque at the bottom, clear at the top
Artwork  { v:1, id, name, type:'cover'|'poster'|'banner'|'custom', width, height, scene, updated, thumb: Blob }
Template { v:1, id, name, type, width, height, scene, builtin }
Asset    { id, blob: Blob }
```

Scenes hold asset ids, never image data, so undo snapshots stay small.

---

### Task 1: Test runner and library check (gate)

**Files:** Create `lib/fabric.min.js`, `lib/LICENSE-fabric.txt`, `tests/tests.html`, `tests/run.js`

**Interfaces:**
- Produces: `test(name, async fn)`, `assert(cond, msg)`, `assertEqual(actual, expected)` in `tests.html`; `node --experimental-websocket tests/run.js` runs every test.

- [ ] **Step 1:** Get Fabric 7.4.0 with `npm pack fabric@7.4.0` in the scratchpad; copy its browser (UMD) minified build and licence into `lib/`. Confirm a classic `<script>` exposes `window.fabric`.
- [ ] **Step 2:** Write `tests/run.js`: start headless Edge with `--remote-debugging-port` and a temporary profile, open `tests/tests.html` over `file://`, wait for `window.testResults`, print each failure, exit 1 on any failure.
- [ ] **Step 3:** Write these checks in `tests.html`, each reading pixels from a rendered canvas:
  - `gradient_outline_shadow_glow_together`: one text object shows both gradient colours, the outline colour, the offset shadow colour and the glow colour.
  - `filters_large_image`: brightness, contrast, saturation, blur and tint on a generated 8000×6000 image give a non-blank result in under 3 s.
  - `indexeddb_blob_roundtrip_file_url`: a Blob written and read back has the same size.
  - `export_not_tainted`: `toBlob` succeeds after drawing a user image loaded from a Blob.
- [ ] **Step 4:** Run the tests. Fabric allows one shadow per object, so shadow plus glow needs a text subclass that draws a glow pass first; add that to pass the first check.
- [ ] **Step 5:** **Gate:** if any check cannot be made to pass, stop and report to the owner.
- [ ] **Step 6:** Commit `Add Fabric.js, a test runner and the library checks`.

### Task 2: Scene model, renderer and export

**Files:** Create `src/model.js`, `src/render.js`; modify `tests/tests.html`

**Interfaces:**
- Produces: `FH.TYPES` (name → `{w,h}`), `FH.FONTS`, `FH.newLayer(type, overrides): Layer`, `FH.newArtwork(type, size?): Artwork`, `FH.validScene(x): boolean`, `FH.loadFonts(scene): Promise`, `FH.render(fabricCanvas, scene, width, height, getAsset, {forExport}): Promise`, `FH.exportPng(artwork, getAsset): Promise<Blob>`; `getAsset(id): Promise<Blob>`.

- [ ] **Step 1:** Tests: `types_have_spec_sizes` (1920×1080, 1000×1500, 1000×185); `custom_size_clamped` (5 → 16, 90000 → 8000); `invalid_scene_rejected` (`null`, `{}`, unknown layer type); `export_has_artwork_size` (decoded PNG dimensions equal the type's); `export_waits_for_font` (on a fresh page, a text export in Anton differs from the same text in the fallback); `hidden_layer_not_exported`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement. `exportPng` renders on an offscreen canvas at full size after `loadFonts`; preview and export share `FH.render`.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `Add the scene model, renderer and PNG export`.

### Task 3: Editor with text and layers

**Files:** Create `editor.html`, `src/styles.css`, `src/editor.js`, `src/panel.js`; modify `tests/tests.html`

**Interfaces:**
- Consumes: Task 2.
- Produces: `FH.editor.open(artwork, getAsset)`, `.scene()`, `.select(id|null)`, `.add(layer)`, `.update(id, patch, {record})`, `.remove(id)`, `.reorder(id, toIndex)`, `.duplicate(id)`, `.undo()`, `.redo()`, `.onChange(fn)`; `FH.panel.show(layer|null)`.

- [ ] **Step 1:** Tests: `add_update_remove`; `undo_redo_restores` (add, move, undo twice gives the empty scene, redo twice gives the moved layer); `drag_is_one_undo_step`; `snap_to_centre` (a layer within 12 screen px of centre lands exactly on it); `nudge` (arrow 1 px, Shift 10 px); `delete_key_ignored_while_typing`; `locked_layer_not_selectable_on_canvas`; `fit_any_shape` (1000×185 and 1000×1500 artwork each fit inside the stage).
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Build the layout: top bar (name, Undo, Redo, Export), left (+ Text, + Image, layers with thumbnails, drag reorder, hide, lock, delete), centred artwork, right panel with font, size, letter spacing and colour. Corner resize, guide lines, double-click to type, right-click menu (front, back, duplicate, delete), Ctrl+Z / Ctrl+Y. Undo is a stack of scene snapshots, capped at 100.
- [ ] **Step 4:** Run; expect PASS. Screenshot `editor.html` headlessly at 1440×810 and 1280×720 and check nothing overlaps or scrolls sideways.
- [ ] **Step 5:** Commit `Add the editor with text, layers and undo`.

### Task 4: Images and slots

**Files:** Modify `src/editor.js`, `src/render.js`, `src/panel.js`, `tests/tests.html`

**Interfaces:**
- Produces: `FH.editor.addImage(file, slotId?): Promise`; assets passed to `FH.editor.onAsset(fn(asset))`.

Behaviour: an image layer is a frame the picture always covers. Corners resize the frame, side handles crop it, dragging moves it, and double-click enters pan mode (drag pans inside the frame, slider zooms 1 to 4; Escape or click outside leaves). A first image fills the artwork. Dropping onto a slot fills that slot.

- [ ] **Step 1:** Tests: `non_image_rejected` (message "That file is not an image.", scene unchanged); `corrupt_image_rejected`; `image_covers_frame_at_any_pan` (portrait and very wide images, px/py 0 and 1: no frame pixel is background); `slot_fill_keeps_frame`; `empty_slot_absent_from_export`; `huge_image_exports`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement; add + Image and file drop.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `Add images, cropping and image slots`.

### Task 5: Saving and gallery

**Files:** Create `src/store.js`, `src/gallery.js`; modify `editor.html`, `tests/tests.html`

**Interfaces:**
- Produces: `FH.store.open(dbName='figurehead')`, `.put(kind, obj)`, `.get(kind, id)`, `.all(kind)`, `.del(kind, id)` for kinds `artworks`, `templates`, `assets`; `.autosave(getArtwork): {touch(), flush(): Promise}`; `.pruneAssets()`.

Behaviour: autosave 500 ms after a change and immediately on `visibilitychange` hidden and `pagehide`. The top bar shows "Saving…", "Saved" or "Couldn't save: …". A `BroadcastChannel` warns when the open artwork is open elsewhere. Tabs: My artwork, Branding, + New. Gallery thumbnails keep each artwork's shape; rename, duplicate, delete with confirmation; empty state offers + New. New offers Cover, Poster, Banner, Custom.

- [ ] **Step 1:** Tests: `artwork_and_asset_survive_reopen`; `flush_saves_pending_edit` (edit, flush immediately, read back); `save_failure_reported` (a rejecting put shows "Couldn't save"); `prune_keeps_assets_used_by_artworks_or_templates`; `delete_needs_confirm`; `second_tab_warns`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `Add autosave and the artwork gallery`.

### Task 6: Effects and image adjustments

**Files:** Modify `src/panel.js`, `src/render.js`, `src/editor.js`, `tests/tests.html`

Controls, all visible on the right: five text presets (Plain, Sunset, Neon, Outline, Ice, values as in the mockup), gradient, outline, shadow, glow; brightness, contrast, saturation, blur, tint for images; **+ Fade** next to + Text, with height, colour and strength.

- [ ] **Step 1:** Tests: `preset_applies_all_fields` (applying Plain after Ice clears gradient, outline and glow); `slider_drag_is_one_undo_step`; `adjustments_round_trip` (saved, reloaded, same pixels); `fade_opaque_bottom_clear_top`; `panel_matches_layer_type`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement. The panel must not scroll at 1280×720; use two controls per row.
- [ ] **Step 4:** Run; expect PASS; screenshot both sizes.
- [ ] **Step 5:** Commit `Add text effects, image adjustments and fade`.

### Task 7: Templates

**Files:** Create `src/templates.js`; modify `src/gallery.js`, `tests/tests.html`

**Interfaces:**
- Produces: `FH.templates.builtin: Template[]`, `.list(type): Promise<Template[]>`, `.instantiate(template): Artwork`, `.fromArtwork(artwork, name): Template`.

Built-ins: three each for cover, poster and banner. The first cover is "Style A", matching `drawCover` in `cover-maker.html`: image slot, fade 0.85, Anton 190 title at left 70 / baseline 70 from the bottom with spacing 4, and "BROWSE" in Inter 600 32 with spacing 9 above it. Save as template turns every image layer into an empty slot and keeps text and styles.

- [ ] **Step 1:** Tests: `three_builtins_per_type`; `builtins_have_no_assets`; `instantiate_gives_new_ids_and_does_not_mutate`; `from_artwork_empties_slots`; `builtin_cannot_be_deleted`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement; + New shows templates and a blank canvas per type.
- [ ] **Step 4:** Run; expect PASS; screenshot each built-in and compare Style A with `examples/covers-grid.jpg`.
- [ ] **Step 5:** Commit `Add default and user templates`.

### Task 8: Backup and multi-export

**Files:** Create `src/backup.js`; modify `src/gallery.js`, `tests/tests.html`

**Interfaces:**
- Produces: `FH.backup.create(): Promise<Blob>`, `.load(file): Promise<{artworks, templates}>`; `FH.makeZip(files)`, `FH.exportNames(titles)`, `FH.saveBlob(blob, name)` copied from `cover-maker.html`.

The backup is one JSON file `figurehead-backup.json`: `{app:'figurehead', v:1, artworks, templates, assets}` with Blobs as data URLs.

- [ ] **Step 1:** Tests: `backup_round_trip` (into an empty database, including images); `load_adds_never_overwrites` (loading twice gives two copies); `bad_file_changes_nothing` (not JSON, wrong `app`, newer `v`, invalid scene, missing asset); `export_names_safe_unique` (`['A','a','CON','???']` → `['A.png','a (2).png','CON_.png',null]`).
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement; validate the whole file before writing anything. Gallery gets selection, "Export selected (.zip)", Back up and Load backup. Items with no usable name export as `artwork.png`, numbered.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `Add backup files and multi-export`.

### Task 9: Branding tab

**Files:** Create `src/branding.js`; modify `editor.html`, `src/styles.css`, `tests/tests.html`

Port the branding section of `cover-maker.html` (markup, colour helpers, renderer, logo input) with the same behaviour, outputs and file names. It does not use Fabric or the store.

- [ ] **Step 1:** Tests: `five_outputs_sizes_and_names`; `opaque_logo_rejected_old_kept`; `empty_name_centres_logo`; `outputs_match_demo` (render each output from `examples/helm-wheel-1024.png`, name "Helm", in both demo and port; pixels equal).
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Port.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `Carry the branding screen into the new app`.

### Task 10: Release candidate handover

**Files:** Modify `README.md`, `CLAUDE.md`

- [ ] **Step 1:** README: how to use the editor; saving is per browser, `file://` and the Pages site keep separate storage, and the backup file moves work between them. CLAUDE.md: new layout and test command.
- [ ] **Step 2:** Run all tests; walk through the Review Focus list by hand in a real browser.
- [ ] **Step 3:** Commit `Document the editor`. Ask the owner to try `editor.html`, including poster and banner sizes on their own server.
- [ ] **Step 4:** Only after the owner approves the candidate: point `index.html` at `editor.html`, remove `cover-maker.html`, then merge to `main`.
