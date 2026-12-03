// Light or dark. Loaded in <head>, so the page is never painted in the wrong one first.
'use strict';
window.FH = window.FH || {};

FH.theme = (function () {
  const KEY = 'figurehead-mode';
  const system = matchMedia('(prefers-color-scheme: light)');
  const saved = () => { try { const m = localStorage.getItem(KEY); return m === 'dark' || m === 'light' ? m : null; } catch (e) { return null; } };
  let chosen = saved();
  const mode = () => chosen || (system.matches ? 'light' : 'dark');
  const apply = () => { document.documentElement.dataset.mode = mode(); };
  function toggle() {
    chosen = mode() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, chosen); } catch (e) {}
    apply();
  }
  system.addEventListener('change', apply);
  apply();
  return { mode, toggle };
})();
