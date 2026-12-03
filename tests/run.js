// Runs tests/tests.html in headless Edge over file://. No packages needed.
//   node --experimental-websocket tests/run.js [name-filter]
//   node --experimental-websocket tests/run.js --shot <page> <out.png> <width> <height> [script-to-run-first]
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const EDGE = process.env.EDGE || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Files a test needs to read. A file:// page can't fetch them itself, so they are injected.
function fixtures() {
  const out = {};
  const add = (key, file, read) => { if (fs.existsSync(path.join(root, file))) out[key] = read(path.join(root, file)); };
  add('demo', 'cover-maker.html', f => fs.readFileSync(f, 'utf8'));
  add('editor', 'editor.html', f => fs.readFileSync(f, 'utf8'));
  add('helm', 'examples/helm-wheel-1024.png', f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  return out;
}

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'figurehead-test-'));
  const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port;
  for (let i = 0; i < 200 && !port; i++) {
    await sleep(100);
    if (fs.existsSync(portFile)) port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  }
  if (!port) throw new Error('Edge did not start');
  let page;
  for (let i = 0; i < 100 && !page; i++) {
    page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
    if (!page) await sleep(100);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const waiting = new Map(); const errors = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { waiting.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  const close = async () => {
    try { await send('Browser.close'); } catch (e) {}
    await sleep(300); edge.kill();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  };
  return { send, evaluate, errors, close };
}

async function main() {
  const args = process.argv.slice(2);
  const b = await launch();
  let code = 0;
  try {
    if (args[0] === '--shot') {
      const [, page, out, w, h, script] = args;
      await b.send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: false });
      await b.send('Page.navigate', { url: pathToFileURL(path.resolve(root, page)).href });
      await sleep(1500);
      if (script) { console.log(await b.evaluate(fs.readFileSync(script, 'utf8'))); await sleep(800); }
      const shot = await b.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
    } else {
      await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.fixtures = ${JSON.stringify(fixtures())}; window.testFilter = ${JSON.stringify(args[0] || '')};` });
      await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 810, deviceScaleFactor: 1, mobile: false });
      await b.send('Page.navigate', { url: pathToFileURL(path.join(__dirname, 'tests.html')).href });
      let results;
      for (let i = 0; i < 1200 && !results; i++) { await sleep(100); results = await b.evaluate('window.testResults || null').catch(() => null); }
      if (!results) {
        console.log('Tests did not finish. Running: ' + await b.evaluate('window.currentTest || "(page failed to load)"'));
        code = 1;
      } else {
        const failed = results.filter(r => r.error);
        for (const r of failed) console.log(`FAIL ${r.name}\n     ${r.error}`);
        console.log(`${results.length - failed.length}/${results.length} passed`);
        if (failed.length || !results.length) code = 1;
      }
    }
    if (b.errors.length) console.log('Page errors:\n  ' + b.errors.join('\n  '));
  } finally {
    await b.close();
  }
  process.exit(code);
}
module.exports = { launch };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
