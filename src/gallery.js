// The gallery of saved artwork and the New screen.
'use strict';

FH.gallery = (function () {
  let root = null, handlers = null, urls = [];
  const chosen = new Set(); // ids ticked for export

  const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
  const typeName = t => t[0].toUpperCase() + t.slice(1);
  const getAsset = async id => { const a = await FH.store.get('assets', id); return a && a.blob; };

  function mount(element, h) { root = element; handlers = h; }

  // Thumbnails are made when the gallery is shown, so saving stays instant.
  async function thumbnail(a, img) {
    if (!a.thumb || a.thumbAt !== a.updated) {
      a.thumb = await FH.thumbnail(a, getAsset);
      a.thumbAt = a.updated;
      const stored = await FH.store.get('artworks', a.id);
      if (stored && stored.updated === a.updated) await FH.store.put('artworks', { ...stored, thumb: a.thumb, thumbAt: a.thumbAt });
    }
    const url = URL.createObjectURL(a.thumb);
    urls.push(url);
    img.src = url;
  }

  function card(a) {
    const img = el('img', { alt: a.name, onclick: () => handlers.onOpen(a) });
    const act = (label, fn) => el('button', { textContent: label, onclick: async () => {
      try { await fn(); } catch (e) { alert("Couldn't save: " + FH.store.reason(e)); }
    } });
    const tick = el('input', { type: 'checkbox', className: 'tick', title: 'Select for export', ariaLabel: 'Select ' + a.name, checked: chosen.has(a.id),
      onchange: () => { tick.checked ? chosen.add(a.id) : chosen.delete(a.id); syncSelection(); } });
    const node = el('div', { className: 'card' }, tick,
      el('div', { className: 'shot' }, img),
      el('div', { className: 'name', textContent: a.name }),
      el('div', { className: 'type', textContent: `${typeName(a.type)} · ${a.width}×${a.height}` }),
      el('div', { className: 'actions' },
        act('Rename', async () => {
          const name = (prompt('New name', a.name) || '').trim();
          if (!name) return;
          await FH.store.put('artworks', { ...await FH.store.get('artworks', a.id), name: name.slice(0, 60) });
          await refresh();
        }),
        act('Duplicate', async () => {
          const source = await FH.store.get('artworks', a.id);
          await FH.store.put('artworks', { ...source, id: FH.newId(), name: `${source.name} copy`.slice(0, 60), updated: Date.now(), thumbAt: undefined, thumb: null });
          await refresh();
        }),
        act('Delete', async () => {
          if (!confirm(`Delete "${a.name}"? This can't be undone.`)) return;
          await FH.store.del('artworks', a.id);
          await refresh();
        })));
    node.dataset.id = a.id;
    thumbnail(a, img).catch(e => console.error(e));
    return node;
  }

  let exportButton = null;
  function syncSelection() { exportButton.disabled = !chosen.size; }

  async function exportSelected() {
    const items = (await FH.store.all('artworks')).filter(a => chosen.has(a.id)).sort((a, b) => b.updated - a.updated);
    const names = FH.fileNames(items.map(a => a.name)), files = [];
    for (const [i, a] of items.entries()) {
      const png = await FH.exportPng(a, getAsset);
      files.push({ name: names[i], data: new Uint8Array(await png.arrayBuffer()) });
    }
    if (files.length) FH.saveBlob(FH.makeZip(files), 'figurehead-artwork.zip');
  }

  function toolbar() {
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
    file.onchange = async () => {
      const picked = file.files[0];
      file.value = '';
      if (!picked) return;
      try {
        const added = await FH.backup.load(picked);
        await refresh();
        alert(`Added ${added.artworks} artwork and ${added.templates} templates from the backup.`);
      } catch (e) { alert(e.message.startsWith('Could not load') ? e.message : "Couldn't save: " + FH.store.reason(e)); }
    };
    const report = fn => async () => { try { await fn(); } catch (e) { alert(e.message); } };
    exportButton = el('button', { textContent: 'Export selected (.zip)', onclick: report(exportSelected) });
    syncSelection();
    return el('div', { className: 'toolbar' }, exportButton,
      el('button', { textContent: 'Back up', title: 'Download all artwork and templates as one file', onclick: report(async () => FH.saveBlob(await FH.backup.create(), 'figurehead-backup.json')) }),
      el('button', { textContent: 'Load backup', title: 'Add the contents of a backup file', onclick: () => file.click() }),
      file);
  }

  async function refresh() {
    const items = (await FH.store.all('artworks')).sort((a, b) => b.updated - a.updated);
    urls.forEach(URL.revokeObjectURL); urls = [];
    root.innerHTML = '';
    for (const id of chosen) if (!items.some(a => a.id === id)) chosen.delete(id);
    root.append(toolbar());
    if (!items.length) {
      root.append(el('div', { className: 'nothing' },
        el('p', { textContent: 'Nothing here yet.' }),
        el('button', { className: 'primary', textContent: '+ New', onclick: () => handlers.onNew() })));
      return;
    }
    root.append(el('div', { className: 'cards' }, ...items.map(card)));
  }

  function templateCard(t, onCreate, redraw) {
    const img = el('img', { alt: t.name });
    FH.thumbnail(t, getAsset, 480).then(blob => {
      img.onload = () => URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
    }).catch(e => console.error(e));
    const card = el('div', { className: 'template' },
      el('button', { className: 'pick', title: 'Use ' + t.name, onclick: () => onCreate(FH.templates.instantiate(t)) }, img),
      el('span', { textContent: t.name }));
    if (!t.builtin) {
      card.append(el('button', { textContent: 'Delete', onclick: async () => {
        if (!confirm(`Delete the template "${t.name}"?`)) return;
        await FH.templates.remove(t.id);
        redraw();
      } }));
    }
    return card;
  }

  // The New screen: a type, then a template or a blank canvas.
  let newTicket = 0;
  async function showNew(element, onCreate) {
    const ticket = ++newTicket;
    const rows = {};
    element.innerHTML = '';
    for (const type of ['cover', 'poster', 'banner', 'custom']) {
      const size = FH.TYPES[type];
      const row = el('div', { className: 'choices' });
      const heading = el('h3', { textContent: type === 'custom' ? 'Custom size' : `${typeName(type)} · ${size.w}×${size.h}` });
      if (type === 'custom') {
        const side = (value, label) => el('input', { type: 'number', value, min: FH.MIN_SIDE, max: FH.MAX_SIDE, ariaLabel: label });
        const w = side(size.w, 'Width'), h = side(size.h, 'Height');
        row.append(w, el('span', { textContent: '×' }), h,
          el('button', { textContent: 'Create', onclick: () => onCreate(FH.newArtwork('custom', { w: w.value, h: h.value })) }));
      } else {
        const blank = el('button', { className: 'blank', textContent: 'Blank', onclick: () => onCreate(FH.newArtwork(type)) });
        blank.style.aspectRatio = `${size.w} / ${size.h}`;
        row.append(blank);
      }
      row.dataset.type = type;
      rows[type] = row;
      element.append(heading, row);
    }
    for (const [type, row] of Object.entries(rows)) {
      // Without storage the built-ins still work.
      const list = await FH.templates.list(type).catch(() => FH.templates.builtin.filter(t => t.type === type));
      if (ticket !== newTicket) return;
      row.append(...list.map(t => templateCard(t, onCreate, () => showNew(element, onCreate))));
    }
  }

  return { mount, refresh, showNew, getAsset };
})();
