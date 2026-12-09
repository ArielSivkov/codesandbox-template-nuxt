#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R189 (F791-F794):
 *  - F791: twin/integration/world/adapters/lab/85-haerez-bollards.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
 *  - F792: twin/integration/world/adapters/lab/86-haerez-blue-gate.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), CylinderGeometry throw + clean retry
 *  - F793: twin/integration/world/adapters/lab/87-haerez-white-fence.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
 *  - F794: twin/integration/world/adapters/lab/88-haerez-pergola-led.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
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
  const s85 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/85-haerez-bollards.js'), 'utf8');
  const s86 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/86-haerez-blue-gate.js'), 'utf8');
  const s87 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/87-haerez-white-fence.js'), 'utf8');
  const s88 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/88-haerez-pergola-led.js'), 'utf8');

  // --- F791: 85-haerez-bollards.js ---
  try {
    new Function('YZW', 'window', 'THREE', s85)({ register() { throw new Error('boom:reg85'); } }, {}, makeTHREE([]));
    record('F791a_bollards85_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F791a_bollards85_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigCyl = T.CylinderGeometry;
    let cylN = 0;
    T.CylinderGeometry = function (...a) { if (++cylN === 2) throw new Error('boom:cyl2_85'); return new OrigCyl(...a); };
    new Function('YZW', 'window', 'THREE', s85)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F791b_bollards85_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F791b_bollards85_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM2_85'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s85)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F791c_bollards85_im_throw_and_retry_clean', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F791c_bollards85_im_throw_and_retry_clean', false, 'threw: ' + e.message);
  }

  // --- F792: 86-haerez-blue-gate.js ---
  try {
    new Function('YZW', 'window', 'THREE', s86)({ register() { throw new Error('boom:reg86'); } }, {}, makeTHREE([]));
    record('F792a_bluegate86_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F792a_bluegate86_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 3) throw new Error('boom:box3_86'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s86)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F792b_bluegate86_midbuild_throw_no_leak', created.length >= 4 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F792b_bluegate86_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigCyl = T.CylinderGeometry;
    let failCyl = true;
    T.CylinderGeometry = function (...a) { if (failCyl) throw new Error('boom:cyl86'); return new OrigCyl(...a); };
    new Function('YZW', 'window', 'THREE', s86)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failCyl = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F792c_bluegate86_cyl_throw_and_retry_clean', created.length >= 11 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F792c_bluegate86_cyl_throw_and_retry_clean', false, 'threw: ' + e.message);
  }

  // --- F793: 87-haerez-white-fence.js ---
  try {
    new Function('YZW', 'window', 'THREE', s87)({ register() { throw new Error('boom:reg87'); } }, {}, makeTHREE([]));
    record('F793a_fence87_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F793a_fence87_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 3) throw new Error('boom:box3_87'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s87)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F793b_fence87_midbuild_throw_no_leak', created.length >= 4 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F793b_fence87_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM2_87'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s87)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F793c_fence87_im_throw_and_retry_clean', created.length >= 12 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F793c_fence87_im_throw_and_retry_clean', false, 'threw: ' + e.message);
  }

  // --- F794: 88-haerez-pergola-led.js ---
  try {
    new Function('YZW', 'window', 'THREE', s88)({ register() { throw new Error('boom:reg88'); } }, {}, makeTHREE([]));
    record('F794a_pergola88_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F794a_pergola88_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 3) throw new Error('boom:box3_88'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s88)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F794b_pergola88_midbuild_throw_no_leak', created.length >= 4 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F794b_pergola88_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 3) throw new Error('boom:IM3_88'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s88)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F794c_pergola88_im_throw_and_retry_clean', created.length >= 11 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F794c_pergola88_im_throw_and_retry_clean', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh189_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R189 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R189_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
