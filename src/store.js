// Saved artwork, templates and pictures in the browser (IndexedDB), plus autosave.
'use strict';

FH.store = (function () {
  const KINDS = ['artworks', 'templates', 'assets', 'sets', 'settings'];
  let db = null, opening = null;

  const request = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  function open(dbName = 'figurehead') {
    if (db) db.close();
    db = null;
    opening = new Promise((resolve, reject) => {
      const r = indexedDB.open(dbName, 2);
      // Only what is missing, so an older database keeps everything it holds.
      r.onupgradeneeded = () => KINDS.filter(k => !r.result.objectStoreNames.contains(k)).forEach(k => r.result.createObjectStore(k, { keyPath: 'id' }));
      r.onsuccess = () => {
        const opened = r.result;
        // A newer Figurehead in another tab needs this one to let go.
        opened.onversionchange = () => { opened.close(); if (db === opened) { db = null; opening = null; } };
        db = opened; resolve();
      };
      r.onerror = () => reject(r.error);
    });
    return opening;
  }

  // Runs synchronously when the database is already open, so a save started while the tab closes gets through.
  function run(kind, mode, op) {
    if (!db) return (opening || open()).then(() => run(kind, mode, op));
    return new Promise((resolve, reject) => {
      const tx = db.transaction(kind, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('the browser refused the write'));
      const r = op(tx.objectStore(kind));
      r.onsuccess = () => { result = r.result; };
    });
  }

  const put = async (kind, obj) => { await run(kind, 'readwrite', s => s.put(obj)); };
  const get = (kind, id) => run(kind, 'readonly', s => s.get(id));
  const all = kind => run(kind, 'readonly', s => s.getAll());
  const del = (kind, id) => run(kind, 'readwrite', s => s.delete(id));

  // All or nothing: one transaction across every kind.
  async function putAll(records) {
    if (!db) await (opening || open());
    await new Promise((resolve, reject) => {
      const tx = db.transaction(KINDS, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('the browser refused the write'));
      try {
        for (const kind of KINDS) for (const item of records[kind] || []) tx.objectStore(kind).put(item);
      } catch (e) { tx.abort(); reject(e); }
    });
  }

  // Empties every kind, all or nothing.
  async function clear() {
    if (!db) await (opening || open());
    await new Promise((resolve, reject) => {
      const tx = db.transaction(KINDS, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('the browser refused the write'));
      for (const kind of KINDS) tx.objectStore(kind).clear();
    });
  }

  const reason = e => (e && e.name === 'QuotaExceededError' ? 'storage is full' : (e && e.message) || 'unknown error');

  function autosave(getArtwork, onStatus = () => {}, kindOf = () => 'artworks') {
    let timer = null, dirty = null, queue = Promise.resolve();
    function flush() {
      clearTimeout(timer); timer = null;
      const artwork = dirty;
      if (!artwork) return queue;
      dirty = null;
      artwork.updated = Date.now();
      let write;
      try { write = put(kindOf(artwork), artwork); } catch (e) { write = Promise.reject(e); }
      queue = write.then(() => onStatus('Saved'), e => {
        dirty = dirty || artwork; // try again with the next change
        onStatus("Couldn't save: " + reason(e));
      });
      return queue;
    }
    function touch() {
      const artwork = getArtwork();
      if (!artwork) return;
      dirty = artwork;
      onStatus('Saving…');
      clearTimeout(timer);
      timer = setTimeout(flush, 500);
    }
    // Forget a pending save, for an artwork that is being deleted.
    const drop = () => { clearTimeout(timer); dirty = null; };
    return { touch, flush, drop, pending: () => !!dirty };
  }

  // Removes pictures nothing refers to. Only safe when no other tab is open (it may still undo back to one).
  async function pruneAssets() {
    const assets = await run('assets', 'readonly', s => s.getAllKeys());
    const used = new Set();
    for (const kind of ['artworks', 'templates', 'sets']) {
      for (const item of await all(kind)) for (const l of [...item.scene.layers, ...(item.items || [])]) if (l.assetId) used.add(l.assetId);
    }
    for (const id of assets) if (!used.has(id)) await del('assets', id);
  }

  // Tells this tab when the same artwork is open somewhere else.
  function presence(onWarn) {
    const channel = new BroadcastChannel('figurehead');
    let current = null, pong = null;
    channel.onmessage = ({ data }) => {
      if (data.type === 'ping') channel.postMessage({ type: 'pong' });
      else if (data.type === 'pong') { if (pong) pong(); }
      else if (current && data.id === current) {
        if (data.type === 'open') channel.postMessage({ type: 'also', id: current });
        onWarn();
      }
    };
    return {
      set(id) { current = id; if (id) channel.postMessage({ type: 'open', id }); },
      othersExist: () => new Promise(resolve => {
        const timer = setTimeout(() => { pong = null; resolve(false); }, 300);
        pong = () => { clearTimeout(timer); pong = null; resolve(true); };
        channel.postMessage({ type: 'ping' });
      }),
      close() { channel.close(); },
    };
  }

  return { open, clear, putAll, put, get, all, del, autosave, pruneAssets, presence, reason };
})();
