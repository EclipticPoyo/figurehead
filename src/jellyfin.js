// Talking to a Jellyfin server. The sign-in token lives only inside a client; nothing but the address is stored.
'use strict';

FH.jellyfin = (function () {
  const KEY = 'figurehead-jellyfin-server';
  const UNREACHABLE = "Couldn't reach the server. Check the address, and that this device can reach it.";
  const STRANGE = "That address didn't answer like a Jellyfin server.";

  // What the user typed, as a server address; null if it can't be used. https only.
  function address(text) {
    let s = String(text || '').trim();
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    let u;
    try { u = new URL(s); } catch (e) { return null; }
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    if (!u.hostname.includes('.') && !u.hostname.startsWith('[') && u.hostname !== 'localhost') return null;
    // Addresses copied from the Jellyfin web page end in /web/...
    return u.origin + u.pathname.replace(/\/web(\/.*)?$/i, '').replace(/\/+$/, '');
  }

  const saved = () => { try { return address(localStorage.getItem(KEY) || '') || ''; } catch (e) { return ''; } };
  const remember = url => { try { localStorage.setItem(KEY, url); } catch (e) { /* storage blocked */ } };

  // `limits` (ms): no request waits for ever, or an upload could keep the sign-in open unattended.
  function client(server, fetchFn = (...a) => fetch(...a), limits = { call: 30000, upload: 120000 }) {
    const device = FH.newId();
    let token = '';

    const authorization = () => `MediaBrowser Client="Figurehead", Device="Figurehead", DeviceId="${device}", Version="1"`
      + (token ? `, Token="${token}"` : '');

    async function send(path, { headers = {}, limit = limits.call, ...options } = {}) {
      try {
        return await fetchFn(server + path, {
          ...options,
          headers: { ...headers, Authorization: authorization() },
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
          redirect: 'error', // never re-send a body to wherever a server points
          signal: AbortSignal.timeout(limit),
        });
      } catch (e) { throw Object.assign(new Error(UNREACHABLE), { noAnswer: true }); }
    }
    // Error text never includes what the server said back.
    async function call(path, options, refused) {
      const res = await send(path, options);
      if (res.ok) return res;
      if (res.status === 401) throw new Error(refused || 'Jellyfin ended the sign-in. Close this and try again.');
      throw new Error(`The server answered with an error (${res.status}).`);
    }
    async function read(res) {
      try { return await res.json(); } catch (e) { throw new Error(STRANGE); }
    }

    async function start() {
      const data = await read(await call('/QuickConnect/Initiate', { method: 'POST' }, 'Quick Connect is turned off on this server.'));
      // Shown in large type, so a server must not be able to put a message there.
      if (!data || !/^[A-Za-z0-9]{4,10}$/.test(data.Code) || !data.Secret) throw new Error(STRANGE);
      return { code: String(data.Code), secret: String(data.Secret) };
    }
    async function approved(secret) {
      const data = await read(await call('/QuickConnect/Connect?secret=' + encodeURIComponent(secret), {}, 'The code expired. Try again.'));
      return !!(data && data.Authenticated);
    }
    async function signIn(secret) {
      const data = await read(await call('/Users/AuthenticateWithQuickConnect', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ Secret: secret }),
      }));
      if (!data || !data.AccessToken) throw new Error(STRANGE);
      token = String(data.AccessToken);
      return { admin: !!(data.User && data.User.Policy && data.User.Policy.IsAdministrator) };
    }
    async function libraries() {
      const data = await read(await call('/Library/VirtualFolders'));
      if (!Array.isArray(data)) throw new Error(STRANGE);
      return data.filter(l => l && l.ItemId).map(l => ({ id: String(l.ItemId), name: String(l.Name) }));
    }
    async function upload(id, blob) {
      const url = await new Promise((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result);
        reader.onerror = () => rej(new Error('Could not read the picture.'));
        reader.readAsDataURL(blob);
      });
      await call(`/Items/${encodeURIComponent(id)}/Images/Primary`, {
        method: 'POST', limit: limits.upload, headers: { 'Content-Type': blob.type }, body: url.slice(url.indexOf(',') + 1),
      });
    }
    // True once the session is certainly over.
    async function signOut() {
      if (!token) return true;
      let res;
      try { res = await send('/Sessions/Logout', { method: 'POST', keepalive: true }); } catch (e) { return false; }
      if (!res.ok && res.status !== 401) return false;
      token = '';
      return true;
    }

    return { start, approved, signIn, libraries, upload, signOut, signedIn: () => !!token };
  }

  return { address, saved, remember, client };
})();
