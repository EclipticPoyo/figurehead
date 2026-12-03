# Jellyfin Cover Maker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One local HTML file that turns four user-supplied images into matching 1920x1080 Jellyfin library covers (Movies, Series, Anime, Music).

**Architecture:** Four canvas-based panels share one `drawCover(ctx, state)` function used for both the on-screen preview and the export, so the PNG matches what the user sees. State per library is `{img, x, y, zoom, fade}`. No build step, no dependencies beyond the Anton web font.

**Tech Stack:** Plain HTML/CSS/JS, Canvas 2D, Google Fonts (Anton).

**Spec:** `design.md`

## Global Constraints

- Single file `cover-maker.html`, opened locally, no installs.
- Output PNG 1920x1080, named `Movies.png`, `Series.png`, `Anime.png`, `Music.png`.
- Style A: Anton, uppercase, bottom-left, fixed title size on all four, small letter-spaced "BROWSE" line above the title, dark fade from the bottom.
- Controls per library: drop/choose image, drag to reposition, zoom slider, fade-strength slider, export PNG; plus Export all.
- No image search or downloading.

## Review Focus

- Image smaller than 1920x1080: zoom floor keeps the canvas fully covered, no empty edges.
- Portrait or very wide image: initial crop is centred cover-fit.
- Export before Anton has loaded: wait on `document.fonts.load` so the PNG never uses a fallback font.
- Non-image file dropped: ignored with a visible message.
- No image loaded yet: panel shows a drop prompt and Export is disabled.

---

### Task 1: Cover renderer and export

**Files:**
- Create: `cover-maker.html` (the `drawCover` and `exportPng` functions in its script)

**Interfaces:**
- Produces: `drawCover(ctx: CanvasRenderingContext2D, w: number, h: number, s: {img: HTMLImageElement|null, x: number, y: number, zoom: number, fade: number}, title: string): void` and `exportPng(canvasState, title): Promise<void>`.

- [ ] **Step 1:** Implement `drawCover`: cover-fit the image (scale = max(w/iw, h/ih) * zoom, zoom >= 1), offset by `x`,`y` clamped so no edge shows; draw a bottom-up black gradient with opacity `fade` (default 0.85, range 0 to 1); draw "BROWSE" (Inter, 300, 0.3em tracking, 60% opacity) and the title in Anton uppercase at 1920-wide scale (title about 190px, left margin 70px, bottom margin 60px).
- [ ] **Step 2:** Implement `exportPng`: await `document.fonts.load('190px Anton')`, render at 1920x1080 on an offscreen canvas, trigger a download named `<Title>.png`.
- [ ] **Step 3:** Verify: open the file, load any image, export, and confirm the PNG is 1920x1080 with Anton lettering.

### Task 2: Panels, controls and interaction

**Files:**
- Modify: `cover-maker.html`

**Interfaces:**
- Consumes: `drawCover`, `exportPng` from Task 1.

- [ ] **Step 1:** Build four panels (Movies, Series, Anime, Music), each a 16:9 preview canvas plus drop zone, zoom slider (1 to 3), fade slider (0 to 1), Export button; dark page theme matching the mockups.
- [ ] **Step 2:** Wire drag-to-reposition on the preview and redraw on every control change. Ignore non-image files with a visible message. Disable Export until an image is loaded.
- [ ] **Step 3:** Add "Export all" that exports each loaded panel in sequence.
- [ ] **Step 4:** Verify against Review Focus: small image, portrait image, wide image, non-image drop, empty panel, immediate export after page load. Each behaves as listed.

---

**Self-review:** Every spec item maps to a task (style, font, controls, export, local file). Names match across tasks. Plan is shorter than the code it describes.
