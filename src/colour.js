// Colour swatches that open the Coloris picker, with this artwork's colours, recent picks and an eyedropper.
'use strict';

FH.colour = (function () {
  const BASIC = ['#ffffff', '#000000', '#7c6cff', '#4fc3ff', '#ff3df0', '#ff5f6d', '#ffe29a'];
  const recent = [];
  let ready = false, active = null;

  // Writes a value and paints the swatch with it.
  function set(input, value) {
    input.value = value;
    input.style.backgroundColor = value;
  }

  function artworkColours() {
    const artwork = FH.editor && FH.editor.artwork && FH.editor.artwork();
    if (!artwork) return [];
    // Every '#rrggbb' anywhere in the scene.
    return JSON.stringify(artwork.scene).match(/#[0-9a-fA-F]{6}/g) || [];
  }
  const swatches = () => [...new Set([...artworkColours(), ...recent, ...BASIC].map(c => c.toLowerCase()))].slice(0, 14);

  function apply(value) {
    if (!active) return;
    set(active, value);
    active.dispatchEvent(new Event('input', { bubbles: true }));
    active.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function eyedropper() {
    const picker = document.getElementById('clr-picker');
    if (!('EyeDropper' in window) || picker.querySelector('.eyedropper')) return;
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'eyedropper', textContent: 'Pick from screen' });
    button.onclick = async () => {
      try {
        const { sRGBHex } = await new window.EyeDropper().open();
        apply(sRGBHex);
        Coloris.close();
      } catch (e) {} // cancelled
    };
    picker.appendChild(button);
  }

  function start() {
    if (ready) return;
    ready = true;
    Coloris.init();
    Coloris({ el: '.swatch', themeMode: 'dark', alpha: false, format: 'hex', wrap: false, margin: 6 });
    // While the page is still loading, Coloris builds its panel later; follow it.
    if (document.getElementById('clr-picker')) eyedropper();
    else document.addEventListener('DOMContentLoaded', eyedropper);
    document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('swatch')) e.target.style.backgroundColor = e.target.value; });
    document.addEventListener('change', e => {
      if (!e.target.classList || !e.target.classList.contains('swatch')) return;
      recent.splice(0, recent.length, ...new Set([e.target.value, ...recent]));
      recent.length = Math.min(recent.length, 5);
    });
    // Set before Coloris opens, so the right swatches are showing.
    document.addEventListener('click', e => {
      if (!e.target.classList || !e.target.classList.contains('swatch')) return;
      active = e.target;
      Coloris({ swatches: swatches() });
    }, true);
  }

  // Turns a plain input into a swatch.
  function input(el, value) {
    start();
    el.type = 'text';
    el.readOnly = true;
    el.classList.add('swatch');
    el.setAttribute('data-coloris', '');
    set(el, value);
    return el;
  }

  const close = () => { if (ready) Coloris.close(); };
  return { input, set, close };
})();
