'use strict';
/**
 * Deep Hunt Round 168 (l029):
 *  F707: integration/world/js/comparepose.js — fromEvent()/compassState() throwing getter guard; smoothAngle() norm360(prev) precision fix for huge prev (1e18); smoothLin() overflow-safe interpolation for extreme prev/target
 *  F708: integration/world/js/flora.js (synced 2x) — frozen root / partial THREE / throwing location.search/matchMedia load guard; speciesModel() Symbol-safe h/crown & patch() frozen uniforms / non-string shader guard; update() non-iterable lamps guard
 *  F709: pipeline/client/yazam-tiles.js — Symbol opts.base & partial THREE / throwing scene.add guard; isolated dispose() across tiles+materials & openCity() post-await disposed guard; tuneCamera() frozen camera & loadTile() GPU cleanup on add throw
 *  F710: physics/src/shadow.js (synced 3x) — convexHull() all-duplicate points bug fix (returns [[5,5]] not []) & huge-coord overflow guard; heightFromShadow() subsolar elevation clamp (prevents Infinity); pointInPolygon()/shadowFromSun() extreme-coord/throwing-getter guard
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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R168_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh168_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F707: integration/world/js/comparepose.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'js/comparepose.js'), 'utf8');
    const m = { exports: {} };
    vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Math, Number, String, console });
    const CP = m.exports;
    let aOk = false, bOk = false, cOk = false;

    // F707a: fromEvent() & compassState() survive throwing getters
    try {
      const badEv = {};
      Object.defineProperty(badEv, 'beta', { get() { throw new Error('beta-boom'); } });
      const badRaw = {};
      Object.defineProperty(badRaw, 'accuracy', { get() { throw new Error('acc-boom'); } });
      const r1 = CP.fromEvent(badEv, 0);
      const r2 = CP.compassState(badRaw);
      aOk = r1 === null && r2 && typeof r2.state === 'string';
    } catch (_) {}

    // F707b: smoothAngle() preserves precision for huge prev (1e18 -> target +90) without overshooting or losing delta
    try {
      const p0 = 1e18;
      const startNorm = CP.norm360(p0);
      const target = (startNorm + 90) % 360;
      const moved = CP.smoothAngle(p0, target, 0.05);
      const step = CP.angDiff(startNorm, moved);
      // Expected step for dt=0.05, tau=0.05 is 90*(1-1/e) ≈ 56.9 deg; huge prev without norm360 rounds to 0 or 128!
      bOk = Number.isFinite(moved) && step > 40 && step < 70;
    } catch (_) {}

    // F707c: smoothLin() stays finite for prev=-1e308, target=1e308
    try {
      const v = CP.smoothLin(-1e308, 1e308, 0.1, 0.15);
      cOk = Number.isFinite(v) && v > -1e308 && v < 1e308;
    } catch (_) {}

    check('F707a_comparepose_throwing_getters', aOk, aOk ? 'fromEvent/compassState survive throwing getters' : 'threw');
    check('F707b_comparepose_smoothAngle_huge_prev', bOk, bOk ? 'smoothAngle normalizes prev before step' : 'lost precision on huge prev');
    check('F707c_comparepose_smoothLin_overflow', cOk, cOk ? 'smoothLin stays finite on extreme range' : 'overflowed to Infinity/NaN');
  }

  // ---- F708: integration/world/js/flora.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'js/flora.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F708a: frozen root, partial THREE, throwing location.search / matchMedia do not crash at load
    try {
      const fr = Object.freeze({ THREE: {} });
      const badLoc = {};
      Object.defineProperty(badLoc, 'search', { get() { throw new Error('loc-boom'); } });
      vm.runInNewContext(src, {
        window: fr, globalThis: fr, location: badLoc,
        matchMedia() { throw new Error('mm-boom'); },
        URLSearchParams, Object, Array, Float32Array, Math, Number, String, Date, console,
      });
      aOk = true;
    } catch (_) {}

    // Helper minimal THREE stub for F708b/c
    function makeThree() {
      class V4 { constructor(x=0,y=0,z=0,w=0){this.x=x;this.y=y;this.z=z;this.w=w;} set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this;} }
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} clone(){return new V3(this.x,this.y,this.z);} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} negate(){this.x=-this.x;this.y=-this.y;this.z=-this.z;return this;} lerp(v,a){this.x+=(v.x-this.x)*a;this.y+=(v.y-this.y)*a;this.z+=(v.z-this.z)*a;return this;} sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this;} add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this;} addScaledVector(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this;} multiply(v){this.x*=v.x;this.y*=v.y;this.z*=v.z;return this;} divide(v){this.x/=(v.x||1);this.y/=(v.y||1);this.z/=(v.z||1);return this;} multiplyScalar(s){this.x*=s;this.y*=s;this.z*=s;return this;} dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;} distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);} cross(v){const x=this.y*v.z-this.z*v.y,y=this.z*v.x-this.x*v.z,z=this.x*v.y-this.y*v.x;this.x=x;this.y=y;this.z=z;return this;} normalize(){const l=Math.hypot(this.x,this.y,this.z)||1;this.x/=l;this.y/=l;this.z/=l;return this;} length(){return Math.hypot(this.x,this.y,this.z);} }
      class Color { constructor(r=1,g=1,b=1){this.r=typeof r==='number'?r:0.5;this.g=g;this.b=b;} setScalar(s){this.r=this.g=this.b=s;return this;} }
      class CanvasTexture { constructor(c){this.image=c;} }
      class BufferGeometry { constructor(){this.attributes={};} setAttribute(k,v){this.attributes[k]=v;} setIndex(i){this.index=i;} computeBoundingBox(){this.boundingBox={min:new V3(),max:new V3()};} computeBoundingSphere(){} }
      class Float32BufferAttribute { constructor(a,s){this.array=a;this.itemSize=s;} }
      return { Vector3: V3, Vector4: V4, Color, CanvasTexture, BufferGeometry, Float32BufferAttribute, BufferAttribute: Float32BufferAttribute, ShaderChunk: { lights_lambert_pars_fragment: '', normal_fragment_begin: '' } };
    }

    // F708b: speciesModel() survives Symbol h/crown & patch() survives frozen uniforms + missing shader strings
    try {
      const win = { THREE: makeThree() };
      vm.runInNewContext(src, { window: win, globalThis: win, URLSearchParams, Object, Array, Float32Array, Math, Number, String, Date, performance: { now: () => 1000 }, console });
      const F = win.ESHFlora;
      const m = F.speciesModel({ code: 'TEST', arch: 'column', h: [Symbol('h0'), Symbol('h1')], crown: [Symbol('c0'), Symbol('c1')] }, false);
      const p1 = F.patch({ uniforms: Object.freeze({}), vertexShader: undefined, fragmentShader: undefined }, { lit: true });
      bOk = !!m && p1 !== undefined;
    } catch (_) {}

    // F708c: update() survives non-iterable array-like world.providers.lamps = { length: 1 }
    try {
      const win = { THREE: makeThree() };
      vm.runInNewContext(src, { window: win, globalThis: win, URLSearchParams, Object, Array, Float32Array, Math, Number, String, Date, performance: { now: () => 5000 }, console });
      const F = win.ESHFlora;
      F.update({ camera: { position: { x: 0, y: 5, z: 0 } }, sun: { elevation: -10 }, providers: { lamps: { length: 1 } } });
      cOk = true;
    } catch (_) {}

    check('F708a_flora_load_hardening', aOk, aOk ? 'frozen root / partial THREE / throwing location guarded' : 'threw at load');
    check('F708b_flora_species_symbol_patch', bOk, bOk ? 'speciesModel Symbol-safe & patch handles frozen/empty shaders' : 'threw');
    check('F708c_flora_update_noniterable_lamps', cOk, cOk ? 'update survives array-like non-iterable lamps' : 'threw');
  }

  // ---- F709: pipeline/client/yazam-tiles.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'pipeline/client/yazam-tiles.js')).href + '?v=' + Date.now());
    const { createYazamTiles } = mod;
    let aOk = false, bOk = false, cOk = false;

    // F709a: Symbol opts.base & partial THREE (missing MeshLambertMaterial / throwing scene.add) guarded
    try {
      const rPartial = createYazamTiles({ Group: class {} }, { add() {} }, {});
      const disposedMats = [];
      const TH = {
        Group: class { constructor(){this.children=[];} add(x){this.children.push(x);} remove(){} traverse(){} },
        MeshLambertMaterial: class { dispose(){ disposedMats.push('L'); } },
        MeshPhongMaterial: class { dispose(){ disposedMats.push('P'); } },
      };
      let rThrow = 'unset';
      try { rThrow = createYazamTiles(TH, { add() { throw new Error('add-boom'); } }, {}); } catch (_) { rThrow = 'threw'; }
      const apiSym = createYazamTiles(TH, { add() {} }, {}, { base: Symbol('b') });
      let badUrl = false;
      const origFetch = global.fetch;
      global.fetch = async (url) => { if (typeof url !== 'string') badUrl = true; return { ok: true, json: async () => ({ bbox_itm: [0,0,1000,1000], tiles: [] }) }; };
      try { await apiSym.openCity('ashdod'); } finally { global.fetch = origFetch; }
      aOk = rPartial === null && rThrow === null && !badUrl;
    } catch (_) {}

    // F709b: dispose() isolates throwing tile geometry & openCity() ignores resolved fetch after dispose()
    try {
      let matDisp = 0, tile2Disp = 0;
      const TH = {
        Group: class { constructor(){this.children=[];} add(x){this.children.push(x);} remove(){} traverse(fn){ fn(this); } },
        MeshLambertMaterial: class { dispose(){ matDisp++; } },
        MeshPhongMaterial: class { dispose(){ matDisp++; } },
      };
      const api = createYazamTiles(TH, { add() {} }, {});
      api.state.tiles.set('1_1', { grp: { traverse(fn) { fn({ geometry: { dispose() { throw new Error('g1-boom'); } } }); } } });
      api.state.tiles.set('2_2', { grp: { traverse(fn) { fn({ geometry: { dispose() { tile2Disp++; } } }); } } });
      api.dispose();
      // Test post-await disposed guard in openCity()
      const api2 = createYazamTiles(TH, { add() {} }, {});
      const origFetch = global.fetch;
      global.fetch = async () => { api2.dispose(); return { ok: true, json: async () => ({ bbox_itm: [0,0,1000,1000], tiles: [] }) }; };
      try { await api2.openCity('ashdod').catch(() => {}); } finally { global.fetch = origFetch; }
      bOk = tile2Disp === 1 && matDisp >= 3 && api2.state.manifest === null && api2.state.origin === null;
    } catch (_) {}

    // F709c: tuneCamera() survives frozen camera
    try {
      const TH = {
        Group: class { constructor(){this.children=[];} add(x){this.children.push(x);} remove(){} traverse(){} },
        MeshLambertMaterial: class { dispose(){} },
        MeshPhongMaterial: class { dispose(){} },
      };
      const cam = Object.freeze({ near: 1, far: 1000, updateProjectionMatrix() {} });
      const api = createYazamTiles(TH, { add() {} }, cam);
      api.tuneCamera(500);
      cOk = true;
    } catch (_) {}

    check('F709a_yazam_tiles_partial_symbol', aOk, aOk ? 'partial THREE, throwing scene.add & Symbol base guarded' : 'failed/threw');
    check('F709b_yazam_tiles_dispose_openCity_race', bOk, bOk ? 'dispose isolated & openCity respects post-await disposal' : 'leaked/mutated after dispose');
    check('F709c_yazam_tiles_frozen_camera', cOk, cOk ? 'tuneCamera survives frozen camera' : 'threw on frozen camera');
  }

  // ---- F710: physics/src/shadow.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'physics/src/shadow.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    // F710a: convexHull() on all-duplicate points returns [[5,5]] (not []), and survives huge coords (1e200)
    try {
      const hDup = mod.convexHull([[5, 5], [5, 5], [5, 5]]);
      const hHuge = mod.convexHull([[0, 0], [1e200, 0], [0, 1e200], [1e200, 1e200]]);
      aOk = hDup.length === 1 && hDup[0][0] === 5 && hDup[0][1] === 5 && hHuge.length >= 3;
    } catch (_) {}

    // F710b: heightFromShadow() clamps exact subsolar elevation (~90 deg) to <=89.999 deg so h & sigma don't blow up to 1e17
    try {
      const sunMod = await import(pathToFileURL(path.join(TWIN, 'physics/src/sun.js')).href + '?v=' + Date.now());
      const dt = new Date('2026-06-21T12:00:00Z');
      const sc = sunMod.solarCoordinates(dt);
      const subLon = -sc.eqTime / 4; // exact subsolar longitude at 12:00 UTC
      const r = mod.heightFromShadow(10, dt, sc.declination, subLon);
      const maxH = 10 * Math.tan(89.999 * Math.PI / 180) * 1.01;
      bOk = Number.isFinite(r.h) && Number.isFinite(r.sigma) && r.h <= maxH;
    } catch (_) {}

    // F710c: shadowFromSun() survives throwing getter on sun & pointInPolygon() survives 1e308 coords
    try {
      const badSun = {};
      Object.defineProperty(badSun, 'elevation', { get() { throw new Error('sun-boom'); } });
      const s1 = mod.shadowFromSun(10, badSun);
      const pip = mod.pointInPolygon(0, 0, [[-1e308, -1e308], [1e308, -1e308], [1e308, 1e308], [-1e308, 1e308]]);
      cOk = s1 === null && typeof pip === 'boolean';
    } catch (_) {}

    check('F710a_shadow_convexHull_dup_huge', aOk, aOk ? 'convexHull handles duplicates & 1e200 coords' : 'returned empty/corrupt hull');
    check('F710b_shadow_heightFromShadow_subsolar', bOk, bOk ? 'heightFromShadow clamps near-zenith elevation' : 'overflow/unclamped');
    check('F710c_shadow_getters_extreme_pip', cOk, cOk ? 'shadowFromSun & pointInPolygon survive throwing/extreme inputs' : 'threw');
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  console.log(`\n=== DEEP HUNT R168 (${PHASE}): ${passed}/${checks.length} ===`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 168, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  process.exit(passed === checks.length ? 0 : 1);
})();
