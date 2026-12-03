# Jellyfin Branding Studio

Make four matching 1920×1080 covers for your Jellyfin libraries (Movies, Series, Anime, Music) from your own images, and a matching branding set (icon, favicon, light and dark banners) from one logo and a server name.

**[Open the app](https://eclipticpoyo.github.io/jellyfin-branding-studio/)**

## How to use

1. On the **Library covers** tab, drop an image onto each library panel, or click **Choose image**.
2. Drag to position it, and use the sliders to zoom and set the fade strength.
3. Click **Export all (.zip)** for `Movies.png`, `Series.png`, `Anime.png` and `Music.png`, or export one panel at a time.
4. In Jellyfin, open a library, choose **Edit images**, and upload the matching PNG.

The **Cover text** sliders at the top change the size and brightness of the title text on all four covers together, so they stay matching. **Reset text** restores the default.

## Server branding

1. Open the **Server branding** tab and drop your logo in and type your server name (default "Helm").
2. Pick the logo colour (default white). Each output auto-picks a readable version of it: same hue, adjusted lightness, with an **auto** badge when it changed. Click a swatch to override; **reset to auto** undoes it.
3. Export each image, or **Export branding (.zip)** for `icon-transparent.png` (536×536), `favicon.png` (256×256), `banner-light.png` and `banner-dark.png` (1302×378).
4. In Jellyfin, upload them under Dashboard → General → Branding. Banner Light is for dark mode, Banner Dark is for light mode.

**Your logo:** a square, transparent, single-colour PNG of at least 1024×1024 (or an SVG), filling its canvas with only a small margin. Under 536px it still works but warns that the icon will look soft. An image with no transparency is rejected because it can't be recoloured. Non-square logos are fitted inside the square without cropping.

A ready-made example is in [examples/](examples/): `helm-wheel.svg` and `helm-wheel-1024.png`, plus the exported set. The white Icon Transparent can disappear on a light Jellyfin theme; the tool warns when the chosen colour is hard to read on light or dark pages.

## Details

- **Style:** Anton uppercase title bottom-left with a letter-spaced "BROWSE" line above it, over a dark fade from the bottom. Title position is identical on all four covers, and the text size and brightness sliders apply to all four together.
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
| `examples/` | Example Helm logo and exported branding set |
| `docs/` | Design spec and implementation plans |
| `mockups/` | Early style and font mockups, for reference |
