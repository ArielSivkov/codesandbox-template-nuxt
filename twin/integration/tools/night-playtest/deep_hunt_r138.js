#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const LAB = path.join(WORLD, 'adapters/lab');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R138_RESULTS.json');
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

function loadLab(file, extra) {
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');
  const defs = [];
  const YZW = { register(d) { defs.push(d); } };
  vm.runInNewContext(src, Object.assign({ YZW, console, Object, Math, Array, Set, Number, String, isFinite, URLSearchParams, Promise, Date, Error, Int16Array, Float32Array, Uint8Array, atob }, extra));
  return defs[0];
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
    await page.screenshot({ path: path.join(SHOTS, 'dh138_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F587: 98-haerez-water-meters.js ----
  {
    const file = '98-haerez-water-meters.js';
    let aOk = false, bOk = false, cOk = false;
    try {
      const d1 = loadLab(file, { THREE: {}, window: {} });
      d1.init({ scene: { add() {} } });
      const cr = []; const T = makeTHREE(cr);
      const d2 = loadLab(file, { THREE: T, window: { get YZW_placeITM() { throw new Error('w'); } } });
      const sc = new T.Group(); const { init, dispose } = d2;
      init({ scene: sc }); init({ scene: sc }); dispose({ scene: sc });
      aOk = sc.children.length === 0 && cr.length > 0 && cr.every(c => c.obj.disposed);
    } catch (_) {}
    check('F587a_water_meters_partial_three_and_unbound_init', aOk, `aOk=${aOk}`);
    try {
      const cr = []; const T = makeTHREE(cr);
      const d = loadLab(file, { THREE: T, window: { YZW_placeITM() { throw new Error('p'); } } });
      const sc = new T.Group(); d.init({ scene: sc }); d.dispose({ scene: sc });
      bOk = cr.length > 0 && cr.every(c => c.obj.disposed) && sc.children.length === 0;
    } catch (_) {}
    check('F587b_water_meters_placement_throw_frees_gpu', bOk, `bOk=${bOk}`);
    try {
      const cr = []; const T = makeTHREE(cr);
      const d = loadLab(file, { THREE: T, window: {} });
      const sc = new T.Group(); d.init({ scene: sc });
      const grp = sc.children[0];
      grp.userData = Object.freeze({});
      grp.parent = { remove() { throw new Error('rm'); } };
      let hit = false;
      for (const c of cr) if (c.name.includes('Geometry') && !hit) { hit = true; c.obj.dispose = () => { throw new Error('g'); }; }
      d.dispose({ scene: sc }); d.dispose({ scene: sc });
      const mats = cr.filter(c => c.name.includes('Material'));
      cOk = mats.length > 0 && mats.every(c => c.obj.disposed);
    } catch (_) {}
    check('F587c_water_meters_dispose_isolated', cOk, `cOk=${cOk}`);
  }

  // ---- F588: 93-iriya-scan-cloud.js ----
  {
    const file = '93-iriya-scan-cloud.js';
    let aOk = false, bOk = false, cOk = false;
    try {
      const cr = []; const T = makeTHREE(cr);
      const badWin = { get YZW_placeITM() { throw new Error('w'); }, get fetch() { throw new Error('f'); } };
      const d = loadLab(file, { THREE: T, window: badWin });
      const sc = new T.Group();
      d.init({ scene: sc });
      d.dispose({ scene: sc });
      const d2 = loadLab(file, { THREE: T, window: { YZW_placeITM() { throw new Error('p'); } } });
      d2.init({ scene: new T.Group() });
      aOk = sc.children.length === 0;
    } catch (_) {}
    check('F588a_iriya_throwing_getters_and_placement_safe', aOk, `aOk=${aOk}`);

    try {
      const T = makeTHREE([]);
      T.BufferGeometry = class { setAttribute() {} computeBoundingSphere() {} dispose() { this.disposed = true; } };
      T.BufferAttribute = class {};
      T.PointsMaterial = class { dispose() { this.disposed = true; } };
      T.Points = class { constructor(g, m) { this.geometry = g; this.material = m; } };
      let resFn, warns = 0;
      const win = { fetch: () => new Promise(r => { resFn = r; }), atob };
      const d = loadLab(file, { THREE: T, window: win, console: { warn() { warns++; }, log() {}, error() { warns++; } } });
      const sc = new T.Group();
      d.init({ scene: sc });
      resFn({ ok: true, json: async () => ({ n: Symbol('n'), xyz: 'AAAA', rgb: 'AAAA', E0: Symbol('e'), N0: Symbol('n') }) });
      await new Promise(r => setTimeout(r, 20));
      d.dispose({ scene: sc });
      bOk = sc.children.length === 0 && warns === 0;
    } catch (_) {}
    check('F588b_iriya_symbol_payload_safe', bOk, `bOk=${bOk}`);

    try {
      const T = makeTHREE([]);
      let matDisposed = false;
      T.BufferGeometry = class { setAttribute() {} computeBoundingSphere() {} dispose() { throw new Error('geo_boom'); } };
      T.BufferAttribute = class {};
      T.PointsMaterial = class { dispose() { matDisposed = true; } };
      T.Points = class { constructor(g, m) { this.geometry = g; this.material = m; } };
      const b64xyz = Buffer.from(new Int16Array([0, 0, 0]).buffer).toString('base64');
      const b64rgb = Buffer.from(new Uint8Array([255, 255, 255])).toString('base64');
      const win = { fetch: async () => ({ ok: true, json: async () => ({ n: 1, xyz: b64xyz, rgb: b64rgb }) }), atob };
      const d = loadLab(file, { THREE: T, window: win });
      const sc = new T.Group();
      d.init({ scene: sc });
      await new Promise(r => setTimeout(r, 20));
      const grp = sc.children[0];
      grp.parent = { remove() { throw new Error('rm_boom'); } };
      Object.freeze(grp);
      d.dispose({ scene: sc });
      d.dispose({ scene: sc });
      cOk = matDisposed;
    } catch (_) {}
    check('F588c_iriya_dispose_isolated_on_throws_and_frozen_group', cOk, `cOk=${cOk}`);
  }

  // ---- F589: 69-place-itm.js ----
  {
    const file = '69-place-itm.js';
    let aOk = false, bOk = false, cOk = false;
    try {
      const frzW = Object.freeze({});
      const d = loadLab(file, { window: frzW });
      d.init({ scene: { add() {} } });
      d.update();
      d.dispose();
      aOk = true;
    } catch (_) {}
    check('F589a_place_itm_frozen_window_safe', aOk, `aOk=${aOk}`);

    try {
      const win = { W27: { OX: 0, OY: 0, toScene: () => ({ x: 1, z: 2 }), H: () => 5, tiles: new Map() } };
      const d = loadLab(file, { window: win, ITM: { itmToSample: (e, n) => ({ E: e, N: n }) } });
      let added = 0;
      d.init({ scene: { add() { added++; } } });
      const obj = { position: { set() {} }, userData: Object.freeze({}) };
      win.YZW_placeITM(obj, Symbol('e'), 100);
      win.YZW_placeITM(obj, 168000, 632000);
      bOk = added === 1;
    } catch (_) {}
    check('F589b_place_itm_symbol_and_frozen_userdata_safe', bOk, `bOk=${bOk}`);

    try {
      let throwOnce = true, addedGood = 0;
      const win = { W27: { OX: 0, OY: 0, toScene: (e) => { if (e === 1) throw new Error('ts'); return { x: 1, z: 2 }; }, H: () => { if (throwOnce) { throwOnce = false; throw new Error('h'); } return 3; }, tiles: new Map() } };
      const d = loadLab(file, { window: win, ITM: { itmToSample: (e, n) => ({ E: e, N: n }) } });
      d.init({ scene: { add(o) { if (o.bad) throw new Error('add'); addedGood++; } } });
      win.YZW_placeITM({ bad: true, position: { set() {} } }, 168000, 632000);
      win.YZW_placeITM({ position: { set() {} } }, 1, 632000);
      win.YZW_placeITM({ position: { set() {} } }, 168001, 632000);
      d.update();
      cOk = addedGood >= 1;
    } catch (_) {}
    check('F589c_place_itm_isolates_throwing_scene_and_terrain', cOk, `cOk=${cOk}`);
  }

  // ---- F590: 59-agents.js ----
  {
    const file = '59-agents.js';
    let aOk = false, bOk = false, cOk = false;
    try {
      const badLoc = { get search() { throw new Error('loc'); } };
      const d1 = loadLab(file, { THREE: {}, window: {}, location: badLoc, fetch: async () => ({ ok: true, json: async () => ({ ticks: 10, agents_tracks: [{ crd: 1, t: [[0, 0, 0]] }] }) }) });
      await d1.init({ scene: { add() {} } });
      aOk = !!d1;
    } catch (_) {}
    check('F590a_agents_throwing_location_and_partial_three_safe', aOk, `aOk=${aOk}`);

    try {
      const T = makeTHREE([]);
      T.Color = class { setRGB() {} };
      const frzW = Object.freeze({ W27: { toScene: () => ({ x: 0, z: 0 }), H: () => 0 } });
      const d = loadLab(file, {
        THREE: T, window: frzW, location: { search: '' },
        fetch: async () => ({ ok: true, json: async () => ({ ticks: Symbol('t'), tick_s: Symbol('s'), o: [Symbol('x'), 0], agents_tracks: [{ crd: Symbol('c'), t: [[Symbol('a'), 0, 0]] }] }) })
      });
      const sc = new T.Group();
      const { init, update, dispose } = d;
      await init({ scene: sc });
      await init({ scene: sc });
      update(0.016, { scene: sc, clock: { date: new Date() }, camera: { position: { y: 10 } } });
      dispose();
      bOk = sc.children.length === 0;
    } catch (_) {}
    check('F590b_agents_symbol_payload_unbound_init_and_frozen_window', bOk, `bOk=${bOk}`);

    try {
      const cr = []; const T = makeTHREE(cr);
      T.Color = class { setRGB() {} };
      const d = loadLab(file, {
        THREE: T, window: {}, location: { search: '' },
        fetch: async () => ({ ok: true, json: async () => ({ ticks: 10, tick_s: 10, o: [0, 0], agents_tracks: [{ crd: 5, t: [[0, 0, 0]] }] }) })
      });
      const sc = new T.Group();
      await d.init({ scene: sc });
      const m = sc.children[0];
      m.parent = { remove() { throw new Error('rm'); } };
      m.geometry.dispose = () => { throw new Error('geo'); };
      d.dispose();
      d.dispose();
      const mats = cr.filter(c => c.name.includes('Material'));
      cOk = mats.length > 0 && mats.every(c => c.obj.disposed);
    } catch (_) {}
    check('F590c_agents_dispose_isolated_against_throws', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R138 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
