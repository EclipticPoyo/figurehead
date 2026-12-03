// The scene model: plain data that saving, undo, templates and backups are built on.
'use strict';
window.FH = window.FH || {};

FH.TYPES = { cover: { w: 1920, h: 1080 }, poster: { w: 1000, h: 1500 }, banner: { w: 1000, h: 185 }, square: { w: 1000, h: 1000 }, thumbnail: { w: 1280, h: 720 }, custom: { w: 1920, h: 1080 } };
FH.MIN_SIDE = 16;
FH.MAX_SIDE = 8000;
// Listed by group, in the order the font menu shows them.
FH.FONTS = Object.entries({
  'Display and sans': [
    { name: 'Anton', w: 400 }, { name: 'Bebas Neue', w: 400 }, { name: 'Oswald', w: 600 }, { name: 'League Gothic', w: 400 },
    { name: 'Archivo Black', w: 400 }, { name: 'Montserrat', w: 800 }, { name: 'Poppins', w: 700 }, { name: 'Russo One', w: 400 },
    { name: 'Inter', w: 600 },
  ],
  'Serif': [
    { name: 'Playfair Display', w: 800 }, { name: 'Cinzel', w: 700 }, { name: 'DM Serif Display', w: 400 }, { name: 'Abril Fatface', w: 400 },
    { name: 'Cormorant Garamond', w: 700 }, { name: 'Yeseva One', w: 400 }, { name: 'Cinzel Decorative', w: 700 }, { name: 'Fraunces', w: 800 },
  ],
  'Avant-garde': [
    { name: 'Syne', w: 800 }, { name: 'Unbounded', w: 700 }, { name: 'Italiana', w: 400 }, { name: 'Poiret One', w: 400 },
    { name: 'Big Shoulders Display', w: 800 }, { name: 'Major Mono Display', w: 400 },
  ],
  'Stylised': [
    { name: 'Monoton', w: 400 }, { name: 'Limelight', w: 400 }, { name: 'Bungee', w: 400 }, { name: 'Righteous', w: 400 },
    { name: 'Orbitron', w: 800 }, { name: 'Pirata One', w: 400 }, { name: 'Rye', w: 400 }, { name: 'Creepster', w: 400 },
    { name: 'Permanent Marker', w: 400 },
  ],
}).flatMap(([group, fonts]) => fonts.map(f => ({ ...f, group })));
FH.fontWeight = name => (FH.FONTS.find(f => f.name === name) || { w: 400 }).w;
// The curve a text layer is drawn with: only a single line of two or more letters bends.
FH.curveOf = l => (!l.text || l.text.includes('\n') || [...l.text].length < 2 ? 0 : Math.min(360, Math.max(-360, l.curve || 0)));
// A picture slot with nothing in it is a place to drop a picture, not yet a layer.
FH.isSlot = l => l.type === 'image' && !l.assetId;
FH.newId = () => crypto.randomUUID();

// angle: 0 runs left to right, 90 top to bottom.
const gradientFill = c1 => ({ c1, c2: null, angle: 90, type: 'linear', stops: [] });

// Fresh defaults each call, so layers never share nested objects.
const DEFAULTS = {
  text: () => ({
    text: 'New text', font: 'Anton', size: 160, spacing: 0, align: 'center', // 'left': x is the left edge, so typing grows rightwards
    fill: gradientFill('#ffffff'),
    outline: { width: 0, color: '#000000' },
    shadow: { on: false, blur: 12, dx: 0, dy: 6, color: '#000000' },
    glow: { blur: 0, color: '#7c6cff' },
    blend: 'normal', // how it mixes with what is below
    curve: 0, // degrees of arc the line covers: positive arches, negative smiles
  }),
  image: () => ({
    assetId: null, w: 800, h: 450, zoom: 1, px: 0.5, py: 0.5,
    adjust: { brightness: 0, contrast: 0, saturation: 0, blur: 0, tintColor: '#7c6cff', tintAmount: 0 },
    slant: 0, // degrees the left and right edges lean
    crop: 'rect', // 'rect' | 'ellipse', which ignores the slant
    filter: 'none', // a one-click look, applied before the sliders
    blend: 'normal',
  }),
  shape: () => ({
    shape: 'rect', // 'rect' | 'ellipse' | 'line'
    w: 600, h: 300, fill: gradientFill('#7c6cff'), outline: { width: 0, color: '#ffffff' }, opacity: 1, slant: 0, blend: 'normal',
  }),
  fade: () => ({ w: 1920, h: 700, color: '#000000', opacity: 0.85, from: 'bottom', blend: 'normal' }), // from: the opaque side
};
const NAMES = { text: 'Text', image: 'Image', fade: 'Fade', shape: 'Shape' };
const base = type => ({ id: FH.newId(), type, name: NAMES[type], x: 0, y: 0, angle: 0, hidden: false, locked: false });
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// Copies `patch` over `target`, going one level into nested groups such as `fill` or `adjust`.
FH.merge = function (target, patch) {
  const out = { ...target };
  for (const [k, v] of Object.entries(patch || {})) out[k] = isObject(v) && isObject(out[k]) ? { ...out[k], ...v } : v;
  return out;
};

