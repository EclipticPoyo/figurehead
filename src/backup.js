// Downloads and backup files.
'use strict';

FH.saveBlob = function (blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

// File name for each title, in order; null if the title leaves nothing usable. Repeats are numbered.
FH.exportNames = function (titles, ext = '.png') {
  const used = new Set();
  return titles.map(title => {
    const stem = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().replace(/[. ]+$/, '')
      .replace(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?=\.|$)/i, '$1_'); // Windows device names
    if (!stem) return null;
    let name = stem;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${stem} (${n})`;
    used.add(name.toLowerCase());
    return name + ext;
  });
};

// Like exportNames, but everything gets a name: unusable ones become "artwork", numbered.
FH.fileNames = (titles, ext) => FH.exportNames(titles.map(t => (FH.exportNames([t])[0] ? t : 'artwork')), ext);

// Minimal zip writer (store only, no compression: PNGs are already compressed).
const CRC_TABLE = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
FH.makeZip = function (files) { // files: [{name, data: Uint8Array}]
  const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, name.length, true);
    parts.push(lh, name, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(ch, name);
    offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((n, p) => n + (p.byteLength ?? p.length), 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
};

// ---- backup file ----
FH.backup = (function () {
  const dataUrl = blob => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

  // Assembled from parts, so a large gallery is never one giant string while it is being written.
  async function create() {
    const without = ({ thumb, thumbAt, ...rest }) => rest;
    const head = {
      app: 'figurehead', v: 1,
      artworks: (await FH.store.all('artworks')).map(without),
      templates: await FH.store.all('templates'),
      sets: (await FH.store.all('sets')).map(without),
    };
    const parts = [JSON.stringify(head).slice(0, -1), ',"assets":['];
    const assets = await FH.store.all('assets');
    for (const [i, a] of assets.entries()) parts.push((i ? ',' : '') + JSON.stringify({ id: a.id, data: await dataUrl(a.blob) }));
    parts.push(']}');
    return new Blob(parts, { type: 'application/json' });
  }

  const bad = why => new Error('Could not load that backup: ' + why + '. Nothing was changed.');

  function toBlob(data) {
    const m = typeof data === 'string' && /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(data);
    if (!m) throw bad('a picture in it is damaged');
    let raw;
    try { raw = atob(m[2]); } catch (e) { throw bad('a picture in it is damaged'); }
    return new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: m[1] });
  }

  const side = n => Number.isFinite(n) && n >= FH.MIN_SIDE && n <= FH.MAX_SIDE;
  const record = x => x && x.v === 1 && typeof x.id === 'string' && typeof x.name === 'string'
    && Object.hasOwn(FH.TYPES, x.type) && side(x.width) && side(x.height) && FH.validScene(x.scene);

  const id = v => v === null || typeof v === 'string';
  const item = i => i && typeof i.id === 'string' && typeof i.title === 'string' && id(i.assetId) && [i.zoom, i.px, i.py].every(Number.isFinite);
  const setRecord = s => record(s) && id(s.titleId) && id(s.pictureId) && Array.isArray(s.items) && s.items.length && s.items.every(item);

  // The whole file is checked before anything is written. Everything gets a new id, so nothing is overwritten.
  async function load(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { throw bad('it is not a backup file'); }
    if (!data || data.app !== 'figurehead') throw bad('it is not a Figurehead backup');
    if (data.v !== 1) throw bad('this backup was made by a newer Figurehead');
    const { artworks, templates, assets, sets = [] } = data; // older backups have no sets
    if (![artworks, templates, assets, sets].every(Array.isArray)) throw bad('parts of the backup are missing');
    for (const entry of [...artworks, ...templates, ...sets]) FH.upgradeScene(entry && entry.scene);
    if (![...artworks, ...templates].every(record) || !sets.every(setRecord)) throw bad('the backup has a damaged entry');

    const ids = new Map(), newAssets = [];
    for (const a of assets) {
      if (!a || typeof a.id !== 'string') throw bad('a picture in it is damaged');
      const id = FH.newId();
      ids.set(a.id, id);
      newAssets.push({ id, blob: toBlob(a.data) });
    }
    const repoint = l => {
      if (!l.assetId) return l;
      if (!ids.has(l.assetId)) throw bad('the backup is missing a picture');
      return { ...l, assetId: ids.get(l.assetId) };
    };
    const renew = entry => ({ ...entry, id: FH.newId(), scene: { ...entry.scene, layers: entry.scene.layers.map(repoint) } });
    const dated = entry => ({ ...renew(entry), updated: Number.isFinite(entry.updated) ? entry.updated : Date.now(), thumb: null, thumbAt: undefined });
    const out = {
      artworks: artworks.map(dated),
      sets: sets.map(s => ({ ...dated(s), items: s.items.map(repoint) })),
      templates: templates.map(t => ({ ...renew(t), builtin: false })),
      assets: newAssets,
    };
    await FH.store.putAll(out);
    return { artworks: out.artworks.length, templates: out.templates.length, sets: out.sets.length };
  }

  return { create, load };
})();
