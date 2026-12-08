'use strict';
/**
 * Deep Hunt Round 161 (l029):
 *  F679: adapters/lab/83-sean-orbital-datacenter.js — frozen root & throwing YZW.register, isolated dispose() across 5 GPU resources, GPU cleanup when scene.add throws
 *  F680: adapters/lab/93-chess-station.js — throwing YZW.register, isolated teardown() across throwing ui.destroy/remove/dispose, init() cleans GPU on placement throw & frozen window
 *  F681: twin/tools/studio-release-gate.js — auditUnifiedAdaptersAndIpSafety survives unreadable dirs/files without unhandled throw & caps scanForStep recursion depth
 *  F682: twin/tools/wire_adapters_into_index.mjs — wireHtmlString ignores commented-out adapter/coalescer script tags (no injection inside HTML comments!) & handles cache-busted ?v= URLs
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R161_RESULTS.json');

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
      constructor() { this.children = []; this.userData = {}; this.position = { x: 0, y: 0, z: 0, set() {} }; this.rotation = { y: 0 }; this.parent = { remove() { if (throwFirst) throw new Error('rm boom'); } }; }
      add(...xs) { this.children.push(...xs); }
      traverse(fn) { fn(this); for (const c of this.children) { if (c && typeof c.traverse === 'function') c.traverse(fn); else fn(c); } }
    },
    Object3D: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} },
    Matrix4: class { makeTranslation() { return this; } compose() { return this; } },
    Vector3: class { set() { return this; } },
    Quaternion: class {},
    Color: class { setHex() { return this; } },
    BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() { dispFn(); } },
    BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; } },
    BoxGeometry: class { dispose() { dispFn(); } },
    CylinderGeometry: class { dispose() { dispFn(); } },
    MeshStandardMaterial: class { dispose() { dispFn(); } },
    LineBasicMaterial: class { dispose() { dispFn(); } },
    LineSegments: class { constructor(g, m) { this.geometry = g; this.material = m; } },
    InstancedMesh: class { constructor(g, m, c) { this.isMesh = true; this.isInstancedMesh = true; this.geometry = g; this.material = m; this.count = c; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() { dispFn(); } },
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
    await page.screenshot({ path: path.join(SHOTS, 'dh161_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F679: adapters/lab/83-sean-orbital-datacenter.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/lab/83-sean-orbital-datacenter.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const root = Object.freeze({ YZW: { register() { throw new Error('reg boom'); } } });
      vm.runInNewContext(src, { self: root, globalThis: root, Float32Array, Math, Number, String, Object, Array });
      aOk = /!Object\.isFrozen\(root\)/.test(src);
    } catch (_) {}
    check('F679a_sean_orbital_survives_frozen_root_and_throwing_register', aOk, `aOk=${aOk}`);

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Float32Array, Math, Number, String, Object, Array });
      let disp = 0;
      const layer = m.exports.createOrbitalDataCenterLayer(mkThree(() => { disp++; }, true), { add() {}, remove() { throw new Error('rm boom'); } }, { stationCount: 4 });
      layer.dispose();
      bOk = disp >= 5;
    } catch (_) {}
    check('F679b_sean_orbital_dispose_isolates_all_5_resources', bOk, `bOk=${bOk}`);

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Float32Array, Math, Number, String, Object, Array });
      let disp = 0;
      const r = m.exports.createOrbitalDataCenterLayer(mkThree(() => { disp++; }, false), { add() { throw new Error('add boom'); }, remove() {} }, { stationCount: 4 });
      cOk = r === null && disp >= 5;
    } catch (_) {}
    check('F679c_sean_orbital_disposes_gpu_when_scene_add_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F680: adapters/lab/93-chess-station.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/lab/93-chess-station.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      vm.runInNewContext(src, { YZW: { register() { throw new Error('reg boom'); } }, Math, Number, String, Object, Array });
      aOk = true;
    } catch (_) {}
    check('F680a_chess_station_survives_throwing_YZW_register', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const defs = [];
      const T = mkThree(() => { disp++; }, true);
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: T, window: {}, Math, Number, String, Object, Array });
      defs[0].init({ scene: { add() {} } });
      defs[0].dispose();
      bOk = disp >= 9; // 3 geometries + 3 materials + 3 instancedMeshes disposed despite first throw!
    } catch (_) {}
    check('F680b_chess_station_teardown_isolates_throwing_remove_and_dispose', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const defs = [];
      const T = mkThree(() => { disp++; }, false);
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: T, window: Object.freeze({}), Math, Number, String, Object, Array });
      defs[0].init({ scene: { add() { throw new Error('add boom'); } } });
      cOk = disp >= 9;
    } catch (_) {}
    check('F680c_chess_station_init_cleans_gpu_when_placement_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F681: twin/tools/studio-release-gate.js ----
  {
    const gatePath = path.join(TWIN, 'tools', 'studio-release-gate.js');
    const src = fs.readFileSync(gatePath, 'utf8');
    const gate = require(gatePath);
    let aOk = false, bOk = false, cOk = false;

    aOk = /function scanForStep\(dir,\s*depth\s*=\s*0\)/.test(src) && /depth\s*>\s*20/.test(src);
    check('F681a_release_gate_caps_scanForStep_depth', aOk, `aOk=${aOk}`);

    try {
      // Simulate throwing fs.readdirSync inside auditUnifiedAdaptersAndIpSafety via patched fs
      const origReaddir = fs.readdirSync;
      fs.readdirSync = () => { throw new Error('EACCES mock'); };
      try {
        const res = gate.auditUnifiedAdaptersAndIpSafety(TWIN);
        bOk = res && res.ok === false && Array.isArray(res.errors) && res.errors.some(e => /EACCES mock/.test(e));
      } finally {
        fs.readdirSync = origReaddir;
      }
    } catch (_) {}
    check('F681b_release_gate_handles_readdir_errors_without_throw', bOk, `bOk=${bOk}`);

    try {
      const origReadFile = fs.readFileSync;
      let calls = 0;
      fs.readFileSync = (...args) => {
        calls++;
        if (calls === 2) throw new Error('EIO hud mock');
        return origReadFile(...args);
      };
      try {
        const res = gate.auditVersionManifest(path.join(TWIN, 'VERSION.json'));
        cOk = res && res.ok === false && Array.isArray(res.errors) && res.errors.some(e => /EIO hud mock/.test(e));
      } finally {
        fs.readFileSync = origReadFile;
      }
    } catch (_) {}
    check('F681c_release_gate_auditVersionManifest_handles_hud_read_error', cOk, `cOk=${cOk}`);
  }

  // ---- F682: twin/tools/wire_adapters_into_index.mjs ----
  {
    const wirePath = path.join(TWIN, 'tools', 'wire_adapters_into_index.mjs');
    const mod = await import(pathToFileURL(wirePath).href);
    let aOk = false, bOk = false, cOk = false;

    try {
      const sample = '<body>\n<!-- <script src="adapters/14-drawcall-coalescer-120gate.js"></script> -->\n<script src="adapters/01-version-hud.js"></script>\n<script src="adapters/14-drawcall-coalescer-120gate.js"></script>\n</body>';
      const out = mod.wireHtmlString(sample);
      const commentStart = out.html.indexOf('<!--');
      const commentEnd = out.html.indexOf('-->');
      const commentBody = out.html.slice(commentStart, commentEnd);
      aOk = out.added.length > 0 && !commentBody.includes('02-security-and-unhang-fixes.js') && out.html.indexOf('02-security-and-unhang-fixes.js') > commentEnd;
    } catch (_) {}
    check('F682a_wire_adapters_never_injects_inside_coalescer_html_comment', aOk, `aOk=${aOk}`);

    try {
      const sample = '<body>\n<script src="adapters/01-version-hud.js"></script>\n<!-- <script src="adapters/99-old.js"></script> -->\n</body>';
      const out = mod.wireHtmlString(sample);
      const commentStart = out.html.indexOf('<!--');
      const commentEnd = out.html.indexOf('-->');
      const commentBody = out.html.slice(commentStart, commentEnd);
      bOk = out.added.length > 0 && !commentBody.includes('02-security-and-unhang-fixes.js');
    } catch (_) {}
    check('F682b_wire_adapters_never_injects_inside_trailing_adapter_comment', bOk, `bOk=${bOk}`);

    try {
      const sample = '<body>\n<script src="adapters/01-version-hud.js?v=32"></script>\n</body>';
      const out = mod.wireHtmlString(sample);
      cOk = !out.added.includes('adapters/01-version-hud.js');
    } catch (_) {}
    check('F682c_wire_adapters_recognizes_cache_busted_query_strings', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 161, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R161 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
