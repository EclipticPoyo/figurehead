# Better Built-in Templates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the nine built-in templates with the 18 the owner picked, adding round picture crops.

**Architecture:** Image layers gain a `crop` field drawn by the one renderer. The templates are plain data in `src/templates.js`, built from existing layer types.

**Tech Stack:** Classic scripts on the `FH` global, Fabric.js 7.4.0, tests in `tests/tests.html` run by headless Edge.

**Spec:** `docs/superpowers/specs/2026-12-03-better-templates-design.md`

## Global Constraints

- Branch `design-tool`. Do not push, merge to `main`, or touch `cover-maker.html`.
- No build step or installs; only fonts and weights already in `FH.FONTS`.
- Built-ins contain no pictures. Style A stays exactly as it is.
- Posters and banners use "FILM TITLE", "YOUR TAGLINE HERE", "A FILM BY DIRECTOR NAME", "STARRING ACTOR ONE  ·  ACTOR TWO  ·  ACTOR THREE", "COMING SOON", in the case the mockup shows ("Film Title"). Never "BROWSE" or the mockups' made-up names.
- Wording appears only where the mockup has it.
- Commit messages carry no Claude attribution (owner's rule).
- Tests: `node --experimental-websocket tests/run.js [name-filter]`.

## Review Focus

1. A scene or backup saved before `crop` existed: loads, pictures stay rectangles (Task 1).
2. A slanted picture switched to circle: a clean ellipse, slant ignored; switching back restores the slant (Task 1).
3. A non-square round picture: an ellipse filling its frame, picture not stretched (Task 1).
4. A longer word typed over a title ("DOCUMENTARIES"): left-aligned titles grow rightwards from the same edge, centred ones stay centred (Tasks 2, 3). There is no shrink-to-fit; check each title by eye with the longer word and report those that overflow.
5. A template slider value outside the panel's range would jump when touched: all `size` 12–600, `spacing` -10–60 (Tasks 2, 3).

---

### Task 1: Round picture crop

**Files:**
- Modify: `src/model.js` (image defaults), `src/render.js` (`FH.Frame`, `FH.SlotRect`, `imageObject`, `slotObject`), `src/panel.js` (`image()`)
- Test: `tests/tests.html`

**Interfaces:**
- Produces: image layer field `crop: 'rect' | 'ellipse'`, default `'rect'`. Panel control `data-path="crop"` in the Image section, labelled "Crop", options "Rectangle" and "Circle".

- [ ] **Step 1: Write the failing tests** (after `huge_slant_is_clamped`; reuse its `shot`, `isRed`, `isDark`)

```js
test('round_crop_cuts_the_picture_and_ignores_slant', async () => {
  const id = FH.newId(); assets.set(id, await solidBlob(50, 50, '#ff0000'));
  const pic = o => FH.newLayer('image', { x: 100, y: 50, w: 160, h: 80, assetId: id, ...o });
  for (const slant of [0, 30]) {
    const at = await shot([pic({ crop: 'ellipse', slant })], fromAssets);
    assert(isRed(at(100, 50)) && isRed(at(23, 50)) && isRed(at(100, 13)), 'ellipse not filled');
    assert(isDark(at(24, 14)) && isDark(at(176, 14)) && isDark(at(24, 86)) && isDark(at(176, 86)), 'corners kept');
  }
});

test('pictures_saved_before_crop_stay_rectangles', async () => {
  const layer = FH.newLayer('image'); delete layer.crop;
  const scene = { background: '#000000', layers: [layer] };
  FH.upgradeScene(scene);
  assertEqual(scene.layers[0].crop, 'rect');
  assert(FH.validScene(scene), 'not valid after upgrade');
});

test('crop_is_chosen_in_the_panel', async () => {
  const id = FH.newId(); assets.set(id, await solidBlob(10, 10, '#ffffff'));
  const l = FH.newLayer('image', { assetId: id, slant: 20 });
  await openEditor('cover', [l], undefined, fromAssets);
  E().select(l.id);
  const choose = v => { const s = settings().querySelector('[data-path="crop"]'); s.value = v; s.dispatchEvent(new Event('change')); };
  choose('ellipse');
  assertEqual(layerById(l.id).crop, 'ellipse');
  assert(!settings().querySelector('[data-path="slant"]'), 'slant offered for a circle');
  choose('rect');
  assertEqual([layerById(l.id).crop, layerById(l.id).slant], ['rect', 20]);
});
```

Also add `delete copy.crop;` to the `old` helper, so `old_backup_still_loads` covers it.

- [ ] **Step 2:** Run the tests; expect the new `round_crop`, `pictures_saved_before_crop` and `crop_is_chosen` tests to FAIL.
- [ ] **Step 3: Implement.** `crop: 'rect'` in the image defaults. Pass `crop` to `FH.Frame` and `FH.SlotRect`; when `'ellipse'`, path with `ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)` and clip (or stroke, for the slot) instead of `FH.slantPath`. In the panel use the existing `select` helper, as the fade's "From" does, and show Slant only for `'rect'`.
- [ ] **Step 4:** Run all tests; expect all passing.
- [ ] **Step 5:** Commit `Let a picture be cropped to a circle`.

### Task 2: The eleven library covers

**Files:**
- Modify: `src/templates.js`
- Test: `tests/tests.html`

**Interfaces:**
- Consumes: `crop: 'ellipse'` (Task 1).
- Produces: cover built-ins, in this order, as `key` / name: `style-a` Style A, `accent-bar` Accent bar, `centred` Centred, `side-fade` Side fade, `colour-fade` Colour fade, `giant` Giant type, `porthole` Porthole, `spine` Spine, `quiet-centre` Quiet centre, `small-corner` Small corner, `clean-split` Clean split.

**Mockups** (gitignored, under `.superpowers/brainstorm/`): A1–A4, D1, D3, D6 in `3926-1796318503/content/directions-v3.html`; M1, M2, M4 in `1700-1796311012/content/directions.html`. Their coordinates are in the 1920x1080 artwork, but SVG text `y` is a baseline while a text layer's `y` is its centre.

Where the mockup can't be copied literally:
- Dimming over the whole picture: a `rect` shape with `opacity`.
- Giant type: League Gothic, `size` at most 600, widen with `spacing`; no stretched glyphs.
- Porthole ring: an accent ellipse, a slightly smaller background-colour ellipse on it, then the round picture.
- Spine: slanted `rect` shapes running off the left edge; title is a text layer with `angle: -90`.
- M1 uses Inter (Montserrat is only loaded at weight 800).
- A3 and M-series underlines: thin `rect` shapes.

- [ ] **Step 1: Update the tests.** Rename `three_builtins_per_type` to `builtins_are_the_picked_set`; keep its validity checks.

```js
const names = type => FH.templates.builtin.filter(t => t.type === type).map(t => t.name);
assertEqual(names('cover'), ['Style A', 'Accent bar', 'Centred', 'Side fade', 'Colour fade', 'Giant type', 'Porthole', 'Spine', 'Quiet centre', 'Small corner', 'Clean split']);
assert(FH.templates.builtin.find(t => t.name === 'Porthole').scene.layers.some(l => l.crop === 'ellipse'), 'porthole is not round');
FH.templates.builtin.flatMap(t => t.scene.layers).filter(l => l.type === 'text')
  .forEach(l => assert(l.size >= 12 && l.size <= 600 && l.spacing >= -10 && l.spacing <= 60, l.text + ' outside the sliders'));
```

Drop the per-type count of 3 for now.

- [ ] **Step 2:** Run `builtins`; expect FAIL on the names.
- [ ] **Step 3:** Write the cover templates with the existing `make`, `image`, `text`, `fade` helpers plus a `shape` one. Leave Style A's code untouched.
- [ ] **Step 4:** Run all tests; expect all passing.
- [ ] **Step 5: Compare by eye.** In the scratchpad, write a script for `tests/run.js --shot editor.html <out.png> 1600 1400 <script>` that puts a stand-in picture in every slot of each cover template, renders each with `FH.exportPng`, and lays the results out in a grid. Compare with the mockups and adjust until they match. Repeat once with "DOCUMENTARIES" as every title.
- [ ] **Step 6:** Commit `Replace the cover templates with the picked set`.

### Task 3: Film posters and banners

**Files:**
- Modify: `src/templates.js`, `CLAUDE.md` (only if it describes the old templates)
- Test: `tests/tests.html`

**Interfaces:**
- Produces: posters `one-sheet` Classic one-sheet, `quiet` Quiet minimal, `gilded` Gilded epic, `slant` Slant split; banners `left` Left title, `quiet` Quiet minimal, `neon` Neon.

**Mockups:** P1, P2, P5, P6, B1, B2, B6 in `3926-1796318503/content/film.html` (1000x1500 and 1000x185).

Where the mockup can't be copied literally:
- Credits are two text layers (two sizes).
- Gilded frame: four thin `rect` shapes.
- Slant split: a dark `rect` and a yellow `rect`, both rotated, over a picture slot that reaches behind them; the title fits by `size`, not stretching.
- P2 and B2 use Inter.
- Neon glow: the text layer's `glow`.

- [ ] **Step 1: Extend `builtins_are_the_picked_set`**

```js
assertEqual(names('poster'), ['Classic one-sheet', 'Quiet minimal', 'Gilded epic', 'Slant split']);
assertEqual(names('banner'), ['Left title', 'Quiet minimal', 'Neon']);
FH.templates.builtin.filter(t => t.type !== 'cover').forEach(t => {
  const words = t.scene.layers.filter(l => l.type === 'text').map(l => l.text).join(' ');
  assert(/film title/i.test(words), t.name + ' has no film title');
  assert(!/browse|long tide|marlow|harland/i.test(words), t.name + ' has the wrong wording');
});
```

- [ ] **Step 2:** Run `builtins`; expect FAIL on the poster names.
- [ ] **Step 3:** Write the seven templates.
- [ ] **Step 4:** Run all tests; expect all passing (`builtin_cannot_be_deleted` still expects three banner built-ins).
- [ ] **Step 5: Compare by eye** as in Task 2 Step 5, using "THE EXTRAORDINARY VOYAGE" for the long-title pass. Then screenshot the gallery's New screen for each type, in light and dark, to check the 11 covers fit the grid.
- [ ] **Step 6:** Commit `Replace the poster and banner templates with film layouts`.
