// Export template: a set's design as one .coverswap file for the Cover Swapper Jellyfin plugin.
// The file is a zip holding below.png (everything under the title), above.png (everything over it) and
// template.json (how to draw the title). The plugin draws each library's own name between the two pictures.
// This file only makes the file; Figurehead never connects to a server.
'use strict';

FH.template = (function () {
  const clear = 'rgba(0,0,0,0)';
  const enc = new TextEncoder();

  const indexOf = (set, id) => set.scene.layers.findIndex(l => l.id === id);

  // A message when the set cannot be exported as a template, otherwise null.
  function check(set) {
    const scene = set.scene, title = FH.sets.titleLayer(scene), picture = FH.sets.pictureLayer(scene);
    if (!title) return 'A template needs a title layer. Add a text layer named Title.';
    if (!picture) return 'A template needs a picture layer to stand in for each library\'s artwork.';
    if (FH.curveOf(title) !== 0) return 'Curved titles are not supported in templates. Set the title\'s curve to 0.';
    if (title.blend !== 'normal') return 'The title must use the Normal blend mode in a template.';
    if (title.fill.type === 'radial') return 'Radial gradients on the title are not supported in templates. Use a linear gradient.';
    const W = set.width, H = set.height, a = ((picture.angle % 360) + 360) % 360;
    const covers = a === 0 && !picture.slant && picture.crop === 'rect'
      && picture.x - picture.w / 2 <= 0.5 && picture.y - picture.h / 2 <= 0.5
      && picture.x + picture.w / 2 >= W - 0.5 && picture.y + picture.h / 2 >= H - 0.5;
    if (!covers) return 'The picture layer must cover the whole cover, unrotated and unslanted, to be swapped for a library\'s artwork.';
    if (indexOf(set, picture.id) > indexOf(set, title.id)) return 'The picture layer must be below the title.';
    return null;
  }

  // The set's scene as artwork containing only some of its layers, on a transparent background.
  const slice = (set, keep) => {
    const scene = structuredClone(set.scene);
    scene.background = clear;
    scene.layers = scene.layers.filter(keep);
    return { v: 1, id: set.id, name: set.name, type: set.type, width: set.width, height: set.height, scene };
  };

  async function build(set, getAsset) {
    const title = FH.sets.titleLayer(set.scene), picture = FH.sets.pictureLayer(set.scene);
    const t = indexOf(set, title.id), p = indexOf(set, picture.id);
    const at = l => indexOf(set, l.id);
    const [below, above] = await Promise.all([
      FH.exportImage(slice(set, l => l.id !== picture.id && at(l) > p && at(l) < t), getAsset, 'png'),
      FH.exportImage(slice(set, l => at(l) > t), getAsset, 'png'),
    ]);
    const placeholder = title.text;
    const json = {
      v: 1, width: set.width, height: set.height,
      title: {
        font: title.font, weight: FH.fontWeight(title.font), size: title.size, x: title.x, y: title.y, angle: title.angle,
        align: title.align, spacing: title.spacing, upper: placeholder === placeholder.toUpperCase() && placeholder !== placeholder.toLowerCase(),
        room: Math.round(FH.sets.room(title, set.width, set.height)),
        fill: { c1: title.fill.c1, c2: title.fill.c2, angle: title.fill.angle, stops: title.fill.stops },
        outline: { ...title.outline },
        shadow: { ...title.shadow },
        glow: { ...title.glow },
      },
    };
    return { json, below, above };
  }

  async function files(set, getAsset) {
    const { json, below, above } = await build(set, getAsset);
    const bytes = async b => new Uint8Array(await b.arrayBuffer());
    return [
      { name: 'template.json', data: enc.encode(JSON.stringify(json, null, 2)) },
      { name: 'below.png', data: await bytes(below) },
      { name: 'above.png', data: await bytes(above) },
    ];
  }

  return { check, build, files };
})();
