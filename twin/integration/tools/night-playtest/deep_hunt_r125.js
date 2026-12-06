#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r125.js — Round 125 TDD Deep Hunt (F535–F538)
 * Targets:
 *   F535: twin/integration/world/adapters/72-rf-link-budget.js
 *   F536: twin/integration/world/adapters/73-gnss-leo-ekf.js
 *   F537: twin/integration/world/adapters/71-starlink-leo-shell.js
 *   F538: twin/integration/world/adapters/68-step-ecosystem-bridge.js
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

  // ---- F535: adapters/72-rf-link-budget.js ----
  {
    const p = path.join(WORLD, 'adapters/72-rf-link-budget.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    // F535a: deep-frozen DVBS2X_MODCODS, DEFAULT_ASHDOD_OBSTACLES, and API exports
    const deepF = Object.isFrozen(mod)
      && mod.DVBS2X_MODCODS.every(m => Object.isFrozen(m))
      && mod.DEFAULT_ASHDOD_OBSTACLES.every(o => Object.isFrozen(o));
    check('F535a_rf_deep_freeze', deepF, `deepF=${deepF}`);

    // F535b: createThreeObstructionDome guards partial THREE & returns null
    let partialOk = false;
    try {
      const r = mod.createThreeObstructionDome({}, { add() {} });
      partialOk = r === null;
    } catch (_) { partialOk = false; }
    check('F535b_rf_partial_three_guard', partialOk, `partialOk=${partialOk}`);

    // F535c: updateDome is no-op after dispose()
    let postDispOk = false;
    try {
      let setCalls = 0;
      const fakeT = {
        DoubleSide: 2,
        BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} },
        BufferAttribute: class { constructor(a) { this.array = a; this.needsUpdate = false; } },
        MeshBasicMaterial: class { dispose() {} },
        Mesh: class { constructor() { this.position = { set() { setCalls++; } }; } },
      };
      const dome = mod.createThreeObstructionDome(fakeT, { add() {}, remove() {} }, { azBins: 4, elBins: 2 });
      dome.dispose();
      dome.updateDome({ x: 1, y: 2, z: 3 }, [1, 2]);
      postDispOk = setCalls === 0;
    } catch (_) { postDispOk = false; }
    check('F535c_rf_update_noop_after_dispose', postDispOk, `postDispOk=${postDispOk}`);
  }

  // ---- F536: adapters/73-gnss-leo-ekf.js ----
  {
    const p = path.join(WORLD, 'adapters/73-gnss-leo-ekf.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    // F536a: deep-frozen GPS_MEO_SATS and API exports
    const deepF = Object.isFrozen(mod) && mod.GPS_MEO_SATS.every(s => Object.isFrozen(s));
    check('F536a_ekf_deep_freeze', deepF, `deepF=${deepF}`);

    // F536b: createNavigationEkfEngine({ seed: Symbol('s') }) does not throw
    let symSeedOk = false;
    try {
      const eng = mod.createNavigationEkfEngine({ seed: Symbol('s') });
      const res = eng.stepNavigation(0.1, 0, { x: 0, y: 10, z: 0 });
      symSeedOk = !!(res && res.ekfPos && Number.isFinite(res.ekfPos.x));
    } catch (_) { symSeedOk = false; }
    check('F536b_ekf_symbol_seed_safe', symSeedOk, `symSeedOk=${symSeedOk}`);

    // F536c: createThreeEkfLayer guards partial THREE & updateVisuals no-op after dispose()
    let layerOk = false;
    try {
      const rNull = mod.createThreeEkfLayer({}, { add() {} });
      let setCalls = 0;
      const fakeT = {
        Group: class { add() {} remove() {} },
        BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} },
        BufferAttribute: class { constructor(a) { this.array = a; this.needsUpdate = false; } },
        LineBasicMaterial: class { dispose() {} },
        Line: class {},
        SphereGeometry: class { dispose() {} },
        MeshBasicMaterial: class { dispose() {} },
        Mesh: class { constructor() { this.position = { set() { setCalls++; } }; this.scale = { set() {} }; } },
      };
      const layer = mod.createThreeEkfLayer(fakeT, { add() {}, remove() {} }, { historyPoints: 4 });
      layer.dispose();
      layer.updateVisuals({ truthPos: { x: 1, y: 2, z: 3 }, naiveGpsPos: { x: 1, y: 2, z: 3 }, ekfPos: { x: 1, y: 2, z: 3 } });
      layerOk = rNull === null && setCalls === 0;
    } catch (_) { layerOk = false; }
    check('F536c_ekf_partial_three_and_post_dispose_noop', layerOk, `layerOk=${layerOk}`);
  }

  // ---- F537: adapters/71-starlink-leo-shell.js ----
  {
    const p = path.join(WORLD, 'adapters/71-starlink-leo-shell.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src = read('integration/world/adapters/71-starlink-leo-shell.js');

    // F537a: exported API frozen & geodeticToEcefAndBasis normalizes extreme longitude modulo 360
    const g1 = mod.geodeticToEcefAndBasis(31.8, 34.65, 13);
    const g2 = mod.geodeticToEcefAndBasis(31.8, 34.65 + 360 * 1e6, 13);
    const lonMatch = Math.abs(g1.x - g2.x) < 0.05 && Math.abs(g1.y - g2.y) < 0.05 && /%\s*360\.0/.test(src);
    check('F537a_starlink_freeze_and_lon_modulo', Object.isFrozen(mod) && lonMatch, `frozen=${Object.isFrozen(mod)} lonMatch=${lonMatch}`);

    // F537b: createThreeLeoLayer guards partial THREE
    let partialOk = false;
    try {
      const eng = mod.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
      const r = mod.createThreeLeoLayer({}, { add() {} }, eng);
      partialOk = r === null;
    } catch (_) { partialOk = false; }
    check('F537b_starlink_partial_three_guard', partialOk, `partialOk=${partialOk}`);

    // F537c: dispose() safe when group.userData is frozen
    const hasFrozenUdGuard = /try\s*\{\s*group\.userData\s*=/.test(src) || /!Object\.isFrozen\(group\.userData\)/.test(src);
    check('F537c_starlink_frozen_userdata_dispose_guard', hasFrozenUdGuard, `hasFrozenUdGuard=${hasFrozenUdGuard}`);
  }

  // ---- F538: adapters/68-step-ecosystem-bridge.js ----
  {
    const src = read('integration/world/adapters/68-step-ecosystem-bridge.js');

    // F538a: ECOSYSTEM_NODES deep-frozen
    const hasDeepFreeze = /ECOSYSTEM_NODES\s*=\s*Object\.freeze\(/.test(src) && /Object\.freeze\(\{\s*id:\s*'HR-109'/.test(src);
    check('F538a_step_bridge_nodes_deep_frozen', hasDeepFreeze, `hasDeepFreeze=${hasDeepFreeze}`);

    // F538b: init() & dispose() do not throw on frozen world or frozen group.userData
    let frozenWorldOk = false;
    try {
      let reg = null;
      const win = {
        YZW: { register: d => { reg = d; } },
        THREE: {
          Group: class { constructor() { this.userData = Object.freeze({}); } add() {} remove() {} },
          CylinderGeometry: class { translate() {} dispose() {} },
          MeshStandardMaterial: class { dispose() {} },
          InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() {} },
          Object3D: class { constructor() { this.position = { set() {} }; this.matrix = {}; } updateMatrix() {} },
          Color: class { setHex() { return this; } },
        },
        Math, Number, String, Object, Array, console,
      };
      win.window = win;
      vm.runInNewContext(src, win);
      const fw = Object.freeze({ scene: { add() {}, remove() {} } });
      reg.init(fw);
      reg.dispose(fw);
      frozenWorldOk = true;
    } catch (_) { frozenWorldOk = false; }
    check('F538b_step_bridge_frozen_world_and_userdata', frozenWorldOk, `frozenWorldOk=${frozenWorldOk}`);

    // F538c: update() guards Symbol dt without throwing
    let symDtOk = false;
    try {
      let reg = null;
      const win = { YZW: { register: d => { reg = d; } }, Math, Number, String, Object, Array, console };
      win.window = win;
      vm.runInNewContext(src, win);
      reg.update(Symbol('dt'));
      symDtOk = true;
    } catch (_) { symDtOk = false; }
    check('F538c_step_bridge_symbol_dt_safe', symDtOk, `symDtOk=${symDtOk}`);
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
  const st = await pg.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0, mode: window.YZW && window.YZW.mode && window.YZW.mode() }));
  const shot = path.join(__dirname, 'shots', `dh125_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0, errs, st, shot };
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
  console.log(`\nDEEP_HUNT_R125 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R125_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
