'use strict';
/**
 * Deep Hunt Round 158 (l029):
 *  F667: adapters/71-starlink-leo-shell.js — frozen root, isolated dispose() across all 7 GPU resources, GPU cleanup when scene.add throws
 *  F668: adapters/72-rf-link-budget.js — frozen root, isolated dispose() across remove/geometry/material, GPU cleanup when scene.add throws
 *  F669: adapters/73-gnss-leo-ekf.js — frozen root, isolated dispose() across 8 trail/ellipsoid GPU resources, GPU cleanup when scene.add throws
 *  F670: adapters/74-uav-6dof-aerospace.js — frozen root, isolated dispose() across remove/uavGeom/uavMat/windGeom/windMat, GPU cleanup when scene.add throws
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R158_RESULTS.json');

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
    Group: class { constructor() { this.children = []; this.userData = {}; this.parent = { remove() { if (throwFirst) throw new Error('rm boom'); } }; } add(x) { this.children.push(x); } },
    Object3D: class { constructor() { this.position = { set() {}, copy() {} }; this.rotation = { set() {} }; this.scale = { set() {}, setScalar() {} }; this.matrix = {}; } updateMatrix() {} },
    Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { return this.set(v.x, v.y, v.z); } },
    Color: class { constructor() {} setRGB() { return this; } setHex() { return this; } },
    BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } getAttribute(k) { return this.attributes[k]; } setFromPoints() { return this; } computeVertexNormals() {} dispose() { dispFn(); } },
    BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; this.needsUpdate = false; } setXYZ() {} },
    Float32BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; this.needsUpdate = false; } setXYZ() {} },
    SphereGeometry: class { dispose() { dispFn(); } },
    OctahedronGeometry: class { dispose() { dispFn(); } },
    BoxGeometry: class { dispose() { dispFn(); } },
    ConeGeometry: class { rotateX() {} dispose() { dispFn(); } },
    MeshBasicMaterial: class { dispose() { dispFn(); } },
    MeshStandardMaterial: class { dispose() { dispFn(); } },
    LineBasicMaterial: class { dispose() { dispFn(); } },
    Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { set() {} }; this.scale = { set() {} }; this.quaternion = { set() { return this; }, normalize() {} }; this.userData = {}; this.parent = { remove() { if (throwFirst) throw new Error('rm boom'); } }; } },
    Line: class { constructor(g, m) { this.geometry = g; this.material = m; this.visible = true; } },
    LineSegments: class { constructor(g, m) { this.geometry = g; this.material = m; } },
    InstancedMesh: class { constructor(g, m, c) { this.geometry = g; this.material = m; this.count = c; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() { dispFn(); } },
    DoubleSide: 2,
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
    await page.screenshot({ path: path.join(SHOTS, 'dh158_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const loadMod = (rel) => {
    const src = fs.readFileSync(path.join(WORLD, rel), 'utf8');
    const m = { exports: {} };
    vm.runInNewContext(src, { module: m, exports: m.exports, Float32Array, Float64Array, Int32Array, Uint16Array, Uint32Array, Date, Math, Number, String, Object, Array });
    return { src, api: m.exports };
  };

  // ---- F667: adapters/71-starlink-leo-shell.js ----
  {
    const { src, api } = loadMod('adapters/71-starlink-leo-shell.js');
    let aOk = false, bOk = false, cOk = false;
    try { vm.runInNewContext(src, { globalThis: Object.freeze({}), Float32Array, Float64Array, Date, Math, Number, String, Object, Array }); aOk = true; } catch (_) {}
    check('F667a_starlink_leo_survives_frozen_root', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const eng = api.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
      const layer = api.createThreeLeoLayer(mkThree(() => { disp++; }, true), { add() {}, remove() {} }, eng);
      layer.dispose();
      bOk = disp >= 7; // all 7 resources disposed despite first throwing!
    } catch (_) {}
    check('F667b_starlink_leo_dispose_isolates_all_7_resources', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const eng = api.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
      const r = api.createThreeLeoLayer(mkThree(() => { disp++; }, false), { add() { throw new Error('add boom'); }, remove() {} }, eng);
      cOk = r === null && disp >= 7;
    } catch (_) {}
    check('F667c_starlink_leo_disposes_gpu_when_scene_add_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F668: adapters/72-rf-link-budget.js ----
  {
    const { src, api } = loadMod('adapters/72-rf-link-budget.js');
    let aOk = false, bOk = false, cOk = false;
    try { vm.runInNewContext(src, { globalThis: Object.freeze({}), Float32Array, Math, Number, String, Object, Array }); aOk = true; } catch (_) {}
    check('F668a_rf_link_survives_frozen_root', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const layer = api.createThreeObstructionDome(mkThree(() => { disp++; }, true), { add() {}, remove() {} }, { azBins: 8, elBins: 4 });
      layer.dispose();
      bOk = disp >= 2;
    } catch (_) {}
    check('F668b_rf_link_dispose_isolates_remove_geometry_material', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const r = api.createThreeObstructionDome(mkThree(() => { disp++; }, false), { add() { throw new Error('add boom'); }, remove() {} }, { azBins: 8, elBins: 4 });
      cOk = r === null && disp >= 2;
    } catch (_) {}
    check('F668c_rf_link_disposes_gpu_when_scene_add_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F669: adapters/73-gnss-leo-ekf.js ----
  {
    const { src, api } = loadMod('adapters/73-gnss-leo-ekf.js');
    let aOk = false, bOk = false, cOk = false;
    try { vm.runInNewContext(src, { globalThis: Object.freeze({}), Float32Array, Float64Array, Math, Number, String, Object, Array }); aOk = true; } catch (_) {}
    check('F669a_gnss_ekf_survives_frozen_root', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const layer = api.createThreeEkfLayer(mkThree(() => { disp++; }, true), { add() {}, remove() {} }, { maxTrailPoints: 16 });
      layer.dispose();
      bOk = disp >= 8;
    } catch (_) {}
    check('F669b_gnss_ekf_dispose_isolates_all_8_resources', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const r = api.createThreeEkfLayer(mkThree(() => { disp++; }, false), { add() { throw new Error('add boom'); }, remove() {} }, { maxTrailPoints: 16 });
      cOk = r === null && disp >= 8;
    } catch (_) {}
    check('F669c_gnss_ekf_disposes_gpu_when_scene_add_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F670: adapters/74-uav-6dof-aerospace.js ----
  {
    const { src, api } = loadMod('adapters/74-uav-6dof-aerospace.js');
    let aOk = false, bOk = false, cOk = false;
    try { vm.runInNewContext(src, { globalThis: Object.freeze({}), Float32Array, Math, Number, String, Object, Array }); aOk = true; } catch (_) {}
    check('F670a_uav_6dof_survives_frozen_root', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const layer = api.createThreeUav6DofLayer(mkThree(() => { disp++; }, true), {});
      layer.dispose();
      bOk = disp >= 4;
    } catch (_) {}
    check('F670b_uav_6dof_dispose_isolates_all_4_resources', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const T = mkThree(() => { disp++; }, false);
      T.BufferGeometry.prototype.getAttribute = function () { throw new Error('attr boom'); };
      const r = api.createThreeUav6DofLayer(T, {});
      cOk = r === null && disp >= 4;
    } catch (_) {}
    check('F670c_uav_6dof_disposes_gpu_when_init_update_throws', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 158, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R158 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
