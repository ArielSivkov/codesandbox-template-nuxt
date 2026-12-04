#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt Round 50 (--before / --after):
 *   F235: integration/world/host/host.js (clamp NaN, prototype lookup setTier('toString')/MODE_PLUGIN_HINT/savedMode, notice(msg,null), setTime(null)/setWeather(null), setShabbat('bogus'), placeAt(NaN), flyCam(null|dur=0), bus.on(ev,null), syncURL finite)
 *   F236: adapters/53-materials-hd.js (nightK/updateLamps/update/scanGround/H.reload/applyTier sparse world & NaN params guards)
 *   F237: adapters/12-phys2-core-fixes.js & 19-ashdod-gis-layer13-heights.js (clamp NaN, phys2CollideAdapter(null), patchedMoveFoot(state,null), sampleToItm/itmToSample(NaN), dispose resets patchedMeshCount)
 *   F238: adapters/05-safety.js, 20-weather.js, 52-procgen.js, 56-assets.js (sparse world/null init/hudPanels(null)/camera.position null/non-finite tile coords/GLTFLoader missing)
 *   Live browser check on /integration/world/index.html
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../..'); // twin/
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R50_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

const results = { mode: MODE, ts: new Date().toISOString(), groups: {}, findings: [], browser: null };
function rec(group, name, ok, detail) {
  if (!results.groups[group]) results.groups[group] = { pass: 0, fail: 0, checks: [] };
  const g = results.groups[group];
  if (ok) g.pass++; else { g.fail++; results.findings.push({ group, name, detail }); }
  g.checks.push({ name, ok, detail: detail || '' });
}

function makeThreeMock() {
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
  class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; } normalize() { return this; } }
  class Quat { setFromAxisAngle() { return this; } set() { return this; } }
  class Mat4 { compose() { return this; } }
  class Color { constructor(r = 1, g = 1, b = 1) { this.r = typeof r === 'number' ? r : 0.5; this.g = g; this.b = b; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } setHex() { return this; } setScalar() { return this; } }
  class Attr { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; this.needsUpdate = false; } }
  class Geo { constructor() { this.attributes = {}; this.disposed = false; } setAttribute(k, v) { this.attributes[k] = v; } rotateX() {} translate() {} toNonIndexed() { return this; } dispose() { this.disposed = true; } }
  class Mat { constructor(o) { Object.assign(this, o || {}); this.disposed = false; } dispose() { this.disposed = true; } }
  class Obj {
    constructor() { this.children = []; this.position = new Vec3(); this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = new Mat4(); this.userData = {}; this.visible = true; this.parent = null; }
    add(...a) { for (const c of a) if (c) { c.parent = this; this.children.push(c); } }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
    updateMatrix() {}
    traverse(fn) { fn(this); for (const c of this.children.slice()) { if (c.traverse) c.traverse(fn); else fn(c); } }
  }
  class InstancedMesh extends Obj {
    constructor(g, m, c) { super(); this.geometry = g; this.material = m; this.count = c || 0; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.disposed = false; }
    setMatrixAt() {} setColorAt() {} computeBoundingSphere() {} dispose() { this.disposed = true; }
  }
  const lambert = {
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <map_fragment>\n#include <alphamap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>',
  };
  return {
    Vector2: Vec2, Vector3: Vec3, Quaternion: Quat, Matrix4: Mat4, Color,
    BufferGeometry: Geo, PlaneGeometry: Geo, CylinderGeometry: Geo, BoxGeometry: Geo, TubeGeometry: Geo,
    QuadraticBezierCurve3: class {},
    BufferAttribute: Attr, MeshBasicMaterial: Mat, MeshLambertMaterial: Mat, MeshStandardMaterial: Mat,
    Object3D: Obj, Group: Obj, InstancedMesh,
    ShaderLib: { lambert },
  };
}

