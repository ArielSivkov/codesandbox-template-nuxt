'use strict';
/**
 * Deep Hunt Round 167 (l029):
 *  F703: integration/world/js/sim.js (synced 3x) — frozen global G guard; windAt() frozen out / null near items / missing or throwing world.edge/H/isSea; sunHours() throwing near / non-finite coords / Symbol nx & stepDrone() null s.wind / frozen s / throwing collide/floor
 *  F704: integration/world/js/gpslock.js — frozen root guard; push() non-writable tFirst / sealed st guard; estimate() rejects out-of-range |lat|>90/|lon|>180 and avoids Math.min(...arr) stack overflow + status() primitive st guard
 *  F705: integration/world/js/mapi-bridge.js — frozen root & throwing YZW.register guard; init() isolates world.coords failure from world.mapiBridge registration; dispose() isolates each property cleanup & wgs84ToItm() pole/extreme safety
 *  F706: integration/world/js/comparecov.js — ringMissingText()/ringSummary() Symbol-safe and consistent positive check (fixes empty "חסר: " on [-1,-1]); visible()/blocked() Symbol-safe cam.hfov & b.minx; accumulate() frozen edge record / non-Map cov & crc32()/diffGrid() Symbol/size safety
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R167_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runLive() {
  if (PHASE !== 'after') return;
  let chromium;
  try { ({ chromium } = findPW()); } catch (_) {
    check('LIVE_world_clean', false, 'playwright missing');
    return;
  }
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh167_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F703: integration/world/js/sim.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'js/sim.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F703a: frozen global G does not throw at load
    try {
      const fr = Object.freeze({});
      vm.runInNewContext(src, { window: fr, globalThis: fr, Object, Array, Int8Array, Float64Array, Math, Number, String, Date, Intl, Error, console });
      aOk = true;
    } catch (_) {}

    // F703b: windAt() survives frozen out, null near items, missing/throwing world.edge/H/isSea
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, window: {}, Object, Array, Int8Array, Float64Array, Math, Number, String, Date, Intl, Error, console });
      const SIM = m.exports;
      const w1 = SIM.windAt(0, 5, 0, 0, {
        H() { throw new Error('h-boom'); },
        near() { return [null, { top: 20 }, { top: NaN }]; },
        edge() { throw new Error('edge-boom'); },
        isSea() { throw new Error('sea-boom'); },
      }, Object.freeze({}));
      const w2 = SIM.windAt(0, 5, 0, 0, { near() { return 42; } });
      const g1 = SIM.gustAt(0, 0, 5, 5, 0, 6, 1, Object.freeze({}));
      bOk = !!w1 && Number.isFinite(w1.speed) && !!w2 && Number.isFinite(w2.speed) && !!g1 && Number.isFinite(g1.u);
    } catch (_) {}

    // F703c: sunHours() survives throwing o.near / Symbol nx & stepDrone() survives s.wind=null / frozen s / throwing collide+floor
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, window: {}, Object, Array, Int8Array, Float64Array, Math, Number, String, Date, Intl, Error, console });
      const SIM = m.exports;
      const sh = SIM.sunHours({ x: 0, y: 10, z: 0, nx: Symbol('nx'), nz: 1, day: '2026-06-21', lat: 31.8, lon: 34.65, near() { throw new Error('near-boom'); } });
      const dr = SIM.newDrone(0, 10, 0, 0);
      dr.wind = null;
      const resDr = SIM.stepDrone(dr, { up: 1 }, 0.02, 0, {
        collide() { throw new Error('col-boom'); },
        floor() { throw new Error('fl-boom'); },
      });
      const frDr = SIM.stepDrone(Object.freeze({ x: 0, y: 0, z: 0 }), {}, 0.02, 0, null);
      cOk = !!sh && Number.isFinite(sh.hours) && !!resDr && Number.isFinite(resDr.y) && frDr !== undefined;
    } catch (_) {}

    check('F703a_sim_frozen_global', aOk, aOk ? 'frozen global guarded' : 'threw on frozen global');
    check('F703b_sim_windAt_gustAt_resilient', bOk, bOk ? 'windAt/gustAt survive frozen out & throwing world' : 'threw or NaN');
    check('F703c_sim_sunHours_stepDrone_resilient', cOk, cOk ? 'sunHours & stepDrone survive throws/null wind/Symbol' : 'threw');
  }

  // ---- F704: integration/world/js/gpslock.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'js/gpslock.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F704a: frozen root does not throw at script load
    try {
      const fr = Object.freeze({});
      vm.runInNewContext(src, { window: fr, globalThis: fr, Object, Array, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    // F704b: push() returns false instead of throwing when st.tFirst is non-writable
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Math, Number, String, console });
      const G = m.exports;
      const st = { fixes: [] };
      Object.defineProperty(st, 'tFirst', { value: null, writable: false, configurable: false });
      const r = G.push(st, { lat: 31.8, lon: 34.65, acc: 4, t: 10 });
      bOk = r === false;
    } catch (_) {}

    // F704c: estimate() rejects out-of-range lat/lon & avoids spread stack overflow on 200k fixes; status() rejects primitive st
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Math, Number, String, console });
      const G = m.exports;
      const badSt = { t0: 0, tFirst: 1, fixes: [{ lat: 999, lon: 999, acc: 3, t: 10 }] };
      const eBad = G.estimate(badSt, 11);
      const bigFixes = new Array(160000);
      for (let i = 0; i < bigFixes.length; i++) bigFixes[i] = { lat: 31.8, lon: 34.65, acc: 4, t: 10 };
      const eBig = G.estimate({ t0: 0, tFirst: 1, fixes: bigFixes }, 11);
      const sPrim = G.status(12345, 999);
      cOk = eBad === null && !!eBig && Math.abs(eBig.lat - 31.8) < 1e-6 && sPrim && sPrim.done === false && sPrim.reason === null;
    } catch (_) {}

    check('F704a_gpslock_frozen_root', aOk, aOk ? 'frozen root guarded' : 'threw on frozen root');
    check('F704b_gpslock_push_nonwritable_tFirst', bOk, bOk ? 'push returns false on non-writable tFirst' : 'threw');
    check('F704c_gpslock_estimate_range_big_prim', cOk, cOk ? 'estimate validates range & iterative min; status guards primitive' : 'failed/threw');
  }

  // ---- F705: integration/world/js/mapi-bridge.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'js/mapi-bridge.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F705a: frozen root & throwing YZW.register do not throw at load
    try {
      const fr = Object.freeze({ YZW: Object.freeze({ register() { throw new Error('reg-boom'); } }) });
      vm.runInNewContext(src, { globalThis: fr, Object, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    // F705b: init() isolates non-extensible world.coords from world.mapiBridge assignment
    try {
      let reg = null;
      const rootObj = { YZW: { register(spec) { reg = spec; } } };
      vm.runInNewContext(src, { globalThis: rootObj, Object, Math, Number, String, console });
      const world = { coords: Object.preventExtensions({ a: 1 }) };
      reg.init(world);
      bOk = world.mapiBridge === rootObj.ESHMapiBridge;
    } catch (_) {}

    // F705c: dispose() isolates throwing world.coords cleanup from removing world.mapiBridge
    try {
      let reg = null;
      const rootObj = { YZW: { register(spec) { reg = spec; } } };
      vm.runInNewContext(src, { globalThis: rootObj, Object, Math, Number, String, console });
      const world = { coords: {} };
      reg.init(world);
      Object.defineProperty(world, 'coords', { get() { throw new Error('coords-boom'); }, configurable: true });
      reg.dispose(world);
      cOk = !('mapiBridge' in world);
    } catch (_) {}

    check('F705a_mapi_bridge_frozen_root_reg', aOk, aOk ? 'frozen root & throwing register guarded' : 'threw');
    check('F705b_mapi_bridge_init_isolated', bOk, bOk ? 'init registers mapiBridge even if coords non-extensible' : 'aborted init');
    check('F705c_mapi_bridge_dispose_isolated', cOk, cOk ? 'dispose clears mapiBridge even if coords getter throws' : 'leaked mapiBridge');
  }

  // ---- F706: integration/world/js/comparecov.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'js/comparecov.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F706a: ringMissingText() & ringSummary() survive Symbol & negative counts consistently
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Uint8Array, Uint32Array, DataView, Math, Number, String, Date, console });
      const C = m.exports;
      const tSym = C.ringMissingText([0, Symbol('s'), 1]);
      const sSym = C.ringSummary([0, Symbol('s'), 1]);
      const tNeg = C.ringMissingText([-5, -1, 0]);
      aOk = typeof tSym === 'string' && sSym.done === 1 && tNeg === 'עוד לא צולם כלום מכאן';
    } catch (_) {}

    // F706b: visible() & blocked() survive Symbol cam.hfov and Symbol b.minx
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Uint8Array, Uint32Array, DataView, Math, Number, String, Date, console });
      const C = m.exports;
      const sq = [0, 0, 10, 0, 10, 10, 0, 10];
      const v = C.visible({ x: 5, z: 20, heading: 0, hfov: Symbol('fov') }, [{ id: 'b1', p: sq, minx: Symbol('x') }]);
      const bl = C.blocked(5, 20, 5, -5, [{ id: 'b1', p: sq, minx: Symbol('x') }]);
      bOk = Array.isArray(v) && typeof bl === 'boolean';
    } catch (_) {}

    // F706c: accumulate() survives frozen edge record & missing cov.set; crc32()/diffGrid() survive Symbol & huge dims
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Uint8Array, Uint32Array, DataView, Math, Number, String, Date, console });
      const C = m.exports;
      const cov = new Map();
      const inner = new Map([[0, Object.freeze({ q: 1, d: 30, f: 0.3 })]]);
      cov.set('b1', inner);
      C.accumulate(cov, [{ id: 'b1', edges: [{ i: 0, q: 2, d: 10, f: 1 }] }]);
      C.accumulate({ get() { return null; } }, [{ id: 'b2', edges: [{ i: 0, q: 1, d: 10, f: 1 }] }]);
      const crc = C.crc32({ length: 2, 0: Symbol('a'), 1: 65 });
      const dg = C.diffGrid([Symbol('r'), 0, 0, 255], [0, 0, 0, 255], 1, 1);
      const dgHuge = C.diffGrid({ length: 1e15 }, { length: 1e15 }, 1e6, 1e6);
      cOk = inner.get(0).q === 2 && Number.isFinite(crc) && dg && Number.isFinite(dg.mean) && dgHuge && dgHuge.mean === 0;
    } catch (_) {}

    check('F706a_comparecov_ring_symbol_neg', aOk, aOk ? 'ringMissingText/ringSummary safe on Symbol & negatives' : 'failed/threw');
    check('F706b_comparecov_vis_blocked_symbol', bOk, bOk ? 'visible/blocked safe on Symbol hfov/minx' : 'threw');
    check('F706c_comparecov_accum_crc_diff', cOk, cOk ? 'accumulate/crc32/diffGrid safe on frozen/Symbol/huge' : 'threw/failed');
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  console.log(`\n=== DEEP HUNT R167 (${PHASE}): ${passed}/${checks.length} ===`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 167, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  process.exit(passed === checks.length ? 0 : 1);
})();
