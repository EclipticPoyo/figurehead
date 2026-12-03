// Scene to Fabric objects, fonts and PNG export.
'use strict';
window.FH = window.FH || {};

// Fabric allows one shadow per object, so the glow is a first pass drawn with its own shadow.
FH.GlowText = class extends fabric.IText {
  // Fabric starts typing on a single click on selected text; here only a double-click does (see editor.js).
  mouseUpHandler(info) {
    if (!this.isEditing) this.selected = false;
    super.mouseUpHandler(info);
  }

  // Fabric makes text on a path only as big as the path; the letters need room around it.
  initDimensions() {
    super.initDimensions();
    if (!this.path) return;
    const pad = this.fontSize * 1.2;
    this.width = this.path.width + 2 * pad;
    this.height = this.path.height + 2 * pad;
  }

  // Bends the line into an arc of `degrees`. A pixel of slack: on a path even slightly too short, Fabric wraps a letter round to the other end.
  curve(degrees) {
    // A whole circle would start and end on the same point, which no single arc can describe.
    const t = Math.min(Math.abs(degrees), 359.9) * Math.PI / 180, up = degrees > 0, spacing = this.charSpacing;
    // The tops of smiling letters lean together; spread them by about what the inner arc loses (0.75 is a cap's height).
    if (!up) {
      this.set('charSpacing', spacing + t * 750 / [...this.text].length);
      this.initDimensions();
    }
    const length = this.measureLine(0).width + Math.max(0, this._getWidthOfCharSpacing()) + 1, r = length / t; // with the spacing after the last letter
    const x = r * Math.sin(t / 2), y = (up ? 1 : -1) * r * (1 - Math.cos(t / 2));
    const align = this.textAlign, anchor = { left: this.left, top: this.top };
    this.straight = { textAlign: align, charSpacing: spacing, ...anchor };
    this.set({ path: new fabric.Path(`M ${-x} ${y} A ${r} ${r} 0 ${t > Math.PI ? 1 : 0} ${up ? 1 : 0} ${x} ${y}`, { visible: false }), textAlign: 'center' });
    this.initDimensions();
    // Left-aligned text keeps its start where the layer is, not the edge of the padded box.
    this.nudge = this.originX === 'left' ? this.fontSize * 1.2 : 0;
    const a = this.angle * Math.PI / 180;
    this.set({ left: anchor.left - Math.cos(a) * this.nudge, top: anchor.top - Math.sin(a) * this.nudge });
    this.setCoords();
  }

  // Typing along an arc is awkward, so the line is straight until it is left.
  enterEditing(e) {
    if (this.path) {
      const { textAlign, charSpacing, left, top } = this.straight;
      this.path = null;
      this.nudge = 0;
      this.set({ textAlign, charSpacing, left, top });
      this.initDimensions();
      this.setCoords();
      this.dirty = true;
    }
    return super.enterEditing(e);
  }

  render(ctx) {
    const glow = this.glow;
    if (glow && glow.blur > 0) {
      const drop = this.shadow;
      this.shadow = new fabric.Shadow({ color: glow.color, blur: glow.blur, offsetX: 0, offsetY: 0 });
      super.render(ctx);
      this.shadow = drop;
    }
    super.render(ctx);
  }
};

// Fabric's GPU filters only cover a 4096px tile (anything beyond is cut off), so bigger pictures are scaled down first.
FH.MAX_SOURCE = 4096;
FH.fitImage = function (img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const k = Math.min(1, FH.MAX_SOURCE / Math.max(w, h));
  if (k === 1) return img;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  return c;
};

// ---- fonts ----
const loadedFonts = new Set();
FH.loadFonts = async function (scene) {
  const jobs = [];
  for (const l of scene.layers) {
    if (l.type !== 'text') continue;
    const css = `${FH.fontWeight(l.font)} 100px "${l.font}"`;
    jobs.push(document.fonts.load(css, l.text || 'A').then(faces => {
      // Fabric caches letter widths; anything measured with the fallback font must be thrown away.
      if (faces.length && !loadedFonts.has(l.font)) { loadedFonts.add(l.font); fabric.cache.clearFontCache(l.font); }
    }).catch(() => {}));
  }
  await Promise.all(jobs);
};

