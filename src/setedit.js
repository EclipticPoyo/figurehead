// Editing a set: the editor shows one cover at a time, and the strip under it switches between them.
'use strict';

FH.setedit = (function () {
  let root = null, set = null, view = null, shown = null, getAsset = null, dragged = null, timer = null;
  const thumbs = new Map(); // item id -> { key, url }

  const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
  const find = id => set.items.find(i => i.id === id) || null;

  // Takes what the editor holds back into the set.
  const sync = () => { if (set) FH.sets.absorb(set, shown, view.scene); };
  function build() {
    const next = FH.sets.artworkFor(set, find(shown));
    view.name = next.name;
    view.scene = next.scene;
  }

  // Undo remembers the whole set and which cover was being edited.
  const history = {
    take() {
      sync();
      return JSON.stringify({ scene: set.scene, items: set.items, placeholder: set.placeholder, shown });
    },
    put(string) {
      const was = JSON.parse(string);
      Object.assign(set, { scene: was.scene, items: was.items, placeholder: was.placeholder });
      shown = was.shown;
      build();
    },
    get pictureId() { return set && set.pictureId; },
    // Deleting the layer every cover writes into deserves a warning.
    async mayRemove(ids) {
      const lost = [ids.includes(set.titleId) && 'title', ids.includes(set.pictureId) && 'picture'].filter(Boolean);
      return !lost.length || FH.ui.confirm(`Every cover loses its ${lost.join(' and ')}. Undo brings it back.`, { ok: 'Delete', danger: true });
    },
  };

  async function open(next, assets) {
    close();
    set = next; getAsset = assets; shown = set.items[0].id;
    view = FH.sets.artworkFor(set, set.items[0]);
    root.hidden = false;
    await FH.editor.open(view, getAsset, history);
    draw();
  }

  function close() {
    set = null; view = null; shown = null;
    clearTimeout(timer);
    thumbs.forEach(t => URL.revokeObjectURL(t.url));
    thumbs.clear();
    if (root) { root.hidden = true; root.innerHTML = ''; }
  }

  async function show(id) {
    if (!set || id === shown || !find(id)) return;
    FH.editor.endTyping();
    FH.editor.commit();
    shown = id;
    build();
    await FH.editor.reload();
    draw();
  }

  // A change to the list of covers, as one undo step.
  async function transact(fn) {
    if (!set) return;
    FH.editor.endTyping();
    await FH.editor.transact(() => { fn(); build(); });
    draw();
  }

  const add = title => transact(() => { const item = FH.sets.newItem(title); set.items.push(item); shown = item.id; });
  const rename = (id, title) => transact(() => { find(id).title = title; });
  const move = (id, index) => transact(() => {
    const from = set.items.findIndex(i => i.id === id);
    const [item] = set.items.splice(from, 1);
    set.items.splice(Math.max(0, Math.min(set.items.length, index)), 0, item);
  });
  // The last cover stays: delete the set instead.
  function remove(id) {
    if (!set || set.items.length < 2 || !find(id)) return Promise.resolve();
    return transact(() => {
      const at = set.items.findIndex(i => i.id === id);
      set.items.splice(at, 1);
      if (shown === id) shown = set.items[Math.min(at, set.items.length - 1)].id;
    });
  }

  // The cover becomes an ordinary artwork, looking as it does in the set.
  async function detach(id) {
    if (!set || set.items.length < 2 || !find(id)) return null;
    await show(id);
    await FH.editor.ready();
    sync();
    const artwork = FH.sets.artworkFor(set, find(id));
    artwork.id = FH.newId(); artwork.updated = Date.now();
    const title = artwork.scene.layers.find(l => l.id === set.titleId);
    if (title) {
      const object = FH.editor.canvas().getObjects().find(o => o.layerId === title.id);
      const k = (object && object.fitScale) || 1;
      if (k < 1) {
        title.size *= k; title.spacing *= k; title.outline.width *= k; title.glow.blur *= k;
        for (const key of ['blur', 'dx', 'dy']) title.shadow[key] *= k;
      }
      delete title.fit;
    }
    artwork.scene.layers.forEach(l => { l.id = FH.newId(); });
    await FH.store.put('artworks', artwork);
    await remove(id);
    return artwork;
  }

  // Every cover as a picture file, named from its title.
  async function files(which, assets, format) {
    const names = FH.fileNames(which.items.map(i => i.title), FH.FORMATS[format].ext), out = [];
    for (const [i, item] of which.items.entries()) {
      const image = await FH.exportImage(FH.sets.artworkFor(which, item), assets, format);
      out.push({ name: names[i], data: new Uint8Array(await image.arrayBuffer()) });
    }
    return out;
  }

  // The set's design as a .coverswap template for the Cover Swapper plugin; refused with a reason when the design cannot be one.
  async function exportTemplate() {
    sync();
    const problem = FH.template.check(set);
    if (problem) { FH.ui.alert(problem); return; }
    try { FH.saveBlob(FH.makeZip(await FH.template.files(set, getAsset)), FH.fileNames([set.name], '.coverswap')[0]); }
    catch (e) { FH.ui.alert("Couldn't export the template: " + (e && e.message || e)); }
  }

  // ---- the strip ----
  async function thumbnail(item, img) {
    const artwork = FH.sets.artworkFor(set, item), key = JSON.stringify(artwork.scene);
    let have = thumbs.get(item.id);
    if (have && have.url) img.src = have.url;
    if (have && have.key === key) return;
    have = { key, url: have && have.url };
    thumbs.set(item.id, have);
    const blob = await FH.thumbnail(artwork, getAsset, 200);
    if (thumbs.get(item.id) !== have) return;
    if (have.url) URL.revokeObjectURL(have.url);
    have.url = URL.createObjectURL(blob);
    const now = root.querySelector(`.cover[data-id="${item.id}"] img`);
    if (now) now.src = have.url;
  }

  function draw() {
    if (!set) return;
    sync();
    const index = set.items.findIndex(i => i.id === shown), alone = set.items.length < 2;
    const covers = set.items.map(item => {
      const img = el('img', { alt: '' });
      const button = el('button', { type: 'button', className: 'cover' + (item.id === shown ? ' on' : ''), title: item.title, draggable: true, onclick: () => show(item.id) },
        img, el('span', { textContent: item.title }));
      button.dataset.id = item.id;
      button.ondragstart = e => { dragged = item.id; e.dataTransfer.setData('text/plain', ''); };
      button.ondragover = e => { if (dragged) e.preventDefault(); };
      button.ondrop = e => {
        if (!dragged) return;
        e.preventDefault(); e.stopPropagation();
        move(dragged, set.items.findIndex(i => i.id === item.id));
        dragged = null;
      };
      button.ondragend = () => { dragged = null; };
      thumbnail(item, img).catch(e => console.error(e));
      return button;
    });
    const ask = async (message, value) => ((await FH.ui.prompt(message, value)) || '').trim().slice(0, 60);
    const action = (name, label, fn, disabled) => {
      const b = el('button', { type: 'button', textContent: label, disabled: !!disabled, onclick: fn });
      b.dataset.act = name;
      return b;
    };
    const scroll = root.querySelector('.covers')?.scrollLeft || 0;
    root.innerHTML = '';
    root.append(
      el('p', { textContent: 'Words in the title, the picture and its position apply to this cover. Everything else applies to all.' }),
      el('div', { className: 'covers' }, ...covers,
        action('add', '+ Add', async () => { const title = await ask('Title of the new cover', ''); if (title) add(title); })),
      el('div', { className: 'acts' },
        action('rename', 'Rename', async () => { const id = shown, title = await ask('Title', find(id).title); if (title) rename(id, title); }),
        action('back', '← Move', () => move(shown, index - 1), index === 0),
        action('on', 'Move →', () => move(shown, index + 1), index === set.items.length - 1),
        action('remove', 'Remove', () => remove(shown), alone),
        action('template', 'Export template', exportTemplate),
        action('detach', 'Detach', async () => {
          const id = shown;
          if (!await FH.ui.confirm(`Make "${find(id).title}" a separate artwork and take it out of this set?`, { ok: 'Detach' })) return;
          try { await detach(id); } catch (e) { FH.ui.alert("Couldn't save: " + FH.store.reason(e)); }
        }, alone)));
    root.querySelector('.covers').scrollLeft = scroll;
  }

  function mount(element) {
    root = element;
    root.className = 'strip';
    root.hidden = true;
    // The strip follows the editor, a moment behind so that dragging stays smooth.
    FH.editor.onChange(() => { if (set) { clearTimeout(timer); timer = setTimeout(draw, 250); } });
    FH.editor.onHistory(() => { if (set) { clearTimeout(timer); timer = setTimeout(draw, 250); } });
  }

  return { files, mount, open, close, show, add, rename, move, remove, detach, sync, set: () => set, shown: () => shown };
})();
