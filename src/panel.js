// Settings and effects for the selected layer, always visible on the right.
'use strict';

FH.panel = (function () {
  let root = null, current = null;

  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  let body = null; // the group being filled
  const closed = new Set(); // groups the user has folded away, kept while switching layers
  const add = node => (body || root).appendChild(node);
  // A titled, collapsible part of the panel. Later rows go into it.
  function heading(text) {
    const group = el('section', { className: 'group' + (closed.has(text) ? ' closed' : '') });
    const title = el('button', { type: 'button', textContent: text });
    title.append(FH.icon('chevron'));
    title.setAttribute('aria-expanded', String(!closed.has(text)));
    title.onclick = () => {
      const shut = group.classList.toggle('closed');
      if (shut) closed.add(text); else closed.delete(text);
      title.setAttribute('aria-expanded', String(!shut));
    };
    const h = el('h4');
    h.append(title);
    body = el('div', { className: 'body' });
    group.append(h, body);
    root.appendChild(group);
  }
  function row(label, ...controls) {
    const d = el('div', { className: 'line' });
    // A slider alone on its row gets a number box; two sharing a row have no room.
    const lone = controls.filter(c => c.type === 'range').length === 1;
    for (const c of controls) if (c.type === 'range') track(c);
    d.append(el('span', { textContent: label }), ...controls.flatMap(c => (lone && c.type === 'range' ? [c, number(c)] : [c])));
    add(d);
    return d;
  }

  // Colours the track up to the thumb.
  function track(slider) {
    const paint = () => slider.style.setProperty('--at', (slider.max > slider.min ? (slider.value - slider.min) / (slider.max - slider.min) * 100 : 0) + '%');
    paint();
    slider.addEventListener('input', paint);
  }
  // A box showing the slider's value, which can be typed into.
  function number(slider) {
    const box = el('input', { type: 'number', className: 'num', min: slider.min, max: slider.max, step: slider.step, value: slider.value, ariaLabel: 'Value' });
    box.dataset.num = slider.dataset.path || '';
    slider.addEventListener('input', () => { box.value = slider.value; });
    box.onchange = () => {
      if (box.value !== '' && Number.isFinite(+box.value)) {
        slider.value = box.value; // the slider keeps it within limits
        slider.dispatchEvent(new Event('input'));
        slider.dispatchEvent(new Event('change'));
      }
      box.value = slider.value;
    };
    return box;
  }

  const patch = (path, value) => path.split('.').reverse().reduce((v, k) => ({ [k]: v }), value);
  const read = path => path.split('.').reduce((v, k) => v[k], current);
  // Live while sliding (one undo step), committed on release. The panel is not rebuilt under the pointer.
  function set(path, value, record) {
    current = FH.merge(current, patch(path, value));
    FH.editor.update(current.id, patch(path, value), { record, panel: false });
  }

  // Values a dragged slider sticks to: each setting's usual value and some round ones.
  const SNAPS = {
    size: [100, 160, 200, 300, 400], spacing: [0, 10, 20, 30], curve: [-360, -270, -180, -90, 0, 90, 180, 270, 360],
    angle: [0, 45, 90, 135, 180, 225, 270, 315], 'fill.angle': [0, 45, 90, 135, 180, 225, 270, 315], slant: [-30, -15, 0, 15, 30],
    'outline.width': [0], 'glow.blur': [0, 20, 40], 'shadow.blur': [0, 12], 'shadow.dx': [0], 'shadow.dy': [0, 6],
    zoom: [1, 1.5, 2, 3], opacity: [0, 0.25, 0.5, 0.75, 0.85, 1],
    'adjust.brightness': [0], 'adjust.contrast': [0], 'adjust.saturation': [-1, 0], 'adjust.blur': [0], 'adjust.tintAmount': [0, 0.5, 1],
  };
  // Only under the pointer, so arrow keys and the number box can still reach every value.
  function snapping(slider, points) {
    let held = false;
    slider.addEventListener('pointerdown', () => { held = true; });
    for (const type of ['pointerup', 'pointercancel', 'blur']) slider.addEventListener(type, () => { held = false; });
    slider.addEventListener('input', () => {
      if (!held) return;
      const reach = (slider.max - slider.min) * 0.025, v = +slider.value;
      const near = points.reduce((best, p) => (Math.abs(p - v) < Math.abs(best - v) ? p : best));
      if (Math.abs(near - v) <= reach) slider.value = near;
    });
  }

  function input(type, path, props = {}) {
    const i = el('input', { type, ...props });
    if (type === 'color') FH.colour.input(i, read(path) || '#000000');
    else i.value = read(path);
    if (type === 'range' && SNAPS[path]) snapping(i, SNAPS[path]); // before the handlers that read the value
    const value = () => (type === 'range' || type === 'number' ? +i.value : i.value);
    const usable = () => i.value !== '' && !(type === 'number' && !(+i.value > (props.min ?? -Infinity) - 1e-9));
    i.oninput = () => { if (usable()) set(path, value(), false); };
    i.onchange = () => { if (usable()) set(path, value(), true); else FH.editor.commit(); };
    i.dataset.path = path;
    return i;
  }

  function select(path, options) {
    const s = el('select');
    // An option is its value, or [value, label].
    options.forEach(o => s.add(Array.isArray(o) ? new Option(o[1], o[0]) : new Option(o, o)));
    s.value = read(path);
    s.onchange = () => set(path, s.value, true);
    s.dataset.path = path;
    return s;
  }

  // One-click text styles. Each sets every style field, so none is left over from the last one.
  const style = (c1, c2, outline, oc, glow, gc) => ({
    fill: { c1, c2, angle: 90, type: 'linear', stops: [] }, outline: { width: outline, color: oc }, glow: { blur: glow, color: gc },
    shadow: { on: false, blur: 12, dx: 0, dy: 6, color: '#000000' },
  });
  const PRESETS = {
    Plain: style('#ffffff', null, 0, '#000000', 0, '#7c6cff'),
    Sunset: style('#ffe29a', '#ff5f6d', 0, '#000000', 0, '#7c6cff'),
    Neon: style('#ffffff', null, 0, '#000000', 40, '#ff3df0'),
    Outline: style('#ffffff', null, 7, '#111111', 0, '#7c6cff'),
    Ice: style('#ffffff', '#4fc3ff', 3, '#0b2a55', 18, '#4fc3ff'),
  };

  const range = (path, min, max, step = 1, title = '') => input('range', path, { min, max, step, title });
  const colour = (path, title) => input('color', path, { title });

  function toggle(name, on, change) {
    const b = el('button', { type: 'button', className: 'switch', title: name[0].toUpperCase() + name.slice(1), onclick: () => FH.editor.update(current.id, change()) });
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(on));
    b.dataset.toggle = name;
    return b;
  }

  // A font list that shows each name in its own font.
  const face = (node, name) => { node.style.fontFamily = `"${name}"`; node.style.fontWeight = FH.fontWeight(name); };
  function fontList() {
    const wrap = el('div', { className: 'fonts' });
    const button = el('button', { type: 'button', className: 'dropdown', textContent: current.font });
    button.dataset.path = 'font';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    face(button, current.font);
    button.append(FH.icon('chevron'));
    const list = el('div', { className: 'options', hidden: true });
    list.setAttribute('role', 'listbox');
    const shut = focus => { list.hidden = true; button.setAttribute('aria-expanded', 'false'); if (focus) button.focus(); };
    let heading = '';
    for (const { name, group } of FH.FONTS) {
      if (group !== heading) list.appendChild(el('div', { className: 'group-name', textContent: heading = group }));
      const option = el('button', { type: 'button', textContent: name, onclick: () => { shut(false); set('font', name, true); show(FH.editor.selected()); } });
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(name === current.font));
      face(option, name);
      list.appendChild(option);
    }
    button.onclick = () => {
      list.hidden = !list.hidden;
      button.setAttribute('aria-expanded', String(!list.hidden));
      if (!list.hidden) list.querySelector('[aria-selected="true"]')?.focus();
    };
    wrap.onkeydown = e => {
      if (list.hidden) return;
      e.stopPropagation(); // arrows move through the list, not the layer
      if (e.key === 'Escape') shut(true);
      const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      const all = [...list.querySelectorAll('[role=option]')];
      all[(all.indexOf(document.activeElement) + by + all.length) % all.length].focus();
    };
    wrap.addEventListener('focusout', e => { if (!wrap.contains(e.relatedTarget)) shut(false); });
    wrap.append(button, list);
    add(wrap);
  }

  function presets() {
    const grid = el('div', { className: 'presets' });
    for (const [name, p] of Object.entries(PRESETS)) {
      const b = el('button', { textContent: 'Ab', title: name, onclick: () => FH.editor.update(current.id, p) });
      b.dataset.preset = name;
      b.style.color = p.fill.c2 || p.fill.c1;
      if (p.glow.blur) b.style.textShadow = `0 0 10px ${p.glow.color}`;
      if (p.outline.width) b.style.webkitTextStroke = `1px ${p.outline.color}`;
      grid.appendChild(b);
    }
    add(grid);
  }

  // ---- gradient ----
  const MAX_STOPS = 5;
  let stopIndex = 0;
  const currentStops = () => FH.stopsOf(current.fill).map(s => ({ ...s }));
  // c1 and c2 mirror the ends, so swatches and thumbnails stay right.
  const fillFrom = stops => ({ fill: { stops, c1: stops[0].color, c2: stops[stops.length - 1].color } });
  function writeStops(stops, record) {
    current = FH.merge(current, fillFrom(stops));
    FH.editor.update(current.id, fillFrom(stops), { record, panel: false });
  }
  const cssStops = stops => `linear-gradient(90deg, ${stops.map(s => `${s.color} ${s.at * 100}%`).join(', ')})`;
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  function colourAt(stops, at) {
    const after = stops.findIndex(s => s.at >= at);
    if (after === 0) return stops[0].color;
    if (after < 0) return stops[stops.length - 1].color;
    const a = stops[after - 1], b = stops[after];
    return mix(a.color, b.color, (at - a.at) / (b.at - a.at || 1));
  }

  function stopBar() {
    const bar = el('div', { className: 'stopbar', title: 'Click to add a colour' });
    const along = e => {
      const r = bar.getBoundingClientRect();
      return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 1000) / 1000;
    };
    const stops = currentStops();
    stopIndex = Math.min(stopIndex, stops.length - 1);
    bar.style.background = cssStops(stops);
    bar.onpointerdown = e => {
      if (e.target !== bar || e.button || stops.length >= MAX_STOPS) return;
      const at = along(e), added = { at, color: colourAt(stops, at) };
      const next = [...stops, added].sort((a, b) => a.at - b.at);
      stopIndex = next.indexOf(added);
      writeStops(next, true);
      show(FH.editor.selected());
    };
    stops.forEach((stop, i) => {
      const handle = el('button', { type: 'button', className: 'stop' + (i === stopIndex ? ' on' : ''), title: 'Drag to move' });
      handle.style.left = stop.at * 100 + '%';
      handle.style.background = stop.color;
      let list = null, moving = null;
      handle.onpointerdown = e => {
        e.stopPropagation();
        list = currentStops(); moving = list[i];
        try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      };
      handle.onpointermove = e => {
        if (!moving) return;
        moving.at = along(e);
        const next = [...list].sort((a, b) => a.at - b.at);
        stopIndex = next.indexOf(moving);
        handle.style.left = moving.at * 100 + '%';
        bar.style.background = cssStops(next);
        writeStops(next.map(s => ({ ...s })), false);
      };
      handle.onpointerup = () => {
        if (!moving) return;
        moving = null;
        FH.editor.commit();
        show(FH.editor.selected());
      };
      handle.onclick = () => { stopIndex = i; show(FH.editor.selected()); };
      bar.appendChild(handle);
    });
    add(bar);
  }

  function gradient() {
    const on = !!current.fill.c2;
    row('Gradient', toggle('gradient', on, () => ({ fill: on ? { c2: null, stops: [] } : { c2: '#ffd166', stops: [] } })));
    if (!on) return;
    stopBar();

    const swatch = el('input');
    FH.colour.input(swatch, currentStops()[stopIndex].color);
    swatch.dataset.path = 'stop';
    const recolour = record => {
      // The picker can report once more after this box has been replaced.
      if (!swatch.isConnected || !current.fill.c2) return;
      const next = currentStops();
      next[stopIndex].color = swatch.value;
      writeStops(next, record);
      const bar = root.querySelector('.stopbar');
      bar.style.background = cssStops(next);
      bar.children[stopIndex].style.background = swatch.value;
    };
    swatch.oninput = () => recolour(false);
    swatch.onchange = () => recolour(true);
    const remove = el('button', { textContent: 'Remove stop', disabled: currentStops().length <= 2, onclick: () => {
      const next = currentStops();
      next.splice(stopIndex, 1);
      stopIndex = 0;
      writeStops(next, true);
      show(FH.editor.selected());
    } });
    row('Stop colour', swatch, remove);

    const radial = current.fill.type === 'radial';
    const directions = el('div', { className: 'segmented' });
    for (const [label, angle, title] of [['→', 0, 'Left to right'], ['↓', 90, 'Top to bottom'], ['↘', 45, 'Diagonal down'], ['↗', 315, 'Diagonal up'], ['◎', 'radial', 'From the centre outwards']]) {
      const chosen = angle === 'radial' ? radial : !radial && current.fill.angle === angle;
      const b = el('button', { textContent: label, title, className: chosen ? 'on' : '', onclick: () =>
        FH.editor.update(current.id, { fill: angle === 'radial' ? { type: 'radial' } : { type: 'linear', angle } }) });
      b.dataset.angle = angle;
      directions.appendChild(b);
    }
    row('Direction', directions);
    if (!radial) row('Angle of fill', range('fill.angle', 0, 359));
  }

  function text() {
    heading('Text');
    fontList();
    row('Size', range('size', 12, 600));
    row('Spacing', range('spacing', -10, 60));
    if (!current.text.includes('\n')) row('Curve', range('curve', -360, 360));
    heading('Style');
    presets();
    if (!current.fill.c2) row('Colour', colour('fill.c1', 'Colour'));
    gradient();
    heading('Effects');
    row('Outline', range('outline.width', 0, 30), colour('outline.color', 'Outline colour'));
    row('Shadow', toggle('shadow', current.shadow.on, () => ({ shadow: { on: !current.shadow.on } })), colour('shadow.color', 'Shadow colour'));
    if (current.shadow.on) {
      row('Softness', range('shadow.blur', 0, 80));
      row('Offset', range('shadow.dx', -60, 60, 1, 'Left and right'), range('shadow.dy', -60, 60, 1, 'Up and down'));
    }
    row('Glow', range('glow.blur', 0, 80), colour('glow.color', 'Glow colour'));
  }

  const slant = () => row('Slant', range('slant', -45, 45));

  function shape() {
    heading('Shape');
    if (!current.fill.c2) row('Colour', colour('fill.c1', 'Colour'));
    gradient();
    if (current.shape === 'line') row('Thickness', range('h', 1, 100));
    row('Outline', range('outline.width', 0, 40), colour('outline.color', 'Outline colour'));
    row('Opacity', range('opacity', 0, 1, 0.01));
    if (current.shape === 'rect') slant();
  }

  function image() {
    heading('Image');
    row('Zoom', range('zoom', 1, 4, 0.01));
    const panning = FH.editor.panning() === current.id;
    row('Position', el('button', { textContent: panning ? 'Done' : 'Drag picture', className: panning ? 'on' : '', onclick: () => FH.editor.pan(panning ? null : current.id) }));
    const crop = select('crop', [['rect', 'Rectangle'], ['ellipse', 'Circle']]);
    crop.onchange = () => FH.editor.update(current.id, { crop: crop.value }); // rebuilds the panel, as Slant comes and goes
    row('Crop', crop);
    if (current.crop !== 'ellipse') slant();
    heading('Adjust');
    row('Brightness', range('adjust.brightness', -0.6, 0.6, 0.01));
    row('Contrast', range('adjust.contrast', -0.6, 0.6, 0.01));
    row('Saturation', range('adjust.saturation', -1, 1, 0.01));
    row('Blur', range('adjust.blur', 0, 0.5, 0.01));
    row('Tint', range('adjust.tintAmount', 0, 1, 0.01), colour('adjust.tintColor', 'Tint colour'));
    const looks = el('div', { className: 'looks' });
    for (const [value, label] of [['none', 'None'], ['bw', 'Black and white'], ['sepia', 'Sepia'], ['warm', 'Warm'], ['cool', 'Cool'], ['faded', 'Faded']]) {
      const b = el('button', { type: 'button', textContent: label, className: current.filter === value ? 'on' : '', onclick: () => FH.editor.update(current.id, { filter: value }) });
      b.dataset.filter = value;
      looks.appendChild(b);
    }
    heading('Filter');
    add(looks);
    row('', el('button', { textContent: 'Reset adjustments', onclick: () => FH.editor.update(current.id, { adjust: FH.newLayer('image').adjust, filter: 'none' }) }));
  }

  function fade() {
    heading('Fade');
    const { width: W, height: H } = FH.editor.artwork();
    const from = select('from', ['bottom', 'top', 'left', 'right']);
    // A new direction moves the fade to that side, reaching about two thirds of the way across.
    from.onchange = () => {
      const across = from.value === 'left' || from.value === 'right';
      const was = current.from === 'left' || current.from === 'right';
      const reach = across === was ? (across ? current.w : current.h) : Math.round((across ? W : H) * 0.65);
      FH.editor.update(current.id, { from: from.value, ...FH.fadeBox(from.value, reach, W, H) });
    };
    row('From', from);

    const across = current.from === 'left' || current.from === 'right';
    const key = across ? 'w' : 'h';
    const reach = range(key, 20, across ? W : H);
    // The side it comes from stays where it is.
    const low = current.from === 'top' || current.from === 'left';
    const centre = across ? 'x' : 'y';
    const edge = current[centre] + (low ? -1 : 1) * current[key] / 2;
    const apply = record => {
      const patch = { [key]: +reach.value, [centre]: edge + (low ? 1 : -1) * reach.value / 2 };
      current = FH.merge(current, patch);
      FH.editor.update(current.id, patch, { record, panel: false });
    };
    reach.oninput = () => apply(false);
    reach.onchange = () => apply(true);
    row('Reach', reach);
    row('Strength', range('opacity', 0, 1, 0.01));
    row('Colour', colour('color', 'Fade colour'));
  }

  const sections = { text, image, fade, shape };

  // Line items up, or space them out. One item lines up with the artwork.
  function arrange(count) {
    heading('Arrange');
    const bar = items => {
      const box = el('div', { className: 'segmented arrange' });
      for (const [how, title, disabled] of items) {
        const b = el('button', { type: 'button', title, ariaLabel: title, disabled: !!disabled, onclick: () => FH.editor.align(how) });
        b.dataset.how = how;
        b.append(FH.icon(how));
        box.appendChild(b);
      }
      return box;
    };
    row('Align', bar([['left', 'Align left edges'], ['centre', 'Centre across'], ['right', 'Align right edges']]));
    row('', bar([['top', 'Align top edges'], ['middle', 'Centre up and down'], ['bottom', 'Align bottom edges']]));
    if (count > 1) row('Spread', bar([['across', 'Space evenly across', count < 3], ['down', 'Space evenly down', count < 3]]));
  }

  function several(chosen) {
    heading(`${chosen.length} items selected`);
    add(el('p', { className: 'empty', textContent: 'Drag to move them together, or drag a corner to resize them.' }));
    const ids = chosen.map(l => l.id);
    const action = (label, icon, fn) => { const b = el('button', { type: 'button', textContent: label, onclick: () => fn(ids) }); b.prepend(FH.icon(icon)); return b; };
    const buttons = el('div', { className: 'actions' });
    buttons.append(action('Duplicate', 'copy', FH.editor.duplicateMany), action('Delete', 'trash', FH.editor.removeMany));
    add(buttons);
    arrange(chosen.length);
  }

  function show(layer) {
    if (!root) return;
    if (!current || !layer || current.id !== layer.id) FH.colour.close();
    current = Array.isArray(layer) ? null : layer;
    root.innerHTML = '';
    body = null;
    if (Array.isArray(layer)) return several(layer);
    if (!layer) { root.appendChild(el('p', { className: 'empty', textContent: 'Click something on the artwork to edit it.' })); return; }
    if (layer.locked) { root.appendChild(el('p', { className: 'empty', textContent: 'This layer is locked. Unlock it in the layer list to edit it.' })); return; }
    if (sections[layer.type]) sections[layer.type]();
    body = null;
    row('Blend', select('blend', [['normal', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['soft-light', 'Soft light']]));
    row('Angle', range('angle', 0, 359)).classList.add('turn');
    arrange(1);
    body = null;
  }

  function mount(element) {
    root = element;
    FH.editor.onSelect(show);
    show(null);
  }

  return { mount, show };
})();
