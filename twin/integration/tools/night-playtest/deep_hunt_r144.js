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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R144_RESULTS.json');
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
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
    await page.waitForTimeout(2500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh144_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F611: adapters/33-lookpro.js (x2) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/33-lookpro.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/33-lookpro.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({ YZW: { register(d) { defs.push(d); } } });
      vm.runInNewContext(src, { window: win, Object, Array, setTimeout, clearTimeout });
      aOk = defs.length === 1 && defs[0].id === 'look-pro';
    } catch (_) {}
    check('F611a_lookpro_frozen_window_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const win = { YZW: { register(d) { defs.push(d); } } };
      Object.defineProperty(win, 'ESH27', { get() { throw new Error('esh27 boom'); } });
      vm.runInNewContext(src, { window: win, Object, Array, setTimeout, clearTimeout });
      const reqRes = defs[0].requires();
      // Also throwing YZW.register shouldn't crash
      vm.runInNewContext(src, { window: { YZW: { register() { throw new Error('reg boom'); } } }, Object, Array, setTimeout, clearTimeout });
      bOk = reqRes === false;
    } catch (_) {}
    check('F611b_lookpro_throwing_esh27_requires_and_register_safe', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      let rejFn;
      const enableCalls = [];
      const win = {
        YZW: {
          register(d) { defs.push(d); },
          plugins: () => [{ id: 'atmosphere', state: 'on' }],
          enable(id, on) { enableCalls.push([id, on]); },
        },
        LookPro: {
          plugin: () => ({
            init: () => new Promise((_, rej) => { rejFn = rej; }),
            dispose() {},
          }),
        },
      };
      vm.runInNewContext(src, { window: win, Object, Array, Promise, setTimeout, clearTimeout });
      const p = defs[0].init({}, {});
      defs[0].dispose({});
      rejFn(new Error('late reject'));
      await p; // should NOT reject after dispose already cancelled this gen!
      await new Promise(r => setTimeout(r, 20));
      const trueCalls = enableCalls.filter(x => x[0] === 'atmosphere' && x[1] === true).length;
      cOk = trueCalls === 1 && src === prevSrc;
    } catch (_) {}
    check('F611c_lookpro_async_reject_after_dispose_and_preview_sync', cOk, `cOk=${cOk}`);
  }

  // ---- F612: adapters/63-livestreet.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/63-livestreet.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({
        YZ_LIVESTREET: { buildings: {}, trees: [], center: { E: 164750, N: 634161, r: 125 }, typology: { r: 200, block: ['plaster'], tag: 't' } },
      });
      const yzw = { register(d) { defs.push(d); } };
      vm.runInNewContext(src, { window: win, YZW: yzw, URLSearchParams, location: { search: '?ls_typo=1' }, THREE: makeTHREE(), Object, Array, Map, Set, Math, Number, String, parseInt, console, performance: { now: () => 0 }, setTimeout, clearTimeout });
      const world = {
        providers: {},
        coords: { toScene: () => ({ x: 0, z: 0 }) },
      };
      const api = { group: () => ({ add() {}, parent: null }), emit() {}, eachTile() {} };
      defs[0].init(world, api);
      const hintRes = world.providers.buildingHints(Symbol('id'), { cx: 0, cz: 0, floors: 4 }, 't1');
      aOk = defs.length === 1 && (hintRes === null || typeof hintRes === 'object');
    } catch (_) {}
    check('F612a_livestreet_frozen_window_and_symbol_id_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const win = { ESH_VEHICLES: { tick() { throw new Error('tick boom'); } } };
      const yzw = { register(d) { defs.push(d); } };
      vm.runInNewContext(src, { window: win, YZW: yzw, URLSearchParams, location: { search: '' }, THREE: makeTHREE(), Object, Array, Map, Set, Math, Number, String, parseInt, console, performance: { now: () => 0 }, setTimeout, clearTimeout });
      const { init, update } = defs[0];
      const world = { providers: {}, sun: { elevation: 30 }, camera: {} };
      const api = { group: () => ({ add() {}, parent: null }), emit() {}, eachTile() {} };
      init(world, api);
      init(world, api); // unbound 2nd init triggers internal dispose!
      win.YZLiveStreet.fleet = { update() { throw new Error('fleet boom'); }, dispose() {} };
      update(0.1, world);
      bOk = true;
    } catch (_) {}
    check('F612b_livestreet_unbound_init_and_throwing_fleet_update_safe', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const win = {};
      const yzw = { register(d) { defs.push(d); } };
      vm.runInNewContext(src, { window: win, YZW: yzw, URLSearchParams, location: { search: '' }, THREE: makeTHREE(), Object, Array, Map, Set, Math, Number, String, parseInt, console, performance: { now: () => 0 }, setTimeout, clearTimeout });
      const S = win.YZLiveStreet;
      let mat2Disposed = false, geo2Disposed = false;
      S.built = true; S.world = {};
      S.root = { parent: { remove() { throw new Error('rm boom'); } } };
      S.mats = [{ dispose() { throw new Error('m1 boom'); } }, { dispose() { mat2Disposed = true; } }];
      S.geos = [{ dispose() { throw new Error('g1 boom'); } }, { dispose() { geo2Disposed = true; } }];
      defs[0].dispose();
      cOk = mat2Disposed && geo2Disposed && S.built === false && S.world === null && S.mats.length === 0 && S.geos.length === 0;
    } catch (_) {}
    check('F612c_livestreet_dispose_isolated_per_resource', cOk, `cOk=${cOk}`);
  }

  // ---- F613: adapters/61-beauty.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/61-beauty.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({});
      vm.runInNewContext(src, { window: win, globalThis: win, YZW: { register(d) { defs.push(d); } }, THREE: makeTHREE(), URLSearchParams, location: { search: '' }, Object, Array, Math, Number, String, console });
      const frozenMap = Object.freeze({ anisotropy: 1, needsUpdate: false });
      const world = {
        renderer: { capabilities: { getMaxAnisotropy: () => 8 } },
        scene: {},
        quality: { tier: 'high' },
        data: { MAT: { road: { map: frozenMap } } },
        sun: { elevation: 30 },
      };
      const api = { group: () => ({ add() {} }), on() {} };
      defs[0].init(world, api);
      aOk = defs.length === 1;
    } catch (_) {}
    check('F613a_beauty_frozen_window_and_frozen_texture_aniso_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const T = makeTHREE();
      let domeGeoDisposed = false, shaderMatDisposed = false;
      T.Vector3.prototype.setScalar = function (v) { this.x = this.y = this.z = v; return this; };
      T.Vector2 = class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } };
      T.CanvasTexture = class { dispose() {} };
      T.ShaderMaterial = class { constructor(o) { Object.assign(this, o); } dispose() { shaderMatDisposed = true; } };
      T.SphereGeometry = class { dispose() { domeGeoDisposed = true; } };
      T.SpriteMaterial = class { constructor(o) { Object.assign(this, o); } dispose() { throw new Error('glow mat boom'); } };
      T.Sprite = class { constructor(m) { this.material = m; this.scale = { set() {} }; this.position = { set() {} }; } };
      const fakeDoc = {
        createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }),
      };
      vm.runInNewContext(src, { window: {}, document: fakeDoc, YZW: { register(d) { defs.push(d); } }, THREE: T, URLSearchParams, location: { search: '' }, Object, Array, Math, Number, String, console });
      const world = { renderer: {}, scene: {}, quality: { tier: 'high' }, sun: { elevation: 10 } };
      const api = { group: () => ({ add() {}, parent: { remove() { throw new Error('rm boom'); } } }), on() {} };
      defs[0].init(world, api);
      defs[0].dispose(world);
      bOk = domeGeoDisposed && shaderMatDisposed;
    } catch (_) {}
    check('F613b_beauty_dispose_isolated_per_gpu_resource', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      vm.runInNewContext(src, { window: {}, YZW: { register(d) { defs.push(d); } }, THREE: makeTHREE(), URLSearchParams, location: { search: '' }, Object, Array, Math, Number, String, console });
      const world = {
        renderer: Object.freeze({ toneMappingExposure: 1 }),
        sunLight: { shadow: { camera: { left: 0, right: 0, top: 0, bottom: 0 } } }, // no updateProjectionMatrix!
      };
      defs[0].dispose(world);
      cOk = true;
    } catch (_) {}
    check('F613c_beauty_dispose_missing_updateProjectionMatrix_and_frozen_renderer_safe', cOk, `cOk=${cOk}`);
  }

  // ---- F614: adapters/62-beautyday.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/62-beautyday.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({});
      vm.runInNewContext(src, { window: win, YZW: { register(d) { defs.push(d); } }, THREE: makeTHREE(), URLSearchParams, location: { search: '' }, Object, Array, Set, Math, Number, String, console, setTimeout, clearTimeout });
      const world = { providers: {}, sun: { elevation: 30 } };
      const api = { group: () => ({ add() {} }), on() {}, eachTile() {}, emit() {} };
      defs[0].init(world, api);
      const hint = world.providers.buildingHints('w543568895');
      aOk = defs.length === 1 && !!hint && Object.isFrozen(hint);
    } catch (_) {}
    check('F614a_beautyday_frozen_window_and_club_hint_frozen', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const win = {};
      vm.runInNewContext(src, { window: win, YZW: { register(d) { defs.push(d); } }, THREE: makeTHREE(), URLSearchParams, location: { search: '' }, Object, Array, Set, Math, Number, String, console, setTimeout, clearTimeout });
      const world = { providers: {}, sun: { elevation: 30 } };
      const api = { group: () => ({ add() {}, remove() { throw new Error('rm club boom'); }, parent: { remove() { throw new Error('rm root boom'); } } }), on() {}, eachTile() {}, emit() {} };
      defs[0].init(world, api);
      let mat2Disposed = false;
      win.YZBeautyDay.club = { traverse(fn) { fn({ geometry: { dispose() { throw new Error('geo boom'); } } }); } };
      win.YZBeautyDay.mats = [{ dispose() { throw new Error('m1 boom'); } }, { dispose() { mat2Disposed = true; } }];
      defs[0].dispose();
      bOk = mat2Disposed && win.YZBeautyDay.club === null && win.YZBeautyDay.mats.length === 0 && win.YZBeautyDay.world === null;
    } catch (_) {}
    check('F614b_beautyday_freeClub_isolated_per_mesh_and_mat', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const win = {
        YZMAT: { get: () => ({ emissive: { setRGB() { throw new Error('emissive boom'); } } }) },
      };
      vm.runInNewContext(src, { window: win, YZW: { register(d) { defs.push(d); } }, THREE: makeTHREE(), URLSearchParams, location: { search: '' }, Object, Array, Set, Math, Number, String, console, setTimeout, clearTimeout });
      const world = { providers: {}, sun: { elevation: -10 }, data: { buildingById() { throw new Error('bld boom'); } } };
      const api = { group: () => ({ add() {} }), on() {}, eachTile() {}, emit() {} };
      defs[0].init(world, api);
      defs[0].update(3, world);
      defs[0].dispose();
      cOk = true;
    } catch (_) {}
    check('F614c_beautyday_throwing_emissive_and_buildingById_safe', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 144, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R144 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
