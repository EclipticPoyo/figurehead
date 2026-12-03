# Jellyfin Branding Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Server branding" section to `cover-maker.html` that turns one logo image plus a server name into Icon Transparent, Favicon, Banner Light and Banner Dark PNGs, and rename the project to Jellyfin Branding Studio.

**Architecture:** Pure colour helpers feed one shared renderer `drawBranding` (used by the previews and by export, like `drawCover`). The logo is recoloured by alpha with a `source-in` fill on an offscreen canvas. The new UI section sits below the covers grid in the same file; the existing zip writer is reused.

**Tech Stack:** Vanilla HTML/CSS/JS in one file, canvas 2D, Anton web font. No build, no installs, no test runner.

**Spec:** `docs/superpowers/specs/2026-12-03-branding-studio-design.md` (decisions in it are final; don't reopen them).

## Global Constraints

- Stay a single local HTML file: no build step, no server, no dependencies (CLAUDE.md).
- `drawCover` and Style A are untouched; the covers must behave exactly as before.
- Export awaits the Anton font load before rendering (`fontsReady()`).
- Output file names: `icon-transparent.png`, `favicon.png`, `banner-light.png`, `banner-dark.png`.
- Sizes: Icon 536x536, Favicon 256x256, Banners 1302x378. Transparency must be real (icon, banners).
- Favicon: tile `#14161c`, corner radius 22% of size, logo 80% of the tile. Tile switches to `#f2f2f2` when the logo colour is too dark for it.
- Banner: logo 300px square, name in Anton uppercase 220px, letter-spacing 10, logo+name group centred in 1302x378.
- Backgrounds for contrast: dark page `#101216`, light page `#f2f2f2`. Fallbacks: `#16181d` on light, `#ffffff` on dark.
- Default name "Helm", default colour white. Same-hue lightness shift for auto colours; overrides are used as given.
- Images are read in the browser only, never uploaded. No unofficial/affiliation notice in the README. Do local changes only; do not commit-push-rename on GitHub (owner does the repo and folder rename last).

## Review Focus

1. Logo with no transparency (JPG, flat PNG): rejected with a plain message, previously loaded logo kept, nothing exported from it.
2. Very long server name: font shrinks so logo+name fits the banner with at least 60px side margins; never clipped.
3. Empty server name: banners show the logo alone, centred, with no stray gap.
4. SVG with no intrinsic size (`naturalWidth` 0) or a non-image / non-square file: SVG is treated as 1024x1024; non-image gets "That file is not an image."; non-square is fitted without cropping.
5. Export straight after page load, or with no logo: Anton must not fall back (await `fontsReady()`), and Export buttons are disabled until a logo is loaded.

Verification is manual (no test suite): open `cover-maker.html` in a browser; "console check" steps are pasted into DevTools.

---

### Task 1: Colour helpers

**Files:**
- Modify: `cover-maker.html` (new `<script>` block section "Branding colour helpers", placed after `fontsReady`)

**Interfaces:**
- Produces:
  - `const DARK_PAGE = '#101216', LIGHT_PAGE = '#f2f2f2', TILE_DARK = '#14161c'`
  - `contrast(hexA: string, hexB: string): number` WCAG ratio, 1 to 21
  - `readableOn(hex: string, bg: string, target: number): {hex: string, adjusted: boolean}`
  - `pickTile(hex: string): string` returns `TILE_DARK` unless `contrast(hex, TILE_DARK) < 3`, then `LIGHT_PAGE`

- [ ] **Step 1: Add the console check first** (paste in DevTools; it fails with "contrast is not defined")

```js
console.assert(Math.abs(contrast('#000000', '#ffffff') - 21) < 0.01);
console.assert(readableOn('#ffffff', DARK_PAGE, 4.5).adjusted === false);
console.assert(readableOn('#ffffff', LIGHT_PAGE, 4.5).hex === '#16181d');   // neutral goes straight to fallback
const t = readableOn('#7fe0d0', LIGHT_PAGE, 4.5);                           // light teal
console.assert(t.adjusted && contrast(t.hex, LIGHT_PAGE) >= 4.5 && t.hex !== '#16181d');
console.assert(readableOn('#101010', DARK_PAGE, 3).hex === '#ffffff' || contrast(readableOn('#101010', DARK_PAGE, 3).hex, DARK_PAGE) >= 3);
console.assert(pickTile('#ffffff') === TILE_DARK && pickTile('#202020') === LIGHT_PAGE);
```

- [ ] **Step 2: Run it to verify it fails** (reload page, paste, expect ReferenceError).

- [ ] **Step 3: Implement the helpers.** `readableOn` rule: if `contrast(hex,bg) >= target` return unchanged. If the colour is neutral (HSL saturation < 0.1) return the fallback (`#16181d` for a light bg, `#ffffff` for a dark bg) with `adjusted: true`. Otherwise convert to HSL, step lightness by 1% toward black (light bg) or white (dark bg) keeping hue and saturation, return the first shade reaching `target`; if none does, return the fallback. A bg is "light" when its relative luminance > 0.5. Include internal helpers for hex<->rgb and rgb<->hsl; hex output lowercase 7-char.

- [ ] **Step 4: Re-run the console check; all asserts silent.**

- [ ] **Step 5: Commit** `git add cover-maker.html && git commit -m "Add branding colour helpers"`

---

### Task 2: Logo recolour and shared renderer

**Files:**
- Modify: `cover-maker.html` (script: section "Branding renderer")

**Interfaces:**
- Consumes: Task 1 helpers.
- Produces:
  - `const BRAND_OUT = { icon: {w:536,h:536,file:'icon-transparent.png'}, favicon: {w:256,h:256,file:'favicon.png'}, bannerLight: {w:1302,h:378,file:'banner-light.png'}, bannerDark: {w:1302,h:378,file:'banner-dark.png'} }`
  - `tintLogo(img: HTMLImageElement, hex: string, size: number): HTMLCanvasElement` square canvas, logo fitted inside (no crop) and filled with `hex` through its alpha (`source-in`). Treat `naturalWidth === 0` (SVG) as 1024x1024.
  - `resolveColours(b: Brand): {icon, favicon, bannerLight, bannerDark}` where `Brand = {img, name, colour, over:{icon,favicon,bannerLight,bannerDark,tile}}` (override values are hex or null) and each result is `{hex, auto: boolean, tile?: string}`. Rules: bannerLight (shown on dark page, `DARK_PAGE`, target 4.5), bannerDark (on `LIGHT_PAGE`, target 4.5), icon uses the chosen colour as-is (no adjustment), favicon: `tile = over.tile ?? pickTile(colour)`, hex = `readableOn(colour, tile, 3)`. An override replaces `hex` with `auto:false`; `auto` is true only when the tool changed the colour.
  - `drawBranding(ctx, w, h, kind: keyof BRAND_OUT, b: Brand, res: {hex, tile?}): void` one renderer for preview and export; scales everything by `k = w / BRAND_OUT[kind].w`.
  - `renderBrandBlob(kind, b): Promise<Blob>` awaits `fontsReady()` (also load `'220px Anton'`), draws at full size on an offscreen canvas, `toBlob('image/png')`.

- [ ] **Step 1: Console check** (load a test logo first: `const im = new Image(); im.src = <data URL of any transparent PNG>; await im.decode()`):

```js
const b = { img: im, name: 'Helm', colour: '#ffffff', over: {icon:null,favicon:null,bannerLight:null,bannerDark:null,tile:null} };
const r = resolveColours(b);
console.assert(r.bannerLight.hex === '#ffffff' && !r.bannerLight.auto);
console.assert(r.bannerDark.hex === '#16181d' && r.bannerDark.auto);
console.assert(r.favicon.tile === '#14161c');
const blob = await renderBrandBlob('bannerLight', b);
const bmp = await createImageBitmap(blob);
console.assert(bmp.width === 1302 && bmp.height === 378);
const c = Object.assign(document.createElement('canvas'), {width:1302,height:378}).getContext('2d'); c.drawImage(bmp,0,0);
console.assert(c.getImageData(2,2,1,1).data[3] === 0);   // corner transparent
```

- [ ] **Step 2: Run it; fails (functions undefined).**

- [ ] **Step 3: Implement.** Layout decisions: favicon draws a rounded rect (radius `0.22*w`) in `res.tile`, then the tinted logo at 80% of the tile, centred. Icon draws only the tinted logo filling the canvas. Banners: label = `b.name.trim().toUpperCase()`; font size starts at 220*k; letter-spacing 10*k drawn with the existing `spaced()`; gap between logo and name 40*k; group width = 300*k + gap + text width (sum of char widths + spacing between chars); if group width exceeds `w - 120*k`, scale the font size down proportionally until it fits. Empty label: draw only the logo, centred. Group is centred horizontally; logo and text vertically centred (text baseline = `h/2 + ascent/2` using `actualBoundingBoxAscent`). Banners and icon never fill a background.

- [ ] **Step 4: Re-run the console check; silent.** Also eyeball: `document.body.append(...)` a canvas with `drawBranding(..., 'favicon', b, r.favicon)` shows a rounded dark tile with a white logo.

- [ ] **Step 5: Commit** `git commit -am "Add branding renderer and logo recolouring"`

---

### Task 3: Logo input and validation

**Files:**
- Modify: `cover-maker.html` (script: section "Logo input")

**Interfaces:**
- Produces: `inspectLogo(img: HTMLImageElement): {opaque: boolean, multicolour: boolean, size: number}`; `loadLogoFile(f: File): Promise<{img, warnings: string[]}>` which rejects with an `Error` whose `message` is user-facing.
- Consumes: nothing from earlier tasks beyond `Image` handling.

- [ ] **Step 1: Console check** using generated images (canvas `toDataURL`): an opaque red square, a transparent PNG with a white circle, a transparent PNG with a red and blue half.

```js
console.assert(inspectLogo(opaque).opaque === true);
console.assert(inspectLogo(circle).opaque === false && inspectLogo(circle).multicolour === false);
console.assert(inspectLogo(twoTone).multicolour === true);
```

- [ ] **Step 2: Run; fails.**

- [ ] **Step 3: Implement.** `inspectLogo` samples the image downscaled to at most 256px on a canvas; `opaque` = fewer than 1% of pixels have alpha < 250; `multicolour` = among pixels with alpha > 200, RGB channel spread greater than 40 across the sample. `size` = `Math.min(naturalWidth, naturalHeight)`, or 1024 for SVG with no intrinsic size. `loadLogoFile`: reject "That file is not an image." for non-`image/*`; reject "Could not read that image." on error; reject "This image has no transparency, so it can't be recoloured. Use a transparent, single-colour PNG or SVG." when `opaque`; warnings (allowed): size < 536 → "Logo is NxN; the 536×536 icon will look soft. Use at least 1024×1024."; not square → "Logo isn't square; it is fitted inside the square without cropping."; multicolour → "Logo has more than one colour; it will be flattened to one colour."

- [ ] **Step 4: Re-run check; silent.** Then (UI comes in Task 4) leave for manual checks there.

- [ ] **Step 5: Commit** `git commit -am "Add logo inspection and loading"`

---

### Task 4: Branding section UI and export

**Files:**
- Modify: `cover-maker.html` (CSS block, markup after `<div class="grid" id="grid">`, script end)

**Interfaces:**
- Consumes: `BRAND_OUT`, `resolveColours`, `drawBranding`, `renderBrandBlob`, `loadLogoFile`, `makeZip`, `saveBlob`, `fontsReady`.
- Produces: a `<section id="branding">` headed "Server branding" with: logo drop zone/choose button (same drag/drop and dblclick behaviour as covers), name text input (default `Helm`), main colour `<input type="color">` (default `#ffffff`), and a 2x2 grid of four preview panels (Icon Transparent, Favicon, Banner Light, Banner Dark). Each panel: canvas preview via `drawBranding` (checker or the correct page colour behind it: dark `#101216` for Icon and Banner Light, `#f2f2f2` for Banner Dark, checker for Icon), colour swatch (`<input type="color">`), "auto" badge when `resolveColours(...).auto`, "reset to auto" button (clears the override; hidden when no override), a Favicon tile swatch with its own reset, Export button (`<name>.png`, disabled until a logo loads), and a message line. Plus a section-level "Export branding (.zip)" button producing `Jellyfin-Branding.zip` with the four files.

- [ ] **Step 1: Implement markup, CSS and wiring.** One state object `brand = {img:null, name:'Helm', colour:'#ffffff', over:{...null}}`; a single `redrawBranding()` recomputes `resolveColours(brand)` and redraws all four previews, badges and swatches. Changing the main colour does not clear overrides. Loading a new logo keeps name, colour and overrides; a rejected logo shows its message and leaves the old logo. Warnings from `loadLogoFile` show in the section message line. Icon panel shows the extra warning "This colour is hard to read on a <light|dark|light and dark> page." when `contrast(hex, LIGHT_PAGE) < 3` or `contrast(hex, DARK_PAGE) < 3` (a white icon therefore warns about light pages by default). Use `fontsReady().then(redrawBranding)` after page load, like the covers.
- [ ] **Step 2: Manual check (default look).** Load a white transparent logo: Banner Light is white logo plus HELM; Banner Dark is near-black with an "auto" badge; Favicon is white on a dark rounded tile; Icon is white with the light-page warning.
- [ ] **Step 3: Manual check (colours).** Set the main colour to light teal `#7fe0d0`: Banner Dark becomes a deeper teal (auto badge), Banner Light stays teal. Set a dark colour `#202020`: favicon tile flips to light. Override a swatch, then "reset to auto" restores it. Set the name to `a very long server name here`: text shrinks, margins stay >= 60px. Clear the name: logo only, centred.
- [ ] **Step 4: Manual check (Review Focus).** Drop a JPG: message shown, prior logo kept. Drop a `.txt`: "That file is not an image." Drop a 300px logo: softness warning, still works. Drop a wide non-square PNG: fitted, not cropped. Reload and click an Export immediately: output uses true Anton, not Impact. Before any logo, all Export buttons are disabled. Open an exported `banner-light.png` and confirm the gaps in the logo and the background are transparent, and sizes are exactly 536², 256², 1302x378.
- [ ] **Step 5: Manual check (covers unaffected).** The four covers load, drag, zoom, fade, and "Export all (.zip)" still work.
- [ ] **Step 6: Commit** `git commit -am "Add server branding section with exports"`

---

### Task 5: Sample Helm assets

**Files:**
- Create: `branding/helm-wheel.svg`, `branding/helm-wheel-1024.png`, `branding/icon-transparent.png`, `branding/favicon.png`, `branding/banner-light.png`, `branding/banner-dark.png`

**Interfaces:**
- Consumes: the finished tool (Task 4).

- [ ] **Step 1: Write `branding/helm-wheel.svg`** (viewBox `0 0 200 200`, white fill/stroke, transparent background) from the spec geometry: 8 spokes (centre to r=78, stroke 9, round caps), 8 handles (capsule r=70 to r=90, stroke 17, round caps), rim ring (r=52, stroke 13, no fill), hub (filled circle r=27) with the play triangle (92,87) (92,113) (114,100) cut out via a `<mask>` (black triangle with black stroke 5, round joins), so the cut-out is real transparency.
- [ ] **Step 2: Rasterise to `helm-wheel-1024.png`** (1024x1024, transparent): load the SVG in a browser page and draw it to a 1024 canvas, then save `toBlob` (throwaway DevTools snippet; don't commit it). Verify the corner pixel alpha is 0 and the triangle centre pixel alpha is 0.
- [ ] **Step 3: Export the four default PNGs** from the tool with `helm-wheel-1024.png` and name `Helm`, defaults for colour, and save them into `branding/` under the fixed file names. Check each opens at the exact size.
- [ ] **Step 4: Commit** `git add branding && git commit -m "Add Helm sample logo and default branding set"`

---

### Task 6: Rename and docs

**Files:**
- Modify: `cover-maker.html` (title, h1, `.sub` text), `index.html` (title and visible text), `README.md`, `CLAUDE.md`, `design.md` (title line only)

- [ ] **Step 1: In `cover-maker.html`** set `<title>` to "Jellyfin Branding Studio", `<h1>` to "Jellyfin Branding Studio", and update `.sub` to mention covers and server branding. Do the same naming in `index.html`.
- [ ] **Step 2: Update `CLAUDE.md`**: title and description (covers plus branding assets); Pages URL `https://eclipticpoyo.github.io/jellyfin-branding-studio/`; add `branding/` to Layout and the branding renderer (`drawBranding`) to Architecture; change the constraint "no editing beyond crop, zoom and fade" to allow alpha-based recolouring for branding assets only (not covers); add Review Focus cases from this plan to "Verifying changes"; list the four new output names.
- [ ] **Step 3: Update `README.md`**: new title and description, new section (what the logo should be: square, transparent, single colour, at least 1024x1024 PNG or any-size SVG, filling its canvas with a small margin; under 536px warns; no transparency is rejected), colour behaviour (auto-picked per output, same hue, overridable), new Pages URL, and a note that the white Icon Transparent can vanish on a light Jellyfin theme (verify how Jellyfin displays it and say so). No unofficial/affiliation notice.
- [ ] **Step 4: Verify** `Grep "Cover Maker|Library Cover Studio|jellyfin-library-cover-studio"` across the repo (excluding `.git`, `mockups/`, `docs/superpowers/specs/`) returns nothing stale.
- [ ] **Step 5: Commit** `git add -A . ':!covers' && git commit -m "Rename to Jellyfin Branding Studio and document branding section"`. Do not push, do not rename the repo or folder; tell the owner those two steps are theirs.
