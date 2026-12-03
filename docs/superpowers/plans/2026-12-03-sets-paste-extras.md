# Sets, Pasting and Small Extras Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add matching sets, pasting, align and spread, JPG/WebP export, remembered Branding inputs, two new sizes, blend modes and filter presets to the Figurehead editor.

**Architecture:** A set is one shared scene plus per-cover items. Pure functions in `src/sets.js` turn a set and an item into an ordinary artwork and absorb edits back, so the existing renderer and editor do the drawing and editing. The other features extend the file that already owns the behaviour.

**Tech Stack:** Classic scripts on the `FH` global, Fabric.js 7.4.0, IndexedDB, `tests/tests.html` in headless Edge.

**Spec:** `docs/superpowers/specs/2026-12-03-sets-paste-extras-design.md`

## Global Constraints

- Opens from `file://` and Pages: classic scripts, no ES modules, no build step, no installs. New scripts are added to `editor.html` and to `tests/tests.html`.
- Do not touch `cover-maker.html`, `index.html` or `main`; do not push. `src/branding.js` outputs stay identical.
- Use `FH.ui` dialogs (never `confirm`/`prompt`), `FH.icon`, and `FH.colour.input` (never `type=color`).
- Pictures go through `FH.source`/`FH.fitImage` before Fabric filters (4096px limit).
- All new layer fields get defaults in `model.js` so `FH.upgradeScene` fills old scenes and backups.
- Commit messages carry **no** Claude co-author or attribution line.
- Test command: `node --experimental-websocket tests/run.js <filter>`; no filter runs all (137 pass today). Every task ends with the full run passing, then a commit of only its files.

## Review Focus

1. A long title ("Documentaries and Specials"): shrinks on that cover only, and dragging or resizing it does not change the shared size by the shrink factor. Test in Task 7.
2. Switching covers, then undo: undo restores the right cover's title and picture and never copies one cover's title onto another. Test in Task 9.
3. Upgrading a database that already holds artwork: everything is still there. Test in Task 8.
4. Ctrl+V while typing in a box or text layer: normal text paste, no layer added. Test in Task 1.
5. Duplicate titles and unusable ones ("Anime", "anime", "???"): every cover is exported under its own safe name. Test in Task 11.

---

### Task 1: Pasting

**Files:** Modify `src/editor.js` (keyboard, `mount`), `tests/tests.html`.

**Interfaces:** Produces `FH.editor.copy(): void`, `FH.editor.paste(data: DataTransfer|null): Promise<void>`.

- Layers are copied into a module variable (survives `open`/`close`). The `copy` event also writes the marker `figurehead-layers:<n>` as `text/plain`, so the `paste` event can tell which was copied last: the marker means paste layers; an image file means `addImage(file, selected image or empty slot id)`.
- Pasted layers get new ids, are offset 24px only when an identical position already exists, and become the selection. Layers with `assetId` keep it.
- Ignore both events when `isTyping(e.target)`, a text layer is in editing mode, or the stage is hidden.
- `pruneAssets` runs at start-up only, so the in-page clipboard needs no extra protection.

- [ ] Tests: `paste_copies_layers_between_artworks` (copy in one artwork, open another, paste: one new layer, different id, same text); `paste_image_fills_empty_slot` (DataTransfer with a PNG: slot gets an `assetId`, layer count unchanged); `paste_ignored_while_typing` (paste event targeting a focused input: layer count unchanged).
- [ ] Run `... run.js paste`: FAIL. Implement. Run: PASS.
- [ ] Full run; commit "Paste pictures and copy layers".

### Task 2: Align and spread

**Files:** Create `src/align.js`; modify `src/editor.js`, `src/panel.js`, `src/ui.js` (icons), `src/styles.css`, `editor.html`, `tests/tests.html`.

**Interfaces:**
- `FH.align.moves(boxes: {id,left,top,width,height}[], how, art: {width,height}): Map<id,{dx,dy}>`, `how` in `'left'|'centre'|'right'|'top'|'middle'|'bottom'|'across'|'down'`.
- `FH.editor.align(how): void` — one undo step, locked layers excluded.

One box aligns to the artwork; several align to their joint box. `across`/`down` need three or more, keep the two outer boxes still and make the gaps equal. Boxes come from Fabric's bounding rects, read outside the active selection (as `boxed` does). The panel shows the buttons for a single layer and for several; spread buttons disabled under three.

