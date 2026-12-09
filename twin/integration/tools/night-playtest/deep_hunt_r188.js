#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R188 (F787-F790):
 *  - F787: twin/integration/world/adapters/lab/77-givat-yona-graffiti-wall.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), PlaneGeometry/Material throw + clean retry
 *  - F788: twin/integration/world/adapters/lab/78-street-gate.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
 *  - F789: twin/integration/world/adapters/lab/79-jonah-plaque.js — throwing YZW.register guard, throwing T.Group caught in init, mid-build throw disposes all created GPU resources (0 leaks) + clean retry
 *  - F790: twin/integration/world/adapters/lab/84-haerez-bins.js — throwing YZW.register guard, throwing T.Group caught in init, mid-build throw disposes all created GPU resources (0 leaks) + clean retry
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
  const s77 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/77-givat-yona-graffiti-wall.js'), 'utf8');
  const s78 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/78-street-gate.js'), 'utf8');
  const s79 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/79-jonah-plaque.js'), 'utf8');
  const s84 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/84-haerez-bins.js'), 'utf8');

  // --- F787: 77-givat-yona-graffiti-wall.js ---
  try {
    new Function('YZW', 'window', 'THREE', s77)({ register() { throw new Error('boom:reg77'); } }, {}, makeTHREE([]));
    record('F787a_graffiti77_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F787a_graffiti77_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    T.BoxGeometry = function () { throw new Error('boom:box77'); };
    new Function('YZW', 'window', 'THREE', s77)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F787b_graffiti77_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F787b_graffiti77_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigMat = T.MeshStandardMaterial;
    let matN = 0;
    let failMat = true;
    T.MeshStandardMaterial = function (...a) { if (failMat && ++matN === 3) throw new Error('boom:mat3_77'); return new OrigMat(...a); };
    new Function('YZW', 'window', 'THREE', s77)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failMat = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F787c_graffiti77_path_mat_throw_and_retry', created.length >= 9 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F787c_graffiti77_path_mat_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F788: 78-street-gate.js ---
  try {
    new Function('YZW', 'window', 'THREE', s78)({ register() { throw new Error('boom:reg78'); } }, {}, makeTHREE([]));
    record('F788a_gate78_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F788a_gate78_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 2) throw new Error('boom:box2_78'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s78)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F788b_gate78_midbuild_throw_no_leak', created.length >= 3 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F788b_gate78_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM) throw new Error('boom:IM78'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s78)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F788c_gate78_im_throw_and_retry_clean', created.length >= 10 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F788c_gate78_im_throw_and_retry_clean', false, 'threw: ' + e.message);
  }

  // --- F789: 79-jonah-plaque.js ---
  try {
    new Function('YZW', 'window', 'THREE', s79)({ register() { throw new Error('boom:reg79'); } }, {}, makeTHREE([]));
    record('F789a_plaque79_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F789a_plaque79_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const T = makeTHREE([]);
    const scene = new T.Group();
    T.Group = function () { throw new Error('boom:grp79'); };
    new Function('YZW', 'window', 'THREE', s79)({ register(d) { def = d; } }, {}, T);
    def.init({ scene });
    record('F789b_plaque79_throwing_group_caught', true, 'survived T.Group throw');
  } catch (e) {
    record('F789b_plaque79_throwing_group_caught', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigMat = T.MeshStandardMaterial;
    let matN = 0;
    let failMat = true;
    T.MeshStandardMaterial = function (...a) { if (failMat && ++matN === 2) throw new Error('boom:mat2_79'); return new OrigMat(...a); };
    new Function('YZW', 'window', 'THREE', s79)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failMat = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F789c_plaque79_midbuild_throw_and_retry', created.length >= 6 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F789c_plaque79_midbuild_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F790: 84-haerez-bins.js ---
  try {
    new Function('YZW', 'window', 'THREE', s84)({ register() { throw new Error('boom:reg84'); } }, {}, makeTHREE([]));
    record('F790a_bins84_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F790a_bins84_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const T = makeTHREE([]);
    const scene = new T.Group();
    T.Group = function () { throw new Error('boom:grp84'); };
    new Function('YZW', 'window', 'THREE', s84)({ register(d) { def = d; } }, {}, T);
    def.init({ scene });
    record('F790b_bins84_throwing_group_caught', true, 'survived T.Group throw');
  } catch (e) {
    record('F790b_bins84_throwing_group_caught', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigCyl = T.CylinderGeometry;
    let failCyl = true;
    T.CylinderGeometry = function (...a) { if (failCyl) throw new Error('boom:cyl84'); return new OrigCyl(...a); };
    new Function('YZW', 'window', 'THREE', s84)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failCyl = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F790c_bins84_midbuild_throw_and_retry', created.length >= 11 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F790c_bins84_midbuild_throw_and_retry', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh188_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R188 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R188_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
