# Curved text: design

## Intent

Let a title arch or smile, which the editor can't do today.

## Behaviour

- A **Curve** slider under Spacing in the text settings. Middle (0) is straight; right arches, left smiles.
- The number is the angle of the arc the line covers, from -360 to 360 (a full circle; the owner asked for this after trying the half circle). Rotating the layer chooses where a circle starts.
- Outline, shadow, glow, gradient and spacing keep working. The screen, thumbnails, exports, sets and sent covers all match.
- While typing, the text is straight; it curves again when typing ends.
- Text with more than one line stays straight, and the slider is not offered for it.
- Existing artwork, templates and backups load unchanged (default 0).
- In a set, the curve is part of the shared design, and a long curved title still shrinks to fit.

## Not included

A separate circle-size control for badges, and a drag handle on the canvas.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. A Curve slider** | Simple; covers arches and smiles only | **Chosen by the owner** |
| B. Circle text (radius and start point) | More flexible, more controls | Rejected for now |
| C. A drag handle on the canvas | Direct, but the most work; sets the same number as A | Can be added later |
