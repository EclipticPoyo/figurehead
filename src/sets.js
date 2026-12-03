// A set: one shared design and a list of covers, each with its own title and picture. All pure.
'use strict';

FH.sets = (function () {
  const PICTURE = ['assetId', 'zoom', 'px', 'py'];
  const byId = (scene, id) => scene.layers.find(l => l.id === id) || null;

  const titleLayer = scene => {
    const texts = scene.layers.filter(l => l.type === 'text');
    return texts.find(l => l.name === 'Title') || texts.sort((a, b) => b.size - a.size)[0] || null;
  };
  const pictureLayer = scene => scene.layers.find(l => l.type === 'image') || null;
  const usable = template => !!titleLayer(template.scene) && !!pictureLayer(template.scene);

  const newItem = (title, assetId = null) => ({ id: FH.newId(), title, assetId, zoom: 1, px: 0.5, py: 0.5 });

  function create(template, name, titles) {
    const scene = structuredClone(template.scene);
    scene.layers.forEach(l => { l.id = FH.newId(); });
    FH.upgradeScene(scene);
    const title = titleLayer(scene), picture = pictureLayer(scene);
    if (picture) Object.assign(picture, { assetId: null, zoom: 1, px: 0.5, py: 0.5 });
    return {
      v: 1, id: FH.newId(), name, type: template.type, width: template.width, height: template.height, scene,
      titleId: title && title.id, pictureId: picture && picture.id,
      items: titles.map(t => newItem(t)), updated: Date.now(), thumb: null,
    };
  }

  // A placeholder written all in capitals means the titles are too.
  const shown = (placeholder, title) => (placeholder === placeholder.toUpperCase() && placeholder !== placeholder.toLowerCase() ? title.toUpperCase() : title);

  // One cover of the set as ordinary artwork.
  function artworkFor(set, item) {
    const scene = structuredClone(set.scene);
    const title = byId(scene, set.titleId), picture = byId(scene, set.pictureId);
    if (title) Object.assign(title, { text: shown(title.text, item.title), fit: true });
    if (picture) for (const k of PICTURE) picture[k] = item[k];
    return { v: 1, id: set.id, name: item.title, type: set.type, width: set.width, height: set.height, scene, updated: set.updated, thumb: null };
  }

  // Takes an edited cover back: its words and picture go to the item, everything else to the design.
  function absorb(set, itemId, edited) {
    const item = set.items.find(i => i.id === itemId);
    const scene = structuredClone(edited), was = set.scene;
    const title = byId(scene, set.titleId), picture = byId(scene, set.pictureId);
    if (title) {
      const before = byId(was, set.titleId);
      // While the title layer is deleted there is no placeholder to restore, so the layer's own text stays.
      const placeholder = before ? before.text : set.placeholder ?? title.text;
      if (item && title.text !== shown(placeholder, item.title)) item.title = title.text;
      title.text = placeholder;
      delete title.fit;
    } else {
      const before = byId(was, set.titleId);
      if (before) set.placeholder = before.text;
    }
    if (picture) {
      if (item) for (const k of PICTURE) item[k] = picture[k];
      const before = byId(was, set.pictureId);
      Object.assign(picture, { assetId: null, zoom: 1, px: 0.5, py: 0.5, name: before ? before.name : 'Image' });
    }
    set.scene = scene;
  }

  // How wide a title may be before it has to shrink, along the direction of its text.
  function room(l, W, H) {
    const margin = Math.round(W * 0.036);
    const angle = ((l.angle % 360) + 360) % 360;
    const turned = angle === 90 || angle === 270;
    const size = turned ? H : W, at = turned ? l.y : l.x;
    if (l.align !== 'left') return Math.max(1, 2 * (Math.min(at, size - at) - margin));
    return Math.max(1, (angle === 270 ? at : size - at) - margin);
  }

  const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  // Pairs picture files with titles: first by name, then whatever is left in order.
  function matchFiles(titles, names) {
    const stems = names.map(n => plain(n.replace(/\.[^.]*$/, ''))), used = new Set();
    const assigned = titles.map(() => null);
    const take = (title, file) => { assigned[title] = file; used.add(file); };
    // The longest titles choose first, so "Anime Movies" is not claimed by "Movies".
    titles.map((t, i) => [plain(t), i]).filter(([t]) => t).sort((a, b) => b[0].length - a[0].length).forEach(([t, i]) => {
      const file = stems.findIndex((s, f) => !used.has(f) && s.includes(t));
      if (file >= 0) take(i, file);
    });
    const left = names.map((n, f) => f).filter(f => !used.has(f));
    assigned.forEach((file, i) => { if (file === null && left.length) take(i, left.shift()); });
    return { assigned, spare: names.map((n, f) => f).filter(f => !used.has(f)) };
  }

  return { matchFiles, newItem, titleLayer, pictureLayer, usable, create, artworkFor, absorb, room };
})();
