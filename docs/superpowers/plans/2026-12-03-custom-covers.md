# Custom Covers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add any number of custom-titled covers on the covers tab.

**Architecture:** Turn the body of the `TITLES.forEach` loop in `cover-maker.html` into a panel factory used by both fixed and custom panels. Panels stay in the `panels` array, so shared text settings, redraws and Export all apply to them. One function computes export file names.

**Tech Stack:** Single HTML file, canvas, no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-03-custom-covers-design.md`

## Global Constraints

- Single local HTML file; no installs, no bundler.
- Preview and export both go through `drawCover`.
- Copy: "Custom covers", "+ Add cover", "Add a title to export".
- Fixed cover names stay `Movies.png`, `Series.png`, `Anime.png`, `Music.png`.
- Not saved across reloads.

## Review Focus

- Title of only spaces, dots or forbidden characters: treated as no title.
- Windows reserved names (`CON`, `NUL`, `COM1`...): get a `_` suffix so the file can be saved.
- Titles differing only in case, or equal to a fixed name: numbered " (2)", never overwrite in the zip.
- Panel removed while its image is still loading: no error, Export all stays correct.
- Font or text size changed after adding panels: custom panels redraw too.

## Testing

No test suite. Write `checks.js` in the session scratchpad (not the repo). Append it in a `<script>` to a scratchpad copy of `cover-maker.html`, have it write PASS/FAIL lines into `document.body`, and run:
`msedge --headless --disable-gpu --virtual-time-budget=8000 --dump-dom file:///<copy>`
If headless Edge is unavailable, say so and check by hand.

---

### Task 1: File names and title fitting

**Files:** Modify `cover-maker.html` (`drawCover`, new function near `exportPng`).

**Interfaces — Produces:**
- `exportNames(titles: string[]): (string|null)[]`: same order; each entry is a file name ending `.png`, or `null` if the title is unusable.

- [ ] **Step 1: Write the checks**

```js
eq(exportNames(['Movies','Series','Anime','Music']), ['Movies.png','Series.png','Anime.png','Music.png']);
eq(exportNames(['Movies','movies',' Movies ']), ['Movies.png','movies (2).png','Movies (3).png']);
eq(exportNames(['Sci-Fi / Fantasy?']), ['Sci-Fi  Fantasy.png']);
eq(exportNames(['', '   ', '..', '<>:"/\\|?*']), [null, null, null, null]);
eq(exportNames(['CON','nul']), ['CON_.png','nul_.png']);
```
(`eq` compares `JSON.stringify` output.)

- [ ] **Step 2: Run; expect FAIL** (`exportNames is not defined`).
- [ ] **Step 3: Implement.** Remove `<>:"/\|?*` and control characters, then trim spaces and trailing dots. Suffix reserved device names. Number repeats case-insensitively, skipping numbers already taken.
- [ ] **Step 4: Shrink wide titles in `drawCover`.** If the title's spaced width exceeds `w - 140 * k`, scale its font size and letter spacing to fit. "BROWSE" keeps its size and stays above the title's actual ascent.
- [ ] **Step 5: Run; expect PASS.** Also confirm the four fixed covers' `toDataURL()` at size 1 and 1.6 is identical before and after.
- [ ] **Step 6: Commit.**

### Task 2: Custom panels, export and docs

**Files:** Modify `cover-maker.html`, `README.md`, `CLAUDE.md`.

**Interfaces:**
- Consumes: `exportNames`.
- Produces: `addPanel(parent: HTMLElement, fixedTitle: string|null)`; `null` means custom. Entries in `panels` are `{ s, title, custom, redraw }`, where `title` is read live from the title box.

- [ ] **Step 1: Write the checks.** Click "+ Add cover" twice; set images by assigning `panels[i].s.img` a loaded canvas image; then assert:
  - `panels.length === 6`;
  - Export all disabled with no images;
  - image but empty title: its export button disabled, message "Add a title to export", Export all disabled;
  - title "Kids": button reads `Export Kids.png`, Export all enabled;
  - zip entries (capture by replacing `saveBlob`) hold only panels with an image and a name;
  - after remove: `panels.length === 5` and the zip no longer lists it.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement.** Add the "Custom covers" heading, a second `.grid` and the "+ Add cover" button below `#grid`. Custom panels add a title input (`maxlength="40"`) and a remove button. Any title change or removal refreshes every panel's export label and Export all, since numbering depends on the others. Set typed titles with `textContent` or `value`, never `innerHTML`. Single export and zip both take names from `exportNames` over all `panels`.
- [ ] **Step 4: Update copy and docs.** "all four covers" in the page becomes "all covers"; update the README "Library covers" section and the `CLAUDE.md` intro, architecture and output-name lines.
- [ ] **Step 5: Run all checks; expect PASS.** Screenshot the covers tab with headless Edge and look at it.
- [ ] **Step 6: Commit.** Do not push: pushing releases to the live site.
