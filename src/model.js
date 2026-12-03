// The scene model: plain data that saving, undo, templates and backups are built on.
'use strict';
window.FH = window.FH || {};

FH.TYPES = { cover: { w: 1920, h: 1080 }, poster: { w: 1000, h: 1500 }, banner: { w: 1000, h: 185 }, custom: { w: 1920, h: 1080 } };
FH.MIN_SIDE = 16;
FH.MAX_SIDE = 8000;
FH.FONTS = [
  { name: 'Anton', w: 400 }, { name: 'Bebas Neue', w: 400 }, { name: 'Oswald', w: 600 }, { name: 'League Gothic', w: 400 },
  { name: 'Archivo Black', w: 400 }, { name: 'Montserrat', w: 800 }, { name: 'Poppins', w: 700 },
  { name: 'Playfair Display', w: 800 }, { name: 'Cinzel', w: 700 }, { name: 'Russo One', w: 400 }, { name: 'Inter', w: 600 },
];
FH.fontWeight = name => (FH.FONTS.find(f => f.name === name) || { w: 400 }).w;
FH.newId = () => crypto.randomUUID();

// Fresh defaults each call, so layers never share nested objects.
const DEFAULTS = {
  text: () => ({
    text: 'New text', font: 'Anton', size: 160, spacing: 0, align: 'center', // 'left': x is the left edge, so typing grows rightwards
    fill: { c1: '#ffffff', c2: null },
    outline: { width: 0, color: '#000000' },
    shadow: { on: false, blur: 12, dx: 0, dy: 6, color: '#000000' },
    glow: { blur: 0, color: '#7c6cff' },
  }),
  image: () => ({
    assetId: null, w: 800, h: 450, zoom: 1, px: 0.5, py: 0.5,
    adjust: { brightness: 0, contrast: 0, saturation: 0, blur: 0, tintColor: '#7c6cff', tintAmount: 0 },
    slant: 0, // degrees the left and right edges lean
  }),
  shape: () => ({
    shape: 'rect', // 'rect' | 'ellipse' | 'line'
    w: 600, h: 300, fill: { c1: '#7c6cff', c2: null }, outline: { width: 0, color: '#ffffff' }, opacity: 1, slant: 0,
  }),
  fade: () => ({ w: 1920, h: 700, color: '#000000', opacity: 0.85, from: 'bottom' }), // from: the opaque side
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
    for (const [k, v] of Object.entries(shape)) if (l[k] === undefined) l[k] = v;
  }
  return scene;
};

const NULLABLE = { c2: true, assetId: true };
// Every field in `shape` must be present in `x` with the same kind of value.
function matches(x, shape) {
  return Object.entries(shape).every(([k, v]) => {
    const got = x[k];
    if (NULLABLE[k]) return got === null || typeof got === 'string';
    if (isObject(v)) return isObject(got) && matches(got, v);
    if (typeof v === 'number') return Number.isFinite(got);
    return typeof got === typeof v;
  });
}

FH.validScene = function (scene) {
  if (!isObject(scene) || typeof scene.background !== 'string' || !Array.isArray(scene.layers)) return false;
  return scene.layers.every(l => isObject(l) && Object.hasOwn(DEFAULTS, l.type) && matches(l, { ...base(l.type), ...DEFAULTS[l.type]() }));
};
