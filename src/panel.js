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
    i.value = read(path);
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

  function text() {
    heading('TEXT');
    root.appendChild(select('font', FH.FONTS.map(f => f.name)));
    row('Size', input('range', 'size', { min: 12, max: 600 }), input('color', 'fill.c1', { title: 'Colour' }));
    row('Spacing', input('range', 'spacing', { min: -10, max: 60, step: 1 }));
  }

  function image() {
    heading('IMAGE');
    if (!current.assetId) { root.appendChild(el('p', { className: 'empty', textContent: 'Empty slot. Double-click it, or drop a picture on it.' })); return; }
    row('Zoom', input('range', 'zoom', { min: 1, max: 4, step: 0.01 }));
    const panning = FH.editor.panning() === current.id;
    row('Position', el('button', { textContent: panning ? 'Done' : 'Drag picture', className: panning ? 'on' : '', onclick: () => FH.editor.pan(panning ? null : current.id) }));
  }

  const sections = { text, image };

  function show(layer) {
    if (!root) return;
    current = layer;
    root.innerHTML = '';
    if (!layer) { root.appendChild(el('p', { className: 'empty', textContent: 'Click something on the artwork to edit it.' })); return; }
    if (layer.locked) { root.appendChild(el('p', { className: 'empty', textContent: 'This layer is locked. Unlock it in the layer list to edit it.' })); return; }
    if (sections[layer.type]) sections[layer.type]();
  }

  function mount(element) {
    root = element;
    FH.editor.onSelect(show);
    show(null);
  }

  return { mount, show };
})();
