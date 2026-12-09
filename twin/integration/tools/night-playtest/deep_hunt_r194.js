#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R194 (F811-F814):
 *  - F811: twin/integration/world/adapters/10-physics.js (synced x2) — throwing YZW.register guard, throwing world.providers/sun isolated in dispose(), throwing soc() / frozen el isolated in hudPanels.render()
 *  - F812: twin/integration/world/adapters/35-camera.js (synced x2) — throwing YZW.register guard, throwing world.G27/camera isolated in update(), throwing YZW.notice/document isolated in YZCam.cycle()
 *  - F813: twin/integration/world/adapters/45-maritime.js (synced x2) — throwing YZW.register guard, throwing world.data getter in dispose() still disposes boat & maritime engine (0 leaks), frozen el isolated in hudPanels.render()
 *  - F814: twin/integration/world/adapters/55-aviation.js (synced x2) — throwing YZW.register guard, throwing world.camera/scene isolated in restoreEnv()/dispose(), frozen el / throwing world.player isolated in hudPanels.render()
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
  const s10 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/10-physics.js'), 'utf8');
  const s10P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/10-physics.js'), 'utf8');
  const s35 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/35-camera.js'), 'utf8');
  const s35P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/35-camera.js'), 'utf8');
  const s45 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/45-maritime.js'), 'utf8');
  const s45P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/45-maritime.js'), 'utf8');
  const s55 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/55-aviation.js'), 'utf8');
  const s55P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/55-aviation.js'), 'utf8');

  // --- F811: 10-physics.js ---
  try {
    new Function('YZW', 'window', s10)({ register() { throw new Error('boom:reg10'); } }, {});
    record('F811a_physics10_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F811a_physics10_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    new Function('YZW', 'window', s10)({ register(d) { def = d; } }, {});
    def.dispose({ get providers() { throw new Error('boom:pr10'); }, get sun() { throw new Error('boom:sun10'); } });
    record('F811b_physics10_dispose_throwing_world_isolated', true, 'survived throwing world getters in dispose');
  } catch (e) {
    record('F811b_physics10_dispose_throwing_world_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s10.replace('const D = {', 'const D = globalThis.__D10 = {');
    new Function('YZW', 'window', inst)({ register(d) { def = d; } }, {});
    globalThis.__D10.drone = { soc() { throw new Error('boom:soc10'); }, mode: 'gps' };
    def.hudPanels[0].render(Object.freeze({ textContent: '' }), { player: { mode: 'drone' } });
    delete globalThis.__D10;
    record('F811c_physics10_hudpanel_throwing_soc_and_synced', s10 === s10P, `synced=${s10 === s10P}`);
  } catch (e) {
    delete globalThis.__D10;
    record('F811c_physics10_hudpanel_throwing_soc_and_synced', false, 'threw: ' + e.message);
  }

  // --- F812: 35-camera.js ---
  try {
    new Function('YZW', 'window', s35)({ register() { throw new Error('boom:reg35'); } }, {});
    record('F812a_camera35_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F812a_camera35_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    new Function('YZW', 'window', s35)({ register(d) { def = d; } }, {});
    def.update(0.016, { get G27() { throw new Error('boom:g27_35'); }, get camera() { throw new Error('boom:cam35'); } });
    record('F812b_camera35_update_throwing_world_isolated', true, 'survived throwing G27/camera getters');
  } catch (e) {
    record('F812b_camera35_update_throwing_world_isolated', false, 'threw: ' + e.message);
  }
  try {
    const win = {};
    const yzw = { register() {}, notice() { throw new Error('boom:not35'); } };
    win.YZW = yzw;
    new Function('YZW', 'window', 'document', s35)(yzw, win, { getElementById() { throw new Error('boom:doc35'); } });
    win.YZCam.cycle();
    record('F812c_camera35_cycle_throwing_notice_and_synced', s35 === s35P, `synced=${s35 === s35P}`);
  } catch (e) {
    record('F812c_camera35_cycle_throwing_notice_and_synced', false, 'threw: ' + e.message);
  }

  // --- F813: 45-maritime.js ---
  try {
    new Function('YZW', s45)({ register() { throw new Error('boom:reg45'); } });
    record('F813a_maritime45_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F813a_maritime45_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, mDisp = 0, bDisp = 0;
    const inst = s45.replace('const X = {', 'const X = globalThis.__X45 = {');
    new Function('YZW', inst)({ register(d) { def = d; } });
    globalThis.__X45.M = { dispose() { mDisp++; } };
    globalThis.__X45.boat = { mesh: { geometry: { dispose() { bDisp++; } }, material: { dispose() { bDisp++; } } } };
    def.dispose({ get data() { throw new Error('boom:data45'); } });
    delete globalThis.__X45;
    record('F813b_maritime45_dispose_throwing_data_still_cleans', mDisp === 1 && bDisp === 2, `mDisp=${mDisp} bDisp=${bDisp}`);
  } catch (e) {
    delete globalThis.__X45;
    record('F813b_maritime45_dispose_throwing_data_still_cleans', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s45.replace('const X = {', 'const X = globalThis.__X45b = {');
    new Function('YZW', inst)({ register(d) { def = d; } });
    globalThis.__X45b.boat = { state: { u: 5, planing: true } };
    globalThis.__X45b.mod = { knots: v => v * 1.94 };
    def.hudPanels[0].render(Object.freeze({ textContent: '' }), { player: { mode: 'boat' } });
    delete globalThis.__X45b;
    record('F813c_maritime45_hudpanel_frozen_el_and_synced', s45 === s45P, `synced=${s45 === s45P}`);
  } catch (e) {
    delete globalThis.__X45b;
    record('F813c_maritime45_hudpanel_frozen_el_and_synced', false, 'threw: ' + e.message);
  }

  // --- F814: 55-aviation.js ---
  try {
    const yzw = { register() { throw new Error('boom:reg55'); } };
    new Function('window', 'YZW', 'module', s55)({ YZW: yzw }, yzw, undefined);
    record('F814a_aviation55_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F814a_aviation55_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    const mod = { exports: {} };
    new Function('window', 'module', s55)({}, mod);
    mod.exports.restoreEnv({ camFar0: 2000, fogFar0: 1500, fogNear0: 400 }, { get camera() { throw new Error('boom:cam55'); }, get scene() { throw new Error('boom:sc55'); } });
    record('F814b_aviation55_restoreEnv_throwing_world_isolated', true, 'survived throwing camera/scene in restoreEnv');
  } catch (e) {
    record('F814b_aviation55_restoreEnv_throwing_world_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const yzw = { register(d) { def = d; } };
    const inst = s55.replace('const A = {', 'const A = globalThis.__A55 = {');
    new Function('window', 'YZW', 'module', inst)({ YZW: yzw }, yzw, undefined);
    globalThis.__A55.jet = { hudData: () => ({ G: 2.5, stall: false }) };
    def.hudPanels[0].render(Object.freeze({ textContent: '' }), { player: { mode: 'jet' } });
    delete globalThis.__A55;
    record('F814c_aviation55_hudpanel_frozen_el_and_synced', s55 === s55P, `synced=${s55 === s55P}`);
  } catch (e) {
    delete globalThis.__A55;
    record('F814c_aviation55_hudpanel_frozen_el_and_synced', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh194_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R194 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R194_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
