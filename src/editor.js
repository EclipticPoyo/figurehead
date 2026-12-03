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
  const SNAP_PX = 8, HISTORY = 100, PADDING = 0;
  let els = null, canvas = null, artwork = null, getAsset = null;
  let selected = null, menu = null;
  let undoStack = [], redoStack = [], pending = null; // pending = scene as it was before an uncommitted change
  let rendering = Promise.resolve(), queued = false, guides = { x: [], y: [] };
  let panId = null, panStart = null;
  const changeFns = [], selectFns = [], historyFns = [], assetFns = [], pickFns = [], messageFns = [];

  const layers = () => artwork.scene.layers;
  const find = id => layers().find(l => l.id === id) || null;
  const objectFor = id => canvas.getObjects().find(o => o.layerId === id);
  const emit = (fns, arg) => fns.forEach(fn => fn(arg));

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
    if (selected && !find(selected)) selected = null;
    if (render) draw();
    list();
    if (panel) emit(selectFns, find(selected));
    emit(changeFns);
  }

  function travel(from, to) {
    commit();
    if (!from.length) return;
    to.push(snapshot());
    artwork.scene = JSON.parse(from.pop());
    if (selected && !find(selected)) selected = null;
    draw(); list(); emit(selectFns, find(selected)); emit(changeFns); emit(historyFns);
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

  function applySelection() {
    for (const o of canvas.getObjects()) {
      const l = find(o.layerId);
      o.set({ borderColor: '#ffffff', cornerColor: '#ffffff', cornerStrokeColor: '#6e56cf', transparentCorners: false, cornerSize: 11, lockScalingFlip: true, lockSkewingX: true, lockSkewingY: true });
      o.set({ snapAngle: 45, snapThreshold: 5 });
      if (l && l.type === 'text') o.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false });
      // A line changes length by its ends; thickness is a setting.
      if (l && l.shape === 'line') o.setControlsVisibility({ mt: false, mb: false, tl: false, tr: false, bl: false, br: false });
      const panning = o.layerId === panId;
      o.set({ lockMovementX: panning, lockMovementY: panning, hasControls: !panning, borderColor: panning ? '#ff5fa2' : '#ffffff', hoverCursor: panning ? 'grab' : null });
    }
    const obj = selected && objectFor(selected);
    if (obj && obj.selectable && obj.visible) canvas.setActiveObject(obj);
    else canvas.discardActiveObject();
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
  function select(id) {
    if (id === selected) return;
    commit();
    panId = null;
    selected = id && find(id) ? id : null;
    applySelection(); list(); emit(selectFns, find(selected));
  }

  function add(layer, index = layers().length) {
    change(() => { layers().splice(index, 0, layer); selected = layer.id; });
  }
  function update(id, patch, opts = {}) {
    const i = layers().findIndex(l => l.id === id);
    if (i < 0) return;
    change(() => { layers()[i] = FH.merge(layers()[i], patch); }, opts);
  }
  function remove(id) {
    if (!find(id)) return;
    change(() => { artwork.scene.layers = layers().filter(l => l.id !== id); });
  }
  function reorder(id, toIndex) {
    const from = layers().findIndex(l => l.id === id);
    if (from < 0) return;
    change(() => {
      const [l] = layers().splice(from, 1);
      layers().splice(Math.max(0, Math.min(layers().length, toIndex)), 0, l);
    });
  }
  function duplicate(id) {
    const l = find(id);
    if (!l) return;
    add({ ...structuredClone(l), id: FH.newId(), x: l.x + 24, y: l.y + 24, locked: false }, layers().indexOf(l) + 1);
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
    const slot = slotId ? find(slotId) : layers().find(l => l.type === 'image' && !l.assetId && !l.locked && !l.hidden);
    if (slot && slot.type === 'image') { update(slot.id, picture); selected = null; select(slot.id); return; }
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
    if (l.type !== 'image' || l.assetId || l.hidden || l.locked) return false;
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
    emit(selectFns, find(selected));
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
    canvas.getObjects().filter(o => o !== obj && o.visible).map(o => o.getBoundingRect()));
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
  function modified(obj) {
    guides = noGuides();
    const l = find(obj.layerId);
    if (!l) return;
    const patch = { x: obj.left, y: obj.top, angle: Math.round((((obj.angle % 360) + 360) % 360) * 10) / 10 };
    const sx = Math.abs(obj.scaleX), sy = Math.abs(obj.scaleY);
    if (l.type === 'text') {
      if (sx !== 1) Object.assign(patch, { size: Math.max(4, Math.round(l.size * sx)), spacing: l.spacing * sx });
    } else {
      if (sx !== 1 || sy !== 1) Object.assign(patch, { w: Math.max(4, l.w * sx), h: Math.max(4, l.h * sy) });
    }
    update(l.id, patch);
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
    select(id);
    menu = document.createElement('div');
    menu.className = 'menu';
    const item = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { hideMenu(); fn(); };
      menu.appendChild(b);
    };
    item('Bring to front', () => reorder(id, layers().length));
    item('Send to back', () => reorder(id, 0));
    item('Duplicate', () => duplicate(id));
    item('Delete', () => remove(id));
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
    const l = find(selected);
    if (!l || l.locked || mod) return;
    if (panId && e.key !== 'Delete') return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(l.id); return; }
    if (e.target.tagName === 'INPUT') return; // arrows move a focused slider
    const step = e.shiftKey ? 10 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) { e.preventDefault(); update(l.id, { x: l.x + d[0], y: l.y + d[1] }); }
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
    [...layers()].reverse().forEach(l => {
      const row = document.createElement('div');
      row.className = 'layer' + (l.id === selected ? ' on' : '') + (l.hidden ? ' off' : '');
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
      row.onclick = () => select(l.id);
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
    canvas.on('selection:created', e => { if (e.e) select(e.selected[0].layerId); });
    canvas.on('selection:updated', e => { if (e.e) select(e.selected[0].layerId); });
    canvas.on('selection:cleared', e => { if (e.e) select(null); });
    canvas.on('mouse:down', e => {
      hideMenu();
      if (e.e.button === 2 && e.target) { showMenu(e.e, e.target.layerId); return; }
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
      if (!l || l.type !== 'image') return;
      if (l.assetId) pan(l.id); else emit(pickFns, l.id);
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
    selected = null; panId = null; panStart = null; undoStack = []; redoStack = []; pending = null; guides = noGuides();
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
    mount, open, addImage, slotAt, pan, panning: () => panId, select, add, update, remove, reorder, duplicate, startTyping, commit,
    close: () => {
      const active = canvas.getActiveObject();
      if (active && active.isEditing) active.exitEditing();
      commit(); hideMenu(); panId = null; selected = null;
      canvas.discardActiveObject();
      artwork = null;
    },
    artwork: () => artwork,
    scene: () => artwork.scene,
    canvas: () => canvas,
    selected: () => (artwork ? find(selected) : null),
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
