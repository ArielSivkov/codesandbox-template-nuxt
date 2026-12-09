#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R187 (F783-F786):
 *  - F783: twin/integration/world/adapters/lab/71-givat-yona-pergola.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
 *  - F784: twin/integration/world/adapters/lab/72-givat-yona-water-towers.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), Mesh throw + clean retry
 *  - F785: twin/integration/world/adapters/lab/75-promenade-bollards.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
 *  - F786: twin/integration/world/adapters/lab/76-givat-yona-benches.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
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
  const s71 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/71-givat-yona-pergola.js'), 'utf8');
  const s72 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/72-givat-yona-water-towers.js'), 'utf8');
  const s75 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/75-promenade-bollards.js'), 'utf8');
  const s76 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/76-givat-yona-benches.js'), 'utf8');

  // --- F783: 71-givat-yona-pergola.js ---
  try {
    new Function('YZW', 'window', 'THREE', s71)({ register() { throw new Error('boom:reg71'); } }, {}, makeTHREE([]));
    record('F783a_pergola71_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F783a_pergola71_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 3) throw new Error('boom:box3'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s71)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F783b_pergola71_midbuild_throw_no_leak', created.length >= 4 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F783b_pergola71_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM) throw new Error('boom:IM71'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s71)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F783c_pergola71_im_throw_and_retry_clean', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F783c_pergola71_im_throw_and_retry_clean', false, 'threw: ' + e.message);
  }

  // --- F784: 72-givat-yona-water-towers.js ---
  try {
    new Function('YZW', 'window', 'THREE', s72)({ register() { throw new Error('boom:reg72'); } }, {}, makeTHREE([]));
    record('F784a_towers72_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F784a_towers72_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigCyl = T.CylinderGeometry;
    let cylN = 0;
    T.CylinderGeometry = function (...a) { if (++cylN === 2) throw new Error('boom:cyl2'); return new OrigCyl(...a); };
    new Function('YZW', 'window', 'THREE', s72)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F784b_towers72_midbuild_throw_no_leak', created.length >= 3 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F784b_towers72_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigMesh = T.Mesh;
    let failM = true;
    T.Mesh = function (...a) { if (failM) throw new Error('boom:mesh72'); return new OrigMesh(...a); };
    new Function('YZW', 'window', 'THREE', s72)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F784c_towers72_mesh_throw_and_retry_clean', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F784c_towers72_mesh_throw_and_retry_clean', false, 'threw: ' + e.message);
  }

  // --- F785: 75-promenade-bollards.js ---
  try {
    new Function('YZW', 'window', 'THREE', s75)({ register() { throw new Error('boom:reg75'); } }, {}, makeTHREE([]));
    record('F785a_bollards75_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F785a_bollards75_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigCyl = T.CylinderGeometry;
    let cylN = 0;
    T.CylinderGeometry = function (...a) { if (++cylN === 2) throw new Error('boom:cyl2'); return new OrigCyl(...a); };
    new Function('YZW', 'window', 'THREE', s75)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F785b_bollards75_midbuild_throw_no_leak', created.length >= 1 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F785b_bollards75_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM75'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s75)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F785c_bollards75_im_throw_and_retry_clean', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F785c_bollards75_im_throw_and_retry_clean', false, 'threw: ' + e.message);
  }

  // --- F786: 76-givat-yona-benches.js ---
  try {
    new Function('YZW', 'window', 'THREE', s76)({ register() { throw new Error('boom:reg76'); } }, {}, makeTHREE([]));
    record('F786a_benches76_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F786a_benches76_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 3) throw new Error('boom:box3'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s76)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F786b_benches76_midbuild_throw_no_leak', created.length >= 4 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F786b_benches76_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM76'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s76)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F786c_benches76_im_throw_and_retry_clean', created.length >= 10 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F786c_benches76_im_throw_and_retry_clean', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh187_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R187 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R187_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
