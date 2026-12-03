# Figurehead

A tool to design artwork for your media server.

**[Open the app](https://eclipticpoyo.github.io/figurehead/)**

> This is the **technical demo**, formerly Jellyfin Branding Studio. It covers Jellyfin only. A more flexible design tool is being worked out.

Make matching Jellyfin images from your own artwork, in your browser:

- **Library covers:** 1920×1080 covers for Movies, Series, Anime, Music and any other library you name.
- **Server branding:** icon, favicon, light/dark banners and a 3840×2160 (4K) splash screen from one logo and a server name.

![Four example library covers: Movies, Series, Anime and Music](examples/covers-grid.jpg)

## Library covers

1. Drop an image on each library, drag to position it, and set zoom and fade. For other libraries, use **+ Add cover** and type a title.
2. Pick a title **Font** and adjust **Size** and **Brightness** at the top (applies to all covers).
3. Export one cover, or **Export all (.zip)**, which includes every cover that has an image. Custom covers also need a title, which becomes the file name. Nothing is saved when you reload the page.
4. In Jellyfin: library → **Edit images** → upload the PNG.

## Server branding

1. Drop in your logo and type your server name.
2. Pick a colour and a banner font. Each output gets a readable version automatically (marked **auto**); click a swatch to override it.
3. Export each image, or **Export all (.zip)** at the top.

| Output | Size | Use |
| --- | --- | --- |
| `icon-transparent.png` | 536×536 | Header icon |
| `favicon.png` | 256×256 | Browser tab |
| `banner-light.png` | 1302×378 | Splash banner, dark mode |
| `banner-dark.png` | 1302×378 | Splash banner, light mode |
| `splash.png` | 3840×2160 | Splash screen: logo and server name |

Upload them under Dashboard → General → Branding.

**Your logo:** a square, transparent, single-colour PNG (1024×1024 or larger) or SVG, with only a small margin. Images with no transparency are rejected, and anything under 536px warns that it will look soft.

A sample logo and exported set are in [examples/](examples/).

## Run it locally

Download the repo and open `cover-maker.html` in a browser. No build or install. Fonts load from Google Fonts, so you need to be online for them. Your images never leave your browser.

## Licence

[MIT](LICENSE). The fonts are loaded from Google Fonts under their own open licences. The artwork in the example covers belongs to its respective owners and is not covered by the MIT licence.