- [ ] Tests: `align_left_uses_selection_box` (lefts 100 and 300 → dx 0 and -200); `align_single_to_artwork` (100×100 box at 0,0 in 1920×1080, `centre` → dx 910); `spread_equalises_gaps` (widths 100 at lefts 0, 150, 600 → middle dx 150); `align_skips_locked_and_is_one_undo`.
- [ ] Run `... run.js align` and `spread`: FAIL. Implement. PASS.
- [ ] Full run; commit "Align and spread selected items".

### Task 3: JPG and WebP export

**Files:** Modify `src/render.js` (`exportPng`), `src/backup.js` (`exportNames`), `src/app.js`, `src/gallery.js`, `editor.html`, `tests/tests.html`.

**Interfaces:**
- `FH.FORMATS = { png: {ext:'.png', mime:'image/png'}, jpg: {ext:'.jpg', mime:'image/jpeg'}, webp: {ext:'.webp', mime:'image/webp'} }`
- `FH.exportImage(artwork, getAsset, format = 'png'): Promise<Blob>`; quality `0.92` for jpg and webp. `FH.exportPng` stays as a wrapper.
- `FH.exportNames(titles, ext = '.png')`, `FH.fileNames(titles, ext = '.png')`.
- `FH.format(): string` / `FH.setFormat(f)`, remembered in `localStorage['figurehead-format']`.

A format select sits beside Export (button label "Export") and beside "Export selected (.zip)"; both share the setting. Branding is untouched. `outputs_match_demo` must still pass.

- [ ] Tests: `export_formats_have_their_type` (blob types are the three mimes); `export_names_take_extension` (`FH.fileNames(['a','a'],'.jpg')` → `['a.jpg','a (2).jpg']`).
- [ ] FAIL, implement, PASS, full run; commit "Export as JPG or WebP".

### Task 4: Remember Branding inputs

**Files:** Modify `src/branding.js` (`mount`, `setLogo`, state only), `src/store.js`, `tests/tests.html`.

**Interfaces:** Database version 2 adds object stores `sets` and `settings` (both keyPath `id`) in one upgrade, creating only missing stores; `KINDS` includes both. Task 8 relies on `sets` existing.

Branding is saved as `settings` record `{id:'branding', logo: Blob, logoName, name, colours}` (the fields of `FH.branding.state()` that the user sets) and restored on mount. A **Clear** button asks through `FH.ui.confirm`, deletes the record and resets to defaults. A storage failure leaves the tab usable. Not included in backups.

- [ ] Tests: `branding_inputs_come_back` (set logo and name, remount, same name and a logo loaded); `branding_clear_forgets`; `database_upgrade_keeps_artwork` (create version 1 by hand with an artwork, `FH.store.open` it: artwork present, `sets` readable).
- [ ] FAIL, implement, PASS, full run; commit "Remember the Branding inputs".

### Task 5: Blend modes and filter presets

**Files:** Modify `src/model.js`, `src/render.js`, `src/panel.js`, `tests/tests.html`.

**Interfaces:**
- Layer field `blend: 'normal'|'multiply'|'screen'|'overlay'|'soft-light'`, default `'normal'`, on all four types; rendered as Fabric `globalCompositeOperation` (`'source-over'` for normal).
- Image field `filter: 'none'|'bw'|'sepia'|'warm'|'cool'|'faded'`, default `'none'`, applied in `adjusted()` before the sliders; it is part of the filtered-picture cache key.
- Panel: a "Blend" select for every layer; a "Filter" button row for pictures labelled None, Black and white, Sepia, Warm, Cool, Faded. "Reset adjustments" also resets the filter.

- [ ] Tests: `multiply_darkens_what_is_below` (white shape set to multiply over red picture exports red); `bw_filter_greys_picture` (r=g=b); `old_scene_gets_blend_and_filter`.
- [ ] FAIL, implement, PASS, full run; commit "Add blend modes and filter presets".

### Task 6: Square and Thumbnail sizes

**Files:** Modify `src/model.js` (`FH.TYPES`), `src/templates.js`, `src/styles.css`, `tests/tests.html` (including any existing test that lists the types).

**Interfaces:** `square: {w:1000,h:1000}`, `thumbnail: {w:1280,h:720}`, ordered cover, poster, banner, square, thumbnail, custom. Template ids follow the existing `make(type, slug, name, layers)`: `square/classic`, `square/centred`, `thumbnail/classic`, `thumbnail/centred`. Each has a picture slot and a text layer named `Title`; no third-party artwork.

