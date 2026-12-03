// Settings and effects for the selected layer, always visible on the right.
'use strict';

FH.panel = (function () {
  let root = null, current = null;

  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  function heading(text) { root.appendChild(el('h4', { textContent: text })); }
  function row(label, ...controls) {
    const d = el('div', { className: 'line' });
    d.append(el('span', { textContent: label }), ...controls);
    root.appendChild(d);
    return d;
  }

  const patch = (path, value) => path.split('.').reverse().reduce((v, k) => ({ [k]: v }), value);
  const read = path => path.split('.').reduce((v, k) => v[k], current);
  // Live while sliding (one undo step), committed on release. The panel is not rebuilt under the pointer.
  function set(path, value, record) {
    current = FH.merge(current, patch(path, value));
    FH.editor.update(current.id, patch(path, value), { record, panel: false });
  }

  function input(type, path, props = {}) {
    const i = el('input', { type, ...props });
    if (type === 'color') FH.colour.input(i, read(path) || '#000000');
    else i.value = read(path);
    const value = () => (type === 'range' || type === 'number' ? +i.value : i.value);
    const usable = () => i.value !== '' && !(type === 'number' && !(+i.value > (props.min ?? -Infinity) - 1e-9));
    i.oninput = () => { if (usable()) set(path, value(), false); };
    i.onchange = () => { if (usable()) set(path, value(), true); else FH.editor.commit(); };
    i.dataset.path = path;
    return i;
  }

  function select(path, options) {
    const s = el('select');
    options.forEach(o => s.add(new Option(o, o)));
    s.value = read(path);
    s.onchange = () => set(path, s.value, true);
    s.dataset.path = path;
    return s;
  }

  // One-click text styles. Each sets every style field, so none is left over from the last one.
  const style = (c1, c2, outline, oc, glow, gc) => ({
    fill: { c1, c2 }, outline: { width: outline, color: oc }, glow: { blur: glow, color: gc },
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
    const b = el('button', { textContent: on ? 'On' : 'Off', className: on ? 'on' : '', onclick: () => FH.editor.update(current.id, change()) });
    b.dataset.toggle = name;
    return b;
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
    root.appendChild(grid);
  }

  function text() {
    heading('TEXT');
    root.appendChild(select('font', FH.FONTS.map(f => f.name)));
    row('Size', range('size', 12, 600), colour('fill.c1', 'Colour'));
    row('Spacing', range('spacing', -10, 60));
    heading('EFFECTS');
    presets();
    const second = colour('fill.c2', 'Second colour');
    if (!current.fill.c2) FH.colour.set(second, '#ffd166');
    second.addEventListener('change', () => show(FH.editor.selected()));
    row('Gradient', toggle('gradient', !!current.fill.c2, () => ({ fill: { c2: current.fill.c2 ? null : second.value } })), second);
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
    heading('SHAPE');
    const second = colour('fill.c2', 'Second colour');
    if (!current.fill.c2) FH.colour.set(second, '#ffd166');
    second.addEventListener('change', () => show(FH.editor.selected()));
    row('Colour', colour('fill.c1', 'Colour'));
    row('Gradient', toggle('gradient', !!current.fill.c2, () => ({ fill: { c2: current.fill.c2 ? null : second.value } })), second);
    if (current.shape === 'line') row('Thickness', range('h', 1, 100));
    row('Outline', range('outline.width', 0, 40), colour('outline.color', 'Outline colour'));
    row('Opacity', range('opacity', 0, 1, 0.01));
    if (current.shape === 'rect') slant();
  }

  function image() {
    heading('IMAGE');
    if (!current.assetId) { root.appendChild(el('p', { className: 'empty', textContent: 'Empty slot. Double-click it, or drop a picture on it.' })); slant(); return; }
    row('Zoom', range('zoom', 1, 4, 0.01));
    const panning = FH.editor.panning() === current.id;
    row('Position', el('button', { textContent: panning ? 'Done' : 'Drag picture', className: panning ? 'on' : '', onclick: () => FH.editor.pan(panning ? null : current.id) }));
    slant();
    heading('ADJUST');
    row('Brightness', range('adjust.brightness', -0.6, 0.6, 0.01));
    row('Contrast', range('adjust.contrast', -0.6, 0.6, 0.01));
    row('Saturation', range('adjust.saturation', -1, 1, 0.01));
    row('Blur', range('adjust.blur', 0, 0.5, 0.01));
    row('Tint', range('adjust.tintAmount', 0, 1, 0.01), colour('adjust.tintColor', 'Tint colour'));
    row('', el('button', { textContent: 'Reset adjustments', onclick: () => FH.editor.update(current.id, { adjust: FH.newLayer('image').adjust }) }));
  }

  function fade() {
    heading('FADE');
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

  function show(layer) {
    if (!root) return;
    if (!current || !layer || current.id !== layer.id) FH.colour.close();
    current = layer;
    root.innerHTML = '';
    if (!layer) { root.appendChild(el('p', { className: 'empty', textContent: 'Click something on the artwork to edit it.' })); return; }
    if (layer.locked) { root.appendChild(el('p', { className: 'empty', textContent: 'This layer is locked. Unlock it in the layer list to edit it.' })); return; }
    if (sections[layer.type]) sections[layer.type]();
    row('Angle', range('angle', 0, 359));
  }

  function mount(element) {
    root = element;
    FH.editor.onSelect(show);
    show(null);
  }

  return { mount, show };
})();
