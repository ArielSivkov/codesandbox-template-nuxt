#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const WORLD = path.join(ROOT, 'twin/integration/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R129_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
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
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
    await page.waitForTimeout(2500);
    const ok = await page.evaluate(() => ({
      faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0,
      hasNegev: !!window.ESHNegevBiome,
      hasMiss: !!window.ESH27_MissionB,
      hasBina: !!window.ESHBinaBonah,
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh129_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0 && ok.hasNegev && ok.hasMiss && ok.hasBina,
      JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F551: adapters/19-ashdod-gis-layer13-heights.js ----
  {
    const p = path.join(WORLD, 'adapters/19-ashdod-gis-layer13-heights.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src19 = fs.readFileSync(p, 'utf8');

    const recs = mod.getEmbeddedRecords();
    const frozen = Object.isFrozen(mod) && Object.isFrozen(recs) && Object.isFrozen(recs[0]);
    check('F551a_gis_heights_exports_and_records_frozen', frozen, `frozen=${frozen}`);

    // F551b: Symbol inputs to sampleToItm, itmToSample, queryNearest, computeSolarVector, computeWinterSolsticeInsolation
    let symOk = false;
    try {
      const a = mod.sampleToItm(Symbol('e'), Symbol('n'));
      const b = mod.itmToSample(Symbol('e'), Symbol('n'));
      const c = mod.queryNearest(Symbol('e'), Symbol('n'));
      const d = mod.computeSolarVector(Symbol('d'), Symbol('h'));
      const e = mod.computeWinterSolsticeInsolation(Symbol('e'), Symbol('n'));
      symOk = a === null && b === null && c === null && d && Number.isFinite(d.elevationDeg) && e && e.sunHoursDec21 === 0;
    } catch (_) { symOk = false; }
    check('F551b_gis_heights_symbol_inputs_safe', symOk, `symOk=${symOk}`);

    // F551c: UMD init/dispose survive frozen root, frozen world, frozen group.userData & throwing remove
    let frzOk = false;
    try {
      let reg = null;
      const fakeT = { Group: class { constructor() { this.userData = Object.freeze({}); } add() {} } };
      const frzRoot = Object.freeze({ THREE: fakeT, YZW: { register(s) { reg = s; } } });
      vm.runInNewContext(src19, { window: frzRoot, globalThis: frzRoot, Object, Number, Math, Array, Date });
      const frzW = Object.freeze({ scene: { add() {}, remove() { throw new Error('rm_boom'); } } });
      if (reg) { reg.init(frzW); reg.dispose(frzW); }
      frzOk = !!reg;
    } catch (_) { frzOk = false; }
    check('F551c_gis_heights_frozen_root_world_dispose_safe', frzOk, `frzOk=${frzOk}`);
  }

  // ---- F552: adapters/34-negev-desert-biome.js ----
  {
    const p = path.join(WORLD, 'adapters/34-negev-desert-biome.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    check('F552a_negev_biome_exports_frozen', Object.isFrozen(mod), `frozen=${Object.isFrozen(mod)}`);

    // F552b: generateWadiFloraPlacements survives Symbol in wadiPolylineItm
    let symWadiOk = false;
    try {
      const res = mod.generateWadiFloraPlacements({
        tileE_km: 180, tileN_km: 572, maxInstances: 8,
        wadiPolylineItm: [[Symbol('x'), 572100], [180500, Symbol('y')], [180200, 572200]]
      });
      symWadiOk = Array.isArray(res);
    } catch (_) { symWadiOk = false; }
    check('F552b_negev_biome_wadi_symbol_safe', symWadiOk, `symWadiOk=${symWadiOk}`);

    // F552c: applyNegevLookToWorld & disposeNegevLookFromWorld survive frozen world/biome/fog
    let frzWorldOk = false;
    try {
      const frzW = Object.freeze({ biome: Object.freeze({}), fog: Object.freeze({ density: 0.001 }) });
      const st = mod.applyNegevLookToWorld(frzW, {});
      mod.disposeNegevLookFromWorld(frzW);
      frzWorldOk = st && Number.isFinite(st.fogBeta);
    } catch (_) { frzWorldOk = false; }
    check('F552c_negev_biome_frozen_world_safe', frzWorldOk, `frzWorldOk=${frzWorldOk}`);
  }

  // ---- F553: adapters/60-missions-and-avatar-style.js ----
  {
    const p = path.join(WORLD, 'adapters/60-missions-and-avatar-style.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);

    const frozen = Object.isFrozen(mod) && Object.isFrozen(mod.ADAPTER_SPEC);
    check('F553a_missions_exports_frozen', frozen, `frozen=${frozen}`);

    // F553b: countObjectTriangles survives Symbol geometry count & throwing traverse
    let triSafe = false;
    try {
      const c1 = mod.countObjectTriangles({ traverse(fn) { fn({ isMesh: true, geometry: { index: { count: Symbol('n') } } }); } });
      const c2 = mod.countObjectTriangles({ traverse() { throw new Error('trav_boom'); } });
      triSafe = c1 === 0 && c2 === 0;
    } catch (_) { triSafe = false; }
    check('F553b_missions_triangle_count_symbol_and_throw_safe', triSafe, `triSafe=${triSafe}`);

    // F553c: ADAPTER_SPEC.dispose isolates throwing scene.remove & completes GPU dispose
    let dispOk = false;
    try {
      let geoDisposed = 0;
      const fakeT = {
        Group: class { constructor() { this.position = { x: 0, y: 0, z: 0, set() {} }; this.children = []; } add(...a) { this.children.push(...a); } traverse(fn) { fn(this); this.children.forEach(c => c && (c.traverse ? c.traverse(fn) : fn(c))); } },
        CylinderGeometry: class { translate() {} clone() { return this; } dispose() { geoDisposed++; } },
        BoxGeometry: class { translate() {} dispose() { geoDisposed++; } },
        SphereGeometry: class { translate() {} dispose() { geoDisposed++; } },
        MeshStandardMaterial: class { dispose() {} },
        Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.isMesh = true; this.position = { set() {} }; this.rotation = { x: 0, y: 0, z: 0 }; } },
        InstancedMesh: class { constructor(g, m, n) { this.geometry = g; this.material = m; this.count = n; this.isInstancedMesh = true; this.instanceMatrix = {}; } setMatrixAt() {} dispose() { geoDisposed++; } },
        Object3D: class { constructor() { this.position = { set() {} }; this.matrix = {}; } updateMatrix() {} }
      };
      const w = { THREE: fakeT, data: { H() { throw new Error('H_boom'); }, tiles: new Map() }, scene: { add() {}, remove() { throw new Error('rm_boom'); } } };
      mod.ADAPTER_SPEC.init(w);
      mod.ADAPTER_SPEC.dispose(w);
      dispOk = geoDisposed > 0;
    } catch (_) { dispOk = false; }
    check('F553c_missions_init_H_throw_and_dispose_isolation', dispOk, `dispOk=${dispOk}`);
  }

  // ---- F554: adapters/65-bina-bonah-assets.js ----
  {
    const p = path.join(WORLD, 'adapters/65-bina-bonah-assets.js');
    const src65 = fs.readFileSync(p, 'utf8');

    // Run in isolated VM window
    function load65(win) {
      vm.runInNewContext(src65, { window: win, Object, Number, Math, Array, Set });
    }

    // F554a: CATALOG & window.ESHBinaBonah frozen
    let catFrozen = false;
    try {
      let reg = null;
      const win = { YZW: { register(s) { reg = s; } } };
      load65(win);
      reg.init({});
      catFrozen = Object.isFrozen(win.ESHBinaBonah)
        && Object.isFrozen(win.ESHBinaBonah.catalog)
        && Object.isFrozen(win.ESHBinaBonah.catalog[0]);
    } catch (_) { catFrozen = false; }
    check('F554a_bina_catalog_and_api_frozen', catFrozen, `catFrozen=${catFrozen}`);

    // F554b: spawnInScene survives frozen group.userData & throwing scene.add
    let spawnSafe = false;
    try {
      let reg = null;
      const fakeT = {
        Group: class { constructor() { this.userData = Object.freeze({}); this.position = { set() {} }; this.children = []; } add(c) { this.children.push(c); } },
        BoxGeometry: class { dispose() {} },
        MeshStandardMaterial: class { dispose() {} },
        Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { y: 0 }; } }
      };
      const win = { THREE: fakeT, YZW: { register(s) { reg = s; } } };
      load65(win);
      reg.init({ scene: { add() { throw new Error('add_boom'); } } });
      const res = win.ESHBinaBonah.spawnInScene('BL-01', 1, 2, 3);
      spawnSafe = res != null;
    } catch (_) { spawnSafe = false; }
    check('F554b_bina_spawn_frozen_userdata_and_add_throw_safe', spawnSafe, `spawnSafe=${spawnSafe}`);

    // F554c: dispose() isolates throwing mesh dispose so remaining spawned meshes still dispose
    let dispIsoOk = false;
    try {
      let reg = null, secondDisposed = false, nSpawn = 0;
      const fakeT = {
        Group: class {
          constructor() {
            const idx = ++nSpawn;
            this.userData = {}; this.position = { set() {} }; this.children = [];
            this.traverse = (fn) => {
              if (idx === 1) throw new Error('mesh1_boom');
              secondDisposed = true;
              this.children.forEach(fn);
            };
          }
          add(c) { this.children.push(c); }
        },
        BoxGeometry: class { dispose() {} },
        MeshStandardMaterial: class { dispose() {} },
        Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { y: 0 }; } }
      };
      const win = { THREE: fakeT, YZW: { register(s) { reg = s; } } };
      load65(win);
      const w = { scene: { add() {}, remove() {} } };
      reg.init(w);
      win.ESHBinaBonah.spawnInScene('BL-01', 0, 0, 0);
      win.ESHBinaBonah.spawnInScene('BL-02', 5, 0, 0);
      reg.dispose(w);
      dispIsoOk = secondDisposed && win.ESHBinaBonah === null;
    } catch (_) { dispIsoOk = false; }
    check('F554c_bina_dispose_isolates_per_mesh_throw', dispIsoOk, `dispIsoOk=${dispIsoOk}`);
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R129 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
