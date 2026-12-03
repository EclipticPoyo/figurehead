// Icons and dialogs shared by every screen.
'use strict';

(function () {
  const PATHS = {
    text: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
    fade: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 17h12M8 14h8M11 11h2"/>',
    shape: '<rect x="3" y="10" width="11" height="11" rx="1"/><circle cx="15.5" cy="8.5" r="5.5"/>',
    rect: '<rect x="3" y="6" width="18" height="12" rx="1"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="9" ry="7"/>',
    line: '<path d="M4 18 20 6"/>',
    undo: '<path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="m15 14 5-5-5-5m5 5H9a5 5 0 0 0 0 10h3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
    send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4Z"/>',
    download: '<path d="M12 4v11m-4-4 4 4 4-4M5 20h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    star: '<path d="m12 4 2.4 5 5.6.7-4 3.8 1 5.5-5-2.7-5 2.7 1-5.5-4-3.8 5.6-.7Z"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M4 4l16 16M9.5 5.5A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.7M6.5 7A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4-.8"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    trash: '<path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    pencil: '<path d="m4 20 1-4L16 5l3 3L8 19ZM14 7l3 3"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="M4 3v18M8 7h11v4H8zM8 14h7v4H8z"/>',
    centre: '<path d="M12 3v18M6 7h12v4H6zM8 14h8v4H8z"/>',
    right: '<path d="M20 3v18M5 7h11v4H5zM9 14h7v4H9z"/>',
    top: '<path d="M3 4h18M7 8v11h4V8zM14 8v7h4V8z"/>',
    middle: '<path d="M3 12h18M7 6v12h4V6zM14 8v8h4V8z"/>',
    bottom: '<path d="M3 20h18M7 5v11h4V5zM14 9v7h4V9z"/>',
    across: '<path d="M4 3v18M20 3v18M10 8h4v8h-4z"/>',
    down: '<path d="M3 4h18M3 20h18M8 10h8v4H8z"/>',
  };
  const NS = 'http://www.w3.org/2000/svg';
  FH.icon = name => {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = PATHS[name];
    return svg;
  };
  // Fills in every <... data-icon="name"> written in the page.
  FH.icons = root => { for (const e of root.querySelectorAll('[data-icon]')) e.prepend(FH.icon(e.dataset.icon)); };

  const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };

  // One dialog; resolves with `answer(true)` for the main button and `answer(false)` for Cancel or Escape.
  function open(message, { ok = 'OK', cancel = 'Cancel', danger = false, careful = false, field = null }, answer) {
    return new Promise(resolve => {
      const box = el('dialog', { className: 'dialog' });
      const done = yes => { const value = answer(yes); box.close(); box.remove(); resolve(value); };
      const buttons = el('div', { className: 'buttons' });
      const back = cancel ? el('button', { type: 'button', textContent: cancel, onclick: () => done(false) }) : null;
      if (back) buttons.append(back);
      const main = el('button', { type: 'submit', className: danger ? 'primary danger' : 'primary', textContent: ok });
      buttons.append(main);
      const form = el('form', {}, el('p', { textContent: message }), ...(field ? [field] : []), buttons);
      form.onsubmit = e => { e.preventDefault(); done(true); };
      box.append(form);
      box.addEventListener('cancel', e => { e.preventDefault(); done(false); });
      // Keys typed here must not reach the editor behind.
      box.addEventListener('keydown', e => e.stopPropagation());
      document.body.appendChild(box);
      box.showModal();
      // A `careful` question starts on Cancel, so a stray Enter does no harm.
      if (field) field.select(); else (careful && back ? back : main).focus();
    });
  }

  FH.ui = {
    confirm: (message, options = {}) => open(message, options, yes => yes),
    alert: message => open(message, { cancel: null }, () => undefined),
    prompt: (message, value = '') => {
      const field = el('input', { type: 'text', value, maxLength: 60, ariaLabel: message });
      return open(message, { field }, yes => (yes ? field.value : null));
    },
  };
})();
