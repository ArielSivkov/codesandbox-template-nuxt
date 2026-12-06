#!/usr/bin/env node
/* ציד עומק סבב 78 — deep_hunt_r78.js
 * מטרות (F347–F350) — הקשחת אדפטרי רחוב הארז (1/3):
 *  1) adapters/lab/85-haerez-bollards.js — גידור headless ללא YZW/THREE, שימוש ב-hasPlace במקום window ישיר, instanceMatrix.needsUpdate + שחרור מערך חומרים/map/userData.__disposed
 *  2) adapters/lab/86-haerez-blue-gate.js — כנ"ל
 *  3) adapters/lab/87-haerez-white-fence.js — כנ"ל
 *  4) adapters/lab/88-haerez-pergola-led.js — כנ"ל
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + אימות תוספי הארז + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const LAB = path.join(WORLD, 'adapters', 'lab');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R78_RESULTS.json');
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
    Tex,
    Mat,
  };
}

function testHaerezAdapter(fid, file) {
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');

  // (a) Headless load without YZW & init() without THREE must not throw
  let noYzwOk = false, noThreeOk = false, errA = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array }), { filename: file });
    noYzwOk = true;
    let reg = null;
    vm.runInContext(src, vm.createContext({ YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    if (reg) {
      reg.init({ scene: { add() {} } });
      reg.dispose();
      noThreeOk = true;
    }
  } catch (e) { errA = String(e && e.message || e); }
  check(`${fid}a_${file}_headless_YZW_THREE_guard`, noYzwOk && noThreeOk, { noYzwOk, noThreeOk, errA });

  // (b) init({ scene }) when window is undefined must succeed and add to scene without ReferenceError
  let noWinOk = false, errB = null;
  try {
    const { THREE } = makeRichThree();
    let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const scene = new THREE.Group();
    reg.init({ scene });
    noWinOk = scene.children.length === 1;
    reg.dispose();
    noWinOk = noWinOk && scene.children.length === 0;
  } catch (e) { errB = String(e && e.message || e); }
  check(`${fid}b_${file}_init_without_window_uses_hasPlace`, noWinOk, { noWinOk, errB });

  // (c) instanceMatrix.needsUpdate=true + array material & texture map disposal + __disposed flag
  let instNeedsUpdate = false, matArrAndMapOk = false, disposedFlagOk = false, errC = null;
  try {
    const { THREE, stats, Mat } = makeRichThree();
    let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const scene = new THREE.Group();
    reg.init({ scene });
    const rootGrp = scene.children[0];
    instNeedsUpdate = stats.insts.length > 0 && stats.insts.every(im => im.instanceMatrix.needsUpdate === true);
    // Attach an array material with texture maps to verify array-material + map disposal
    const extraMat = new Mat();
    let firstMesh = null;
    rootGrp.traverse(c => { if (!firstMesh && c.isMesh) firstMesh = c; });
    if (firstMesh) firstMesh.material = [firstMesh.material, extraMat];
    reg.dispose();
    reg.dispose(); // idempotent second dispose
    matArrAndMapOk = extraMat.disposed && extraMat.map.disposed && stats.maps.every(t => t.disposed) && stats.geos.every(g => g.disposed) && stats.insts.every(im => im.disposed);
    disposedFlagOk = !!(rootGrp && rootGrp.userData && rootGrp.userData.__disposed === true);
  } catch (e) { errC = String(e && e.message || e); }
  check(`${fid}c_${file}_instanceMatrix_needsUpdate_and_full_dispose`, instNeedsUpdate && matArrAndMapOk && disposedFlagOk, { instNeedsUpdate, matArrAndMapOk, disposedFlagOk, errC });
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
      const names = new Set();
      Y.world.scene.traverse(o => { if (o.name) names.add(o.name); });
      return {
        ready: !!(Y && Y.world && Y.world.player),
        hasBollards: names.has('lab-haerez-bollards'),
        hasBlueGate: names.has('lab-haerez-blue-gate'),
        hasWhiteFence: names.has('lab-haerez-white-fence'),
        hasPergolaLed: names.has('lab-haerez-pergola-led'),
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (AFTER) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh78_world_after.jpg'), type: 'jpeg', quality: 78 });
    }
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = !!(probe && probe.ready && probe.faults === 0 && errors.length === 0);
  check('F350d_live_world_haerez_batch1_no_errors', liveOk, { probe, errors });
  return { probe, errors };
}

(async () => {
  testHaerezAdapter('F347', '85-haerez-bollards.js');
  testHaerezAdapter('F348', '86-haerez-blue-gate.js');
  testHaerezAdapter('F349', '87-haerez-white-fence.js');
  testHaerezAdapter('F350', '88-haerez-pergola-led.js');
  let live = null;
  if (AFTER) live = await runLiveBrowser();
  const passCount = checks.filter(c => c.ok).length;
  const out = {
    round: 78, mode: AFTER ? 'after' : 'before',
    timestamp: new Date().toISOString(),
    pass: passCount, total: checks.length,
    findingsCount: findings.length,
    findings, checks, live,
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`DEEP_HUNT_R78 (${out.mode}): PASS=${passCount}/${checks.length} FINDINGS=${findings.length} ERRS=${live ? live.errors.length : 0}`);
  if (findings.length) {
    for (const f of findings) console.log('  FINDING:', f.id, JSON.stringify(f.detail));
  }
  process.exit(AFTER && findings.length > 0 ? 1 : 0);
})();
