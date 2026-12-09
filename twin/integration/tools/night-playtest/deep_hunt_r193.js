#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R193 (F807-F810):
 *  - F807: twin/integration/world/adapters/32-atmosphere.js (synced x2) — throwing YZW.register guard, throwing world.player/pos isolated in update(), throwing world.scene/sky isolated in dispose()
 *  - F808: twin/integration/world/adapters/48-vegetation.js (synced x2) — throwing YZW.register guard, throwing world.camera isolated in update(), throwing world.player / frozen el isolated in hudPanels.render()
 *  - F809: twin/integration/world/adapters/56-assets.js (synced x2) — throwing YZW.register guard, throwing world.scene getter disposes gltf.scene (0 leaks), throwing S.car.remove getter still disposes S.model
 *  - F810: twin/integration/world/adapters/60-audio.js (synced x2) — throwing YZW.register guard, throwing document.getElementById isolated in dispose()/cleanup(), throwing world.camera/player isolated in update()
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
  const s32 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/32-atmosphere.js'), 'utf8');
  const s32P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/32-atmosphere.js'), 'utf8');
  const s48 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/48-vegetation.js'), 'utf8');
  const s48P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/48-vegetation.js'), 'utf8');
  const s56 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/56-assets.js'), 'utf8');
  const s56P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/56-assets.js'), 'utf8');
  const s60 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/60-audio.js'), 'utf8');
  const s60P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/60-audio.js'), 'utf8');

  // --- F807: 32-atmosphere.js ---
  try {
    new Function('YZW', s32)({ register() { throw new Error('boom:reg32'); } });
    record('F807a_atmo32_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F807a_atmo32_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    new Function('YZW', s32)({ register(d) { def = d; } });
    const badW = { get scene() { throw new Error('boom:sc32'); }, get sky() { throw new Error('boom:sky32'); }, get providers() { throw new Error('boom:pr32'); } };
    def.dispose(badW);
    record('F807b_atmo32_dispose_throwing_world_isolated', true, 'survived throwing world getters in dispose');
  } catch (e) {
    record('F807b_atmo32_dispose_throwing_world_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    // inject Z.atmo via init-like check or verify update isolates throwing world.player
    const instrumented = s32.replace('const Z = {', 'const Z = globalThis.__Z32 = {');
    new Function('YZW', instrumented)({ register(d) { def = d; } });
    globalThis.__Z32.atmo = { update() {}, setFocus() {} };
    def.update(0.016, { get player() { throw new Error('boom:pl32'); } });
    delete globalThis.__Z32;
    record('F807c_atmo32_update_throwing_player_and_synced', s32 === s32P, `synced=${s32 === s32P}`);
  } catch (e) {
    delete globalThis.__Z32;
    record('F807c_atmo32_update_throwing_player_and_synced', false, 'threw: ' + e.message);
  }

  // --- F808: 48-vegetation.js ---
  try {
    new Function('window', 'YZW', s48)({}, { register() { throw new Error('boom:reg48'); } });
    record('F808a_veg48_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F808a_veg48_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = {};
    new Function('window', 'YZW', s48)(win, { register(d) { def = d; } });
    win.YZVeg.veg = { update() {}, setLight() {} };
    def.update(0.016, { get camera() { throw new Error('boom:cam48'); } });
    record('F808b_veg48_update_throwing_camera_isolated', true, 'survived throwing world.camera');
  } catch (e) {
    record('F808b_veg48_update_throwing_camera_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = {};
    new Function('window', 'YZW', s48)(win, { register(d) { def = d; } });
    win.YZVeg.keys.add('180_660');
    def.hudPanels[0].render(Object.freeze({ textContent: '' }), { player: { mode: 'dev' } });
    def.hudPanels[0].render({}, { get player() { throw new Error('boom:pl48'); } });
    record('F808c_veg48_hudpanel_frozen_el_and_synced', s48 === s48P, `synced=${s48 === s48P}`);
  } catch (e) {
    record('F808c_veg48_hudpanel_frozen_el_and_synced', false, 'threw: ' + e.message);
  }

  // --- F809: 56-assets.js ---
  try {
    new Function('window', 'YZW', s56)({}, { register() { throw new Error('boom:reg56'); } });
    record('F809a_assets56_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F809a_assets56_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    let disposed = 0;
    const fakeGltf = { scene: { traverse(fn) { fn({ geometry: { dispose() { disposed++; } }, material: { dispose() { disposed++; } } }); } } };
    const win = { ESH_GLTF: { GLTFLoader: function () { this.load = (_u, ok) => ok(fakeGltf); } } };
    new Function('window', 'YZW', s56)(win, { register(d) { def = d; } });
    const badW = { get scene() { throw new Error('boom:sc56'); } };
    await def.init(badW, {});
    record('F809b_assets56_throwing_scene_disposes_gltf', disposed === 2, `disposed=${disposed}`);
  } catch (e) {
    record('F809b_assets56_throwing_scene_disposes_gltf', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    let disposed = 0;
    const instrumented = s56.replace('const S = {', 'const S = globalThis.__S56 = {');
    new Function('window', 'YZW', instrumented)({}, { register(d) { def = d; } });
    globalThis.__S56.car = { get remove() { throw new Error('boom:rm56'); } };
    globalThis.__S56.model = { traverse(fn) { fn({ geometry: { dispose() { disposed++; } } }); } };
    def.dispose();
    delete globalThis.__S56;
    record('F809c_assets56_dispose_throwing_car_remove_and_synced', disposed === 1 && s56 === s56P, `disposed=${disposed} synced=${s56 === s56P}`);
  } catch (e) {
    delete globalThis.__S56;
    record('F809c_assets56_dispose_throwing_car_remove_and_synced', false, 'threw: ' + e.message);
  }

  // --- F810: 60-audio.js ---
  try {
    new Function('YZW', s60)({ register() { throw new Error('boom:reg60'); } });
    record('F810a_audio60_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F810a_audio60_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const badDoc = { getElementById() { throw new Error('boom:doc60'); } };
    new Function('YZW', 'document', s60)({ register(d) { def = d; } }, badDoc);
    def.dispose({});
    record('F810b_audio60_dispose_throwing_doc_isolated', true, 'survived throwing document.getElementById');
  } catch (e) {
    record('F810b_audio60_dispose_throwing_doc_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const instrumented = s60.replace('const A = {', 'const A = globalThis.__A60 = {');
    new Function('YZW', instrumented)({ register(d) { def = d; } });
    globalThis.__A60.au = { setListenerFromCamera() {}, setEnvironment() {}, update() {} };
    def.update(0.016, { get camera() { throw new Error('boom:cam60'); }, get player() { throw new Error('boom:pl60'); } });
    delete globalThis.__A60;
    record('F810c_audio60_update_throwing_camera_and_synced', s60 === s60P, `synced=${s60 === s60P}`);
  } catch (e) {
    delete globalThis.__A60;
    record('F810c_audio60_update_throwing_camera_and_synced', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh193_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R193 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R193_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
