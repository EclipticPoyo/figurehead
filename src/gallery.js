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
  async function thumbnail(a, img, kind) {
    if (!a.thumb || a.thumbAt !== a.updated) {
      // A set is pictured by its first cover.
      a.thumb = await FH.thumbnail(a.items ? FH.sets.artworkFor(a, a.items[0]) : a, getAsset);
      a.thumbAt = a.updated;
      const stored = await FH.store.get(kind, a.id);
      if (stored && stored.updated === a.updated) await FH.store.put(kind, { ...stored, thumb: a.thumb, thumbAt: a.thumbAt });
    }
    const url = URL.createObjectURL(a.thumb);
    urls.push(url);
    img.src = url;
  }

  function card(a) {
    const kind = a.items ? 'sets' : 'artworks';
    const img = el('img', { alt: a.name, onclick: () => (a.items ? handlers.onOpenSet(a) : handlers.onOpen(a)) });
    const act = (label, icon, fn) => {
      const button = el('button', { textContent: label, onclick: async () => {
        try { await fn(); } catch (e) { FH.ui.alert("Couldn't save: " + FH.store.reason(e)); }
      } });
      button.prepend(FH.icon(icon));
      return button;
    };
    const tick = el('input', { type: 'checkbox', className: 'tick', title: 'Select for export', ariaLabel: 'Select ' + a.name, checked: chosen.has(a.id),
      onchange: () => { tick.checked ? chosen.add(a.id) : chosen.delete(a.id); syncSelection(); } });
    const node = el('div', { className: 'card' }, tick,
      el('div', { className: 'shot' }, img),
      el('div', { className: 'name', textContent: a.name }),
      el('div', { className: 'type', textContent: a.items ? `Set · ${a.items.length} cover${a.items.length > 1 ? 's' : ''}` : `${typeName(a.type)} · ${a.width}×${a.height}` }),
      el('div', { className: 'actions' },
        act('Rename', 'pencil', async () => {
          const name = (await FH.ui.prompt('New name', a.name) || '').trim();
          if (!name) return;
          await FH.store.put(kind, { ...await FH.store.get(kind, a.id), name: name.slice(0, 60) });
          await refresh();
        }),
        act('Duplicate', 'copy', async () => {
          const source = await FH.store.get(kind, a.id);
          await FH.store.put(kind, { ...source, id: FH.newId(), name: `${source.name} copy`.slice(0, 60), updated: Date.now(), thumbAt: undefined, thumb: null });
          await refresh();
        }),
        act('Delete', 'trash', async () => {
          if (!await FH.ui.confirm(`Delete "${a.name}"? This can't be undone.`, { ok: 'Delete', danger: true })) return;
          await FH.store.del(kind, a.id);
          await refresh();
        })));
    node.dataset.id = a.id;
    thumbnail(a, img, kind).catch(e => console.error(e));
    return node;
  }

  let exportButton = null;
  function syncSelection() { exportButton.disabled = !chosen.size; }

  async function exportSelected() {
    const picked = [...await FH.store.all('artworks'), ...await FH.store.all('sets')].filter(a => chosen.has(a.id)).sort((a, b) => b.updated - a.updated);
    // A ticked set gives one file for each of its covers.
    const items = picked.flatMap(a => (a.items ? a.items.map(item => FH.sets.artworkFor(a, item)) : [a]));
    const format = FH.format(), names = FH.fileNames(items.map(a => a.name), FH.FORMATS[format].ext), files = [];
    for (const [i, a] of items.entries()) {
      const image = await FH.exportImage(a, getAsset, format);
      files.push({ name: names[i], data: new Uint8Array(await image.arrayBuffer()) });
    }
    if (files.length) FH.saveBlob(FH.makeZip(files), 'figurehead-artwork.zip');
  }

  // Everything Figurehead keeps in this browser. Other sites on the same address keep their own.
  async function resetAll() {
    if (await handlers.othersOpen?.()) return FH.ui.alert('Close other Figurehead tabs first, or they could save their work back.');
    const yes = await FH.ui.confirm("Delete all your artwork, sets, templates, pictures and settings in this browser? This can't be undone. Back up first if you want to keep anything.",
      { ok: 'Delete everything', danger: true, careful: true });
    if (!yes) return;
    handlers.onReset?.();
    await FH.store.clear();
    try { for (const key of Object.keys(localStorage)) if (key.startsWith('figurehead-')) localStorage.removeItem(key); } catch (e) { /* storage blocked */ }
    // A fresh start also forgets what the open page still holds.
    if (handlers.reload) handlers.reload(); else location.reload();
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
        FH.ui.alert(`Added ${added.artworks} artwork, ${added.sets} sets and ${added.templates} templates from the backup.`);
      } catch (e) { FH.ui.alert(e.message.startsWith('Could not load') ? e.message : "Couldn't save: " + FH.store.reason(e)); }
    };
    const report = fn => async () => { try { await fn(); } catch (e) { FH.ui.alert(e.message); } };
    exportButton = el('button', { textContent: 'Export selected (.zip)', onclick: report(exportSelected) });
    syncSelection();
    const reset = el('button', { textContent: 'Reset all data', title: 'Delete everything Figurehead has saved in this browser', className: 'primary danger', onclick: report(resetAll) });
    reset.prepend(FH.icon('trash'));
    return el('div', { className: 'toolbar' }, FH.formatSelect(), exportButton,
      el('button', { textContent: 'Back up', title: 'Download all artwork and templates as one file', onclick: report(async () => FH.saveBlob(await FH.backup.create(), 'figurehead-backup.json')) }),
      el('button', { textContent: 'Load backup', title: 'Add the contents of a backup file', onclick: () => file.click() }),
      reset, file);
  }

  async function refresh() {
    const items = [...await FH.store.all('artworks'), ...await FH.store.all('sets')].sort((a, b) => b.updated - a.updated);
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

  // One card on the New screen: a preview that picks it, and its name.
  function startCard(name, preview, pick) {
    return el('div', { className: 'template' },
      el('button', { className: 'pick', title: 'Start from ' + name, onclick: pick }, preview),
      el('span', { textContent: name }));
  }

  function templateCard(t, onCreate, redraw) {
    const img = el('img', { alt: '' });
    FH.thumbnail(t, getAsset, 480).then(blob => {
      img.onload = () => URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
    }).catch(e => console.error(e));
    const card = startCard(t.name, el('div', { className: 'preview' }, img), () => onCreate(FH.templates.instantiate(t)));
    if (!t.builtin) {
      card.append(el('button', { className: 'remove', textContent: 'Delete', onclick: async () => {
        if (!await FH.ui.confirm(`Delete the template "${t.name}"?`, { ok: 'Delete', danger: true })) return;
        await FH.templates.remove(t.id);
        redraw();
      } }));
    }
    return card;
  }

  // The New screen: pick what you are making, then what to start from.
  let newType = 'cover', newTicket = 0;
  async function showNew(element, onCreate, onSet) {
    const ticket = ++newTicket;
    const type = newType, size = FH.TYPES[type];
    const redraw = () => showNew(element, onCreate, onSet);

    const types = el('div', { className: 'types' }, ...Object.keys(FH.TYPES).map(t => {
      const shape = el('i');
      shape.style.aspectRatio = `${FH.TYPES[t].w} / ${FH.TYPES[t].h}`;
      const button = el('button', { onclick: () => { newType = t; redraw(); } },
        el('span', { className: 'shape' }, shape),
        el('b', { textContent: typeName(t) }),
        el('small', { textContent: t === 'custom' ? 'your size' : `${FH.TYPES[t].w}×${FH.TYPES[t].h}` }));
      button.dataset.type = t;
      button.setAttribute('aria-pressed', String(t === type));
      return button;
    }));

    const starts = el('div', { className: 'starts' });
    starts.dataset.type = type;
    element.innerHTML = '';
    element.append(el('div', { className: 'new' }, el('h3', { textContent: 'What are you making?' }), types));
    const page = element.firstChild;
    if (onSet) {
      // A little stack of covers, so the card reads as "several at once".
      const stack = el('span', { className: 'stack', ariaHidden: 'true' }, el('i'), el('i'), el('i'));
      page.prepend(el('div', { className: 'setStart' },
        el('button', { type: 'button', onclick: () => { newTicket++; onSet(); } }, stack,
          el('span', { className: 'words' },
            el('b', { textContent: 'Make a set' }),
            el('small', { textContent: 'Matching covers for all your libraries at once: list the titles, add your pictures, export them together.' })),
          el('span', { className: 'go', textContent: 'Start' }))),
        el('p', { className: 'or', textContent: 'Or make a single piece' }));
    }

    if (type === 'custom') {
      const side = (value, label) => el('input', { type: 'number', value, min: FH.MIN_SIDE, max: FH.MAX_SIDE, ariaLabel: label });
      const w = side(size.w, 'Width'), h = side(size.h, 'Height');
      page.append(el('h3', { textContent: 'Size in pixels' }), el('div', { className: 'customsize' },
        w, el('span', { textContent: '×' }), h,
        el('button', { className: 'primary', textContent: 'Create', onclick: () => onCreate(FH.newArtwork('custom', { w: w.value, h: h.value })) })));
    } else {
      const blank = el('div', { className: 'preview blank', textContent: 'Blank' });
      starts.append(startCard('Blank', blank, () => onCreate(FH.newArtwork(type))));
      page.append(el('h3', { textContent: 'Start from' }));
    }
    page.append(starts);

    // Without storage the built-ins still work.
    const list = await FH.templates.list(type).catch(() => FH.templates.builtin.filter(t => t.type === type));
    if (ticket !== newTicket) return;
    if (type === 'custom' && list.length) page.insertBefore(el('h3', { textContent: 'Or start from your templates' }), starts);
    starts.append(...list.map(t => templateCard(t, onCreate, redraw)));
  }

  return { mount, refresh, showNew, getAsset };
})();