// ---- image sources ----
const sources = new Map();   // assetId -> Promise of a drawable no larger than MAX_SOURCE
const filtered = new Map();  // assetId + adjustments -> filtered drawable (most recent few)

function decode(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image.')); };
    img.src = url;
  });
}

// Resolves to null when the asset is missing or unreadable, so the layer behaves like an empty slot.
FH.source = function (assetId, getAsset) {
  if (!sources.has(assetId)) {
    const job = Promise.resolve(getAsset(assetId)).then(blob => blob ? decode(blob).then(FH.fitImage) : null).catch(() => null);
    sources.set(assetId, job);
    job.then(src => { if (!src) sources.delete(assetId); });
  }
  return sources.get(assetId);
};

// One-click looks for pictures.
const PRESETS = {
  none: () => [],
  bw: f => [new f.Grayscale()],
  sepia: f => [new f.Sepia()],
  warm: f => [new f.ColorMatrix({ matrix: [1.1, 0, 0, 0, 0.03, 0, 1.0, 0, 0, 0.01, 0, 0, 0.85, 0, 0, 0, 0, 0, 1, 0] })],
  cool: f => [new f.ColorMatrix({ matrix: [0.87, 0, 0, 0, 0, 0, 1.0, 0, 0, 0.01, 0, 0, 1.12, 0, 0.03, 0, 0, 0, 1, 0] })],
  faded: f => [new f.Saturation({ saturation: -0.35 }), new f.Contrast({ contrast: -0.15 }), new f.Brightness({ brightness: 0.06 })],
};

function filtersFor(a, preset) {
  const f = fabric.filters, list = (PRESETS[preset] || PRESETS.none)(f);
  if (a.brightness) list.push(new f.Brightness({ brightness: a.brightness }));
  if (a.contrast) list.push(new f.Contrast({ contrast: a.contrast }));
  if (a.saturation) list.push(new f.Saturation({ saturation: a.saturation }));
  if (a.blur) list.push(new f.Blur({ blur: a.blur }));
  if (a.tintAmount) list.push(new f.BlendColor({ color: a.tintColor, mode: 'tint', alpha: a.tintAmount }));
  return list;
}

function adjusted(assetId, src, adjust, preset) {
  const list = filtersFor(adjust, preset);
  if (!list.length) return src;
  const key = assetId + preset + JSON.stringify(adjust);
  if (!filtered.has(key)) {
    const f = new fabric.FabricImage(src);
    f.filters = list;
    f.applyFilters();
    filtered.set(key, f.getElement());
    if (filtered.size > 8) filtered.delete(filtered.keys().next().value);
  }
  return filtered.get(key);
}

// ---- layers to Fabric objects ----
const centred = l => ({ left: l.x, top: l.y, originX: 'center', originY: 'center', angle: l.angle });

FH.textProps = function (l) {
  return {
    ...centred(l), originX: l.align, fontFamily: l.font, fontWeight: FH.fontWeight(l.font), fontSize: l.size,
    charSpacing: l.size ? l.spacing / l.size * 1000 : 0, textAlign: l.align, fill: l.fill.c1,
    stroke: l.outline.width > 0 ? l.outline.color : null, strokeWidth: l.outline.width > 0 ? l.outline.width * 2 : 0,
    paintFirst: 'stroke', strokeLineJoin: 'round',
    shadow: l.shadow.on ? new fabric.Shadow({ color: l.shadow.color, blur: l.shadow.blur, offsetX: l.shadow.dx, offsetY: l.shadow.dy }) : null,
    glow: { ...l.glow },
  };
};

