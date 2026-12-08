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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R150_RESULTS.json');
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
    await page.screenshot({ path: path.join(SHOTS, 'dh150_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F635: adapters/65-multiplayer.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/65-multiplayer.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/65-multiplayer.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const badLoc = {};
      Object.defineProperty(badLoc, 'search', { get() { throw new Error('loc boom'); } });
      const win1 = Object.freeze({ YZW: { register(d) { defs.push(d); } } });
      vm.runInNewContext(src, { window: win1, location: badLoc, URLSearchParams, Map, Math, Number, String, Object, Array });
      // Also test frozen root with ?mp=room1 + unbound 2nd init
      const defs2 = [];
      const win2 = Object.freeze({ YZW: { register(d) { defs2.push(d); } } });
      const mkEl = () => ({ id: '', type: '', hidden: true, dataset: {}, textContent: '', innerHTML: '', setAttribute() {}, addEventListener() {}, remove() {}, querySelector: () => ({ onclick: null, onkeydown: null, onkeyup: null, textContent: '' }) });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {}, classList: { remove() {} } }, createElement: mkEl, getElementById: () => null, addEventListener() {}, removeEventListener() {} };
      vm.runInNewContext(src, {
        window: win2, document: fakeDoc, location: { search: '?mp=room1', href: 'https://esh27.com/' },
        URLSearchParams, URL, Map, Math, Number, String, Object, Array, clearTimeout, setTimeout,
        addEventListener() {}, removeEventListener() {}, performance: { now: () => 0 },
      });
      const { init, dispose } = defs2[0];
      init({}, { group: () => ({ parent: { remove() {} } }), on() {} });
      init({}, { group: () => ({ parent: { remove() {} } }), on() {} });
      dispose();
      aOk = defs2.length === 1 && !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F635a_mp_frozen_root_throwing_location_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let cssRemoved = false, grpRemoved = false;
      const win = { YZW: { register(d) { defs.push(d); } } };
      const mkEl = () => ({ id: '', type: '', hidden: true, dataset: {}, textContent: '', innerHTML: '', setAttribute() {}, addEventListener() {}, remove() { throw new Error('el rm boom'); }, querySelector: () => null });
      const fakeDoc = {
        head: { appendChild() {} }, body: { appendChild() {}, classList: { remove() {} } },
        createElement: mkEl,
        getElementById: (id) => id === 'yzMpCss' ? { remove() { cssRemoved = true; } } : null,
        addEventListener() {}, removeEventListener() { throw new Error('doc rmEvt boom'); },
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '?mp=room1', href: 'https://esh27.com/' },
        URLSearchParams, URL, Map, Math, Number, String, Object, Array, clearTimeout, setTimeout,
        addEventListener() {}, removeEventListener() { throw new Error('win rmEvt boom'); }, performance: { now: () => 0 },
      });
      defs[0].init({}, { group: () => ({ parent: { remove() { grpRemoved = true; } } }), on() {} });
      defs[0].dispose();
      bOk = cssRemoved && grpRemoved && win.YZMP.chip === null && win.YZMP.panel === null && win.YZMP.grp === null;
    } catch (_) {}
    check('F635b_mp_dispose_isolated_per_resource_and_listener', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      let chipEl = null, panelEl = null;
      const yzw = { register(d) { defs.push(d); }, closeSheet() { throw new Error('sheet boom'); } };
      const win = { YZW: yzw, YZAcct: { close() { throw new Error('acct boom'); } }, G27NPC: { ui: { close() { throw new Error('npc boom'); } } } };
      const fakeDoc = {
        head: { appendChild() {} }, body: { appendChild() {}, classList: { remove() {} } },
        createElement: (tag) => {
          const el = { id: '', type: '', hidden: true, dataset: {}, textContent: '', innerHTML: '', setAttribute() {}, addEventListener() {}, remove() {}, querySelector: () => ({ onclick: null, onkeydown: null, onkeyup: null, textContent: '' }) };
          if (tag === 'button') chipEl = el;
          if (tag === 'div') panelEl = el;
          return el;
        },
        getElementById: () => null, addEventListener() {}, removeEventListener() {},
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '?mp=room1', href: 'https://esh27.com/' },
        URLSearchParams, URL, Map, Math, Number, String, Object, Array, clearTimeout, setTimeout,
        addEventListener() {}, removeEventListener() {}, performance: { now: () => 0 },
      });
      defs[0].init({}, { group: () => ({}), on() {} });
      chipEl.onclick();
      cOk = panelEl.hidden === false && src === prevSrc;
    } catch (_) {}
    check('F635c_mp_chip_click_isolates_sibling_closers_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F636: adapters/68-map-layers.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/68-map-layers.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/68-map-layers.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      // Headless requires() check (no window, throwing location) + no unbound this.dispose
      const badLoc = {};
      Object.defineProperty(badLoc, 'search', { get() { throw new Error('loc boom'); } });
      const yzw = { register(d) { defs.push(d); } };
      vm.runInNewContext(src, { YZW: yzw, document: {}, location: badLoc, Set, Map, WeakMap, Math, Number, String, Object, Array, clearTimeout, setTimeout });
      const reqHeadless = defs[0].requires();
      aOk = reqHeadless === false && !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F636a_map_layers_headless_requires_and_no_unbound_this_dispose', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let cssRemoved = false;
      const fakeMap = { layers: [], el: { append() {}, classList: { add() {}, remove() { throw new Error('cl boom'); } }, clientWidth: 400, clientHeight: 400 }, close() { throw new Error('origClose boom'); }, dirty: false };
      const win = { YZMap: fakeMap };
      const mkEl = (tag) => ({
        id: '', className: '', style: {}, innerHTML: '', textContent: '',
        setAttribute() {},
        querySelector: () => ({ onclick: null, addEventListener() {}, blur() {}, classList: { remove() {}, toggle() {} }, value: '' }),
        remove() { if (tag === 'style') cssRemoved = true; else throw new Error('ui rm boom'); },
      });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {} }, createElement: mkEl, getElementById: () => null };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '' }, YZW: { register(d) { defs.push(d); } },
        Set, Map, WeakMap, Math, Number, String, Object, Array, clearTimeout, setTimeout,
      });
      const { init, dispose } = defs[0];
      init({ data: {} });
      init({ data: {} }); // unbound 2nd init must not crash!
      dispose();
      bOk = cssRemoved && fakeMap.layers.length === 0;
    } catch (_) {}
    check('F636b_map_layers_unbound_init_and_isolated_dispose', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      let origCalled = false;
      const fakeMap = { layers: [], el: { append() {}, classList: { add() {}, remove() {} }, clientWidth: 400, clientHeight: 400 }, close() { origCalled = true; throw new Error('orig boom'); }, dirty: false };
      const win = { YZMap: fakeMap };
      const mkEl = () => ({
        id: '', className: '', style: {}, innerHTML: '', textContent: '',
        setAttribute() {},
        querySelector: () => ({ onclick: null, addEventListener() {}, blur() { throw new Error('blur boom'); }, classList: { remove() {}, toggle() {} }, value: '' }),
        remove() {},
      });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {} }, createElement: mkEl, getElementById: () => null };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '' }, YZW: { register(d) { defs.push(d); } },
        Set, Map, WeakMap, Math, Number, String, Object, Array, clearTimeout, setTimeout,
      });
      defs[0].init({ data: {} });
      fakeMap.close(); // throwing blur + throwing origClose must be isolated
      cOk = origCalled && src === prevSrc;
    } catch (_) {}
    check('F636c_map_layers_close_isolated_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F637: adapters/68-step-ecosystem-bridge.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/68-step-ecosystem-bridge.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    const makeEcoTHREE = () => {
      const T = makeTHREE();
      T.CylinderGeometry = class { translate() {} dispose() { T._disposed++; } };
      T.MeshStandardMaterial = class { dispose() { T._disposed++; } };
      T.InstancedMesh = class { constructor(g, m) { this.geometry = g; this.material = m; this.instanceMatrix = {}; this.position = { y: 0 }; } setMatrixAt() {} setColorAt() {} dispose() { T._disposed++; } };
      T.Object3D = class { constructor() { this.position = { set() {} }; this.matrix = {}; } updateMatrix() {} };
      T._disposed = 0;
      return T;
    };

    try {
      const defs = [];
      const T = makeEcoTHREE();
      const win = { THREE: T, YZW: { register(d) { defs.push(d); } } };
      vm.runInNewContext(src, { window: win, Math, Number, Object, Array });
      const { init, dispose } = defs[0];
      const world = { scene: { add() {}, remove() {} } };
      init(world);
      init(world); // unbound 2nd init must not crash on this.dispose()
      dispose(world);
      aOk = !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F637a_ecosystem_unbound_init_no_this_dispose_crash', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const T = makeEcoTHREE();
      const win = { THREE: T, YZW: { register(d) { defs.push(d); } } };
      vm.runInNewContext(src, { window: win, Math, Number, Object, Array });
      const world = { scene: { add() { throw new Error('scene add boom'); }, remove() {} } };
      let threw = false;
      try { defs[0].init(world); } catch (_) { threw = true; }
      bOk = !threw && T._disposed >= 3; // geo + mat + inst all disposed on scene.add failure!
    } catch (_) {}
    check('F637b_ecosystem_cleans_up_gpu_on_scene_add_throw', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const T = makeEcoTHREE();
      T.InstancedMesh = class { constructor(g, m) { this.geometry = g; this.material = m; this.instanceMatrix = {}; this.position = Object.freeze({ y: 0 }); } setMatrixAt() {} setColorAt() {} dispose() {} };
      const win = { THREE: T, YZW: { register(d) { defs.push(d); } } };
      vm.runInNewContext(src, { window: win, Math, Number, Object, Array });
      defs[0].init({ scene: { add() {}, remove() {} } });
      defs[0].update(0.016); // frozen beacons.position must not throw
      cOk = true;
    } catch (_) {}
    check('F637c_ecosystem_update_survives_frozen_beacons_position', cOk, `cOk=${cOk}`);
  }

  // ---- F638: adapters/69-compare.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/69-compare.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({ ComparePose: {}, CompareCov: {} });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } }, createElement: () => ({ id: '', textContent: '', remove() {} }), getElementById: () => null };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '' },
        YZW: { register(d) { defs.push(d); } },
        URLSearchParams, Map, Math, Number, String, Object, Array, clearTimeout, setTimeout, performance: { now: () => 0 },
      });
      const { init, dispose } = defs[0];
      init({}, { on() {} });
      init({}, { on() {} }); // unbound 2nd init must not crash on this.dispose()
      dispose();
      aOk = defs.length === 1 && !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F638a_compare_frozen_window_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let cssRemoved = false;
      const win = { ComparePose: {}, CompareCov: {} };
      const fakeDoc = {
        head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() { throw new Error('cl boom'); } } },
        createElement: () => ({ id: '', textContent: '', remove() {} }),
        getElementById: (id) => id === 'yzCmpCss' ? { remove() { cssRemoved = true; } } : null,
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '' },
        YZW: { register(d) { defs.push(d); } },
        URLSearchParams, Map, Math, Number, String, Object, Array, clearTimeout, setTimeout, performance: { now: () => 0 },
      });
      defs[0].init({}, { on() {} });
      defs[0].dispose();
      bOk = cssRemoved && /try\s*\{\s*if\s*\(\s*C\.on\s*\)\s*exit\(/.test(src);
    } catch (_) {}
    check('F638b_compare_dispose_isolates_exit_and_css_remove', bOk, `bOk=${bOk}`);

    try {
      cOk = /try\s*\{\s*if\s*\(\s*window\.YZW\s*&&\s*YZW\.closeSheet\s*\)/.test(src) &&
        /try\s*\{\s*removeEventListener\('resize'/.test(src);
    } catch (_) {}
    check('F638c_compare_enter_exit_isolate_closers_and_listeners', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 150, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R150 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
