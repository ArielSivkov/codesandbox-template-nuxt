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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R146_RESULTS.json');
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
    await page.screenshot({ path: path.join(SHOTS, 'dh146_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F619: sky/plugin/15-sky.js (x4 synced) ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'sky/plugin/15-sky.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    const makeSkyHarness = (opts = {}) => {
      const defs = [];
      let moonDisposed = false;
      const T = makeTHREE();
      T.Matrix4 = class { set() {} setPosition() {} copy() {} };
      T.ShaderMaterial = class { constructor(o) { Object.assign(this, o); } dispose() { if (opts.throwFirstDispose) { opts.throwFirstDispose = false; throw new Error('mat boom'); } moonDisposed = true; } };
      T.BufferGeometry = class { setAttribute() {} dispose() { if (opts.throwGeo) { opts.throwGeo = false; throw new Error('geo boom'); } } };
      T.BufferAttribute = class { constructor(a) { this.array = a; } setXYZ() {} setX() {} };
      T.SphereGeometry = class { dispose() { moonDisposed = true; } };
      T.Points = class { constructor(g, m) { this.geometry = g; this.material = m; this.matrix = { copy() {} }; } };
      T.Mesh = class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { set() {} }; this.scale = { setScalar() {} }; } };
      const fakeSky = {
        itmConvergenceDeg: () => -0.29,
        milkyWay: () => [{ v: [0, 1, 0], w: 0.5 }],
        createSkyState: () => ({
          stars: { n: 1, eq: new Float32Array([0, 1, 0]), bv: new Float32Array([0.5]), mag: new Float32Array([1]) },
          bodies: { Sun: { altApparent: -20, vec: { x: 0, y: -1, z: 0 } }, Moon: { altApparent: 20, phase: 0.5, waxing: true, vec: { x: 0, y: 1, z: 0 } } },
          obs: { lat: 31.8, lon: 34.6 },
          update(d) {
            if (opts.throwUpdate) throw new Error('sky update boom');
            return { matrix: [1,0,0,0,1,0,0,0,1], bodies: this.bodies, stars: this.stars };
          },
        }),
        zmanim: () => ({
          utcOffsetHours: 2,
          times: { sunset: 0 },
          list: [{ key: 'sunrise', he: 'הנץ', local: Symbol('t') }],
        }),
        jdFromDate: () => 2461000,
        hebrew: { hebrewDate: () => ({ text: 'כ״ז כסלו' }) },
      };
      const win = { THREE: T, ESH27Sky: fakeSky };
      vm.runInNewContext(src, { window: win, YZW: { register(d) { defs.push(d); } }, Float32Array, Date, Math, Number, String, Array, Object, isFinite, console });
      return { def: defs[0], getMoonDisposed: () => moonDisposed };
    };

    try {
      const h = makeSkyHarness({ throwFirstDispose: true, throwGeo: true });
      const { init, dispose } = h.def;
      const world = { providers: {}, clock: { date: new Date() }, camera: { position: { x: 0, y: 0, z: 0 } } };
      const api = { group: () => ({ add() {}, parent: { remove() { throw new Error('rm boom'); } } }), on() {} };
      init(world, api);
      init(world, api); // unbound 2nd init calls dispose without `this`!
      dispose(world);
      aOk = h.getMoonDisposed() && world.providers.sky === null;
    } catch (_) {}
    check('F619a_sky_plugin_unbound_init_and_isolated_dispose', aOk, `aOk=${aOk}`);

    try {
      // Headless requires() without window + Symbol r.local in hudPanels.render
      const defs = [];
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, Float32Array, Date, Math, Number, String, Array, Object, isFinite });
      const reqHeadless = defs[0].requires();
      const h = makeSkyHarness();
      const world = { providers: {}, clock: { date: new Date() } };
      const api = { group: () => ({ add() {} }), on() {} };
      h.def.init(world, api);
      const el = { innerHTML: '', textContent: '' };
      h.def.hudPanels[0].render(el, world);
      bOk = reqHeadless === false && el.innerHTML.includes('הנץ');
    } catch (_) {}
    check('F619b_sky_plugin_headless_requires_and_symbol_zmanim_local_safe', bOk, `bOk=${bOk}`);

    try {
      const h = makeSkyHarness({ throwUpdate: true });
      const world = { providers: {}, clock: { date: new Date() }, camera: { position: { x: 0, y: 0, z: 0 } }, renderer: { getPixelRatio() { throw new Error('dpr boom'); } } };
      const api = { group: () => ({ add() {} }), on() {} };
      h.def.init(world, api);
      h.def.update(0.016, world);
      const c1 = fs.readFileSync(path.join(WORLD, 'adapters/15-sky.js'), 'utf8');
      const c2 = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/15-sky.js'), 'utf8');
      const c3 = fs.readFileSync(path.join(TWIN, 'integration/adapters/15-sky.js'), 'utf8');
      cOk = src === c1 && src === c2 && src === c3;
    } catch (_) {}
    check('F619c_sky_plugin_throwing_update_dpr_safe_and_4x_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F620: adapters/70-present.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/70-present.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/70-present.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      let rmCount = 0;
      const fakeDoc = {
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() { rmCount++; throw new Error('ovl rm boom'); } }),
      };
      const win = { PGEO: { encodeScenario: () => 'ok' }, YZW: { closeSheet() {}, setMode() {} } };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: { register(d) { defs.push(d); }, closeSheet() {}, setMode() {} },
        addEventListener() {}, removeEventListener() { throw new Error('rmEvt boom'); },
        Intl, Date, Number, String, Object, encodeURIComponent,
      });
      const world = { coords: {}, player: {}, clock: { date: new Date() }, presentFrom: 'dev' };
      defs[0].init(world);
      defs[0].modes[0].enter(world, 'dev', null);
      defs[0].dispose(world);
      aOk = rmCount === 1 && !('presentFrom' in world);
    } catch (_) {}
    check('F620a_present_closeOvl_isolated_on_throwing_remove_and_event', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let encArg = null;
      const fakeDoc = {
        body: { appendChild() {} },
        getElementById: () => ({ remove() { throw new Error('stray rm boom'); } }),
        createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {} }),
      };
      const win = { PGEO: { encodeScenario(s) { encArg = s; return 'h1'; } } };
      const yzw = { register(d) { defs.push(d); }, closeSheet() { throw new Error('sheet boom'); }, setMode() { throw new Error('mode boom'); } };
      win.YZW = yzw;
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: yzw,
        addEventListener() {}, removeEventListener() {},
        Intl, Date, Number, String, Object, encodeURIComponent,
      });
      const world = { coords: {}, player: { selected: { id: Symbol('symId') } }, clock: { date: new Date() } };
      defs[0].modes[0].enter(world, 'dev', null);
      bOk = encArg !== null && !('site' in encArg);
    } catch (_) {}
    check('F620b_present_enter_guards_symbol_site_and_throwing_closeSheet', bOk, `bOk=${bOk}`);

    cOk = src === prevSrc && /try\s*\{\s*if\s*\(\s*stray\s*\)/.test(src) || (src === prevSrc && /closeSheet/.test(src));
    try {
      // Verify throwing YZW.setMode in Escape handler doesn't throw uncaught
      const defs = [];
      let escCb = null;
      const fakeDoc = {
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {} }),
      };
      const yzw = { register(d) { defs.push(d); }, closeSheet() {}, setMode() { throw new Error('setMode boom'); } };
      const win = { PGEO: { encodeScenario: () => '' }, YZW: yzw };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: yzw,
        addEventListener(t, fn) { if (t === 'keydown') escCb = fn; }, removeEventListener() {},
        Intl, Date, Number, String, Object, encodeURIComponent,
      });
      defs[0].modes[0].enter({ coords: {}, player: {}, clock: { date: new Date() } }, 'dev', null);
      escCb({ code: 'Escape', stopImmediatePropagation() {} });
      cOk = src === prevSrc;
    } catch (_) { cOk = false; }
    check('F620c_present_back_setMode_isolated_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F621: adapters/67-globe.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/67-globe.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/67-globe.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const badLoc = {};
      Object.defineProperty(badLoc, 'search', { get() { throw new Error('loc boom'); } });
      const win = Object.freeze({ YZW: { register(d) { defs.push(d); } }, location: badLoc });
      vm.runInNewContext(src, { window: win, URLSearchParams, Map, Math, Number, String, Object, Array });
      aOk = defs.length === 1 && defs[0].id === 'globe';
    } catch (_) {}
    check('F621a_globe_frozen_root_and_throwing_location_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const fakeEl = () => ({ id: '', className: '', style: {}, children: [{}, {}], setAttribute() {}, remove() { throw new Error('ui rm boom'); } });
      const fakeDoc = {
        head: { appendChild() {} },
        body: { appendChild() {}, classList: { remove() {} } },
        createElement: fakeEl,
        getElementById: () => null,
        addEventListener() {},
        removeEventListener() {},
      };
      const yzw = { register(d) { defs.push(d); }, bus: { on: () => () => { throw new Error('unMode boom'); } } };
      const win = { YZW: yzw, location: { search: '' }, THREE: makeTHREE() };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: yzw, THREE: win.THREE,
        addEventListener() {}, removeEventListener() {}, setInterval, clearInterval, setTimeout, clearTimeout,
        URLSearchParams, Map, Math, Number, String, Object, Array, innerWidth: 800, innerHeight: 600, performance: { now: () => 0 },
      });
      const { init, dispose } = defs[0];
      const world = { renderer: { domElement: { addEventListener() {}, removeEventListener() {} } }, stats: {} };
      init(world);
      init(world); // unbound 2nd init triggers internal dispose!
      dispose(world);
      bOk = win.YZGlobe.S.W === null && Object.keys(win.YZGlobe.S.ui).length === 0;
    } catch (_) {}
    check('F621b_globe_unbound_init_and_isolated_dispose', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const yzw = { register(d) { defs.push(d); } };
      const win = { YZW: yzw, location: { search: '' }, THREE: makeTHREE() };
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {} }, createElement: () => ({ style: {}, children: [{}, {}], setAttribute() {}, remove() {} }), getElementById: () => null, addEventListener() {}, removeEventListener() {} };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, YZW: yzw, THREE: win.THREE,
        addEventListener() {}, removeEventListener() {}, setInterval, clearInterval, setTimeout, clearTimeout,
        URLSearchParams, Map, Math, Number, String, Object, Array, innerWidth: 800, innerHeight: 600, performance: { now: () => 0 },
      });
      let rendererDisposed = false;
      const S = win.YZGlobe.S;
      S.built = true;
      S.scene = { traverse(fn) { fn({ geometry: { dispose() { throw new Error('g boom'); } }, material: { dispose() { throw new Error('m boom'); } } }); } };
      S.U = { day: { value: { dispose() { throw new Error('d boom'); } } }, night: { value: null } };
      S.tex = [{ dispose() { throw new Error('t boom'); } }];
      S.R = { dispose() { rendererDisposed = true; }, forceContextLoss() {} };
      S.cv = { removeEventListener() { throw new Error('cv rmEvt boom'); }, remove() { throw new Error('cv rm boom'); } };
      defs[0].dispose();
      cOk = rendererDisposed && S.built === false && S.R === null && src === prevSrc;
    } catch (_) {}
    check('F621c_globe_teardown_isolated_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F622: adapters/64-map.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/64-map.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/64-map.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const badLoc = {};
      Object.defineProperty(badLoc, 'search', { get() { throw new Error('loc boom'); } });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {} }, createElement: () => ({ id: '', textContent: '' }), getElementById: () => null };
      const win = Object.freeze({});
      vm.runInNewContext(src, { window: win, document: fakeDoc, location: badLoc, YZW: { register(d) { defs.push(d); } }, URLSearchParams, Map, Math, Number, String, Object, Array });
      aOk = defs.length === 1 && defs[0].id === 'map';
    } catch (_) {}
    check('F622a_map_frozen_window_and_throwing_location_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const fakeBtn = () => ({ onclick: null });
      const fakeCv = { getContext: () => ({}), addEventListener() {}, clientWidth: 400, clientHeight: 400 };
      const fakePk = { style: {}, querySelector: () => fakeBtn() };
      const fakeEl = {
        id: '', style: {}, classList: { add() {}, remove() {} },
        setAttribute() {}, remove() {},
        querySelector: (q) => q === 'canvas' ? fakeCv : q === '.pk' ? fakePk : fakeBtn(),
      };
      const fakeDoc = {
        head: { appendChild() {} },
        body: { appendChild() {}, classList: { add() {}, remove() {} } },
        createElement: (tag) => tag === 'style' ? { id: '', textContent: '', isConnected: false, remove() {} } : fakeEl,
        getElementById: () => null,
        addEventListener() {},
        removeEventListener() {},
      };
      const yzw = { register(d) { defs.push(d); }, closeSheet() { throw new Error('sheet boom'); } };
      const win = {
        YZW: yzw,
        YZAcct: { close() { throw new Error('acct boom'); } },
        G27NPC: { ui: { close() { throw new Error('npc boom'); } } },
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '' }, YZW: yzw,
        YZAcct: win.YZAcct, G27NPC: win.G27NPC,
        addEventListener() {}, removeEventListener() {}, requestAnimationFrame: () => 1, clearTimeout, setTimeout,
        URLSearchParams, Map, Math, Number, String, Object, Array, performance: { now: () => 0 },
      });
      const { init } = defs[0];
      const world = { coords: { itmToWgs84: () => ({ lat: 31.8, lon: 34.6 }), toITM: () => ({ E: 164000, N: 634000 }) }, player: { pos: { x: 0, z: 0 } } };
      init(world);
      init(world); // unbound 2nd init triggers internal dispose!
      win.YZMap.openMap();
      bOk = win.YZMap.open === true;
    } catch (_) {}
    check('F622b_map_unbound_init_and_open_isolates_sibling_closers', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const fakeBtn = () => ({ onclick: null });
      const fakeCv = { getContext: () => ({}), addEventListener() {}, clientWidth: 400, clientHeight: 400 };
      const fakePk = { style: {}, querySelector: () => fakeBtn() };
      const fakeEl = {
        id: '', style: {}, classList: { add() {}, remove() {} },
        setAttribute() {}, remove() { throw new Error('el rm boom'); },
        querySelector: (q) => q === 'canvas' ? fakeCv : q === '.pk' ? fakePk : fakeBtn(),
      };
      const fakeDoc = {
        head: { appendChild() {} },
        body: { appendChild() {}, classList: { add() {}, remove() {} } },
        createElement: (tag) => tag === 'style' ? { id: '', textContent: '', isConnected: true, remove() { throw new Error('css rm boom'); } } : fakeEl,
        getElementById: () => null,
        addEventListener() {},
        removeEventListener() { throw new Error('doc rmEvt boom'); },
      };
      const win = {};
      const yzw = { register(d) { defs.push(d); } };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '' }, YZW: yzw,
        addEventListener() {}, removeEventListener() { throw new Error('win rmEvt boom'); },
        requestAnimationFrame: () => 1, clearTimeout, setTimeout,
        URLSearchParams, Map, Math, Number, String, Object, Array, performance: { now: () => 0 },
      });
      defs[0].init({ coords: {} });
      defs[0].dispose();
      cOk = win.YZMap.el === null && win.YZMap.open === false && src === prevSrc;
    } catch (_) {}
    check('F622c_map_dispose_isolated_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 146, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R146 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
