// Selection, direct manipulation, the work area's view, the layer list and undo. The scene model is the truth; Fabric only draws it.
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
  // What undo remembers. A set brings its own, which covers its whole list of covers.
  const own = { take: () => JSON.stringify(artwork.scene), put: s => { artwork.scene = JSON.parse(s); } };
  let doc = own, views = 0; // views counts what has been shown, so a slow picture never lands elsewhere
  let picks = [], menu = null; // picks = ids of the selected layers
  let undoStack = [], redoStack = [], pending = null; // pending = scene as it was before an uncommitted change
  let rendering = Promise.resolve(), queued = false, guides = { x: [], y: [] };
  let panId = null, panStart = null;
  // The view: the canvas fills the stage and the artwork floats in it. "fitted" follows the window.
  const MIN_ZOOM = 0.05, MAX_ZOOM = 8, STEP = 1.25, EDGE = 48;
  let fitted = true, hand = false, sheet = null, readout = null;
  const LONG_PRESS = 500, SLOP = 8, fingers = new Map(); // fingers on the stage, by pointer id
  let holding = null, cancelDrag = null; // a waiting long press; undoes the editor's own drag in progress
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
  const snapshot = () => doc.take();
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
    doc.put(from.pop());
    prune();
    draw(); list(); announce(); emit(changeFns); emit(historyFns);
  }

  // The artwork's scene was swapped from outside: show it, keeping the undo history and the view.
  function reload() {
    views++;
    FH.upgradeScene(artwork.scene);
    panId = null; panStart = null; guides = noGuides();
    prune();
    canvas.discardActiveObject();
    list(); announce(); emit(historyFns);
    return draw();
  }
  // One undo step for a change made outside the scene, such as to a set's list of covers.
  function transact(mutate) {
    commit();
    pending = snapshot();
    mutate();
    commit();
    const done = reload();
    emit(changeFns);
    return done;
  }
  function endTyping() {
    const active = canvas.getActiveObject();
    if (active && active.isEditing) active.exitEditing();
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

  const style = o => o.set({ borderColor: '#ffffff', cornerColor: '#ffffff', cornerStrokeColor: '#6e56cf', transparentCorners: false, cornerSize: 11, touchCornerSize: 36, lockScalingFlip: true, lockSkewingX: true, lockSkewingY: true, snapAngle: 45, snapThreshold: 5 });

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

  // ---- view: zooming and panning. None of it is saved with the artwork. ----
  // (x, y) is where the artwork's top-left corner sits on the stage. Some of the artwork always stays in sight.
  function look(k, x, y) {
    const keep = (v, art, room) => Math.min(room - EDGE, Math.max(EDGE - art, v));
    const w = artwork.width * k, h = artwork.height * k;
    x = keep(x, w, canvas.getWidth()); y = keep(y, h, canvas.getHeight());
    hideMenu();
    canvas.setViewportTransform([k, 0, 0, k, x, y]);
    Object.assign(sheet.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    readout.textContent = Math.round(k * 100) + '%';
  }
  const fitZoom = () => Math.max(0.01, Math.min((canvas.getWidth() - PADDING) / artwork.width, (canvas.getHeight() - PADDING) / artwork.height));
  function fit() {
    if (!artwork) return;
    fitted = true;
    const k = fitZoom();
    look(k, (canvas.getWidth() - artwork.width * k) / 2, (canvas.getHeight() - artwork.height * k) / 2);
  }
  // Zooms about a point on the stage, by default its middle.
  function zoomTo(k, at = { x: canvas.getWidth() / 2, y: canvas.getHeight() / 2 }) {
    if (!artwork) return;
    const v = canvas.viewportTransform;
    k = Math.min(MAX_ZOOM, Math.max(Math.min(MIN_ZOOM, fitZoom()), k));
    fitted = false;
    look(k, at.x - (at.x - v[4]) * k / v[0], at.y - (at.y - v[5]) * k / v[0]);
  }
  const zoomBy = (factor, at) => zoomTo(canvas.getZoom() * factor, at);
  function scroll(dx, dy) {
    const v = canvas.viewportTransform;
    fitted = false;
    look(v[0], v[4] + dx, v[5] + dy);
  }
  // The stage changed size: refit, or keep what was in the middle there.
  function resize() {
    const w = els.stage.clientWidth, h = els.stage.clientHeight;
    if (w <= 0 || h <= 0) return;
    const dx = (w - canvas.getWidth()) / 2, dy = (h - canvas.getHeight()) / 2;
    canvas.setDimensions({ width: w, height: h });
    if (!artwork) return;
    if (fitted) fit(); else scroll(dx, dy);
  }
  const onStage = e => {
    const r = canvas.upperCanvasEl.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  // Safari reports a touchpad pinch as its own gesture events, not as Ctrl+wheel.
  function pinchGesture() {
    let from = null;
    els.stage.addEventListener('gesturestart', e => { e.preventDefault(); from = artwork && !fingers.size ? canvas.getZoom() : null; });
    els.stage.addEventListener('gesturechange', e => { e.preventDefault(); if (from && !fingers.size) zoomTo(from * e.scale, onStage(e)); });
  }
  function onWheel(e) {
    if (!artwork) return;
    e.preventDefault(); // the browser would otherwise zoom or scroll the page
    const unit = e.deltaMode === 1 ? 16 : 1; // some mice report lines, not pixels
    let dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      // A touchpad pinch arrives as Ctrl with small steps, a mouse wheel as large ones.
      const d = dy || dx, rate = e.ctrlKey && Math.abs(d) < 50 ? 0.01 : 0.002;
      zoomBy(Math.exp(-d * rate), onStage(e));
      return;
    }
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    scroll(-dx, -dy);
  }
  function holdHand(on) {
    hand = on;
    els.stage.classList.toggle('hand', on);
  }
  // Follows the one pointer that pressed, until it lifts or the drag is cancelled.
  function follow(down, move, up, done) {
    const mine = fn => e => { if (e.pointerId === down.pointerId) fn(e); };
    const moved = mine(move), lifted = mine(e => { stop(); up(e); });
    function stop() {
      document.removeEventListener('pointermove', moved);
      document.removeEventListener('pointerup', lifted);
      cancelDrag = null;
      done();
    }
    document.addEventListener('pointermove', moved);
    document.addEventListener('pointerup', lifted);
    cancelDrag = stop;
  }
  // Drags the view itself, by Space or the middle button.
  function grab(down) {
    let x = down.clientX, y = down.clientY;
    els.stage.classList.add('grabbing');
    follow(down, e => { scroll(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; }, () => {}, () => els.stage.classList.remove('grabbing'));
  }

  // ---- fingers: two pan and zoom, a long press opens the menu. One alone works like the mouse. ----
  function stopHolding() {
    if (holding) clearTimeout(holding.timer);
    holding = null;
  }
  // Undoes whatever the first finger had begun, without recording it.
  function abandon() {
    stopHolding();
    if (cancelDrag) cancelDrag();
    if (panStart) {
      const { px, py } = panStart;
      panStart = null;
      update(panId, { px, py }, { record: false, panel: false });
      commit();
    }
    if (canvas._currentTransform) {
      // Fabric has no cancel: dropping its transform leaves the model as it was, and redrawing puts the object back.
      canvas._currentTransform = null;
      guides = noGuides();
      draw();
    }
  }
  function longPress(down) {
    const point = canvas.getScenePoint(down), at = { clientX: down.clientX, clientY: down.clientY };
    holding = {
      id: down.pointerId, x: down.clientX, y: down.clientY,
      timer: setTimeout(() => {
        holding = null;
        const hit = artwork && onArtwork(point) && topAt(point, () => true);
        if (!hit) return;
        abandon();
        showMenu(at, hit.layerId);
      }, LONG_PRESS),
    };
  }
  // The first two fingers: the spot between them follows, and their spread sets the zoom.
  function spread() {
    const [a, b] = [...fingers.values()];
    return { ...onStage({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }), d: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  function fingerMoved(e) {
    if (holding && e.pointerId === holding.id && Math.hypot(e.clientX - holding.x, e.clientY - holding.y) > SLOP) stopHolding();
    if (!fingers.has(e.pointerId)) return;
    const before = fingers.size > 1 && spread();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!before || !artwork) return;
    const now = spread();
    scroll(now.x - before.x, now.y - before.y);
    if (before.d > 0 && now.d > 0) zoomBy(now.d / before.d, now);
  }
  function fingerLifted(e) {
    if (holding && e.pointerId === holding.id) stopHolding();
    fingers.delete(e.pointerId);
    if (e.type === 'pointercancel') abandon();
  }
  function zoomBar() {
    const bar = document.createElement('div');
    bar.className = 'zoombar';
    const button = (text, title, fn) => {
      const b = document.createElement('button');
      b.textContent = text; b.title = title; b.setAttribute('aria-label', title);
      b.onclick = () => { fn(); b.blur(); };
      bar.appendChild(b);
      return b;
    };
    button('\u2212', 'Zoom out (Ctrl -)', () => zoomBy(1 / STEP));
    readout = button('', 'Actual size (Ctrl 1)', () => zoomTo(1));
    button('+', 'Zoom in (Ctrl +)', () => zoomBy(STEP));
    button('Fit', 'Fit to window (Ctrl 0)', fit);
    return bar;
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
    const go = () => change(() => { artwork.scene.layers = layers().filter(l => !ids.includes(l.id)); });
    if (!doc.mayRemove || (!ids.includes(doc.pictureId) && !ids.some(id => find(id) && find(id).fit))) return go();
    const at = views;
    doc.mayRemove(ids).then(yes => { if (yes && artwork && views === at) go(); });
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

  function align(how) {
    const chosen = picks.map(find).filter(l => l && !l.locked && !l.hidden);
    if (!chosen.length) return;
    canvas.discardActiveObject(); // objects in a selection measure themselves from its middle
    const boxes = chosen.map(l => objectFor(l.id)).filter(Boolean).map(o => { o.setCoords(); return { id: o.layerId, ...o.getBoundingRect() }; });
    const moved = FH.align.moves(boxes, how, artwork);
    change(() => {
      artwork.scene.layers = layers().map(l => {
        const m = moved.get(l.id);
        return m ? { ...l, x: tidy(l.x + m.dx), y: tidy(l.y + m.dy) } : l;
      });
    });
  }

  // ---- images ----
  async function addImage(file, slotId) {
    if (!file || !file.type.startsWith('image/')) throw new Error('That file is not an image.');
    const url = URL.createObjectURL(file), img = new Image();
    try {
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not read that image.')); img.src = url; });
    } finally { URL.revokeObjectURL(url); }
    const target = views;
    const asset = { id: FH.newId(), blob: file };
    for (const fn of assetFns) await fn(asset);
    if (!artwork || views !== target) return; // something else was opened while the picture loaded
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

  // A set's covers each have one picture, so a new one replaces it.
  const coverPicture = () => (doc.pictureId && find(doc.pictureId) ? doc.pictureId : null);

  async function dropFiles(files, point) {
    const hit = point && slotAt(point);
    let slotId = hit ? hit.id : coverPicture();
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

  // ---- copy and paste ----
  // Copied layers are kept here, so they can be pasted into another artwork. The marker left on the
  // system clipboard tells a later paste that layers, not an outside picture, were copied last.
  const MARK = 'figurehead-layers:';
  let copied = [], copies = 0;
  function copy() {
    const chosen = layers().filter(l => picks.includes(l.id));
    if (!chosen.length) return false;
    copied = structuredClone(chosen); copies++;
    return true;
  }
  function pasteLayers() {
    if (!copied.length) return;
    const taken = l => layers().some(o => o.type === l.type && o.x === l.x && o.y === l.y);
    change(() => {
      picks = copied.map(l => {
        const next = { ...structuredClone(l), id: FH.newId(), locked: false };
        while (taken(next)) { next.x += 24; next.y += 24; }
        layers().push(next);
        return next.id;
      });
    });
  }
  // data is the system clipboard, or null to paste the copied layers.
  async function paste(data) {
    const marked = !!data && data.getData('text/plain').startsWith(MARK);
    const file = data && !marked && [...data.files].find(f => f.type.startsWith('image/'));
    if (file) {
      const chosen = only();
      await addImage(file, chosen && chosen.type === 'image' && !chosen.locked ? chosen.id : layers().find(FH.isSlot)?.id || coverPicture());
    } else if (!data || marked) pasteLayers();
  }
  // Typing, and dialogs, keep the browser's own copy and paste.
  function ownsClipboard(e) {
    const active = artwork && canvas.getActiveObject();
    return !!artwork && !!els.stage.offsetParent && !(active && active.isEditing) && !isTyping(e.target) && !isTyping(document.activeElement) && !document.querySelector('dialog[open]');
  }
  function onCopy(e) {
    if (!ownsClipboard(e) || !copy()) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', MARK + copies);
  }
  function onPaste(e) {
    if (!ownsClipboard(e)) return;
    e.preventDefault();
    paste(e.clipboardData).catch(err => emit(messageFns, err.message));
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
    if (obj.nudge) { // curved left-aligned text sits a little before its layer's position
      const a = obj.angle * Math.PI / 180, d = obj.nudge * Math.abs(obj.scaleX);
      patch.x += Math.cos(a) * d;
      patch.y += Math.sin(a) * d;
    }
    const fitted = obj.fitScale || 1; // shrinking to fit is not a resize
    const sx = Math.abs(obj.scaleX) / fitted, sy = Math.abs(obj.scaleY) / fitted;
    if (l.type === 'text') {
      if (Math.abs(sx - 1) > 1e-6) Object.assign(patch, { size: Math.max(4, Math.round(l.size * sx)), spacing: l.spacing * sx });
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
  // Whatever spills off the artwork is cut off, so it can't be clicked there either.
  const onArtwork = p => p.x >= 0 && p.y >= 0 && p.x <= artwork.width && p.y <= artwork.height;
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
      if (!artwork) return;
      if (dragging) {
        const ids = boxed(start, canvas.getScenePoint(e));
        picks = []; // the highlight was dropped to measure, so always put one back
        selectMany([...before, ...ids]);
        if (!ids.length && !before.length) { list(); announce(); }
        return;
      }
      // A click that didn't move: whatever lies under it, background included.
      const hit = onArtwork(start) && topAt(start, () => true);
      if (add) { if (hit) toggle(hit.layerId); return; }
      // An empty slot takes the click, also through a full-size fade laid over it.
      const slot = onArtwork(start) && slotAt(start), over = hit && find(hit.layerId);
      if (slot && (!over || (over.type === 'fade' && isBackground(over)))) { select(null); emit(pickFns, slot.id); return; }
      select(hit ? hit.layerId : null);
    };
    follow(down, move, up, () => box.remove());
  }

  // Runs before Fabric sees the press, and keeps it from Fabric when it starts a box or a shift-click.
  function pressed(e) {
    if (!artwork || e.target.closest('.zoombar, .strip')) return;
    if (e.pointerType === 'touch') {
      if (e.isPrimary) fingers.clear(); // none can be left over when a first finger lands
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size > 1) { // two fingers move the view; Fabric never hears of the others
        e.preventDefault(); e.stopPropagation();
        if (fingers.size === 2) { abandon(); hideMenu(); }
        return;
      }
      stopHolding(); longPress(e);
    }
    if (e.button === 1 || (e.button === 0 && hand)) {
      e.preventDefault(); e.stopPropagation();
      hideMenu(); grab(e);
      return;
    }
    if (e.button !== 0) return;
    const active = canvas.getActiveObject();
    if (active && active.isEditing) return;
    const inside = canvas.wrapperEl.contains(e.target), point = canvas.getScenePoint(e), shown = inside && onArtwork(point);
    if (panId) {
      // A press away from the picture being moved ends that; Fabric handles the rest.
      if (inside && !shown) { e.preventDefault(); e.stopPropagation(); pan(null); }
      return;
    }
    if (inside && active && active.findControl(canvas.getViewportPoint(e), e.pointerType === 'touch')) return; // a handle
    if (inside && !e.shiftKey) {
      if (active && active.containsPoint(point)) return; // dragging the selection
      if (shown && topAt(point, l => !isBackground(l))) return;
    }
    const hit = shown && e.shiftKey && topAt(point, l => !isBackground(l));
    e.preventDefault(); e.stopPropagation();
    hideMenu();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (hit) toggle(hit.layerId); else marquee(e, e.shiftKey);
  }

  function drawGuides() {
    if (!guides.x.length && !guides.y.length) return;
    const ctx = canvas.getContext(), r = canvas.getRetinaScaling(), v = canvas.viewportTransform, k = v[0];
    const left = v[4], top = v[5], right = left + artwork.width * k, bottom = top + artwork.height * k;
    const crisp = (at, from, to) => Math.min(to - 0.5, Math.max(from + 0.5, Math.round(from + at * k) + 0.5));
    ctx.save();
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.strokeStyle = '#ff5fa2'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const x of guides.x) { ctx.moveTo(crisp(x, left, right), top); ctx.lineTo(crisp(x, left, right), bottom); }
    for (const y of guides.y) { ctx.moveTo(left, crisp(y, top, bottom)); ctx.lineTo(right, crisp(y, top, bottom)); }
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
    if (!artwork || !els.stage.offsetParent) return;
    // Zoom keys work even while typing, where the browser would otherwise zoom the whole page.
    if (e.ctrlKey || e.metaKey) {
      const zoom = { '=': () => zoomBy(STEP), '+': () => zoomBy(STEP), '-': () => zoomBy(1 / STEP), 0: fit, 1: () => zoomTo(1) }[e.key];
      if (zoom) { e.preventDefault(); zoom(); return; }
    }
    if (isTyping(e.target)) return;
    if (e.key === ' ') { e.preventDefault(); holdHand(true); return; }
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
    // controlsAboveOverlay keeps handles whole where the artwork's clip path would cut them.
    canvas = new fabric.Canvas(el, { preserveObjectStacking: true, selection: false, fireRightClick: true, stopContextMenu: true, controlsAboveOverlay: true, enablePointerEvents: true });
    canvas.wrapperEl.classList.add('surface');
    sheet = document.createElement('div');
    sheet.className = 'artboard';
    els.stage.prepend(sheet);
    els.stage.appendChild(zoomBar());
    els.stage.addEventListener('wheel', onWheel, { passive: false });
    // Letting go of Alt after Alt+scroll would otherwise move focus to the browser's menu.
    document.addEventListener('keyup', e => {
      if (e.key === ' ' && hand) { e.preventDefault(); holdHand(false); }
      if (e.key === 'Alt' && artwork && els.stage.offsetParent) e.preventDefault();
    });
    window.addEventListener('blur', () => holdHand(false));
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
    (els.area || els.stage).addEventListener('pointerdown', pressed, true);
    document.addEventListener('pointermove', fingerMoved);
    document.addEventListener('pointerup', fingerLifted);
    document.addEventListener('pointercancel', fingerLifted);
    pinchGesture();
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
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    document.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target)) hideMenu(); });
    new ResizeObserver(resize).observe(els.stage);
    resize();
    // A file dropped anywhere else must not make the browser leave the page and lose the work.
    document.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', e => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      if (!artwork || !els.stage.offsetParent || !els.stage.contains(e.target)) return;
      dropFiles([...e.dataTransfer.files], canvas.wrapperEl.contains(e.target) ? canvas.getScenePoint(e) : null);
    });
  }

  function open(next, assets, history = own) {
    hideMenu();
    endTyping();
    artwork = next; getAsset = assets; doc = history; views++;
    FH.upgradeScene(artwork.scene);
    picks = []; panId = null; panStart = null; undoStack = []; redoStack = []; pending = null; guides = noGuides();
    canvas.discardActiveObject();
    canvas.remove(...canvas.getObjects());
    canvas.clipPath = new fabric.Rect({ left: 0, top: 0, originX: 'left', originY: 'top', width: artwork.width, height: artwork.height });
    holdHand(false); stopHolding(); fingers.clear();
    resize(); fit(); list(); emit(selectFns, null); emit(historyFns);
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
    mount, open, fit, zoomTo, copy, paste, align, addImage, slotAt, pan, panning: () => panId, select, selectMany, add, update, remove, removeMany, reorder, duplicate, duplicateMany, startTyping, commit,
    selection: () => [...picks],
    reload, transact, endTyping,
    close: () => {
      endTyping();
      commit(); hideMenu(); panId = null; picks = [];
      canvas.discardActiveObject();
      artwork = null; doc = own; views++;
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
