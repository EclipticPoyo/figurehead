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
  const sideFade = (w, h, reach, opacity) => fade({ x: reach / 2, y: h / 2, w: reach, h, opacity, from: 'left' });
  const picture = (left, top, w, h, o) => image({ x: left + w / 2, y: top + h / 2, w, h, ...o });
  const box = (left, top, w, h, colour, o) => FH.newLayer('shape', { name: 'Rectangle', x: left + w / 2, y: top + h / 2, w, h, fill: { c1: colour }, ...o });
  const circle = (x, y, size, colour) => FH.newLayer('shape', { name: 'Circle', locked: true, shape: 'ellipse', x, y, w: size, h: size, fill: { c1: colour } });
  // Text placed by its baseline: Fabric centres a line of text this far above it.
  const line = (baseline, o) => text({ y: Math.round(baseline - o.size * 0.314), ...o });
  const title = (baseline, o) => line(baseline, { name: 'Title', text: 'MOVIES', font: 'Anton', size: 190, spacing: 4, align: 'left', x: 70, ...o });
  const browse = (baseline, o) => line(baseline, { name: 'Browse', text: 'BROWSE', font: 'Inter', size: 32, spacing: 9, align: 'left', x: 74, fill: { c1: '#f2f2f2' }, shadow: soft, ...o });

  // Film wording for posters and banners, centred unless told otherwise.
  const words = (baseline, name, str, o) => line(baseline, { name, text: str, x: 500, spacing: 4, ...o });
  const filmTitle = (baseline, o) => words(baseline, 'Title', 'FILM TITLE', o);
  const tagline = (baseline, o) => words(baseline, 'Tagline', 'YOUR TAGLINE HERE', { font: 'Inter', ...o });
  const credits = (baseline, o, [c1, c2] = ['#d6d6d6', '#b4b4b4']) => [
    words(baseline, 'Director', 'A FILM BY DIRECTOR NAME', { font: 'Oswald', size: 24, spacing: 5, fill: { c1 }, ...o }),
    words(baseline + 36, 'Cast', 'STARRING ACTOR ONE  ·  ACTOR TWO  ·  ACTOR THREE', { font: 'Oswald', size: 20, spacing: 3, fill: { c1: c2 }, ...o }),
  ];
  const gold = '#d9b46a';

  // Vaporwave: the picture is a setting sun, striped, over a neon grid running to the horizon.
  const ramp = (...colours) => ({ c1: colours[0], c2: colours[colours.length - 1], angle: 90, stops: colours.map((color, i) => ({ at: i / (colours.length - 1), color })) });
  function vaporwave() {
    const locked = { locked: true }, horizon = 720, depth = 1080 - horizon;
    const paint = (name, left, top, w, h, fill, o) => box(left, top, w, h, fill.c1, { name, fill, ...locked, ...o });
    // Lines fanning out from the middle of the horizon to points along the bottom edge.
    const ray = bottom => {
      const dx = bottom - 960, length = Math.hypot(dx, depth);
      return paint('Grid line', 960 + dx / 2 - length / 2, horizon + depth / 2 - 1.5, length, 3, { c1: '#ff4fd8' }, { angle: Math.round(Math.atan2(depth, dx) * 1800 / Math.PI) / 10, opacity: 0.75 });
    };
    return [
      paint('Sky', 0, 0, 1920, horizon, ramp('#12062e', '#4b1a78', '#c83c9c', '#ff9a8b')),
      circle(960, 450, 620, '#ffd36e'),
      picture(670, 160, 580, 580, { crop: 'ellipse' }),
      // The sun's stripes, thicker toward the horizon, each only as wide as the sun at that height.
      ...[[556, 8, '#a63897'], [600, 12, '#c03f9a'], [646, 17, '#d8599b'], [692, 22, '#ee7e94']].map(([top, h, colour]) => {
        const half = Math.floor(Math.sqrt(310 ** 2 - (top + h / 2 - 450) ** 2));
        return paint('Stripe', 960 - half, top, half * 2, h, { c1: colour });
      }),
      paint('Floor', 0, horizon, 1920, depth, ramp('#3a0d5e', '#0d0221')),
      ...[-1920, -1280, -800, -440, -150, 150, 440, 800, 1280, 1920].map(d => ray(960 + d * 1.15)),
      ...[736, 760, 796, 848, 922, 1024].map(top => paint('Grid line', 0, top, 1920, 3, { c1: '#ff4fd8' }, { opacity: 0.75 })),
      paint('Horizon', 0, horizon - 3, 1920, 6, { c1: '#6ff7ff' }),
      line(96, { name: 'Browse', text: 'BROWSE', font: 'Montserrat', size: 34, spacing: 26, align: 'center', x: 960, fill: { c1: '#6ff7ff' }, glow: { blur: 18, color: '#00d9ff' } }),
      title(975, { align: 'center', x: 960, font: 'Russo One', size: 190, spacing: 14, fill: ramp('#ffffff', '#8ff4ff', '#ff71ce'), outline: { width: 3, color: '#2b0a4f' }, glow: { blur: 30, color: '#ff2fd0' } }),
    ];
  }

  const builtin = [
    // The demo's Style A: title baseline 70 from the bottom, 70 from the left, "BROWSE" above it.
    make('cover', 'classic', 'Classic', [
      full(1920, 1080),
      bottomFade(1920, 1080, 0.65),
      text({ name: 'Browse', text: 'BROWSE', font: 'Inter', size: 32, spacing: 9, align: 'left', x: 74, y: 809, fill: { c1: '#f2f2f2' }, shadow: soft }),
      text({ name: 'Title', text: 'MOVIES', font: 'Anton', size: 190, spacing: 4, align: 'left', x: 70, y: 950 }),
    ]),
    make('cover', 'accent-bar', 'Accent bar', [
      full(1920, 1080),
      bottomFade(1920, 1080, 0.65),
      box(70, 788, 12, 222, '#ffb454'),
      browse(820, { x: 120, fill: { c1: '#ffb454' } }),
      title(1010, { x: 116, size: 180 }),
    ]),
    make('cover', 'centred', 'Centred', [
      full(1920, 1080),
      bottomFade(1920, 1080, 0.65),
      browse(815, { align: 'center', x: 960, spacing: 14 }),
      title(1010, { align: 'center', x: 960, spacing: 8 }),
    ]),
    make('cover', 'side-fade', 'Side fade', [
      full(1920, 1080),
      sideFade(1920, 1080, 1400, 0.88),
      browse(430, { x: 104 }),
      title(640, { x: 100, size: 200 }),
      box(104, 690, 140, 8, '#ffffff'),
    ]),
    make('cover', 'colour-fade', 'Colour fade', [
      full(1920, 1080),
      fade({ x: 960, y: 690, w: 1920, h: 780, color: '#2a0f5c', opacity: 0.95 }),
      browse(820, { fill: { c1: '#d9c8ff' } }),
      title(1010),
    ]),
    make('cover', 'giant', 'Giant type', [
      full(1920, 1080),
      box(0, 0, 1920, 1080, '#000000', { opacity: 0.35, locked: true }),
      title(840, { align: 'center', x: 960, size: 600, spacing: 8, fill: { c1: '#f2f2f2' } }),
    ]),
    make('cover', 'porthole', 'Porthole', [
      circle(1360, 540, 968, '#ff6b4a'),
      circle(1360, 540, 952, '#101014'),
      picture(920, 100, 880, 880, { crop: 'ellipse' }),
      title(600, { text: 'Movies', x: 120, font: 'Poppins', size: 170, spacing: 0 }),
      browse(680, { x: 128, size: 34, spacing: 12, fill: { c1: '#ff6b4a' }, shadow: { on: false } }),
    ], '#101014'),
    make('cover', 'spine', 'Spine', [
      full(1920, 1080),
      box(-300, 0, 920, 1080, '#0e7c7b', { slant: 10.5, opacity: 0.94 }),
      box(440, 0, 260, 1080, '#ffffff', { slant: 10.5 }),
      text({ name: 'Title', text: 'MOVIES', font: 'Oswald', size: 210, spacing: 10, angle: 270, x: 234, y: 660 }),
    ]),
    make('cover', 'quiet-centre', 'Quiet centre', [
      full(1920, 1080),
      box(0, 0, 1920, 1080, '#000000', { opacity: 0.3, locked: true }),
      title(580, { align: 'center', x: 960, font: 'Inter', size: 110, spacing: 42 }),
    ]),
    make('cover', 'small-corner', 'Small corner', [
      full(1920, 1080),
      bottomFade(1920, 1080, 0.48, 0.75),
      box(100, 872, 90, 8, '#ffffff'),
      title(980, { text: 'Movies', x: 96, font: 'Inter', size: 84, spacing: 0 }),
    ]),
    make('cover', 'clean-split', 'Clean split', [
      picture(720, 0, 1200, 1080),
      title(570, { text: 'Movies', x: 100, font: 'Inter', size: 100, spacing: 0 }),
      box(104, 610, 70, 7, '#e0a36b'),
    ], '#16181d'),
    make('cover', 'vaporwave', 'Vaporwave', vaporwave(), '#12062e'),
    make('poster', 'one-sheet', 'Classic one-sheet', [
      full(1000, 1500),
      fade({ x: 500, y: 1100, w: 1000, h: 800, opacity: 0.85 }),
      tagline(140, { size: 30, spacing: 10 }),
      filmTitle(1280, { font: 'Bebas Neue', size: 190 }),
      ...credits(1370),
    ]),
    make('poster', 'quiet', 'Quiet minimal', [
      full(1000, 1500),
      box(0, 0, 1000, 1500, '#000000', { opacity: 0.2, locked: true }),
      filmTitle(170, { font: 'Inter', size: 56, spacing: 22 }),
      words(1430, 'Release', 'COMING SOON', { font: 'Inter', size: 26, spacing: 12 }),
    ]),
    make('poster', 'gilded', 'Gilded epic', [
      full(1000, 1500),
      box(0, 0, 1000, 1500, '#0b0805', { opacity: 0.45, locked: true }),
      box(40, 40, 920, 4, gold),
      box(40, 1456, 920, 4, gold),
      box(40, 44, 4, 1412, gold),
      box(956, 44, 4, 1412, gold),
      filmTitle(1260, { font: 'Cinzel', size: 124, spacing: 6, fill: { c1: '#e9cd8a' } }),
      box(380, 1305, 240, 3, gold),
      ...credits(1370, {}, ['#e9cd8a', '#bfa874']),
    ]),
    make('poster', 'slant', 'Slant split', [
      picture(0, 0, 1000, 1150),
      box(586 - 600, 1401 - 400, 1200, 800, '#111111', { angle: 347.6 }),
      box(500 - 550, 1047 - 17, 1100, 34, '#ffcf33', { angle: 347.6 }),
      filmTitle(1335, { align: 'left', x: 60, size: 190, spacing: 2, fill: { c1: '#ffcf33' } }),
      ...credits(1405, { align: 'left', x: 60 }),
    ], '#111111'),
    make('square', 'classic', 'Classic', [
      full(1000, 1000),
      bottomFade(1000, 1000, 0.6),
      line(810, { name: 'Browse', text: 'BROWSE', font: 'Inter', size: 30, spacing: 9, align: 'left', x: 64, fill: { c1: '#f2f2f2' }, shadow: soft }),
      title(935, { x: 60, size: 140 }),
    ]),
    make('square', 'centred', 'Centred', [
      full(1000, 1000),
      box(0, 0, 1000, 1000, '#000000', { opacity: 0.35, locked: true }),
      title(550, { align: 'center', x: 500, size: 170, spacing: 8 }),
    ]),
    make('thumbnail', 'classic', 'Classic', [
      full(1280, 720),
      bottomFade(1280, 720, 0.65),
      line(540, { name: 'Browse', text: 'EPISODE', font: 'Inter', size: 24, spacing: 7, align: 'left', x: 50, fill: { c1: '#f2f2f2' }, shadow: soft }),
      title(670, { text: 'TITLE', x: 46, size: 130 }),
    ]),
    make('thumbnail', 'centred', 'Centred', [
      full(1280, 720),
      box(0, 0, 1280, 720, '#000000', { opacity: 0.3, locked: true }),
      title(405, { text: 'TITLE', align: 'center', x: 640, size: 150, spacing: 8 }),
    ]),
    make('banner', 'left', 'Left title', [
      full(1000, 185),
      sideFade(1000, 185, 750, 0.88),
      filmTitle(105, { align: 'left', x: 34, font: 'Bebas Neue', size: 86, spacing: 3 }),
      tagline(142, { align: 'left', x: 36, size: 15, spacing: 5 }),
    ]),
    make('banner', 'quiet', 'Quiet minimal', [
      full(1000, 185),
      box(0, 0, 1000, 185, '#000000', { opacity: 0.35, locked: true }),
      filmTitle(108, { font: 'Inter', size: 42, spacing: 18 }),
    ]),
    make('banner', 'neon', 'Neon', [
      full(1000, 185),
      box(0, 0, 1000, 185, '#090320', { opacity: 0.62, locked: true }),
      filmTitle(134, { font: 'Bebas Neue', size: 120, spacing: 10, glow: { blur: 28, color: '#ff2fd0' } }),
    ]),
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
