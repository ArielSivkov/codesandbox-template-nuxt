'use strict';
/**
 * Deep Hunt Round 162 (l029):
 *  F683: maritime/maritime.js (synced 3x) — isolated dispose() across parent.remove / instanced / uGrid / uNorm / boatGeo, GPU cleanup when createBoat() scene.add throws, isolated useAIS() stop/start
 *  F684: mods/chess/ui.js — frozen root guard, request() cleans pending + invokes error cb when worker.postMessage throws, isolated destroy() across worker.terminate / ov.remove / styleEl.remove
 *  F685: mods/vehicles/vehicles.js — frozen _root guard, makeEnv() try/finally disposes pm/mat/sphereGeo on fromScene throw, Fleet.prototype.dispose() isolated across parent.remove / bm / stateTex / blobs / glow / S.fleets.delete
 *  F686: mods/shaders/look-pro.js (synced 2x) — frozen _root & throwing YZW.register guard, dispose(world) isolated across all GPU resources + resize listener + L.world reset, bench() try/finally restores L.opts on render throw
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R162_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh162_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // Load real bundled THREE for maritime tests (or lightweight adapter)
  const threePath = path.join(WORLD, 'vendor', 'three.min.js');
  let THREE_REAL = null;
  if (fs.existsSync(threePath)) {
    const sb = { document: { createElementNS: () => ({}), createElement: () => ({}) }, performance: { now: () => 0 }, console };
    sb.window = sb; sb.self = sb; sb.globalThis = sb;
    vm.runInNewContext(fs.readFileSync(threePath, 'utf8'), sb);
    THREE_REAL = sb.THREE;
  }

  // ---- F683: maritime/maritime.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/maritime.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;
    const makeOpts = (scene) => ({
      scene,
      tileFrame: {
        toScene: (e, n) => ({ x: e - 165000, z: -(n - 635000) }),
        toITM: (x, z) => ({ E: 165000 + x, N: 635000 - z }),
      },
      bboxITM: [164500, 634500, 165500, 635500],
      seaPadM: 200,
      padNS: 100,
      cs: 100,
      features: [],
      classify: (x) => ({ land: x > 0, h: x > 0 ? 5 : -5 }),
    });

    // F683a: dispose() survives throwing ocean.mesh.parent.remove and throwing uGrid.dispose(), still disposing uNorm and boatGeo
    try {
      const scene = new THREE_REAL.Scene();
      const M = mod.createMaritime(THREE_REAL, makeOpts(scene));
      const boat = M.createBoat(0, 0, 0);
      let normDisposed = false, boatGeoDisposed = false;
      const origNormDispose = M.ocean.uniforms.uNorm.value.dispose.bind(M.ocean.uniforms.uNorm.value);
      M.ocean.uniforms.uNorm.value.dispose = () => { normDisposed = true; origNormDispose(); };
      M.ocean.uniforms.uGrid.value.dispose = () => { throw new Error('uGrid-fail'); };
      const origBoatGeoDispose = boat.mesh.geometry.dispose.bind(boat.mesh.geometry);
      boat.mesh.geometry.dispose = () => { boatGeoDisposed = true; origBoatGeoDispose(); };
      const fakeParent = { remove() { throw new Error('parent-remove-fail'); } };
      M.ocean.mesh.parent = fakeParent;
      M.dispose();
      aOk = normDisposed && boatGeoDisposed && M.ocean.uniforms.uNorm.value === null && M.ocean.uniforms.uGrid.value === null;
    } catch (_) {}

    // F683b: createBoat() disposes mat and returns null when scene.add throws
    try {
      const scene = new THREE_REAL.Scene();
      let matDisposed = 0;
      const WrappedT = Object.create(THREE_REAL);
      WrappedT.MeshLambertMaterial = function (cfg) {
        const m = new THREE_REAL.MeshLambertMaterial(cfg);
        const orig = m.dispose.bind(m);
        m.dispose = () => { matDisposed++; orig(); };
        return m;
      };
      const M = mod.createMaritime(WrappedT, makeOpts(scene));
      scene.add = () => { throw new Error('scene-add-boom'); };
      const before = matDisposed;
      const b = M.createBoat(10, 20, 0);
      bOk = b === null && matDisposed > before;
      M.dispose();
    } catch (_) {}

    // F683c: useAIS() survives throwing old.stop() and throwing new.start() (leaving ais null on failed start)
    try {
      const scene = new THREE_REAL.Scene();
      const M = mod.createMaritime(THREE_REAL, makeOpts(scene));
      let secondStarted = false;
      M.useAIS({ on() {}, start() {}, stop() { throw new Error('old-stop-boom'); }, label: 'a1' });
      const res2 = M.useAIS({ on() {}, start() { secondStarted = true; }, stop() {}, label: 'a2' });
      const res3 = M.useAIS({ on() {}, start() { throw new Error('new-start-boom'); }, stop() {}, label: 'a3' });
      cOk = secondStarted && !!res2 && res3 === null && M.labels.ais() === mod.AIS_STATUS_HE.offline;
      M.dispose();
    } catch (_) {}

    check('F683a_maritime_dispose_isolated', aOk, aOk ? 'uNorm & boatGeo disposed despite parent/uGrid throws' : 'failed');
    check('F683b_maritime_createBoat_add_throw', bOk, bOk ? 'mat disposed & returns null on scene.add throw' : 'failed');
    check('F683c_maritime_useAIS_isolated', cOk, cOk ? 'useAIS survives stop/start throw cleanly' : 'failed');
  }

  // ---- F684: mods/chess/ui.js ----
  {
    const engSrc = fs.readFileSync(path.join(WORLD, 'mods/chess/engine.js'), 'utf8');
    const menSrc = fs.readFileSync(path.join(WORLD, 'mods/chess/mentor.js'), 'utf8');
    const lesSrc = fs.readFileSync(path.join(WORLD, 'mods/chess/lessons.js'), 'utf8');
    const uiSrc = fs.readFileSync(path.join(WORLD, 'mods/chess/ui.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F684a: frozen root does not throw at script load
    try {
      const frozen = Object.freeze({});
      vm.runInNewContext(uiSrc, { window: frozen, self: frozen, Object, Array, Map, Set, String, Number, Math, Date, console });
      aOk = true;
    } catch (_) {}

    // Helper to build a fake DOM + Worker for chess UI
    const loadChess = (workerCtor) => {
      const removed = [];
      const mkEl = (tag) => {
        const el = {
          tagName: tag.toUpperCase(), id: '', className: '', textContent: '', dir: '',
          style: {}, dataset: {}, children: [],
          classList: { toggle() {}, add() {}, remove() {} },
          setAttribute() {},
          appendChild(c) { this.children.push(c); return c; },
          addEventListener() {},
          querySelector(sel) {
            if (sel === '.bd') return el._bd || (el._bd = mkEl('div'));
            if (sel === '.body') return el._body || (el._body = mkEl('div'));
            return null;
          },
          querySelectorAll() { return []; },
          remove() { removed.push(this.id || this.tagName); },
        };
        return el;
      };
      const doc = {
        head: mkEl('head'),
        body: mkEl('body'),
        getElementById() { return null; },
        createElement: mkEl,
      };
      const win = {};
      const sb = {
        window: win, self: win, document: doc,
        Worker: workerCtor,
        Blob: function (parts) { this.parts = parts; },
        URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => { revoked++; } },
        performance: { now: () => 0 },
        setTimeout: (fn) => { timers.push(fn); return timers.length; },
        clearTimeout: () => {},
        console: { warn() {}, log() {}, error() {} },
        Object, Array, Map, Set, String, Number, Math, Date, Int8Array, Int32Array, Uint8Array, Uint32Array, Float64Array,
      };
      let revoked = 0;
      const timers = [];
      vm.runInNewContext(engSrc, sb);
      vm.runInNewContext(menSrc, sb);
      vm.runInNewContext(lesSrc, sb);
      vm.runInNewContext(uiSrc, sb);
      return { NS: win.ESH27Chess, removed, getRevoked: () => revoked };
    };

    // F684b: request() recovers when worker.postMessage throws (invokes cb with error, resets V.thinking=false)
    try {
      const { NS } = loadChess(function MockWorker() {
        this.postMessage = () => { throw new Error('post-boom'); };
        this.terminate = () => {};
      });
      const ui = NS.UI.create({ store: { get: (k, d) => k === 'game' ? { moves: ['e2e4'], level: 1, color: 0, records: [], over: '' } : d, set() {} } });
      ui.open(); // side is black (1) != color (0) -> triggers engineMove() -> request() -> worker.postMessage throws!
      bOk = ui.view.thinking === false && ui.view.fb && typeof ui.view.fb.title === 'string';
      ui.destroy();
    } catch (_) {}

    // F684c: destroy() still revokes workerUrl, removes ov & styleEl, clears el=null when worker.terminate() throws
    try {
      let ovRemoved = false, styleRemoved = false;
      const { NS, getRevoked } = loadChess(function MockWorker() {
        this.postMessage = () => {};
        this.terminate = () => { throw new Error('term-boom'); };
      });
      const ui = NS.UI.create({});
      ui.open();
      const ov = ui.el;
      ov.remove = () => { ovRemoved = true; throw new Error('ov-remove-boom'); };
      // Also verify styleEl removal by intercepting head's last child
      // We can inspect getRevoked() and ui.el === null
      ui.destroy();
      cOk = ovRemoved && getRevoked() === 1 && ui.el === null;
    } catch (_) {}

    check('F684a_chess_ui_frozen_root', aOk, aOk ? 'frozen root guarded' : 'threw on frozen root');
    check('F684b_chess_ui_postMessage_throw', bOk, bOk ? 'postMessage throw resets thinking & delivers error fb' : 'leaked/threw');
    check('F684c_chess_ui_destroy_isolated', cOk, cOk ? 'destroy revokes URL & nulls el despite terminate/ov throws' : 'failed');
  }

  // ---- F685: mods/vehicles/vehicles.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'mods/vehicles/vehicles.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    const mkThreeVeh = (opts = {}) => {
      const stats = { pmDisp: 0, matDisp: 0, geoDisp: 0 };
      class Color { constructor() {} set() { return this; } setHSL() { return this; } }
      class Vector3 { constructor() {} set() { return this; } normalize() { return this; } }
      class Vector4 { constructor() {} }
      class Matrix3 { constructor() {} }
      class Matrix4 { constructor() {} compose() {} }
      class Quaternion { constructor() {} setFromAxisAngle() {} }
      class Group { constructor() { this.children = []; } add(c) { this.children.push(c); c.parent = this; } remove(c) { this.children = this.children.filter(x => x !== c); c.parent = null; } }
      class Scene extends Group {}
      class SphereGeometry { dispose() { stats.geoDisp++; } }
      class BufferGeometry { setAttribute() {} setDrawRange() {} dispose() {} }
      class BufferAttribute {}
      class PlaneGeometry { rotateX() {} dispose() {} }
      class ShaderMaterial { dispose() { stats.matDisp++; } }
      class MeshStandardMaterial { constructor() { this.userData = {}; } dispose() {} }
      class MeshLambertMaterial { constructor() { this.userData = {}; } dispose() {} }
      class MeshBasicMaterial { constructor() { this.map = null; } dispose() {} }
      class PointsMaterial { constructor() { this.map = null; } dispose() {} }
      class DataTexture { constructor() {} dispose() {} }
      class CanvasTexture { constructor() {} dispose() {} }
      class Mesh { constructor(g, m) { this.geometry = g; this.material = m; } }
      class InstancedMesh extends Mesh { dispose() {} }
      class Points extends Mesh {}
      class BatchedMesh { constructor() { this.frustumCulled = true; } dispose() {} }
      class PMREMGenerator {
        fromScene() {
          if (opts.throwFromScene) throw new Error('pmrem-boom');
          return { texture: { dispose() {} } };
        }
        dispose() { stats.pmDisp++; }
      }
      return {
        stats,
        THREE: {
          Color, Vector3, Vector4, Matrix3, Matrix4, Quaternion, Group, Scene,
          SphereGeometry, BufferGeometry, BufferAttribute, PlaneGeometry,
          ShaderMaterial, MeshStandardMaterial, MeshLambertMaterial, MeshBasicMaterial, PointsMaterial,
          DataTexture, CanvasTexture, Mesh, InstancedMesh, Points, BatchedMesh, PMREMGenerator,
          BackSide: 1, DoubleSide: 2, RGBAFormat: 1023, FloatType: 1015, NearestFilter: 1003, AdditiveBlending: 2,
        },
      };
    };

    // F685a: frozen _root does not throw
    try {
      const { THREE } = mkThreeVeh();
      const frozen = Object.freeze({ THREE });
      vm.runInNewContext(src, { window: frozen, globalThis: frozen, THREE, Object, Array, Map, Set, Math, Number, String, Float32Array, Uint8Array, Int8Array, console });
      aOk = true;
    } catch (_) {}

    // F685b: makeEnv() disposes pm, mat, and SphereGeometry when pm.fromScene() throws
    try {
      const { THREE, stats } = mkThreeVeh({ throwFromScene: true });
      const win = { THREE };
      vm.runInNewContext(src, { window: win, globalThis: win, THREE, Object, Array, Map, Set, Math, Number, String, Float32Array, Uint8Array, Int8Array, console });
      win.ESH_VEHICLES._S.renderer = { fake: true };
      try { win.ESH_VEHICLES.setNight(1); } catch (_) {}
      bOk = stats.pmDisp === 1 && stats.matDisp === 1 && stats.geoDisp === 1;
    } catch (_) {}

    // F685c: Fleet.prototype.dispose() disposes stateTex/blobs/glow and deletes from S.fleets even when parent.remove & bm.dispose throw
    try {
      const { THREE } = mkThreeVeh();
      const win = { THREE };
      vm.runInNewContext(src, { window: win, globalThis: win, THREE, Object, Array, Map, Set, Math, Number, String, Float32Array, Uint8Array, Int8Array, console });
      const f = win.ESH_VEHICLES.fleet({ max: 8, shadows: false, glow: false });
      let texDisp = false, blobDisp = false, glowDisp = false;
      f.object.parent = { remove() { throw new Error('parent-boom'); } };
      f.bm.dispose = () => { throw new Error('bm-boom'); };
      f.stateTex.dispose = () => { texDisp = true; };
      f.blobs = { geometry: { dispose() {} }, material: { map: { dispose() {} }, dispose() {} }, dispose() { blobDisp = true; } };
      f.glow = { geometry: { dispose() { glowDisp = true; } }, material: { map: { dispose() {} }, dispose() {} } };
      f.dispose();
      cOk = texDisp && blobDisp && glowDisp && f.blobs === null && f.glow === null && !win.ESH_VEHICLES._S.fleets.has(f);
    } catch (_) {}

    check('F685a_vehicles_frozen_root', aOk, aOk ? 'frozen _root guarded' : 'threw on frozen _root');
    check('F685b_vehicles_makeEnv_cleanup', bOk, bOk ? 'pm/mat/sphereGeo disposed on fromScene throw' : 'leaked on throw');
    check('F685c_vehicles_fleet_dispose_isolated', cOk, cOk ? 'Fleet.dispose isolated & deleted from S.fleets' : 'leaked on throw');
  }

  // ---- F686: mods/shaders/look-pro.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'mods/shaders/look-pro.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F686a: frozen _root & throwing YZW.register do not throw at script load
    try {
      const frozen = Object.freeze({ YZW: { register() { throw new Error('reg-boom'); } } });
      vm.runInNewContext(src, { window: frozen, globalThis: frozen, Object, Array, Map, Set, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    // F686b: dispose(world) still disposes noiseRT, lampMap, fs, removes resize listener & clears L.world even when envRT/pmrem/lut throw
    try {
      let rsRemoved = false, noiseDisp = false, lampDisp = false, fsDisp = false;
      const win = { LOOKPRO_MANUAL: true };
      vm.runInNewContext(src, {
        window: win, globalThis: win,
        removeEventListener: (ev, fn) => { if (ev === 'resize' && fn === win.LookPro.state._rs) rsRemoved = true; },
        clearTimeout: () => {}, setTimeout: () => 1,
        Object, Array, Map, Set, Math, Number, String, console,
      });
      const L = win.LookPro.state;
      const world = { scene: { environment: 't' }, providers: { look: {} } };
      L.world = world; L.api = {}; L.on = true;
      L.envRT = { texture: 't', dispose() { throw new Error('envRT-boom'); } };
      L.pmrem = { dispose() { throw new Error('pmrem-boom'); } };
      L.lut = { dispose() { throw new Error('lut-boom'); } };
      L.noiseRT = { dispose() { noiseDisp = true; } };
      L.lampMap = { rt: { dispose() { lampDisp = true; } }, mat: { dispose() {} }, qg: { dispose() {} } };
      L.fs = { g: { dispose() { fsDisp = true; } } };
      L._rs = () => {};
      win.LookPro.plugin().dispose(world);
      bOk = noiseDisp && lampDisp && fsDisp && rsRemoved && L.world === null && L.api === null && world.providers.look === null;
    } catch (_) {}

    // F686c: bench() restores L.opts in try/finally when r.render() throws mid-benchmark
    try {
      const win = { LOOKPRO_MANUAL: true };
      const sb = {
        window: win, globalThis: win,
        YZW: { enable() {} },
        performance: { now: () => 0 },
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => {},
        Object, Array, Map, Set, Math, Number, String, Promise, console,
      };
      vm.runInNewContext(src, sb);
      const L = win.LookPro.state;
      L.on = true;
      L.opts.post = true; L.opts.ao = true; L.opts.bloom = true; L.opts.style = 'photo';
      L.world = {
        scene: { traverse() {} },
        camera: {},
        renderer: {
          getContext: () => ({ finish() {} }),
          render: () => { throw new Error('render-boom'); },
          info: { render: { calls: 1, triangles: 1 } },
        },
      };
      let threw = false;
      try {
        await win.LookPro.bench({ frames: 1, configs: [['bad', { post: false, ao: false, bloom: false, materials: true, style: 'watercolor' }]] });
      } catch (_) { threw = true; }
      cOk = threw && L.opts.post === true && L.opts.ao === true && L.opts.bloom === true && L.opts.style === 'photo';
    } catch (_) {}

    check('F686a_lookpro_frozen_root_reg', aOk, aOk ? 'frozen _root & throwing register guarded' : 'threw');
    check('F686b_lookpro_dispose_isolated', bOk, bOk ? 'dispose clears GPU, resize listener & L.world despite throws' : 'leaked on throw');
    check('F686c_lookpro_bench_finally_restore', cOk, cOk ? 'bench restores L.opts on render throw' : 'opts corrupted on throw');
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 162, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  console.log(`DEEP_HUNT_R162_${PHASE.toUpperCase()}: ${passed}/${checks.length} PASS (failed=${failed})`);
  if (PHASE === 'after' && failed > 0) process.exit(1);
})();
