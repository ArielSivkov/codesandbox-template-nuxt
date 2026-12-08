'use strict';
/**
 * Deep Hunt Round 165 (l029):
 *  F695: maritime/src/ocean.js (synced 3x) — isolated dispose() across parent/geo/mat/uGrid/uNorm, isolated old uGrid.dispose() in setGrid(), Symbol-safe levels in createOcean()
 *  F696: maritime/src/port.js (synced 3x) — isolated dispose() across traverse/geos/mats/parent, non-string buoy colour tag guard (.split crash), throwing groundH guard in gH()
 *  F697: maritime/src/traffic.js (synced 3x) — isolated dispose() across cont/tank/yacht/wakes & parent, throwing seaHeight guard in poseOnWaves/update(), dirty/null pts guard on anch/fair
 *  F698: maritime/src/beach.js (synced 3x) — isolated dispose() across traverse/geos/mats/parent, throwing seaHeight guard in update(), throwing groundH guard in gH()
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R165_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh165_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const sb = { document: { createElementNS: () => ({}), createElement: () => ({}) }, performance: { now: () => 0 }, console };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'vendor/three.min.js'), 'utf8'), sb);
  const THREE = sb.THREE;

  const gridMod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/grid.js')).href + '?v=' + Date.now());
  const mkGrid = () => gridMod.buildGrid({
    x0: -400, z0: -400, nx: 17, nz: 17, cs: 50,
    classify: (x) => ({ land: x > 0, h: x > 0 ? 4 : -6 }),
  });

  // ---- F695: maritime/src/ocean.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/ocean.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    // F695a: dispose() survives throwing mesh.parent.remove & uGrid.dispose(), still disposing uNorm & nulling both
    try {
      const oc = mod.createOcean(THREE, { grid: mkGrid() });
      let normDisp = false;
      const origNorm = oc.uniforms.uNorm.value.dispose.bind(oc.uniforms.uNorm.value);
      oc.uniforms.uNorm.value.dispose = () => { normDisp = true; origNorm(); };
      oc.uniforms.uGrid.value.dispose = () => { throw new Error('uGrid-boom'); };
      oc.mesh.parent = { remove() { throw new Error('parent-boom'); } };
      oc.dispose();
      aOk = normDisp && oc.uniforms.uGrid.value === null && oc.uniforms.uNorm.value === null;
    } catch (_) {}

    // F695b: setGrid() replaces uGrid.value even if old uGrid.value.dispose() throws
    try {
      const oc = mod.createOcean(THREE, { grid: mkGrid() });
      const oldTex = oc.uniforms.uGrid.value;
      oldTex.dispose = () => { throw new Error('old-tex-boom'); };
      oc.setGrid(mkGrid());
      bOk = oc.uniforms.uGrid.value !== oldTex && oc.uniforms.uGrid.value !== null;
      oc.dispose();
    } catch (_) {}

    // F695c: createOcean() survives Symbol s/n in levels array
    try {
      const oc = mod.createOcean(THREE, { grid: mkGrid(), levels: [{ s: Symbol('s'), n: Symbol('n') }, { s: 10, n: 8 }] });
      cOk = !!oc && !!oc.mesh;
      if (oc) oc.dispose();
    } catch (_) {}

    check('F695a_ocean_dispose_isolated', aOk, aOk ? 'uNorm disposed & nulled despite parent/uGrid throws' : 'failed');
    check('F695b_ocean_setGrid_isolated', bOk, bOk ? 'setGrid installs new texture despite old dispose throw' : 'failed');
    check('F695c_ocean_symbol_levels', cOk, cOk ? 'Symbol s/n in levels guarded' : 'threw on Symbol');
  }

  // ---- F696: maritime/src/port.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/port.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    // F696a: dispose() still disposes remaining mats and removes group from parent when first geo.dispose throws
    try {
      const scene = new THREE.Scene();
      const port = mod.createPort(THREE, {
        grid: mkGrid(),
        features: [{ kind: 'buoy', pts: [[-100, 0]], tags: { 'seamark:buoy_lateral:colour': 'red' } }],
      });
      scene.add(port.group);
      let matDisp = false;
      port.group.traverse(o => {
        if (o.geometry) o.geometry.dispose = () => { throw new Error('geo-boom'); };
        if (o.material) { const orig = o.material.dispose.bind(o.material); o.material.dispose = () => { matDisp = true; orig(); }; }
      });
      port.dispose();
      aOk = matDisp && port.group.parent === null;
    } catch (_) {}

    // F696b: non-string buoy colour tag (number/Symbol/object) does not crash .split(';')
    try {
      const port = mod.createPort(THREE, {
        grid: mkGrid(),
        features: [
          { kind: 'buoy', pts: [[-100, 0]], tags: { 'seamark:buoy_lateral:colour': 123 } },
          { kind: 'buoy', pts: [[-120, 10]], tags: { 'seamark:buoy_cardinal:colour': Symbol('c') } },
        ],
      });
      bOk = !!port && port.stats.buoys === 2;
      if (port) port.dispose();
    } catch (_) {}

    // F696c: throwing groundH callback does not crash createPort()
    try {
      const port = mod.createPort(THREE, {
        grid: mkGrid(),
        groundH: () => { throw new Error('groundH-boom'); },
        features: [{ kind: 'light', pts: [[50, 0]], tags: {} }],
      });
      cOk = !!port && port.stats.lights === 1;
      if (port) port.dispose();
    } catch (_) {}

    check('F696a_port_dispose_isolated', aOk, aOk ? 'mats disposed & parent removed despite geo throw' : 'failed');
    check('F696b_port_nonstring_buoy_tag', bOk, bOk ? 'non-string buoy colour tag guarded' : 'threw on .split');
    check('F696c_port_throwing_groundH', cOk, cOk ? 'throwing groundH guarded in gH()' : 'threw');
  }

  // ---- F697: maritime/src/traffic.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/traffic.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    // F697a: dispose() still disposes wakes and removes group from parent when contMesh.geometry.dispose throws
    try {
      const scene = new THREE.Scene();
      const tr = mod.createTraffic(THREE, { features: [] });
      scene.add(tr.group);
      let wakesDisp = false;
      const cont = tr.group.children.find(c => c.name === 'ships-container');
      cont.geometry.dispose = () => { throw new Error('cont-geo-boom'); };
      const origW = tr.wakes.geometry.dispose.bind(tr.wakes.geometry);
      tr.wakes.geometry.dispose = () => { wakesDisp = true; origW(); };
      tr.dispose();
      aOk = wakesDisp && tr.group.parent === null;
    } catch (_) {}

    // F697b: update() survives throwing seaHeight() callback
    try {
      const tr = mod.createTraffic(THREE, {
        features: [{ kind: 'marina', pts: [[0, 0], [50, 0], [50, 50]] }],
        seaHeight: () => { throw new Error('seaH-boom'); },
      });
      tr.update(1.5, { x: 4, z: 0 });
      bOk = true;
      tr.dispose();
    } catch (_) {}

    // F697c: createTraffic(THREE, { oceanUniforms: null }) does not crash wakeMesh
    try {
      const tr = mod.createTraffic(THREE, { oceanUniforms: null, features: [] });
      tr.update(2.0, { x: 3, z: 1 });
      cOk = !!tr && !!tr.wakes;
      tr.dispose();
    } catch (_) {}

    check('F697a_traffic_dispose_isolated', aOk, aOk ? 'wakes disposed & parent removed despite contMesh throw' : 'failed');
    check('F697b_traffic_throwing_seaHeight', bOk, bOk ? 'throwing seaHeight guarded in poseOnWaves' : 'threw');
    check('F697c_traffic_null_oceanUniforms', cOk, cOk ? 'oceanUniforms: null guarded cleanly' : 'threw');
  }

  // ---- F698: maritime/src/beach.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/beach.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    const longGrid = () => gridMod.buildGrid({
      x0: -400, z0: -600, nx: 17, nz: 25, cs: 50,
      classify: (x) => ({ land: x > 0, h: x > 0 ? 4 : -6 }),
    });

    // F698a: dispose() still disposes mats & removes group from parent when first geo.dispose throws
    try {
      const scene = new THREE.Scene();
      const bch = mod.createBeach(THREE, { grid: longGrid() });
      scene.add(bch.group);
      let matDisp = false;
      bch.group.traverse(o => {
        if (o.geometry) o.geometry.dispose = () => { throw new Error('bch-geo-boom'); };
        if (o.material) { const orig = o.material.dispose.bind(o.material); o.material.dispose = () => { matDisp = true; orig(); }; }
      });
      bch.dispose();
      aOk = matDisp && bch.group.parent === null;
    } catch (_) {}

    // F698b: update() survives throwing seaHeight() callback
    try {
      const bch = mod.createBeach(THREE, { grid: longGrid(), seaHeight: () => { throw new Error('bch-sea-boom'); } });
      bch.update(1.0, { swash: 0.6, lit: 0.9 });
      bOk = bch.swimmers.length > 0;
      bch.dispose();
    } catch (_) {}

    // F698c: createBeach() survives throwing groundH() callback
    try {
      const bch = mod.createBeach(THREE, { grid: longGrid(), groundH: () => { throw new Error('bch-gh-boom'); } });
      cOk = !!bch && bch.towers.length > 0;
      if (bch) bch.dispose();
    } catch (_) {}

    check('F698a_beach_dispose_isolated', aOk, aOk ? 'mats disposed & parent removed despite geo throw' : 'failed');
    check('F698b_beach_throwing_seaHeight', bOk, bOk ? 'throwing seaHeight guarded in beach.update()' : 'threw');
    check('F698c_beach_throwing_groundH', cOk, cOk ? 'throwing groundH guarded in beach gH()' : 'threw');
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 165, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  console.log(`DEEP_HUNT_R165_${PHASE.toUpperCase()}: ${passed}/${checks.length} PASS (failed=${failed})`);
  if (PHASE === 'after' && failed > 0) process.exit(1);
})();
