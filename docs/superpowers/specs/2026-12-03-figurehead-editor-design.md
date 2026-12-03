# Figurehead editor: design

A tool to design artwork for your media server. This replaces the technical demo (tag `tech-demo`) at the first release candidate.

Items marked **(call)** were filled in by the builder side and are open to correction. Everything else was chosen or accepted by the owner.

## Intent

Feedback on the demo was that its covers were too basic and gave too little control. The new tool is a lightweight in-browser design tool: the user places their own images and text, styles them, keeps their artwork in a gallery and reuses templates. A similar tool the owner has seen (Jellyfin-Cover-Maker) felt janky because nothing could be dragged in the preview, so direct manipulation must feel solid.

## Goals

- Drag and resize text and images directly on the preview.
- Text typed by the user, with solid or gradient colour, outline, shadow and glow.
- Image effects and panning around images larger than the artwork.
- A gallery of everything made; selecting one opens it in the editor.
- Cover, poster and banner artwork.
- Default templates, and templates the user creates.
- Progress is saved.
- The demo's branding screen carried over as it is.

## Non-goals

- 3D lettering (rejected).
- Generating, searching for or downloading images.
- Accounts, a server or cloud sync.

**Later, not in the first release candidate (call):** curved text, custom fonts, rotation, shapes and stickers, background removal, Plex and Emby templates.

## Anti-goals

- Dragging or resizing that feels janky.
- Controls hidden behind menus.
- Losing the user's work.

## Constraints

- Runs by opening an HTML file, and on GitHub Pages. No installs and no build step. More than one file is fine.
- Images never leave the user's computer.
- No Jellyfin logos or artwork. No "unofficial" notice in the README.
- Build on a branch. `main` is what Pages serves and stays as the demo until the owner approves a release candidate.

## Approaches

1. **Write everything ourselves**, like the demo. Full control, no outside code, but dragging, resizing, text editing and undo are fiddly to get right.
2. **A ready-made canvas library with no build step. Chosen.** The library handles manipulation, on-canvas text editing and image filters. The cost is depending on its behaviour.
3. **An app framework with a build step.** Easiest to grow, but needs installs and a build.

The library is [Fabric.js](https://fabricjs.com/), with a pinned copy kept in the repo. The app is split into a few plain scripts that work from `file://` (so no ES module imports) **(call)**.

**Check first:** Fabric handles gradient, outline, shadow and glow together on text; image filters are fast enough on a large image; saving works from `file://`; PNG export is not blocked. If it fails these, come back to the owner.

## Screens

Top bar tabs: **My artwork**, **Branding**, and **+ New**.

### Gallery (My artwork)

Thumbnails of all saved artwork at their own shapes, each with its name and type. Click to edit. Rename, duplicate and delete **(call)**, with a confirmation before delete. An empty gallery offers **+ New** **(call)**.

### New

Choose a type, then a template or a blank canvas. One type shows at a time: four type buttons on top (Cover selected first), an even grid of Blank and templates below (owner picked this layout).

| Type | Size |
| --- | --- |
| Cover | 1920×1080 |
| Poster | 1000×1500 |
| Banner | 1000×185 |
| Custom | user's own size |

The poster and banner sizes are common conventions not confirmed in Jellyfin's documentation. Test them on the owner's server before the release candidate.

### Editor

Layout as in `mockups/mockup-editor-layout.html` (a throwaway mockup: copy the layout, not the code).

- **Centre:** the artwork, fitted to the space, whatever its shape.
- **Left:** + Text, + Image, and the layer list with thumbnails, drag to reorder, hide, lock and delete.
- **Right:** settings and effects for the selected item, always visible, with one-click text style presets.
- **Top:** name of the artwork, Save as template, Export **(call)**.

Behaviour:

- Drag, and resize from the corners. Snap to centre with guide lines. Arrow keys nudge, Shift for larger steps.
- Double-click text to type on the canvas.
- Right-click for bring to front, send to back, duplicate and delete.
- Undo and redo **(call: buttons and Ctrl+Z / Ctrl+Y)**.
- Text: font (the demo's list), size, letter spacing **(call)**, solid or two-colour gradient, outline, shadow, glow.
- Images: pan, zoom, crop, brightness, contrast, saturation, blur, tint, and a gradient fade for text to sit on.
- Images can be added with the button or by dropping a file. Non-images are rejected with a message.

### Branding

The demo's branding tab, unchanged in behaviour and output: same inputs, same five outputs and file names, same zip export. It is not part of the editor and its outputs do not appear in the gallery **(call)**.

## Templates

A template is an artwork type plus its layers and styles, with image slots where the user drops their own picture. Defaults include the demo's cover style (Style A) and a few others for each of cover, poster and banner **(call)**. Default templates contain no third-party artwork. Users can save any artwork as a template and delete their own.

## Saving

- **Autosave** in the browser (IndexedDB) as the user works, including the images themselves. Show when it has saved, and warn if saving fails, for example when storage is full.
- **Backup file:** download the whole gallery and the user's templates as one file, and load it back on this or another computer. Loading adds to the gallery and never overwrites **(call)**. A bad file is rejected without changing anything.
- A page opened from `file://` and the Pages site keep separate storage; the backup file moves work between them. Say so in the README.
- Branding inputs are not saved, as in the demo **(call)**.

## Export

- PNG at the artwork's full size, matching the preview. Fonts must be loaded first.
- Export several selected gallery items as one zip, with safe, unique file names **(call)**.

**Not included (call):** applying one template to several libraries in one step. The demo's way of making a matching set is replaced by reusing a template. Say if this should be in.

## Order of work (call)

1. Library check.
2. Editor with text, images and layers, and PNG export.
3. Autosave and gallery.
4. Effects.
5. Templates and the three sizes.
6. Backup file, multi-export and the branding tab.
7. README, then release candidate for the owner to try.

## Left to the builder

File split, data format (include a version number), undo method, exact styling, default template designs, and error wording.
