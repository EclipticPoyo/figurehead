# Curved Text Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A Curve slider that arches or smiles a line of text.

**Architecture:** One number, `curve`, on text layers. The one renderer turns it into an arc and gives it to Fabric's text-on-path (`path` on `FH.GlowText`), so every output follows.

**Spec:** `docs/superpowers/specs/2026-12-03-curved-text-design.md`

## Global Constraints

- `curve`: degrees of arc, -180 to 180, default 0; positive arches (middle higher), negative smiles.
- No new libraries, no inline scripts. Tests: `node --experimental-websocket tests/run.js`.

## Review Focus

1. Empty text or a single letter with a curve: renders without error.
2. A saved value outside -180..180: treated as the nearest limit.
3. Left-aligned curved text: the layer does not jump sideways when the curve changes from 0.
4. A curved gradient, outline and glow: nothing clipped at the edges of the export.
5. Typing then leaving the text: the curve returns, and undo restores the previous state in one step.

## Task 1: Draw the curve

**Files:** `src/model.js` (default), `src/render.js`, `tests/tests.html`

**Interfaces:** Produces `layer.curve: number`; `FH.curveOf(layer) -> number` (clamped; 0 when the text has a newline or fewer than 2 characters).

- [ ] Failing tests `curve_*`: old scene upgrades to `curve: 0`; `curveOf` cases (200 → 180, newline → 0, one letter → 0); an exported arch has its middle ink higher than its end ink and a smile the reverse; curve 0 exports pixel-identical to before; empty text renders; gradient, outline and glow ink does not touch the object's clipped edge; left-aligned left edge stays within 2px.
- [ ] Run, see them fail; implement the arc path (radius = line width / angle in radians); run the full suite.
- [ ] Commit.

## Task 2: The slider, typing and sets

**Files:** `src/panel.js`, `src/editor.js`, `src/setedit.js` (only if scaling needs it), `tests/tests.html`, `README.md`, `ROADMAP.md`

**Interfaces:** Consumes `layer.curve`, `FH.curveOf`.

- [ ] Failing tests: `row('Curve', range('curve', -180, 180))` sits under Spacing and is absent for two-line text; entering editing removes the path and leaving restores it; undo after typing is one step; a long curved set title shrinks to fit; a backup round trip keeps `curve`.
- [ ] Run, see them fail; implement; full suite; screenshot an arch and a smile.
- [ ] Commit.
