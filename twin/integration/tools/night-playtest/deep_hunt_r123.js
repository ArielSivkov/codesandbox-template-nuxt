#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r123.js — Round 123 TDD Deep Hunt (F527–F530)
 * Targets:
 *   F527: twin/integration/world/adapters/77-floating-origin-lod.js
 *   F528: twin/integration/world/adapters/78-eoir-lidar-gimbal.js
 *   F529: twin/integration/world/adapters/55-aviation.js (×2 synced to preview)
 *   F530: twin/integration/world/adapters/53-materials-hd.js (×2 synced to preview)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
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
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

async function runNodeChecks() {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });

  // ---- F527: adapters/77-floating-origin-lod.js ----
  {
    const p = path.join(WORLD, 'adapters/77-floating-origin-lod.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    // F527a: deep-frozen SCALE_TIERS_7 and frozen API exports
    const tiersDeepFrozen = Object.isFrozen(mod) && Object.isFrozen(mod.SCALE_TIERS_7) && mod.SCALE_TIERS_7.every(t => Object.isFrozen(t));
    check('F527a_float_origin_deep_freeze', tiersDeepFrozen, `deepFrozen=${tiersDeepFrozen}`);

    // F527b: Symbol inputs to toFloat32 / splitDoubleToTwoFloat32 / computeDepthBufferPrecision do not throw
    let symOk = false;
    try {
      const a = mod.toFloat32(Symbol('x'));
      const b = mod.splitDoubleToTwoFloat32(Symbol('y'));
      const c = mod.computeDepthBufferPrecision(Symbol('z'), Symbol('n'), Symbol('f'));
      const d = mod.computeAtmosphericScattering(Symbol('h'));
      symOk = a === 0 && b && b.hi === 0 && b.lo === 0 && c && Number.isFinite(c.logMinDeltaM) && d && Number.isFinite(d.spaceBlendFactor);
    } catch (_) { symOk = false; }
    check('F527b_float_origin_symbol_safe', symOk, `symOk=${symOk}`);

    // F527c: createThreeCurbstoneMicroLayer guards partial THREE & dispose() is idempotent
    let partialOk = false;
    try {
      const r1 = mod.createThreeCurbstoneMicroLayer({});
      let dispCalls = 0;
      const fakeT = {
        Group: class { constructor() { this.children = []; this.position = { set() {} }; } add(x) { this.children.push(x); x.parent = this; } remove(x) { x.parent = null; } },
        BoxGeometry: class { dispose() { dispCalls++; } },
        MeshLambertMaterial: class { dispose() { dispCalls++; } },
        InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() { dispCalls++; } },
        Object3D: class { constructor() { this.position = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} },
        Color: class { setHex() {} },
        CylinderGeometry: class { dispose() { dispCalls++; } },
        MeshBasicMaterial: class { dispose() { dispCalls++; } },
        Mesh: class { constructor() { this.position = { set() {} }; } },
      };
      const layer = mod.createThreeCurbstoneMicroLayer(fakeT);
      layer.dispose();
      const after1 = dispCalls;
      layer.dispose();
      layer.applyJitterSimulation(false, 1.0);
      partialOk = r1 === null && after1 > 0 && dispCalls === after1;
    } catch (_) { partialOk = false; }
    check('F527c_float_origin_partial_three_and_idempotent_dispose', partialOk, `partialOk=${partialOk}`);
  }

  // ---- F528: adapters/78-eoir-lidar-gimbal.js ----
  {
    const p = path.join(WORLD, 'adapters/78-eoir-lidar-gimbal.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    // F528a: deep-frozen SENSOR_SPECS, PERMIT_TARGETS_ASHDOD, and API exports
    const deepF = Object.isFrozen(mod)
      && Object.isFrozen(mod.SENSOR_SPECS.eo4k)
      && Object.isFrozen(mod.SENSOR_SPECS.lwir)
      && Object.isFrozen(mod.SENSOR_SPECS.lidar905)
      && Object.isFrozen(mod.PERMIT_TARGETS_ASHDOD.hadekel_skeleton)
      && Object.isFrozen(mod.PERMIT_TARGETS_ASHDOD.haerez4_tama);
    check('F528a_eoir_deep_freeze', deepF, `deepF=${deepF}`);

    // F528b: Symbol inputs to computeGimbalOpticsAndGsd / planckSpectralRadiance / computeLidarRangeUncertainty do not throw
    let symOk = false;
    try {
      const o = mod.computeGimbalOpticsAndGsd(Symbol('h'), Symbol('n'), Symbol('z'), Symbol('v'));
      const p1 = mod.planckSpectralRadiance(Symbol('l'), Symbol('t'));
      const u = mod.computeLidarRangeUncertainty(Symbol('r'));
      symOk = o && Number.isFinite(o.gsdEoMmPx) && Number.isFinite(p1) && u && Number.isFinite(u.sigmaRangeCm);
    } catch (_) { symOk = false; }
    check('F528b_eoir_symbol_safe', symOk, `symOk=${symOk}`);

    // F528c: createThreeEoirLidarLayer guards partial THREE & renderEoirLidarPipCanvas guards missing 2D context / zero dims
    let partialOk = false;
    try {
      const r1 = mod.createThreeEoirLidarLayer({});
      mod.renderEoirLidarPipCanvas(null, 'EO', {}, {}, 0);
      mod.renderEoirLidarPipCanvas({ width: 0, height: 0, getContext: () => null }, 'EO', {}, {}, Symbol('t'));
      partialOk = r1 === null;
    } catch (_) { partialOk = false; }
    check('F528c_eoir_partial_three_and_pip_guard', partialOk, `partialOk=${partialOk}`);
  }

  // ---- F529: adapters/55-aviation.js ----
  {
    const p = path.join(WORLD, 'adapters/55-aviation.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src = read('integration/world/adapters/55-aviation.js');

    // F529a: exported API frozen & mapInput/saveEnv/restoreEnv safe on frozen state/camera
    let frozenOk = false;
    try {
      const st = Object.freeze({ thr: 0.6, camFar0: 2000, fogNear0: 100, fogFar0: 2000 });
      const res = mod.mapInput('ship', st, { up: true, down: true }, 0.1, 100);
      const fw = Object.freeze({ camera: Object.freeze({ far: 1000, updateProjectionMatrix() { throw new Error('boom'); } }), scene: Object.freeze({ fog: Object.freeze({ near: 50, far: 500 }) }) });
      mod.saveEnv(st, fw);
      mod.restoreEnv(st, fw);
      frozenOk = Object.isFrozen(mod) && res && typeof res.brake === 'boolean';
    } catch (_) { frozenOk = false; }
    check('F529a_aviation_frozen_state_and_exports', frozenOk, `frozenOk=${frozenOk}`);

    // F529b: hudPanels render guards Symbol h.G without throwing TypeError
    let hudSymOk = false;
    try {
      let reg = null;
      const win = {
        YZW: { register: d => { reg = d; }, notice() {} },
        Math, Number, String, Object, Array, Set, URL, console,
      };
      win.window = win;
      vm.runInNewContext(src, win);
      const el = { textContent: '' };
      // Check source guard for Symbol h.G + typeof h.G === 'number'
      const hasGGuard = /typeof h\.G !== 'symbol'/.test(src) && /Number\.isFinite\(\+h\.G\)/.test(src);
      hudSymOk = !!reg && hasGGuard;
    } catch (_) { hudSymOk = false; }
    check('F529b_aviation_hud_symbol_g_guard', hudSymOk, `hudSymOk=${hudSymOk}`);

    // F529c: preview parity + safe world.data.H throw isolation
    const hasSafeH = /try\s*\{[\s\S]*world\.data\.H\(/.test(src);
    const prevSame = src === read('preview/world/adapters/55-aviation.js');
    check('F529c_aviation_safe_ground_and_preview_sync', hasSafeH && prevSame, `safeH=${hasSafeH} prevSame=${prevSame}`);
  }

  // ---- F530: adapters/53-materials-hd.js ----
  {
    const src = read('integration/world/adapters/53-materials-hd.js');

    // F530a: partial THREE guard (missing Vector2/Vector3/Color) does not throw at load
    let partialLoadOk = false;
    try {
      const win = { THREE: {}, YZW: { register() {} }, Map, Set, Math, Number, String, Object, Array, console };
      win.window = win;
      vm.runInNewContext(src, win);
      partialLoadOk = true;
    } catch (_) { partialLoadOk = false; }
    check('F530a_hd_partial_three_load_guard', partialLoadOk, `partialLoadOk=${partialLoadOk}`);

    // F530b: lampWeights & poolSplit safe on frozen output / frozen touched array
    let frozenArrOk = false;
    try {
      const win = {
        THREE: {
          Vector2: class { set() {} },
          Vector3: class { set() {} },
          Color: class { setScalar() { return this; } setRGB() { return this; } },
        },
        YZW: { register() {} },
        Map, Set, Math, Number, String, Object, Array, Float64Array, Int32Array, console,
      };
      win.window = win;
      vm.runInNewContext(src, win);
      const lw = win.YZHd.lampWeights([4, 9], 2, 16, Object.freeze([]));
      const ps = win.YZHd.poolSplit(null, [0], [1], 1, Object.freeze([]));
      frozenArrOk = Array.isArray(lw) && lw.length === 2 && ps === 0;
    } catch (_) { frozenArrOk = false; }
    check('F530b_hd_lampweights_poolsplit_frozen_arrays', frozenArrOk, `frozenArrOk=${frozenArrOk}`);

    // F530c: safe P.lampC/P.cone/P.roadK guards + preview parity
    const hasParamArrGuards = /Array\.isArray\(P\.lampC\)/.test(src) && /Array\.isArray\(P\.cone\)/.test(src);
    const prevSame = src === read('preview/world/adapters/53-materials-hd.js');
    check('F530c_hd_param_guards_and_preview_sync', hasParamArrGuards && prevSame, `paramGuards=${hasParamArrGuards} prevSame=${prevSame}`);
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
  const st = await pg.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0, hasHd: typeof window.YZHd === 'object' }));
  const shot = path.join(__dirname, 'shots', `dh123_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0 && st.hasHd, errs, st, shot };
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
  console.log(`\nDEEP_HUNT_R123 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R123_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
