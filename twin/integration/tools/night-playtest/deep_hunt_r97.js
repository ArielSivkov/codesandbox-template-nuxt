'use strict';
// Deep Hunt Round 97 (F423-F426):
// F423: twin/integration/world/adapters/20-weather.js (+ preview mirror)
// F424: twin/integration/world/adapters/30-atmo-lite.js (+ preview mirror)
// F425: twin/integration/world/adapters/32-atmosphere.js (+ preview mirror)
// F426: twin/integration/world/adapters/34-negev-desert-biome.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R97_RESULTS.json');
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

function runStatic() {
  // === F423: 20-weather.js ===
  const p20 = path.join(ROOT, 'integration', 'world', 'adapters', '20-weather.js');
  const s20 = fs.readFileSync(p20, 'utf8');
  delete require.cache[require.resolve(p20)];
  const W20 = require(p20);

  // F423a: tolerates null global root and YZW without register function
  let f423a = false;
  try {
    vm.runInNewContext(s20, { globalThis: null, Math, Number, Object, String, console });
    vm.runInNewContext(s20, { window: { YZW: {} }, YZW: {}, Math, Number, Object, String, console });
    f423a = true;
  } catch (e) { f423a = false; }
  check('F423a_weather20_null_root_and_register_guard', f423a, '20-weather guards null global root and YZW without register function');

  // F423b: argless dispose() restores saved fog & clears weather.attribution via saved world ref
  let f423b = false;
  try {
    let reg = null;
    const ctx = { window: {}, YZW: { register: p => { reg = p; } }, Math, Number, Object, String, console };
    ctx.window.YZW = ctx.YZW;
    vm.runInNewContext(s20, ctx);
    const w = { weather: { visibility: 400, attribution: 'Open-Meteo' }, scene: { fog: { near: 200, far: 1200 } } };
    reg.update(0.016, w); // shrinks fog to 400 & remembers world
    reg.dispose(); // argless!
    f423b = w.scene.fog.far === 1200 && w.scene.fog.near === 200 && w.weather.attribution === null;
  } catch (e) { f423b = false; }
  check('F423b_weather20_argless_dispose_restores_fog', f423b, '20-weather argless dispose() restores saved fog and clears attribution');

  // F423c: syncFog ignores non-finite f.near/f.far (never saves NaN in _baseFog) & preview synced
  let f423c = false;
  try {
    const w = { weather: { visibility: 500 }, scene: { fog: { near: NaN, far: 1500 } } };
    W20.syncFog(w);
    const baseOk = !!(w.weather._baseFog && Number.isFinite(w.weather._baseFog.near) && Number.isFinite(w.weather._baseFog.far));
    W20.restoreFog(w);
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '20-weather.js'), 'utf8');
    f423c = baseOk && Number.isFinite(w.scene.fog.near) && s20 === pPrev;
  } catch (e) { f423c = false; }
  check('F423c_weather20_finite_baseFog_and_preview_sync', f423c, '20-weather guards NaN fog.near/far in _baseFog and stays synced with preview');

  // === F424: 30-atmo-lite.js ===
  const p30 = path.join(ROOT, 'integration', 'world', 'adapters', '30-atmo-lite.js');
  const s30 = fs.readFileSync(p30, 'utf8');

  // F424a: tolerates null global root & partial THREE in init()
  let f424a = false;
  try {
    vm.runInNewContext(s30, { globalThis: null, Math, Number, Object, Array, Float32Array, console });
    let reg = null;
    const ctx = { window: {}, YZW: { register: p => { reg = p; } }, THREE: {}, Math, Number, Object, Array, Float32Array, console };
    vm.runInNewContext(s30, ctx);
    reg.init({ data: {}, renderer: {} }, { group: () => ({ add() {} }), on() {} });
    reg.dispose();
    f424a = true;
  } catch (e) { f424a = false; }
  check('F424a_atmo30_null_root_and_partial_three_guard', f424a, '30-atmo-lite guards null global root and partial THREE in init()');

  // F424b: rebuildLamps handles missing world.data.H & null tiles, and argless dispose restores exposure
  let f424b = false;
  try {
    let reg = null;
    const fakeT = {
      AdditiveBlending: 2, SRGBColorSpace: 'srgb',
      Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } lerp() { return this; } set() { return this; } setHex() { return this; } setScalar() { return this; } multiplyScalar() { return this; } },
      Matrix4: class { compose() {} },
      Quaternion: class { setFromAxisAngle() { return this; } },
      Vector3: class { constructor(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; } set() {} copy() {} },
      PlaneGeometry: class { dispose() {} },
      MeshBasicMaterial: class { dispose() {} },
      InstancedMesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.instanceMatrix = {}; this.instanceColor = {}; } setMatrixAt() {} setColorAt() {} computeBoundingSphere() {} dispose() {} },
      BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setDrawRange() {} computeBoundingSphere() {} dispose() {} },
      BufferAttribute: class { constructor(a) { this.array = a; } setXYZ() {} },
      PointsMaterial: class { dispose() {} },
      Points: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { copy() {} }; } },
    };
    const ctx = { window: {}, YZW: { register: p => { reg = p; } }, THREE: fakeT, Math, Number, Object, Array, Float32Array, Map, console };
    vm.runInNewContext(s30, ctx);
    const w = { sun: { elevation: -10 }, player: { pos: { x: 0, y: 0, z: 0 } }, data: { tiles: new Map([['a', null], ['b', { roads: [null, {}] }]]) }, renderer: { toneMappingExposure: 1.5 } };
    reg.init(w, { group: () => ({ add() {} }), on() {} });
    ctx.window.YZAtmoLite.rebuild(w); // missing data.H & null tiles!
    reg.dispose(); // argless!
    f424b = w.renderer.toneMappingExposure === 1.05;
  } catch (e) { f424b = false; }
  check('F424b_atmo30_missing_H_null_tiles_and_argless_dispose', f424b, '30-atmo-lite guards missing data.H/null tiles and restores exposure on argless dispose()');

  // F424c: update() guards NaN camera.position & preview mirror synced
  let f424c = false;
  try {
    let reg = null;
    const fakeT = {
      AdditiveBlending: 2, SRGBColorSpace: 'srgb',
      Color: class { lerp() { return this; } set() { return this; } setHex() { return this; } setScalar() { return this; } multiplyScalar() { return this; } },
      Matrix4: class { compose() {} }, Quaternion: class { setFromAxisAngle() { return this; } },
      Vector3: class { set() {} copy() {} }, PlaneGeometry: class { dispose() {} }, MeshBasicMaterial: class { dispose() {} },
      InstancedMesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.instanceMatrix = {}; } setMatrixAt() {} setColorAt() {} computeBoundingSphere() {} dispose() {} },
      BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setDrawRange() {} computeBoundingSphere() {} dispose() {} },
      BufferAttribute: class { constructor(a) { this.array = a; } setXYZ() {} }, PointsMaterial: class { dispose() {} },
      Points: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { copy(v) { if (!Number.isFinite(v.x)) throw new Error('NaN pos'); } }; } },
    };
    const ctx = { window: {}, YZW: { register: p => { reg = p; } }, THREE: fakeT, Math, Number, Object, Array, Float32Array, console };
    vm.runInNewContext(s30, ctx);
    const w = { sun: { elevation: 30 }, weather: { aqi: 120 }, scene: { fog: { far: 1500, near: 300, color: { lerp() {} } } }, camera: { position: { x: NaN, y: NaN, z: 0 } } };
    reg.init(w, { group: () => ({ add() {} }), on() {} });
    reg.update(0.016, w);
    reg.dispose(w);
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '30-atmo-lite.js'), 'utf8');
    f424c = Number.isFinite(w.scene.fog.far) && s30 === pPrev;
  } catch (e) { f424c = false; }
  check('F424c_atmo30_nan_camera_guard_and_preview_sync', f424c, '30-atmo-lite guards NaN camera.position in update() and stays synced with preview');

  // === F425: 32-atmosphere.js ===
  const p32 = path.join(ROOT, 'integration', 'world', 'adapters', '32-atmosphere.js');
  const s32 = fs.readFileSync(p32, 'utf8');

  // F425a: guards YZW without register fn & safe YZW.plugins() / YZW.enable()
  let f425a = false;
  try {
    vm.runInNewContext(s32, { YZW: {}, console, Math, Number, Object, Array });
    f425a = /typeof YZW\.register\s*!==\s*'function'/.test(s32) && /Array\.isArray\(plist\)/.test(s32);
  } catch (e) { f425a = false; }
  check('F425a_atmo32_register_and_plugins_array_guard', f425a, '32-atmosphere guards YZW.register and non-array YZW.plugins()');

  // F425b: guards null tile in lamps() & missing m.userData in patchAll()
  let f425b = false;
  try {
    f425b = /if\s*\(\s*!t\s*\)\s*continue/.test(s32) && /m\.userData\s*=\s*m\.userData\s*\|\|\s*\{\}/.test(s32);
  } catch (e) { f425b = false; }
  check('F425b_atmo32_null_tile_and_userdata_guard', f425b, '32-atmosphere guards null tile in lamps() and missing m.userData in patchAll()');

  // F425c: guards missing THREE/NaN pos in update(), safe YZW.enable in dispose(), & preview synced
  let f425c = false;
  try {
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '32-atmosphere.js'), 'utf8');
    f425c = /Number\.isFinite\(P\.x\)/.test(s32) && /typeof THREE\s*!==\s*'undefined'/.test(s32) && /typeof YZW\.enable\s*===\s*'function'/.test(s32) && s32 === pPrev;
  } catch (e) { f425c = false; }
  check('F425c_atmo32_update_dispose_guards_and_preview_sync', f425c, '32-atmosphere guards update/dispose hooks and stays synced with preview');

  // === F426: 34-negev-desert-biome.js ===
  const p34 = path.join(ROOT, 'integration', 'world', 'adapters', '34-negev-desert-biome.js');
  const s34 = fs.readFileSync(p34, 'utf8');
  delete require.cache[require.resolve(p34)];
  const N34 = require(p34);

  // F426a: UMD tolerates null root & DEFAULT_LOOK + nested objects are frozen
  let f426a = false;
  try {
    vm.runInNewContext(s34, { globalThis: null, Math, Number, Object, Array, String, console });
    f426a = Object.isFrozen(N34.DEFAULT_LOOK) && Object.isFrozen(N34.DEFAULT_LOOK.paletteHex) && Object.isFrozen(N34.DEFAULT_LOOK.species);
  } catch (e) { f426a = false; }
  check('F426a_negev34_null_root_and_frozen_defaults', f426a, '34-negev-desert-biome tolerates null root and freezes DEFAULT_LOOK');

  // F426b: Symbol-safe fin(), hexToRgbLinear(), computeNegevBiomeState(), generateWadiFloraPlacements()
  let f426b = false;
  try {
    const st = N34.computeNegevBiomeState({ solarElevationDeg: Symbol('s'), hourLocal: Symbol('h'), terrainElevM: Symbol('e'), wadiDistanceM: Symbol('w'), dayOfYear: Symbol('d') });
    const rgb = N34.hexToRgbLinear(Symbol('c'));
    const fl = N34.generateWadiFloraPlacements({ tileE_km: Symbol('e'), tileN_km: Symbol('n'), maxInstances: Symbol('m') });
    f426b = st && Number.isFinite(st.fogBeta) && Array.isArray(rgb) && rgb.length === 3 && Array.isArray(fl);
  } catch (e) { f426b = false; }
  check('F426b_negev34_symbol_safe_numeric_and_hex', f426b, '34-negev-desert-biome handles Symbol inputs without TypeError');

  // F426c: adapter tolerates frozen world & argless dispose() cleans lastWorld
  let f426c = false;
  try {
    let reg = null;
    const ctx = { YZW: { register: p => { reg = p; } }, Math, Number, Object, Array, String, console };
    ctx.globalThis = ctx;
    vm.runInNewContext(s34, ctx);
    reg.init(Object.freeze({}));
    const w = { fog: { density: 0.0005 }, biome: { active: 'coastal_ashdod' } };
    reg.init(w);
    ctx.ESHNegevBiome.applyNegevLookToWorld(w, { solarElevationDeg: 40 });
    w._negevBiomeActive = true;
    reg.dispose(); // argless!
    f426c = !w.negevBiome && w.fog.density === 0.0005 && w.biome.active === 'coastal_ashdod';
  } catch (e) { f426c = false; }
  check('F426c_negev34_frozen_world_and_argless_dispose', f426c, '34-negev-desert-biome tolerates frozen world and cleans lastWorld on argless dispose()');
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene && window.YZAtmoLite && window.ESHNegevBiome), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, atmo: !!window.YZAtmoLite, negev: !!window.ESHNegevBiome }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh97_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.atmo && diag.negev, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 97, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R97 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
