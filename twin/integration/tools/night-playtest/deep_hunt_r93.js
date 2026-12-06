'use strict';
// Deep Hunt Round 93 (F407-F410):
// F407: twin/integration/world/adapters/71-starlink-leo-shell.js
// F408: twin/integration/world/adapters/75-gfold-precision-landing.js
// F409: twin/integration/world/adapters/81-lido-railing-itm-fix.js
// F410: twin/integration/world/adapters/12-phys2-core-fixes.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R93_RESULTS.json');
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
  // === F407: 71-starlink-leo-shell.js ===
  const p71 = path.join(ROOT, 'integration', 'world', 'adapters', '71-starlink-leo-shell.js');
  delete require.cache[require.resolve(p71)];
  const LEO = require(p71);

  // F407a: createThreeLeoLayer guards partial THREE & dispose() is idempotent and marks __disposed
  let f407a = false;
  try {
    const eng = LEO.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
    const rPartial = LEO.createThreeLeoLayer({ Group: class {} }, { add() {} }, eng);
    let dispCount = 0;
    const T = {
      DynamicDrawUsage: 35048,
      OctahedronGeometry: class { dispose() { dispCount++; } },
      MeshBasicMaterial: class { dispose() {} },
      InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setColorAt() {} setMatrixAt() {} dispose() {} },
      Object3D: class { constructor() { this.position = { copy() {} }; this.scale = { setScalar() {} }; this.matrix = {}; } updateMatrix() {} },
      Color: class {},
      Vector3: class { set() {} },
      BufferGeometry: class { setFromPoints() { this.attributes = { position: { setXYZ() {}, needsUpdate: false } }; return this; } dispose() {} },
      LineBasicMaterial: class { dispose() {} },
      Line: class {},
      Group: class { constructor() { this.children = []; this.userData = {}; } add(o) { this.children.push(o); } },
    };
    const layer = LEO.createThreeLeoLayer(T, { add() {}, remove() {} }, eng);
    layer.dispose();
    layer.dispose();
    const afterDisp = layer.update(Date.now());
    f407a = rPartial === null && dispCount === 1 && layer.group.userData.__disposed === true && afterDisp === null;
  } catch (e) { f407a = false; }
  check('F407a_starlink_partial_three_idempotent_dispose', f407a, '71-starlink guards partial THREE, idempotent dispose with __disposed, and post-dispose update');

  // F407b: extreme unixMs (1e308) does not produce NaN in computeSunVectorEci or propagate()
  let f407b = false;
  try {
    const sun = LEO.computeSunVectorEci(1e308);
    const eng = LEO.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
    const s = eng.propagate(1e308);
    const t0 = eng.getSatelliteTelemetry(0);
    f407b = Number.isFinite(new Date(s.unixMs).getTime()) && Number.isFinite(sun.x) && Number.isFinite(sun.y) && Number.isFinite(sun.z) && Number.isFinite(s.solarElevationDeg) && Number.isFinite(t0.elevationDeg) && Number.isFinite(t0.azimuthDeg) && Number.isFinite(t0.slantRangeKm);
  } catch (e) { f407b = false; }
  check('F407b_starlink_extreme_unixMs_no_nan', f407b, '71-starlink clamps extreme unixMs preventing NaN orbital propagation');

  // F407c: extreme observer altitude (1e308 / -1e7) clamped in geodeticToEcefAndBasis & setObserver
  let f407c = false;
  try {
    const e1 = LEO.geodeticToEcefAndBasis(31.8, 34.6, 1e308);
    const e2 = LEO.geodeticToEcefAndBasis(31.8, 34.6, -1e7);
    const eng = LEO.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
    eng.setObserver(31.8, 34.6, 1e308);
    const s = eng.propagate(Date.UTC(2026, 10, 25, 4, 0, 0));
    f407c = Number.isFinite(e1.x) && Math.abs(e1.x) < 1e8 && e2.x > 0 && Number.isFinite(eng.buffers.slantRangeM[0]) && eng.buffers.slantRangeM[0] < 1e8;
  } catch (e) { f407c = false; }
  check('F407c_starlink_observer_alt_clamp', f407c, '71-starlink clamps observer altitude [-10km, 1000km] preventing ECEF overflow');

  // === F408: 75-gfold-precision-landing.js ===
  const p75 = path.join(ROOT, 'integration', 'world', 'adapters', '75-gfold-precision-landing.js');
  delete require.cache[require.resolve(p75)];
  const GF = require(p75);

  // F408a: createThreeGfoldLayer guards partial THREE, idempotent dispose + __disposed + post-dispose updateLandingStep
  let f408a = false;
  try {
    const rPartial = GF.createThreeGfoldLayer({ Group: class {} }, { add() {} });
    let dispCount = 0;
    const T = {
      DoubleSide: 2,
      Group: class { constructor() { this.children = []; this.userData = {}; } add(o) { this.children.push(o); } },
      ConeGeometry: class { rotateX() {} translate() {} dispose() { dispCount++; } },
      RingGeometry: class { rotateX() {} dispose() {} },
      MeshBasicMaterial: class { dispose() {} },
      Mesh: class { constructor() { this.position = { set() {} }; } },
      BufferGeometry: class { setAttribute(k, v) { this._a = v; } getAttribute() { return this._a; } dispose() {} },
      BufferAttribute: class { setXYZ() {} },
      LineBasicMaterial: class { dispose() {} },
      Line: class {},
    };
    const layer = GF.createThreeGfoldLayer(T, { add() {}, remove() {} });
    layer.dispose();
    layer.dispose();
    const afterDisp = layer.updateLandingStep(1, 0.1);
    f408a = rPartial === null && dispCount === 1 && layer.group.userData.__disposed === true && afterDisp === null;
  } catch (e) { f408a = false; }
  check('F408a_gfold_partial_three_idempotent_dispose', f408a, '75-gfold guards partial THREE, idempotent dispose with __disposed, and post-dispose update');

  // F408b: huge p0/v0 (1e308) does not overflow solveGfoldConvexGuidance into NaN/Infinity
  let f408b = false;
  try {
    const res = GF.solveGfoldConvexGuidance([1e308, -1e308, 1e308], [1e200, 0, 0], [0, 0, 6], [0, 0, 0], 14, { N: 10 });
    f408b = Number.isFinite(res.touchdownErrM) && Number.isFinite(res.touchdownVelErrMps) && Number.isFinite(res.totalDeltaVMps) && Number.isFinite(res.minConeMarginM);
  } catch (e) { f408b = false; }
  check('F408b_gfold_extreme_vec3_no_overflow', f408b, '75-gfold clamps extreme input vec3 preventing Infinity/NaN trajectories');

  // F408c: evaluatePadState returns defensive pad copy & rebuildTrajectories normalizes invalid padKey
  let f408c = false;
  try {
    const st1 = GF.evaluatePadState('ashdod_port_barge', 0);
    st1.pad.id = 'HACKED';
    const st2 = GF.evaluatePadState('ashdod_port_barge', 0);
    const T = {
      DoubleSide: 2,
      Group: class { constructor() { this.children = []; this.userData = {}; } add(o) { this.children.push(o); } },
      ConeGeometry: class { rotateX() {} translate() {} dispose() {} },
      RingGeometry: class { rotateX() {} dispose() {} },
      MeshBasicMaterial: class { dispose() {} },
      Mesh: class { constructor() { this.position = { set() {} }; } },
      BufferGeometry: class { setAttribute(k, v) { this._a = v; } getAttribute() { return this._a; } dispose() {} },
      BufferAttribute: class { setXYZ() {} },
      LineBasicMaterial: class { dispose() {} },
      Line: class {},
    };
    const layer = GF.createThreeGfoldLayer(T, { add() {}, remove() {} });
    const b = layer.rebuildTrajectories(null, 10);
    layer.dispose();
    f408c = st2.pad.id === 'ashdod_port_barge' && b && b.padId === 'ashdod_port_barge';
  } catch (e) { f408c = false; }
  check('F408c_gfold_defensive_pad_and_normalize_key', f408c, '75-gfold returns defensive pad copy and normalizes bad padKey');

  // === F409: 81-lido-railing-itm-fix.js ===
  const p81 = path.join(ROOT, 'integration', 'world', 'adapters', '81-lido-railing-itm-fix.js');
  const s81 = fs.readFileSync(p81, 'utf8');

  // F409a: init() tolerates null-proto node name and throwing placeFn
  let f409a = false;
  try {
    let reg = null;
    const ctx = { window: { YZW: { register: p => { reg = p; } } }, console, Object, String, WeakMap, RegExp };
    ctx.window.window = ctx.window;
    vm.runInNewContext(s81, ctx);
    const world = {
      lidoRailing: {},
      placeITM: () => { throw new Error('place boom'); },
      scene: { traverse: fn => { fn({ name: Object.create(null) }); fn({ name: 'lido-railing' }); } },
    };
    reg.init(world);
    reg.dispose(world);
    f409a = true;
  } catch (e) { f409a = false; }
  check('F409a_lidofix_nullproto_name_and_throwing_place', f409a, '81-lido-railing-itm-fix guards null-proto node name and throwing placeITM');

  // F409b: double-load registration idempotent & exposes safe update()
  let f409b = false;
  try {
    let regCount = 0, lastReg = null;
    const ctx = { window: { YZW: { register: p => { regCount++; lastReg = p; } } }, console, Object, String, WeakMap, RegExp };
    vm.runInNewContext(s81, ctx);
    vm.runInNewContext(s81, ctx);
    f409b = regCount === 1 && lastReg && typeof lastReg.update === 'function';
  } catch (e) { f409b = false; }
  check('F409b_lidofix_idempotent_register_and_update', f409b, '81-lido-railing-itm-fix avoids double registration and exposes update()');

  // F409c: patchLidoRailingAndGovernor & dispose() tolerate frozen lidoRailing/seaLodGovernor
  let f409c = false;
  try {
    delete require.cache[require.resolve(p81)];
    const LF = require(p81);
    const frozenWorld = {
      lidoRailing: Object.freeze({ itmE: 1, itmN: 2, elevationM: 3 }),
      seaLodGovernor: Object.freeze({ SCENE_DRAW_CALL_BUDGET: 80 }),
    };
    const b = LF.patchLidoRailingAndGovernor(frozenWorld);
    LF.ADAPTER_SPEC.init(frozenWorld);
    LF.ADAPTER_SPEC.dispose(frozenWorld);
    f409c = b === LF.UNIFIED_STUDIO_BUDGETS;
  } catch (e) { f409c = false; }
  check('F409c_lidofix_frozen_registry_guard', f409c, '81-lido-railing-itm-fix tolerates frozen lidoRailing and seaLodGovernor objects');

  // === F410: 12-phys2-core-fixes.js ===
  const p12 = path.join(ROOT, 'integration', 'world', 'adapters', '12-phys2-core-fixes.js');
  delete require.cache[require.resolve(p12)];
  const P12 = require(p12);

  // F410a: normalizeWallSegments skips null/NaN polygon vertices without throwing
  let f410a = false;
  try {
    const segs = P12.normalizeWallSegments([
      { polygon: [null, { x: 0, z: 0 }, { x: NaN, z: 5 }, [10, 0], [10, 10]] },
    ]);
    f410a = Array.isArray(segs) && segs.every(s => Number.isFinite(s.ax) && Number.isFinite(s.az) && Number.isFinite(s.bx) && Number.isFinite(s.bz));
  } catch (e) { f410a = false; }
  check('F410a_phys2_normalizeWallSegments_null_nan_verts', f410a, '12-phys2 normalizeWallSegments skips null/NaN polygon vertices safely');

  // F410b: stepVehicleSubstep60Hz guards null vehicle/input, zero massKg/wheelbaseM/brakeRampTauS, missing suspension
  let f410b = false;
  try {
    const rNull = P12.stepVehicleSubstep60Hz(null, null, null);
    const vBad = { x: 0, y: 0, z: 0, yaw: 0, speedMps: 10, brakeHoldTimeS: 0, distanceTraveledM: 0, fixedTicks: 0, maxPenetrationM: 0, params: { massKg: 0, wheelbaseM: 0, trackWidthM: 0, brakeRampTauS: 0, maxSpeedKmh: 0 } };
    const rBad = P12.stepVehicleSubstep60Hz(vBad, { brake: 1, steer: 0.5 }, []);
    f410b = !!(rNull && rBad && Number.isFinite(rBad.speedMps) && Number.isFinite(rBad.x) && Number.isFinite(rBad.yaw) && Number.isFinite(rBad.pitchRad));
  } catch (e) { f410b = false; }
  check('F410b_phys2_stepVehicleSubstep_bad_params_and_null', f410b, '12-phys2 stepVehicleSubstep60Hz guards null vehicle/input and zero/missing params');

  // F410c: createHostDescriptor().init(null) returns null cleanly without throwing & guards throwing hostApi.emit
  let f410c = false;
  try {
    const desc = P12.createHostDescriptor();
    const rNull = desc.init(null, null);
    const w = {};
    const h = desc.init(w, { emit: () => { throw new Error('emit boom'); } });
    desc.dispose();
    f410c = rNull === null && !!h && !w.phys2;
  } catch (e) { f410c = false; }
  check('F410c_phys2_hostDescriptor_null_world_and_throwing_emit', f410c, '12-phys2 createHostDescriptor handles null world and throwing hostApi.emit');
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
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, leo: !!window.TwinStarlinkLeoShell, gf: !!window.TwinGfoldPrecisionLanding, phys2: !!window.ESHPhys2CoreFixes }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh93_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.leo && diag.gf && diag.phys2, JSON.stringify({ errs, diag }));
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
  const res = { round: 93, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R93 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
