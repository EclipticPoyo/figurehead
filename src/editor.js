// Selection, direct manipulation, the layer list and undo. The scene model is the truth; Fabric only draws it.
'use strict';

// A gradient for text to sit on: full width, anchored to the bottom, under the text.
FH.addFade = function () {
  const { width, height, scene } = FH.editor.artwork();
  const h = Math.round(height * 0.65);
  const layer = FH.newLayer('fade', { x: width / 2, y: height - h / 2, w: width, h });
  const firstText = scene.layers.findIndex(l => l.type === 'text');
  FH.editor.add(layer, firstText < 0 ? scene.layers.length : firstText);
  return layer;
};

// A new shape in the middle of the artwork, sized to suit it.
FH.addShape = function (kind) {
  const { width: W, height: H } = FH.editor.artwork();
  const side = Math.round(Math.min(W, H) * 0.35);
  const size = {
    rect: { w: Math.round(W * 0.4), h: Math.round(H * 0.2) },
    ellipse: { w: side, h: side },
    line: { w: Math.round(W * 0.4), h: Math.max(4, Math.round(H * 0.008)) },
  }[kind];
  const name = { rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line' }[kind];
  const layer = FH.newLayer('shape', { shape: kind, name, x: W / 2, y: H / 2, ...size, ...(kind === 'line' ? { fill: { c1: '#ffffff' } } : {}) });
  FH.editor.add(layer);
  return layer;
};

FH.editor = (function () {
  const SNAP_PX = 8, HISTORY = 100, PADDING = 48; // room round the artwork to start a box in
  let els = null, canvas = null, artwork = null, getAsset = null;
  let picks = [], menu = null; // picks = ids of the selected layers
  let undoStack = [], redoStack = [], pending = null; // pending = scene as it was before an uncommitted change
  let rendering = Promise.resolve(), queued = false, guides = { x: [], y: [] };
  let panId = null, panStart = null;
  const changeFns = [], selectFns = [], historyFns = [], assetFns = [], pickFns = [], messageFns = [];

  const layers = () => artwork.scene.layers;
  const find = id => layers().find(l => l.id === id) || null;
  const objectFor = id => canvas.getObjects().find(o => o.layerId === id);
  const emit = (fns, arg) => fns.forEach(fn => fn(arg));
  const only = () => (picks.length === 1 ? find(picks[0]) : null);
  // The panel is told of one layer, or of the list when there are several.
  const announce = () => emit(selectFns, picks.length > 1 ? picks.map(find) : only());
  // Layers that have gone are dropped; among several, so are ones that can't be moved.
  function prune() {
    picks = picks.filter(id => find(id) && !FH.isSlot(find(id)));
    if (picks.length > 1) picks = picks.filter(id => { const l = find(id); return !l.locked && !l.hidden; });
  }

  // ---- history ----
  const snapshot = () => JSON.stringify(artwork.scene);
  function commit() {
    if (pending !== null && pending !== snapshot()) {
      undoStack.push(pending);
      if (undoStack.length > HISTORY) undoStack.shift();
      redoStack = [];
    }
    pending = null;
    emit(historyFns);
  }

  // Every model change goes through here. record:false holds the undo step open (sliders, typing).
  function change(mutate, { record = true, render = true, panel = true } = {}) {
    if (pending === null) pending = snapshot();
    mutate();
    if (record) commit();
    prune();
    if (render) draw();
    list();
    if (panel) announce();
    emit(changeFns);
  }

  function travel(from, to) {
    commit();
    if (!from.length) return;
    to.push(snapshot());
    artwork.scene = JSON.parse(from.pop());
    prune();
    draw(); list(); announce(); emit(changeFns); emit(historyFns);
  }

  // ---- drawing ----
  function draw() {
    if (queued) return rendering;
    queued = true;
    rendering = rendering.then(async () => {
      queued = false;
      if (!artwork) return;
      const active = canvas.getActiveObject();
      if (active && active.isEditing) return; // re-creating the object would end the typing
      await FH.render(canvas, artwork.scene, artwork.width, artwork.height, getAsset);
      if (!artwork) return;
      applySelection();
      if (!dragged) list(); // thumbnails again, now that fonts and pictures have loaded
    }).catch(e => console.error(e));
    return rendering;
  }

  const style = o => o.set({ borderColor: '#ffffff', cornerColor: '#ffffff', cornerStrokeColor: '#6e56cf', transparentCorners: false, cornerSize: 11, lockScalingFlip: true, lockSkewingX: true, lockSkewingY: true, snapAngle: 45, snapThreshold: 5 });

  function applySelection() {
    canvas.discardActiveObject();
    for (const o of canvas.getObjects()) {
      const l = find(o.layerId);
      style(o);
      if (l && l.type === 'text') o.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false });
      // A line changes length by its ends; thickness is a setting.
      if (l && l.shape === 'line') o.setControlsVisibility({ mt: false, mb: false, tl: false, tr: false, bl: false, br: false });
      const panning = o.layerId === panId;
      o.set({ lockMovementX: panning, lockMovementY: panning, hasControls: !panning, borderColor: panning ? '#ff5fa2' : '#ffffff', hoverCursor: panning ? 'grab' : null });
    }
    const objects = picks.map(objectFor).filter(o => o && o.selectable && o.visible);
    // Several keep their proportions: stretching would distort text and turned items.
    canvas.uniScaleKey = objects.length > 1 ? null : 'shiftKey';
    if (objects.length === 1) canvas.setActiveObject(objects[0]);
    else if (objects.length) {
      const group = new fabric.ActiveSelection(objects, { canvas });
      style(group);
      group.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false });
      canvas.setActiveObject(group);
    }
    canvas.requestRenderAll();
  }

  function fit() {
    if (!artwork) return;
    const w = els.stage.clientWidth - PADDING, h = els.stage.clientHeight - PADDING;
    if (w <= 0 || h <= 0) return;
    const k = Math.min(w / artwork.width, h / artwork.height);
    canvas.setDimensions({ width: Math.floor(artwork.width * k), height: Math.floor(artwork.height * k) });
    canvas.setZoom(k);
    canvas.requestRenderAll();
  }

  // ---- selection and layer operations ----
  function selectMany(ids) {
    let next = [...new Set(ids)].filter(id => find(id) && !FH.isSlot(find(id)));
    if (next.length > 1) next = next.filter(id => { const l = find(id); return !l.locked && !l.hidden; });
    if (next.length === picks.length && next.every(id => picks.includes(id))) return;
    commit();
    panId = null;
    picks = next;
    applySelection(); list(); announce();
  }
  const select = id => selectMany(id ? [id] : []);
  const toggle = id => selectMany(picks.includes(id) ? picks.filter(p => p !== id) : [...picks, id]);

  function add(layer, index = layers().length) {
    change(() => { layers().splice(index, 0, layer); picks = FH.isSlot(layer) ? [] : [layer.id]; });
  }
  function update(id, patch, opts = {}) {
    const i = layers().findIndex(l => l.id === id);
    if (i < 0) return;
    change(() => { layers()[i] = FH.merge(layers()[i], patch); }, opts);
  }
  function removeMany(ids) {
    if (!ids.some(find)) return;
    change(() => { artwork.scene.layers = layers().filter(l => !ids.includes(l.id)); });
  }
  const remove = id => removeMany([id]);
  function reorder(id, toIndex) {
    const from = layers().findIndex(l => l.id === id);
    if (from < 0) return;
    change(() => {
      const [l] = layers().splice(from, 1);
      layers().splice(Math.max(0, Math.min(layers().length, toIndex)), 0, l);
    });
  }
  // Each copy sits just above its original; the copies become the selection.
  function duplicateMany(ids) {
    const originals = layers().filter(l => ids.includes(l.id));
    if (!originals.length) return;
    change(() => {
      picks = originals.map(l => {
        const copy = { ...structuredClone(l), id: FH.newId(), x: l.x + 24, y: l.y + 24, locked: false };
        layers().splice(layers().indexOf(l) + 1, 0, copy);
        return copy.id;
      });
    });
  }
  const duplicate = id => duplicateMany([id]);
  // To the front or back together, keeping their order among themselves.
  function stack(ids, front) {
    change(() => {
      const moved = layers().filter(l => ids.includes(l.id)), rest = layers().filter(l => !ids.includes(l.id));
      artwork.scene.layers = front ? [...rest, ...moved] : [...moved, ...rest];
    });
  }

  // ---- images ----
  async function addImage(file, slotId) {
    if (!file || !file.type.startsWith('image/')) throw new Error('That file is not an image.');
    const url = URL.createObjectURL(file), img = new Image();
    try {
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not read that image.')); img.src = url; });
    } finally { URL.revokeObjectURL(url); }
    const target = artwork;
    const asset = { id: FH.newId(), blob: file };
    for (const fn of assetFns) await fn(asset);
    if (artwork !== target) return; // another artwork was opened while the picture loaded
    const picture = { assetId: asset.id, name: file.name || 'Image', zoom: 1, px: 0.5, py: 0.5 };
    // With no slot named, the first empty one takes the picture.
    const slot = slotId ? find(slotId) : layers().find(FH.isSlot);
    if (slot && slot.type === 'image') { update(slot.id, picture); picks = []; select(slot.id); return; }
    const { width: W, height: H } = artwork;
    const first = !layers().some(l => l.type === 'image');
    const k = Math.min(W * 0.6 / img.naturalWidth, H * 0.6 / img.naturalHeight);
    const size = first ? { w: W, h: H } : { w: Math.max(16, img.naturalWidth * k), h: Math.max(16, img.naturalHeight * k) };
    // A first picture is the background, so it goes underneath any text already there.
    add(FH.newLayer('image', { ...picture, ...size, x: W / 2, y: H / 2 }), first ? 0 : layers().length);
  }

  // A screen-direction offset, seen from inside an item turned by `angle` degrees.
  function unturn(dx, dy, angle) {
    const r = -angle * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
    return { x: tidy(dx * cos - dy * sin), y: tidy(dx * sin + dy * cos) };
  }

  // The topmost empty slot under a point, if any.
  const slotAt = point => [...layers()].reverse().find(l => {
    if (!FH.isSlot(l)) return false;
    const p = unturn(point.x - l.x, point.y - l.y, l.angle);
    return Math.abs(p.x) <= l.w / 2 && Math.abs(p.y) <= l.h / 2;
  });

  async function dropFiles(files, point) {
    const hit = point && slotAt(point);
    let slotId = hit ? hit.id : null;
    for (const file of files) {
      try { await addImage(file, slotId); } catch (e) { emit(messageFns, e.message); }
      slotId = null;
    }
  }

  // Pan mode: dragging moves the picture inside its frame instead of the frame.
  function pan(id) {
    const l = id && find(id);
    if (id && (!l || l.type !== 'image' || !l.assetId || l.locked || l.hidden)) return;
    if (id) select(id);
    panId = id || null; panStart = null;
    applySelection();
    announce();
  }

  function panMove(point) {
    const l = find(panId), obj = objectFor(panId);
    if (!l || !obj) return;
    const el = obj.picture;
    const r = FH.coverRect(el.naturalWidth || el.width, el.naturalHeight || el.height, l.w, l.h, l.zoom, l.px, l.py);
    const overX = (el.naturalWidth || el.width) * r.scale - l.w, overY = (el.naturalHeight || el.height) * r.scale - l.h;
    const clamp = v => Math.min(1, Math.max(0, v));
    const d = unturn(point.x - panStart.x, point.y - panStart.y, l.angle);
    const px = overX > 0.5 ? clamp(panStart.px - d.x / overX) : panStart.px;
    const py = overY > 0.5 ? clamp(panStart.py - d.y / overY) : panStart.py;
    obj.set({ px, py, dirty: true });
    canvas.requestRenderAll();
    update(panId, { px, py }, { record: false, render: false, panel: false });
  }

  // ---- canvas events ----
  const tidy = v => Math.round(v * 1000) / 1000;
  const targetsFor = obj => FH.snap.targets(artwork.width, artwork.height,
    canvas.getObjects().filter(o => o !== obj && o.visible && !(obj.getObjects && obj.getObjects().includes(o))).map(o => o.getBoundingRect()));
  const noGuides = () => ({ x: [], y: [] });

  function moving(obj, e) {
    guides = noGuides();
    if (e && e.altKey) return; // Alt places freely
    obj.setCoords();
    const t = SNAP_PX / canvas.getZoom(), b = obj.getBoundingRect(), targets = targetsFor(obj);
    const x = FH.snap.axis([b.left, b.left + b.width / 2, b.left + b.width], targets.x, t);
    const y = FH.snap.axis([b.top, b.top + b.height / 2, b.top + b.height], targets.y, t);
    if (x) { obj.set('left', tidy(obj.left + x.delta)); guides.x = [x.line]; }
    if (y) { obj.set('top', tidy(obj.top + y.delta)); guides.y = [y.line]; }
    if (x || y) obj.setCoords();
  }

  // Resizing and cropping: the dragged edge lands on the line and the opposite edge stays put.
  function scaling(obj, e, transform) {
    guides = noGuides();
    if ((e && e.altKey) || !transform || obj.angle % 360 !== 0) return;
    const c = transform.corner || '';
    const side = { l: c === 'ml' || c === 'tl' || c === 'bl', r: c === 'mr' || c === 'tr' || c === 'br', t: c === 'mt' || c === 'tl' || c === 'tr', b: c === 'mb' || c === 'bl' || c === 'br' };
    obj.setCoords();
    const t = SNAP_PX / canvas.getZoom(), b = obj.getBoundingRect(), targets = targetsFor(obj);
    const x = side.l || side.r ? FH.snap.axis([side.l ? b.left : b.left + b.width], targets.x, t) : null;
    const y = side.t || side.b ? FH.snap.axis([side.t ? b.top : b.top + b.height], targets.y, t) : null;
    if (!x && !y) return;
    const grow = (hit, size, low) => (size + (low ? -hit.delta : hit.delta)) / size;
    const anchor = obj.getPointByOrigin(transform.originX, transform.originY);
    if (c.length === 2 && c[0] !== 'm') { // a corner keeps proportions, so only the closer line can win
      const useX = x && (!y || Math.abs(x.delta) <= Math.abs(y.delta));
      const k = useX ? grow(x, b.width, side.l) : grow(y, b.height, side.t);
      if (!(k > 0)) return;
      obj.set({ scaleX: obj.scaleX * k, scaleY: obj.scaleY * k });
      guides = useX ? { x: [x.line], y: [] } : { x: [], y: [y.line] };
    } else {
      if (x && grow(x, b.width, side.l) > 0) { obj.set('scaleX', obj.scaleX * grow(x, b.width, side.l)); guides.x = [x.line]; }
      if (y && grow(y, b.height, side.t) > 0) { obj.set('scaleY', obj.scaleY * grow(y, b.height, side.t)); guides.y = [y.line]; }
    }
    obj.setPositionByOrigin(anchor, transform.originX, transform.originY);
    obj.setCoords();
  }

  // Turns what Fabric did to an object back into model values.
  function patchFor(l, obj) {
    const patch = { x: obj.left, y: obj.top, angle: Math.round((((obj.angle % 360) + 360) % 360) * 10) / 10 };
    const sx = Math.abs(obj.scaleX), sy = Math.abs(obj.scaleY);
    if (l.type === 'text') {
      if (sx !== 1) Object.assign(patch, { size: Math.max(4, Math.round(l.size * sx)), spacing: l.spacing * sx });
    } else {
      if (sx !== 1 || sy !== 1) Object.assign(patch, { w: Math.max(4, l.w * sx), h: Math.max(4, l.h * sy) });
    }
    return patch;
  }

  // Scaled together, so that the arrangement looks the same, only bigger or smaller.
  function effects(l, k) {
    if (k === 1 || (l.type !== 'text' && l.type !== 'shape')) return {};
    const outline = { width: tidy(l.outline.width * k) };
    if (l.type === 'shape') return { outline };
    return { outline, glow: { blur: tidy(l.glow.blur * k) }, shadow: { blur: tidy(l.shadow.blur * k), dx: tidy(l.shadow.dx * k), dy: tidy(l.shadow.dy * k) } };
  }

  function modified(target) {
    guides = noGuides();
    if (!target.getObjects) { apply([target], 1); return; }
    const members = [...target.getObjects()], k = Math.abs(target.scaleX);
    // Leaving the selection gives each object its own place on the artwork again. It has to wait:
    // Fabric is still ending the drag, and dropping the selection now would end it again, for ever.
    queueMicrotask(() => {
      if (!artwork) return;
      canvas.discardActiveObject();
      apply(members, k);
    });
  }

  function apply(objects, k) {
    const patches = new Map();
    for (const obj of objects) {
      const l = find(obj.layerId);
      if (l) patches.set(l.id, FH.merge(patchFor(l, obj), effects(l, k)));
    }
    if (patches.size) change(() => { artwork.scene.layers = layers().map(l => (patches.has(l.id) ? FH.merge(l, patches.get(l.id)) : l)); });
  }

  // ---- box select and shift-click ----
  // A picture or fade spanning the artwork lies under most things, so a drag on it draws a box.
  const isBackground = l => (l.type === 'image' || l.type === 'fade') && !l.angle && (l.w >= artwork.width - 1 || l.h >= artwork.height - 1);
  const topAt = (point, wanted) => [...canvas.getObjects()].reverse().find(o => {
    const l = find(o.layerId);
    return l && !FH.isSlot(l) && !l.locked && !l.hidden && wanted(l) && o.containsPoint(point);
  });
  // Objects inside a selection measure themselves from its middle, so read their boxes from outside it.
  function boxed(a, b) {
    const tl = new fabric.Point(Math.min(a.x, b.x), Math.min(a.y, b.y)), br = new fabric.Point(Math.max(a.x, b.x), Math.max(a.y, b.y));
    canvas.discardActiveObject();
    return canvas.getObjects().filter(o => {
      const l = find(o.layerId);
      if (!l || FH.isSlot(l) || l.locked || l.hidden || isBackground(l)) return false;
      o.setCoords();
      return o.intersectsWithRect(tl, br) || o.isContainedWithinRect(tl, br) || o.containsPoint(tl);
    }).map(o => o.layerId);
  }

  function marquee(down, add) {
    const start = canvas.getScenePoint(down), before = add ? [...picks] : [];
    const box = document.createElement('div');
    box.className = 'marquee';
    box.style.cssText = 'position:fixed;z-index:4;pointer-events:none;display:none';
    document.body.appendChild(box);
    let dragging = false;
    const move = e => {
      dragging = dragging || Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 3;
      if (!dragging) return;
      Object.assign(box.style, { display: 'block', left: Math.min(down.clientX, e.clientX) + 'px', top: Math.min(down.clientY, e.clientY) + 'px', width: Math.abs(e.clientX - down.clientX) + 'px', height: Math.abs(e.clientY - down.clientY) + 'px' });
    };
    const up = e => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      box.remove();
      if (!artwork) return;
      if (dragging) {
        const ids = boxed(start, canvas.getScenePoint(e));
        picks = []; // the highlight was dropped to measure, so always put one back
        selectMany([...before, ...ids]);
        if (!ids.length && !before.length) { list(); announce(); }
        return;
      }
      // A click that didn't move: whatever lies under it, background included.
      const hit = topAt(start, () => true);
      if (add) { if (hit) toggle(hit.layerId); return; }
      // An empty slot takes the click, also through a full-size fade laid over it.
      const slot = slotAt(start), over = hit && find(hit.layerId);
      if (slot && (!over || (over.type === 'fade' && isBackground(over)))) { select(null); emit(pickFns, slot.id); return; }
      select(hit ? hit.layerId : null);
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  }

  // Runs before Fabric sees the press, and keeps it from Fabric when it starts a box or a shift-click.
  function pressed(e) {
    if (!artwork || e.button !== 0 || panId) return;
    const active = canvas.getActiveObject();
    if (active && active.isEditing) return;
    const inside = canvas.wrapperEl.contains(e.target), point = canvas.getScenePoint(e);
    if (inside && active && active.findControl(canvas.getViewportPoint(e))) return; // a handle
    if (inside && !e.shiftKey) {
      if (active && active.containsPoint(point)) return; // dragging the selection
      if (topAt(point, l => !isBackground(l))) return;
    }
    const hit = inside && e.shiftKey && topAt(point, l => !isBackground(l));
    e.preventDefault(); e.stopPropagation();
    hideMenu();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (hit) toggle(hit.layerId); else marquee(e, e.shiftKey);
  }

  function drawGuides() {
    if (!guides.x.length && !guides.y.length) return;
    const ctx = canvas.getContext(), r = canvas.getRetinaScaling(), w = canvas.getWidth(), h = canvas.getHeight(), k = canvas.getZoom();
    const crisp = (v, max) => Math.min(max - 0.5, Math.max(0.5, Math.round(v * k) + 0.5));
    ctx.save();
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.strokeStyle = '#ff5fa2'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const x of guides.x) { ctx.moveTo(crisp(x, w), 0); ctx.lineTo(crisp(x, w), h); }
    for (const y of guides.y) { ctx.moveTo(0, crisp(y, h)); ctx.lineTo(w, crisp(y, h)); }
    ctx.stroke();
    ctx.restore();
  }

  function showMenu(e, id) {
    hideMenu();
    if (id && !picks.includes(id)) select(id);
    const ids = [...picks];
    menu = document.createElement('div');
    menu.className = 'menu';
    const item = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { hideMenu(); fn(); };
      menu.appendChild(b);
    };
    item('Bring to front', () => stack(ids, true));
    item('Send to back', () => stack(ids, false));
    item('Duplicate', () => duplicateMany(ids));
    item('Delete', () => removeMany(ids));
    document.body.appendChild(menu);
    menu.style.left = Math.min(e.clientX, innerWidth - menu.offsetWidth - 4) + 'px';
    menu.style.top = Math.min(e.clientY, innerHeight - menu.offsetHeight - 4) + 'px';
  }
  function hideMenu() { if (menu) menu.remove(); menu = null; }

  // ---- keyboard ----
  const isTyping = el => el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable
    || (el.tagName === 'INPUT' && !['range', 'color', 'checkbox', 'button'].includes(el.type)));

  function onKey(e) {
    if (!artwork || !els.stage.offsetParent || isTyping(e.target)) return;
    if (e.target.closest && e.target.closest('#clr-picker')) return; // keys belong to the colour picker
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? travel(redoStack, undoStack) : travel(undoStack, redoStack); return; }
    if (mod && k === 'y') { e.preventDefault(); travel(redoStack, undoStack); return; }
    if (e.key === 'Escape') { hideMenu(); if (panId) pan(null); return; }
    if (mod && k === 'a') { e.preventDefault(); selectMany(layers().filter(l => !l.locked && !l.hidden).map(l => l.id)); return; }
    const chosen = picks.map(find).filter(l => l && !l.locked);
    if (!chosen.length || mod) return;
    if (panId && e.key !== 'Delete') return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeMany(chosen.map(l => l.id)); return; }
    if (e.target.tagName === 'INPUT') return; // arrows move a focused slider
    const step = e.shiftKey ? 10 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    change(() => { artwork.scene.layers = layers().map(l => (chosen.includes(l) ? { ...l, x: l.x + d[0], y: l.y + d[1] } : l)); });
  }

  // ---- layer list ----
  function thumb(l) {
    const c = document.createElement('canvas');
    c.width = 96; c.height = 54;
    const x = c.getContext('2d');
    if (l.type === 'text') {
      x.font = `${FH.fontWeight(l.font)} 26px "${l.font}"`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = l.fill.c1; x.fillText(l.text.split('\n')[0], 48, 28, 90);
    } else if (l.type === 'fade') {
      const ends = { bottom: [0, 54, 0, 0], top: [0, 0, 0, 54], left: [0, 0, 96, 0], right: [96, 0, 0, 0] };
      const g = x.createLinearGradient(...ends[l.from]); g.addColorStop(0, l.color); g.addColorStop(1, 'rgba(128,128,128,0)');
      x.fillStyle = g; x.fillRect(0, 0, 96, 54);
    } else if (l.type === 'shape') {
      x.fillStyle = l.fill.c1; x.beginPath();
      if (l.shape === 'ellipse') x.ellipse(48, 27, 20, 20, 0, 0, Math.PI * 2);
      else x.rect(18, l.shape === 'line' ? 25 : 12, 60, l.shape === 'line' ? 4 : 30);
      x.fill();
    } else if (l.assetId) {
      FH.source(l.assetId, getAsset).then(src => {
        if (!src) return;
        const k = Math.max(96 / src.width, 54 / src.height);
        x.drawImage(src, (96 - src.width * k) / 2, (54 - src.height * k) / 2, src.width * k, src.height * k);
      });
    } else {
      x.strokeStyle = '#8a8a9c'; x.setLineDash([6, 4]); x.strokeRect(8, 8, 80, 38);
    }
    return c;
  }

  let dragged = null;
  function list() {
    const box = els.layers;
    box.innerHTML = '';
    layers().filter(l => !FH.isSlot(l)).reverse().forEach(l => {
      const row = document.createElement('div');
      row.className = 'layer' + (picks.includes(l.id) ? ' on' : '') + (l.hidden ? ' off' : '');
      row.draggable = true; row.dataset.id = l.id;
      const name = document.createElement('span');
      name.textContent = l.type === 'text' ? l.text || 'Text' : l.name;
      row.append(thumb(l), name);
      const button = (icon, title, fn, on) => {
        const b = document.createElement('button');
        b.append(FH.icon(icon)); b.title = title; b.setAttribute('aria-label', title);
        if (on) b.className = 'on';
        b.onclick = e => { e.stopPropagation(); fn(); };
        row.appendChild(b);
      };
      button(l.hidden ? 'eyeOff' : 'eye', l.hidden ? 'Show layer' : 'Hide layer', () => update(l.id, { hidden: !l.hidden }), l.hidden);
      button(l.locked ? 'lock' : 'unlock', l.locked ? 'Unlock layer' : 'Lock layer', () => update(l.id, { locked: !l.locked }), l.locked);
      button('trash', 'Delete layer', () => remove(l.id));
      row.onclick = e => (e.shiftKey ? toggle(l.id) : select(l.id));
      row.ondragstart = e => { dragged = l.id; e.dataTransfer.setData('text/plain', ''); };
      row.ondragover = e => { if (dragged) e.preventDefault(); };
      row.ondrop = e => {
        if (!dragged) return;
        e.preventDefault(); e.stopPropagation();
        reorder(dragged, layers().findIndex(x => x.id === l.id));
        dragged = null;
      };
      row.ondragend = () => { dragged = null; };
      box.appendChild(row);
    });
  }

  function mount(elements) {
    els = elements;
    const el = document.createElement('canvas');
    els.stage.appendChild(el);
    canvas = new fabric.Canvas(el, { preserveObjectStacking: true, selection: false, fireRightClick: true, stopContextMenu: true });
    canvas.wrapperEl.classList.add('artboard');
    canvas.centeredKey = null; // Alt means "don't snap" here, not "resize from the centre"
    canvas.on('object:moving', e => moving(e.target, e.e));
    canvas.on('object:scaling', e => scaling(e.target, e.e, e.transform));
    canvas.on('object:modified', e => modified(e.target));
    canvas.on('after:render', drawGuides);
    canvas.on('mouse:up', () => { if (guides.x.length || guides.y.length) { guides = noGuides(); canvas.requestRenderAll(); } });
    // Events without a pointer event come from our own redraws and are ignored.
    // Fabric still picks up a single item pressed outside the current selection.
    const taken = e => { if (e.e) selectMany(canvas.getActiveObjects().map(o => o.layerId)); };
    canvas.on('selection:created', taken);
    canvas.on('selection:updated', taken);
    canvas.on('selection:cleared', e => { if (e.e) select(null); });
    (els.area || els.stage).addEventListener('mousedown', pressed, true);
    canvas.on('mouse:down', e => {
      hideMenu();
      if (e.e.button === 2 && e.target) { showMenu(e.e, e.target.getObjects ? null : e.target.layerId); return; }
      if (!panId) return;
      if (!e.target || e.target.layerId !== panId) { pan(null); return; }
      const l = find(panId);
      panStart = { x: e.scenePoint.x, y: e.scenePoint.y, px: l.px, py: l.py };
    });
    canvas.on('mouse:move', e => { if (panStart) panMove(e.scenePoint); });
    canvas.on('mouse:up', () => { if (panStart) { panStart = null; commit(); } });
    canvas.on('mouse:dblclick', e => {
      const l = e.target && find(e.target.layerId);
      if (l && l.type === 'text' && !l.locked && !e.target.isEditing) {
        e.target.enterEditing(); e.target.selectAll(); canvas.requestRenderAll();
      }
      if (l && l.type === 'image') pan(l.id);
    });
    canvas.on('text:changed', e => update(e.target.layerId, { text: e.target.text }, { record: false, render: false }));
    canvas.on('text:editing:exited', e => {
      if (!find(e.target.layerId)) return;
      commit(); draw();
    });
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target)) hideMenu(); });
    new ResizeObserver(fit).observe(els.stage);
    els.stage.addEventListener('pointerdown', e => { if (panId && !canvas.wrapperEl.contains(e.target)) pan(null); });
    // A file dropped anywhere else must not make the browser leave the page and lose the work.
    document.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', e => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      if (!artwork || !els.stage.offsetParent || !els.stage.contains(e.target)) return;
      dropFiles([...e.dataTransfer.files], canvas.wrapperEl.contains(e.target) ? canvas.getScenePoint(e) : null);
    });
  }

  function open(next, assets) {
    hideMenu();
    const active = canvas.getActiveObject();
    if (active && active.isEditing) active.exitEditing();
    artwork = next; getAsset = assets;
    FH.upgradeScene(artwork.scene);
    picks = []; panId = null; panStart = null; undoStack = []; redoStack = []; pending = null; guides = noGuides();
    canvas.discardActiveObject();
    canvas.remove(...canvas.getObjects());
    fit(); list(); emit(selectFns, null); emit(historyFns);
    return draw();
  }

  function startTyping(id) {
    return draw().then(() => {
      const obj = objectFor(id);
      if (!obj || !obj.enterEditing || !obj.selectable) return;
      canvas.setActiveObject(obj);
      obj.enterEditing(); obj.selectAll();
      canvas.requestRenderAll();
    });
  }

  return {
    mount, open, addImage, slotAt, pan, panning: () => panId, select, selectMany, add, update, remove, removeMany, reorder, duplicate, duplicateMany, startTyping, commit,
    selection: () => [...picks],
    close: () => {
      const active = canvas.getActiveObject();
      if (active && active.isEditing) active.exitEditing();
      commit(); hideMenu(); panId = null; picks = [];
      canvas.discardActiveObject();
      artwork = null;
    },
    artwork: () => artwork,
    scene: () => artwork.scene,
    canvas: () => canvas,
    selected: () => (artwork ? only() : null),
    ready: () => rendering,
    guides: () => guides,
    undo: () => travel(undoStack, redoStack),
    redo: () => travel(redoStack, undoStack),
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    onChange: fn => changeFns.push(fn),
    onAsset: fn => assetFns.push(fn),
    onPick: fn => pickFns.push(fn),
    onMessage: fn => messageFns.push(fn),
    onSelect: fn => selectFns.push(fn),
    onHistory: fn => historyFns.push(fn),
    getAsset: id => getAsset(id),
  };
})();
