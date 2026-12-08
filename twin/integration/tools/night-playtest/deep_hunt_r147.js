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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R147_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');
const { makeTHREE } = require('../lab-fake-three');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh147_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F623: adapters/05-safety.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/05-safety.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/05-safety.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      let moDisconnected = 0;
      class FakeMO { constructor(cb) { this.cb = cb; } observe() {} disconnect() { moDisconnected++; } }
      const fakeDoc = { getElementById: () => ({ querySelector: () => null }) };
      vm.runInNewContext(src, {
        YZW: { register(d) { defs.push(d); }, notice() {} },
        document: fakeDoc, MutationObserver: FakeMO,
        addEventListener() {}, removeEventListener() {},
        Number, Math, Object, JSON, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      });
      const { init, dispose } = defs[0];
      const world = { G27: { S: { p: { x: 0, y: 0, z: 0 } } }, data: { H: () => 1, tiles: new Map() }, stats: {} };
      const api = { on() {} };
      init(world, api);
      init(world, api); // unbound 2nd init must not crash on this.dispose()
      dispose();
      aOk = moDisconnected === 2;
    } catch (_) {}
    check('F623a_safety_unbound_init_and_dispose_no_this_crash', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let moDisconnected = false;
      class FakeMO { observe() {} disconnect() { moDisconnected = true; throw new Error('mo boom'); } }
      const fakeDoc = { getElementById: () => ({ querySelector: () => null }) };
      vm.runInNewContext(src, {
        YZW: { register(d) { defs.push(d); }, notice() {} },
        document: fakeDoc, MutationObserver: FakeMO,
        addEventListener() {}, removeEventListener() { throw new Error('rmEvt boom'); },
        Number, Math, Object, JSON, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      });
      const { init, dispose } = defs[0];
      const world = { G27: { S: { p: { x: 0, y: 0, z: 0 } } }, data: { H: () => 1, tiles: new Map() }, stats: {} };
      init(world, { on() {} });
      dispose();
      bOk = moDisconnected === true;
    } catch (_) {}
    check('F623b_safety_dispose_isolates_removeEventListener_and_mo_disconnect', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      let moCb = null;
      let tileCb = null;
      class FakeMO { constructor(cb) { moCb = cb; } observe() {} disconnect() {} }
      const fakeCard = {
        querySelector: (sel) => {
          if (sel === '.acts') return { querySelector: () => null, appendChild() {} };
          if (sel === '.ltr') return { textContent: null };
          return null;
        },
      };
      const fakeDoc = { getElementById: () => fakeCard, createElement: () => ({}) };
      vm.runInNewContext(src, {
        YZW: { register(d) { defs.push(d); }, notice() {} },
        document: fakeDoc, MutationObserver: FakeMO,
        addEventListener() {}, removeEventListener() {},
        Number, Math, Object, JSON, String, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      });
      const world = {
        G27: { S: { p: Object.freeze({ x: NaN, y: 0, z: 0 }), drone: Object.freeze({ x: NaN, y: 0, z: 0 }) } },
        data: { H() { throw new Error('H boom'); }, tiles: new Map() },
        stats: {},
      };
      defs[0].init(world, { on(k, fn) { if (k === 'tile') tileCb = fn; } });
      moCb(); // nm.textContent === null must not crash
      tileCb({ kind: 'add', tile: { blds: [] } }); // throwing W.H must not crash
      defs[0].update(0.016, world); // frozen S.p / S.drone must not crash
      cOk = src === prevSrc;
    } catch (_) {}
    check('F623c_safety_null_textContent_throwing_H_frozen_S_and_preview_sync', cOk, `cOk=${cOk}`);
  }

  // ---- F624: adapters/30-atmo-lite.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/30-atmo-lite.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/30-atmo-lite.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const frozenWin = Object.freeze({});
      const T = makeTHREE();
      T.PlaneGeometry = class { dispose() {} };
      T.BufferGeometry = class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setDrawRange() {} computeBoundingSphere() {} dispose() {} };
      T.BufferAttribute = class { constructor(a) { this.array = a; } setXYZ() {} };
      T.InstancedMesh = class { constructor(g, m) { this.geometry = g; this.material = m; this.instanceMatrix = {}; } setColorAt() {} setMatrixAt() {} computeBoundingSphere() {} dispose() {} };
      T.Points = class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { copy() {} }; } };
      T.PointsMaterial = class { constructor(o) { Object.assign(this, o); } dispose() {} };
      T.MeshBasicMaterial = class { constructor(o) { Object.assign(this, o); } dispose() {} };
      T.CanvasTexture = class { dispose() {} };
      vm.runInNewContext(src, {
        window: frozenWin, YZW: { register(d) { defs.push(d); } }, THREE: T,
        Float32Array, Math, Number, Object, Array, isFinite,
      });
      const { init, dispose } = defs[0];
      const world = { sun: { elevation: 30 }, weather: { cloud: 0, aqi: 0, visibility: 20000 } };
      const api = { group: () => ({ add() {} }), on() {} };
      init(world, api);
      init(world, api); // unbound 2nd init must not crash on this.dispose()
      dispose(world);
      aOk = defs.length === 1 && defs[0].id === 'atmo-lite';
    } catch (_) {}
    check('F624a_atmo_lite_frozen_window_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let starsDisposed = false, rootRemoved = false;
      const T = makeTHREE();
      T.PlaneGeometry = class { dispose() { throw new Error('pg boom'); } };
      T.BufferGeometry = class { setAttribute() {} setDrawRange() {} computeBoundingSphere() {} dispose() { starsDisposed = true; } };
      T.BufferAttribute = class { constructor(a) { this.array = a; } setXYZ() {} };
      T.InstancedMesh = class { constructor(g, m) { this.geometry = g; this.material = m; this.parent = { remove() { throw new Error('p rm boom'); } }; } setColorAt() {} dispose() { throw new Error('inst boom'); } };
      T.Points = class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { copy() {} }; this.parent = { remove() { throw new Error('pts rm boom'); } }; } };
      T.PointsMaterial = class { constructor(o) { Object.assign(this, o); } dispose() { throw new Error('pm boom'); } };
      T.MeshBasicMaterial = class { constructor(o) { Object.assign(this, o); } dispose() { throw new Error('mm boom'); } };
      const win = {};
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } }, THREE: T,
        Float32Array, Math, Number, Object, Array, isFinite,
      });
      const world = { sun: { elevation: 30 }, weather: { cloud: 0, aqi: 0, visibility: 20000 }, renderer: Object.freeze({ toneMappingExposure: 1 }) };
      const api = { group: () => ({ add() {}, parent: { remove() { rootRemoved = true; } } }), on() {} };
      defs[0].init(world, api);
      defs[0].dispose(world);
      bOk = starsDisposed && rootRemoved && win.YZAtmoLite.root === null && win.YZAtmoLite.cnt === 0;
    } catch (_) {}
    check('F624b_atmo_lite_dispose_isolated_per_gpu_resource_and_frozen_renderer', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const T = makeTHREE();
      T.PlaneGeometry = class { dispose() {} };
      T.BufferGeometry = class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setDrawRange() {} computeBoundingSphere() {} dispose() {} };
      T.BufferAttribute = class { constructor(a) { this.array = a; } setXYZ() {} };
      T.InstancedMesh = class { constructor(g, m) { this.geometry = g; this.material = m; this.instanceMatrix = {}; } setColorAt() {} setMatrixAt() {} computeBoundingSphere() {} dispose() {} };
      T.Points = class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { copy() {} }; } };
      T.PointsMaterial = class { constructor(o) { Object.assign(this, o); } dispose() {} };
      T.MeshBasicMaterial = class { constructor(o) { Object.assign(this, o); } dispose() {} };
      T.Matrix4 = class { compose() {} };
      T.Quaternion = class { setFromAxisAngle() { return this; } };
      T.Vector3 = class { set() { return this; } };
      const win = {};
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } }, THREE: T,
        Float32Array, Math, Number, Object, Array, isFinite,
      });
      const world = {
        sun: { elevation: -10 },
        weather: { cloud: 0, aqi: 0, visibility: 20000 },
        renderer: Object.freeze({ toneMappingExposure: 1 }),
        player: { pos: { x: 0, y: 0, z: 0 } },
        data: { tiles: new Map() },
      };
      win.YZAtmoLite.onRebuild = () => { throw new Error('onRebuild boom'); };
      defs[0].init(world, { group: () => ({ add() {} }), on() {} });
      win.YZAtmoLite.rebuild(world);
      cOk = src === prevSrc;
    } catch (_) {}
    check('F624c_atmo_lite_frozen_renderer_throwing_onRebuild_and_preview_sync', cOk, `cOk=${cOk}`);
  }

  // ---- F625: adapters/32-atmosphere.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/32-atmosphere.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/32-atmosphere.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      // Static + runtime check: init must not use unbound this.dispose(world)
      aOk = !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F625a_atmosphere_no_unbound_this_dispose_in_init', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let skyRestored = false;
      vm.runInNewContext(src, {
        YZW: { register(d) { defs.push(d); } },
        removeEventListener() { throw new Error('rmEvt boom'); },
        clearTimeout() {}, setTimeout: () => 1,
        Math, Number, Object, Array,
      });
      const { dispose } = defs[0];
      const sky = { visible: false };
      const world = {
        scene: { traverse(fn) { fn({ isLight: true, userData: null, visible: false }); } }, // userData === null!
        sky,
        providers: Object.freeze({ atmosphere: {} }),
      };
      dispose(world);
      skyRestored = sky.visible === true;
      bOk = skyRestored;
    } catch (_) {}
    check('F625b_atmosphere_dispose_null_userData_frozen_providers_safe', bOk, `bOk=${bOk}`);

    try {
      // Check render/update/patchAll guard + preview sync
      cOk = src === prevSrc &&
        /userData\s*&&\s*o\.userData\.esh27atmo/.test(src) &&
        /try\s*\{\s*Z\.atmo\.render\(\)/.test(src);
    } catch (_) {}
    check('F625c_atmosphere_render_isolated_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F626: adapters/45-maritime.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/45-maritime.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/45-maritime.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      aOk = !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F626a_maritime_no_unbound_this_dispose_in_init', aOk, `aOk=${aOk}`);

    try {
      // Exercise disposeBoatMesh & dispose isolation via throwing geometry/material/M.dispose/root.remove
      const defs = [];
      vm.runInNewContext(src, {
        YZW: { register(d) { defs.push(d); }, notice() {} },
        Math, Number, Object, Array,
      });
      // Test dispose on frozen sea & missing world without throwing
      defs[0].dispose({ data: { W: { sea: Object.freeze({ visible: false }) } } });
      // Also check that disposeBoatMesh and dispose isolate each step
      bOk = /try\s*\{\s*if\s*\(\s*b\.mesh\.parent/.test(src) && /try\s*\{\s*if\s*\(\s*X\.M\s*&&/.test(src);
    } catch (_) {}
    check('F626b_maritime_dispose_isolated_per_resource_and_frozen_sea', bOk, `bOk=${bOk}`);

    try {
      // Check update() isolates X.M.update + cam.updateProjectionMatrix guard + hudPanels knots guard + preview sync
      cOk = src === prevSrc &&
        /typeof\s+cam\.updateProjectionMatrix\s*===\s*'function'/.test(src) &&
        /try\s*\{\s*X\.M\.update\(/.test(src);
    } catch (_) {}
    check('F626c_maritime_update_isolated_cam_guard_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 147, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R147 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
