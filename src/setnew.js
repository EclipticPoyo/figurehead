// The "Make a set" screen: titles, a template and a batch of pictures.
'use strict';

FH.setnew = (function () {
  let state = null;
  const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
  const typeName = t => t[0].toUpperCase() + t.slice(1);

  async function readable(file) {
    if (!file.type.startsWith('image/')) throw new Error('That file is not an image.');
    const url = URL.createObjectURL(file), img = new Image();
    try {
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not read that image.')); img.src = url; });
    } catch (e) { URL.revokeObjectURL(url); throw e; }
    return url;
  }

  function show(element, onCreate) {
    if (state) state.drop();
    const urls = [];
    const s = state = {
      titles: [], pictures: [], // pictures: {id, blob, name, url}
      chosen: [], // the picture for each title, or null
      template: null, type: 'cover', ticket: 0,
      drop() { urls.forEach(URL.revokeObjectURL); },
    };
    const getAsset = async id => { const p = s.pictures.find(p => p.id === id); return p && p.blob; };

    const name = el('input', { type: 'text', id: 'setName', value: 'Libraries', maxLength: 60 });
    const box = el('textarea', { id: 'setTitles', rows: 6, value: 'Movies\nSeries\nAnime\nMusic' });
    const type = el('select', { id: 'setType' }, ...Object.keys(FH.TYPES).filter(t => t !== 'custom').map(t => new Option(`${typeName(t)} ${FH.TYPES[t].w}×${FH.TYPES[t].h}`, t)));
    const templates = el('div', { className: 'setTemplates' });
    const files = el('input', { type: 'file', id: 'setFiles', accept: 'image/*', multiple: true, hidden: true });
    const drop = el('button', { type: 'button', className: 'setDrop', textContent: 'Drop your pictures here, or click to choose', onclick: () => files.click() });
    const msg = el('p', { id: 'setMsg', role: 'status' });
    const slots = el('div', { className: 'slots' });
    const tray = el('div', { className: 'tray' });
    const create = el('button', { type: 'button', className: 'primary', id: 'setCreate', textContent: 'Create set' });

    const design = () => s.template && FH.sets.create(s.template, name.value.trim() || 'Set', s.titles);

    // Pictures already paired stay put; the rest are matched to the empty titles.
    function pair(titles) {
      const same = titles.length === s.titles.length;
      const kept = titles.map((t, i) => (same ? s.chosen[i] : s.chosen[s.titles.indexOf(t)]) || null);
      const empty = titles.map((t, i) => i).filter(i => !kept[i]);
      const spare = s.pictures.filter(p => !kept.includes(p));
      const found = FH.sets.matchFiles(empty.map(i => titles[i]), spare.map(p => p.name));
      empty.forEach((i, n) => { if (found.assigned[n] !== null) kept[i] = spare[found.assigned[n]]; });
      s.titles = titles; s.chosen = kept;
    }

    // Dropping a picture on a title swaps the two; on the tray, it leaves the title empty.
    function place(picture, over) {
      const from = s.chosen.indexOf(picture);
      if (over.classList.contains('slot')) {
        const index = +over.dataset.title, there = s.chosen[index];
        s.chosen[index] = picture;
        if (from >= 0 && from !== index) s.chosen[from] = there;
      } else if (from >= 0) s.chosen[from] = null;
      preview();
    }
    // Followed with pointer events, so a whole card can be picked up, by mouse or finger.
    const grip = (node, picture) => {
      node.classList.add('grip');
      node.onpointerdown = down => {
        if (down.button !== 0) return;
        down.preventDefault(); // or the browser starts dragging the image itself
        let ghost = null, over = null;
        const under = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot, .tray') || null;
        const light = next => { over?.classList.remove('over'); over = next; over?.classList.add('over'); };
        const move = e => {
          if (e.pointerId !== down.pointerId || (!ghost && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 5)) return;
          if (!ghost) {
            ghost = el('img', { src: picture.url, alt: '', className: 'dragGhost' });
            document.body.appendChild(ghost);
          }
          Object.assign(ghost.style, { left: e.clientX + 'px', top: e.clientY + 'px' });
          light(under(e));
        };
        const end = e => {
          if (e.pointerId !== down.pointerId) return;
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', end);
          document.removeEventListener('pointercancel', end);
          const to = e.type === 'pointerup' && ghost && under(e);
          ghost?.remove();
          light(null);
          if (to && state === s && element.contains(to)) place(picture, to);
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', end);
        document.addEventListener('pointercancel', end);
      };
    };

    function preview() {
      const ticket = ++s.ticket, set = design();
      create.disabled = !set || !s.titles.length;
      slots.innerHTML = '';
      s.titles.forEach((title, i) => {
        const picture = s.chosen[i], img = el('img', { alt: '' });
        const slot = el('div', { className: 'slot' }, img, el('span', { textContent: title }));
        slot.dataset.title = i;
        if (picture) grip(slot, picture);
        slots.appendChild(slot);
        if (!set) return;
        set.items[i].assetId = picture ? picture.id : null;
        FH.thumbnail(FH.sets.artworkFor(set, set.items[i]), getAsset, 320).then(blob => {
          if (s.ticket !== ticket) return;
          const url = URL.createObjectURL(blob);
          img.onload = () => URL.revokeObjectURL(url);
          img.src = url;
          if (picture) img.classList.add('has');
        }).catch(e => console.error(e));
      });
      const spare = s.pictures.filter(p => !s.chosen.includes(p));
      tray.innerHTML = '';
      tray.append(el('span', { textContent: spare.length ? 'Spare pictures: drag one onto a title' : 'Drag a picture here to take it off a title' }),
        ...spare.map(p => { const img = el('img', { src: p.url, alt: p.name, title: p.name }); grip(img, p); return img; }));
      tray.hidden = !s.pictures.length;
    }

    async function addFiles(list) {
      msg.textContent = '';
      for (const file of list) {
        try {
          const url = await readable(file);
          urls.push(url);
          s.pictures.push({ id: FH.newId(), blob: file, name: file.name, url });
        } catch (e) { msg.textContent = e.message; }
      }
      if (state !== s) return;
      pair(s.titles);
      preview();
    }

    async function pickType() {
      s.type = type.value;
      const all = await FH.templates.list(s.type).catch(() => FH.templates.builtin.filter(t => t.type === s.type));
      if (state !== s || s.type !== type.value) return;
      const usable = all.filter(FH.sets.usable);
      s.template = usable[0] || null;
      templates.innerHTML = '';
      templates.append(...usable.map(t => {
        const img = el('img', { alt: '' });
        FH.thumbnail(t, FH.gallery.getAsset, 240).then(blob => {
          const url = URL.createObjectURL(blob);
          img.onload = () => URL.revokeObjectURL(url);
          img.src = url;
        }).catch(e => console.error(e));
        const button = el('button', { type: 'button', className: 'pick', onclick: () => {
          s.template = t;
          for (const other of templates.children) other.setAttribute('aria-pressed', String(other === button));
          preview();
        } }, img, el('span', { textContent: t.name }));
        button.setAttribute('aria-pressed', String(t === s.template));
        return button;
      }));
      preview();
    }

    const lines = () => box.value.split('\n').map(t => t.trim().slice(0, 60)).filter(Boolean);
    box.oninput = () => { pair(lines()); preview(); };
    type.onchange = pickType;
    files.onchange = () => { const list = [...files.files]; files.value = ''; addFiles(list); };
    drop.ondragover = e => e.preventDefault();
    drop.ondrop = e => { e.preventDefault(); e.stopPropagation(); addFiles([...e.dataTransfer.files]); };
    create.onclick = async () => {
      const set = design();
      if (!set || !s.titles.length) return;
      set.items.forEach((item, i) => { item.assetId = s.chosen[i] ? s.chosen[i].id : null; });
      const assets = s.chosen.filter(Boolean).map(p => ({ id: p.id, blob: p.blob }));
      create.disabled = true;
      try {
        // In the order the pictures were added.
        await onCreate(set, assets.sort((a, b) => s.pictures.findIndex(p => p.id === a.id) - s.pictures.findIndex(p => p.id === b.id)));
      } catch (e) { msg.textContent = "Couldn't save: " + FH.store.reason(e); create.disabled = false; }
    };

    element.innerHTML = '';
    element.append(el('div', { className: 'new setnew' },
      el('h3', { textContent: 'Make a set' }),
      el('div', { className: 'setForm' },
        el('label', {}, 'Name of the set', name),
        el('label', {}, 'Titles, one per line', box),
        el('label', {}, 'Type', type)),
      el('h3', { textContent: 'Template' }), templates,
      el('h3', { textContent: 'Pictures' }), drop, files, msg,
      el('p', { className: 'empty', textContent: 'A file named like a title goes to it; the others fill in order. Drag pictures to swap them.' }),
      slots, tray,
      el('div', { className: 'setActions' }, create)));
    s.titles = lines(); s.chosen = s.titles.map(() => null);
    create.disabled = true;
    return pickType();
  }

  return { show };
})();
