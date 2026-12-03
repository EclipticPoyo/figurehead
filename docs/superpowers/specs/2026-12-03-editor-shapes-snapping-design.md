# Editor: snapping, shapes, rotation, fade direction, slant

Approved by the owner on 2026-12-03. Adds to the editor design; brings shapes and rotation forward from "later".

## Why
Better templates need these building blocks, and placing things should feel good.

## Snapping
- Targets: artwork edges and centre, an even margin inside the edges, edges and centres of other visible items.
- Margin: 70 px on a cover, scaled by the artwork's shorter side.
- Works while moving, resizing and cropping. A guide line shows what was matched.
- Pull is measured on screen (12 px when moving feels as before; builder may tune), and releases once dragged past.
- Hold Alt to place freely. Rotated items snap by their outer box.
- Not now: equal-spacing hints.

## New tools
- + Shape: rectangle, ellipse, line; solid or two-colour fill, outline, opacity.
- Rotation: handle on every item, snaps to every 45°, angle slider.
- Fade direction: from bottom (as now), top, left, right.
- Slant: one slider tilting the left and right edges of rectangles and picture frames; the picture stays level.
- Not now: stars, polygons, freehand, curved text.

## Constraints
Existing saved artwork and backups keep working. Same file:// and no-build rules.

## Approaches
Slanted splits: (1) a slant setting on shapes and frames, chosen: clean edges, picture level; (2) rotating a big rectangle: no extra work but fiddly to adjust.

## Afterwards
A new set of templates for the owner to react to.
