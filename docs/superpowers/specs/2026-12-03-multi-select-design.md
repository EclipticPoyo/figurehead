# Selecting several things: design (approved)

- Drag from empty space or the margin to draw a box; anything it touches is selected. Locked and hidden layers are skipped.
- A full-width or full-height picture or fade is a background: dragging on it draws the box, clicking it selects it, and the box leaves it out.
- Shift-click adds or removes (artwork or layer list); Ctrl+A selects everything unlocked.
- A selection moves (with snapping), rotates, nudges, duplicates and deletes together, each one undo step.
- Corner handles only, keeping proportions. Text size, spacing, outline, shadow and glow scale with it.
- The right panel shows the count, Duplicate and Delete. Editing styles across a selection is later.

Approach: Fabric's ActiveSelection for the box and handles; our own code for the marquee and shift-click. Writing our own handles was rejected as more work and likelier to feel janky.
