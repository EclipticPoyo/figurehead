// Snap maths: which line an edge or centre should land on. Plain numbers in artwork pixels.
'use strict';
window.FH = window.FH || {};

FH.snap = {
  // 70px on a cover (Style A's title inset), scaled by the shorter side.
  margin: (w, h) => Math.round(70 * Math.min(w, h) / 1080),

  // boxes: [{ left, top, width, height }] of the other visible items.
  targets(w, h, boxes) {
    const m = FH.snap.margin(w, h);
    const x = [0, m, w / 2, w - m, w], y = [0, m, h / 2, h - m, h];
    for (const b of boxes) {
      x.push(b.left, b.left + b.width / 2, b.left + b.width);
      y.push(b.top, b.top + b.height / 2, b.top + b.height);
    }
    return { x, y };
  },

  // The smallest move that puts one of `points` on one of `targets`, or null.
  axis(points, targets, threshold) {
    let best = null;
    for (const p of points) {
      for (const line of targets) {
        const delta = line - p;
        if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, line };
      }
    }
    return best;
  },
};