// Where a fade sits: against its side, spanning the artwork, reaching `reach` pixels in.
FH.fadeBox = function (from, reach, W, H) {
  if (from === 'left' || from === 'right') return { x: from === 'left' ? reach / 2 : W - reach / 2, y: H / 2, w: reach, h: H };
  return { x: W / 2, y: from === 'top' ? reach / 2 : H - reach / 2, w: W, h: reach };
};

// The colour stops of a fill, or null when it is a solid colour.
FH.stopsOf = fill => !fill.c2 ? null : fill.stops.length >= 2 ? fill.stops : [{ at: 0, color: fill.c1 }, { at: 1, color: fill.c2 }];

// Ends of a gradient line across a w×h box, relative to its centre. Same geometry as CSS.
FH.gradientLine = function (w, h, angle) {
  const r = angle * Math.PI / 180, x = Math.cos(r), y = Math.sin(r);
  const half = (Math.abs(w * x) + Math.abs(h * y)) / 2;
  return { x1: -x * half, y1: -y * half, x2: x * half, y2: y * half };
};

FH.newLayer = (type, overrides) => FH.merge({ ...base(type), ...DEFAULTS[type]() }, overrides);

FH.newArtwork = function (type, size) {
  const clamp = (v, fallback) => Math.min(FH.MAX_SIDE, Math.max(FH.MIN_SIDE, Math.round(+v) || fallback));
  const t = FH.TYPES[type];
  const custom = type === 'custom' && size;
  return {
    v: 1, id: FH.newId(), name: 'Untitled ' + type, type,
    width: custom ? clamp(size.w, t.w) : t.w, height: custom ? clamp(size.h, t.h) : t.h,
    scene: { background: '#16161c', layers: [] }, updated: Date.now(), thumb: null,
  };
};

// Scenes saved before a field existed get its default. Changes the scene in place; ids and set values stay.
FH.upgradeScene = function (scene) {
  if (!isObject(scene) || !Array.isArray(scene.layers)) return scene;
  for (const l of scene.layers) {
    if (!isObject(l) || !Object.hasOwn(DEFAULTS, l.type)) continue;
    const shape = { angle: 0, ...DEFAULTS[l.type]() };
    for (const [k, v] of Object.entries(shape)) {
      if (l[k] === undefined) l[k] = v;
      else if (isObject(v) && isObject(l[k])) for (const [key, value] of Object.entries(v)) if (l[k][key] === undefined) l[k][key] = value;
    }
  }
  return scene;
};

const NULLABLE = { c2: true, assetId: true };
// Every field in `shape` must be present in `x` with the same kind of value.
function matches(x, shape) {
  return Object.entries(shape).every(([k, v]) => {
    const got = x[k];
    if (NULLABLE[k]) return got === null || typeof got === 'string';
    if (Array.isArray(v)) return Array.isArray(got) && got.length <= 5 && got.every(s => isObject(s) && Number.isFinite(s.at) && typeof s.color === 'string');
    if (isObject(v)) return isObject(got) && matches(got, v);
    if (typeof v === 'number') return Number.isFinite(got);
    return typeof got === typeof v;
  });
}

FH.validScene = function (scene) {
  if (!isObject(scene) || typeof scene.background !== 'string' || !Array.isArray(scene.layers)) return false;
  return scene.layers.every(l => isObject(l) && Object.hasOwn(DEFAULTS, l.type) && matches(l, { ...base(l.type), ...DEFAULTS[l.type]() }));
};
