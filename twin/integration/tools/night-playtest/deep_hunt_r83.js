#!/usr/bin/env node
/* ציד עומק סבב 83 — deep_hunt_r83.js (ציון דרך 1,000+ בדיקות יחידה!)
 * מטרות (F367–F370):
 *  1) adapters/lab/84-haerez-bins.js — גידור typeof window !== 'undefined', instanceMatrix.needsUpdate, שחרור mat.map וסימון __disposed (תוך שימור תאימות F165)
 *  2) adapters/lab/98-haerez-water-meters.js — instanceMatrix.needsUpdate, שחרור mat.map וסימון __disposed
 *  3) lab/ariel-car-v2/57-ariel-car-v2.js — גידור init() בלי רכב/traverse, גידור THREE.DataTexture ב-plateTex/rimTex, וגידור update/dispose
 *  4) lab/ariel-car-g4/57-ariel-car-g4.js — גידור THREE.DataTexture ב-plateTex/rimTex, גידור Array.isArray(hostCarRef.children) ב-update, וגידור dispose
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const LAB = path.join(WORLD, 'adapters', 'lab');
const CARV2 = path.join(WORLD, 'lab', 'ariel-car-v2', '57-ariel-car-v2.js');
const CARG4 = path.join(WORLD, 'lab', 'ariel-car-g4', '57-ariel-car-g4.js');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R83_RESULTS.json');
const AFTER = process.argv.includes('--after');

const findings = [];
const checks = [];
function addFinding(id, msg, detail) { findings.push({ id, msg, detail }); }
function check(name, cond, detail) {
  checks.push({ name, ok: !!cond, detail });
  if (!cond) addFinding(name, name, detail);
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) {
    try { return require(p); } catch (e) { /* try next */ }
  }
  throw new Error('playwright not found');
}

function makeRichThree() {
  const stats = { geos: [], mats: [], maps: [], insts: [] };
  class Obj {
    constructor() {
      this.children = []; this.parent = null; this.userData = {};
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
      this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
      this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
    }
    add(...xs) { for (const x of xs) if (x) { x.parent = this; this.children.push(x); } return this; }
    remove(x) { const i = this.children.indexOf(x); if (i >= 0) { this.children.splice(i, 1); x.parent = null; } return this; }
    traverse(fn) { fn(this); for (const c of this.children.slice()) if (c.traverse) c.traverse(fn); }
  }
  class Geo {
    constructor() { this.disposed = false; stats.geos.push(this); }
    translate() { return this; }
    rotateZ() { return this; }
    scale() { return this; }
    clone() { return new Geo(); }
    dispose() { this.disposed = true; }
  }
  class Tex {
    constructor() { this.disposed = false; stats.maps.push(this); }
    dispose() { this.disposed = true; }
  }
  class Mat {
    constructor() { this.disposed = false; this.map = new Tex(); stats.mats.push(this); }
    clone() { return new Mat(); }
    dispose() { this.disposed = true; }
  }
  class Mesh extends Obj {
    constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; }
  }
  class InstancedMesh extends Mesh {
    constructor(g, m, n) {
      super(g, m);
      this.isInstancedMesh = true;
      this.count = n;
      this.instanceMatrix = { needsUpdate: false };
      this.disposed = false;
      stats.insts.push(this);
    }
    setMatrixAt() {}
    dispose() { this.disposed = true; }
  }
  class Matrix4 {
    makeTranslation() { return this; }
    makeRotationX() { return this; }
    multiply() { return this; }
    makeScale() { return this; }
    setPosition() { return this; }
  }
  return {
    THREE: {
      Group: Obj, Mesh, InstancedMesh, Matrix4,
      BoxGeometry: Geo, CylinderGeometry: Geo, SphereGeometry: Geo, PlaneGeometry: Geo,
      MeshStandardMaterial: Mat, MeshBasicMaterial: Mat,
    },
    stats,
    Mat,
  };
}

