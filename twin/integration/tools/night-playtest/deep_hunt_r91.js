'use strict';
// Deep Hunt Round 91 (F399-F402):
// F399: twin/integration/world/mods/shaders/look-pro.js (+ preview/ mirror)
// F400: twin/integration/world/mods/vehicles/vehicles.js
// F401: twin/audio/audio-core.js (+ integration/ & preview/ mirrors)
// F402: twin/integration/world/adapters/50-life-lite.js (+ preview/ mirror)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R91_RESULTS.json');
const AFTER = process.argv.includes('--after');

const checks = [];
const findings = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail: String(detail || '') });
  if (!ok) findings.push({ id: name, msg: name, detail: String(detail || '') });
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) { try { return require(p); } catch (e) {} }
  throw new Error('playwright not found');
}

function serveStatic(rootDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(rootDir, decodeURIComponent(u === '/' ? '/integration/world/index.html' : u));
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function runStatic() {
  // === F399: look-pro.js ===
  const f399Path = path.join(ROOT, 'integration', 'world', 'mods', 'shaders', 'look-pro.js');
  const f399Src = fs.readFileSync(f399Path, 'utf8');

  // F399a: headless load without location / window
  let f399a = false;
  try {
    const ctx = { console, Math, Number, Object, Array, Map, Set, String, Float32Array, Uint8Array, URLSearchParams, performance: { now: () => 0 } };
    ctx.globalThis = ctx;
    vm.runInNewContext(f399Src, ctx);
    f399a = !!(ctx.LookPro && typeof ctx.LookPro.plugin === 'function');
  } catch (e) { f399a = false; }
  check('F399a_lookpro_headless_load', f399a, 'look-pro loads headless without window/location');

  // F399b: plugin(null), hudPanels.render(el, null), refresh()/perf() with partial L.world
  let f399b = false;
  try {
    const ctx = { console, Math, Number, Object, Array, Map, Set, String, Float32Array, Uint8Array, URLSearchParams, performance: { now: () => 0 }, window: {}, location: { search: '' } };
    ctx.window = ctx; ctx.globalThis = ctx;
    vm.runInNewContext(f399Src, ctx);
    const p = ctx.LookPro.plugin(null);
    p.hudPanels[0].render({ textContent: '' }, null);
    ctx.LookPro.state.world = {};
    ctx.LookPro.refresh();
    const pf = ctx.LookPro.perf();
    f399b = !!(p && p.id === 'look-pro' && pf && pf.pr === 0);
  } catch (e) { f399b = false; }
  check('F399b_lookpro_null_plugin_hud_refresh_perf', f399b, 'look-pro guards plugin(null), hudPanels.render(null), refresh/perf with partial world');

  // F399c: dispose() guards handed timer & missing YZW + preview mirror synced
  let f399c = false;
  try {
    const prevPath = path.join(ROOT, 'preview', 'world', 'mods', 'shaders', 'look-pro.js');
    const synced = fs.existsSync(prevPath) && fs.readFileSync(prevPath, 'utf8') === f399Src;
    let timerFn = null;
    const ctx = { console, Math, Number, Object, Array, Map, Set, String, Float32Array, Uint8Array, URLSearchParams, performance: { now: () => 0 }, window: {}, location: { search: '' }, setTimeout: fn => { timerFn = fn; return 1; }, clearTimeout: () => {} };
    ctx.window = ctx; ctx.globalThis = ctx;
    vm.runInNewContext(f399Src, ctx);
    ctx.LookPro.state.handed = new Set(['beauty']);
    ctx.LookPro.plugin().dispose(null);
    if (timerFn) timerFn(); // must not throw ReferenceError: YZW is not defined
    f399c = synced && !!timerFn;
  } catch (e) { f399c = false; }
  check('F399c_lookpro_dispose_handed_and_sync', f399c, 'look-pro dispose guards YZW in handed timer and stays synced with preview/');

  // === F400: vehicles.js ===
  const f400Path = path.join(ROOT, 'integration', 'world', 'mods', 'vehicles', 'vehicles.js');
  const f400Src = fs.readFileSync(f400Path, 'utf8');
  const makeVehThree = () => {
    class Color { constructor() { this.r = 1; this.g = 1; this.b = 1; } set() { return this; } copy() { return this; } }
    class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } fromArray() { return this; } normalize() { return this; } }
    class Vec4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } }
    class Quat { setFromAxisAngle() { return this; } clone() { return new Quat(); } copy() { return this; } }
    class Mat4 { compose() { return this; } copy() { return this; } invert() { return this; } multiplyMatrices() { return this; } determinant() { return 1; } }
    class Mat3 { getNormalMatrix() { return this; } }
    class Group { constructor() { this.children = []; this.parent = null; } add(o) { o.parent = this; this.children.push(o); } remove(o) { o.parent = null; } }
    class Mat { constructor() { this.userData = {}; } dispose() {} }
    class DataTexture { constructor(d, w, h) { this.d = d; this.w = w; this.h = h; this.needsUpdate = false; } dispose() {} }
    class BatchedMesh {
      constructor(max) { this.max = max; this.geos = 0; this.inst = 0; this.deleted = []; }
      addGeometry() { return this.geos++; }
      addInstance() { return this.inst++; }
      setColorAt() {}
      setMatrixAt() {}
      setVisibleAt() {}
      setGeometryIdAt() {}
      deleteInstance(id) { this.deleted.push(id); }
      dispose() { this.disposed = true; }
    }
    return { Color, Vector3: Vec3, Vector4: Vec4, Quaternion: Quat, Matrix4: Mat4, Matrix3: Mat3, Group, MeshLambertMaterial: Mat, MeshStandardMaterial: Mat, MeshPhysicalMaterial: Mat, DataTexture, BatchedMesh, RGBAFormat: 1, FloatType: 2, DoubleSide: 2 };
  };

  // F400a: loadOne rejects traversal type & budget()/types/load() guard missing manifest.types
  let f400a = false;
  try {
    const ctx = { console, Math, Number, Object, Array, Map, Set, String, Float32Array, Int8Array, Uint8Array, Promise, performance: { now: () => 0 } };
    ctx.THREE = makeVehThree();
    ctx.window = ctx; ctx.globalThis = ctx;
    let loadedUrl = null;
    ctx.ESH_GLTF = { GLTFLoader: class { load(u, ok) { loadedUrl = u; ok({}); } } };
    ctx.fetch = async () => ({ ok: true, json: async () => ({}) });
    vm.runInNewContext(f400Src, ctx);
    await ctx.ESH_VEHICLES.init();
    const bEmpty = ctx.ESH_VEHICLES.budget();
    const tEmpty = ctx.ESH_VEHICLES.types;
    let rejTrav = false;
    try { await ctx.ESH_VEHICLES.load(['../evil']); } catch (e) { rejTrav = true; }
    f400a = Array.isArray(bEmpty) && bEmpty.length === 0 && Array.isArray(tEmpty) && rejTrav && loadedUrl === null;
  } catch (e) { f400a = false; }
  check('F400a_vehicles_traversal_and_manifest_guard', f400a, 'vehicles.js rejects traversal type names and guards missing manifest.types');

  // F400b: Fleet.add(type, null) & non-finite coords & missing lamps.head/tail in update()
  let f400b = false;
  try {
    const ctx = { console, Math, Number, Object, Array, Map, Set, String, Float32Array, Int8Array, Uint8Array, Promise, performance: { now: () => 0 } };
    ctx.THREE = makeVehThree();
    ctx.window = ctx; ctx.globalThis = ctx;
    vm.runInNewContext(f400Src, ctx);
    ctx.ESH_VEHICLES._S.kits.set('sedan', {
      type: 'sedan',
      meta: { wr: 0.32, lamps: { head: null } },
      lods: [{ geo: { attributes: { position: { count: 3 } }, index: { count: 3 } }, tris: 1 }],
    });
    ctx.ESH_VEHICLES.setNight(1);
    const f = ctx.ESH_VEHICLES.fleet({ max: 8, blobs: false, glow: false });
    const id1 = f.add('sedan', null);
    const id2 = f.add('sedan', { x: Infinity, y: NaN, z: -Infinity, h: NaN });
    f.state(id2, { head: true });
    f.update(0.016, { position: { x: 0, y: 0, z: 0 } });
    const it2 = f.items[id2];
    const ok2 = id1 >= 0 && id2 >= 0 && Number.isFinite(it2.x) && Number.isFinite(it2.y) && Number.isFinite(it2.z) && Number.isFinite(it2.h);
    f.dispose();
    f400b = ok2;
  } catch (e) { f400b = false; }
  check('F400b_vehicles_fleet_null_opts_and_finite_coords', f400b, 'vehicles Fleet.add handles null opts, sanitizes Infinity/NaN coords, guards partial lamps');

  // F400c: transportVisual clamps invalid max & exposes dispose()
  let f400c = false;
  try {
    const ctx = { console, Math, Number, Object, Array, Map, Set, String, Float32Array, Int8Array, Uint8Array, Promise, performance: { now: () => 0 } };
    ctx.THREE = makeVehThree();
    ctx.window = ctx; ctx.globalThis = ctx;
    vm.runInNewContext(f400Src, ctx);
    const fac = ctx.ESH_VEHICLES.transportVisual({ blobs: false, glow: false });
    const vis = fac(ctx.THREE, -5);
    const hasDisp = typeof vis.dispose === 'function';
    if (hasDisp) vis.dispose();
    f400c = hasDisp && vis.fleet._disposed === true;
  } catch (e) { f400c = false; }
  check('F400c_vehicles_transportVisual_max_and_dispose', f400c, 'vehicles transportVisual clamps invalid max and exposes dispose()');

  // === F401: audio/audio-core.js ===
  const f401Path = path.join(ROOT, 'audio', 'audio-core.js');
  const mod401 = await import(pathToFileURL(f401Path).href + '?v=' + Date.now());

  // F401a: countOccluders handles non-iterable buildings & NaN polygon points
  let f401a = false;
  try {
    const c1 = mod401.countOccluders({ x: 0, y: 1, z: 0 }, { x: 10, y: 1, z: 0 }, 123);
    const c2 = mod401.countOccluders({ x: 0, y: 1, z: 0 }, { x: 10, y: 1, z: 0 }, {});
    const c3 = mod401.countOccluders({ x: 0, y: 1, z: 0 }, { x: 10, y: 1, z: 0 }, [{ minx: 2, maxx: 8, minz: -2, maxz: 2, top: 20, p: [NaN, 0, 5, 1, 5, -1], n: 3 }]);
    f401a = c1 === 0 && c2 === 0 && Number.isInteger(c3);
  } catch (e) { f401a = false; }
  check('F401a_audiocore_occluders_noniterable_guard', f401a, 'audio-core countOccluders guards non-iterable buildings');

  // F401b: allocateVoices handles Symbol id & negative fixed without throwing or exceeding max
  let f401b = false;
  try {
    const s1 = Symbol('a'), s2 = Symbol('b');
    const r = mod401.allocateVoices([{ id: s1, score: 1 }, { id: s2, score: 1 }, { id: 'c', score: 1 }], { max: 2, fixed: -10 });
    f401b = r && r.active instanceof Set && r.active.size <= 2;
  } catch (e) { f401b = false; }
  check('F401b_audiocore_allocateVoices_symbol_and_neg_fixed', f401b, 'audio-core allocateVoices handles Symbol ids and clamps negative fixed');

  // F401c: normMode(Object.create(null)), carRpm(redline<idle), windParams(1e308) + mirrors synced
  let f401c = false;
  try {
    const nm = mod401.normMode(Object.create(null));
    const rpm = mod401.carRpm(10, 0.5, 1, { gears: [0], idle: 800, redline: 500, shiftUp: 100, shiftDown: 5000 });
    const wp = mod401.windParams(1e308, 1e308, 0.5);
    const src = fs.readFileSync(f401Path, 'utf8');
    const m1 = fs.readFileSync(path.join(ROOT, 'integration', 'world', 'mods', 'audio', 'audio-core.js'), 'utf8');
    const m2 = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'mods', 'audio', 'audio-core.js'), 'utf8');
    f401c = nm === '' && Number.isFinite(rpm.rpm) && rpm.rpm >= 500 && Number.isFinite(wp.cutoff) && wp.cutoff <= 20000 && src === m1 && src === m2;
  } catch (e) { f401c = false; }
  check('F401c_audiocore_normMode_windCutoff_and_sync', f401c, 'audio-core guards null-proto normMode, finite wind cutoff, and 3x mirror sync');

  // === F402: adapters/50-life-lite.js ===
  const f402Path = path.join(ROOT, 'integration', 'world', 'adapters', '50-life-lite.js');
  const f402Src = fs.readFileSync(f402Path, 'utf8');
  const makeLifeThree = () => {
    class BoxGeometry { translate() {} toNonIndexed() { return { attributes: { position: { count: 3, array: new Float32Array(9) }, normal: { count: 3, array: new Float32Array(9) } }, dispose() {} }; } }
    class BufferAttribute { constructor(a, n) { this.array = a; this.itemSize = n; this.needsUpdate = false; } setXYZ() {} }
    class BufferGeometry { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setDrawRange() {} dispose() {} }
    class Mat { constructor() { this.opacity = 1; } dispose() {} }
    class InstancedMesh { constructor(g, m, n) { this.geometry = g; this.material = m; this.count = n; this.isInstancedMesh = true; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setColorAt() {} setMatrixAt() {} dispose() {} }
    class Points { constructor(g, m) { this.geometry = g; this.material = m; this.visible = false; } }
    class Color { setHex() {} }
    class Matrix4 { makeScale() {} compose() {} }
    class Quaternion { setFromAxisAngle() {} }
    class Vector3 { set() {} }
    return { BoxGeometry, BufferAttribute, BufferGeometry, MeshLambertMaterial: Mat, PointsMaterial: Mat, InstancedMesh, Points, Color, Matrix4, Quaternion, Vector3, AdditiveBlending: 2 };
  };

  // F402a: init/update handles null roads, null sigPoles, missing cam.matrixWorld without throwing
  let f402a = false;
  try {
    let reg = null;
    const ctx = {
      THREE: makeLifeThree(),
      YZW: { register: p => { reg = p; } },
      console, Math, Number, Object, Array, Map, Set, WeakMap, Float32Array,
    };
    vm.runInNewContext(f402Src, ctx);
    const grp = { add() {}, remove() {} };
    const api = { group: () => grp, on: () => {} };
    const tiles = new Map([['1', { roads: [null, { p: null }, { p: [0, 0, NaN, 5] }, { p: [0, 0, 50, 0], w: 6, c: 2 }], sigPoles: [null, { x: 10, z: 0, yaw: 0, axis: 0, ph: 0 }] }]]);
    const world = {
      player: { pos: { x: 0, y: 0, z: 0 }, mode: 'walk' },
      camera: { position: { x: 0, y: 2, z: 0 } }, // no matrixWorld
      data: { tiles, H: () => 0 },
      G27: { S: { t: 10 } },
      clock: { t: 10 },
      quality: { tier: 'low' },
    };
    reg.init(world, api);
    reg.update(0.016, world);
    reg.dispose();
    f402a = true;
  } catch (e) { f402a = false; }
  check('F402a_lifelite_null_roads_poles_and_headless_update', f402a, '50-life-lite handles null roads/poles, missing cam.matrixWorld, and headless update');

  // F402b: dt clamped <= 0.25 & carMesh.instanceColor.needsUpdate set in init()
  let f402b = false;
  try {
    let reg = null, carMeshRef = null;
    const T = makeLifeThree();
    const OrigIM = T.InstancedMesh;
    T.InstancedMesh = class extends OrigIM { constructor(g, m, n) { super(g, m, n); if (!carMeshRef) carMeshRef = this; } };
    const ctx = { THREE: T, YZW: { register: p => { reg = p; } }, console, Math, Number, Object, Array, Map, Set, WeakMap, Float32Array };
    vm.runInNewContext(f402Src, ctx);
    const api = { group: () => ({ add() {}, remove() {} }), on: () => {} };
    const world = { player: { pos: { x: 0, y: 0, z: 0 }, mode: 'walk' }, data: { tiles: new Map(), H: () => 0 }, G27: { S: { t: 1 } }, clock: { t: 1 }, quality: { tier: 'low' } };
    reg.init(world, api);
    const colorUpdated = !!(carMeshRef && carMeshRef.instanceColor && carMeshRef.instanceColor.needsUpdate === true);
    const hasDtClamp = /Math\.min\s*\(\s*dt\s*,\s*0\.25\s*\)/.test(f402Src);
    reg.dispose();
    f402b = colorUpdated && hasDtClamp;
  } catch (e) { f402b = false; }
  check('F402b_lifelite_car_color_needsUpdate_and_dt_clamp', f402b, '50-life-lite sets carMesh.instanceColor.needsUpdate and clamps dt <= 0.25');

  // F402c: guards non-array G27NPC.sim.agents & NaN player.pos + mirrors synced
  let f402c = false;
  try {
    let reg = null;
    const ctx = {
      THREE: makeLifeThree(),
      YZW: { register: p => { reg = p; } },
      window: { G27NPC: { sim: { agents: null } } },
      console, Math, Number, Object, Array, Map, Set, WeakMap, Float32Array,
    };
    vm.runInNewContext(f402Src, ctx);
    const api = { group: () => ({ add() {}, remove() {} }), on: () => {} };
    const world = { player: { pos: { x: NaN, y: 0, z: 0 }, mode: 'walk' }, data: { tiles: new Map(), H: () => 0 }, G27: { S: { t: 1 } }, clock: { t: 1 }, quality: { tier: 'low' } };
    reg.init(world, api);
    reg.update(0.016, world);
    reg.dispose();
    const prevSrc = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '50-life-lite.js'), 'utf8');
    f402c = prevSrc === f402Src;
  } catch (e) { f402c = false; }
  check('F402c_lifelite_agents_nan_pos_and_sync', f402c, '50-life-lite guards non-array sim.agents, NaN player.pos, and stays synced with preview/');
}

async function runBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await serveStatic(ROOT);
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('CONSOLE: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, traffic: !!window.YZTraffic }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh91_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.traffic, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  await runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 91, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R91 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
