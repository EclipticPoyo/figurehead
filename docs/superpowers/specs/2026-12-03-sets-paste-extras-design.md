# Sets, pasting and small extras: design

Adds to the editor (`2026-12-03-figurehead-editor-design.md`). It reverses that spec's "not included" note about making a matching set.

Items marked **(call)** were filled in by the builder side and are open to correction. Everything else was chosen or accepted by the owner.

## Intent

Make a whole matching set of artwork in one go: say which covers are needed, pick a template, add a batch of images, match them to the titles and export everything. The set stays together, so it can be restyled or extended later. Also add pasting and several small conveniences. All of it goes in before the owner posts the editor **(call)**.

## Non-goals

- Anything that talks to a Jellyfin server (next on the roadmap: a send button).
- Picking images from the user's Jellyfin library, or rotating cover art (further future).
- Moving or restyling a layer on one cover of a set only.

## Anti-goals

- Covers in a set drifting apart in style.
- Losing work, including during the storage upgrade.

## Constraints

As in the editor spec: opens from `file://` and Pages, classic scripts, no build or installs, images never leave the computer. `cover-maker.html` and `main` are untouched. `src/branding.js` outputs stay identical.

## Approaches

1. **One shared design plus a list of covers. Chosen.** Each cover keeps only its title, image and crop. Covers cannot drift, and new ones match. No per-cover layout changes; Detach is the way out.
2. **Separate artworks that sync style changes.** Any cover can differ, but the app must guess what to copy, and moved, added or deleted layers make that fragile.

## Sets

### Data

A set is `{v: 1, id, name, type, width, height, scene, items, updated, thumb}`. `scene` is the shared design. Each item is `{id, title, assetId, zoom, px, py}`. A cover is drawn by copying the scene and filling in the item:

- **Title layer:** the text layer named "Title"; if none, the largest text layer **(call)**.
- **Picture layer:** the first image layer in the scene. Other image layers (a logo, say) are shared **(call)**.
- If the template's placeholder title is all capitals, item titles are shown in capitals; otherwise as typed **(call)**.
- A title wider than the room it has shrinks to fit that cover only. The room is the artwork width less a margin each side, measured from the title's alignment; for rotated titles, along the direction of the text **(call)**.

This merge is one pure function used by the editor, thumbnails and export.

### Making one

**+ New** gets a **Make a set** choice **(call)**. Three steps on one screen:

1. Name the set and list the titles, one per line. Prefilled with Movies, Series, Anime, Music **(call)**.
2. Pick a type and template (built-in or own). Blank is not offered. A template with no text or no picture layer is not offered **(call)**.
3. Drop or choose a batch of images. Each title shows its own preview with the image in place.

Matching: a file whose name contains a title (ignoring case, spaces and punctuation) goes to that title; the rest fill empty titles in order **(call)**. Drag an image onto another title to swap them. Images left over stay in a tray to drag in. A title may be left without an image. Non-images are rejected with a message.

### Editing one

My artwork shows a set as one card with its name and number of covers. Opening it opens the usual editor with a strip of covers underneath.

- Choosing a cover in the strip shows it. Changes to layers and styles apply to every cover.
- Changes to the title words, the picture and its zoom and position apply to the shown cover only. A short line above the strip says so **(call)**.
- The strip can add, rename, reorder and remove covers **(call)**.
- **Detach** copies the shown cover into a separate ordinary artwork and removes it from the set, after confirming **(call)**.
- Deleting the title or picture layer is allowed after a warning that covers lose their titles or images; undo restores them **(call)**.
- Undo, redo, autosave and the open-in-another-tab warning work as for artwork. Undo covers item changes too.
- Save as template saves the shared design.

### Exporting

**Export set** downloads one zip with a file per cover, named from its title with the existing safe, unique naming. Exporting the shown cover alone is also offered **(call)**. A cover with no image is exported without one, after a warning listing them **(call)**.

### Storage and backup

- The database gains a `sets` store (version 2). Existing artwork, templates and pictures are kept.
- Picture clean-up counts pictures used by sets.
- The backup file includes sets; older backups without them still load.

## Pasting

- Ctrl+V with an image on the clipboard adds it, filling the selected or first empty picture area, like dropping a file. In a set it fills the shown cover.
- Ctrl+C and Ctrl+V copy the selected layers, including into another artwork or set, for as long as the page is open **(call)**. Whichever was copied last, layers or an outside image, is what pastes **(call)**.
- Pasting while typing in a text layer or a box behaves normally.

## Small extras

- **Align and spread:** left, centre, right, top, middle, bottom for a selection (against the selection's box; a single item against the artwork), and even spacing across or down for three or more. Locked layers stay put.
- **Export formats:** PNG, JPG or WebP for artwork, sets and multi-export. PNG stays the default; JPG and WebP at 92% quality **(call)**. Branding outputs stay PNG.
- **Remember Branding inputs:** logo, server name and colour choices are saved in the browser, with a **Clear** button. They are not part of the backup **(call)**.
- **More sizes:** Square 1000×1000 and Thumbnail 1280×720, each with two built-in templates **(call)**. Existing templates are not rescaled.
- **Blend modes:** normal, multiply, screen, overlay, soft light on pictures, shapes, fades and text **(call: this list)**.
- **Filter presets:** None, Black and white, Sepia, Warm, Cool, Faded, one click, on pictures **(call: this list)**.

## Order of work

Each stage leaves the app working: pasting, align, export formats, branding memory, blend and filters, sizes, then sets (storage, merge function, editing, making, export, backup), then the README.

## Testing

Tests in `tests/tests.html` for: the merge function and shrink-to-fit, file name matching, upgrading a version 1 database, backup round trip with sets, picture clean-up, paste, align maths, and export formats.

## Left to the builder

File split, exact layout and wording of the new screens, the new templates' designs, and filter preset values.