function testHaerezBins() {
  const file = '84-haerez-bins.js';
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');

  // F367a: init({ scene }) when window is undefined must not throw ReferenceError
  let aOk = false, errA = null;
  try {
    const { THREE } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    aOk = sc.children.length === 1;
    reg.dispose();
    aOk = aOk && sc.children.length === 0;
  } catch (e) { errA = String(e && e.message || e); }
  check('F367a_84-haerez-bins.js_init_without_window_safe', aOk, { aOk, errA });

  // F367b: all 3 InstancedMesh mark instanceMatrix.needsUpdate = true
  let bOk = false, errB = null;
  try {
    const { THREE, stats } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    bOk = stats.insts.length === 3 && stats.insts.every(im => im.instanceMatrix.needsUpdate === true);
    reg.dispose();
  } catch (e) { errB = String(e && e.message || e); }
  check('F367b_84-haerez-bins.js_instanceMatrix_needsUpdate', bOk, { bOk, errB });

  // F367c: dispose releases mat.map & marks userData.__disposed = true
  let cOk = false, errC = null;
  try {
    const { THREE, stats } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    const root = sc.children[0]; delete root.userData;
    reg.dispose(); reg.dispose();
    cOk = stats.maps.every(t => t.disposed) && !!(root.userData && root.userData.__disposed === true);
  } catch (e) { errC = String(e && e.message || e); }
  check('F367c_84-haerez-bins.js_dispose_maps_and_flag', cOk, { cOk, errC });
}

function testHaerezWaterMeters() {
  const file = '98-haerez-water-meters.js';
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');

  let aOk = false, errA = null;
  try {
    const { THREE, stats } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    aOk = stats.insts.length === 1 && stats.insts[0].instanceMatrix.needsUpdate === true;
    reg.dispose();
  } catch (e) { errA = String(e && e.message || e); }
  check('F368a_98-haerez-water-meters.js_instanceMatrix_needsUpdate', aOk, { aOk, errA });

  let bOk = false, errB = null;
  try {
    const { THREE, stats } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    reg.dispose();
    bOk = stats.maps.every(t => t.disposed) && stats.geos.every(g => g.disposed);
  } catch (e) { errB = String(e && e.message || e); }
  check('F368b_98-haerez-water-meters.js_dispose_maps', bOk, { bOk, errB });

  let cOk = false, errC = null;
  try {
    const { THREE } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    const root = sc.children[0]; delete root.userData;
    reg.dispose(); reg.dispose();
    cOk = !!(root.userData && root.userData.__disposed === true);
  } catch (e) { errC = String(e && e.message || e); }
  check('F368c_98-haerez-water-meters.js_marks_disposed_flag', cOk, { cOk, errC });
}

function testArielCarV2() {
  const src = fs.readFileSync(CARV2, 'utf8');

  // F369a: init({ scene: emptyScene }) and init({ scene: {} }) return cleanly without throwing
  let aOk = false, errA = null;
  try {
    let reg = null;
    vm.runInContext(src, vm.createContext({ THREE: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array, Uint8Array, Float32Array, Set }), { filename: '57-ariel-car-v2.js' });
    reg.init({ scene: {} });
    reg.init({ scene: { traverse() {} } });
    reg.dispose();
    aOk = true;
  } catch (e) { errA = String(e && e.message || e); }
  check('F369a_ariel-car-v2_init_missing_car_or_traverse_safe', aOk, { aOk, errA });

  // F369b: plateTex() & rimTex() guard missing THREE.DataTexture
  const pBlk = src.slice(src.indexOf('function plateTex'), src.indexOf('function build'));
  const dtGuard = (pBlk.match(/typeof THREE\.DataTexture\s*===\s*'function'/g) || []).length >= 2;
  check('F369b_ariel-car-v2_plate_and_rim_DataTexture_guard', dtGuard, { dtGuard });

  // F369c: update() guards Array.isArray(S.car.children) & dispose() guards null entries in S.hidden
  const tail = src.slice(src.indexOf('update()'));
  const updDispOk = /Array\.isArray\(S\.car\.children\)/.test(tail) && /for\s*\(const c of S\.hidden\)\s*if\s*\(c\)/.test(tail);
  check('F369c_ariel-car-v2_update_and_dispose_null_guards', updDispOk, { updDispOk });
}