// A text gradient is measured in pixels of the finished text, so its angle is true whatever the shape.
function textGradient(fill, w, h) {
  const stops = FH.stopsOf(fill);
  if (!stops) return fill.c1;
  const colorStops = stops.map(s => ({ offset: s.at, color: s.color }));
  if (fill.type === 'radial') {
    return new fabric.Gradient({ type: 'radial', gradientUnits: 'pixels', coords: { x1: w / 2, y1: h / 2, r1: 0, x2: w / 2, y2: h / 2, r2: Math.hypot(w, h) / 2 }, colorStops });
  }
  const g = FH.gradientLine(w, h, fill.angle);
  return new fabric.Gradient({ type: 'linear', gradientUnits: 'pixels', coords: { x1: g.x1 + w / 2, y1: g.y1 + h / 2, x2: g.x2 + w / 2, y2: g.y2 + h / 2 }, colorStops });
}

const FADE_COORDS = {
  bottom: { x1: 0, y1: 1, x2: 0, y2: 0 }, top: { x1: 0, y1: 0, x2: 0, y2: 1 },
  left: { x1: 0, y1: 0, x2: 1, y2: 0 }, right: { x1: 1, y1: 0, x2: 0, y2: 0 },
};
function fadeObject(l) {
  const n = parseInt(l.color.slice(1), 16), rgb = `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`;
  return new fabric.Rect({
    ...centred(l), width: l.w, height: l.h, strokeWidth: 0,
    fill: new fabric.Gradient({ type: 'linear', gradientUnits: 'percentage', coords: FADE_COORDS[l.from] || FADE_COORDS.bottom, colorStops: [{ offset: 0, color: `rgba(${rgb},${l.opacity})` }, { offset: 1, color: `rgba(${rgb},0)` }] }),
  });
}

// An image slot with nothing in it: shown while editing, left out of exports.
FH.SlotRect = class extends fabric.Rect {
  _render(ctx) {
    FH.picturePath(ctx, this.width, this.height, this);
    this._renderPaintInOrder(ctx);
    if (!this.labelled) return;
    // High up in the middle, clear of titles laid over the slot. A strip has no room there, so it uses the corner.
    const size = Math.max(10, Math.min(this.width, this.height) * 0.06), strip = this.width > this.height * 3;
    ctx.fillStyle = '#c9c9d6';
    ctx.font = `${size}px sans-serif`; ctx.textAlign = strip ? 'left' : 'center'; ctx.textBaseline = strip ? 'top' : 'middle';
    ctx.fillText('Drop an image or click', strip ? size * 0.7 - this.width / 2 : 0, strip ? size * 0.7 - this.height / 2 : -this.height / 4, this.width * 0.9);
  }
};

function slotObject(l, labelled) {
  const line = Math.max(1, Math.min(l.w, l.h) * 0.006);
  return new FH.SlotRect({ labelled, slant: l.slant, crop: l.crop, objectCaching: false, ...centred(l), width: l.w - line, height: l.h - line, strokeWidth: line, stroke: '#8a8a9c', strokeDashArray: [line * 5, line * 4], fill: 'rgba(255,255,255,0.06)' });
}

// The picture always covers its frame; px and py say which part of the overflow shows.
FH.coverRect = function (iw, ih, fw, fh, zoom, px, py) {
  const scale = Math.max(fw / iw, fh / ih) * Math.max(1, zoom);
  const sw = fw / scale, sh = fh / scale;
  return { sx: (iw - sw) * px, sy: (ih - sh) * py, sw, sh, scale };
};

// A box whose left and right edges lean by `slant` degrees. It stays inside w×h.
FH.slantPath = function (ctx, w, h, slant) {
  const d = Math.min(Math.abs(Math.tan((slant || 0) * Math.PI / 180)) * h, w * 0.9);
  const top = slant > 0 ? d : 0, bottom = slant > 0 ? 0 : d;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + top, -h / 2);
  ctx.lineTo(w / 2 - bottom, -h / 2);
  ctx.lineTo(w / 2 - top, h / 2);
  ctx.lineTo(-w / 2 + bottom, h / 2);
  ctx.closePath();
};

const ellipsePath = (ctx, w, h) => { ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); };

