#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R196 (F819-F822):
 *  - F819: twin/integration/world/adapters/30-atmo-lite.js (synced x2) — throwing YZW.register guard, mid-build GPU throw disposes pools/lamps/tex (0 leaks), throwing world getters / frozen el isolated in update()/dispose()/hudPanels
 *  - F820: twin/integration/world/adapters/50-life-lite.js (synced x2) — throwing YZW.register guard, mid-build GPU throw disposes carMesh/pedMesh/dotTex/heads (0 leaks), throwing world getters isolated in update()/hudPanels
 *  - F821: twin/integration/world/adapters/67-globe.js (synced x2) — throwing YZW.register guard, throwing world.renderer in dispose() still runs teardown & clears UI/state, throwing world.player/YZW.readInput isolated in update()/modes[0].update()
 *  - F822: twin/integration/world/adapters/68-map-layers.js (synced x2) — throwing YZW.register guard, throwing W.data in layer() isolated, throwing W.data/llToSample in onTap() isolated & synced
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
  const s30 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/30-atmo-lite.js'), 'utf8');
  const s30P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/30-atmo-lite.js'), 'utf8');
  const s50 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/50-life-lite.js'), 'utf8');
  const s50P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/50-life-lite.js'), 'utf8');
  const s67 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/67-globe.js'), 'utf8');
  const s67P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/67-globe.js'), 'utf8');
  const s68 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/68-map-layers.js'), 'utf8');
  const s68P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/68-map-layers.js'), 'utf8');

  // --- F819: 30-atmo-lite.js ---
  try {
    new Function('YZW', 'window', s30)({ register() { throw new Error('boom:reg30'); } }, {});
    record('F819a_atmo30_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F819a_atmo30_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, ptsN = 0;
    const created = [], disposed = [];
    const mk = (tag) => { const o = { tag, dispose() { disposed.push(tag); } }; created.push(o); return o; };
    const THREE = {
      SRGBColorSpace: 'srgb', AdditiveBlending: 2,
      PlaneGeometry: function () { return mk('plane'); },
      MeshBasicMaterial: function (opts) { const o = mk('mbm'); o.map = opts && opts.map; return o; },
      CanvasTexture: function () { return mk('tex'); },
      InstancedMesh: function (g, m) { const o = mk('im'); o.geometry = g; o.material = m; o.setColorAt = () => {}; return o; },
      BufferGeometry: function () { const o = mk('bg'); o.setAttribute = () => {}; o.setDrawRange = () => {}; return o; },
      BufferAttribute: function (a) { return { array: a }; },
      PointsMaterial: function (opts) { const o = mk('pm'); o.map = opts && opts.map; return o; },
      Points: function (g, m) { if (++ptsN === 2) throw new Error('boom:stars30'); return { geometry: g, material: m }; },
      Color: function () { return { set() { return this; }, lerp() { return this; }, setHex() { return this; }, multiplyScalar() { return this; } }; },
    };
    const doc = { createElement() { return { width: 0, height: 0, getContext() { return { createRadialGradient() { return { addColorStop() {} }; }, fillRect() {} }; } }; } };
    new Function('YZW', 'window', 'THREE', 'document', s30)({ register(d) { def = d; } }, {}, THREE, doc);
    try { def.init({ sun: { elevation: 30 }, weather: { cloud: 0 } }, { group: () => ({ add() {} }), on() {} }); } catch (_) {}
    const leaked = created.length - disposed.length;
    record('F819b_atmo30_midbuild_throw_no_gpu_leak', created.length >= 6 && leaked === 0, `created=${created.length} disposed=${disposed.length} leaked=${leaked}`);
  } catch (e) {
    record('F819b_atmo30_midbuild_throw_no_gpu_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s30.replace('const A = {', 'const A = globalThis.__A30 = {');
    new Function('YZW', 'window', inst)({ register(d) { def = d; } }, {});
    globalThis.__A30.stars = { position: { copy() {} } };
    def.update(0.016, { get camera() { throw new Error('boom:cam30'); } });
    def.dispose({ get data() { throw new Error('boom:data30'); } });
    def.hudPanels[0].render(Object.freeze({ textContent: '' }), { weather: { aqi: 180 } });
    delete globalThis.__A30;
    record('F819c_atmo30_throwing_world_frozen_el_and_synced', s30 === s30P, `synced=${s30 === s30P}`);
  } catch (e) {
    delete globalThis.__A30;
    record('F819c_atmo30_throwing_world_frozen_el_and_synced', false, 'threw: ' + e.message);
  }

  // --- F820: 50-life-lite.js ---
  try {
    new Function('YZW', s50)({ register() { throw new Error('boom:reg50'); } });
    record('F820a_life50_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F820a_life50_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, ptsN = 0;
    const created = [], disposed = [];
    const mk = (tag) => { const o = { tag, dispose() { disposed.push(tag); } }; created.push(o); return o; };
    const THREE = {
      AdditiveBlending: 2,
      Matrix4: function () {}, Quaternion: function () {}, Vector3: function () {}, Color: function () { return { setHex() {} }; },
      BoxGeometry: function () { const o = { translate() {}, toNonIndexed() { return { attributes: { position: { count: 1, array: new Float32Array(3) }, normal: { count: 1, array: new Float32Array(3) } }, dispose() {} }; } }; return o; },
      BufferGeometry: function () { const o = mk('bg'); o.setAttribute = () => {}; return o; },
      BufferAttribute: function (a) { return { array: a }; },
      MeshLambertMaterial: function () { return mk('mlm'); },
      InstancedMesh: function (g, m) { const o = mk('im'); o.isInstancedMesh = true; o.geometry = g; o.material = m; o.setColorAt = () => {}; return o; },
      CanvasTexture: function () { return mk('tex'); },
      PointsMaterial: function () { return mk('pm'); },
      Points: function (g, m) { if (++ptsN === 2) throw new Error('boom:tails50'); return { geometry: g, material: m }; },
    };
    const doc = { createElement() { return { width: 0, height: 0, getContext() { return { createRadialGradient() { return { addColorStop() {} }; }, fillRect() {} }; } }; } };
    new Function('YZW', 'window', 'THREE', 'document', s50)({ register(d) { def = d; } }, {}, THREE, doc);
    try { def.init({ player: { pos: { x: 0, z: 0 } }, data: { tiles: new Map() } }, { group: () => ({ add() {} }), on() {} }); } catch (_) {}
    const leaked = created.length - disposed.length;
    record('F820b_life50_midbuild_throw_no_gpu_leak', created.length >= 9 && leaked === 0, `created=${created.length} disposed=${disposed.length} leaked=${leaked}`);
  } catch (e) {
    record('F820b_life50_midbuild_throw_no_gpu_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s50.replace('const L = {', 'const L = globalThis.__L50 = {');
    new Function('YZW', inst)({ register(d) { def = d; } });
    globalThis.__L50.carMesh = {};
    globalThis.__L50.pedMesh = {};
    def.update(0.016, { get data() { throw new Error('boom:data50'); } });
    def.hudPanels[0].render({}, { get player() { throw new Error('boom:pl50'); } });
    delete globalThis.__L50;
    record('F820c_life50_throwing_world_isolated_and_synced', s50 === s50P, `synced=${s50 === s50P}`);
  } catch (e) {
    delete globalThis.__L50;
    record('F820c_life50_throwing_world_isolated_and_synced', false, 'threw: ' + e.message);
  }

  // --- F821: 67-globe.js ---
  try {
    const yzw = { register() { throw new Error('boom:reg67'); } };
    new Function('window', 'YZW', 'module', s67)({ YZW: yzw, location: { search: '' } }, yzw, undefined);
    record('F821a_globe67_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F821a_globe67_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, rDisp = 0, uiRem = 0;
    const yzw = { register(d) { def = d; } };
    const win = { YZW: yzw, location: { search: '' } };
    new Function('window', 'YZW', 'module', s67)(win, yzw, undefined);
    win.YZGlobe.S.built = true;
    win.YZGlobe.S.R = { dispose() { rDisp++; }, forceContextLoss() {} };
    win.YZGlobe.S.ui = { btn: { remove() { uiRem++; } } };
    def.dispose({ get renderer() { throw new Error('boom:ren67'); } });
    record('F821b_globe67_dispose_throwing_renderer_still_cleans', rDisp === 1 && uiRem === 1, `rDisp=${rDisp} uiRem=${uiRem}`);
  } catch (e) {
    record('F821b_globe67_dispose_throwing_renderer_still_cleans', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const yzw = { register(d) { def = d; }, readInput() { throw new Error('boom:inp67'); } };
    const win = { YZW: yzw, location: { search: '' }, YZDev: { D: { on: true, dist: 6000 } } };
    new Function('window', 'YZW', 'module', s67)(win, yzw, undefined);
    def.update(0.016, {});
    const res = def.modes[0].update(0.016, { get player() { throw new Error('boom:pl67'); } });
    record('F821c_globe67_update_throwing_input_player_and_synced', res && res.x === 0 && s67 === s67P, `ok=${!!res} synced=${s67 === s67P}`);
  } catch (e) {
    record('F821c_globe67_update_throwing_input_player_and_synced', false, 'threw: ' + e.message);
  }

  // --- F822: 68-map-layers.js ---
  try {
    new Function('YZW', 'window', 'document', 'location', 'module', s68)({ register() { throw new Error('boom:reg68'); } }, {}, {}, { search: '' }, undefined);
    record('F822a_maplayers68_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F822a_maplayers68_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const fakeEl = () => ({ style: {}, classList: { toggle() {}, remove() {} }, setAttribute() {}, append() {}, querySelector() { return { onclick: null, addEventListener() {}, classList: { toggle() {}, remove() {} }, style: {} }; }, remove() {} });
    const doc = { head: { appendChild() {} }, getElementById() { return null; }, createElement: fakeEl };
    const mapObj = { z: 16, layers: [], el: fakeEl(), close() {}, llToSample() { throw new Error('boom:ll68'); } };
    const win = { YZMap: mapObj };
    new Function('YZW', 'window', 'document', 'location', 'module', s68)({ register(d) { def = d; } }, win, doc, { search: '' }, undefined);
    def.init({ get data() { throw new Error('boom:data68'); } });
    mapObj.layers[0]({ moveTo() {}, lineTo() {}, closePath() {} }, { zi: 16, sc: 1, w: 500, h: 500, cxp: 0, cyp: 0 });
    record('F822b_maplayers68_layer_throwing_world_data_isolated', true, 'survived throwing W.data in layer()');
  } catch (e) {
    record('F822b_maplayers68_layer_throwing_world_data_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const fakeEl = () => ({ style: {}, classList: { toggle() {}, remove() {} }, setAttribute() {}, append() {}, querySelector() { return { onclick: null, addEventListener() {}, classList: { toggle() {}, remove() {} }, style: {} }; }, remove() {} });
    const doc = { head: { appendChild() {} }, getElementById() { return null; }, createElement: fakeEl };
    const mapObj = { z: 16, layers: [], el: fakeEl(), close() {}, llToSample() { throw new Error('boom:ll68'); } };
    const win = { YZMap: mapObj };
    new Function('YZW', 'window', 'document', 'location', 'module', s68)({ register(d) { def = d; } }, win, doc, { search: '' }, undefined);
    def.init({ get data() { throw new Error('boom:data68'); } });
    const tapRes = mapObj.onTap({ lat: 31.8, lon: 34.65 }, 100, 100, false);
    record('F822c_maplayers68_onTap_throwing_world_and_synced', tapRes === false && s68 === s68P, `tapRes=${tapRes} synced=${s68 === s68P}`);
  } catch (e) {
    record('F822c_maplayers68_onTap_throwing_world_and_synced', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh196_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R196 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R196_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
