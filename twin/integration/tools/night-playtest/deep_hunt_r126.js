#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r126.js — Round 126 TDD Deep Hunt (F539–F542)
 * Targets:
 *   F539: twin/integration/world/adapters/74-uav-6dof-aerospace.js
 *   F540: twin/integration/world/adapters/75-gfold-precision-landing.js
 *   F541: twin/integration/world/adapters/76-mission-control-hud.js
 *   F542: twin/integration/world/adapters/79-starlink-mesh-resilience.js
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runNodeChecks() {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });

  // ---- F539: adapters/74-uav-6dof-aerospace.js ----
  {
    const p = path.join(WORLD, 'adapters/74-uav-6dof-aerospace.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    check('F539a_uav_exports_frozen', Object.isFrozen(mod), `frozen=${Object.isFrozen(mod)}`);

    // F539b: createThreeUav6DofLayer dispose() guards non-function parent.remove and marks __disposed safely on frozen userData
    let dispOk = false;
    try {
      const fakeT = {
        Group: class { constructor() { this.parent = {}; this.userData = Object.freeze({}); } add() {} },
        ConeGeometry: class { rotateX() {} dispose() {} },
        MeshStandardMaterial: class { dispose() {} },
        Mesh: class { constructor() { this.position = { set() {} }; this.quaternion = { set() {} }; } },
        BufferGeometry: class { constructor() { this.attrs = {}; } setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; } dispose() {} },
        BufferAttribute: class { constructor(a) { this.array = a; } setXYZ() {} },
        LineBasicMaterial: class { dispose() {} },
        LineSegments: class {},
      };
      const layer = mod.createThreeUav6DofLayer(fakeT, {});
      layer.updateUavPose({ p: [1, 2, 3], q: [1, 0, 0, 0] });
      layer.dispose();
      dispOk = true;
    } catch (_) { dispOk = false; }
    check('F539b_uav_layer_parent_remove_and_quat_chain_guard', dispOk, `dispOk=${dispOk}`);

    // F539c: evaluateAshdodWindField handles null/Symbol inputs cleanly
    let windOk = false;
    try {
      const w = mod.evaluateAshdodWindField([Symbol('x'), NaN, -5], Symbol('t'), Symbol('b'));
      windOk = w && Array.isArray(w.windVec) && w.windVec.every(Number.isFinite);
    } catch (_) { windOk = false; }
    const src74 = fs.readFileSync(p, 'utf8');
    const hasDispFlag = /__disposed\s*=\s*true/.test(src74);
    check('F539c_uav_disposed_flag_and_wind_symbol_safe', windOk && hasDispFlag, `windOk=${windOk} dispFlag=${hasDispFlag}`);
  }

  // ---- F540: adapters/75-gfold-precision-landing.js ----
  {
    const p = path.join(WORLD, 'adapters/75-gfold-precision-landing.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src75 = fs.readFileSync(p, 'utf8');

    // F540a: deep-frozen ASHDOD_LANDING_PADS & frozen exports
    const pads = mod.HR05_GFOLD_CONSTANTS.ASHDOD_LANDING_PADS;
    const deepF = Object.isFrozen(mod)
      && Object.values(pads).every(pd => Object.isFrozen(pd) && Object.isFrozen(pd.posScene) && Object.isFrozen(pd.posEnu));
    check('F540a_gfold_deep_freeze', deepF, `deepF=${deepF}`);

    // F540b: createThreeGfoldLayer dispose() safe on frozen group.userData
    let frzUdOk = false;
    try {
      const fakeT = {
        DoubleSide: 2,
        Group: class { constructor() { this.userData = Object.freeze({}); } add() {} remove() {} },
        ConeGeometry: class { rotateX() {} translate() {} dispose() {} },
        RingGeometry: class { rotateX() {} dispose() {} },
        MeshBasicMaterial: class { dispose() {} },
        Mesh: class { constructor() { this.position = { set() {} }; } },
        BufferGeometry: class { constructor() { this.attrs = {}; } setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; } dispose() {} },
        BufferAttribute: class { constructor(a) { this.array = a; } setXYZ() {} },
        LineBasicMaterial: class { dispose() {} },
        Line: class {},
      };
      const layer = mod.createThreeGfoldLayer(fakeT, { add() {}, remove() {} });
      layer.dispose();
      frzUdOk = true;
    } catch (_) { frzUdOk = false; }
    check('F540b_gfold_frozen_userdata_dispose', frzUdOk, `frzUdOk=${frzUdOk}`);

    // F540c: norm3 guards Symbol/non-finite entries
    const hasNormGuard = /function\s+norm3[\s\S]{0,160}!Number\.isFinite\(a\[0\]\)\s*\|\|\s*!Number\.isFinite\(a\[1\]\)\s*\|\|\s*!Number\.isFinite\(a\[2\]\)/.test(src75);
    check('F540c_gfold_norm3_finite_guard', hasNormGuard, `hasNormGuard=${hasNormGuard}`);
  }

  // ---- F541: adapters/76-mission-control-hud.js ----
  {
    const p = path.join(WORLD, 'adapters/76-mission-control-hud.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    check('F541a_hud_exports_frozen', Object.isFrozen(mod), `frozen=${Object.isFrozen(mod)}`);

    // F541b: formatCrc32Hex(Symbol('c')) returns '0x00000000' without throwing
    let symCrcOk = false;
    try {
      const h = mod.formatCrc32Hex(Symbol('c'));
      symCrcOk = h === '0x00000000';
    } catch (_) { symCrcOk = false; }
    check('F541b_hud_format_crc32_symbol_safe', symCrcOk, `symCrcOk=${symCrcOk}`);

    // F541c: computeCrc32 rejects spoofed non-ArrayBuffer .buffer without throwing
    let spoofOk = false;
    try {
      const c = mod.computeCrc32({ buffer: { byteLength: 64 }, byteOffset: 0, byteLength: 8 });
      spoofOk = c === 0;
    } catch (_) { spoofOk = false; }
    check('F541c_hud_compute_crc32_non_arraybuffer_guard', spoofOk, `spoofOk=${spoofOk}`);
  }

  // ---- F542: adapters/79-starlink-mesh-resilience.js ----
  {
    const p = path.join(WORLD, 'adapters/79-starlink-mesh-resilience.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src79 = fs.readFileSync(p, 'utf8');

    check('F542a_mesh_exports_frozen', Object.isFrozen(mod), `frozen=${Object.isFrozen(mod)}`);

    // F542b: computeLaplacianFiedlerLambda2 guards negative/overflow/asymmetric weights cleanly
    let lapOk = false;
    try {
      const l1 = mod.computeLaplacianFiedlerLambda2([[0, 1e308], [1e308, 0]]);
      const l2 = mod.computeLaplacianFiedlerLambda2([[0, -5], [-5, 0]]);
      lapOk = Number.isFinite(l1) && l1 >= 0 && l2 === 0;
    } catch (_) { lapOk = false; }
    check('F542b_mesh_laplacian_overflow_and_negative_guard', lapOk, `lapOk=${lapOk}`);

    // F542c: createThreeMeshResilienceLayer dispose() guards non-function parent.remove & frozen userData
    let dispOk = false;
    try {
      const fakeT = {
        Group: class { constructor() { this.parent = {}; this.userData = Object.freeze({}); } add() {} },
        OctahedronGeometry: class { dispose() {} },
        MeshBasicMaterial: class { dispose() {} },
        InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() {} },
        BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} },
        BufferAttribute: class { constructor(a) { this.array = a; this.needsUpdate = false; } },
        LineBasicMaterial: class { dispose() {} },
        LineSegments: class {},
        Object3D: class { constructor() { this.position = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} },
        Color: class { setHex() {} },
      };
      const layer = mod.createThreeMeshResilienceLayer(fakeT, null);
      layer.dispose();
      dispOk = /__disposed\s*=\s*true/.test(src79);
    } catch (_) { dispOk = false; }
    check('F542c_mesh_layer_parent_remove_and_disposed_flag', dispOk, `dispOk=${dispOk}`);
  }

  return results;
}

async function runLiveCheck() {
  const { chromium } = findPW();
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const p = path.join(WORLD, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!p.startsWith(WORLD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(p).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const br = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
  await pg.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await pg.waitForTimeout(3500);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
  await pg.waitForTimeout(2500);
  const st = await pg.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0, hasSuite: !!window.ESH27UnifiedSuite }));
  const shot = path.join(__dirname, 'shots', `dh126_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0 && st.hasSuite, errs, st, shot };
}

(async () => {
  const checks = await runNodeChecks();
  if (MODE === 'after') {
    const live = await runLiveCheck();
    checks.push({ id: 'LIVE_world_clean', pass: live.pass, detail: JSON.stringify(live.st) + (live.errs.length ? ' errs=' + live.errs.join('|') : '') });
  }
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} [${c.id}] ${c.detail}`);
  console.log(`\nDEEP_HUNT_R126 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R126_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