// The outline of a picture's frame: an ellipse filling it, or a box that may be slanted.
FH.picturePath = function (ctx, w, h, { crop, slant }) {
  if (crop === 'ellipse') ellipsePath(ctx, w, h);
  else FH.slantPath(ctx, w, h, slant);
};

// Rectangles, ellipses and lines. Drawn at their current size, so slant and outline don't stretch mid-drag.
FH.Shape = class extends fabric.Rect {
  _render(ctx) {
    const l = this.layer, kx = Math.abs(this.scaleX) || 1, ky = Math.abs(this.scaleY) || 1;
    const w = this.width * kx, h = this.height * ky;
    ctx.save();
    ctx.scale(1 / kx, 1 / ky);
    if (l.shape === 'ellipse') ellipsePath(ctx, w, h);
    else FH.slantPath(ctx, w, h, l.slant);
    let fill = l.fill.c1;
    const stops = FH.stopsOf(l.fill);
    if (stops) {
      const g = FH.gradientLine(w, h, l.fill.angle);
      fill = l.fill.type === 'radial' ? ctx.createRadialGradient(0, 0, 0, 0, 0, Math.hypot(w, h) / 2) : ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
      for (const s of stops) fill.addColorStop(Math.min(1, Math.max(0, s.at)), s.color);
    }
    ctx.fillStyle = fill;
    ctx.fill();
    if (l.outline.width > 0) {
      ctx.clip(); // the outline sits inside the shape, so the box stays its true size
      ctx.lineWidth = l.outline.width * 2; ctx.strokeStyle = l.outline.color; ctx.stroke();
    }
    ctx.restore();
  }
};

