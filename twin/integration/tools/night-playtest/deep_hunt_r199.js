#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R199 (F831-F834):
 *  - F831: twin/integration/world/adapters/63-hud-clean.js (synced x2) — throwing window.__yzHudClean getter, throwing document.head.appendChild, throwing addEventListener('pagehide') isolated
 *  - F832: twin/integration/world/adapters/64-map.js (synced x2) — throwing document.head.appendChild at load, throwing W.player / null pk in open(), throwing el.classList in close() inside dispose() still removes el/css
 *  - F833: twin/integration/world/adapters/65-multiplayer.js (synced x2 via sync-copies) — throwing YZW.register guard, throwing world.coords/player in update(), frozen el in hudPanels.render()
 *  - F834: twin/integration/world/adapters/90-pending.js (synced x2) — throwing YZW.register getter, throwing YZW.__yzPendingRegistered getter, throwing Proxy isExtensible/isFrozen trap isolated
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD_DIR = path.join(TWIN, 'integration/world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok: !!ok, detail: String(detail || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${detail || ''}`);
}

async function runTests() {
  const s63 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/63-hud-clean.js'), 'utf8');
  const s63P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/63-hud-clean.js'), 'utf8');
  const s64 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/64-map.js'), 'utf8');
  const s64P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/64-map.js'), 'utf8');
  const s65 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/65-multiplayer.js'), 'utf8');
  const s65P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/65-multiplayer.js'), 'utf8');
  const s90 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/90-pending.js'), 'utf8');
  const s90P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/90-pending.js'), 'utf8');

  // --- F831: 63-hud-clean.js (x2) ---
  try {
    const win = {};
    Object.defineProperty(win, '__yzHudClean', { get() { throw new Error('boom:hc63'); } });
    const doc = { head: null, body: null, getElementById: () => null };
    new Function('window', 'document', 'location', 'setInterval', 'setTimeout', 'clearInterval', 'clearTimeout', 'addEventListener', s63)(
      win, doc, { search: '' }, () => 1, () => 2, () => {}, () => {}, () => {}
    );
    record('F831a_hudclean63_throwing_flag_getter', true, 'survived throwing __yzHudClean getter');
  } catch (e) {
    record('F831a_hudclean63_throwing_flag_getter', false, 'threw: ' + e.message);
  }
  try {
    const doc = {
      head: { appendChild() { throw new Error('boom:head63'); } },
      body: null,
      getElementById: () => null,
      createElement: () => ({ id: '', textContent: '' }),
    };
    new Function('window', 'document', 'location', 'setInterval', 'setTimeout', 'clearInterval', 'clearTimeout', 'addEventListener', s63)(
      {}, doc, { search: '' }, () => 1, () => 2, () => {}, () => {}, () => {}
    );
    record('F831b_hudclean63_throwing_head_appendChild', true, 'survived throwing document.head.appendChild');
  } catch (e) {
    record('F831b_hudclean63_throwing_head_appendChild', false, 'threw: ' + e.message);
  }
  try {
    const doc = { head: null, body: null, getElementById: () => null };
    new Function('window', 'document', 'location', 'setInterval', 'setTimeout', 'clearInterval', 'clearTimeout', 'addEventListener', s63)(
      {}, doc, { search: '' }, () => 1, () => 2, () => {}, () => {},
      () => { throw new Error('boom:ae63'); }
    );
    record('F831c_hudclean63_throwing_pagehide_addEventListener_and_synced', s63 === s63P, `synced=${s63 === s63P}`);
  } catch (e) {
    record('F831c_hudclean63_throwing_pagehide_addEventListener_and_synced', false, 'threw: ' + e.message);
  }

  // --- F832: 64-map.js (x2) ---
  try {
    const doc = {
      head: { appendChild() { throw new Error('boom:head64'); } },
      body: null,
      getElementById: () => null,
      createElement: () => ({ id: '', textContent: '' }),
    };
    new Function('YZW', 'window', 'document', 'location', s64)({ register() {} }, {}, doc, { search: '' });
    record('F832a_map64_throwing_head_appendChild', true, 'survived throwing document.head.appendChild');
  } catch (e) {
    record('F832a_map64_throwing_head_appendChild', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = {};
    const fakePk = { style: {} };
    const doc = {
      head: null,
      body: { appendChild() {}, classList: { add() {}, remove() {} } },
      getElementById: () => null,
      createElement: () => ({
        id: '', style: {}, classList: { add() {}, remove() {} },
        setAttribute() {}, querySelector: (sel) => sel === '.pk' ? fakePk : null, remove() {},
      }),
      addEventListener() {}, removeEventListener() {},
    };
    new Function('YZW', 'window', 'document', 'location', s64)({ register(d) { def = d; } }, win, doc, { search: '' });
    def.init({ coords: { itmToWgs84() {} }, get player() { throw new Error('boom:pl64'); } });
    win.YZMap.openMap();
    record('F832b_map64_open_throwing_player_isolated', true, 'survived throwing W.player in open()');
  } catch (e) {
    record('F832b_map64_open_throwing_player_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null, elRemoved = 0;
    const win = {};
    const fakeEl = {
      id: 'yzMap', style: {},
      classList: { add() {}, remove() { throw new Error('boom:cl64'); } },
      setAttribute() {}, querySelector: () => null,
      remove() { elRemoved++; },
    };
    const doc = {
      head: null,
      body: { appendChild() {}, classList: { add() {}, remove() {} } },
      getElementById: () => null,
      createElement: (tag) => tag === 'style' ? ({ id: '', textContent: '', isConnected: false, remove() {} }) : fakeEl,
      addEventListener() {}, removeEventListener() {},
    };
    new Function('YZW', 'window', 'document', 'location', s64)({ register(d) { def = d; } }, win, doc, { search: '' });
    def.init({});
    def.dispose();
    record('F832c_map64_dispose_throwing_close_still_removes_and_synced', elRemoved === 1 && s64 === s64P, `elRemoved=${elRemoved} synced=${s64 === s64P}`);
  } catch (e) {
    record('F832c_map64_dispose_throwing_close_still_removes_and_synced', false, 'threw: ' + e.message);
  }

  // --- F833: 65-multiplayer.js (x2) ---
  try {
    const win = { YZW: { register() { throw new Error('boom:reg65'); } }, location: { search: '?mp=test1', hostname: 'localhost' } };
    new Function('window', 'location', 'document', s65)(win, win.location, { getElementById: () => null });
    record('F833a_mp65_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F833a_mp65_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { YZW: { register(d) { def = d; } }, location: { search: '?mp=test2', hostname: 'localhost' } };
    new Function('window', 'location', 'document', s65)(win, win.location, { getElementById: () => null });
    def.update(0.016, { get coords() { throw new Error('boom:coords65'); } });
    record('F833b_mp65_update_throwing_coords_isolated', true, 'survived throwing world.coords in update()');
  } catch (e) {
    record('F833b_mp65_update_throwing_coords_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { YZW: { register(d) { def = d; } }, location: { search: '?mp=test3', hostname: 'localhost' }, YZMP_CORE: { label: () => 'ok' } };
    new Function('window', 'location', 'document', s65)(win, win.location, { getElementById: () => null });
    def.hudPanels[0].render(Object.freeze({ innerHTML: '' }));
    record('F833c_mp65_hudpanel_frozen_el_and_synced', s65 === s65P, `synced=${s65 === s65P}`);
  } catch (e) {
    record('F833c_mp65_hudpanel_frozen_el_and_synced', false, 'threw: ' + e.message);
  }

  // --- F834: 90-pending.js (x2) ---
  try {
    const yzw = {};
    Object.defineProperty(yzw, 'register', { get() { throw new Error('boom:regget90'); } });
    new Function('YZW', s90)(yzw);
    record('F834a_pending90_throwing_register_getter', true, 'survived throwing YZW.register getter');
  } catch (e) {
    record('F834a_pending90_throwing_register_getter', false, 'threw: ' + e.message);
  }
  try {
    const yzw = { register() {} };
    Object.defineProperty(yzw, '__yzPendingRegistered', { get() { throw new Error('boom:flag90'); } });
    new Function('YZW', s90)(yzw);
    record('F834b_pending90_throwing_flag_getter', true, 'survived throwing YZW.__yzPendingRegistered getter');
  } catch (e) {
    record('F834b_pending90_throwing_flag_getter', false, 'threw: ' + e.message);
  }
  try {
    const yzw = new Proxy({ register() {} }, { isExtensible() { throw new Error('boom:proxy90'); } });
    new Function('YZW', s90)(yzw);
    record('F834c_pending90_throwing_proxy_isFrozen_and_synced', s90 === s90P, `synced=${s90 === s90P}`);
  } catch (e) {
    record('F834c_pending90_throwing_proxy_isFrozen_and_synced', false, 'threw: ' + e.message);
  }
}

async function runLiveCheck() {
  if (MODE !== 'after') return;
  const { chromium } = require('C:/27Devs/spectra-graph-core/frontend/node_modules/playwright');
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD_DIR, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(fp).toLowerCase();
    const ct = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gz': 'application/octet-stream' }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': ct });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const faults = [];
    page.on('pageerror', e => faults.push('pageerror:' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') {
        const t = m.text();
        if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) faults.push('console:' + t);
      }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(SHOTS, 'dh199_world_after.jpg'), type: 'jpeg', quality: 75 });
    record('LIVE_world_clean', faults.length === 0, JSON.stringify({ faults: faults.length, list: faults.slice(0, 3) }));
  } finally {
    await browser.close();
    srv.close();
  }
}

(async () => {
  await runTests();
  await runLiveCheck();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== DEEP HUNT R199 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R199_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
