# Jellyfin Library Cover Studio

Single-file local tool that makes four matching 1920x1080 Jellyfin library covers (Movies, Series, Anime, Music) from user-supplied images.

## Layout

- `cover-maker.html`: the whole app (HTML, CSS, JS). Open it directly in a browser; there is no build step, server or dependency install.
- `index.html`: tiny redirect to `cover-maker.html` so GitHub Pages serves the app at the site root (https://eclipticpoyo.github.io/jellyfin-library-cover-studio/). Pages serves `main`, root folder.
- `design.md`: approved design. Treat it as the spec; don't re-litigate decisions listed under "Decided by user".
- `docs/superpowers/plans/`: implementation plans, including Review Focus edge cases.
- `mockups/`: early style/font mockups, reference only.
- `covers/` and `.superpowers/` are gitignored (exported PNGs, tooling state).

## Architecture

- `drawCover(ctx, w, h, s, title)` is the one renderer. The on-screen preview and the PNG export both call it, so keep them on this shared path.
- Per-library state is `{img, x, y, zoom, fade}`. Zoom is >= 1 and offsets are clamped so the image always covers the canvas.
- Export renders at 1920x1080 on an offscreen canvas after awaiting the Anton font load.

## Constraints

- Keep it a single local HTML file, with no installs and no bundler. Published artifacts can't download files, so this must stay local.
- Style A is fixed: Anton uppercase title bottom-left, letter-spaced "BROWSE" line above, dark fade from the bottom. Title size and position are identical on all four covers.
- No image search or downloading, and no editing beyond crop, zoom and fade.
- Output names: `Movies.png`, `Series.png`, `Anime.png`, `Music.png`.

## Verifying changes

No test suite. Open `cover-maker.html` and check the plan's Review Focus cases: small image, portrait and wide images, non-image drop, empty panel (Export disabled), export immediately after page load (Anton must not fall back).
