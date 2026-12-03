# Jellyfin Branding Studio: design

Status: draft, awaiting approval. Size: small-to-medium (extend the existing app with a new section, plus a rename).

## Intent and why

The owner runs a personal Jellyfin server for themselves, family and a few friends. The cover maker already produces four matching library covers from user-supplied images. They want the same tool to also produce the images Jellyfin's branding settings ask for, so the whole server looks like one set.

The workflow: **give the tool one logo image and a server name, and it generates the rest.** The owner's server is called **Helm** and its logo is a white ship's wheel with a play triangle as the hub; that wheel is the sample source image.

The project is renamed from "Jellyfin Library Cover Studio" to **Jellyfin Branding Studio** because it now covers more than library covers (Jellyfin + descriptor, so it doesn't read as an official product).

## Goals

- Add a section to the cover maker page: load one logo image, type a server name (default **Helm**), and export four images:
  - **Icon Transparent**: 536x536 PNG with transparency. Shown top-left beside the server version. Logo in the chosen colour (see Colour), no background.
  - **Favicon**: 256x256. Logo on a rounded tile (dark #14161c by default, corner radius about 22%), logo about 80% of the tile, so it reads on light and dark browser tabs. Tile switches to light if the logo colour is too dark to read on it (see Colour).
  - **Banner Light**: 1302x378. Splash banner used in **dark mode**. Logo in the chosen colour plus the server name in Anton, transparent background. Must read on a dark page (about #101216).
  - **Banner Dark**: 1302x378. Splash banner used in **light mode**. Same layout, in an auto-picked colour that reads on a light page (about #f2f2f2); see Colour.
- Banner layout (from the approved mockup): logo about 300px square, name in Anton uppercase at about 220px with letter-spacing about 10, the logo-plus-name group centred in 1302x378. In the mockup the group started at x=261 for "HELM"; for other names measure the text and centre.
- On-screen preview and export use the same drawing path (as `drawCover` does for covers).
- Export as PNG alongside the existing "export all as zip".
- Rename the project in code, docs and metadata.

## The input image

- **Ask for:** a square, transparent, single-colour PNG of **at least 1024x1024** (SVG also accepted, no size limit), filling its canvas with only a small margin (the tool controls spacing on the favicon and banners, so extra padding would shrink the mark).
- **Why 1024:** the largest output is 536x536, so 536 is the hard minimum. 1024 means every output is scaled down, which keeps edges crisp.
- **Under 536px:** show a clear warning that the icon will look soft, but allow it (same spirit as the cover maker's small-image case).
- **Not square:** fit inside the square without cropping.
- **No transparency / not single-colour:** recolouring works from the image's transparency, so tell the user plainly and don't guess a background.
- **Recolouring (option A, chosen):** the tool recolours the one image by its alpha, using the colour rules in the Colour section. This goes slightly beyond the "crop, zoom and fade only" rule in CLAUDE.md. It applies only to branding assets, not covers, and CLAUDE.md's constraints should be updated to say so.
- **Sample source:** export the Helm wheel once as `branding/helm-wheel.svg` and `branding/helm-wheel-1024.png` (white on transparent, play triangle a real cut-out) so the repo has a ready input. The wheel geometry is below.

### Wheel geometry (200x200 grid, centre 100,100)

- 8 spokes at 45-degree steps: a line from the centre to radius 78, stroke 9, round caps.
- 8 handles: a capsule from radius 70 to 90 on each spoke, stroke 17, round caps.
- Rim ring: radius 52, stroke 13, no fill.
- Hub: filled circle radius 27.
- Play triangle cut out of the hub: points (92,87), (92,113), (114,100), stroke 5, round joins.

## Colour

The user chooses the colour; the tool auto-picks a readable version per output; every auto-pick can be overridden. (Owner's request.)

- **One main colour picker** for the logo, default **white** (the Helm look approved in the mockup).
- **Auto-pick per output.** The tool checks the chosen colour's contrast against each output's background: dark page about #101216 (Banner Light, Icon Transparent), light page about #f2f2f2 (Banner Dark), and the favicon tile. If contrast is enough, the chosen colour is used as-is. If not, it is adjusted.
- **Adjustment rule (owner's choice): same hue, shifted lightness.** For example a light teal becomes a deeper teal on the light-mode banner. If no shade of that hue reaches readable contrast, fall back to near-black (#16181d) on light backgrounds or white on dark ones. Target contrast: builder's call, WCAG 4.5:1 suggested for the banner name text and 3:1 for the logo.
- **Override on every output.** Each of the four outputs shows its colour swatch and an "auto" badge when the tool changed it. Clicking the swatch opens a picker; "reset to auto" clears the override. Overrides are taken as given, with no contrast correction.
- **Favicon tile:** dark (#14161c) by default; switches to a light tile if the logo colour is too dark to read on it; tile colour can also be overridden.
- **Icon Transparent** has no background of its own, so it uses the chosen colour and shows a warning if that colour would be hard to read on both light and dark pages.
- Defaults reproduce the approved mockup: white logo and name on the dark-mode banner, an auto-darkened near-black version on the light-mode banner, white on a dark tile for the favicon.

## Non-goals

- Not a theme or CSS creator. No custom CSS, no plugin work, no server-side changes or API automation.
- No image search or downloading.
- No use of the Jellyfin logo or artwork.
- The tool does not draw logos; it works from the image it is given.
- No per-element colours: one colour per output (the logo and the name share it), not separate colours for logo and text.
- No affiliation/unofficial notice in the README (owner decision).

## Anti-goals

- Must not stop being a single local HTML file: no build step, no server, no installs (CLAUDE.md).
- Must not break the existing covers. `drawCover` and the Style A decisions in design.md stay as they are.
- The name must not suggest an official Jellyfin product (descriptor in the name; no Jellyfin logo).

## Constraints

- Export must await the Anton font load before rendering, as the covers do.
- Output file names are fixed: `icon-transparent.png`, `favicon.png`, `banner-light.png`, `banner-dark.png` (suggested; owner can correct).
- Transparency must be real: gaps in the logo stay transparent in the icon and banners.
- Files stay local: the image is read in the browser and never uploaded.

## Approaches considered

- **A. New section in `cover-maker.html` (chosen).** Reuses image loading, font loading, preview/export and zip export. The page grows but stays one file.
- **B. Separate HTML file.** Cleaner separation, but duplicates image handling, font loading and export code.
- Recolouring: tool recolours one image by alpha (chosen) vs the user supplying a white and a black image (more work for the owner).

Logo ideas the owner looked at before choosing: a treasure chest (closed and open), a capstan, a deadeye, crossed blades. The ship's wheel was chosen as the most recognizable and the strongest at small sizes.

## Rename plan

Local, in this repo:
- `README.md`, `CLAUDE.md`: title, description, Pages URL, the new section and input requirements, the updated recolouring constraint.
- `index.html` and `cover-maker.html` titles/text.
- Pages URL becomes `https://eclipticpoyo.github.io/jellyfin-branding-studio/` after the GitHub rename.

Owner-run and outward-facing, done last:
- Rename the GitHub repo to `jellyfin-branding-studio` (the old Pages URL will not redirect).
- Rename the local folder.

## Builder's calls (owner can reject)

- **Font: Anton**, same as the covers. The owner said the mockup "looks great" but did not pick between Anton and alternatives. The mockup font was likely the Impact fallback, not true Anton.
- **Ship a default Helm set** in `branding/` (the four PNGs exported from the tool, plus the sample source). Easy to drop.
- File names listed above.

## Left to the builder

- Verify at implementation how Jellyfin displays Icon Transparent: a white icon disappears on a light theme. If the web header can be light, say so in the README and consider a near-black alternative export.
- How the new section sits in the page (tab, panel or below the covers) and how the inputs are labelled.
- How to recolour by alpha reliably (for example a `source-in` fill on an offscreen canvas) and how to detect an image that has no usable transparency.

## Open for the owner

- Approve this doc.
