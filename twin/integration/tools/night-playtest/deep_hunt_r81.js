#!/usr/bin/env node
/* ציד עומק סבב 81 — deep_hunt_r81.js
 * מטרות (F359–F362) — הקשחת אדפטרי גבעת יונה והלידו (4 קבצים):
 *  1) adapters/lab/72-givat-yona-water-towers.js — שחרור mat.map ב-free(), גידור typeof dispose === 'function', וסימון userData.__disposed
 *  2) adapters/lab/75-promenade-bollards.js — instanceMatrix.needsUpdate ל-2 InstancedMesh, שחרור mat.map + typeof dispose, וסימון __disposed
 *  3) adapters/lab/76-givat-yona-benches.js — instanceMatrix.needsUpdate ל-4 InstancedMesh, שחרור mat.map + typeof dispose, וסימון __disposed
 *  4) adapters/lab/78-street-gate.js — instanceMatrix.needsUpdate ל-bars, שחרור mat.map + typeof dispose, וסימון __disposed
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
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R81_RESULTS.json');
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

function testLab7x(fid, file, expectedInstCount) {
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');

  // (a) If InstancedMesh expected: instanceMatrix.needsUpdate === true; else: free() releases mat.map on single & array materials
  if (expectedInstCount > 0) {
    let nuOk = false, errA = null;
    try {
      const { THREE, stats } = makeRichThree(); let reg = null;
      vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
      const sc = new THREE.Group(); reg.init({ scene: sc });
      nuOk = stats.insts.length === expectedInstCount && stats.insts.every(im => im.instanceMatrix.needsUpdate === true);
      reg.dispose();
    } catch (e) { errA = String(e && e.message || e); }
    check(`${fid}a_${file}_instanceMatrix_needsUpdate`, nuOk, { nuOk, errA });
  } else {
    let mapsOk = false, errA = null;
    try {
      const { THREE, stats, Mat } = makeRichThree(); let reg = null;
      vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
      const sc = new THREE.Group(); reg.init({ scene: sc });
      const root = sc.children[0]; const ex = new Mat(); let fm = null;
      root.traverse(c => { if (!fm && c.isMesh) fm = c; });
      if (fm) fm.material = [fm.material, ex];
      reg.dispose();
      mapsOk = ex.disposed && ex.map.disposed && stats.maps.every(t => t.disposed) && stats.geos.every(g => g.disposed);
    } catch (e) { errA = String(e && e.message || e); }
    check(`${fid}a_${file}_free_releases_mat_maps`, mapsOk, { mapsOk, errA });
  }

  // (b) free() releases mat.map AND guards missing .dispose() methods without throwing
  let safeOk = false, errB = null;
  try {
    const { THREE, stats } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    sc.children[0].add(new THREE.Mesh({}, { map: {} }));
    reg.dispose();
    safeOk = sc.children.length === 0 && stats.maps.every(t => t.disposed);
  } catch (e) { errB = String(e && e.message || e); }
  check(`${fid}b_${file}_free_safe_dispose_and_maps`, safeOk, { safeOk, errB });

  // (c) dispose() marks root.userData.__disposed = true and survives missing userData
  let flagOk = false, errC = null;
  try {
    const { THREE } = makeRichThree(); let reg = null;
    vm.runInContext(src, vm.createContext({ THREE, window: {}, YZW: { register(r) { reg = r; } }, console, Math, Number, Object, Array }), { filename: file });
    const sc = new THREE.Group(); reg.init({ scene: sc });
    const root = sc.children[0]; delete root.userData;
    reg.dispose(); reg.dispose();
    flagOk = !!(root.userData && root.userData.__disposed === true);
  } catch (e) { errC = String(e && e.message || e); }
  check(`${fid}c_${file}_marks_disposed_flag`, flagOk, { flagOk, errC });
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
      await page.screenshot({ path: path.join(SHOTS, 'dh81_world_after.jpg'), type: 'jpeg', quality: 78 });
    }
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = !!(probe && probe.ready && probe.faults === 0 && errors.length === 0);
  check('F362d_live_world_lab7x_no_errors', liveOk, { probe, errors });
  return { probe, errors };
}

(async () => {
  testLab7x('F359', '72-givat-yona-water-towers.js', 0);
  testLab7x('F360', '75-promenade-bollards.js', 2);
  testLab7x('F361', '76-givat-yona-benches.js', 4);
  testLab7x('F362', '78-street-gate.js', 1);
  let live = null;
  if (AFTER) live = await runLiveBrowser();
  const passCount = checks.filter(c => c.ok).length;
  const out = {
    round: 81, mode: AFTER ? 'after' : 'before',
    timestamp: new Date().toISOString(),
    pass: passCount, total: checks.length,
    findingsCount: findings.length,
    findings, checks, live,
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`DEEP_HUNT_R81 (${out.mode}): PASS=${passCount}/${checks.length} FINDINGS=${findings.length} ERRS=${live ? live.errors.length : 0}`);
  if (findings.length) {
    for (const f of findings) console.log('  FINDING:', f.id, JSON.stringify(f.detail));
  }
  process.exit(AFTER && findings.length > 0 ? 1 : 0);
})();