// =========================================================================
// GROUP 1 (F235): integration/world/host/host.js
// =========================================================================
(function testHostJs() {
  const G = 'F235_host_js';
  const src = fs.readFileSync(path.join(WORLD, 'host/host.js'), 'utf8');
  rec(G, 'clamp guards NaN', /const\s+clamp\s*=\s*\(x,\s*a,\s*b\)\s*=>\s*!Number\.isFinite\(x\)/.test(src), 'clamp(NaN) returns NaN');
  rec(G, 'setTier/applyTier/MODE_PLUGIN_HINT/savedMode use hasOwn guard', /hasOwn\(TIERS,\s*setting\)|hasOwnProperty\.call\(TIERS,\s*setting\)/.test(src) && /hasOwn\(TIERS,\s*t\)|hasOwnProperty\.call\(TIERS,\s*t\)/.test(src) && /hasOwn\(MODE_PLUGIN_HINT|hasOwnProperty\.call\(MODE_PLUGIN_HINT/.test(src), 'prototype lookup in TIERS / MODE_PLUGIN_HINT');
  rec(G, 'notice/setTime/setWeather/setShabbat guard null & invalid values', /o\s*=\s*\(o\s*&&\s*typeof\s+o\s*===\s*'object'\)/.test(src) && /function\s+setTime\s*\(o\)\s*\{\s*if\s*\(!o\s*\|\|\s*typeof\s+o\s*!==\s*'object'\)\s*return/.test(src) && /function\s+setWeather\s*\(o\)\s*\{\s*if\s*\(!o\s*\|\|\s*typeof\s+o\s*!==\s*'object'\)\s*return/.test(src) && /function\s+setShabbat\s*\(v\)\s*\{\s*if\s*\(v\s*!==\s*'auto'\s*&&\s*v\s*!==\s*'on'\s*&&\s*v\s*!==\s*'off'\)\s*return/.test(src), 'missing null/enum guards in notice/setTime/setWeather/setShabbat');
  rec(G, 'placeAt/flyCam/bus.on/syncURL guard null/NaN/non-function', /function\s+placeAt\s*\(E,\s*N,\s*yaw,\s*sidewalk\)\s*\{\s*if\s*\(!Number\.isFinite\(E\)\s*\|\|\s*!Number\.isFinite\(N\)\)\s*return/.test(src) && /function\s+flyCam\s*\(a,\s*b,\s*look,\s*dur\)\s*\{\s*if\s*\(!a\s*\|\|\s*!b\s*\|\|\s*!look\)\s*return/.test(src) && /typeof\s+fn\s*!==\s*'function'/.test(src) && /!Number\.isFinite\(it\.E\)\s*\|\|\s*!Number\.isFinite\(it\.N\)/.test(src), 'missing guards in placeAt/flyCam/bus.on/syncURL');
})();

// =========================================================================
// GROUP 2 (F236): adapters/53-materials-hd.js
// =========================================================================
(function testMaterialsHd() {
  const G = 'F236_materials_hd';
  const T3 = makeThreeMock();
  try {
    let reg = null;
    const win = { THREE: T3, YZW: { register: r => { reg = r; }, plugins: () => [] }, performance: { now: () => 5000 }, Math, Object, Number, Array, Float64Array, Int32Array, Uint8Array, Set, Map, Promise, Error, console };
    win.window = win;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/53-materials-hd.js'), 'utf8'), win);
    const sparseW = { stats: { startMs: 1 } }; // missing camera, sun, providers, quality, data!
    reg.init(sparseW, { eachTile() {}, on() {}, emit() {} });
    reg.update(0.016, sparseW);
    reg.update(0.016, sparseW); // second tick after S.started=true when camera is still missing!
    win.YZHd.reload();
    reg.dispose();
    const src = fs.readFileSync(path.join(WORLD, 'adapters/53-materials-hd.js'), 'utf8');
    const guards = /!world\s*\|\|\s*!world\.sun/.test(src) && /!world\s*\|\|\s*!world\.camera/.test(src) && /world\.providers\s*&&\s*world\.providers\.lamps/.test(src);
    rec(G, '53-materials-hd handles sparse world in init/update/reload/nightK/updateLamps', guards, `guards=${guards}`);
  } catch (e) { rec(G, '53-materials-hd handles sparse world in init/update/reload/nightK/updateLamps', false, String(e)); }
})();

// =========================================================================
// GROUP 3 (F237): 12-phys2-core-fixes.js & 19-ashdod-gis-layer13-heights.js
// =========================================================================
(function testPhys2AndGis19() {
  const G = 'F237_phys2_gis19';

  // 1) 12-phys2-core-fixes.js
  try {
    const p12 = path.join(WORLD, 'adapters/12-phys2-core-fixes.js');
    delete require.cache[require.resolve(p12)];
    const P12 = require(p12);
    const fakeW = { game: { moveFoot: (st, inp) => ({ x: st.x + ((inp && inp.strafe) || 0) }) } };
    const h = P12.applyAllFixesToWorld(fakeW);
    const rNullCollide = fakeW.collide(null);
    const st = { x: 0, y: 1, z: 0 };
    fakeW.game.moveFoot(st, null, 0.016, {});
    h.restore();
    const src12 = fs.readFileSync(p12, 'utf8');
    const clampSafe = /function\s+clamp\s*\(v,\s*lo,\s*hi\)\s*\{\s*if\s*\(!Number\.isFinite\(v\)\)/.test(src12);
    rec(G, '12-phys2-core-fixes guards clamp(NaN), phys2CollideAdapter(null) & patchedMoveFoot(state,null)', clampSafe && rNullCollide === null, `clampSafe=${clampSafe} rNullCollide=${rNullCollide}`);
  } catch (e) { rec(G, '12-phys2-core-fixes guards clamp(NaN), phys2CollideAdapter(null) & patchedMoveFoot(state,null)', false, String(e)); }

  // 2) 19-ashdod-gis-layer13-heights.js
  try {
    const T3 = makeThreeMock();
    let reg = null;
    const win = { THREE: T3, YZW: { register: r => { reg = r; } }, Math, Object, Number, Array, console };
    win.window = win;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/19-ashdod-gis-layer13-heights.js'), 'utf8'), win);
    const api = win.TwinAshdodGisHeights;
    const sNan = api.sampleToItm(NaN, 100);
    const iNan = api.itmToSample(100, Infinity);
    const sc = new T3.Group();
    const fakeMesh = { isMesh: true, userData: { itmE: 165836.47, itmN: 634664.68 } };
    sc.add(fakeMesh);
    const w = { scene: sc };
    reg.init(w);
    const patchedBefore = api.getStats().patchedSceneMeshes;
    reg.dispose(w);
    const patchedAfter = api.getStats().patchedSceneMeshes;
    rec(G, '19-ashdod-gis guards sampleToItm/itmToSample(NaN) & resets patchedMeshCount on dispose', sNan === null && iNan === null && patchedBefore >= 1 && patchedAfter === 0, `sNan=${JSON.stringify(sNan)} iNan=${JSON.stringify(iNan)} patched=${patchedBefore}->${patchedAfter}`);
  } catch (e) { rec(G, '19-ashdod-gis guards sampleToItm/itmToSample(NaN) & resets patchedMeshCount on dispose', false, String(e)); }
})();

// =========================================================================
// GROUP 4 (F238): 05-safety, 20-weather, 52-procgen, 56-assets
// =========================================================================
(function testCoreAdapters() {
  const G = 'F238_core_adapters';
  const T3 = makeThreeMock();

  // 1) 05-safety.js: W.W missing in init, camera.position null in update
  try {
    let reg = null;
    const win = { YZW: { register: r => { reg = r; } }, document: { getElementById: () => null }, addEventListener() {}, removeEventListener() {}, localStorage: { getItem: () => null, setItem() {} }, Math, Object, Number, Array, console };
    win.window = win;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/05-safety.js'), 'utf8'), win);
    const w = { G27: { mine: new Map([['a', { cx: 10, cz: 20 }]]), S: { p: { x: 0, y: 0, z: 0 } } }, data: { tiles: new Map(), H: () => 0, floorAt: () => 0 }, camera: { position: null }, stats: {} };
    reg.init(w, { on() {} });
    reg.update(0.016, w);
    reg.dispose();
    rec(G, '05-safety handles missing W.W & null camera.position', true, '');
  } catch (e) { rec(G, '05-safety handles missing W.W & null camera.position', false, String(e)); }

  // 2) 20-weather.js: init(null, null) safe
  try {
    let reg = null;
    const win = { YZW: { register: r => { reg = r; } }, location: { search: '', href: 'http://localhost/' }, URL, Math, Object, Number, console };
    win.window = win;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/20-weather.js'), 'utf8'), win);
    const p = reg.init(null, null);
    const src20 = fs.readFileSync(path.join(WORLD, 'adapters/20-weather.js'), 'utf8');
    const safe20 = /if\s*\(!world\s*\|\|\s*!api\)\s*return/.test(src20);
    rec(G, '20-weather guards init(null,null) & optional YZW.notice/setWeather', safe20, `safe20=${safe20}`);
    if (p && p.catch) p.catch(() => {});
  } catch (e) { rec(G, '20-weather guards init(null,null) & optional YZW.notice/setWeather', false, String(e)); }

  // 3) 52-procgen.js: init(null,null), hudPanels(null), NaN coords in addTile
  try {
    let reg = null;
    const win = { THREE: T3, YZW: { register: r => { reg = r; } }, fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }), Math, Object, Number, Array, Map, Float32Array, console };
    win.window = win;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/52-procgen.js'), 'utf8'), win);
    reg.hudPanels[0].render(null, { player: { mode: 'dev' } });
    const src52 = fs.readFileSync(path.join(WORLD, 'adapters/52-procgen.js'), 'utf8');
    const safe52 = /if\s*\(!world\s*\|\|\s*!api\)\s*return/.test(src52) && /if\s*\(!el\s*\|\|\s*!world/.test(src52) && /Number\.isFinite\(s\.x\)\s*&&\s*Number\.isFinite\(s\.z\)/.test(src52);
    rec(G, '52-procgen guards init(null), hudPanels(null) & non-finite tile coords', safe52, `safe52=${safe52}`);
  } catch (e) { rec(G, '52-procgen guards init(null), hudPanels(null) & non-finite tile coords', false, String(e)); }

  // 4) 56-assets.js: init(null,null) & missing GLTFLoader guard
  try {
    const src56 = fs.readFileSync(path.join(WORLD, 'adapters/56-assets.js'), 'utf8');
    const safe56 = /if\s*\(!world\s*\|\|\s*!api\)\s*return/.test(src56) && /if\s*\(!G\s*\|\|\s*!G\.GLTFLoader\)\s*return/.test(src56);
    rec(G, '56-assets guards init(null,null) & missing ESH_GLTF.GLTFLoader', safe56, `safe56=${safe56}`);
  } catch (e) { rec(G, '56-assets guards init(null,null) & missing ESH_GLTF.GLTFLoader', false, String(e)); }
})();

// =========================================================================
// LIVE BROWSER VERIFICATION
// =========================================================================
function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'C:/27Devs/_work/pw/node_modules/playwright', 'playwright']) {
    try { return require(p); } catch (e) { /* */ }
  }
  return null;
}
function startServer(rootDir) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream', '.bin': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.normalize(path.join(rootDir, clean === '/' ? 'integration/world/index.html' : clean));
    if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ srv, port: srv.address().port })));
}

