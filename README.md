![Four example library covers: Movies, Series, Anime and Music](examples/readme-banner.png)

# Figurehead: A lightweight web-based cover art editor for Jellyfin

Design artwork for your Jellyfin server, in your browser. Make matching library covers, posters and a server branding set from your own pictures, then export them.

**[Open Figurehead](https://eclipticpoyo.github.io/figurehead/)** · [Roadmap](ROADMAP.md)

Free and open source. No account and no install.

![The editor with a set of covers open](examples/screenshots/editor.png)

## What you can do

- **Design** covers, posters, banners, squares, thumbnails or any custom size, from a template or a blank canvas.
- **Style text** with gradients, outlines, shadows, glow and curves, up to a full circle.
- **Make sets:** one design, many covers, exported together.
- **Brand your server:** icon, favicon, banners and splash screen from one logo.
- **Export** as PNG, JPG or WebP.

## Make a cover

1. **+ New**, then pick a type and a template.

   | Type | Size |
   | --- | --- |
   | Cover | 1920×1080 |
   | Poster | 1000×1500 |
   | Banner | 1000×185 |
   | Square | 1000×1000 |
   | Thumbnail | 1280×720 |
   | Custom | 16 to 8000 px a side |

2. Drop a picture on the artwork, click an empty picture area, use **+ Image**, or paste with Ctrl+V. Double-click a picture to drag it around inside its frame; side handles crop it.
3. Add **Text** (double-click to type), a **Fade** for it to sit on, or a **Shape**.
4. **Export**. In Jellyfin: library → **Edit images** → upload.

**Save as template** keeps your layout and styles and empties the picture frames, so the next one matches. The built-in templates never change.

### Editing

- Items snap to the artwork and to each other; hold **Alt** to place freely. Dragged sliders snap to common values, and the number box takes any value.
- **Curve** arches a line of text or bends it into a smile. At 360 it makes a ring.
- A gradient holds up to five colours, at any angle or spreading from the centre.
- **Slant** tilts the sides of a rectangle or picture frame. Pictures have filters, and layers have blend modes.
- Select several things to resize them together, or use **Arrange** to line them up and space them.

| Action | Keys or gesture |
| --- | --- |
| Select several | Drag a box, or Shift-click |
| Nudge | Arrow keys (Shift for bigger steps) |
| Undo, redo | Ctrl+Z, Ctrl+Y |
| Copy and paste layers, even between artworks | Ctrl+C, Ctrl+V |
| Duplicate and reorder | Right-click |
| Zoom | Ctrl+scroll, Ctrl + and −, two fingers |
| Fit, actual size | Ctrl 0, Ctrl 1 |
| Pan | Space+drag, two fingers |

Pictures larger than 4096 px are scaled down to 4096 px.

## Sets

A set is several covers sharing one design.

1. **+ New** → **Make a set**. Name it, list the titles one per line, and pick a type and template.
2. Drop in your pictures. A file named like a title (`anime.jpg`) goes to it; the others fill in order. Drag pictures to swap them.
3. **Create set**, then move between covers with the strip under the artwork.

The title, the picture and its position belong to each cover. Everything else applies to all of them, and a long title shrinks to fit. The strip also adds, renames, reorders and removes covers, and **Detach** turns one into a separate artwork. **Export set** downloads a zip.

### Templates for Cover Swapper

**Export template** (in the top bar, for a set or a single cover) downloads a `.coverswap` file for the Cover Swapper Jellyfin plugin. It holds your design with the picture and title taken out: the layers under the title, the layers over it, and the title's style. The plugin draws each library's own name in that style over the library's artwork. A template needs a title layer (named Title, or else the largest text) and a full-size, unrotated picture layer below it, and a straight title in the Normal blend mode. Figurehead only makes the file; it never connects to a server.

## Server branding

On the **Branding** tab, add your logo and server name. Each output gets a readable colour automatically; click a swatch to change it.

| Output | Size | Use |
| --- | --- | --- |
| `icon-transparent.png` | 536×536 | Header icon |
| `favicon.png` | 256×256 | Browser tab |
| `banner-light.png` | 1302×378 | Splash banner, dark mode |
| `banner-dark.png` | 1302×378 | Splash banner, light mode |
| `splash.png` | 3840×2160 | Splash screen |

Upload them under Dashboard → General → Branding.

Use a square, transparent, single-colour PNG (1024×1024 or larger) or SVG with a small margin. Images with no transparency are rejected, and anything under 536px warns that it will look soft. There is a sample logo and exported set in [examples/](examples/).

## Your work stays with you

![The My artwork screen](examples/screenshots/my-artwork.png)

- Your pictures stay on your device. Fonts load from Google Fonts.
- Artwork is saved automatically in the browser you are using. Clearing the browser's site data deletes it.
- The website and a downloaded copy keep **separate** storage. To move work between them, or to another computer, use **Back up**, then **Load backup**. Loading adds to what is there and never overwrites.
- Branding details are remembered until you press **Clear**, and are not part of backups.
- **Reset all data** deletes everything Figurehead has saved in that browser, after asking. It can't be undone.

## Run it yourself

Download the repo and open `editor.html` in a browser. There is no build or install. You need to be online for the fonts.

## AI disclaimer

I used Claude Code to help build this tool.

Figurehead does not connect to your Jellyfin server. I don't know how to code that securely, or how to verify that Claude Code had done it securely, so I have left it out.

## Licence

[MIT](LICENSE). Includes [Fabric.js](https://fabricjs.com/) (MIT, [licence](lib/LICENSE-fabric.txt)) and [Coloris](https://github.com/mdbassit/coloris) (MIT, [licence](lib/LICENSE-coloris.txt)). The fonts are loaded from Google Fonts under their own open licences. The artwork in the example covers and screenshots belongs to its respective owners and is not covered by the MIT licence.
