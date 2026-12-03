# Send to Jellyfin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Send one cover, or a set, from the editor to the matching libraries on the user's Jellyfin server, signing in with Quick Connect.

**Architecture:** `src/jellyfin.js` holds the server calls and the in-memory token, with `fetch` passed in so tests stub the server. `src/send.js` holds the dialog, matching and timeouts. `app.js` only adds the button and says which covers to send.

**Tech Stack:** Classic scripts on the `FH` global, `<dialog>`, `fetch`. No new libraries.

**Spec:** `docs/superpowers/specs/2026-12-03-send-to-jellyfin-design.md`. Working calls: `.superpowers/quickconnect-test.html` (local, gitignored).

## Global Constraints

- Runs from `file://` and Pages: classic scripts, no ES modules, no build, no installs.
- `https://` servers only. Only the address is stored (`localStorage` key `figurehead-jellyfin-server`).
- Token and Quick Connect secret live in memory only: never in storage, backups, console, error text or the page.
- Token only in the `Authorization` header, only to the typed server. Every request uses `cache: 'no-store'`, `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`.
- Server-supplied text goes in through `textContent`, never `innerHTML`.
- Timeouts: idle 5 minutes while signed in; approval 3 minutes; poll every 2 seconds.
- Images are PNG at the artwork's size. Only 16:9 artwork.
- Use `FH.ui` / `FH.icon`, never `confirm`/`prompt`.
- The owner's server address never appears in a tracked file; use `https://media.example.com`.
- No Claude attribution on commits. Work on `design-tool`; no push or merge.
- Tests: `node --experimental-websocket tests/run.js [name-filter]`.

## Review Focus

1. Address pasted from the Jellyfin web page (`https://media.example.com/web/#/home`): trimmed to the server address (Task 1).
2. Dialog closed while waiting, code approved just afterwards: any token obtained is signed out at once (Task 2).
3. A long upload on a slow link: the idle timeout does not sign out in the middle of sending (Task 2).
4. Session removed on the server mid-way (`401`): a plain message, no false "sent", dialog still closes (Tasks 1, 2).
5. Library names with markup, or two libraries with the same name: shown as text; only one cover is pre-matched to each library (Task 2).

---

### Task 1: Server calls

**Files:**
- Create: `src/jellyfin.js`
- Modify: `tests/tests.html` (script tag, tests), `editor.html` (script tag before `src/app.js`)

**Interfaces (produces):**
- `FH.jellyfin.address(text: string): string | null`
- `FH.jellyfin.saved(): string` / `FH.jellyfin.remember(url: string): void`
- `FH.jellyfin.client(server: string, fetchFn = (...a) => fetch(...a))` returning:
  - `start(): Promise<{code, secret}>` (`POST /QuickConnect/Initiate`)
  - `approved(secret): Promise<boolean>` (`GET /QuickConnect/Connect?secret=`)
  - `signIn(secret): Promise<{admin: boolean}>` (`POST /Users/AuthenticateWithQuickConnect`, JSON `{Secret}`)
  - `libraries(): Promise<{id, name}[]>` (`GET /Library/VirtualFolders`: `ItemId`, `Name`)
  - `upload(id, blob): Promise<void>` (`POST /Items/{id}/Images/Primary`, body base64, `Content-Type` = `blob.type`)
  - `signOut(): Promise<boolean>` (`POST /Sessions/Logout`, `keepalive: true`)
  - `signedIn(): boolean`

- [ ] **Step 1: Write the failing tests** in `tests/tests.html`, with a helper `fakeServer(routes)` that returns `{fetch, calls}`; each call records `{url, method, headers, body, cache, credentials, referrerPolicy, keepalive}`.

