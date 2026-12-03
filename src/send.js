// The Send to Jellyfin dialog: Quick Connect sign-in, matching covers to libraries, sending, signing out.
'use strict';

FH.send = (function () {
  const IDLE = 'Signed out after 5 minutes without activity.';
  const EXPIRED = 'The code expired. Try again.';
  const DEVICES = "Couldn't sign out. In the Jellyfin dashboard, under Devices, remove Figurehead.";
  const HELP = 'In Jellyfin, open your user menu, choose Quick Connect and enter this code. If your browser asks to access devices on your local network, allow it.';
  const INPUT = ['pointerdown', 'pointermove', 'keydown', 'change', 'input', 'wheel'];

  const fits = ({ width, height }) => width * 9 === height * 16;

  // A library id (or '') for each name; no library twice.
  function match(names, libs) {
    const used = new Set(), key = s => String(s).trim().toLowerCase();
    return names.map(name => {
      const lib = libs.find(l => !used.has(l.id) && key(l.name) === key(name));
      if (lib) used.add(lib.id);
      return lib ? lib.id : '';
    });
  }

  const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function open(covers, { makeClient = FH.jellyfin.client, idleMs = 300000, approveMs = 180000, pollMs = 2000 } = {}) {
    // `turn` changes whenever a sign-in attempt is given up; work started in an earlier turn stops.
    let turn = 0, client = null, timer = null, lastInput = 0, sending = false, closed = false, resolve;
    const done = new Promise(r => { resolve = r; });

    const server = el('input', { type: 'text', className: 'server', value: FH.jellyfin.saved(), placeholder: 'https://media.example.com', spellcheck: false, ariaLabel: 'Server address' });
    const connect = el('button', { type: 'submit', className: 'primary connect', textContent: 'Connect' });
    const form = el('form', {}, el('label', {}, 'Server address', server), connect,
      el('span', { className: 'https', textContent: 'Your server address must start with https://' }));
    const body = el('div', { className: 'body' });
    const status = el('p', { className: 'status', role: 'status' });
    const shut = el('button', { type: 'button', className: 'close', textContent: 'Close', onclick: () => close() });
    const box = el('dialog', { className: 'dialog send' }, el('h3', { textContent: 'Send to Jellyfin' }), form, body, status, el('div', { className: 'buttons' }, shut));

    const say = text => { status.textContent = text; };
    function atStart() { body.replaceChildren(); form.hidden = false; connect.disabled = false; server.disabled = false; }

    async function signOut(who) {
      if (!who || await who.signOut()) return true;
      if (closed) FH.ui.alert(DEVICES); else say(DEVICES);
      return false;
    }

    // Gives up the current sign-in, if any.
    function stop() {
      turn++;
      sending = false;
      clearInterval(timer);
      return signOut(client);
    }
    async function end(message) {
      atStart();
      say(message);
      await stop();
    }

    const stale = () => Date.now() - lastInput >= idleMs;
    function touched() {
      if (!client || !client.signedIn() || sending) return;
      // A computer that slept past the limit must not be revived by the first mouse move.
      if (stale()) end(IDLE); else lastInput = Date.now();
    }

    function close() {
      if (closed) return;
      closed = true;
      removeEventListener('pagehide', close);
      box.close();
      box.remove();
      stop();
      resolve();
    }

    function codeBox(code) {
      const note = el('p', { className: 'copied', role: 'status', textContent: 'Click the code to copy it.' });
      const copy = async () => {
        try { await navigator.clipboard.writeText(code); note.textContent = 'Copied'; }
        catch (e) { note.textContent = "Couldn't copy. Select the code instead."; }
      };
      return [el('button', { type: 'button', className: 'code', title: 'Copy the code', textContent: code, onclick: copy }), note];
    }

    async function start() {
      const url = FH.jellyfin.address(server.value);
      if (!url) return say("Enter your server's https:// address.");
      const mine = ++turn, who = client = makeClient(url);
      const gone = () => mine !== turn;
      connect.disabled = true;
      server.disabled = true;
      say('Connecting…');
      try {
        const { code, secret } = await who.start();
        if (gone()) return;
        FH.jellyfin.remember(url);
        server.value = url;
        // The address could have been swapped for a relay's, which would show a real code.
        body.replaceChildren(el('p', { className: 'where', textContent: `Only approve this code if your server is ${new URL(url).host}.` }),
          ...codeBox(code), el('p', { textContent: HELP }));
        say('Waiting for you to approve the code…');
        const deadline = Date.now() + approveMs;
        for (;;) {
          await sleep(pollMs);
          if (gone()) return;
          if (Date.now() >= deadline) return end(EXPIRED);
          const yes = await who.approved(secret);
          if (gone()) return;
          if (Date.now() >= deadline) return end(EXPIRED);
          if (yes) break;
        }
        const { admin } = await who.signIn(secret);
        // Closed while the sign-in was on its way: the token that just arrived has to go.
        if (gone()) return signOut(who);
        lastInput = Date.now();
        timer = setInterval(() => { if (!sending && who.signedIn() && stale()) end(IDLE); }, Math.min(1000, idleMs / 4));
        if (!admin) return end('Sign in with an administrator account.');
        const libs = await who.libraries();
        if (gone()) return;
        if (!libs.length) return end('This server has no libraries.');
        matching(libs, who);
      } catch (e) {
        if (!gone()) end(e.message);
      }
    }

    function matching(libs, who) {
      const chosen = match(covers.map(c => c.name), libs);
      const rows = covers.map((cover, i) => {
        const select = el('select', { ariaLabel: 'Library for ' + cover.name }, new Option("Don't send", ''), ...libs.map(l => new Option(l.name, l.id)));
        select.value = chosen[i];
        const result = el('span', { className: 'result' });
        return { cover, select, result, row: el('div', { className: 'row' }, el('span', { className: 'name', textContent: cover.name }), select, result) };
      });
      const go = el('button', { type: 'button', className: 'primary go', onclick: () => upload(rows, go, who) });
      const count = () => {
        const n = rows.filter(r => r.select.value).length;
        go.textContent = 'Send ' + n;
        go.disabled = !n;
      };
      for (const r of rows) r.select.onchange = () => {
        if (r.select.value) for (const other of rows) if (other !== r && other.select.value === r.select.value) other.select.value = '';
        count();
      };
      const bare = covers.filter(c => c.bare).map(c => c.name);
      form.hidden = true;
      body.replaceChildren(
        el('div', { className: 'rows' }, ...rows.map(r => r.row)),
        el('p', { textContent: 'This replaces the covers on your server.' }),
        ...(bare.length ? [el('p', { className: 'bare', textContent: 'These covers have no picture: ' + bare.join(', ') })] : []),
        go);
      count();
      say('');
    }

    async function upload(rows, go, who) {
      const mine = turn;
      sending = true;
      go.disabled = true;
      for (const r of rows) r.select.disabled = true;
      say('Sending…');
      let silent = false;
      for (const r of rows.filter(x => x.select.value)) {
        // Waiting out every cover would hold the sign-in open long after the user left.
        if (silent) { r.result.textContent = 'Not sent'; continue; }
        const library = r.select.value;
        r.result.textContent = 'Sending…';
        try {
          const blob = await r.cover.render();
          if (mine !== turn) return;
          await who.upload(library, blob);
          if (mine !== turn) return;
          r.result.textContent = 'Sent';
        } catch (e) {
          if (mine !== turn) return;
          r.result.textContent = 'Failed: ' + e.message;
          silent = !!e.noAnswer;
        }
      }
      go.remove();
      turn++;
      sending = false;
      clearInterval(timer);
      say('Signing out…');
      if (await signOut(who) && !closed) say('Finished. You are signed out.');
    }

    form.onsubmit = e => { e.preventDefault(); start(); };
    for (const type of INPUT) box.addEventListener(type, touched, true);
    box.addEventListener('cancel', e => { e.preventDefault(); close(); });
    box.addEventListener('close', () => close());
    // Keys typed here must not reach the editor behind.
    for (const type of ['keydown', 'paste', 'copy']) box.addEventListener(type, e => e.stopPropagation());
    addEventListener('pagehide', close);
    document.body.appendChild(box);
    box.showModal();
    (server.value ? connect : server).focus();

    return { box, closed: done };
  }

  return { fits, match, open };
})();