- [ ] Extend `types_have_spec_sizes`; add `every_type_has_templates` (two for square and thumbnail, each valid under `FH.validScene`).
- [ ] FAIL, implement, PASS; take a screenshot of the New screen with `--shot` and check the six type buttons and four templates by eye.
- [ ] Full run; commit "Add square and thumbnail sizes".

### Task 7: The set model and title fitting

**Files:** Create `src/sets.js`; modify `src/render.js`, `src/editor.js` (`patchFor`), `editor.html`, `tests/tests.html`.

**Interfaces (all pure):**
- Set: `{v:1,id,name,type,width,height,scene,items,updated,thumb}`; item: `{id,title,assetId,zoom,px,py}`.
- `FH.sets.newItem(title, assetId = null)`
- `FH.sets.titleLayer(scene)`: text layer named `Title`, else largest `size` text, else null. `pictureLayer(scene)`: first image layer or null.
- `FH.sets.create(template, name, titles): set`
- `FH.sets.artworkFor(set, item): artwork` — a deep copy: title text (upper-cased when the placeholder has letters and is all capitals), picture `assetId/zoom/px/py`, and on the title layer a transient `fit` = room in px. `name` is `item.title`.
- `FH.sets.absorb(set, itemId, scene): void` — writes the picture fields to that item; writes `item.title` only if the scene's title text differs from what `artworkFor` would show (so typed case survives); everything else becomes `set.scene`, keeping the placeholder title text and `fit` removed. A deleted title or picture layer leaves items' values in place.
- Rendering: a text layer with `fit` is scaled by `min(1, fit / textWidth)`, stored as `obj.fitScale`; `patchFor` divides the scale by it.

Room, with `margin = round(width * 0.036)`: align left → `width - x - margin`; centre → `2 * (min(x, width - x) - margin)`; at angle 90 or 270 use `height` and `y` instead (left-aligned: `y - margin` at 270, `height - y - margin` at 90). Other angles use the width rule. Never below 1.

- [ ] Tests: `set_artwork_has_its_own_title_and_picture`; `set_title_follows_placeholder_case` ('MOVIES' → 'ANIME', 'Movies' → 'anime' stays); `set_absorb_shares_style_not_title` (change title colour and text: other item gets the colour, keeps its title); `long_title_shrinks_only_its_cover` (object width ≤ room; short title `fitScale` 1); `dragging_fitted_title_keeps_shared_size` (drag with `dragTo`: layer `size` unchanged).
- [ ] FAIL, implement, PASS, full run; commit "Add the set model and fit long titles".

### Task 8: Saving, backup and clean-up of sets

**Files:** Modify `src/store.js` (`pruneAssets`, `autosave` takes a kind), `src/backup.js`, `tests/tests.html`.

**Interfaces:** `FH.store.autosave(getDoc, onStatus, kindOf = () => 'artworks')`. Backup gains `sets` (still `v: 1`); `load` accepts a file without it, validates each set (scene, items array, finite zoom/px/py), gives new ids and remaps item `assetId`s, and returns `{artworks, templates, sets}`.

- [ ] Tests: `prune_keeps_pictures_used_by_sets`; `backup_round_trips_sets`; `backup_without_sets_loads`; `backup_with_damaged_set_changes_nothing`.
- [ ] FAIL, implement, PASS, full run; commit "Save and back up sets".

### Task 9: Editing a set

**Files:** Create `src/setedit.js` (strip and set session); modify `src/editor.js`, `src/app.js`, `src/gallery.js`, `editor.html`, `src/styles.css`, `tests/tests.html`.

**Interfaces:**
- `FH.editor.open(artwork, getAsset, history)` where `history = {take(): string, put(string): void}`, defaulting to the scene as now. `FH.editor.reload(): Promise` redraws, relists and re-announces after the artwork's scene was swapped, keeping undo history.
- `FH.setedit.open(set)`, `.show(itemId)`, `.add(title)`, `.rename(itemId, title)`, `.move(itemId, index)`, `.remove(itemId)`, `.detach(itemId): artwork`, `.close()`, `.set()`, `.shown()`.
- `FH.app.openSet(set)`.

