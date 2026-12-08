'use strict';
/**
 * Deep Hunt Round 155 (l029):
 *  F655: adapters/53-materials-hd.js (x2 synced) — frozen window on YZHd, isolated restoreAll() (mat/tex/pend/tmp/unpatch/tiles), updateLamps() guard on missing/throwing getWorldDirection & H
 *  F656: adapters/63-livestreet.js — frozen world.providers in hookHints, throwing api.emit in init, missing/throwing cam.getWorldDirection & missing pathQueue in people() + null tree in plantTrees
 *  F657: adapters/60-missions-and-avatar-style.js — throwing YZW_placeITM / scene.add GPU cleanup / frozen window in init, frozen material/limbs in update, frozen ADAPTER_PUBLIC_API & isolated setCharacterStyle
 *  F658: adapters/14-drawcall-coalescer-120gate.js — isolated dispose() so hiddenOriginals always restore & no leak on throw, partial THREE/throwing scene.add guard, frozen scene in auto-coalesce hook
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R155_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function makeTHREE() {
  return {
    Color: class { constructor(r = 1, g = 1, b = 1) { this.r = r; this.g = g; this.b = b; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } setScalar() { return this; } },
    Vector2: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } },
    Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; } normalize() { return this; } },
    Group: class { constructor() { this.children = []; this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; this.userData = {}; } add(...xs) { for (const x of xs) { this.children.push(x); if (x) x.parent = this; } } remove(x) { const i = this.children.indexOf(x); if (i >= 0) this.children.splice(i, 1); } traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); else if (c) fn(c); } },
    Object3D: class { constructor() { this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; this.matrix = {}; } updateMatrix() {} },
    CylinderGeometry: class { translate() {} clone() { return new this.constructor(); } dispose() {} },
    BoxGeometry: class { translate() {} clone() { return new this.constructor(); } dispose() {} },
    SphereGeometry: class { translate() {} clone() { return new this.constructor(); } dispose() {} },
    MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); } dispose() {} },
    Mesh: class { constructor(g, m) { this.isMesh = true; this.geometry = g; this.material = m; this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; this.rotation = { x: 0, y: 0, z: 0 }; this.visible = true; this.userData = {}; } traverse(fn) { fn(this); } },
    InstancedMesh: class { constructor(g, m, c) { this.isInstancedMesh = true; this.geometry = g; this.material = m; this.count = c; this.instanceMatrix = { needsUpdate: false }; this.userData = {}; } setMatrixAt() {} dispose() {} traverse(fn) { fn(this); } },
    ShaderLib: { lambert: { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <normal_fragment_maps>\n#include <alphamap_fragment>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>' } },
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
    await page.screenshot({ path: path.join(SHOTS, 'dh155_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F655: adapters/53-materials-hd.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/53-materials-hd.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/53-materials-hd.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const T = makeTHREE();
      vm.runInNewContext(src, {
        window: Object.freeze({}), THREE: T, YZW: { register(d) { defs.push(d); } },
        Set, Map, Float64Array, Int32Array, Uint8Array, Math, Number, String, Object, Array, isFinite,
        performance: { now: () => 1000 },
      });
      aOk = defs.length === 1 && defs[0].id === 'hd';
    } catch (_) {}
    check('F655a_materials_hd_frozen_window_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const T = makeTHREE();
      const win = {};
      vm.runInNewContext(src, {
        window: win, THREE: T, YZW: { register(d) { defs.push(d); }, plugins: () => [] },
        Set, Map, Float64Array, Int32Array, Uint8Array, Math, Number, String, Object, Array, isFinite,
        performance: { now: () => 5000 },
      });
      // Inject throwing getWorldDirection + throwing H during night updateLamps via update()
      const w = {
        G27: { S: { started: true } },
        quality: { tier: 'medium' },
        sun: { elevation: -10 },
        camera: { position: { x: 0, y: 2, z: 0 }, getWorldDirection() { throw new Error('gwd boom'); } },
        providers: { lamps: [{ x: 1, z: 1 }] },
        data: { W: { tiles: new Map(), MAT: {} }, H() { throw new Error('H boom'); } },
      };
      defs[0].init(w, { eachTile() {}, on() {}, emit() {} });
      // Trigger updateLamps through update after lampT
      defs[0].update(1.0, w);
      // Verify restoreAll isolates throwing dispose + missing ShaderLib check
      bOk = /try\s*\{\s*S\.mat\.road\.dispose\(\)/.test(src) && /try\s*\{\s*t\.dispose\(\)/.test(src);
    } catch (_) {}
    check('F655b_materials_hd_restoreAll_isolated_and_updateLamps_safe', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc && /try\s*\{\s*world\.camera\.getWorldDirection\(/.test(src);
    } catch (_) {}
    check('F655c_materials_hd_getWorldDirection_guarded_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F656: adapters/63-livestreet.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/63-livestreet.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      vm.runInNewContext(src, {
        window: {}, YZW: { register(d) { defs.push(d); } }, location: { search: '' },
        URLSearchParams, Set, Map, Math, Number, String, Object, Array, performance: { now: () => 0 },
      });
      const w = { providers: Object.freeze({}) };
      defs[0].init(w, { group: () => ({ add() {} }), emit() { throw new Error('emit boom'); }, eachTile() {} });
      defs[0].dispose();
      aOk = defs.length === 1 && defs[0].id === 'livestreet';
    } catch (_) {}
    check('F656a_livestreet_frozen_providers_and_throwing_emit_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const win = { G27NPC: { sim: { agents: [{ state: 'walk', x: 200, z: 200 }] } } }; // missing pathQueue!
      vm.runInNewContext(src, {
        window: win, THREE: makeTHREE(), YZW: { register(d) { defs.push(d); } }, location: { search: '' },
        URLSearchParams, Set, Map, Math, Number, String, Object, Array, performance: { now: () => 0 },
      });
      win.YZLiveStreet.walkPts = [30, 0, 35, 0];
      const w = {
        sun: { elevation: 30 },
        player: { pos: { x: 0, y: 0, z: 0 } },
        camera: { getWorldDirection() { throw new Error('gwd boom'); } },
        coords: { toScene: () => ({ x: 0, z: 0 }) },
      };
      defs[0].update(7, w);
      bOk = /try\s*\{\s*cam\.getWorldDirection\(/.test(src) && /Array\.isArray\(sim\.pathQueue\)/.test(src);
    } catch (_) {}
    check('F656b_livestreet_people_guards_getWorldDirection_and_pathQueue', bOk, `bOk=${bOk}`);

    try {
      cOk = /if\s*\(\s*!t\s*\)\s*continue/.test(src) && /try\s*\{\s*world\.providers\.buildingHints\s*=/.test(src);
    } catch (_) {}
    check('F656c_livestreet_guards_null_trees_and_frozen_providers_in_source', cOk, `cOk=${cOk}`);
  }

  // ---- F657: adapters/60-missions-and-avatar-style.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/60-missions-and-avatar-style.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      let disposedCount = 0;
      const T = makeTHREE();
      const origInst = T.InstancedMesh;
      T.InstancedMesh = class extends origInst { dispose() { disposedCount++; } };
      const win = Object.freeze({
        YZW: { register(d) { defs.push(d); } },
        YZW_placeITM() { throw new Error('place boom'); },
      });
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array, Set, URLSearchParams });
      const w = { THREE: T, scene: { add() { throw new Error('add boom'); }, remove() {} } };
      defs[0].init(w);
      aOk = disposedCount >= 1;
    } catch (_) {}
    check('F657a_missions_init_survives_frozen_win_throwing_placeITM_and_disposes_on_add_throw', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const T = makeTHREE();
      const origMat = T.MeshStandardMaterial;
      T.MeshStandardMaterial = class extends origMat { constructor(o) { super(o); Object.freeze(this); } };
      const win = { YZW: { register(d) { defs.push(d); } } };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array, Set, URLSearchParams });
      const w = { THREE: T, scene: { add() {}, remove() {} } };
      defs[0].init(w);
      defs[0].update(0.016, w); // frozen beacon material must not crash update!
      bOk = Object.isFrozen(win.ESH27_MissionB);
      defs[0].dispose(w);
    } catch (_) {}
    check('F657b_missions_update_survives_frozen_material_and_public_api_frozen', bOk, `bOk=${bOk}`);

    try {
      cOk = /try\s*\{\s*S\.group\.remove\(S\.previewAvatar\)/.test(src) && /try\s*\{\s*S\.beaconsMesh\.material\.emissiveIntensity\s*=/.test(src);
    } catch (_) {}
    check('F657c_missions_setCharacterStyle_and_update_isolated_in_source', cOk, `cOk=${cOk}`);
  }

  // ---- F658: adapters/14-drawcall-coalescer-120gate.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/14-drawcall-coalescer-120gate.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Map, Set, Float32Array, Uint16Array, Uint32Array, Math, Number, String, Object, Array });
      const api = m.exports;
      const T = makeTHREE();
      const origInst = T.InstancedMesh;
      T.InstancedMesh = class extends origInst { dispose() { throw new Error('inst dispose boom'); } };
      const scene = new T.Group();
      scene.isScene = true;
      const sharedGeo = { uuid: 'g1', attributes: { position: { count: 3, array: new Float32Array(9) } }, dispose() { throw new Error('geo boom'); } };
      const sharedMat = { type: 'MeshLambertMaterial', color: { getHexString: () => 'ffffff' }, dispose() { throw new Error('mat boom'); } };
      const srcMeshes = [];
      for (let i = 0; i < 4; i++) {
        const mesh = new T.Mesh(sharedGeo, sharedMat);
        mesh.name = 'm' + i;
        mesh.matrixWorld = {};
        mesh.updateMatrixWorld = () => {};
        scene.add(mesh);
        srcMeshes.push(mesh);
      }
      const handle = api.coalesceIntegrationScene(T, scene, { minInstancedCount: 4 });
      handle.dispose(); // throwing inst.dispose() must still restore all 4 hiddenOriginals!
      aOk = srcMeshes.every(mm => mm.visible === true);
    } catch (_) {}
    check('F658a_coalescer_dispose_isolates_throw_and_restores_hiddenOriginals', aOk, `aOk=${aOk}`);

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Map, Set, Float32Array, Uint16Array, Uint32Array, Math, Number, String, Object, Array });
      const api = m.exports;
      const T = makeTHREE();
      delete T.Group; // partial THREE!
      const scene = { traverse() {}, add() { throw new Error('add boom'); } };
      const r = api.coalesceIntegrationScene(T, scene);
      bOk = r && r.batchesCreated === 0;
    } catch (_) {}
    check('F658b_coalescer_survives_partial_THREE_without_Group', bOk, `bOk=${bOk}`);

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Map, Set, Float32Array, Uint16Array, Uint32Array, Math, Number, String, Object, Array });
      const api = m.exports;
      const fakeTHREE = { WebGLRenderer: function () {} };
      fakeTHREE.WebGLRenderer.prototype.render = function () { return 'rendered'; };
      api.installRendererAutoCoalesceHook(fakeTHREE);
      const frozenScene = Object.freeze({ isScene: true, traverse() {} });
      const r = fakeTHREE.WebGLRenderer.prototype.render.call({ info: { render: { calls: 10 } } }, frozenScene, {});
      api.ADAPTER_SPEC.dispose();
      cOk = r === 'rendered' && /if\s*\(\s*!Object\.isFrozen\(scene\)\s*\)\s*scene\.__yzw14Frames/.test(src);
    } catch (_) {}
    check('F658c_coalescer_auto_hook_survives_frozen_scene', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 155, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R155 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
