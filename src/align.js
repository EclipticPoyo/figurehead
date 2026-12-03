// Where selected items go when aligned or spread out. Boxes are in artwork pixels.
'use strict';

FH.align = (function () {
  const X = { left: 0, centre: 0.5, right: 1 }, Y = { top: 0, middle: 0.5, bottom: 1 };

  // One box lines up with the artwork, several with the box around them all.
  function moves(boxes, how, art) {
    const out = new Map();
    const spread = { across: ['left', 'width', 'dx'], down: ['top', 'height', 'dy'] }[how];
    if (spread) {
      if (boxes.length < 3) return out;
      const [at, size, d] = spread;
      const order = [...boxes].sort((a, b) => a[at] + a[size] / 2 - (b[at] + b[size] / 2));
      const first = order[0], last = order[order.length - 1];
      const gap = (last[at] + last[size] - first[at] - order.reduce((n, b) => n + b[size], 0)) / (order.length - 1);
      let next = first[at];
      for (const b of order) {
        // The two outer items stay exactly where they are.
        out.set(b.id, { dx: 0, dy: 0, [d]: b === first || b === last ? 0 : next - b[at] });
        next += b[size] + gap;
      }
      return out;
    }
    if (!boxes.length) return out;
    const across = how in X, f = across ? X[how] : Y[how];
    const at = across ? 'left' : 'top', size = across ? 'width' : 'height';
    const low = boxes.length === 1 ? 0 : Math.min(...boxes.map(b => b[at]));
    const high = boxes.length === 1 ? art[size] : Math.max(...boxes.map(b => b[at] + b[size]));
    for (const b of boxes) {
      const d = low + (high - low - b[size]) * f - b[at];
      out.set(b.id, { dx: across ? d : 0, dy: across ? 0 : d });
    }
    return out;
  }

  return { moves };
})();