(async function runBrowser() {
  const pw = findPW();
  if (!pw) { rec('BROWSER_live', 'Playwright available', false, 'playwright not found'); finish(); return; }
  const { srv, port } = await startServer(ROOT);
  let browser;
  try {
    browser = await pw.chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const txt = m.text(); if (!/ERR_FAILED|Failed to load resource/i.test(txt)) errs.push(txt); } });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith(`http://127.0.0.1:${port}`) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
      return r.abort();
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => !!(window.W27 && window.W27.ready && window.YZW && window.YZW.ready), { timeout: 30000 });
    await page.waitForTimeout(1200);

    const probe = await page.evaluate(() => {
      const out = {};
      try {
        YZW.setTier('toString', true);
        out.tierSafe = ['low', 'medium', 'high'].includes(YZW.world.quality.tier) && Number.isFinite(YZW.world.renderer.getPixelRatio());
        YZW.setTier('medium', true);
      } catch (e) { out.tierSafe = false; out.tierErr = String(e); }

      try {
        YZW.setTime(null);
        YZW.setWeather(null);
        YZW.notice('probe', null);
        out.nullApiSafe = true;
      } catch (e) { out.nullApiSafe = false; out.nullApiErr = String(e); }

      try {
        const prevSh = YZW.world.shabbat.setting;
        YZW.setShabbat('bogus');
        out.shabbatSafe = YZW.world.shabbat.setting === prevSh;
      } catch (e) { out.shabbatSafe = false; out.shabbatErr = String(e); }

      try {
        const px0 = YZW.world.player.pos.x;
        YZW.placeAt(NaN, NaN, NaN);
        YZW.flyCam(null, null, null, 0);
        out.placeFlySafe = Number.isFinite(YZW.world.player.pos.x) && YZW.world.player.pos.x === px0;
      } catch (e) { out.placeFlySafe = false; out.placeFlyErr = String(e); }

      out.faults = YZW.faults ? YZW.faults.length : 0;
      return out;
    });

    await page.screenshot({ path: path.join(SHOTS, `dh50_world_${MODE}.jpg`), type: 'jpeg', quality: 80 });
    results.browser = { probe, errs };
    rec('BROWSER_live', 'live YZW.setTier("toString") stays valid tier & finite DPR', !!probe.tierSafe, probe.tierErr || '');
    rec('BROWSER_live', 'live YZW.setTime/setWeather/notice(null) safe', !!probe.nullApiSafe, probe.nullApiErr || '');
    rec('BROWSER_live', 'live YZW.setShabbat("bogus") rejected', !!probe.shabbatSafe, probe.shabbatErr || '');
    rec('BROWSER_live', 'live YZW.placeAt(NaN)/flyCam(null,0) safe', !!probe.placeFlySafe, probe.placeFlyErr || '');
    rec('BROWSER_live', 'zero faults & zero page errors', probe.faults === 0 && errs.length === 0, `faults=${probe.faults} errs=${JSON.stringify(errs)}`);
  } catch (e) {
    rec('BROWSER_live', 'live browser run', false, String(e));
  } finally {
    if (browser) await browser.close();
    srv.close();
    finish();
  }
})();

function finish() {
  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  let tp = 0, tf = 0;
  for (const [k, g] of Object.entries(results.groups)) {
    tp += g.pass; tf += g.fail;
    console.log(`  ${k}: ${g.pass}/${g.pass + g.fail}`);
  }
  console.log(`DEEP_HUNT_R50 [${MODE}] PASS=${tp} FINDINGS=${tf}`);
  if (results.findings.length) {
    for (const f of results.findings) console.log(`  FAIL [${f.group}] ${f.name}: ${f.detail}`);
  }
  process.exit(MODE === 'after' && tf > 0 ? 1 : 0);
}
