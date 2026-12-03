# Snapping, Shapes, Rotation, Fade Direction, Slant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Better placing tools and building blocks for templates.
**Architecture:** Snap maths is pure, in `src/snap.js`; the editor applies it to Fabric events. New fields live in the scene model; old scenes are filled with defaults on load.
**Tech Stack:** as before (plain scripts, Fabric 7.4.0, headless Edge tests).
**Spec:** `docs/superpowers/specs/2026-12-03-editor-shapes-snapping-design.md`

## Global Constraints
- Branch `design-tool`; never merge or push without the owner. No Claude lines in commits.
- `file://` and Pages, no build step. Saved artwork and backups keep working.
- Test: `node --experimental-websocket tests/run.js`

## Review Focus
1. Artwork and backups saved before this change open and look the same. (Task 2)
2. Panning and dropping onto a rotated frame follow the frame, not the screen. (Task 2)
3. Resizing with snapping keeps the opposite edge still. (Task 1)
4. A slant larger than the shape is wide does not turn it inside out. (Task 3)
5. Snapping never targets hidden layers or the item being moved. (Task 1)

### Task 1: Snapping
- [ ] Tests: margin 70/65/12 for cover/poster/banner; move snaps left edge to margin and to another item's edge, not to hidden items; Alt moves freely; side and corner resize land on a target with the opposite edge fixed; guides name the matched line.
- [ ] Produce `FH.snap.margin(w,h)`, `FH.snap.targets(w,h,boxes)`, `FH.snap.axis(points,targets,threshold) -> {delta,line}|null`. Threshold 8 screen px. Fabric's Alt-to-resize-from-centre is switched off. Rotated items: snap on move only.
- [ ] Commit `Add snapping to edges, margins and other items`.

### Task 2: Rotation
- [ ] Tests: old scene without new fields renders and validates; rotate handle shown; `angle` saved, restored, exported; pan on a rotated frame; drop on a rotated slot; angle slider is one undo step.
- [ ] Every layer gains `angle: 0`; `FH.upgradeScene(scene)` fills missing fields, used on open, render and backup load. Handle snaps to 45°.
- [ ] Commit `Add rotation`.

### Task 3: Shapes and slant
- [ ] Tests: each shape exports its fill; gradient, outline, opacity; slant leaves the slanted corners empty on shapes and frames; huge slant clamped; template keeps shapes.
- [ ] Layer type `shape` `{shape:'rect'|'ellipse'|'line', w, h, fill:{c1,c2}, outline:{width,color}, opacity, slant}`; image layers gain `slant: 0` (degrees, -45..45). The slanted outline stays inside the box, inset at most 90% of the width. `+ Shape` button with a three-item menu.
- [ ] Commit `Add shapes and slanted edges`.

### Task 4: Fade direction and docs
- [ ] Tests: each of four directions is opaque on its own side; changing direction re-anchors the fade to that side.
- [ ] Fade gains `from: 'bottom'|'top'|'left'|'right'`; panel slider is "Reach". Update README.
- [ ] Commit `Add fade directions`.
