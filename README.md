# Figurehead

A tool to design artwork for your media server.

**[Open the app](https://eclipticpoyo.github.io/figurehead/)**

Make library covers, posters and banners from your own pictures and words, and a server branding set from one logo. Everything runs in your browser, and your images stay on your computer unless you send a cover to your own Jellyfin server.

![Four example library covers: Movies, Series, Anime and Music](examples/covers-grid.jpg)

## Make something

![The editor with a set of covers open](examples/screenshots/editor.png)

1. **+ New**, then pick a type and a template, or a blank canvas.

   | Type | Size |
   | --- | --- |
   | Cover | 1920×1080 |
   | Poster | 1000×1500 |
   | Banner | 1000×185 |
   | Square | 1000×1000 |
   | Thumbnail | 1280×720 |
   | Custom | your own, 16 to 8000 px a side |

2. Drop a picture onto the artwork, click an empty picture area, or use **+ Image**. An empty area is not a layer until it has a picture. Drag a box or Shift-click to select several things and resize them together. Double-click a picture to drag it around inside its frame; side handles crop it.
3. **+ Text** adds words; double-click to type. Drag to move, drag a corner to resize. Pick a font, a one-click style, or set gradient, outline, shadow and glow yourself. **Curve** arches a line of text or bends it into a smile, all the way to a full circle. A gradient has up to five colours on a bar (click to add, drag to move), any angle, or spreads from the centre; shapes have the same controls.
4. **+ Fade** adds a gradient for text to sit on, from the bottom, top, left or right.
5. **+ Shape** adds a rectangle, ellipse or line. **Slant** tilts the sides of a rectangle or a picture frame.
6. **Export** as PNG, JPG or WebP. In Jellyfin: library → **Edit images** → upload.

Items snap to the edges, centre and margin of the artwork and to each other; hold **Alt** to place freely. Drag the handle above an item to rotate it, or use **Angle**.

Arrow keys nudge (Shift for bigger steps), right-click reorders and duplicates, Ctrl+Z and Ctrl+Y undo and redo. Pictures larger than 4096 px are scaled to 4096 px.

**Paste** a copied picture with Ctrl+V. Ctrl+C and Ctrl+V also copy selected layers, including into another artwork.

With something selected, **Arrange** lines it up with the artwork, or lines several up with each other and spaces them evenly. Pictures have one-click **filters**, and every layer has a **blend** mode.

Ctrl+scroll zooms, Space+drag pans, Ctrl + and − zoom, Ctrl 0 fits and Ctrl 1 shows actual size. On touch screens two fingers pan and zoom.

**Save as template** always makes a new template of your own; the built-in ones never change. It keeps the layout and styles and empties the picture frames, so the next one matches.

## Sets

![Four covers made as one set](examples/screenshots/covers.png)

A set is several covers sharing one design.

1. **+ New** → **Make a set**. Name it, list the titles one per line, and pick a type and template.
2. Drop in your pictures. A file named like a title (`anime.jpg`) goes to it; the others fill in order. Drag pictures to swap them.
3. **Create set**, then use the strip under the artwork to move between covers.

The title words, the picture and its zoom and position belong to the cover you are on. Everything else (fonts, colours, fades, layout) applies to all of them. A title too long for its cover shrinks to fit.

The strip also adds, renames, reorders and removes covers. **Detach** turns one into a separate artwork. **Export set** downloads a zip with one file per cover.

## Send to Jellyfin

![Matching four covers to server libraries](examples/screenshots/send.png)

Covers that are 16:9 (the Cover and Thumbnail sizes) can go straight to your libraries.

1. Press **Send to Jellyfin** and enter your server address. It must start with `https://`.
2. In Jellyfin, open your user menu → **Quick Connect** and enter the code shown. Check that the server named above the code is yours. Quick Connect must be enabled, and the account must be an administrator.
3. Pick a library for each cover. Names that match are picked for you.
4. Press **Send**. This replaces the covers on your server, and the old ones are not kept.

Your browser may ask to let the page access devices on your local network; allow it.

**What it can access:** Jellyfin has no covers-only permission, so while you are signed in the page has full administrator access. Figurehead signs out after sending, when you close the screen, and after 5 minutes without activity. No password or API key is typed in, and only the server address is remembered. If the browser closes unexpectedly, or sign-out fails, remove **Figurehead** under Dashboard → Devices.

## Your work

![The My artwork screen](examples/screenshots/my-artwork.png)

Artwork is saved automatically in the browser you are using. Clearing the browser's site data deletes it.

A downloaded copy opened from your computer and the website keep **separate** storage. To move work between them, or to another computer, use **Back up** in My artwork, then **Load backup** on the other side. Loading adds to what is there and never overwrites. **Export selected (.zip)** saves several PNGs at once. **Reset all data** deletes everything Figurehead has saved in that browser, after asking; it can't be undone.

## Server branding

On the **Branding** tab, drop in your logo and type your server name. Each output gets a readable colour automatically (marked **auto**); click a swatch to override it. Your logo, name and colours are remembered in this browser until you press **Clear**. They are not part of backups.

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

## What's next

See the [roadmap](ROADMAP.md).

## Run it locally

Download the repo and open `editor.html` in a browser. No build or install. Fonts load from Google Fonts, so you need to be online for them.

## Licence

[MIT](LICENSE). Includes [Fabric.js](https://fabricjs.com/) (MIT, [licence](lib/LICENSE-fabric.txt)) and [Coloris](https://github.com/mdbassit/coloris) (MIT, [licence](lib/LICENSE-coloris.txt)). The fonts are loaded from Google Fonts under their own open licences. The artwork in the example covers belongs to its respective owners and is not covered by the MIT licence.