```js
// jf_address
eq(FH.jellyfin.address(' media.example.com/ '), 'https://media.example.com');
eq(FH.jellyfin.address('https://media.example.com/web/#/home.html'), 'https://media.example.com');
eq(FH.jellyfin.address('https://example.com:8920/jellyfin/web/index.html'), 'https://example.com:8920/jellyfin');
for (const bad of ['', 'http://media.example.com', 'ftp://x', 'https://user:pw@x.com', 'not an address']) eq(FH.jellyfin.address(bad), null);

// jf_requests_are_private: after start, signIn (token 'T0K'), libraries, upload
assert(calls.every(c => c.cache === 'no-store' && c.credentials === 'omit' && c.referrerPolicy === 'no-referrer'));
assert(calls.every(c => c.url.startsWith('https://media.example.com/') && !c.url.includes('T0K')));
assert(calls.at(-1).headers.Authorization.includes('Token="T0K"'));
assert(calls.at(-1).headers.Authorization.includes('Client="Figurehead", Device="Figurehead"'));
eq(calls.at(-1).body, btoa('png-bytes'));
eq(calls.at(-1).headers['Content-Type'], 'image/png');
assert(![...Object.values({ ...localStorage })].some(v => v.includes('T0K')));

// jf_sign_out
eq(await c.signOut(), true);   // 204: signedIn() false, request had keepalive true
eq(await c.signOut(), true);   // nothing to do, no second request
// logout answering 500, or fetch throwing: false, and signedIn() stays true
// logout answering 401: true (session already dead)

// jf_errors
// upload answering 401 rejects with 'Jellyfin ended the sign-in. Close this and try again.'
// fetch throwing rejects with "Couldn't reach the server. Check the address, and that this device can reach it."
// start answering 401 rejects with 'Quick Connect is turned off on this server.'
// other statuses reject with 'The server answered with an error (500).' and never include the response body
```

- [ ] **Step 2:** Run `node --experimental-websocket tests/run.js jf_`. Expected: FAIL (`FH.jellyfin` undefined).
- [ ] **Step 3: Implement `src/jellyfin.js`.** The token is a closure variable with no getter. Each client gets a random `DeviceId`. `address` adds `https://` when there is no scheme, uses `new URL`, requires a dot or `localhost` in the host, and drops query, hash, `/web...` and trailing slashes.
- [ ] **Step 4:** Run the same command. Expected: all `jf_` pass.
- [ ] **Step 5: Commit** `Add the Jellyfin server calls`.

### Task 2: The send dialog

**Files:**
- Create: `src/send.js`
- Modify: `src/styles.css`, `tests/tests.html`, `editor.html` (script tag after `jellyfin.js`)

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `FH.send.fits(artwork: {width, height}): boolean` (exactly 16:9)
  - `FH.send.match(names: string[], libs: {id,name}[]): string[]` (library id or `''`; case and surrounding space ignored; each id used once)
  - `FH.send.open(covers: {name, bare: boolean, render(): Promise<Blob>}[], options): {box: HTMLDialogElement, closed: Promise<void>}`; options `{makeClient = FH.jellyfin.client, idleMs = 300000, approveMs = 180000, pollMs = 2000}`

**Screen**, in one `<dialog class="dialog send">`, with these class names for tests:
1. Address: `input.server` (prefilled from `saved()`), button `.connect`. Bad address: "Enter your server's https:// address."
2. Code: `.code`, with "In Jellyfin, open your user menu, choose Quick Connect and enter this code. If your browser asks to access devices on your local network, allow it."
3. Matching: one row per cover with its name and a `select` (first option "Don't send"), "This replaces the covers on your server.", a note naming any `bare` covers ("These covers have no picture: …"), button `.go` labelled "Send N", disabled at 0. Choosing a library already chosen elsewhere sets the other row to "Don't send".
4. Result: each sent cover as "Sent" or "Failed: <message>".
A `.status` line carries messages. `.close` button and Escape close.

**Session rules:**
- Non-admin: sign out, "Sign in with an administrator account."
- After sending (all, some or no successes): sign out.
- Close, Escape, or `pagehide`: stop polling, skip remaining uploads, sign out.
- A `signIn` that resolves after close: `signOut()` immediately.
- Idle is measured by timestamp against the last `pointerdown`, `pointermove`, `keydown` or `change` in the dialog, checked by an interval (so a slept computer signs out on waking). Not checked while uploading.
- Messages: idle "Signed out after 5 minutes without activity."; approval "The code expired. Try again."; failed sign-out "Couldn't sign out. In the Jellyfin dashboard, under Devices, remove Figurehead." (shown even if the dialog was closed, through `FH.ui.alert`).
- The address is remembered only once `start()` succeeds.

- [ ] **Step 1: Write the failing tests** with a `fakeClient()` recording method calls and small timeouts.

