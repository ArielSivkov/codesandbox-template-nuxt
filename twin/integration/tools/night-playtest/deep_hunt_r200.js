#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R200 (F835-F838):
 *  - F835: twin/integration/world/adapters/00-pres.js — throwing window.__yzPresBooted getter, throwing document.head getter, throwing window.addEventListener('pagehide') isolated
 *  - F836: twin/integration/world/adapters/01-version-hud.js — throwing window.YZW.register guard, throwing world.renderer & frozen badgeEl/panelEl in update(), throwing window.YZW_VersionHUD getter in dispose()
 *  - F837: twin/integration/world/adapters/02-security-and-unhang-fixes.js — throwing window.YZW.register guard, throwing Proxy isFrozen/window.YZW_SecUnhang at load, throwing getter on b.fl/b.f in formatBuildingPopupSafe()
 *  - F838: twin/integration/world/adapters/41-far.js — throwing YZW.register guard, throwing world.data/sky/scene in dispose() still disposes F.cap/F.globe/F.mask (0 leaks), throwing world.player/data in update() isolated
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
  const s00 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/00-pres.js'), 'utf8');
  const s01 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/01-version-hud.js'), 'utf8');
  const s02 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/02-security-and-unhang-fixes.js'), 'utf8');
  const s41 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/41-far.js'), 'utf8');

  // --- F835: 00-pres.js ---
  try {
    const win = {};
    Object.defineProperty(win, '__yzPresBooted', { get() { throw new Error('boom:pb00'); } });
    new Function('window', 'document', 'location', s00)(win, { readyState: 'complete', getElementById: () => null }, { search: '?pres=1' });
    record('F835a_pres00_throwing_booted_getter', true, 'survived throwing __yzPresBooted getter');
  } catch (e) {
    record('F835a_pres00_throwing_booted_getter', false, 'threw: ' + e.message);
  }
  try {
    const doc = {
      readyState: 'complete',
      get head() { throw new Error('boom:head00'); },
      getElementById: () => null,
    };
    new Function('window', 'document', 'location', 'setInterval', 'clearInterval', s00)(
      {}, doc, { search: '?pres=1' }, () => 1, () => {}
    );
    record('F835b_pres00_throwing_head_getter', true, 'survived throwing document.head getter');
  } catch (e) {
    record('F835b_pres00_throwing_head_getter', false, 'threw: ' + e.message);
  }
  try {
    const win = { addEventListener() { throw new Error('boom:ae00'); } };
    const doc = { readyState: 'complete', head: null, getElementById: () => null };
    new Function('window', 'document', 'location', 'setInterval', 'clearInterval', s00)(
      win, doc, { search: '?pres=1' }, () => 1, () => {}
    );
    record('F835c_pres00_throwing_pagehide_addEventListener', true, 'survived throwing pagehide addEventListener');
  } catch (e) {
    record('F835c_pres00_throwing_pagehide_addEventListener', false, 'threw: ' + e.message);
  }

  // --- F836: 01-version-hud.js ---
  try {
    const win = { YZW: { register() { throw new Error('boom:reg01'); } } };
    new Function('window', 'module', s01)(win, undefined);
    record('F836a_verhud01_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F836a_verhud01_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { YZW: { register(d) { def = d; } } };
    const inst = s01.replace('var S = {', 'var S = globalThis.__S01 = {');
    new Function('window', 'module', inst)(win, undefined);
    globalThis.__S01.accSec = 0.6;
    globalThis.__S01.badgeEl = Object.freeze({ textContent: '' });
    globalThis.__S01.panelEl = Object.freeze({ innerHTML: '', style: {} });
    globalThis.__S01.panelOpen = true;
    def.update(0.016, { get renderer() { throw new Error('boom:ren01'); } });
    delete globalThis.__S01;
    record('F836b_verhud01_update_throwing_renderer_frozen_el', true, 'survived throwing renderer & frozen badge/panel');
  } catch (e) {
    delete globalThis.__S01;
    record('F836b_verhud01_update_throwing_renderer_frozen_el', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { YZW: { register(d) { def = d; } } };
    Object.defineProperty(win, 'YZW_VersionHUD', { get() { throw new Error('boom:vh01'); }, set() {} });
    new Function('window', 'module', s01)(win, undefined);
    def.dispose();
    record('F836c_verhud01_dispose_throwing_global_getter', true, 'survived throwing YZW_VersionHUD getter in dispose()');
  } catch (e) {
    record('F836c_verhud01_dispose_throwing_global_getter', false, 'threw: ' + e.message);
  }

  // --- F837: 02-security-and-unhang-fixes.js ---
  try {
    const win = { YZW: { register() { throw new Error('boom:reg02'); } } };
    new Function('window', 'module', s02)(win, undefined);
    record('F837a_sec02_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F837a_sec02_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    const proxyWin = new Proxy({}, { isExtensible() { throw new Error('boom:proxy02'); } });
    new Function('window', 'module', s02)(proxyWin, undefined);
    record('F837b_sec02_throwing_proxy_isFrozen', true, 'survived throwing Proxy isExtensible/isFrozen');
  } catch (e) {
    record('F837b_sec02_throwing_proxy_isFrozen', false, 'threw: ' + e.message);
  }
  try {
    const mod = { exports: {} };
    new Function('window', 'module', s02)(undefined, mod);
    const out = mod.exports.formatBuildingPopupSafe({
      get fl() { throw new Error('boom:fl02'); },
      get f() { throw new Error('boom:f02'); },
    });
    record('F837c_sec02_popup_throwing_getters', typeof out === 'string' && out.includes('מבנה'), `out=${out}`);
  } catch (e) {
    record('F837c_sec02_popup_throwing_getters', false, 'threw: ' + e.message);
  }

  // --- F838: 41-far.js ---
  try {
    new Function('YZW', 'window', s41)({ register() { throw new Error('boom:reg41'); } }, {});
    record('F838a_far41_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F838a_far41_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, dispN = 0;
    const mk = () => ({ dispose() { dispN++; } });
    const inst = s41.replace('const F = {', 'const F = globalThis.__F41 = {');
    new Function('YZW', 'window', inst)({ register(d) { def = d; } }, {});
    globalThis.__F41.on = true;
    globalThis.__F41.cap = { geometry: mk(), material: mk() };
    globalThis.__F41.globe = { geometry: mk(), material: { map: mk(), dispose() { dispN++; } } };
    globalThis.__F41.mask = mk();
    def.dispose({
      get data() { throw new Error('boom:data41'); },
      get sky() { throw new Error('boom:sky41'); },
      get scene() { throw new Error('boom:scene41'); },
    });
    delete globalThis.__F41;
    record('F838b_far41_dispose_throwing_world_still_disposes_gpu', dispN === 6, `dispN=${dispN}`);
  } catch (e) {
    delete globalThis.__F41;
    record('F838b_far41_dispose_throwing_world_still_disposes_gpu', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    new Function('YZW', 'window', s41)({ register(d) { def = d; } }, {});
    def.update(0.016, { get player() { throw new Error('boom:pl41'); } });
    record('F838c_far41_update_throwing_player_isolated', true, 'survived throwing world.player in update()');
  } catch (e) {
    record('F838c_far41_update_throwing_player_isolated', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh200_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R200 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R200_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
