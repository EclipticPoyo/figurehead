// Built-in and user templates: a size plus layers, with empty slots where pictures go.
'use strict';

FH.templates = (function () {
  const image = o => FH.newLayer('image', o);
  const text = o => FH.newLayer('text', o);
  const fade = o => FH.newLayer('fade', o);
  const soft = { on: true, blur: 10, dx: 0, dy: 2, color: '#000000' };

  function make(type, key, name, layers, background = '#16161c') {
    const { w, h } = FH.TYPES[type];
    layers.forEach((l, i) => { l.id = `${type}-${key}-${i}`; });
    return { v: 1, id: `builtin-${type}-${key}`, name, type, width: w, height: h, scene: { background, layers }, builtin: true };
  }
  const full = (w, h) => image({ x: w / 2, y: h / 2, w, h });
  const bottomFade = (w, h, share, opacity = 0.85) => fade({ x: w / 2, y: h - h * share / 2, w, h: h * share, opacity });

  const builtin = [
    // Style A, as drawn by the demo: title baseline 70 from the bottom, 70 from the left, "BROWSE" above it.
    make('cover', 'style-a', 'Style A', [
      full(1920, 1080),
      bottomFade(1920, 1080, 0.65),
      text({ name: 'Browse', text: 'BROWSE', font: 'Inter', size: 32, spacing: 9, align: 'left', x: 74, y: 809, fill: { c1: '#f2f2f2' }, shadow: soft }),
      text({ name: 'Title', text: 'MOVIES', font: 'Anton', size: 190, spacing: 4, align: 'left', x: 70, y: 950 }),
    ]),
    make('cover', 'centred', 'Centred', [
      full(1920, 1080),
      fade({ x: 960, y: 540, w: 1920, h: 1080, opacity: 0.6 }),
      text({ name: 'Title', text: 'SERIES', font: 'Bebas Neue', size: 300, spacing: 14, x: 960, y: 560, shadow: { on: true, blur: 30, dx: 0, dy: 8, color: '#000000' } }),
    ]),
    make('cover', 'neon', 'Neon', [
      full(1920, 1080),
      bottomFade(1920, 1080, 0.7, 0.9),
      text({ name: 'Title', text: 'ANIME', font: 'Russo One', size: 210, spacing: 6, x: 960, y: 880, glow: { blur: 40, color: '#ff3df0' } }),
    ]),
    make('poster', 'classic', 'Classic', [
      full(1000, 1500),
      bottomFade(1000, 1500, 0.5, 0.92),
      text({ name: 'Title', text: 'MOVIES', font: 'Anton', size: 200, spacing: 4, x: 500, y: 1330 }),
    ]),
    make('poster', 'framed', 'Framed', [
      image({ x: 500, y: 640, w: 880, h: 1160 }),
      text({ name: 'Title', text: 'COLLECTION', font: 'Cinzel', size: 100, spacing: 8, x: 500, y: 1360, fill: { c1: '#f3e2b3' } }),
    ], '#15120d'),
    make('poster', 'headline', 'Headline', [
      full(1000, 1500),
      fade({ x: 500, y: 750, w: 1000, h: 1500, opacity: 0.55 }),
      text({ name: 'Title', text: 'ANIME', font: 'League Gothic', size: 380, x: 500, y: 750, fill: { c1: '#ffe29a', c2: '#ff5f6d' }, shadow: { on: true, blur: 20, dx: 0, dy: 10, color: '#000000' } }),
    ]),
    make('banner', 'left', 'Left title', [
      full(1000, 185),
      fade({ x: 500, y: 92.5, w: 1000, h: 185, opacity: 0.8 }),
      text({ name: 'Title', text: 'MOVIES', font: 'Anton', size: 100, spacing: 3, align: 'left', x: 32, y: 120 }),
    ]),
    make('banner', 'centred', 'Centred', [
      full(1000, 185),
      text({ name: 'Title', text: 'SERIES', font: 'Bebas Neue', size: 150, spacing: 10, x: 500, y: 100, outline: { width: 4, color: '#111111' } }),
    ]),
    make('banner', 'split', 'Split', [
      image({ x: 710, y: 92.5, w: 580, h: 185 }),
      text({ name: 'Title', text: 'MUSIC', font: 'Montserrat', size: 72, spacing: 4, align: 'left', x: 34, y: 94, fill: { c1: '#ffffff', c2: '#4fc3ff' } }),
    ], '#101522'),
  ];

  async function list(type) {
    const own = (await FH.store.all('templates')).filter(t => t.type === type).sort((a, b) => a.name.localeCompare(b.name));
    return [...builtin.filter(t => t.type === type), ...own];
  }

  function instantiate(template) {
    const a = FH.newArtwork(template.type, { w: template.width, h: template.height });
    a.width = template.width; a.height = template.height;
    a.name = template.name;
    a.scene = structuredClone(template.scene);
    a.scene.layers.forEach(l => { l.id = FH.newId(); });
    return a;
  }

  function fromArtwork(artwork, name) {
    const scene = structuredClone(artwork.scene);
    scene.layers = scene.layers.map(l => {
      const copy = { ...l, id: FH.newId() };
      return l.type === 'image' ? { ...copy, name: 'Image', assetId: null, zoom: 1, px: 0.5, py: 0.5 } : copy;
    });
    return { v: 1, id: FH.newId(), name, type: artwork.type, width: artwork.width, height: artwork.height, scene, builtin: false };
  }

  // A name no template has yet, so a saved one is never mistaken for a default or an earlier save.
  async function freeName(wanted) {
    const taken = new Set([...builtin, ...await FH.store.all('templates')].map(t => t.name.toLowerCase()));
    let name = wanted;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${wanted} ${n}`;
    return name;
  }

  const save = template => FH.store.put('templates', template);

  async function remove(id) {
    if (builtin.some(t => t.id === id)) throw new Error("Built-in templates can't be deleted.");
    await FH.store.del('templates', id);
  }

  return { builtin, list, instantiate, fromArtwork, freeName, save, remove };
})();
