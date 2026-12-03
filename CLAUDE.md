# Figurehead

A tool to design artwork for your Jellyfin server.

## Status

- The editor (`editor.html`) is live. The single-file technical demo it replaced is kept at tag `tech-demo`.
- The GitHub repo (EclipticPoyo/figurehead) is public. GitHub Pages serves `main`, root folder, at https://eclipticpoyo.github.io/figurehead/ via the `index.html` redirect. Anything pushed to `main` goes live, so work on a branch and merge only with the owner's go-ahead.

## The editor

- Opens from `file://` and from Pages: classic scripts sharing one `FH` global, no build step, no ES module imports, no installs. Fabric.js 7.4.0 and Coloris 0.26.0 are vendored in `lib/`. Colour boxes go through `FH.colour.input` (`src/colour.js`), never a native `type=color`.
- `src/model.js` (the plain scene model, the source of truth), `snap.js` (snap maths), `render.js` (the one renderer for screen, thumbnails and PNG), `editor.js` (selection, layers, undo), `panel.js` (right-hand settings), `store.js` (IndexedDB, autosave), `gallery.js`, `templates.js`, `backup.js` (backup file, zip), `theme.js` (light/dark), `ui.js` (icons and dialogs; use these, not `confirm`/`prompt`), `branding.js` (ported from the demo; outputs must stay identical), `app.js` (start-up and screens), `align.js` (align and spread maths), `sets.js` (a set's pure data: shared design plus covers), `setedit.js` (editing and exporting a set), `setnew.js` (the Make a set screen).
- Sets, pasting and the extras are specified in `docs/superpowers/specs/2026-12-03-sets-paste-extras-design.md`. `jellyfin.js` (server calls; the token stays in memory) and `send.js` (the dialog) send covers to Jellyfin by Quick Connect (`docs/superpowers/specs/2026-12-03-send-to-jellyfin-design.md`; no API keys or stored secrets; keep `editor.html` free of inline scripts for its content security policy).
- Fabric's GPU filters cut off anything past 4096px, so pictures go through `FH.fitImage` first.
- Tests: `node --experimental-websocket tests/run.js [name-filter]` runs `tests/tests.html` in headless Edge (needs network for fonts). `--shot <page> <out.png> <w> <h> [script]` takes a screenshot.
- Curved text (`docs/superpowers/specs/2026-12-03-curved-text-design.md`) is `layer.curve`, drawn by `FH.GlowText.curve` in `src/render.js`. Fabric wraps letters round if the arc is even slightly shorter than the line.
- Dragged sliders snap to the `SNAPS` values in `src/panel.js`. **Reset all data** (`src/gallery.js`) removes every IndexedDB store and every `figurehead-` localStorage key, so give new keys that prefix.

## Layout

- `design.md` and `docs/superpowers/`: the demo's cover design and the specs and plans. Don't reopen decisions listed as the owner's.
- `examples/`: example Helm logo, an exported branding set and the README's pictures. Tracked in git.
- `mockups/`: early mockups, reference only.
- `covers/` and `.superpowers/` are gitignored (exported PNGs, tooling state).

## Constraints

- No installs and no bundler.
- Don't use Jellyfin logos or artwork. No "unofficial / not affiliated" notice in the README (owner decision).
- Branding output names: `icon-transparent.png`, `favicon.png`, `banner-light.png`, `banner-dark.png`, `splash.png`.
- Check Branding changes with: a logo with no transparency (rejected, old logo kept), a very long server name (shrinks to fit), an empty name (centred logo only), a non-image drop, a non-square or under-536px logo (warns).
