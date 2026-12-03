# Splash Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 1920x1080 `splash.png` output (centred logo, server name underneath) to the Branding tab.

**Architecture:** Add a `splash` kind to `BRAND_OUT`, `resolveColours` and `drawBranding` in `cover-maker.html`. Previews, per-output colour override, Export and Export all already loop over `BRAND_OUT`, so they pick it up with no new UI code.

**Tech Stack:** Single-file HTML, canvas 2D. No test suite, no build.

**Spec:** `docs/superpowers/specs/2026-12-03-splash-screen-design.md`

## Global Constraints

- Keep it a single local HTML file; no installs, no bundler.
- Preview and export share `drawBranding`; no separate splash renderer.
- Output name: `splash.png`, 1920x1080.
- Background: solid `DARK_PAGE` (the same dark page colour Banner Light uses). Colour via `readableOn(c, DARK_PAGE, 4.5)` with per-output override, same as `bannerLight`.
- Name uses `FONT.banner`, uppercase, letter-spaced via `spaced()`. Logo is recoloured with `tintLogo`.
- No Jellyfin logos or artwork. No "unofficial" notice in the README.

## Review Focus

- No logo loaded: card draws nothing and Export stays disabled (as the other outputs).
- Empty server name: logo alone, centred vertically and horizontally.
- Very long server name: shrinks to fit with side margins, never clipped.
- Export all on the Branding tab: zip now holds five files including `splash.png`.
- Export straight after page load: banner font must not fall back (`renderBrandBlob` already awaits `fontsReady()`).

---

### Task 1: Splash output

**Files:**
- Modify: `cover-maker.html` (`BRAND_OUT` ~L190, `resolveColours` ~L209, `drawBranding` ~L221, `brand.over` ~L437)

**Interfaces:**
- Consumes: `DARK_PAGE`, `readableOn(hex, bg, ratio)`, `tintLogo(img, hex, size)`, `spaced(ctx, text, x, y, spacing)`, `fontCss(FONT.banner, px)`.
- Produces: `BRAND_OUT.splash = { w: 1920, h: 1080, file: 'splash.png', label: 'Splash' }`; `resolveColours(b).splash` as `{hex, auto}`; `drawBranding(ctx, w, h, 'splash', b, res)`.

- [ ] **Step 1: Register the output.** Add the `splash` entry to `BRAND_OUT`, add `splash: null` to `brand.over`, and add `splash: pick('splash', readableOn(c, DARK_PAGE, 4.5))` to the object returned by `resolveColours`.

- [ ] **Step 2: Draw it.** In `drawBranding`, before the banner code, add a `kind === 'splash'` branch (return after drawing): fill the canvas with `DARK_PAGE`; logo size `0.35 * h` (scaled by `k` is unnecessary as `h` is already the real height); name in `FONT.banner` at `0.11 * h` px, uppercase, centred horizontally, placed below the logo with a gap of `0.05 * h`; with a name, centre the logo-plus-name group vertically; with no name, centre the logo alone. If the measured name exceeds `w - 0.12 * w`, scale font size and letter-spacing down together (same approach as the banner branch). Colour is `res.hex`. `spaced()` draws left-aligned, so compute the start x from the measured width.

- [ ] **Step 3: Verify in the browser.** Open `cover-maker.html`, Branding tab, load `examples/helm-wheel-1024.png`. Expected: a Splash card (1920×1080) shows the logo with HELM underneath on a dark background. Then check each Review Focus case: clear the logo (card empty, button disabled), empty name (logo centred alone), a 60-character name (shrinks, margins kept), Export all (zip has five files), reload and click Export splash.png immediately (Anton/chosen font is used, not a fallback). Open the exported PNG and confirm it is 1920x1080.

- [ ] **Step 4: Commit.**

```bash
git add cover-maker.html
git commit -m "Add splash.png branding output"
```

### Task 2: Docs

**Files:**
- Modify: `CLAUDE.md` (line 3 and the "Branding output names" line), `README.md` (branding bullet and output list), `cover-maker.html:74` (the sub-line "makes the four images").

- [ ] **Step 1:** Change "icon, favicon, two banners" to "icon, favicon, two banners, splash"; add `splash.png` to the branding output names; change "the four images" in the page sub-line to "the five images"; update the README branding bullet and file list to match. Leave the "four covers" wording alone (it refers to library covers).

- [ ] **Step 2: Verify.** Grep for `two banners` and `four images`; expected: no stale matches. Reload the page and confirm the sub-line reads correctly.

- [ ] **Step 3: Commit.**

```bash
git add CLAUDE.md README.md cover-maker.html
git commit -m "Document the splash output"
```