```js
eq(FH.send.fits({ width: 1280, height: 720 }), true); eq(FH.send.fits({ width: 1000, height: 1500 }), false);
eq(FH.send.match([' movies ', 'Series', 'Movies'], [{id:'1',name:'Movies'},{id:'2',name:'Shows'},{id:'3',name:'Movies'}]), ['1', '', '3']);
eq(FH.send.match(['A', 'A'], [{id:'1',name:'A'}]), ['1', '']);
// send_happy_path: connect -> approve -> select shows 'Movies' -> .go -> uploads ['1'], signOut once, result says 'Sent', render called only for matched covers
// send_partial_failure: second upload rejects -> first 'Sent', second 'Failed:', signOut still called
// send_non_admin: signOut called, no select, admin message
// send_close_during_signin: signIn resolves after .close clicked -> signOut called
// send_close_during_upload: second upload never starts, signOut called
// send_idle: idleMs 50, no input -> signOut called, idle message
// send_idle_not_during_upload: idleMs 50, upload takes 150ms -> completes, reports 'Sent'
// send_approval_expires: approveMs 50, never approved -> expiry message, polling stops
// send_pagehide: dispatch pagehide while signed in -> signOut called
// send_signout_fails: signOut resolves false -> Devices message
// send_names_are_text: library '<img src=x>' -> option textContent equals it, box has no img
// send_secret_not_shown: box.textContent and localStorage never contain the secret
```

- [ ] **Step 2:** Run `... tests/run.js send_`. Expected: FAIL.
- [ ] **Step 3: Implement `src/send.js`** and the `.dialog.send` styles (wider than `.dialog`, rows scroll). Covers upload one at a time. `keydown` does not propagate to the editor, as in `ui.js`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** `Add the Send to Jellyfin dialog`.

### Task 3: Button, content security policy, docs

**Files:**
- Modify: `editor.html`, `src/app.js` (`exportButtons`, new click handler), `src/ui.js` (a `send` icon), `tests/tests.html`, `tests/run.js` (`fixtures`: add `editor` from `editor.html`), `README.md`, `CLAUDE.md`, `ROADMAP.md`

**Interfaces:** Consumes `FH.send.fits`, `FH.send.open`.

- `<button id="send" data-icon="send">Send to Jellyfin</button>` after `#exportSet`. Shown only when the open artwork or set passes `fits`.
- Single artwork: one cover, `name` = artwork name, `bare: false`. Set: call `FH.setedit.sync()`, one cover per item, `name` = title, `bare` = `set.pictureId && !item.assetId`, `render` = `FH.exportImage(FH.sets.artworkFor(set, item), getAsset, 'png')`.
- Meta tag, before any script: `script-src 'self'; connect-src https: blob: data:; object-src 'none'; base-uri 'none'`.

- [ ] **Step 1: Write failing tests:** `csp_present` (fixture contains that exact policy, before the first `<script`, and no inline `<script>` body); `send_button_only_for_16_9` (drive the app in the way the existing start-up test does if it can reach the page; otherwise cover it by a screenshot script in Step 4).
- [ ] **Step 2:** Run `... tests/run.js csp_`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify.** Full run: all pass. Then screenshot scripts against `editor.html` (`--shot`): open a cover (button shown, dialog opens), a poster (hidden), a set (one row per cover with a stubbed client); try a narrow window so the editor bar does not overflow. No "Page errors" lines. Under the policy from `file://`, check adding a picture, exporting, backup and Branding export still work; if Edge blocks the app's own scripts, add `file:` to `script-src` and note it in the spec.
- [ ] **Step 5: Docs.** README: how to send, `https://` only, the local network prompt, that sign-in is admin and nothing is stored. CLAUDE.md: the two new files. ROADMAP: move the line under "Coming in the editor".
- [ ] **Step 6: Commit** `Add Send to Jellyfin to the editor`.

### Task 4: Security review and owner check

- [ ] **Step 1:** Security review by a fresh reviewer on the most capable model, over the diff since `ab8af5d`, with the spec's security requirements. Fix findings test-first; commit.
- [ ] **Step 2:** Owner tries it from `editor.html` as a file against their server, then checks the device list in the dashboard. Sending from the Pages site can only be confirmed after go-live; record that as open.
