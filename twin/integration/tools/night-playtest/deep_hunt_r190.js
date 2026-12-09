#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R190 (F795-F798):
 *  - F795: twin/integration/world/adapters/lab/89-haerez-planters.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), SphereGeometry throw + clean retry
 *  - F796: twin/integration/world/adapters/lab/92-haerez-gate-pillars.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
 *  - F797: twin/integration/world/adapters/lab/93-haerez-electric-cabinet.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), Mesh throw + clean retry
 *  - F798: twin/integration/world/adapters/lab/93-iriya-scan-cloud.js — throwing YZW.register guard, throwing THREE.Group caught in init, mid-build Points/PointsMaterial throw disposes geo & mat (0 leaks)
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD_DIR = path.join(TWIN, 'integration/world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const { makeTHREE } = require(path.join(TWIN, 'integration/tools/lab-fake-three.js'));

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok: !!ok, detail: String(detail || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${detail || ''}`);
}

async function runTests() {
  const s89 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/89-haerez-planters.js'), 'utf8');
  const s92 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/92-haerez-gate-pillars.js'), 'utf8');
  const s93e = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/93-haerez-electric-cabinet.js'), 'utf8');
  const s93i = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/93-iriya-scan-cloud.js'), 'utf8');

  // --- F795: 89-haerez-planters.js ---
  try {
    new Function('YZW', 'window', 'THREE', s89)({ register() { throw new Error('boom:reg89'); } }, {}, makeTHREE([]));
    record('F795a_planters89_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F795a_planters89_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 2) throw new Error('boom:box2_89'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s89)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F795b_planters89_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F795b_planters89_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigSph = T.SphereGeometry;
    let failSph = true;
    T.SphereGeometry = function (...a) { if (failSph) throw new Error('boom:sph89'); return new OrigSph(...a); };
    new Function('YZW', 'window', 'THREE', s89)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failSph = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F795c_planters89_sphere_throw_and_retry', created.length >= 10 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F795c_planters89_sphere_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F796: 92-haerez-gate-pillars.js ---
  try {
    new Function('YZW', 'window', 'THREE', s92)({ register() { throw new Error('boom:reg92'); } }, {}, makeTHREE([]));
    record('F796a_pillars92_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F796a_pillars92_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 2) throw new Error('boom:box2_92'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s92)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F796b_pillars92_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F796b_pillars92_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM2_92'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s92)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F796c_pillars92_im_throw_and_retry', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F796c_pillars92_im_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F797: 93-haerez-electric-cabinet.js ---
  try {
    new Function('YZW', 'window', 'THREE', s93e)({ register() { throw new Error('boom:reg93e'); } }, {}, makeTHREE([]));
    record('F797a_cabinet93_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F797a_cabinet93_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 2) throw new Error('boom:box2_93e'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s93e)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F797b_cabinet93_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F797b_cabinet93_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigMesh = T.Mesh;
    let mN = 0;
    let failM = true;
    T.Mesh = function (...a) { if (failM && ++mN === 2) throw new Error('boom:mesh2_93e'); return new OrigMesh(...a); };
    new Function('YZW', 'window', 'THREE', s93e)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F797c_cabinet93_mesh_throw_and_retry', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F797c_cabinet93_mesh_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F798: 93-iriya-scan-cloud.js ---
  try {
    new Function('YZW', 'window', 'THREE', s93i)({ register() { throw new Error('boom:reg93i'); } }, {}, makeTHREE([]));
    record('F798a_iriya93_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F798a_iriya93_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const T = makeTHREE([]);
    const scene = new T.Group();
    T.Group = function () { throw new Error('boom:grp93i'); };
    new Function('YZW', 'window', 'THREE', s93i)({ register(d) { def = d; } }, {}, T);
    def.init({ scene });
    record('F798b_iriya93_throwing_group_caught', true, 'survived THREE.Group throw');
  } catch (e) {
    record('F798b_iriya93_throwing_group_caught', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    T.BufferGeometry = function () {
      const o = { disposed: false, setAttribute() {}, computeBoundingSphere() {}, dispose() { this.disposed = true; } };
      created.push({ kind: 'BufferGeometry', obj: o });
      return o;
    };
    T.BufferAttribute = function (a, itemSize) { this.array = a; this.itemSize = itemSize; };
    T.PointsMaterial = function () {
      const o = { disposed: false, dispose() { this.disposed = true; } };
      created.push({ kind: 'PointsMaterial', obj: o });
      return o;
    };
    T.Points = function () { throw new Error('boom:points93i'); };
    const xyzB64 = Buffer.from(new Uint8Array(12)).toString('base64');
    const rgbB64 = Buffer.from(new Uint8Array(6)).toString('base64');
    const win = {
      atob: s => Buffer.from(s, 'base64').toString('binary'),
      fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ n: 2, E0: 165802.21, N0: 633399.9, xyz: xyzB64, rgb: rgbB64 }) })
    };
    new Function('YZW', 'window', 'THREE', 'console', s93i)({ register(d) { def = d; } }, win, T, { warn() {} });
    def.init({ scene: new T.Group() });
    await new Promise(r => setTimeout(r, 40));
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F798c_iriya93_points_throw_disposes_geo_and_mat', created.length === 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F798c_iriya93_points_throw_disposes_geo_and_mat', false, 'threw: ' + e.message);
  }
}

async function runLiveCheck() {
  if (MODE !== 'after') return;
  const { chromium } = require('C:/27Devs/spectra-graph-core/frontend/node_modules/playwright');
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD_DIR, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(fp).toLowerCase();
    const ct = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gz': 'application/octet-stream' }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': ct });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const faults = [];
    page.on('pageerror', e => faults.push('pageerror:' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') {
        const t = m.text();
        if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) faults.push('console:' + t);
      }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(SHOTS, 'dh190_world_after.jpg'), type: 'jpeg', quality: 75 });
    record('LIVE_world_clean', faults.length === 0, JSON.stringify({ faults: faults.length, list: faults.slice(0, 3) }));
  } finally {
    await browser.close();
    srv.close();
  }
}

(async () => {
  await runTests();
  await runLiveCheck();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== DEEP HUNT R190 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R190_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
