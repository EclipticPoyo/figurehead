// Server branding: five images from one logo and a server name. Ported unchanged from the demo.
// Uses neither Fabric nor the saved gallery.
'use strict';

FH.branding = (function () {
  const FONT_LIST = FH.FONTS.filter(f => f.name !== 'Inter');
  const FONT = { banner: 'Anton' };
  const fontCss = (name, size) => {
    const f = FONT_LIST.find(x => x.name === name) || FONT_LIST[0];
    return `${f.w} ${size}px "${f.name}", Impact, sans-serif`;
  };
  function spaced(ctx, text, x, y, spacing) {
    for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + spacing; }
  }
  async function fontsReady() {
    try { await document.fonts.load(fontCss(FONT.banner, 220)); } catch (e) {}
  }

  // <colour-helpers>
  const DARK_PAGE = '#101216', LIGHT_PAGE = '#f2f2f2', TILE_DARK = '#14161c';
  function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgbToHex(r, g, b) { return '#' + [r, g, b].map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join(''); }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hslToRgb(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }
  function luminance(hex) {
    const [r, g, b] = hexToRgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // Same hue and saturation, lightness shifted away from the background until `target` contrast is met.
  function readableOn(hex, bg, target) {
    if (contrast(hex, bg) >= target) return { hex, adjusted: false };
    const lightBg = luminance(bg) > 0.5, fallback = lightBg ? '#16181d' : '#ffffff';
    const [h, s, l] = rgbToHsl(...hexToRgb(hex));
    if (s < 0.1) return { hex: fallback, adjusted: true };
    for (let i = 1; i <= 100; i++) {
      const nl = lightBg ? l - i / 100 : l + i / 100;
      if (nl < 0 || nl > 1) break;
      const c = rgbToHex(...hslToRgb(h, s, nl));
      if (contrast(c, bg) >= target) return { hex: c, adjusted: true };
    }
    return { hex: fallback, adjusted: true };
  }
  function pickTile(hex) { return contrast(hex, TILE_DARK) < 3 ? LIGHT_PAGE : TILE_DARK; }
  // </colour-helpers>

  // ---- Branding renderer: one path for previews and export ----
  const BRAND_OUT = {
    icon: { w: 536, h: 536, file: 'icon-transparent.png', label: 'Icon Transparent' },
    favicon: { w: 256, h: 256, file: 'favicon.png', label: 'Favicon' },
    bannerLight: { w: 1302, h: 378, file: 'banner-light.png', label: 'Banner Light' },
    bannerDark: { w: 1302, h: 378, file: 'banner-dark.png', label: 'Banner Dark' },
    splash: { w: 3840, h: 2160, file: 'splash.png', label: 'Splash' },
  };
  function logoDims(img) { return [img.naturalWidth || 1024, img.naturalHeight || 1024]; } // SVG may report 0

  // Recolour by alpha: fit the logo inside a square (no crop), then fill through its transparency.
  function tintLogo(img, hex, size) {
    const c = document.createElement('canvas'); c.width = c.height = Math.max(1, Math.round(size));
    const x = c.getContext('2d'), [iw, ih] = logoDims(img), sc = Math.min(c.width / iw, c.height / ih);
    const dw = iw * sc, dh = ih * sc;
    x.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = hex; x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // Per-output colour: {hex, auto} (auto = the tool changed it); favicon also carries its tile.
  function resolveColours(b) {
    const o = b.over, c = b.colour;
    const tile = o.tile || pickTile(c);
    const pick = (k, r) => o[k] ? { hex: o[k], auto: false } : { hex: r.hex, auto: r.adjusted };
    return {
      icon: o.icon ? { hex: o.icon, auto: false } : { hex: c, auto: false },
      favicon: { ...pick('favicon', readableOn(c, tile, 3)), tile, tileAuto: !o.tile && tile !== TILE_DARK },
      bannerLight: pick('bannerLight', readableOn(c, DARK_PAGE, 4.5)),
      bannerDark: pick('bannerDark', readableOn(c, LIGHT_PAGE, 4.5)),
      splash: pick('splash', readableOn(c, DARK_PAGE, 4.5)),
    };
  }

  function drawBranding(ctx, w, h, kind, b, res) {
    const k = w / BRAND_OUT[kind === 'splash' ? 'bannerLight' : kind].w; // splash reuses the banner layout
    ctx.clearRect(0, 0, w, h);
    if (!b.img) return;
    if (kind === 'icon') { ctx.drawImage(tintLogo(b.img, res.hex, w), 0, 0, w, h); return; }
    if (kind === 'favicon') {
      const r = 0.22 * w;
      ctx.fillStyle = res.tile; ctx.beginPath(); ctx.roundRect(0, 0, w, h, r); ctx.fill();
      const s = w * 0.8; ctx.drawImage(tintLogo(b.img, res.hex, s), (w - s) / 2, (h - s) / 2, s, s);
      return;
    }
    if (kind === 'splash') { ctx.fillStyle = DARK_PAGE; ctx.fillRect(0, 0, w, h); } // then the banner layout, scaled up
    const label = b.name.trim().toUpperCase(), logo = 300 * k, gap = 40 * k;
    let sp = 10 * k;
    let fs = 220 * k, tw = 0;
    const measure = () => {
      ctx.font = fontCss(FONT.banner, fs);
      tw = [...label].reduce((n, ch) => n + ctx.measureText(ch).width, 0) + sp * Math.max(0, [...label].length - 1);
    };
    if (label) {
      measure();
      const avail = w - 120 * k - logo - gap;
      if (tw > avail) { const f = avail / tw; fs *= f; sp *= f; measure(); } // spacing shrinks with the font
    }
    const group = label ? logo + gap + tw : logo, x0 = (w - group) / 2;
    ctx.drawImage(tintLogo(b.img, res.hex, logo), x0, (h - logo) / 2, logo, logo);
    if (label) {
      ctx.fillStyle = res.hex; ctx.textBaseline = 'alphabetic';
      const asc = ctx.measureText(label).actualBoundingBoxAscent;
      spaced(ctx, label, x0 + logo + gap, h / 2 + asc / 2, sp);
    }
  }

  async function renderBrandBlob(kind, b) {
    await fontsReady();
    const { w, h } = BRAND_OUT[kind], c = document.createElement('canvas'); c.width = w; c.height = h;
    drawBranding(c.getContext('2d'), w, h, kind, b, resolveColours(b)[kind]);
    return new Promise(res => c.toBlob(res, 'image/png'));
  }

  // ---- Logo input ----
  // Samples the image at <=256px: `opaque` = (almost) no transparency, `multicolour` = visibly more than one colour.
  function inspectLogo(img) {
    const [iw, ih] = logoDims(img), sc = Math.min(1, 256 / Math.max(iw, ih));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(iw * sc)); c.height = Math.max(1, Math.round(ih * sc));
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let clear = 0, solid = 0, lo = [255, 255, 255], hi = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 250) clear++;
      if (d[i + 3] > 200) { solid++; for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], d[i + j]); hi[j] = Math.max(hi[j], d[i + j]); } }
    }
    const multicolour = solid > 0 && Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) > 40;
    return { opaque: clear < d.length / 4 * 0.01, multicolour, size: Math.min(iw, ih) };
  }

  function loadLogoFile(f) {
    return new Promise((resolve, reject) => {
      if (!f || !f.type.startsWith('image/')) return reject(new Error('That file is not an image.'));
      const img = new Image();
      img.onload = () => {
        const info = inspectLogo(img), [iw, ih] = logoDims(img), warnings = [];
        if (info.opaque) return reject(new Error("This image has no transparency, so it can't be recoloured. Use a transparent, single-colour PNG or SVG."));
        if (info.size < 536) warnings.push(`Logo is ${iw}×${ih}; the 536×536 icon will look soft. Use at least 1024×1024.`);
        if (iw !== ih) warnings.push("Logo isn't square; it is fitted inside the square without cropping.");
        if (info.multicolour) warnings.push('Logo has more than one colour; it will be flattened to one colour.');
        resolve({ img, warnings });
      };
      img.onerror = () => reject(new Error('Could not read that image.'));
      img.src = URL.createObjectURL(f);
    });
  }

  const defaults = (img = null) => ({ img, name: 'Helm', colour: '#ffffff', over: { icon: null, favicon: null, bannerLight: null, bannerDark: null, splash: null, tile: null } });
  const brand = defaults();
  const brandPanels = {};
  let root = null;
  const $ = sel => root.querySelector(sel);

  // ---- remembering the inputs. Without storage the tab still works, it just forgets. ----
  let logo = null, saveTimer = null, saving = Promise.resolve(), restoring = Promise.resolve(), touched = false;
  function flush() {
    if (!saveTimer) return saving;
    clearTimeout(saveTimer); saveTimer = null;
    const record = { id: 'branding', logo: logo && logo.blob, logoName: logo && logo.name, name: brand.name, colour: brand.colour, over: { ...brand.over }, font: FONT.banner };
    saving = saving.then(() => FH.store.put('settings', record)).catch(e => console.warn(e));
    return saving;
  }
  function remember() {
    touched = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 300);
  }
  const DROP_TEXT = 'Drop your logo here or click to choose';
  function showInputs() {
    $('#brandName').value = brand.name;
    FH.colour.set($('#brandColour'), brand.colour);
    $('#brandFont').value = FONT.banner;
    $('#logoDrop').firstChild.textContent = brand.img && logo ? `Logo loaded: ${logo.name}. Drop another to replace it.` : DROP_TEXT;
  }
  async function restore() {
    const saved = await FH.store.get('settings', 'branding');
    if (!saved || touched) return;
    const loaded = saved.logo ? await loadLogoFile(new File([saved.logo], saved.logoName || 'logo', { type: saved.logo.type })) : null;
    if (touched) return; // something was typed or dropped meanwhile
    Object.assign(brand, { name: saved.name, colour: saved.colour, over: { ...defaults().over, ...saved.over }, img: loaded && loaded.img });
    logo = saved.logo ? { blob: saved.logo, name: saved.logoName } : null;
    if (FONT_LIST.some(f => f.name === saved.font)) FONT.banner = saved.font;
    if (loaded) $('#logoMsg').textContent = loaded.warnings.join(' ');
    showInputs();
    await fontsReady();
    redraw();
  }
  async function clear() {
    if (!await FH.ui.confirm('Forget the logo, server name and colours?', { ok: 'Clear', danger: true })) return;
    clearTimeout(saveTimer); saveTimer = null; touched = true; logo = null;
    Object.assign(brand, defaults());
    FONT.banner = 'Anton';
    $('#logoMsg').textContent = '';
    showInputs();
    redraw();
    try { await saving; await FH.store.del('settings', 'branding'); } catch (e) { console.warn(e); }
  }

  const MARKUP = `
  <p class="sub">Give it one logo and a server name; it makes the five images Jellyfin's branding settings ask for.</p>
  <div class="panel logobar">
    <div class="logodrop" id="logoDrop">Drop your logo here or click to choose<br><small>Square, transparent, single-colour PNG of at least 1024×1024 (or an SVG), filling its canvas with only a small margin.</small></div>
    <div class="row">
      <label>Server name <input type="text" id="brandName" value="Helm" maxlength="40"></label>
      <label>Logo colour <input type="color" id="brandColour" value="#ffffff"></label>
      <label>Font <select id="brandFont"></select></label>
    </div>
    <div class="msg" id="logoMsg"></div>
    <input type="file" accept="image/*" id="logoFile" hidden>
  </div>
  <div class="grid" id="brandGrid"></div>
  <div class="actions"><button id="brandClear" type="button">Clear</button><button class="primary" id="brandZip" disabled>Export all (.zip)</button></div>`;

  function redraw() {
    const res = resolveColours(brand);
    for (const kind of Object.keys(BRAND_OUT)) {
      const p = brandPanels[kind], r = res[kind], o = BRAND_OUT[kind];
      drawBranding(p.cv.getContext('2d'), o.w, o.h, kind, brand, r);
      FH.colour.set(p.sw, r.hex);
      p.badge.classList.toggle('hide', !r.auto);
      p.reset.classList.toggle('hide', !brand.over[kind]);
      if (p.tile) {
        FH.colour.set(p.tile, r.tile);
        p.tbadge.classList.toggle('hide', !r.tileAuto);
        p.treset.classList.toggle('hide', !brand.over.tile);
      }
      p.btn.disabled = !brand.img;
    }
    $('#brandZip').disabled = !brand.img;
    const bad = [];
    if (contrast(res.icon.hex, LIGHT_PAGE) < 3) bad.push('light');
    if (contrast(res.icon.hex, DARK_PAGE) < 3) bad.push('dark');
    brandPanels.icon.msg.textContent = brand.img && bad.length ? `This colour is hard to read on a ${bad.join(' and ')} page.` : '';
  }

  async function setLogo(f) {
    const msg = $('#logoMsg');
    msg.textContent = '';
    try {
      const { img, warnings } = await loadLogoFile(f);
      brand.img = img; msg.textContent = warnings.join(' ');
      logo = { blob: f, name: f.name };
      showInputs();
      remember();
      redraw();
    } catch (e) { msg.textContent = e.message; }
  }

  async function exportZip() {
    const files = [];
    for (const kind of Object.keys(BRAND_OUT)) {
      const b = await renderBrandBlob(kind, brand);
      files.push({ name: BRAND_OUT[kind].file, data: new Uint8Array(await b.arrayBuffer()) });
    }
    FH.saveBlob(FH.makeZip(files), 'Jellyfin-Branding.zip');
  }

  function mount(element) {
    root = element;
    root.innerHTML = MARKUP;
    const swatchAll = () => root.querySelectorAll('input[type=color]').forEach(i => FH.colour.input(i, i.getAttribute('value') || '#ffffff'));
    const brandGrid = $('#brandGrid');
    Object.keys(BRAND_OUT).forEach(kind => {
      const o = BRAND_OUT[kind];
      const el = document.createElement('div'); el.className = 'panel';
      const bg = kind === 'bannerDark' || kind === 'favicon' ? 'light' : 'dark'; // favicon on light so its dark tile shows
      el.innerHTML = `
        <strong>${o.label}</strong> <span class="sub">${o.w}×${o.h}</span>
        <div class="bstage ${bg}${kind === 'favicon' ? ' small' : ''}"><canvas width="${o.w}" height="${o.h}"></canvas></div>
        <div class="swatchrow"><span>Colour</span><input type="color" class="sw"><span class="badge hide">auto</span><button class="reset hide">reset to auto</button></div>
        ${kind === 'favicon' ? `<div class="swatchrow"><span>Tile</span><input type="color" class="tile"><span class="badge tbadge hide">auto</span><button class="treset hide">reset to auto</button></div>` : ''}
        <div class="actions"><button class="export" disabled>Export ${o.file}</button></div>
        <div class="msg"></div>`;
      brandGrid.appendChild(el);
      const q = s => el.querySelector(s);
      brandPanels[kind] = { cv: q('canvas'), sw: q('.sw'), badge: q('.badge'), reset: q('.reset'), tile: q('.tile'), tbadge: q('.tbadge'), treset: q('.treset'), btn: q('.export'), msg: q('.msg') };
      const p = brandPanels[kind];
      p.sw.oninput = () => { brand.over[kind] = p.sw.value; remember(); redraw(); };
      p.reset.onclick = () => { brand.over[kind] = null; remember(); redraw(); };
      if (p.tile) {
        p.tile.oninput = () => { brand.over.tile = p.tile.value; remember(); redraw(); };
        p.treset.onclick = () => { brand.over.tile = null; remember(); redraw(); };
      }
      p.btn.onclick = async () => FH.saveBlob(await renderBrandBlob(kind, brand), o.file);
    });

    swatchAll();
    const font = $('#brandFont');
    for (const f of FONT_LIST) {
      let group = font.lastElementChild;
      if (!group || group.label !== f.group) font.append(group = Object.assign(document.createElement('optgroup'), { label: f.group }));
      group.append(new Option(f.name, f.name));
    }
    font.value = FONT.banner;
    font.onchange = async () => { FONT.banner = font.value; remember(); await fontsReady(); redraw(); };
    const drop = $('#logoDrop'), file = $('#logoFile');
    drop.onclick = () => file.click();
    file.onchange = () => { setLogo(file.files[0]); file.value = ''; };
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); setLogo(e.dataTransfer.files[0]); });
    $('#brandName').oninput = e => { brand.name = e.target.value; remember(); redraw(); };
    $('#brandColour').oninput = e => { brand.colour = e.target.value; remember(); redraw(); };
    $('#brandClear').onclick = clear;
    $('#brandZip').onclick = exportZip;
    redraw();
    fontsReady().then(redraw);
    touched = false;
    restoring = flush().then(restore).catch(e => console.warn(e));
  }
  addEventListener('pagehide', flush);

  return { mount, setLogo, flush, ready: () => restoring, renderBlob: renderBrandBlob, OUT: BRAND_OUT, defaults, state: () => brand };
})();
