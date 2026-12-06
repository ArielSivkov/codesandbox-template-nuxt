#!/usr/bin/env node
/* ציד עומק סבב 82 — deep_hunt_r82.js
 * מטרות (F363–F366) — השלמת אדפטרי המעבדה + פרוטוקול __disposed ב-69-place-itm + ariel-car-v3:
 *  1) adapters/lab/80-home-playground.js — שחרור mat.map + isInstancedMesh.dispose, גידור typeof dispose === 'function', וסימון userData.__disposed
 *  2) adapters/lab/81-lido-railing.js — instanceMatrix.needsUpdate ל-posts, שחרור mat.map + typeof dispose, וסימון __disposed
 *  3) adapters/lab/69-place-itm.js — דחיית עצם שכבר שוחרר (__disposed) ב-YZW_placeITM, הסרה נקייה מתור Q בלי הוספה לסצנה, וניקוי מתור G
 *  4) lab/ariel-car-v3/57-ariel-car-v3.js — גידור YZW.register + init(null), גידור signedVolume(NaN)/flipWinding(null), וגידור material חסר .color ב-build/mergeByMaterial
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
const CARV3 = path.join(WORLD, 'lab', 'ariel-car-v3', '57-ariel-car-v3.js');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R82_RESULTS.json');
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

function testPlayground() {
  const file = '80-home-playground.js';
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');

  // F363a: free() releases mat.map on single/array materials & calls instancedMesh.dispose()
  let aOk = false, errA = null;
  try {
    const { THREE, stats, Mat } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    const root = sc.children[0];
    const exMat = new Mat();
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), exMat, 1);
    root.add(im);
    reg.dispose();
    aOk = im.disposed && exMat.disposed && exMat.map.disposed && stats.maps.every(t => t.disposed);
  } catch (e) { errA = String(e && e.message || e); }
  check('F363a_80-home-playground.js_free_maps_and_instancedMesh', aOk, { aOk, errA });

  // F363b: free() guards missing .dispose() methods
  let bOk = false, errB = null;
  try {
    const { THREE } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    sc.children[0].add(new THREE.Mesh({}, { map: {} }));
    reg.dispose();
    bOk = sc.children.length === 0;
  } catch (e) { errB = String(e && e.message || e); }
  check('F363b_80-home-playground.js_free_safe_dispose', bOk, { bOk, errB });

  // F363c: marks root.userData.__disposed = true
  let cOk = false, errC = null;
  try {
    const { THREE } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    const root = sc.children[0]; delete root.userData;
    reg.dispose(); reg.dispose();
    cOk = !!(root.userData && root.userData.__disposed === true);
  } catch (e) { errC = String(e && e.message || e); }
  check('F363c_80-home-playground.js_marks_disposed_flag', cOk, { cOk, errC });
}

function testLidoRailing() {
  const file = '81-lido-railing.js';
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');

  let aOk = false, errA = null;
  try {
    const { THREE, stats } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    aOk = stats.insts.length === 1 && stats.insts[0].instanceMatrix.needsUpdate === true;
    reg.dispose();
  } catch (e) { errA = String(e && e.message || e); }
  check('F364a_81-lido-railing.js_instanceMatrix_needsUpdate', aOk, { aOk, errA });

  let bOk = false, errB = null;
  try {
    const { THREE, stats } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    sc.children[0].add(new THREE.Mesh({}, { map: {} }));
    reg.dispose();
    bOk = sc.children.length === 0 && stats.maps.every(t => t.disposed);
  } catch (e) { errB = String(e && e.message || e); }
  check('F364b_81-lido-railing.js_free_safe_dispose_and_maps', bOk, { bOk, errB });

  let cOk = false, errC = null;
  try {
    const { THREE } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    const root = sc.children[0]; delete root.userData;
    reg.dispose(); reg.dispose();
    cOk = !!(root.userData && root.userData.__disposed === true);
  } catch (e) { errC = String(e && e.message || e); }
  check('F364c_81-lido-railing.js_marks_disposed_flag', cOk, { cOk, errC });
}

function testPlaceItmDisposedProtocol() {
  const file = '69-place-itm.js';
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');

  let aOk = false, bOk = false, cOk = false, err = null;
  try {
    let reg = null;
    const added = [];
    let tileHasHgt = false;
    let hCalls = 0;
    const tiles = new Map();
    const win = {
      W27: {
        OX: 160000, OY: 630000,
        tiles,
        toScene: (e, n) => ({ x: e - 160000, z: 630000 - n }),
        H: () => { hCalls++; return 15; },
      },
    };
    const ctx = vm.createContext({
      window: win,
      ITM: { itmToSample: (E, N) => ({ E: E - 1507.82, N: N - 757.76 }) },
      YZW: { register(r) { reg = r; } },
      Math, Number, console, Array, Object, Map,
    });
    vm.runInContext(src, ctx);

    // (a) Already-disposed object passed to YZW_placeITM must NOT be added or queued
    const alreadyDead = { userData: { __disposed: true }, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
    // (b) Object queued before init(), then disposed before update() must NOT be added to scene (no zombie mesh)
    const queuedThenDead = { userData: {}, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
    win.YZW_placeITM(alreadyDead, 166000, 635000);
    win.YZW_placeITM(queuedThenDead, 166100, 635100);
    queuedThenDead.userData.__disposed = true;

    reg.init({ scene: { add(o) { o.parent = {}; added.push(o); } } });
    reg.update();
    aOk = !added.includes(alreadyDead);
    bOk = !added.includes(queuedThenDead);

    // (c) Placed live object waiting in G for tileReady, then marked __disposed must NOT have position.y overwritten
    const placedThenDead = { userData: {}, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
    win.YZW_placeITM(placedThenDead, 166200, 635200);
    placedThenDead.position.y = 99; // sentinel
    placedThenDead.userData.__disposed = true;
    const s = { E: 166200 - 1507.82, N: 635200 - 757.76 };
    tiles.set(Math.floor(s.E / 1000) + '_' + Math.floor(s.N / 1000), { hgt: new Float32Array(4) });
    const hBefore = hCalls;
    reg.update();
    cOk = placedThenDead.position.y === 99 && hCalls === hBefore;
  } catch (e) { err = String(e && e.message || e); }
  check('F365a_69-place-itm.js_rejects_already_disposed_obj', aOk, { aOk, err });
  check('F365b_69-place-itm.js_drops_disposed_obj_from_Q_without_scene_add', bOk, { bOk, err });
  check('F365c_69-place-itm.js_drops_disposed_obj_from_G_ground_queue', cOk, { cOk, err });
}

function testArielCarV3() {
  const src = fs.readFileSync(CARV3, 'utf8');

  // F366a: headless load with YZW={} (no register) must not throw, and init(null) returns cleanly without throwing
  let aOk = false, errA = null;
  try {
    const ctx1 = vm.createContext({ THREE: {}, YZW: {}, console, Math, Number, Object, Array, Float32Array, Map, Set, globalThis: {} });
    ctx1.globalThis = ctx1;
    vm.runInContext(src, ctx1, { filename: '57-ariel-car-v3.js' });
    let reg = null;
    const ctx2 = vm.createContext({ THREE: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array, Float32Array, Map, Set, globalThis: {} });
    ctx2.globalThis = ctx2;
    vm.runInContext(src, ctx2, { filename: '57-ariel-car-v3.js' });
    if (reg) {
      reg.init(null);
      reg.dispose();
      aOk = true;
    }
  } catch (e) { errA = String(e && e.message || e); }
  check('F366a_ariel-car-v3_safe_YZW_register_and_init_null', aOk, { aOk, errA });

  // F366b: signedVolume guards NaN vertices (returns 0 instead of NaN) and flipWinding guards null/missing attributes
  let bOk = false, errB = null;
  try {
    let reg = null;
    const ctx = vm.createContext({ THREE: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array, Float32Array, Map, Set, globalThis: {} });
    ctx.globalThis = ctx;
    vm.runInContext(src, ctx, { filename: '57-ariel-car-v3.js' });
    const sv = ctx.ESHArielCar57 && ctx.ESHArielCar57.signedVolume;
    const badGeo = { attributes: { position: { array: new Float32Array([0, 0, 0, NaN, 1, 0, 0, 1, 1]) } } };
    const v = sv ? sv(badGeo) : NaN;
    const flipGuard = /function flipWinding\(g\)\s*\{\s*if\s*\(!g\s*\|\|\s*!g\.attributes\s*\|\|\s*!g\.attributes\.position/.test(src);
    bOk = Number.isFinite(v) && v === 0 && flipGuard;
  } catch (e) { errB = String(e && e.message || e); }
  check('F366b_ariel-car-v3_signedVolume_finite_and_flipWinding_guard', bOk, { bOk, errB });

  // F366c: build/mergeByMaterial guards missing geometry / array material / missing color.getHexString
  const tail = src.slice(src.indexOf('function mergeByMaterial'));
  const matGuard = /o\.geometry\s*&&/.test(tail) && /m\s*&&\s*m\.color\s*&&\s*typeof m\.color\.getHexString/.test(tail) && /if\s*\(!root\)\s*return\s*\[\]/.test(tail);
  check('F366c_ariel-car-v3_merge_and_build_material_color_guards', matGuard, { matGuard });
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
        hasPlaceItm: typeof window.YZW_placeITM === 'function',
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (AFTER) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh82_world_after.jpg'), type: 'jpeg', quality: 78 });
    }
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = !!(probe && probe.ready && probe.hasPlaceItm && probe.faults === 0 && errors.length === 0);
  check('F366d_live_world_r82_no_errors', liveOk, { probe, errors });
  return { probe, errors };
}

(async () => {
  testPlayground();
  testLidoRailing();
  testPlaceItmDisposedProtocol();
  testArielCarV3();
  let live = null;
  if (AFTER) live = await runLiveBrowser();
  const passCount = checks.filter(c => c.ok).length;
  const out = {
    round: 82, mode: AFTER ? 'after' : 'before',
    timestamp: new Date().toISOString(),
    pass: passCount, total: checks.length,
    findingsCount: findings.length,
    findings, checks, live,
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`DEEP_HUNT_R82 (${out.mode}): PASS=${passCount}/${checks.length} FINDINGS=${findings.length} ERRS=${live ? live.errors.length : 0}`);
  if (findings.length) {
    for (const f of findings) console.log('  FINDING:', f.id, JSON.stringify(f.detail));
  }
  process.exit(AFTER && findings.length > 0 ? 1 : 0);
})();
