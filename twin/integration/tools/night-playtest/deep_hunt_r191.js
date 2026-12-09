#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R191 (F799-F802):
 *  - F799: twin/integration/world/adapters/lab/94-haerez-mailboxes.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
 *  - F800: twin/integration/world/adapters/lab/95-haerez-curb-paint.js — throwing YZW.register guard, mid-build throw disposes geo + cloned geo + materials (0 leaks), InstancedMesh throw + clean retry
 *  - F801: twin/integration/world/adapters/lab/96-haerez-bike-rack.js — throwing YZW.register guard, mid-build throw disposes mat + cloned mat + geometries (0 leaks), InstancedMesh throw + clean retry
 *  - F802: twin/integration/world/adapters/lab/97-haerez-tree-guards.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), InstancedMesh throw + clean retry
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
  const s94 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/94-haerez-mailboxes.js'), 'utf8');
  const s95 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/95-haerez-curb-paint.js'), 'utf8');
  const s96 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/96-haerez-bike-rack.js'), 'utf8');
  const s97 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/97-haerez-tree-guards.js'), 'utf8');

  // --- F799: 94-haerez-mailboxes.js ---
  try {
    new Function('YZW', 'window', 'THREE', s94)({ register() { throw new Error('boom:reg94'); } }, {}, makeTHREE([]));
    record('F799a_mailboxes94_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F799a_mailboxes94_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 2) throw new Error('boom:box2_94'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s94)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F799b_mailboxes94_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F799b_mailboxes94_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM2_94'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s94)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F799c_mailboxes94_im_throw_and_retry', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F799c_mailboxes94_im_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F800: 95-haerez-curb-paint.js ---
  try {
    new Function('YZW', 'window', 'THREE', s95)({ register() { throw new Error('boom:reg95'); } }, {}, makeTHREE([]));
    record('F800a_curb95_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F800a_curb95_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigMat = T.MeshStandardMaterial;
    let matN = 0;
    T.MeshStandardMaterial = function (...a) { if (++matN === 2) throw new Error('boom:mat2_95'); return new OrigMat(...a); };
    new Function('YZW', 'window', 'THREE', s95)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F800b_curb95_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F800b_curb95_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM2_95'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s95)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F800c_curb95_im_throw_and_retry', created.length >= 6 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F800c_curb95_im_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F801: 96-haerez-bike-rack.js ---
  try {
    new Function('YZW', 'window', 'THREE', s96)({ register() { throw new Error('boom:reg96'); } }, {}, makeTHREE([]));
    record('F801a_bikerack96_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F801a_bikerack96_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 2) throw new Error('boom:box2_96'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s96)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F801b_bikerack96_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F801b_bikerack96_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM2_96'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s96)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F801c_bikerack96_im_throw_and_retry', created.length >= 6 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F801c_bikerack96_im_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F802: 97-haerez-tree-guards.js ---
  try {
    new Function('YZW', 'window', 'THREE', s97)({ register() { throw new Error('boom:reg97'); } }, {}, makeTHREE([]));
    record('F802a_treeguards97_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F802a_treeguards97_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 2) throw new Error('boom:box2_97'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s97)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F802b_treeguards97_midbuild_throw_no_leak', created.length >= 2 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F802b_treeguards97_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let imN = 0;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM && ++imN === 2) throw new Error('boom:IM2_97'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s97)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F802c_treeguards97_im_throw_and_retry', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F802c_treeguards97_im_throw_and_retry', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh191_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R191 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R191_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
