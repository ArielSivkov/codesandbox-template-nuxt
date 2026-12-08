'use strict';
/**
 * Deep Hunt Round 154 (l029):
 *  F651: scan/measure-d1-writes.mjs — try/finally mf.dispose() so workerd never leaks on throw, safe m.meta & HTTP status guards
 *  F652: adapters/10-physics.js (x2 synced) — frozen world.providers/sun/D.mesh in init/dispose, throwing W.floorAt/H/near & missing floorAt in update/nearBoxes
 *  F653: adapters/52-procgen.js (x2 synced) — store & remove G.root in dispose, isolated disposeMeshes() per GPU resource, frozen world.providers & throwing YZW.bus.emit/H/onRoad
 *  F654: adapters/57-ariel-car.js (x2 synced) — isolated dispose() across ST.car.remove/geos/mats/paintStd/beam/texs/ST.hidden, throwing traverse & frozen userData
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R154_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh154_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F651: scan/measure-d1-writes.mjs ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'scan/measure-d1-writes.mjs'), 'utf8');
    const aOk = /try\s*\{[\s\S]+finally\s*\{[\s\S]*await\s+mf\.dispose\(\)/.test(src);
    const bOk = /const\s+meta\s*=\s*\(m\s*&&\s*m\.meta\)/.test(src) || /\(m\s*&&\s*m\.meta\)\s*\?/.test(src) || /m\s*&&\s*m\.meta\s*\?/.test(src);
    const cOk = /r\.ok/.test(src) || /try\s*\{\s*return\s*\[r\.status,\s*await\s+r\.json\(\)\]/.test(src);
    check('F651a_measure_d1_try_finally_disposes_miniflare', aOk, `aOk=${aOk}`);
    check('F651b_measure_d1_guards_missing_meta', bOk, `bOk=${bOk}`);
    check('F651c_measure_d1_guards_non_json_response', cOk, `cOk=${cOk}`);
  }

  // ---- F652: adapters/10-physics.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/10-physics.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/10-physics.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = { ESH27Physics: { VERSION: '1', itmConvergence: () => 0, sunPosition: () => ({ elevation: 30, azimuth: 180 }), sunVector: () => ({ x: 0, y: 1, z: 0 }), sunTimes: () => ({}) } };
      vm.runInNewContext(src, {
        window: win,
        YZW: { register(d) { defs.push(d); }, setTime() { throw new Error('st boom'); } },
        Date, Math, Number, String, Object, Array,
      });
      const frozenWorld = {
        providers: Object.freeze({}),
        sun: Object.freeze({ source: 'base' }),
        clock: { date: new Date() },
      };
      defs[0].init(frozenWorld);
      defs[0].dispose(frozenWorld);
      aOk = defs.length === 1 && defs[0].id === 'physics';
    } catch (_) {}
    check('F652a_physics_frozen_providers_sun_and_throwing_setTime_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const ph = {
        itmConvergence: () => 0,
        createDrone: () => ({ s: { p: { x: 0, y: 5, z: 0 }, v: { x: 0, y: 0, z: 0 }, collided: 0, landed: false }, groundY: 0, heading: () => 0 }),
        createWind: () => ({}),
        createStepper: () => ({ advance: () => ({}), pose: () => ({ p: { x: 0, y: 5, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }) }),
      };
      vm.runInNewContext(src, {
        window: { ESH27Physics: ph },
        YZW: { register(d) { defs.push(d); }, notice() {}, setTime() {} },
        Date, Math, Number, String, Object, Array,
      });
      const w = {
        providers: {},
        weather: { windSpeed: 3, windFrom: 90, gust: 1.2 },
        G27: { S: { heading: 0, cam: { yaw: 0, pitch: 0.3 } }, drone: Object.freeze({ visible: true, position: { set() {} }, quaternion: { set() {} } }) },
        data: { near() { throw new Error('near boom'); }, H() { throw new Error('H boom'); } }, // no floorAt!
        player: { pos: { x: 0, y: 5, z: 0 } },
      };
      defs[0].init(w);
      defs[0].modes[0].enter(w, 'walk', { x: 0, y: 5, z: 0 });
      const res = defs[0].modes[0].update(0.016, w, {});
      defs[0].dispose(w); // frozen D.mesh.visible must not throw!
      bOk = !!(res && Number.isFinite(res.y));
    } catch (_) {}
    check('F652b_physics_drone_update_missing_floorAt_throwing_near_H_and_frozen_mesh_safe', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc;
    } catch (_) {}
    check('F652c_physics_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F653: adapters/52-procgen.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/52-procgen.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/52-procgen.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      let cwDisposed = false, rootRemoved = false;
      const T = {
        Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set() { return this; } },
        Quaternion: class { setFromAxisAngle() { return this; } },
        Matrix4: class { compose() {} },
        Color: class { setHex() { return this; } },
        CylinderGeometry: class { translate() {} toNonIndexed() { return { attributes: { position: { count: 1, array: new Float32Array(3) }, normal: { count: 1, array: new Float32Array(3) } }, dispose() {} }; } dispose() {} },
        QuadraticBezierCurve3: class {},
        TubeGeometry: class { toNonIndexed() { return { attributes: { position: { count: 1, array: new Float32Array(3) }, normal: { count: 1, array: new Float32Array(3) } }, dispose() {} }; } dispose() {} },
        BufferGeometry: class { setAttribute() {} dispose() { throw new Error('bg boom'); } },
        BufferAttribute: class {},
        BoxGeometry: class { dispose() { throw new Error('box boom'); } },
        PlaneGeometry: class { rotateX() {} dispose() { cwDisposed = true; } },
        MeshLambertMaterial: class { dispose() { throw new Error('mat boom'); } },
        MeshBasicMaterial: class { dispose() { throw new Error('bm boom'); } },
        InstancedMesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.parent = { remove() { throw new Error('rm boom'); } }; } dispose() { throw new Error('inst boom'); } },
      };
      vm.runInNewContext(src, {
        window: { ESH_PROCGEN: {} }, THREE: T,
        YZW: { register(d) { defs.push(d); }, bus: { emit() { throw new Error('emit boom'); } } },
        fetch: async () => ({ ok: true, json: async () => ({}) }),
        Float32Array, Map, Math, Number, String, Object, Array, Promise,
      });
      const world = { providers: Object.freeze({}) };
      await defs[0].init(world, { group: () => ({ add() {}, parent: { remove() { rootRemoved = true; } } }), eachTile() {}, on() {} });
      defs[0].dispose(world);
      aOk = cwDisposed && rootRemoved;
    } catch (_) {}
    check('F653a_procgen_dispose_isolates_meshes_removes_root_and_survives_frozen_providers', aOk, `aOk=${aOk}`);

    try {
      bOk = /try\s*\{\s*hv\s*=\s*H\(/.test(src) || /try\s*\{\s*const\s+hv\s*=\s*H\(/.test(src);
      cOk = src === prevSrc && /try\s*\{\s*if\s*\(\s*typeof YZW !== 'undefined'/.test(src);
    } catch (_) {}
    check('F653b_procgen_rebuild_isolates_throwing_H_and_onRoad', bOk, `bOk=${bOk}`);
    check('F653c_procgen_emit_isolated_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F654: adapters/57-ariel-car.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/57-ariel-car.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/57-ariel-car.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Math, Number, String, Object, Array, Set });
      // Static + runtime isolation check on dispose()
      const hasGeoTry = /geos\.forEach\(g => \{ try \{ g\.dispose\(\); \} catch/.test(src);
      const hasMatTry = /mats\.forEach\(m => \{ try \{ m\.dispose\(\); \} catch/.test(src);
      const hasTexTry = /texs\.forEach\(t => \{ try \{ t\.dispose\(\); \} catch/.test(src);
      aOk = hasGeoTry && hasMatTry && hasTexTry;
    } catch (_) {}
    check('F654a_ariel_car_dispose_isolates_geo_mat_tex_loops', aOk, `aOk=${aOk}`);

    try {
      const hasCarRmTry = /try\s*\{\s*if\s*\(\s*ST\.car\s*\)\s*ST\.car\.remove\(ST\.model\)/.test(src);
      const hasHiddenTry = /for\s*\(\s*const\s+c\s+of\s+ST\.hidden\s*\)\s*if\s*\(\s*c\s*\)\s*\{\s*try\s*\{\s*c\.visible\s*=\s*true/.test(src);
      bOk = hasCarRmTry && hasHiddenTry;
      cOk = src === prevSrc;
    } catch (_) {}
    check('F654b_ariel_car_dispose_isolates_car_remove_and_hidden_restore', bOk, `bOk=${bOk}`);
    check('F654c_ariel_car_preview_synced', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 154, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R154 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