// A frame that crops its picture while being drawn, so resizing it never stretches the picture, even mid-drag.
FH.Frame = class extends fabric.Rect {
  _render(ctx) {
    const el = this.picture, kx = Math.abs(this.scaleX) || 1, ky = Math.abs(this.scaleY) || 1;
    const w = this.width * kx, h = this.height * ky;
    const r = FH.coverRect(el.naturalWidth || el.width, el.naturalHeight || el.height, w, h, this.zoom, this.px, this.py);
    ctx.save();
    ctx.scale(1 / kx, 1 / ky);
    if (this.crop === 'ellipse' || this.slant) { FH.picturePath(ctx, w, h, this); ctx.clip(); }
    ctx.drawImage(el, r.sx, r.sy, r.sw, r.sh, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
};

function imageObject(l, el) {
  return new FH.Frame({ ...centred(l), width: l.w, height: l.h, strokeWidth: 0, picture: el, zoom: l.zoom, px: l.px, py: l.py, slant: l.slant, crop: l.crop, objectCaching: false });
}

FH.makeObject = async function (layer, getAsset, forExport, labels = true, width = 0, height = 0) {
  let obj;
  if (layer.type === 'text') {
    obj = new FH.GlowText(layer.text, FH.textProps(layer));
    if (FH.curveOf(layer)) obj.curve(FH.curveOf(layer));
    obj.set('fill', textGradient(layer.fill, obj.width, obj.height));
    // A set's title too long for its cover shrinks. The model keeps the shared size.
    obj.fitScale = layer.fit ? Math.min(1, FH.sets.room(layer, width, height) / (obj.path ? obj.path.width + obj.fontSize : obj.width)) : 1;
    if (obj.fitScale < 1) { obj.set({ scaleX: obj.fitScale, scaleY: obj.fitScale }); obj.setCoords(); }
  }
  else if (layer.type === 'fade') obj = fadeObject(layer);
  else if (layer.type === 'shape') obj = new FH.Shape({ ...centred(layer), width: layer.w, height: layer.h, strokeWidth: 0, opacity: layer.opacity, layer: structuredClone(layer), objectCaching: false });
  else {
    const src = layer.assetId ? await FH.source(layer.assetId, getAsset) : null;
    if (src) obj = imageObject(layer, adjusted(layer.assetId, src, layer.adjust, layer.filter));
    else if (forExport) return null;
    else obj = slotObject(layer, labels);
  }
  // An empty slot is always shown and never picked up; clicks on it are handled by the editor.
  const slot = FH.isSlot(layer);
  obj.set({ visible: slot || !layer.hidden, selectable: !slot && !layer.locked, evented: !slot && !layer.locked && !layer.hidden });
  obj.set('globalCompositeOperation', !layer.blend || layer.blend === 'normal' ? 'source-over' : layer.blend);
  obj.layerId = layer.id;
  return obj;
};

// The one renderer: the on-screen editor, thumbnails and the PNG export all come through here.
const latest = new WeakMap();
FH.render = async function (canvas, scene, width, height, getAsset, { forExport = false, labels = true } = {}) {
  const ticket = (latest.get(canvas) || 0) + 1;
  latest.set(canvas, ticket);
  FH.upgradeScene(scene);
  await FH.loadFonts(scene);
  const objects = await Promise.all(scene.layers.map(l => FH.makeObject(l, getAsset, forExport, labels, width, height)));
  if (latest.get(canvas) !== ticket || canvas.disposed) return false; // a newer render has started
  if (canvas.discardActiveObject) canvas.discardActiveObject(); // a multi-selection must let go of its objects first
  canvas.remove(...canvas.getObjects());
  canvas.backgroundColor = scene.background;
  const present = objects.filter(Boolean);
  if (present.length) canvas.add(...present);
  canvas.renderAll();
  return true;
};

FH.FORMATS = { png: { ext: '.png', mime: 'image/png' }, jpg: { ext: '.jpg', mime: 'image/jpeg' }, webp: { ext: '.webp', mime: 'image/webp' } };
const FORMAT_KEY = 'figurehead-format';
// The format chosen last, shared by every Export button.
FH.format = () => {
  let f = null;
  try { f = localStorage.getItem(FORMAT_KEY); } catch (e) { /* storage blocked */ }
  return Object.hasOwn(FH.FORMATS, f) ? f : 'png';
};
FH.setFormat = f => { try { localStorage.setItem(FORMAT_KEY, f); } catch (e) { /* storage blocked */ } };
FH.formatSelect = function (select = document.createElement('select')) {
  select.className = 'format';
  select.title = select.ariaLabel = 'File format';
  select.replaceChildren(...Object.keys(FH.FORMATS).map(f => new Option(f.toUpperCase(), f)));
  select.value = FH.format();
  select.onchange = () => {
    FH.setFormat(select.value);
    for (const other of document.querySelectorAll('select.format')) other.value = select.value;
  };
  return select;
};

FH.exportPng = (artwork, getAsset) => FH.exportImage(artwork, getAsset, 'png');
FH.exportImage = async function (artwork, getAsset, format = 'png') {
  const { width, height } = artwork;
  const canvas = new fabric.StaticCanvas(document.createElement('canvas'), { width, height, enableRetinaScaling: false, renderOnAddRemove: false });
  try {
    await FH.render(canvas, artwork.scene, width, height, getAsset, { forExport: true });
    const out = canvas.toCanvasElement(1);
    return await new Promise((res, rej) => out.toBlob(b => b ? res(b) : rej(new Error('Could not create the image.')), FH.FORMATS[format].mime, 0.92));
  } finally {
    await canvas.dispose();
  }
};

// A small PNG of the artwork in its own shape.
FH.thumbnail = async function (artwork, getAsset, side = 360) {
  const k = Math.min(1, side / Math.max(artwork.width, artwork.height));
  const width = Math.max(1, Math.round(artwork.width * k)), height = Math.max(1, Math.round(artwork.height * k));
  const canvas = new fabric.StaticCanvas(document.createElement('canvas'), { width, height, enableRetinaScaling: false, renderOnAddRemove: false });
  try {
    canvas.setZoom(k);
    await FH.render(canvas, artwork.scene, artwork.width, artwork.height, getAsset, { labels: false });
    const out = canvas.toCanvasElement(1);
    return await new Promise((res, rej) => out.toBlob(b => b ? res(b) : rej(new Error('Could not create the thumbnail.')), 'image/png'));
  } finally {
    await canvas.dispose();
  }
};