function testArielCarG4() {
  const src = fs.readFileSync(CARG4, 'utf8');

  // F370a: plateTex() & rimTex() guard missing THREE.DataTexture cleanly (returns null instead of throwing)
  let aOk = false, errA = null;
  try {
    const mod = { exports: {} };
    vm.runInContext(src, vm.createContext({ THREE: {}, module: mod, exports: mod.exports, console, Math, Number, Object, Array, Uint8Array, Float32Array, Set }), { filename: '57-ariel-car-g4.js' });
    const p = mod.exports.plateTex();
    const r = mod.exports.rimTex();
    aOk = p === null && r === null;
  } catch (e) { errA = String(e && e.message || e); }
  check('F370a_ariel-car-g4_plate_and_rim_DataTexture_guard', aOk, { aOk, errA });

  // F370b: adapter.update() guards non-array hostCarRef.children without throwing
  let bOk = false, errB = null;
  try {
    const mod = { exports: {} };
    vm.runInContext(src, vm.createContext({ THREE: {}, module: mod, exports: mod.exports, console, Math, Number, Object, Array, Uint8Array, Float32Array, Set }), { filename: '57-ariel-car-g4.js' });
    mod.exports.adapter.init({ S: { car: { children: null } } });
    mod.exports.adapter.dispose();
    bOk = true;
  } catch (e) { errB = String(e && e.message || e); }
  check('F370b_ariel-car-g4_update_non_array_car_children_guard', bOk, { bOk, errB });

  // F370c: adapter.dispose() guards hostCarRef.remove/add and typeof dispose === 'function'
  const dispBlk = src.slice(src.indexOf('dispose() {'));
  const dispOk = /typeof hostCarRef\.remove\s*===\s*'function'/.test(dispBlk) &&
    /typeof hostCarRef\.add\s*===\s*'function'/.test(dispBlk) &&
    /typeof o\.geometry\.dispose\s*===\s*'function'/.test(dispBlk);
  check('F370c_ariel-car-g4_dispose_method_guards', dispOk, { dispOk });
}

function startStaticServer(rootDir) {
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gz': 'application/gzip', '.bin': 'application/octet-stream',
  };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(u);
      if (rel === '/') rel = '/integration/world/index.html';
      const fp = path.resolve(rootDir, '.' + rel);
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function runLiveBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await startStaticServer(ROOT);
  const url = `http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  let probe = null;
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errors.push('console.error: ' + m.text());
      }
    });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene), { timeout: 35000 });
    await page.waitForTimeout(1500);
    probe = await page.evaluate(() => {
      const Y = window.YZW;
      return {
        ready: !!(Y && Y.world && Y.world.player),
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (AFTER) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh83_world_after.jpg'), type: 'jpeg', quality: 78 });
    }
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = !!(probe && probe.ready && probe.faults === 0 && errors.length === 0);
  check('F370d_live_world_r83_milestone_1000_no_errors', liveOk, { probe, errors });
  return { probe, errors };
}

(async () => {
  testHaerezBins();
  testHaerezWaterMeters();
  testArielCarV2();
  testArielCarG4();
  let live = null;
  if (AFTER) live = await runLiveBrowser();
  const passCount = checks.filter(c => c.ok).length;
  const out = {
    round: 83, mode: AFTER ? 'after' : 'before',
    timestamp: new Date().toISOString(),
    pass: passCount, total: checks.length,
    findingsCount: findings.length,
    findings, checks, live,
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`DEEP_HUNT_R83 (${out.mode}): PASS=${passCount}/${checks.length} FINDINGS=${findings.length} ERRS=${live ? live.errors.length : 0}`);
  if (findings.length) {
    for (const f of findings) console.log('  FINDING:', f.id, JSON.stringify(f.detail));
  }
  process.exit(AFTER && findings.length > 0 ? 1 : 0);
})();
