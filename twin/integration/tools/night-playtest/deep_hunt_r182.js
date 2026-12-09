#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R182 (F763-F766):
 *  - F763: twin/aviation/src/atmo.js (synced 3x) — isa() survives non-writable own prop, frozen prototype prop, and throwing setter on out
 *  - F764: twin/aviation/src/sun.js (synced 3x) — sunLocal() isolates throwing getters on frame, opts, and date.getTime
 *  - F765: twin/engine/proposal-v2-binary/tileworker-yzb6.js — frozen G/self init guard, parseContainer validates ArrayBuffer/View, handle() isolates throwing getters & Symbol lod
 *  - F766: twin/sky/tools/build.mjs (+ rebuilt sky/dist/esh27-sky.js & .mjs, synced 3x) — generated bundle survives frozen window/globalThis and frozen module
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const { execFileSync } = require('child_process');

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

function throwingObj(keys) {
  const o = {};
  for (const k of keys) {
    Object.defineProperty(o, k, {
      enumerable: true,
      get() { throw new Error('boom:' + k); }
    });
  }
  return o;
}

function makeYzt1Empty(tx, ty) {
  const ab = new ArrayBuffer(20);
  const dv = new DataView(ab);
  dv.setUint8(0, 0x59); dv.setUint8(1, 0x5a); dv.setUint8(2, 0x54); dv.setUint8(3, 0x31); // YZT1
  dv.setInt32(8, tx, true);
  dv.setInt32(12, ty, true);
  dv.setUint32(16, 0, true);
  return ab;
}

