# Jellyfin Library Cover Studio

Make four matching 1920×1080 covers for your Jellyfin libraries (Movies, Series, Anime, Music) from your own images.

**[Open the app](https://eclipticpoyo.github.io/jellyfin-library-cover-studio/)**

## How to use

1. Drop an image onto each library panel, or click **Choose image**.
2. Drag to position it, and use the sliders to zoom and set the fade strength.
3. Click **Export all (.zip)** for `Movies.png`, `Series.png`, `Anime.png` and `Music.png`, or export one panel at a time.
4. In Jellyfin, open a library, choose **Edit images**, and upload the matching PNG.

## Details

- **Style:** Anton uppercase title bottom-left with a letter-spaced "BROWSE" line above it, over a dark fade from the bottom. Title size and position are identical on all four covers.
- **Formats:** loads PNG, JPEG, WebP and anything else your browser can display. Output is always PNG.
- **Image quality:** use images at least 1920×1080. Smaller images are zoomed up and look soft. Landscape images crop best.
- **Private:** everything runs in your browser. Your images are never uploaded.

## Run it locally

No build step or install. Download `cover-maker.html` and open it in a browser. The page loads the Anton font from Google Fonts, so it needs an internet connection the first time.

## Licence

[MIT](LICENSE). The Anton and Inter fonts are loaded from Google Fonts under their own open licences.

## Project files

| File | Purpose |
| --- | --- |
| `cover-maker.html` | The whole app (HTML, CSS and JS) |
| `index.html` | Redirect so GitHub Pages opens the app at the site root |
| `design.md` | The approved design |
| `docs/` | Implementation plan |
| `mockups/` | Early style and font mockups, for reference |