The editor edits `artworkFor(set, shown)`; every change calls `absorb` before saving. History `take` returns `{scene, items, shown}` after absorbing; `put` restores them and rebuilds the view. `show` commits, absorbs, swaps the view and calls `reload`; switching alone adds no undo step. The strip sits under the stage with thumbnails, + , rename, move left/right (and drag), remove, Detach; above it: "Words in the title, the picture and its position apply to this cover. Everything else applies to all." Detach confirms, saves an ordinary artwork (no `fit`; if shrunk, the shrunk size is written into `size`) and removes the item; the last item cannot be removed or detached. Deleting the title or picture layer first confirms "Every cover loses its title/picture. Undo brings it back." The gallery lists sets with the artworks (newest first) as one card: name, "Set · N covers", rename, duplicate, delete. Save as template saves `set.scene`. Presence warning uses the set id.

- [ ] Tests: `set_edit_applies_style_to_all`; `set_undo_across_covers` (edit title on A, show B, undo: A's title restored, B's unchanged); `set_switching_adds_no_undo_step`; `set_add_remove_rename_move`; `set_detach_makes_artwork`; `set_card_in_gallery`.
- [ ] FAIL, implement, PASS; `--shot` the set editor at 1440×900 and a phone size (390×844) and check by eye.
- [ ] Full run; commit "Edit a set with a strip of covers".

### Task 10: Making a set

**Files:** Create `src/setnew.js`; modify `src/sets.js`, `src/gallery.js` (`showNew`), `editor.html`, `src/styles.css`, `tests/tests.html`.

**Interfaces:**
- `FH.sets.usable(template): boolean` (has a title layer and a picture layer).
- `FH.sets.matchFiles(titles: string[], names: string[]): {assigned: (number|null)[], spare: number[]}` — names and titles are lower-cased and stripped of extension, spaces and punctuation; containment matches first, longest title first; remaining files fill empty titles in order.
- `FH.setnew.show(element, onCreate(set, assets))`.

A "Make a set" button on the New screen opens one screen: name (default "Libraries"), a textarea prefilled `Movies\nSeries\nAnime\nMusic` (blank lines ignored), type and usable templates, a drop area and file button, one preview per title (drawn with `artworkFor`), a tray for spares. Dragging a picture onto another title swaps them; onto the tray removes it. Create needs at least one title and a chosen template; assets are stored before the set. Non-images give the existing "That file is not an image." Templates with no usable layers are not listed.

- [ ] Tests: `match_by_name_then_order` (titles Movies, Series, Anime; names `x.png`, `my-anime.jpg`, `y.png` → assigned `[0, 2, 1]`); `match_prefers_longer_title` ('Anime Movies' beats 'Movies'); `match_extra_files_are_spare`; `make_set_creates_and_opens` (drive the screen: four items, assets stored); `make_set_rejects_non_image`.
- [ ] FAIL, implement, PASS; `--shot` the screen and check by eye.
- [ ] Full run; commit "Make a set from titles and a batch of pictures".

### Task 11: Exporting a set

**Files:** Modify `src/setedit.js`, `src/app.js`, `src/gallery.js` (multi-export includes ticked sets), `tests/tests.html`.

**Interfaces:** `FH.setedit.files(set, getAsset, format): Promise<{name, data: Uint8Array}[]>`, named by `FH.fileNames(items.map(i => i.title), ext)`.

In a set the header shows **Export set** (zip `<set name>.zip`) and **Export this cover**. Items without a picture are listed in an `FH.ui.confirm` first. Multi-export names files uniquely across artworks and sets.

- [ ] Tests: `set_export_names_are_safe_and_unique` (titles `Anime`, `anime`, `???` → `Anime.png`, `anime (2).png`, `artwork.png`); `set_export_each_has_artwork_size`; `multi_export_includes_sets`.
- [ ] FAIL, implement, PASS, full run; commit "Export a whole set".

### Task 12: README and notes

**Files:** Modify `README.md`, `CLAUDE.md`, `editor.html` (hint line).

README gains: sets, pasting, align, export formats, the two sizes, blend and filters, remembered Branding inputs (replacing "These inputs are not saved."), and zoom/pan controls (Ctrl-scroll, Space-drag, Ctrl +/−/0/1, two fingers). `CLAUDE.md` lists `sets.js`, `setedit.js`, `setnew.js`, `align.js`.

- [ ] Write; run the full suite; open `editor.html` and make, edit and export a set once.
- [ ] Commit "Document sets and the new controls".
