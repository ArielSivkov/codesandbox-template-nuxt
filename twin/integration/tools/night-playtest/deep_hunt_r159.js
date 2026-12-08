'use strict';
/**
 * Deep Hunt Round 159 (l029):
 *  F671: adapters/75-gfold-precision-landing.js — frozen root, isolated dispose() across 8 GPU resources, GPU cleanup when scene.add throws
 *  F672: adapters/76-mission-control-hud.js — frozen root, renderVectorHudCanvas balanced save/restore on ctx throw & throwing getWfHead
 *  F673: adapters/77-floating-origin-lod.js — frozen root, isolated dispose() across 5 GPU resources, GPU cleanup when parentGroup.add throws
 *  F674: adapters/78-eoir-lidar-gimbal.js — frozen root, isolated dispose() + GPU cleanup on parentGroup.add throw, renderEoirLidarPipCanvas safe on missing/throwing ctx methods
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R159_RESULTS.json');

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
    Group: class { constructor() { this.children = []; this.userData = {}; this.position = { set() {} }; this.parent = { remove() { if (throwFirst) throw new Error('rm boom'); } }; } add(x) { this.children.push(x); } },
    Object3D: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} },
    Color: class { constructor() {} setHex() { return this; } },
    BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } getAttribute(k) { return this.attributes[k]; } dispose() { dispFn(); } },
    BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; this.needsUpdate = false; } setXYZ() {} },
    ConeGeometry: class { rotateX() {} translate() {} dispose() { dispFn(); } },
    RingGeometry: class { rotateX() {} dispose() { dispFn(); } },
    BoxGeometry: class { dispose() { dispFn(); } },
    CylinderGeometry: class { dispose() { dispFn(); } },
    MeshBasicMaterial: class { dispose() { dispFn(); } },
    MeshLambertMaterial: class { dispose() { dispFn(); } },
    LineBasicMaterial: class { constructor() { this.color = { setHex() {} }; } dispose() { dispFn(); } },
    Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { set() {} }; } },
    Line: class { constructor(g, m) { this.geometry = g; this.material = m; } },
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
    await page.screenshot({ path: path.join(SHOTS, 'dh159_world_after.jpg'), type: 'jpeg', quality: 80 });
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
    vm.runInNewContext(src, { module: m, exports: m.exports, Float32Array, Float64Array, Uint32Array, Uint8Array, Math, Number, String, Object, Array });
    return { src, api: m.exports };
  };

  // ---- F671: adapters/75-gfold-precision-landing.js ----
  {
    const { src, api } = loadMod('adapters/75-gfold-precision-landing.js');
    let aOk = false, bOk = false, cOk = false;
    aOk = /!Object\.isFrozen\(root\)/.test(src);
    check('F671a_gfold_guards_frozen_root_in_umd', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const layer = api.createThreeGfoldLayer(mkThree(() => { disp++; }, true), { add() {}, remove() {} }, {});
      layer.dispose();
      bOk = disp >= 8;
    } catch (_) {}
    check('F671b_gfold_dispose_isolates_all_8_resources', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const r = api.createThreeGfoldLayer(mkThree(() => { disp++; }, false), { add() { throw new Error('add boom'); }, remove() {} }, {});
      cOk = r === null && disp >= 8;
    } catch (_) {}
    check('F671c_gfold_disposes_gpu_when_scene_add_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F672: adapters/76-mission-control-hud.js ----
  {
    const { src, api } = loadMod('adapters/76-mission-control-hud.js');
    let aOk = false, bOk = false, cOk = false;
    aOk = /!Object\.isFrozen\(root\)/.test(src);
    check('F672a_hud_guards_frozen_root_in_umd', aOk, `aOk=${aOk}`);

    try {
      let saved = 0, restored = 0;
      const fakeCtx = {
        clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {},
        beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {},
        save() { saved++; },
        clip() { throw new Error('clip boom'); },
        restore() { restored++; },
        translate() {}, rotate() {},
      };
      const canvas = { width: 320, height: 180, getContext() { return fakeCtx; } };
      const fdr = api.createBlackBoxFdrRecorder({ capacity: 10 });
      api.renderVectorHudCanvas(canvas, { rollRad: 0, horizonOffsetNorm: 0 }, fdr, {});
      bOk = saved === 1 && restored === 1;
    } catch (_) {}
    check('F672b_hud_canvas_balances_save_restore_on_ctx_throw', bOk, `bOk=${bOk}`);

    try {
      const canvas = { width: 320, height: 180, getContext() { throw new Error('ctx boom'); } };
      const fdr = { wfSnrDb: new Float32Array(60), getWfHead() { throw new Error('head boom'); } };
      api.renderVectorHudCanvas(canvas, { rollRad: 0 }, fdr, {});
      const canvas2 = {
        width: 320, height: 180,
        getContext() {
          return {
            clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {},
            beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {},
            save() {}, clip() {}, restore() {}, translate() {}, rotate() {},
          };
        }
      };
      api.renderVectorHudCanvas(canvas2, { rollRad: 0 }, fdr, {});
      cOk = true;
    } catch (_) {}
    check('F672c_hud_canvas_survives_throwing_getContext_and_getWfHead', cOk, `cOk=${cOk}`);
  }

  // ---- F673: adapters/77-floating-origin-lod.js ----
  {
    const { src, api } = loadMod('adapters/77-floating-origin-lod.js');
    let aOk = false, bOk = false, cOk = false;
    aOk = /!Object\.isFrozen\(root\)/.test(src);
    check('F673a_floating_origin_guards_frozen_root_in_umd', aOk, `aOk=${aOk}`);

    try {
      let disp = 0;
      const layer = api.createThreeCurbstoneMicroLayer(mkThree(() => { disp++; }, true), { add() {}, remove() {} });
      layer.dispose();
      bOk = disp >= 5;
    } catch (_) {}
    check('F673b_floating_origin_dispose_isolates_all_5_resources', bOk, `bOk=${bOk}`);

    try {
      let disp = 0;
      const r = api.createThreeCurbstoneMicroLayer(mkThree(() => { disp++; }, false), { add() { throw new Error('add boom'); }, remove() {} });
      cOk = r === null && disp >= 5;
    } catch (_) {}
    check('F673c_floating_origin_disposes_gpu_when_parentGroup_add_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F674: adapters/78-eoir-lidar-gimbal.js ----
  {
    const { src, api } = loadMod('adapters/78-eoir-lidar-gimbal.js');
    let aOk = false, bOk = false, cOk = false;
    aOk = /!Object\.isFrozen\(root\)/.test(src);
    check('F674a_eoir_lidar_guards_frozen_root_in_umd', aOk, `aOk=${aOk}`);

    try {
      let disp1 = 0, disp2 = 0;
      const layer = api.createThreeEoirLidarLayer(mkThree(() => { disp1++; }, true), { add() {}, remove() {} }, {});
      layer.dispose();
      const r = api.createThreeEoirLidarLayer(mkThree(() => { disp2++; }, false), { add() { throw new Error('add boom'); }, remove() {} }, {});
      bOk = disp1 >= 5 && r === null && disp2 >= 5;
    } catch (_) {}
    check('F674b_eoir_lidar_dispose_isolated_and_parentGroup_add_throw_cleans_gpu', bOk, `bOk=${bOk}`);

    try {
      const c1 = { width: 280, height: 92, getContext() { throw new Error('ctx boom'); } };
      api.renderEoirLidarPipCanvas(c1, null, null, null);
      const c2 = {
        width: 280, height: 92,
        getContext() {
          return {
            clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {},
            beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {},
            // intentionally omit setLineDash to test headless canvas mock safety
          };
        }
      };
      api.renderEoirLidarPipCanvas(c2, { maxAbsDeviationCm: 12 }, { gsdEoMmPx: 3.4, residualLosUrad: 44 }, null);
      cOk = true;
    } catch (_) {}
    check('F674c_eoir_lidar_pip_canvas_survives_missing_setLineDash_and_throwing_ctx', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 159, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R159 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
