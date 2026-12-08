'use strict';
/**
 * Deep Hunt Round 160 (l029):
 *  F675: adapters/79-starlink-mesh-resilience.js — frozen root, isolated dispose() across 5 GPU resources, GPU cleanup when parentGroup.add throws
 *  F676: adapters/80-spacex-a27-world-orchestrator.js — frozen root & throwing YZW.register, Symbol-safe escHtml, init cleans up GPU layers on scene.add throw & survives frozen globalThis
 *  F677: adapters/81-lido-railing-itm-fix.js — per-property isolation in patchLidoRailingAndGovernor & dispose() when one property is read-only
 *  F678: adapters/lab/82-haerez-construction.js — throwing YZW.register, isolated freeAll() across throwing remove/dispose/frozen group, init() cleans GPU when placement throws
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R160_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function mkThree(onDisp, throwFirst) {
  let firstThrown = false;
  const dispFn = () => {
    onDisp();
    if (throwFirst && !firstThrown) { firstThrown = true; throw new Error('first disp boom'); }
  };
  return {
    Group: class {
      constructor() { this.children = []; this.userData = {}; this.position = { set() {} }; this.rotation = { y: 0 }; this.parent = { remove() { if (throwFirst) throw new Error('rm boom'); } }; }
      add(...xs) { this.children.push(...xs); }
      traverse(fn) { fn(this); for (const c of this.children) { if (c && typeof c.traverse === 'function') c.traverse(fn); else fn(c); } }
    },
    Object3D: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} },
    Matrix4: class { makeTranslation() { return this; } },
    Color: class { constructor() {} setHex() { return this; } },
    BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() { dispFn(); } },
    BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; this.needsUpdate = false; } },
    OctahedronGeometry: class { dispose() { dispFn(); } },
    BoxGeometry: class { translate() { return this; } dispose() { dispFn(); } },
    SphereGeometry: class { translate() { return this; } dispose() { dispFn(); } },
    MeshBasicMaterial: class { dispose() { dispFn(); } },
    MeshStandardMaterial: class { dispose() { dispFn(); } },
    LineBasicMaterial: class { dispose() { dispFn(); } },
    Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } },
    LineSegments: class { constructor(g, m) { this.geometry = g; this.material = m; } },
    InstancedMesh: class { constructor(g, m, c) { this.isInstancedMesh = true; this.geometry = g; this.material = m; this.count = c; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() { dispFn(); } },
  };
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runLive() {
  if (PHASE !== 'after') return;
  let chromium;
  try { ({ chromium } = findPW()); } catch (_) {
    check('LIVE_world_clean', false, 'playwright missing');
    return;
  }
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh160_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F675: adapters/79-starlink-mesh-resilience.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/79-starlink-mesh-resilience.js'), 'utf8');
    const m = { exports: {} };
    vm.runInNewContext(src, { module: m, exports: m.exports, Float32Array, Float64Array, Set, Map, Math, Number, String, Object, Array });
    const api = m.exports;
    let aOk = false, bOk = false, cOk = false;

    aOk = /!Object\.isFrozen\(root\)/.test(src);
    check('F675a_mesh_resilience_guards_frozen_root', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const layer = api.createThreeMeshResilienceLayer(mkThree(() => { disp++; }, true), { add() {}, remove() {} }, {});
      layer.dispose();
      bOk = disp >= 5;
    } catch (_) {}
    check('F675b_mesh_resilience_dispose_isolates_all_5_resources', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const r = api.createThreeMeshResilienceLayer(mkThree(() => { disp++; }, false), { add() { throw new Error('add boom'); }, remove() {} }, {});
      cOk = r === null && disp >= 5;
    } catch (_) {}
    check('F675c_mesh_resilience_disposes_gpu_when_parentGroup_add_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F676: adapters/80-spacex-a27-world-orchestrator.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/80-spacex-a27-world-orchestrator.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const root = Object.freeze({ YZW: { register() { throw new Error('reg boom'); } } });
      vm.runInNewContext(src, { globalThis: root, Math, Number, String, Object, Array });
      aOk = /!Object\.isFrozen\(root\)/.test(src);
    } catch (_) {}
    check('F676a_orchestrator_survives_frozen_root_and_throwing_register', aOk, `aOk=${aOk}`);

    try {
      let layerDisposed = false;
      const T = mkThree(() => {}, false);
      const fakeGlobal = Object.freeze({
        THREE: T,
        TwinStarlinkMeshResilience: {
          createThreeMeshResilienceLayer() { return { dispose() { layerDisposed = true; } }; }
        }
      });
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, globalThis: fakeGlobal, Math, Number, String, Object, Array });
      m.exports.ADAPTER_SPEC.init({ scene: { add() { throw new Error('add boom'); }, remove() {} } }, { on() { throw new Error('on boom'); } });
      bOk = layerDisposed;
    } catch (_) {}
    check('F676b_orchestrator_init_cleans_layers_on_scene_add_throw_and_frozen_global', bOk, `bOk=${bOk}`);

    cOk = /function escHtml\(v\)\s*\{\s*if\s*\(\s*typeof v === ['"]symbol['"]/.test(src);
    check('F676c_orchestrator_escHtml_guards_symbol_input', cOk, `cOk=${cOk}`);
  }

  // ---- F677: adapters/81-lido-railing-itm-fix.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/81-lido-railing-itm-fix.js'), 'utf8');
    const m = { exports: {} };
    vm.runInNewContext(src, { module: m, exports: m.exports, WeakMap, Math, Number, String, Object, Array });
    const api = m.exports;
    let aOk = false, bOk = false, cOk = false;

    try {
      const lido = { itmN: 10, elevationM: 1 };
      Object.defineProperty(lido, 'itmE', { value: 999, writable: false, configurable: false, enumerable: true });
      api.patchLidoRailingAndGovernor({ lidoRailing: lido });
      aOk = lido.itmN === 635150.0 && lido.elevationM === 3.1;
    } catch (_) {}
    check('F677a_lido_fix_patch_isolates_readonly_itmE_and_writes_rest', aOk, `aOk=${aOk}`);

    try {
      const lido = { itmN: 10, elevationM: 1 };
      Object.defineProperty(lido, 'itmE', { value: 999, writable: false, configurable: false, enumerable: true });
      const world = { lidoRailing: lido };
      api.ADAPTER_SPEC.init(world);
      const patched = lido.itmN === 635150.0 && lido.elevationM === 3.1;
      api.ADAPTER_SPEC.dispose(world);
      bOk = patched && lido.itmN === 10 && lido.elevationM === 1;
    } catch (_) {}
    check('F677b_lido_fix_dispose_isolates_readonly_itmE_and_restores_rest', bOk, `bOk=${bOk}`);

    cOk = (src.match(/try\s*\{\s*lido\.(itmE|itmN|elevationM)\s*=/g) || []).length >= 6;
    check('F677c_lido_fix_has_per_property_try_guards', cOk, `cOk=${cOk}`);
  }

  // ---- F678: adapters/lab/82-haerez-construction.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/lab/82-haerez-construction.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      vm.runInNewContext(src, { YZW: { register() { throw new Error('reg boom'); } }, Set, Math, Number, String, Object, Array });
      aOk = true;
    } catch (_) {}
    check('F678a_haerez_construction_survives_throwing_YZW_register', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const defs = [];
      const T = mkThree(() => { disp++; }, true);
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: T, Set, Math, Number, String, Object, Array });
      defs[0].init({ scene: { add() {} } });
      defs[0].dispose();
      bOk = disp >= 10; // many geometries + 4 materials + 2 instanced meshes disposed despite first throw!
    } catch (_) {}
    check('F678b_haerez_construction_freeAll_isolates_throwing_remove_and_dispose', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const defs = [];
      let adds = 0;
      const T = mkThree(() => { disp++; }, false);
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: T, Set, Math, Number, String, Object, Array });
      defs[0].init({ scene: { add() { adds++; if (adds === 2) throw new Error('second add boom'); } } });
      cOk = disp >= 10;
    } catch (_) {}
    check('F678c_haerez_construction_init_cleans_gpu_when_placement_throws', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 160, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R160 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
