'use strict';
/**
 * Deep Hunt Round 157 (l029):
 *  F663: adapters/05-mapi-itm-and-dem-bridge-v2.js — per-property isolation in init()/dispose() when one property is read-only/non-configurable, and no stale savedMap entry on failed init
 *  F664: adapters/12-phys2-core-fixes.js — frozen root on ESHPhys2CoreFixes, throwing YZW.register guard, isolated handle.restore() in init/dispose & frozen state in stepFootVerticalSubstep
 *  F665: adapters/18-carmel-judea-terrain-skirts.js — throwing YZW.register guard, Symbol idwPower safe error message in createTerrainSampler, negative/huge length guard in toTileLocalFloat32Positions
 *  F666: adapters/19-ashdod-gis-layer13-heights.js — throwing YZW.register guard, frozen obj.userData & throwing traverse in init(), GPU dispose when scene.add/YZW_placeITM throws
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R157_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh157_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F663: adapters/05-mapi-itm-and-dem-bridge-v2.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/05-mapi-itm-and-dem-bridge-v2.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;
    const load = () => {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, WeakMap, Math, Number, String, Object, Array });
      return m.exports;
    };

    try {
      const api = load();
      const w = {};
      Object.defineProperty(w, 'sampleBareEarthDtm', { value: () => 99, writable: false, configurable: false });
      api.ADAPTER_SPEC.init(w);
      // Even though sampleBareEarthDtm is read-only, the other 2 properties must still be attached!
      aOk = w.getOsmShorelineEastItm === api.getOsmShorelineEastItm && w.dtmProvenance === api.DTM_PROVENANCE;
    } catch (_) {}
    check('F663a_mapi_v2_init_isolates_readonly_property', aOk, `aOk=${aOk}`);

    try {
      const api = load();
      const w = {};
      Object.defineProperty(w, 'sampleBareEarthDtm', { value: () => 99, writable: false, configurable: false });
      api.ADAPTER_SPEC.init(w);
      api.ADAPTER_SPEC.dispose(w);
      // Even though restoring sampleBareEarthDtm fails, the other 2 must still be cleaned up!
      bOk = !('getOsmShorelineEastItm' in w) && !('dtmProvenance' in w);
    } catch (_) {}
    check('F663b_mapi_v2_dispose_isolates_readonly_property_and_cleans_rest', bOk, `bOk=${bOk}`);

    try {
      cOk = /try\s*\{\s*world\.getOsmShorelineEastItm\s*=/.test(src) && /try\s*\{\s*if\s*\(\s*prev\.shore\s*\)/.test(src);
    } catch (_) {}
    check('F663c_mapi_v2_per_property_guards_in_source', cOk, `cOk=${cOk}`);
  }

  // ---- F664: adapters/12-phys2-core-fixes.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/12-phys2-core-fixes.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const frozenRoot = Object.freeze({ YZW: { register(d) { defs.push(d); } } });
      vm.runInNewContext(src, { globalThis: frozenRoot, Math, Number, String, Object, Array });
      aOk = defs.length === 1 && defs[0].id === 'phys2-core-fixes';
    } catch (_) {}
    check('F664a_phys2_survives_frozen_root', aOk, `aOk=${aOk}`);

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Math, Number, String, Object, Array });
      const desc = m.exports.createHostDescriptor();
      const h = desc.init({}, { emit() {} });
      h.restore = () => { throw new Error('restore boom'); };
      desc.dispose();
      desc.dispose(); // second dispose must not rethrow because handle was nulled!
      const fs1 = Object.freeze({ x: 0, y: 10, z: 0, vy: 0 });
      const res = m.exports.stepFootVerticalSubstep(fs1, 0.016, {});
      bOk = res === fs1;
    } catch (_) {}
    check('F664b_phys2_isolates_throwing_restore_and_frozen_state', bOk, `bOk=${bOk}`);

    try {
      const frozenRoot = Object.freeze({ YZW: { register() { throw new Error('reg boom'); } } });
      vm.runInNewContext(src, { globalThis: frozenRoot, Math, Number, String, Object, Array });
      cOk = true;
    } catch (_) {}
    check('F664c_phys2_survives_throwing_YZW_register', cOk, `cOk=${cOk}`);
  }

  // ---- F665: adapters/18-carmel-judea-terrain-skirts.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/18-carmel-judea-terrain-skirts.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const root = Object.freeze({ YZW: { register() { throw new Error('reg boom'); } } });
      vm.runInNewContext(src, { globalThis: root, Float32Array, Float64Array, Uint32Array, Math, Number, String, Object, Array });
      aOk = true;
    } catch (_) {}
    check('F665a_carmel_skirts_survives_throwing_YZW_register', aOk, `aOk=${aOk}`);

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Float32Array, Float64Array, Uint32Array, Math, Number, String, Object, Array });
      try {
        m.exports.createTerrainSampler({ controlPoints: [{ e: 0, n: 0, z: 10 }], idwPower: Symbol('p') });
      } catch (e) {
        // Must throw RangeError cleanly, NOT TypeError: Cannot convert a Symbol value to a string!
        bOk = !!(e && e.name === 'RangeError');
      }
    } catch (_) {}
    check('F665b_carmel_skirts_symbol_idwPower_throws_clean_RangeError', bOk, `bOk=${bOk}`);

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Float32Array, Float64Array, Uint32Array, Math, Number, String, Object, Array });
      let threwNeg = false, threwHuge = false;
      try { m.exports.toTileLocalFloat32Positions({ length: -3 }, [0, 0, 0]); } catch (e) { threwNeg = !!(e && e.name === 'RangeError'); }
      try { m.exports.toTileLocalFloat32Positions({ length: 90000000 }, [0, 0, 0]); } catch (e) { threwHuge = !!(e && e.name === 'RangeError'); }
      cOk = threwNeg && threwHuge;
    } catch (_) {}
    check('F665c_carmel_skirts_toTileLocal_caps_negative_and_huge_length', cOk, `cOk=${cOk}`);
  }

  // ---- F666: adapters/19-ashdod-gis-layer13-heights.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/19-ashdod-gis-layer13-heights.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    const mkT = (onDisp) => ({
      Group: class { constructor() { this.children = []; this.userData = {}; } add(x) { this.children.push(x); } },
      BoxGeometry: class { dispose() { onDisp(); } },
      MeshStandardMaterial: class { dispose() { onDisp(); } },
      InstancedMesh: class { constructor(g, m, c) { this.geometry = g; this.material = m; this.count = c; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() { onDisp(); } },
      Object3D: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} },
      Color: class { setHex() {} },
    });

    try {
      const defs = [];
      const win = { YZW: { register(d) { defs.push(d); } }, THREE: mkT(() => {}) };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array });
      const frozenNode = { isMesh: true, userData: Object.freeze({ itmE: 166273.02, itmN: 634912.51 }) };
      defs[0].init({ scene: { add() {}, remove() {}, traverse(fn) { fn(frozenNode); throw new Error('trav boom'); } } });
      defs[0].dispose();
      aOk = defs.length === 1;
    } catch (_) {}
    check('F666a_gis_layer13_init_survives_frozen_userData_and_throwing_traverse', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let disp = 0;
      const win = { YZW: { register(d) { defs.push(d); } }, THREE: mkT(() => { disp++; }) };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array });
      defs[0].init({ scene: { add() { throw new Error('add boom'); }, remove() {}, traverse() {} } });
      bOk = disp >= 3; // geo + mat + instMesh disposed on scene.add throw!
    } catch (_) {}
    check('F666b_gis_layer13_disposes_gpu_when_scene_add_throws', bOk, `bOk=${bOk}`);

    try {
      const win = { YZW: { register() { throw new Error('reg boom'); } } };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array });
      cOk = true;
    } catch (_) {}
    check('F666c_gis_layer13_survives_throwing_YZW_register', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 157, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R157 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
