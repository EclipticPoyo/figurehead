# Figurehead

A tool to design artwork for your media server.

## Status

- The current app is the **technical demo**, tagged `tech-demo`. It was called Jellyfin Branding Studio.
- Next is a lightweight in-browser design tool, built in this repo. It is still being brainstormed; no design is approved.
- `design.md`, the old specs and everything below this section describe the demo only. They do not limit the new design.
- The GitHub repo (EclipticPoyo/figurehead) is public. GitHub Pages serves the demo from `main`, root folder, at https://eclipticpoyo.github.io/figurehead/ via the `index.html` redirect. Anything pushed to `main` goes live.

## The demo

Single-file local tool that makes matching 1920x1080 Jellyfin library covers (Movies, Series, Anime, Music, plus custom-titled ones) from user-supplied images, and a server branding set (icon, favicon, two banners, splash) from one logo and a server name.

## Layout

- `cover-maker.html`: the whole app (HTML, CSS, JS). Open it directly in a browser; there is no build step, server or dependency install.
- `design.md`: approved cover design. Treat it as the spec; don't re-litigate decisions listed under "Decided by user".
- `docs/superpowers/specs/`: the Branding Studio design (approved; don't reopen its decisions).
- `docs/superpowers/plans/`: implementation plans, including Review Focus edge cases.
- `examples/`: example Helm logo (`helm-wheel.svg`, `helm-wheel-1024.png`) and the exported branding set. Tracked in git.
- `mockups/`: early style/font mockups, reference only.
- `covers/` and `.superpowers/` are gitignored (exported PNGs, tooling state).

## Architecture

- `drawCover(ctx, w, h, s, title)` is the one cover renderer. The on-screen preview and the PNG export both call it, so keep them on this shared path.
- Per-library state is `{img, x, y, zoom, fade}`. Zoom is >= 1 and offsets are clamped so the image always covers the canvas.
- `TEXT` (`{size, bright}`) is the cover text style, shared by all covers so they stay matching. Defaults (1, 1) are Style A.
- `drawBranding(ctx, w, h, kind, brand, res)` is the one branding renderer (previews and export). Colours come from `resolveColours(brand)`; the logo is recoloured by alpha (`tintLogo`).
- Exports render at full size on an offscreen canvas after awaiting the Anton font load.

## Constraints

- Keep it a single local HTML file, with no installs and no bundler. Published artifacts can't download files, so this must stay local.
- Style A is fixed: uppercase title (Anton by default; the font is selectable from a short list) bottom-left, letter-spaced "BROWSE" line above, dark fade from the bottom. Title position is identical on all covers; text size and brightness are adjustable but shared by all. A title too wide for the cover shrinks to fit.
- No image search or downloading. No editing beyond crop, zoom and fade on covers. Branding assets only may be recoloured by alpha (one colour per output, with auto-picked readable colours and per-output override).
- Cover output names: `Movies.png`, `Series.png`, `Anime.png`, `Music.png`, and `<title>.png` for custom covers (`exportNames` makes them safe and unique). Branding output names: `icon-transparent.png`, `favicon.png`, `banner-light.png`, `banner-dark.png`, `splash.png`.
- No "unofficial / not affiliated" notice in the README (owner decision). Don't use Jellyfin logos or artwork.

## Verifying changes

No test suite. Open `cover-maker.html` and check the plans' Review Focus cases.
Covers: small image, portrait and wide images, non-image drop, empty panel (Export disabled), export immediately after page load (Anton must not fall back).
Branding: logo with no transparency is rejected and the old logo kept; very long server name shrinks to fit with margins; empty name gives a centred logo only; non-image drop; non-square or under-536px logo warns; Export disabled until a logo loads.
