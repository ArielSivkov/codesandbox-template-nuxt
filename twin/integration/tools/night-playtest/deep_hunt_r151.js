#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R151_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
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
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const p = path.join(WORLD, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!p.startsWith(WORLD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh151_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F639: adapters/48-vegetation.js (x2 synced via sync-copies) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/48-vegetation.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/48-vegetation.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({});
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } },
        Set, URLSearchParams, Math, Number, String, Object, Array,
      });
      aOk = defs.length === 1 && defs[0].id === 'vegetation';
    } catch (_) {}
    check('F639a_veg_frozen_window_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let extReset = false;
      const win = {};
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } },
        Set, URLSearchParams, Math, Number, String, Object, Array,
      });
      win.YZVeg.veg = { dispose() { throw new Error('veg disp boom'); } };
      win.YZVeg.root = { parent: { remove() { throw new Error('root rm boom'); } } };
      win.YZVeg.keys.add('1_1');
      defs[0].dispose({ data: { W: { setTreesExternal(v) { if (v === false) extReset = true; } } } });
      bOk = extReset && win.YZVeg.root === null && win.YZVeg.veg === null && win.YZVeg.keys.size === 0;
    } catch (_) {}
    check('F639b_veg_dispose_isolates_root_remove_and_resets_treesExternal', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const win = {};
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } },
        Set, URLSearchParams, Math, Number, String, Object, Array,
      });
      win.YZVeg.veg = { update() { throw new Error('veg upd boom'); }, setLight() { throw new Error('light boom'); } };
      win.YZVeg.F = { update() { throw new Error('flora upd boom'); } };
      defs[0].update(0.016, { camera: {}, hemi: { intensity: 1, color: {}, groundColor: {} } });
      cOk = src === prevSrc;
    } catch (_) {}
    check('F639c_veg_update_isolated_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F640: adapters/62-telemetry.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/62-telemetry.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/62-telemetry.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const badLoc = { search: '?p=tester' };
      Object.defineProperty(badLoc, 'hostname', { get() { throw new Error('host boom'); } });
      const win = Object.freeze({ addEventListener() {}, removeEventListener() {} });
      const fakeDoc = { body: { appendChild() {} }, getElementById: () => null, createElement: () => ({ id: '', textContent: '', style: {} }), addEventListener() {}, removeEventListener() {}, querySelector: () => null };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: badLoc,
        URLSearchParams, Date, Math, Number, String, Object, Array, JSON,
        setInterval: () => 1, clearInterval() {}, addEventListener() {}, removeEventListener() {},
      });
      aOk = true;
    } catch (_) {}
    check('F640a_telemetry_frozen_window_and_throwing_hostname_safe', aOk, `aOk=${aOk}`);

    try {
      const listeners = {};
      const removed = [];
      const win = {
        addEventListener(k, fn) { listeners[k] = fn; },
        removeEventListener(k) { removed.push(k); },
      };
      const fakeDoc = {
        hidden: false,
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: () => ({ id: '', textContent: '', style: {} }),
        addEventListener(k, fn) { listeners['doc:' + k] = fn; },
        removeEventListener(k) { removed.push('doc:' + k); },
        querySelector: () => null,
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '?p=tester', hostname: 'example.com' },
        URLSearchParams, Date, Math, Number, String, Object, Array, JSON,
        setInterval: () => 1, clearInterval() {}, addEventListener() {}, removeEventListener() {},
      });
      const poison = { toString() { throw new Error('toString boom'); } };
      listeners.error({ message: poison, filename: poison, lineno: 1 });
      listeners.unhandledrejection({ reason: poison });
      listeners.pagehide();
      bOk = removed.includes('error') && removed.includes('unhandledrejection') && removed.includes('doc:visibilitychange');
    } catch (_) {}
    check('F640b_telemetry_poison_error_reason_safe_and_pagehide_cleans_listeners', bOk, `bOk=${bOk}`);

    try {
      let sampleFn = null;
      const win = {
        G27: { S: { p: { x: Symbol('sx'), y: 0, z: 0 }, speed: Symbol('sv') }, fps: () => 60 },
        YZW: { mode() { throw new Error('mode boom'); } },
        addEventListener() {}, removeEventListener() {},
      };
      const fakeDoc = {
        hidden: false, body: { appendChild() {} }, getElementById: () => null,
        createElement: () => ({ id: '', textContent: '', style: {} }), addEventListener() {}, removeEventListener() {}, querySelector: () => null,
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '?p=tester', hostname: 'example.com' },
        URLSearchParams, Date, Math, Number, String, Object, Array, JSON,
        setInterval(fn, ms) { if (ms === 2000) sampleFn = fn; return 1; }, clearInterval() {}, addEventListener() {}, removeEventListener() {},
      });
      sampleFn(); // Symbol speed & throwing YZW.mode() must not throw!
      cOk = src === prevSrc && Array.isArray(win.__w27tel.ev) && win.__w27tel.ev.some(e => e.k === 's');
    } catch (_) {}
    check('F640c_telemetry_sample_symbol_speed_throwing_mode_and_preview_sync', cOk, `cOk=${cOk}`);
  }

  // ---- F641: adapters/69-gates.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/69-gates.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const fakeDoc = { getElementById: () => null };
      const win = Object.freeze({ YZW: { register(d) { defs.push(d); }, notice() {} }, document: fakeDoc, location: { search: '' } });
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: win.YZW,
        URLSearchParams, Math, Number, String, Object, Array, setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
      });
      aOk = defs.length === 1 && defs[0].id === 'gates';
    } catch (_) {}
    check('F641a_gates_frozen_root_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let rowRemoved = false;
      class FakeMO { observe() {} disconnect() { throw new Error('obs boom'); } }
      const fakeMenu = { querySelector: () => null, insertBefore() {} };
      const fakeDoc = {
        getElementById: (id) => id === 'menu' ? fakeMenu : id === 'yzGatesRow' ? { remove() { rowRemoved = true; } } : null,
        createElement: () => ({ id: '', innerHTML: '', addEventListener() {} }),
      };
      const win = { YZW: { register(d) { defs.push(d); }, notice() {} }, document: fakeDoc, location: { search: '' } };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: win.YZW, MutationObserver: FakeMO,
        URLSearchParams, Math, Number, String, Object, Array, setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
      });
      defs[0].init({}, { on() {} });
      defs[0].dispose();
      bOk = rowRemoved;
    } catch (_) {}
    check('F641b_gates_dispose_isolates_observer_disconnect_and_removes_row', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const fakeDoc = { body: { classList: { remove() {} } }, getElementById: () => null };
      const yzw = { register(d) { defs.push(d); }, notice() {}, mode: () => 'walk', placeAt() {}, syncURL() {} };
      const win = { YZW: yzw, document: fakeDoc, location: { search: '' } };
      let tNow = 1000;
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: yzw,
        URLSearchParams, Math, Number, String, Object, Array, performance: { now: () => (tNow += 700) },
        setInterval: () => 1, clearInterval() {}, setTimeout: (fn) => { fn(); return 1; }, clearTimeout() {},
      });
      const world = {
        stats: { startMs: 1 },
        coords: { wgs84ToItm: () => ({ E: 166000, N: 634000 }) },
        G27: {
          S: { p: { x: 0, y: 5, z: 0 } },
          W: {
            bounds: { minx: -1000, maxx: 1000, minz: -1000, maxz: 1000 },
            toScene: () => ({ x: 10, z: 10 }),
            toITM: () => ({ E: 166000, N: 634000 }),
            pending: () => 0,
            H() { throw new Error('H boom'); },
          },
        },
      };
      defs[0].init(world, { on() {} });
      const res = await win.YZGates.go({ id: 'test', city: '', name: 'טסט', lat: 31.8, lon: 34.65, face: 0 });
      cOk = res && res.ok === true && res.ground === 0;
    } catch (_) {}
    check('F641c_gates_go_survives_throwing_H_after_teleport', cOk, `cOk=${cOk}`);
  }

  // ---- F642: adapters/63-hud-clean.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/63-hud-clean.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/63-hud-clean.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const win = Object.freeze({});
      const fakeDoc = { head: null, body: null, getElementById: () => null, addEventListener() {}, removeEventListener() {} };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '' },
        URLSearchParams, Set, Object, Array,
        setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
        addEventListener() {}, removeEventListener() {},
      });
      aOk = true;
    } catch (_) {}
    check('F642a_hud_clean_frozen_window_safe', aOk, `aOk=${aOk}`);

    try {
      let phCb = null, ivCb = null, obsDisconn = 0;
      class FakeMO { observe() {} disconnect() { obsDisconn++; throw new Error('mo boom'); } }
      const mkEl = () => ({ id: '', className: '', textContent: '', dataset: {}, style: {}, children: [], classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } }, setAttribute() {}, appendChild() {}, insertBefore() {}, addEventListener() {}, querySelector: () => null });
      const topEl = mkEl();
      const nmEl = mkEl();
      const fakeDoc = {
        head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {}, toggle() { return false; } } },
        createElement: mkEl,
        getElementById: (id) => id === 'top' ? topEl : id === 'nMine' ? nmEl : null,
        addEventListener() {}, removeEventListener() { throw new Error('doc rmEvt boom'); },
      };
      const win = {};
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '' }, MutationObserver: FakeMO,
        URLSearchParams, Set, Object, Array,
        setInterval(fn) { ivCb = fn; return 1; }, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
        addEventListener(k, fn) { if (k === 'pagehide') phCb = fn; },
        removeEventListener() { throw new Error('win rmEvt boom'); },
      });
      ivCb();
      phCb();
      bOk = obsDisconn === 2 && win.__yzHudClean === false;
    } catch (_) {}
    check('F642b_hud_clean_pagehide_isolates_listeners_and_both_observers', bOk, `bOk=${bOk}`);

    try {
      let ivCb = null;
      const topEl = { id: 'top', children: [], insertBefore() {} };
      const fakeDoc = {
        head: null, body: null, // body is null before DOM ready!
        getElementById: (id) => id === 'top' ? topEl : null,
        createElement: () => ({ id: '', className: '', dataset: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } }),
        addEventListener() {}, removeEventListener() {},
      };
      vm.runInNewContext(src, {
        window: {}, document: fakeDoc, location: { search: '' },
        URLSearchParams, Set, Object, Array,
        setInterval(fn) { ivCb = fn; return 1; }, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
        addEventListener() {}, removeEventListener() {},
      });
      ivCb(); // must return cleanly when document.body is null!
      cOk = src === prevSrc;
    } catch (_) {}
    check('F642c_hud_clean_null_body_safe_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 151, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R151 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
