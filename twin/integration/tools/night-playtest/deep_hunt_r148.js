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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R148_RESULTS.json');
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
    await page.screenshot({ path: path.join(SHOTS, 'dh148_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F627: adapters/40-dev.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/40-dev.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/40-dev.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({});
      const mkEl = () => ({ id: '', className: '', style: {}, textContent: '', setAttribute() {}, remove() {} });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } }, createElement: mkEl, getElementById: () => null, addEventListener() {}, removeEventListener() {} };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: { register(d) { defs.push(d); }, setMode() {}, notice() {} },
        addEventListener() {}, removeEventListener() {}, clearTimeout, setTimeout,
        Map, Set, Math, Number, String, Object, Array, performance: { now: () => 0 },
      });
      const { init, dispose } = defs[0];
      const world = { renderer: { domElement: {} }, data: { W: { radius: 800, hiRadius: 400, tiles: new Map() } }, player: { mode: 'walk' } };
      const api = { group: () => ({ add() {}, remove() {} }), eachTile() {}, on() {} };
      init(world, api);
      init(world, api); // unbound 2nd init must not crash on this.dispose()
      dispose(world);
      aOk = defs.length === 1 && defs[0].id === 'dev';
    } catch (_) {}
    check('F627a_dev_frozen_window_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let styleRemoved = false;
      const win = {};
      const mkEl = (tag) => ({ id: '', className: '', style: {}, textContent: '', setAttribute() {}, remove() { if (tag === 'style') styleRemoved = true; else throw new Error('rm boom'); } });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } }, createElement: mkEl, getElementById: () => ({ remove() { throw new Error('lg boom'); } }), addEventListener() {}, removeEventListener() { throw new Error('doc rmEvt boom'); } };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: { register(d) { defs.push(d); }, setMode() {}, notice() {} },
        addEventListener() {}, removeEventListener() { throw new Error('win rmEvt boom'); }, clearTimeout, setTimeout,
        Map, Set, Math, Number, String, Object, Array, performance: { now: () => 0 },
      });
      const world = { renderer: { domElement: {} }, data: { W: { radius: 800, hiRadius: 400, tiles: new Map() } }, player: { mode: 'walk' } };
      defs[0].init(world, { group: () => ({ add() {}, remove() {}, parent: { remove() { throw new Error('grp boom'); } } }), eachTile() {}, on() {} });
      defs[0].dispose(world);
      bOk = styleRemoved && win.YZDev.D.on === false && win.YZDev.D.ui === null && win.YZDev.D.grp === null;
    } catch (_) {}
    check('F627b_dev_dispose_isolated_per_resource_and_listener', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const badLoc = {};
      Object.defineProperty(badLoc, 'search', { get() { throw new Error('loc boom'); } });
      const win = {};
      const mkEl = () => ({ id: '', className: '', style: {}, textContent: '', innerHTML: '', setAttribute() {}, remove() {}, querySelectorAll: () => [], getBoundingClientRect: () => ({ height: 48 }) });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } }, createElement: mkEl, getElementById: () => null, addEventListener() {}, removeEventListener() {} };
      const T = makeTHREE();
      T.Raycaster = class {};
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: badLoc, THREE: T,
        YZW: { register(d) { defs.push(d); }, setMode() {}, notice() {} },
        addEventListener() {}, removeEventListener() {}, clearTimeout, setTimeout, URLSearchParams,
        Map, Set, Math, Number, String, Object, Array, performance: { now: () => 0 },
      });
      const world = {
        renderer: { domElement: {}, getPixelRatio: () => 1 },
        camera: { position: { clone: () => ({ x: 0, y: 0, z: 0 }) } },
        data: { W: { radius: 800, hiRadius: 400, tiles: new Map() }, tiles: new Map(), buildingAt: () => null },
        G27: { showCard() {} },
        player: { mode: 'walk', selected: null },
      };
      defs[0].init(world, { group: () => ({ add() {}, remove() {} }), eachTile() {}, on() {} });
      defs[0].modes[0].enter(world, 'walk', { x: 0, y: 10, z: 0 });
      let origCalled = false;
      defs[0].render(world, () => { origCalled = true; });
      cOk = origCalled && src === prevSrc;
    } catch (_) {}
    check('F627c_dev_enter_throwing_location_render_missing_pending_and_preview_sync', cOk, `cOk=${cOk}`);
  }

  // ---- F628: adapters/41-far.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/41-far.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({});
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } },
        Math, Number, Object, Array, Map, Float32Array, Uint8Array,
      });
      const { init, dispose } = defs[0];
      const world = { data: { W: { tiles: new Map() } } };
      const api = { group: () => ({ visible: true, add() {}, parent: { remove() {} } }), on() {} };
      init(world, api);
      init(world, api); // unbound 2nd init must not crash on this.dispose()
      dispose(world);
      aOk = defs.length === 1 && defs[0].id === 'far';
    } catch (_) {}
    check('F628a_far_frozen_window_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let regDisposed = false;
      const win = {};
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } },
        Math, Number, Object, Array, Map, Float32Array, Uint8Array,
      });
      const F = win.YZFar;
      F.on = true;
      F.cap = { parent: { remove() { throw new Error('cap rm'); } }, geometry: { dispose() { throw new Error('cap g'); } }, material: { dispose() { throw new Error('cap m'); } } };
      F.globe = { parent: { remove() { throw new Error('gl rm'); } }, geometry: { dispose() { throw new Error('gl g'); } }, material: { map: { dispose() { throw new Error('gl map'); } }, dispose() { throw new Error('gl m'); } } };
      F.grp = { parent: { remove() { throw new Error('grp rm'); } } };
      F.mask = { dispose() { throw new Error('mask'); } };
      F.U = { uOv: { value: { dispose() { throw new Error('ov'); } } }, uReg: { value: { dispose() { regDisposed = true; } } } };
      defs[0].dispose({ sky: Object.freeze({ visible: false }), scene: Object.freeze({ background: null }) });
      bOk = regDisposed && F.cap === null && F.globe === null && F.mask === null && F.U === null && F.grp === null;
    } catch (_) {}
    check('F628b_far_dispose_isolated_per_gpu_resource_and_frozen_sky', bOk, `bOk=${bOk}`);

    try {
      cOk = /try\s*\{\s*ov\.dispose\(\)/.test(src) && /typeof\s+performance\s*!==\s*'undefined'/.test(src);
    } catch (_) {}
    check('F628c_far_load_cleanup_isolated_and_performance_guarded', cOk, `cOk=${cOk}`);
  }

  // ---- F629: adapters/50-life-lite.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/50-life-lite.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/50-life-lite.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    const makeLifeTHREE = () => {
      const T = makeTHREE();
      T.Matrix4 = class { compose() {} makeScale() {} };
      T.Quaternion = class { setFromAxisAngle() { return this; } };
      T.Vector3 = class { set() { return this; } };
      T.BoxGeometry = class {
        translate() {}
        toNonIndexed() {
          return {
            attributes: { position: { count: 3, array: new Float32Array(9) }, normal: { count: 3, array: new Float32Array(9) } },
            dispose() {},
          };
        }
      };
      T.BufferGeometry = class {
        constructor() { this.attributes = {}; }
        setAttribute(k, v) { this.attributes[k] = v; }
        setDrawRange() {}
        dispose() {}
      };
      T.BufferAttribute = class { constructor(a) { this.array = a; } setXYZ() {} };
      T.InstancedMesh = class { constructor(g, m) { this.geometry = g; this.material = m; this.count = 0; this.instanceMatrix = {}; } setColorAt() {} setMatrixAt() {} dispose() {} };
      T.MeshLambertMaterial = class { dispose() {} };
      T.Points = class { constructor(g, m) { this.geometry = g; this.material = m; } };
      T.PointsMaterial = class { constructor(o) { Object.assign(this, o); } dispose() {} };
      T.CanvasTexture = class { dispose() {} };
      return T;
    };

    try {
      const defs = [];
      const win = Object.freeze({});
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); }, notice() {} }, THREE: makeLifeTHREE(),
        Float32Array, Map, WeakMap, Set, Math, Number, Object, Array, isFinite,
      });
      const { init, dispose } = defs[0];
      const world = { player: { pos: { x: 0, y: 0, z: 0 } }, data: { tiles: new Map() }, sun: { elevation: 30 }, quality: { tier: 'low' } };
      const api = { group: () => ({ add() {}, parent: { remove() {} } }), on() {} };
      init(world, api);
      init(world, api); // unbound 2nd init must not crash on this.dispose()
      dispose();
      aOk = defs.length === 1 && defs[0].id === 'life-lite';
    } catch (_) {}
    check('F629a_life_lite_frozen_window_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const win = {};
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); }, notice() {} }, THREE: makeLifeTHREE(),
        Float32Array, Map, WeakMap, Set, Math, Number, Object, Array, isFinite,
      });
      const road = { p: [0, 0, 50, 0, 100, 0], w: 6, c: 2 };
      const tiles = new Map([['t1', { roads: [road], sigPoles: [] }]]);
      const world = {
        player: { pos: { x: 50, y: 0, z: 20 }, mode: 'walk' },
        data: { tiles, H() { throw new Error('H boom'); }, floorAt() { throw new Error('fl boom'); } },
        G27: { S: { t: 20 } },
        clock: { t: 20 },
        sun: { elevation: 30 },
        quality: { tier: 'low' },
      };
      defs[0].init(world, { group: () => ({ add() {} }), on() {} });
      defs[0].update(0.05, world);
      bOk = true;
    } catch (_) {}
    check('F629b_life_lite_update_survives_throwing_H_and_floorAt', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc && !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F629c_life_lite_no_unbound_this_dispose_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F630: adapters/55-aviation.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/55-aviation.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/55-aviation.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      aOk = !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F630a_aviation_no_unbound_this_dispose_in_init', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const win = {};
      const yzw = { register(d) { defs.push(d); }, notice() { throw new Error('notice boom'); } };
      win.YZW = yzw;
      vm.runInNewContext(src, { window: win, YZW: yzw, Math, Number, Object, Array, Set, isFinite });
      const world = {
        camera: { far: 8000, updateProjectionMatrix() { throw new Error('upm boom'); } },
        scene: { fog: { near: 2000, far: 6000 } },
        data: { W: Object.freeze({ hiRadius: 400 }) },
      };
      defs[0].dispose(world);
      bOk = /try\s*\{\s*if\s*\(\s*A\.root\s*&&\s*A\.root\.parent/.test(src);
    } catch (_) {}
    check('F630b_aviation_dispose_isolated_root_remove_and_frozen_W', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc &&
        /try\s*\{\s*YZW\.notice\(/.test(src) &&
        /typeof\s+cam\.updateProjectionMatrix\s*===\s*'function'/.test(src);
    } catch (_) {}
    check('F630c_aviation_isolated_notice_cam_guard_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 148, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R148 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