async function runTests() {
  const bust = '?t=' + Date.now();
  const atmoMod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/atmo.js')).href + bust);
  const sunMod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/sun.js')).href + bust);
  const yzb6Src = fs.readFileSync(path.join(TWIN, 'engine/proposal-v2-binary/tileworker-yzb6.js'), 'utf8');
  const skyDistSrc = fs.readFileSync(path.join(TWIN, 'sky/dist/esh27-sky.js'), 'utf8');
  const skyBuildSrc = fs.readFileSync(path.join(TWIN, 'sky/tools/build.mjs'), 'utf8');

  // --- F763: aviation/src/atmo.js ---
  // F763a: non-writable own property on out
  try {
    const out = Object.defineProperty({}, 'T', { value: 1, writable: false, enumerable: true });
    const r = atmoMod.isa(5000, out);
    const ok = r && Number.isFinite(r.T) && r.T > 200 && Number.isFinite(r.rho) && r.rho > 0 && Number.isFinite(r.p);
    record('F763a_atmo_nonwritable_own_out', ok, `T=${r && r.T} rho=${r && r.rho}`);
  } catch (e) {
    record('F763a_atmo_nonwritable_own_out', false, 'threw: ' + e.message);
  }

  // F763b: inherited non-writable property on prototype of extensible out
  try {
    const proto = Object.freeze({ T: 1, rho: 1, p: 1, a: 1, sigma: 1 });
    const out = Object.create(proto);
    const r = atmoMod.isa(5000, out);
    const ok = r && Number.isFinite(r.T) && r.T > 200 && Number.isFinite(r.rho) && r.rho > 0.5 && r.rho < 1.0;
    record('F763b_atmo_frozen_proto_out', ok, `T=${r && r.T} rho=${r && r.rho}`);
  } catch (e) {
    record('F763b_atmo_frozen_proto_out', false, 'threw: ' + e.message);
  }

  // F763c: throwing setter on out (including high-alt >86km & Infinity branches)
  try {
    const mkBad = () => ({ set T(_) { throw new Error('boom:T'); }, set rho(_) { throw new Error('boom:rho'); } });
    const r1 = atmoMod.isa(100000, mkBad());
    const r2 = atmoMod.isa(Infinity, mkBad());
    const ok = r1 && Number.isFinite(r1.rho) && r1.rho > 0 && r2 && r2.rho === 0 && Number.isFinite(r2.a);
    record('F763c_atmo_throwing_setter_out', ok, `r1.rho=${r1 && r1.rho} r2.a=${r2 && r2.a}`);
  } catch (e) {
    record('F763c_atmo_throwing_setter_out', false, 'threw: ' + e.message);
  }

  // --- F764: aviation/src/sun.js ---
  const t0 = Date.UTC(2026, 5, 21, 9, 0, 0);
  // F764a: throwing getters on frame
  try {
    const r = sunMod.sunLocal(t0, throwingObj(['lat0', 'lon0', 'gamma']));
    const ok = r && r.dir && Number.isFinite(r.elevation) && Number.isFinite(r.azimuth);
    record('F764a_sun_throwing_frame', ok, `el=${r && r.elevation}`);
  } catch (e) {
    record('F764a_sun_throwing_frame', false, 'threw: ' + e.message);
  }

  // F764b: throwing getter on opts.refraction
  try {
    const r = sunMod.sunLocal(t0, { lat0: 31.8, lon0: 34.65, gamma: 0 }, throwingObj(['refraction']));
    const ok = r && r.dir && Number.isFinite(r.elevation) && Number.isFinite(r.azimuth);
    record('F764b_sun_throwing_opts', ok, `el=${r && r.elevation}`);
  } catch (e) {
    record('F764b_sun_throwing_opts', false, 'threw: ' + e.message);
  }

  // F764c: throwing getTime property getter on date & Symbol date
  try {
    const r1 = sunMod.sunLocal(throwingObj(['getTime']), { lat0: 31.8, lon0: 34.65 });
    const r2 = sunMod.sunLocal(Symbol('date'), { lat0: 31.8, lon0: 34.65 });
    const ok = r1 && Number.isFinite(r1.elevation) && r2 && Number.isFinite(r2.elevation);
    record('F764c_sun_throwing_date_and_symbol', ok, `el1=${r1 && r1.elevation} el2=${r2 && r2.elevation}`);
  } catch (e) {
    record('F764c_sun_throwing_date_and_symbol', false, 'threw: ' + e.message);
  }

  // --- F765: engine/proposal-v2-binary/tileworker-yzb6.js ---
  function loadYzb6(frozenG, fakeFetch) {
    const G = frozenG ? Object.freeze({}) : {};
    const fn = new Function('self', 'window', 'document', 'fetch', 'performance', 'DecompressionStream', yzb6Src + '\nreturn G_RET;');
    // Actually use standard load without modifying src:
    const fn2 = new Function('self', 'window', 'document', 'fetch', 'performance', 'DecompressionStream', yzb6Src);
    fn2(G, G, {}, fakeFetch, { now: () => 0 }, undefined);
    return G.YZWorkerLocal || null;
  }

  // F765a: frozen global G / self does not throw on load
  try {
    loadYzb6(true, async () => ({ ok: false, status: 404 }));
    record('F765a_yzb6_frozen_global', true, 'loaded cleanly on frozen G');
  } catch (e) {
    record('F765a_yzb6_frozen_global', false, 'threw: ' + e.message);
  }

  // F765b: parseContainer validates ArrayBuffer/View and rejects fake {byteLength:100} cleanly
  try {
    const api = loadYzb6(false, async () => ({ ok: true, arrayBuffer: async () => ({ byteLength: 100 }) }));
    let err = '';
    try { await api.handle({ type: 'build', key: '1_1', lod: 0 }); } catch (e) { err = e.message; }
    const ok = /bad container buffer/i.test(err);
    record('F765b_yzb6_parseContainer_validates_buffer', ok, `err=${err}`);
  } catch (e) {
    record('F765b_yzb6_parseContainer_validates_buffer', false, 'threw: ' + e.message);
  }

  // F765c: handle() isolates throwing getters and Symbol lod
  try {
    const emptyTile = makeYzt1Empty(2, 2);
    const api = loadYzb6(false, async () => ({ ok: true, arrayBuffer: async () => emptyTile }));
    const rThrow = await api.handle(throwingObj(['type', 'key', 'lod']));
    const rSym = await api.handle({ type: 'build', key: '2_2', lod: Symbol('lod') });
    const ok = rThrow && rThrow.ok === false && Array.isArray(rSym) && rSym[0] && rSym[0].key === '2_2' && typeof rSym[0].lod === 'number';
    record('F765c_yzb6_throwing_and_symbol_lod', ok, `rThrow=${JSON.stringify(rThrow)} lod=${rSym && rSym[0] && rSym[0].lod}`);
  } catch (e) {
    record('F765c_yzb6_throwing_and_symbol_lod', false, 'threw: ' + e.message);
  }

  // --- F766: sky/tools/build.mjs + sky/dist/esh27-sky.js ---
  // F766a: dist/esh27-sky.js survives frozen window/globalThis
  try {
    const frozenW = Object.freeze({});
    new Function('window', 'globalThis', 'module', skyDistSrc)(frozenW, frozenW, undefined);
    record('F766a_sky_dist_frozen_window', true, 'no throw on frozen window');
  } catch (e) {
    record('F766a_sky_dist_frozen_window', false, 'threw: ' + e.message);
  }

  // F766b: dist/esh27-sky.js survives frozen module
  try {
    const G = {};
    const frozenMod = Object.freeze({ exports: Object.freeze({}) });
    new Function('window', 'globalThis', 'module', skyDistSrc)(G, G, frozenMod);
    const ok = !!(G.ESH27Sky && typeof G.ESH27Sky.createSkyState === 'function' && G.ESH27Sky.VERSION);
    record('F766b_sky_dist_frozen_module', ok, `hasAPI=${ok}`);
  } catch (e) {
    record('F766b_sky_dist_frozen_module', false, 'threw: ' + e.message);
  }

  // F766c: build.mjs emits guarded exports and passes --check
  try {
    const hasGuard = /try\s*\{\s*G\.ESH27Sky\s*=\s*__api/.test(skyBuildSrc) && /try\s*\{\s*module\.exports\s*=\s*__api/.test(skyBuildSrc);
    let checkOk = false;
    try {
      execFileSync(process.execPath, [path.join(TWIN, 'sky/tools/build.mjs'), '--check'], { stdio: 'pipe' });
      checkOk = true;
    } catch (_) {}
    record('F766c_sky_build_guarded_and_fresh', hasGuard && checkOk, `hasGuard=${hasGuard} checkOk=${checkOk}`);
  } catch (e) {
    record('F766c_sky_build_guarded_and_fresh', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh182_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R182 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R182_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
