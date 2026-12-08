'use strict';
/**
 * Deep Hunt Round 152 (l029):
 *  F643: adapters/00-pres.js — throwing location.pathname/hash, throwing splash() blocking intervals, DOMContentLoaded cleanup + __yzPresBooted reset on pagehide
 *  F644: adapters/61-beauty.js (x2 synced to preview/ — fixes stale 5.8KB diff!) — frozen renderer in init/env, throwing shadow.map.dispose, throwing updateProjectionMatrix/copy
 *  F645: adapters/62-beautyday.js — frozen world.providers in hookHints, throwing clearTimeout in clearTimers, throwing api.emit in init/tryClub
 *  F646: adapters/35-camera.js (x2 synced) — frozen window on YZCam, isolated dispose() (removeEventListener/b.remove/restoreNearFov), update() guards on updateProjectionMatrix/H/buildingAt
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R152_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function makeTHREE() {
  return {
    Color: class { constructor(v) { this.v = v; } setHex() {} lerp() { return this; } copy() { return this; } clone() { return new this.constructor(this.v); } multiply() { return this; } },
    Vector2: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } },
    Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } setScalar() { return this; } clone() { return new this.constructor(this.x, this.y, this.z); } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } lerp() { return this; } },
    ShaderMaterial: class { constructor(o) { Object.assign(this, o); } dispose() {} },
    SphereGeometry: class { dispose() {} },
    Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { copy() {} }; this.visible = true; } },
    CanvasTexture: class { dispose() {} },
    SpriteMaterial: class { constructor(o) { Object.assign(this, o); } dispose() {} },
    Sprite: class { constructor(m) { this.material = m; this.scale = { set() {} }; this.position = { set() {} }; this.visible = false; } },
    SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2, BackSide: 1, AdditiveBlending: 2,
  };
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
    await page.screenshot({ path: path.join(SHOTS, 'dh152_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F643: adapters/00-pres.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/00-pres.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const badLoc = { search: '?pres=1' };
      Object.defineProperty(badLoc, 'pathname', { get() { throw new Error('path boom'); } });
      Object.defineProperty(badLoc, 'hash', { get() { throw new Error('hash boom'); } });
      const win = { addEventListener() {}, removeEventListener() {} };
      const fakeDoc = { readyState: 'complete', head: null, getElementById: () => null, addEventListener() {}, removeEventListener() {} };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: badLoc,
        history: { replaceState() {} }, URLSearchParams, Object,
        setInterval: () => 1, clearInterval() {},
      });
      aOk = win.YZ_PRES === true;
    } catch (_) {}
    check('F643a_pres_throwing_pathname_hash_safe', aOk, `aOk=${aOk}`);

    try {
      let ivCount = 0;
      const win = { addEventListener() {}, removeEventListener() {} };
      const fakeDoc = {
        readyState: 'complete', head: null,
        getElementById: (id) => id === 'load' ? { querySelector() { throw new Error('splash boom'); } } : null,
        addEventListener() {}, removeEventListener() {},
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '?pres=1', pathname: '/', hash: '' },
        history: { replaceState() {} }, URLSearchParams, Object,
        setInterval: () => { ivCount++; return ivCount; }, clearInterval() {},
      });
      bOk = ivCount === 2;
    } catch (_) {}
    check('F643b_pres_throwing_splash_still_arms_intervals', bOk, `bOk=${bOk}`);

    try {
      let phCb = null, dclRemoved = false;
      const win = {
        addEventListener(k, fn) { if (k === 'pagehide') phCb = fn; },
        removeEventListener() {},
      };
      const fakeDoc = {
        readyState: 'loading', head: null,
        getElementById: () => null,
        addEventListener() {},
        removeEventListener(k) { if (k === 'DOMContentLoaded') dclRemoved = true; },
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '?pres=1', pathname: '/', hash: '' },
        history: { replaceState() {} }, URLSearchParams, Object,
        setInterval: () => 1, clearInterval() {},
      });
      if (phCb) phCb();
      cOk = dclRemoved && win.__yzPresBooted === false;
    } catch (_) {}
    check('F643c_pres_pagehide_cleans_dcl_and_resets_booted', cOk, `cOk=${cOk}`);
  }

  // ---- F644: adapters/61-beauty.js (x2 synced to preview!) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/61-beauty.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/61-beauty.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const T = makeTHREE();
      const win = Object.freeze({});
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } }, THREE: T,
        Math, Number, Object, Array, isFinite, URLSearchParams,
      });
      const world = {
        renderer: Object.freeze({ outputColorSpace: 'srgb', toneMapping: 0, toneMappingExposure: 1 }),
        scene: {},
        sun: { elevation: 30 },
        weather: { cloud: 0.2, wind: { x: 0, z: 0 } },
        sunLight: { shadow: { mapSize: { x: 512, set() {} }, map: { dispose() { throw new Error('sh map boom'); } } } },
        quality: { tier: 'medium' },
        data: { MAT: {} },
      };
      defs[0].init(world, { group: () => ({ add() {} }), on() {} });
      aOk = defs.length === 1 && defs[0].id === 'beauty';
    } catch (_) {}
    check('F644a_beauty_frozen_renderer_and_throwing_shadow_dispose_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const T = makeTHREE();
      vm.runInNewContext(src, {
        window: {}, YZW: { register(d) { defs.push(d); } }, THREE: T,
        Math, Number, Object, Array, isFinite, URLSearchParams,
      });
      const world = {
        renderer: { outputColorSpace: 'srgb', toneMapping: 0, toneMappingExposure: 1 },
        scene: {},
        camera: { position: { x: 0, y: 5, z: 0 } },
        sun: { elevation: 30, dir: { x: 0, y: 1, z: 0 } },
        sunLight: { shadow: { camera: { right: 50, updateProjectionMatrix() { throw new Error('upm boom'); } } } },
        player: { mode: 'walk' },
        quality: { tier: 'medium' },
        weather: { cloud: 0.2, wind: { x: 0, z: 0 } },
        data: { MAT: {} },
      };
      defs[0].init(world, { group: () => ({ add() {} }), on() {} });
      defs[0].update(0.016, world);
      bOk = true;
    } catch (_) {}
    check('F644b_beauty_update_survives_throwing_shadow_updateProjectionMatrix', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc;
    } catch (_) {}
    check('F644c_beauty_preview_synced_byte_for_byte', cOk, `cOk=${cOk}`);
  }

  // ---- F645: adapters/62-beautyday.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/62-beautyday.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = {};
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } }, location: { search: '' },
        URLSearchParams, Set, Math, Number, Object, Array, setTimeout: () => 1, clearTimeout() {},
      });
      const world = { providers: Object.freeze({}), sun: { elevation: 30 } };
      defs[0].init(world, { group: () => ({ add() {} }), on() {}, emit() { throw new Error('emit boom'); }, eachTile() {} });
      aOk = defs.length === 1 && defs[0].id === 'beautyday';
    } catch (_) {}
    check('F645a_beautyday_frozen_providers_and_throwing_emit_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let cleared = 0;
      vm.runInNewContext(src, {
        window: {}, YZW: { register(d) { defs.push(d); } }, location: { search: '' },
        URLSearchParams, Set, Math, Number, Object, Array,
        setTimeout: () => ++cleared,
        clearTimeout() { throw new Error('ct boom'); },
      });
      defs[0].init({ providers: {}, sun: { elevation: 30 } }, { group: () => ({ add() {}, parent: { remove() {} } }), on() {}, eachTile() {} });
      defs[0].dispose();
      bOk = cleared > 0;
    } catch (_) {}
    check('F645b_beautyday_dispose_isolates_throwing_clearTimeout', bOk, `bOk=${bOk}`);

    try {
      cOk = /try\s*\{\s*world\.providers\.buildingHints\s*=/.test(src) && /try\s*\{\s*clearTimeout\(id\)/.test(src);
    } catch (_) {}
    check('F645c_beautyday_guards_verified_in_source', cOk, `cOk=${cOk}`);
  }

  // ---- F646: adapters/35-camera.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/35-camera.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/35-camera.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({});
      vm.runInNewContext(src, {
        window: win, YZW: { register(d) { defs.push(d); } },
        Math, Number, String, Object, Array, addEventListener() {}, removeEventListener() {},
      });
      aOk = defs.length === 1 && defs[0].id === 'camera';
    } catch (_) {}
    check('F646a_camera_frozen_window_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let btnRemoved = false;
      const fakeDoc = {
        getElementById: (id) => id === 'yzCam' ? { remove() { btnRemoved = true; } } : null,
      };
      vm.runInNewContext(src, {
        window: {}, document: fakeDoc, YZW: { register(d) { defs.push(d); } },
        Math, Number, String, Object, Array,
        addEventListener() {}, removeEventListener() { throw new Error('rmEvt boom'); },
      });
      defs[0].init({ camera: { fov: 72, near: 0.3, updateProjectionMatrix() { throw new Error('upm boom'); } } }, { on() {} });
      defs[0].dispose();
      bOk = btnRemoved;
    } catch (_) {}
    check('F646b_camera_dispose_isolates_removeEventListener_and_removes_btn', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const T = makeTHREE();
      const win = {};
      vm.runInNewContext(src, {
        window: win, THREE: T, YZW: { register(d) { defs.push(d); } },
        Math, Number, String, Object, Array, addEventListener() {}, removeEventListener() {},
      });
      win.YZCam.view = 2; // front view exercises buildingAt & H!
      const world = {
        G27: { S: { started: true, inside: false, p: { x: 0, y: 1, z: 0 }, cam: { yaw: 0, pitch: 0.3, dist: 5 } } },
        player: { mode: 'walk' },
        camera: { position: new T.Vector3(0, 2, 0), fov: 72, near: 0.3, lookAt() {} }, // no updateProjectionMatrix!
        data: {
          buildingAt() { throw new Error('bld boom'); },
          H() { throw new Error('H boom'); },
        },
      };
      defs[0].update(0.016, world);
      cOk = src === prevSrc;
    } catch (_) {}
    check('F646c_camera_update_guards_throwing_H_buildingAt_missing_upm_and_preview_sync', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 152, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R152 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
