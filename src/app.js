// Start-up: switches screens and connects the editor to saving.
'use strict';

(function () {
  const $ = id => document.getElementById(id);
  // What is being edited and saved: a set, or a single artwork.
  const current = () => { if (FH.setedit.set()) { FH.setedit.sync(); return FH.setedit.set(); } return FH.editor.artwork(); };
  const VIEWS = { gallery: 'galleryView', branding: 'brandingView', new: 'newView', editor: 'editorView' };
  const memory = new Map(); // pictures of this session, so they still show if saving fails

  const getAsset = async id => memory.get(id) || FH.gallery.getAsset(id);

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message; $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
  }

  FH.icons(document);
  FH.formatSelect($('format'));
  $('mode').onclick = () => FH.theme.toggle();
  FH.editor.mount({ stage: $('stage'), area: $('stageWrap'), layers: $('layers') });
  FH.panel.mount($('right'));
  FH.setedit.mount($('strip'));

  const saver = FH.store.autosave(current, status => {
    $('status').textContent = status;
    $('status').classList.toggle('bad', status.startsWith("Couldn't"));
  }, doc => (doc.items ? 'sets' : 'artworks'));
  const presence = FH.store.presence(() => { $('warning').hidden = false; });

  function view(name) {
    for (const [key, id] of Object.entries(VIEWS)) $(id).hidden = key !== name;
    $('editorBar').hidden = name !== 'editor';
    $('tabGallery').classList.toggle('on', name === 'gallery');
    $('tabNew').classList.toggle('on', name === 'new');
    $('tabBranding').classList.toggle('on', name === 'branding');
    if (name !== 'editor') $('warning').hidden = true;
  }

  function exportButtons(isSet, doc) {
    $('exportSet').hidden = !isSet;
    $('exportLabel').textContent = isSet ? 'Export this cover' : 'Export';
    $('export').classList.toggle('primary', !isSet);
  }

  async function leaveEditor() {
    if (!FH.editor.artwork()) return;
    await saver.flush();
    if (saver.pending() && !await FH.ui.confirm("This artwork couldn't be saved. Leave anyway and lose the latest changes?", { ok: 'Leave', danger: true })) return false;
    saver.drop();
    FH.editor.close();
    FH.setedit.close();
    presence.set(null);
  }

  async function showGallery() {
    if (await leaveEditor() === false) return;
    view('gallery');
    try { await FH.gallery.refresh(); } catch (e) { toast("Couldn't open your saved artwork: " + FH.store.reason(e)); }
  }

  async function showNew() {
    if (await leaveEditor() === false) return;
    view('new');
    FH.gallery.showNew($('newView'), async artwork => { await openArtwork(artwork); saver.touch(); await saver.flush(); },
      () => FH.setnew.show($('newView'), createSet));
  }

  async function createSet(set, assets) {
    for (const asset of assets) { memory.set(asset.id, asset.blob); await FH.store.put('assets', asset); }
    await FH.store.put('sets', set);
    await openSet(set);
  }

  async function openSet(set) {
    if (await leaveEditor() === false) return;
    const fresh = await FH.store.get('sets', set.id).catch(() => null) || set;
    view('editor');
    exportButtons(true, fresh);
    $('artName').value = fresh.name;
    $('status').textContent = '';
    $('warning').hidden = true;
    await FH.setedit.open(fresh, getAsset);
    presence.set(fresh.id);
  }

  async function showBranding() {
    if (await leaveEditor() === false) return;
    view('branding');
  }

  async function openArtwork(artwork) {
    if (await leaveEditor() === false) return;
    const fresh = await FH.store.get('artworks', artwork.id).catch(() => null) || artwork;
    view('editor');
    exportButtons(false, fresh);
    $('artName').value = fresh.name;
    $('status').textContent = '';
    $('warning').hidden = true;
    await FH.editor.open(fresh, getAsset);
    presence.set(fresh.id);
  }

  FH.gallery.mount($('galleryView'), { othersOpen: () => presence.othersExist(), onReset: () => saver.drop(), onOpen: openArtwork, onOpenSet: openSet, onNew: showNew });
  FH.branding.mount($('brandingView'));
  $('tabBranding').onclick = showBranding;
  $('tabGallery').onclick = showGallery;
  $('tabNew').onclick = showNew;

  FH.editor.onChange(saver.touch);
  FH.editor.onAsset(async asset => {
    memory.set(asset.id, asset.blob);
    try { await FH.store.put('assets', asset); } catch (e) { toast("Couldn't save that picture: " + FH.store.reason(e)); }
  });
  FH.editor.onHistory(() => { $('undo').disabled = !FH.editor.canUndo(); $('redo').disabled = !FH.editor.canRedo(); });
  FH.editor.onMessage(toast);

  $('saveTemplate').onclick = async () => {
    const a = current();
    try {
      const name = (await FH.ui.prompt('Save as a new template named', await FH.templates.freeName(a.name)) || '').trim();
      if (!name) return;
      const template = FH.templates.fromArtwork(a, await FH.templates.freeName(name.slice(0, 60)));
      await FH.templates.save(template);
      toast(`Saved as "${template.name}". Find it under + New.`);
    }
    catch (e) { toast("Couldn't save the template: " + FH.store.reason(e)); }
  };

  $('undo').onclick = () => FH.editor.undo();
  $('redo').onclick = () => FH.editor.redo();
  $('artName').oninput = e => { current().name = e.target.value; saver.touch(); };
  $('addText').onclick = () => {
    const a = FH.editor.artwork();
    const layer = FH.newLayer('text', { x: a.width / 2, y: a.height / 2, size: Math.round(Math.min(a.width / 8, a.height * 0.5)) });
    FH.editor.add(layer);
    FH.editor.startTyping(layer.id);
  };

  $('addFade').onclick = () => FH.addFade();
  $('addShape').onclick = () => { $('shapes').hidden = !$('shapes').hidden; };
  for (const button of $('shapes').children) button.onclick = () => { $('shapes').hidden = true; FH.addShape(button.dataset.shape); };

  let pickSlot = null;
  function pickImage(slotId) { pickSlot = slotId; $('file').click(); }
  $('addImage').onclick = () => {
    pickImage(null); // the first empty slot takes it, if there is one
  };
  $('file').onchange = async () => {
    const f = $('file').files[0]; $('file').value = '';
    if (f) try { await FH.editor.addImage(f, pickSlot); } catch (e) { toast(e.message); }
  };
  FH.editor.onPick(pickImage);

  $('exportSet').onclick = async () => {
    FH.setedit.sync();
    const set = FH.setedit.set(), format = FH.format();
    const bare = set.pictureId ? set.items.filter(i => !i.assetId).map(i => i.title) : [];
    if (bare.length && !await FH.ui.confirm(`These covers have no picture: ${bare.join(', ')}. Export anyway?`, { ok: 'Export' })) return;
    try { FH.saveBlob(FH.makeZip(await FH.setedit.files(set, getAsset, format)), FH.fileNames([set.name], '.zip')[0]); }
    catch (e) { toast(e.message); }
  };

  // The open cover, or the open set's design, as a .coverswap template for the Cover Swapper plugin.
  // A refused design says why; Figurehead only makes the file and never connects to a server.
  $('exportTemplate').onclick = async () => {
    const isSet = !!FH.setedit.set();
    if (isSet) FH.setedit.sync();
    const design = isSet ? FH.setedit.set() : FH.editor.artwork();
    const problem = FH.template.check(design);
    if (problem) { FH.ui.alert(problem); return; }
    try { FH.saveBlob(FH.makeZip(await FH.template.files(design, getAsset)), FH.fileNames([design.name], '.coverswap')[0]); }
    catch (e) { toast("Couldn't export the template: " + e.message); }
  };

  $('export').onclick = async () => {
    const a = FH.editor.artwork();
    const format = FH.format();
    try { FH.saveBlob(await FH.exportImage(a, getAsset, format), FH.fileNames([a.name], FH.FORMATS[format].ext)[0]); }
    catch (e) { toast(e.message); }
  };

  // Save at once when the tab is hidden or closed.
  const saveNow = () => { saver.flush(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
  addEventListener('pagehide', saveNow);
  addEventListener('beforeunload', e => { if (saver.pending()) { saveNow(); e.preventDefault(); } });

  showGallery().then(async () => {
    if (!await presence.othersExist()) await FH.store.pruneAssets();
  }).catch(e => console.error(e));
  FH.app = { openArtwork, openSet, showGallery, showNew };
  // Lets the test page, which can't look inside a file:// frame, check that start-up finished.
  addEventListener('message', e => { if (e.data && e.data.figurehead === 'status?') e.source.postMessage({ figurehead: 'status', ready: true }, '*'); });
})();
