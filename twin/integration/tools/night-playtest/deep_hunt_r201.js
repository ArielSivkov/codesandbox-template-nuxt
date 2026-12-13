#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R201 (F839-F842):
 *  - F839: twin/integration/world/adapters/62-beautyday.js — throwing YZW.register guard, throwing world.sun/WIN.YZMAT isolated in treeLift()/update(), mid-build/add throw in tryClub() calls freeClub() (0 GPU leaks)
 *  - F840: twin/integration/world/adapters/63-livestreet.js — throwing YZW.register guard, throwing world.sun/world.data isolated in update()/plantTrees(), throwing m.map getter in dispose() still disposes remaining mats/geos
 *  - F841: twin/integration/world/adapters/68-step-ecosystem-bridge.js — throwing window.YZW getter & YZW.register guard, mid-build InstancedMesh throw disposes pinGeo/pinMat (0 leaks), throwing world.scene in dispose() still disposes beacons/disposables
 *  - F842: twin/integration/world/adapters/69-gates.js — throwing root.YZW getter & register guard, missing MutationObserver in hookMenu() safe, throwing W.stats in URL poll interval isolated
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
  const s62 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/62-beautyday.js'), 'utf8');
  const s63 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/63-livestreet.js'), 'utf8');
  const s68 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/68-step-ecosystem-bridge.js'), 'utf8');
  const s69 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/69-gates.js'), 'utf8');

  // --- F839: 62-beautyday.js ---
  try {
    new Function('YZW', 'window', 'location', s62)({ register() { throw new Error('boom:reg62b'); } }, {}, { search: '' });
    record('F839a_beautyday62_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F839a_beautyday62_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { YZMAT: { get() { return null; } } };
    new Function('YZW', 'window', 'location', s62)({ register(d) { def = d; } }, win, { search: '' });
    def.update(3, { get sun() { throw new Error('boom:sun62b'); } });
    record('F839b_beautyday62_update_throwing_sun_isolated', true, 'survived throwing world.sun in update()');
  } catch (e) {
    record('F839b_beautyday62_update_throwing_sun_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null, matDisposed = 0, geoDisposed = 0;
    const win = {};
    const inst = s62.replace('S.club = buildClub(b);', 'S.mats.push({ dispose() { globalThis.__MD62++; } }); S.club = { traverse(fn) { fn({ geometry: { dispose() { globalThis.__GD62++; } } }); } };');
    globalThis.__MD62 = 0; globalThis.__GD62 = 0;
    const tos = [];
    new Function('YZW', 'window', 'location', 'setTimeout', 'clearTimeout', inst)(
      { register(d) { def = d; } }, win, { search: '' },
      (fn) => { tos.push(fn); return tos.length; }, () => {}
    );
    def.init(
      { data: { buildingById: () => ({ id: 'w381373284' }) } },
      { group: () => ({ add() { throw new Error('boom:add62b'); }, remove() {} }) }
    );
    for (const fn of tos) fn();
    matDisposed = globalThis.__MD62; geoDisposed = globalThis.__GD62;
    delete globalThis.__MD62; delete globalThis.__GD62;
    record('F839c_beautyday62_tryclub_add_throw_frees_gpu', matDisposed === 1 && geoDisposed === 1, `matDisposed=${matDisposed} geoDisposed=${geoDisposed}`);
  } catch (e) {
    delete globalThis.__MD62; delete globalThis.__GD62;
    record('F839c_beautyday62_tryclub_add_throw_frees_gpu', false, 'threw: ' + e.message);
  }

  // --- F840: 63-livestreet.js ---
  try {
    new Function('YZW', 'window', 'location', s63)({ register() { throw new Error('boom:reg63l'); } }, {}, { search: '' });
    record('F840a_livestreet63_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F840a_livestreet63_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s63.replace('const S = {', 'const S = globalThis.__S63l = {');
    new Function('YZW', 'window', 'location', inst)({ register(d) { def = d; } }, { YZVeg: { veg: {} } }, { search: '' });
    globalThis.__S63l.dayGroup = { visible: true };
    globalThis.__S63l.built = true;
    def.update(2, { get sun() { throw new Error('boom:sun63l'); }, get data() { throw new Error('boom:data63l'); } });
    delete globalThis.__S63l;
    record('F840b_livestreet63_update_throwing_sun_data_isolated', true, 'survived throwing world.sun/data in update()');
  } catch (e) {
    delete globalThis.__S63l;
    record('F840b_livestreet63_update_throwing_sun_data_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null, geoDisp = 0;
    const inst = s63.replace('const S = {', 'const S = globalThis.__S63l = {');
    new Function('YZW', 'window', 'location', inst)({ register(d) { def = d; } }, {}, { search: '' });
    globalThis.__S63l.mats.push({ get map() { throw new Error('boom:map63l'); }, dispose() {} });
    globalThis.__S63l.geos.push({ dispose() { geoDisp++; } });
    def.dispose();
    delete globalThis.__S63l;
    record('F840c_livestreet63_dispose_throwing_mat_map_still_disposes_geos', geoDisp === 1, `geoDisp=${geoDisp}`);
  } catch (e) {
    delete globalThis.__S63l;
    record('F840c_livestreet63_dispose_throwing_mat_map_still_disposes_geos', false, 'threw: ' + e.message);
  }

  // --- F841: 68-step-ecosystem-bridge.js ---
  try {
    const win = { YZW: { register() { throw new Error('boom:reg68s'); } } };
    new Function('window', s68)(win);
    record('F841a_stepbridge68_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F841a_stepbridge68_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [], disposed = [];
    const mk = (tag) => { const o = { tag, translate() {}, dispose() { disposed.push(tag); } }; created.push(o); return o; };
    const THREE = {
      Group: function () { return { add() {}, userData: {} }; },
      CylinderGeometry: function () { return mk('cyl'); },
      MeshStandardMaterial: function () { return mk('msm'); },
      InstancedMesh: function () { throw new Error('boom:inst68s'); },
      Object3D: function () { return {}; },
      Color: function () { return {}; },
    };
    const win = { THREE, YZW: { register(d) { def = d; } } };
    new Function('window', s68)(win);
    def.init({ scene: { add() {} } });
    const leaked = created.length - disposed.length;
    record('F841b_stepbridge68_midbuild_throw_no_gpu_leak', created.length === 2 && leaked === 0, `created=${created.length} disposed=${disposed.length} leaked=${leaked}`);
  } catch (e) {
    record('F841b_stepbridge68_midbuild_throw_no_gpu_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null, dispN = 0;
    const inst = s68.replace('var S = {', 'var S = globalThis.__S68s = {');
    new Function('window', inst)({ YZW: { register(d) { def = d; } } });
    globalThis.__S68s.group = { userData: {} };
    globalThis.__S68s.beacons = { dispose() { dispN++; } };
    globalThis.__S68s.disposables = [{ dispose() { dispN++; } }, { dispose() { dispN++; } }];
    def.dispose({ get scene() { throw new Error('boom:scene68s'); } });
    delete globalThis.__S68s;
    record('F841c_stepbridge68_dispose_throwing_scene_still_disposes_gpu', dispN === 3, `dispN=${dispN}`);
  } catch (e) {
    delete globalThis.__S68s;
    record('F841c_stepbridge68_dispose_throwing_scene_still_disposes_gpu', false, 'threw: ' + e.message);
  }

  // --- F842: 69-gates.js ---
  try {
    const win = { document: {}, location: { search: '' }, YZW: { register() { throw new Error('boom:reg69'); } } };
    new Function('window', 'module', s69)(win, undefined);
    record('F842a_gates69_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F842a_gates69_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const fakeMenu = { querySelector: () => null, insertBefore() {} };
    const doc = { getElementById: (id) => id === 'menu' ? fakeMenu : null, createElement: () => ({ addEventListener() {} }) };
    const win = { document: doc, location: { search: '' }, YZW: { register(d) { def = d; } } };
    new Function('window', 'document', 'MutationObserver', 'module', s69)(win, doc, undefined, undefined);
    def.init({}, {});
    def.dispose();
    record('F842b_gates69_missing_mutation_observer_safe', true, 'survived missing MutationObserver in hookMenu()');
  } catch (e) {
    record('F842b_gates69_missing_mutation_observer_safe', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const ivs = [];
    const doc = { getElementById: () => null };
    const win = { document: doc, location: { search: '?gate=kotel' }, YZW: { register(d) { def = d; } } };
    new Function('window', 'document', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'module', s69)(
      win, doc, (fn) => { ivs.push(fn); return ivs.length; }, () => {}, () => 1, () => {}, undefined
    );
    def.init({ get stats() { throw new Error('boom:stats69'); } }, {});
    for (const fn of ivs) fn();
    def.dispose();
    record('F842c_gates69_poll_throwing_stats_isolated', true, 'survived throwing W.stats in URL poll interval');
  } catch (e) {
    record('F842c_gates69_poll_throwing_stats_isolated', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh201_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R201 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R201_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
