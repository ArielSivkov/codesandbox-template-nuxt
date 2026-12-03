// Deep interactive bug hunt Round 35 (lane l029 — Continuous Base Packet 029)
// Targets uncovered runtime adapters, tools & standalone car-test across r1-r34:
// 1. F175 (adapters/48-vegetation.js synced 48/48 to preview/ + adapters/lab/82-haerez-construction.js):
//    - 48-vegetation.js: async init() vs dispose() race (no gen check after await import),
//      double-init leak, update(NaN) latches V.lightT=NaN forever freezing night farLight,
//      farLight(world) missing uniforms/NaN guard, fetchJSON <2-byte RangeError, emptyTile(bad) NaN,
//      dispose() leaves V.F set, add(world, null) guard.
//    - 82-haerez-construction.js: init(null) crash, update(NaN/-1) latches S.t=NaN / stuck warning beacons.
// 2. F176 (adapters/62-beautyday.js + 62-telemetry.js + 63-hud-clean.js + 00-pres.js):
//    - 62-beautyday.js: LIVE GPU/texture leak on tile unload (kind==='remove' drops S.club without
//      disposing geometries/materials/2048x640 CanvasTexture), untracked setTimeout, update(NaN) latch,
//      treeLift(null / NaN elevation), ?bd_tree=bogus NaN, obb degenerate div-by-0, double-init leak.
//    - 62-telemetry.js: sample() crashes when S.car/S.heli/S.p is missing, r1(NaN)->NaN, leaked
//      setIntervals on pagehide.
//    - 63-hud-clean.js: prototype lookup NAMES['toString'], non-Element e.target.closest crash,
//      uncleaned MutationObservers & timers on pagehide.
//    - 00-pres.js: prototype check on off, uncleaned intervals on pagehide.
// 3. F177 (adapters/68-map-layers.js):
//    - Pure geo/search helpers: merc(±90/NaN)->Infinity/NaN, unmerc/mpp(NaN), bucket(NaN)->NaN
//      (crashes buckets[NaN].push), bucketColor(-1|99|NaN) TypeError on STOPS[k],
//      shoelace/perimeter/centroid/pip/buildIndex/search/affine(null|d=0) crashes & div-by-0.
//    - Live overlay & lifecycle: TYPE_HE['toString'] prototype leak, layer() crash when D.pts>2
//      but sceneToLL returns null (px=[] -> centroid null -> c.x TypeError), double-init leak &
//      clobbered origClose, untracked setTimeout, dispose() leaves W/M set.
// 4. F178 (adapters/76-mission-control-hud.js + integration/world/car-test.html + photomatch/frustum_jobs.mjs):
//    - 76-mission-control-hud.js: computeCrc32(null), projectQuaternionNavball(null/[NaN]),
//      createBlackBoxFdrRecorder(null/{capacity:0|-5|NaN|3.7}) & recordFrame(null/{snrDb:NaN}),
//      renderVectorHudCanvas(0x0 canvas IndexSizeError / null args / NaN snr).
//    - car-test.html: view(NaN) poisons camera, missing pagehide cleanup (_D.dispose + r.dispose).
//    - photomatch/frustum_jobs.mjs: Windows broken path (new URL().pathname vs fileURLToPath),
//      empty ring div-by-0 & hfov/step<=0 guard.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
  '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.ktx2': 'application/octet-stream',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let rel;
      try { rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, ''); }
      catch (_) { res.writeHead(400); res.end('Bad URL'); return; }
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const { chromium } = (() => {
  for (const m of [process.env.PW_MODULE, 'playwright', 'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'C:/27Devs/_work/pw/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(m); } catch (e) {}
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  for (const p of [process.env.PW_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/msedge.exe'].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

(async () => {
  const twinDir = path.resolve(__dirname, '../../..'); // twin/
  const worldDir = path.join(twinDir, 'integration/world');
  const findings = [];
  const report = { tag };

  // =========================================================================
  // 1. F175 — adapters/48-vegetation.js + adapters/lab/82-haerez-construction.js
  // =========================================================================
  {
    const f175Fails = [];
    const vegSrc = fs.readFileSync(path.join(worldDir, 'adapters/48-vegetation.js'), 'utf8');
    const vegPrevSrc = fs.readFileSync(path.join(twinDir, 'preview/world/adapters/48-vegetation.js'), 'utf8');
    if (vegSrc !== vegPrevSrc) f175Fails.push('48veg_preview_desync');
    if (!/const\s+gen\s*=\s*\+\+V\.gen/.test(vegSrc) || !/if\s*\(\s*V\.gen\s*!==\s*gen/.test(vegSrc.slice(vegSrc.indexOf('async init')))) {
      f175Fails.push('48veg_init_async_race_no_gen_guard');
    }
    if (!/b\.byteLength\s*<\s*2|b\.byteLength\s*>=\s*2/.test(vegSrc)) {
      f175Fails.push('48veg_fetchJSON_short_buf_rangeerror');
    }
    // Runtime VM test for 48-vegetation.js (update NaN latch, update before veg ready, dispose clears V.F)
    let vegDef = null;
    const wVeg = { YZW: { register(d) { vegDef = d; } } };
    wVeg.window = wVeg;
    const ctxVeg = vm.createContext({
      window: wVeg, location: { search: '', href: 'http://127.0.0.1/' },
      URLSearchParams, URL, Float64Array, Float32Array, Uint8Array, Set,
      YZW: wVeg.YZW, THREE: { Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } } },
    });
    vm.runInContext(vegSrc, ctxVeg);
    try {
      vegDef.update(0.016, { camera: {} });
    } catch (_) { f175Fails.push('48veg_update_null_veg_throw'); }
    let lightSetCalls = 0, lastLightVal = null;
    wVeg.YZVeg.veg = {
      update() {},
      setLight(v) { lightSetCalls++; lastLightVal = v; },
      dispose() {},
    };
    wVeg.YZVeg.F = { update() {} }; // intentionally missing .uniforms
    wVeg.YZVeg.lightT = 0.5;
    try {
      vegDef.update(NaN, { camera: {}, hemi: { intensity: 1, color: { r: 1, g: 1, b: 1 }, groundColor: { r: 0.5, g: 0.5, b: 0.5 } } });
      if (Number.isNaN(wVeg.YZVeg.lightT)) f175Fails.push('48veg_update_NaN_latches_lightT');
      vegDef.update(2.0, { camera: {}, hemi: { intensity: 1, color: { r: 1, g: 1, b: 1 }, groundColor: { r: 0.5, g: 0.5, b: 0.5 } } });
      if (lightSetCalls === 0 || !Number.isFinite(lastLightVal)) f175Fails.push('48veg_farLight_frozen_or_NaN');
    } catch (e) { f175Fails.push('48veg_farLight_missing_uniforms_throw'); }
    vegDef.dispose({});
    if (wVeg.YZVeg.F !== null) f175Fails.push('48veg_dispose_leaks_F');

    // 82-haerez-construction.js runtime VM test
    const c82Src = fs.readFileSync(path.join(worldDir, 'adapters/lab/82-haerez-construction.js'), 'utf8');
    let d82 = null;
    class DummyObj { constructor() { this.children = []; this.position = { set() {} }; this.rotation = {}; } add(...a) { this.children.push(...a); } traverse(fn) { fn(this); this.children.forEach(c => c.traverse && c.traverse(fn)); } }
    class DummyMat { constructor(o) { Object.assign(this, o); } dispose() {} }
    class DummyGeo { translate() { return this; } dispose() {} }
    class DummyInst extends DummyObj { constructor(g, m, n) { super(); this.geometry = g; this.material = m; this.isInstancedMesh = true; } setMatrixAt() {} dispose() {} }
    class DummyMesh extends DummyObj { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
    const T82 = { Group: DummyObj, MeshStandardMaterial: DummyMat, BoxGeometry: DummyGeo, SphereGeometry: DummyGeo, InstancedMesh: DummyInst, Mesh: DummyMesh, Matrix4: class { makeTranslation() { return this; } } };
    const w82 = { YZW: { register(d) { d82 = d; } } };
    w82.window = w82;
    vm.runInContext(c82Src, vm.createContext({ window: w82, YZW: w82.YZW, THREE: T82 }));
    try { d82.init(null); } catch (_) { f175Fails.push('82_init_null_throw'); }
    const sc82 = new DummyObj();
    d82.init({ scene: sc82 });
    d82.update(NaN);
    d82.update(0.5);
    let lampMat = null;
    sc82.traverse(o => { if (o.material && o.material.emissive === 0xff2200) lampMat = o.material; });
    if (lampMat && lampMat.emissiveIntensity !== 1) f175Fails.push('82_update_NaN_latches_beacons');
    d82.dispose();

    report.f175 = { fails: f175Fails };
    if (f175Fails.length) findings.push({ id: 'F175', desc: '48-vegetation & 82-haerez-construction', fails: f175Fails });
  }

  // =========================================================================
  // 2. F176 — 62-beautyday.js + 62-telemetry.js + 63-hud-clean.js + 00-pres.js
  // =========================================================================
  {
    const f176Fails = [];

    // 62-beautyday.js: tile remove leak, NaN update latch, ?bd_tree=bogus, treeLift(null)
    const bdSrc = fs.readFileSync(path.join(worldDir, 'adapters/62-beautyday.js'), 'utf8');
    let bdDef = null, texDisp = 0, matDisp = 0, geoDisp = 0, timers = [];
    const wBd = { YZW: { register(d) { bdDef = d; } }, YZMAT: { get() { return { emissive: { r: 0, g: 0, b: 0, setRGB(a, b, c) { this.r = a; this.g = b; this.b = c; return this; }, multiplyScalar(k) { this.r *= k; this.g *= k; this.b *= k; return this; } } }; } } };
    wBd.window = wBd;
    class BdObj { constructor() { this.children = []; this.matrix = { copy() {} }; } add(c) { this.children.push(c); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); } traverse(fn) { fn(this); this.children.forEach(c => c.traverse && c.traverse(fn)); } }
    const ctx2d = { fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, fillText() {}, createPattern() { return '#fff'; }, createLinearGradient() { return { addColorStop() {} }; } };
    const docBd = { createElement() { return { width: 0, height: 0, getContext() { return ctx2d; } }; } };
    const TBd = {
      CanvasTexture: class { dispose() { texDisp++; } },
      SRGBColorSpace: 'srgb',
      BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} dispose() { geoDisp++; } },
      Float32BufferAttribute: class {},
      Mesh: class extends BdObj { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
      MeshLambertMaterial: class { constructor(o) { Object.assign(this, o); } dispose() { matDisp++; } },
      Color: class { constructor() { this.r = 0.5; this.g = 0.5; this.b = 0.5; } },
      Group: BdObj,
      Vector3: class {},
      Matrix4: class { makeBasis() { return this; } setPosition() {} },
    };
    vm.runInContext(bdSrc, vm.createContext({
      window: wBd, YZMAT: wBd.YZMAT, YZW: wBd.YZW, THREE: TBd, document: docBd, location: { search: '?bd_tree=bogus' },
      URLSearchParams, console,
      setTimeout(fn) { const id = timers.length + 1; timers.push({ id, fn, cleared: false }); return id; },
      clearTimeout(id) { const t = timers.find(x => x.id === id); if (t) t.cleared = true; },
    }));
    if (Number.isNaN(wBd.YZDay.treeNight)) f176Fails.push('62bd_bdTree_bogus_NaN');
    let tileCb = null;
    let hasClub = true;
    const fakeBld = { id: 'w543568895', n: 4, p: [0, 0, 26, 0, 26, 12, 0, 12], base: 0 };
    const fakeWorld = { sun: { elevation: -5 }, data: { buildingById: () => hasClub ? fakeBld : null }, providers: {} };
    const rootG = new BdObj();
    bdDef.init(fakeWorld, { group: () => rootG, on() {}, emit() {}, eachTile(cb) { tileCb = cb; } });
    // Run queued timer to build club
    timers.filter(t => !t.cleared).forEach(t => t.fn());
    if (!wBd.YZBeautyDay.club) f176Fails.push('62bd_club_not_built');
    // Unload tile: MUST dispose geometries, materials, and CanvasTexture!
    hasClub = false;
    tileCb({ key: 't1' }, 'remove');
    if (texDisp < 1 || matDisp < 2 || geoDisp < 3) f176Fails.push(`62bd_tile_remove_leaks_gpu(geo=${geoDisp},mat=${matDisp},tex=${texDisp})`);
    // Update NaN latch + null world
    wBd.YZBeautyDay._t = 0;
    try {
      bdDef.update(NaN, fakeWorld);
      if (Number.isNaN(wBd.YZBeautyDay._t)) f176Fails.push('62bd_update_NaN_latch');
      bdDef.update(3.0, null);
    } catch (_) { f176Fails.push('62bd_update_null_world_throw'); }
    // Untracked timers on dispose
    timers = [];
    hasClub = true;
    tileCb({ key: 't1' }, 'add');
    bdDef.dispose();
    if (timers.some(t => !t.cleared)) f176Fails.push('62bd_dispose_leaks_timers');

    // 62-telemetry.js: sample() crash when S.car/S.p missing + r1(NaN) + pagehide interval leak
    const telSrc = fs.readFileSync(path.join(worldDir, 'adapters/62-telemetry.js'), 'utf8');
    let telIntervals = [], telHandlers = {};
    const wTel = {
      G27: { S: { mode: 'car', car: null, heli: null, p: null }, fps: () => 60 },
      innerWidth: 360, innerHeight: 800, devicePixelRatio: 1,
      addEventListener(k, fn) { (telHandlers[k] = telHandlers[k] || []).push(fn); },
    };
    wTel.window = wTel;
    vm.runInContext(telSrc, vm.createContext({
      window: wTel, location: { search: '?p=test', hostname: '127.0.0.1' }, URLSearchParams,
      document: { hidden: false, body: { appendChild() {} }, getElementById: () => null, createElement: () => ({ style: {} }), querySelector: () => null, addEventListener() {} },
      navigator: { sendBeacon: () => true }, Blob: class {}, fetch: () => Promise.resolve(),
      innerWidth: 360, innerHeight: 800, devicePixelRatio: 1,
      addEventListener: wTel.addEventListener,
      setInterval(fn, ms) { const o = { id: telIntervals.length + 1, fn, ms, cleared: false }; telIntervals.push(o); return o.id; },
      clearInterval(id) { const o = telIntervals.find(x => x.id === id); if (o) o.cleared = true; },
    }));
    try {
      telIntervals[0].fn(); // sample() with S.car === null
    } catch (_) { f176Fails.push('62tel_sample_null_car_throw'); }
    wTel.G27.S = { mode: 'walk', p: { x: NaN, y: Infinity, z: 0 }, speed: NaN };
    try {
      telIntervals[0].fn();
      const lastEv = wTel.__w27tel.ev[wTel.__w27tel.ev.length - 1];
      if (!lastEv || !Number.isFinite(lastEv.x) || !Number.isFinite(lastEv.v)) f176Fails.push('62tel_r1_NaN_not_sanitized');
    } catch (_) { f176Fails.push('62tel_sample_walk_throw'); }
    (telHandlers.pagehide || []).forEach(fn => fn());
    if (telIntervals.some(x => !x.cleared)) f176Fails.push('62tel_pagehide_leaks_intervals');

    // 63-hud-clean.js: prototype lookup NAMES['toString'] + non-Element click + pagehide cleanup
    const hudSrc = fs.readFileSync(path.join(worldDir, 'adapters/63-hud-clean.js'), 'utf8');
    if (!/hasOwnProperty\.call\s*\(\s*NAMES/.test(hudSrc)) f176Fails.push('63hud_NAMES_proto_lookup');
    if (!/e\.target\s*&&\s*e\.target\.closest|typeof\s+e\.target\.closest/.test(hudSrc)) f176Fails.push('63hud_click_non_element_guard');
    if (!/pagehide/.test(hudSrc)) f176Fails.push('63hud_missing_pagehide_cleanup');

    // 00-pres.js: pagehide cleanup of boot intervals
    const presSrc = fs.readFileSync(path.join(worldDir, 'adapters/00-pres.js'), 'utf8');
    if (!/pagehide/.test(presSrc)) f176Fails.push('00pres_missing_pagehide_cleanup');

    report.f176 = { fails: f176Fails };
    if (f176Fails.length) findings.push({ id: 'F176', desc: '62-beautyday, 62-telemetry, 63-hud-clean & 00-pres', fails: f176Fails });
  }

  // =========================================================================
  // 3. F177 — adapters/68-map-layers.js (pure helpers + live overlay/lifecycle)
  // =========================================================================
  {
    const f177Fails = [];
    const mlPath = path.join(worldDir, 'adapters/68-map-layers.js');
    delete require.cache[require.resolve(mlPath)];
    const prevYzw = global.YZW, prevDoc = global.document;
    global.YZW = undefined; global.document = undefined;
    const L = require(mlPath);
    global.YZW = prevYzw; global.document = prevDoc;

    // Pure helpers edge cases
    const mPole = L.merc(90, 0), mNan = L.merc(NaN, NaN);
    if (!Number.isFinite(mPole.Y) || !Number.isFinite(mNan.X) || !Number.isFinite(mNan.Y)) f177Fails.push('68ml_merc_pole_or_NaN');
    const umNan = L.unmerc(NaN, NaN);
    if (!Number.isFinite(umNan.lat) || !Number.isFinite(umNan.lon)) f177Fails.push('68ml_unmerc_NaN');
    if (!Number.isFinite(L.mpp(NaN, NaN))) f177Fails.push('68ml_mpp_NaN');
    if (L.bucket(NaN) !== 0) f177Fails.push('68ml_bucket_NaN:' + L.bucket(NaN));
    try {
      const c1 = L.bucketColor(-1), c2 = L.bucketColor(99), c3 = L.bucketColor(NaN);
      if (!/^rgb\(\d+,\d+,\d+\)$/.test(c1) || !/^rgb\(\d+,\d+,\d+\)$/.test(c2) || !/^rgb\(\d+,\d+,\d+\)$/.test(c3)) f177Fails.push('68ml_bucketColor_oob_bad');
    } catch (_) { f177Fails.push('68ml_bucketColor_oob_throw'); }
    try { if (L.shoelace(null) !== 0) f177Fails.push('68ml_shoelace_null'); } catch (_) { f177Fails.push('68ml_shoelace_null_throw'); }
    try { if (L.perimeter(null) !== 0) f177Fails.push('68ml_perimeter_null'); } catch (_) { f177Fails.push('68ml_perimeter_null_throw'); }
    try { if (L.centroid(null) !== null) f177Fails.push('68ml_centroid_null'); } catch (_) { f177Fails.push('68ml_centroid_null_throw'); }
    try { if (L.pip(null, 4, 0, 0) !== false) f177Fails.push('68ml_pip_null'); } catch (_) { f177Fails.push('68ml_pip_null_throw'); }
    try { if (!Array.isArray(L.buildIndex(null))) f177Fails.push('68ml_buildIndex_null'); } catch (_) { f177Fails.push('68ml_buildIndex_null_throw'); }
    try { if (!Array.isArray(L.search(null, 'test'))) f177Fails.push('68ml_search_null'); } catch (_) { f177Fails.push('68ml_search_null_throw'); }
    try {
      const af = L.affine(() => ({ lat: 31.8, lon: 34.65 }), 0, 0, 0);
      if (af !== null && (!Number.isFinite(af.Xx) || !Number.isFinite(af.Yz))) f177Fails.push('68ml_affine_d0_NaN');
    } catch (_) { f177Fails.push('68ml_affine_d0_throw'); }

    // Static checks for browser portion
    const mlSrc = fs.readFileSync(mlPath, 'utf8');
    if (!/hasOwnProperty\.call\s*\(\s*TYPE_HE/.test(mlSrc)) f177Fails.push('68ml_TYPE_HE_proto_lookup');
    if (!/if\s*\(\s*px\.length\s*>\s*2\s*\)\s*\{\s*const\s+c\s*=\s*L\.centroid/.test(mlSrc)) f177Fails.push('68ml_layer_px_empty_centroid_crash');
    if (!/if\s*\(\s*ui\s*\)\s*this\.dispose\(\)/.test(mlSrc)) f177Fails.push('68ml_double_init_leak');

    report.f177 = { fails: f177Fails };
    if (f177Fails.length) findings.push({ id: 'F177', desc: '68-map-layers pure helpers & overlay lifecycle', fails: f177Fails });
  }

  // =========================================================================
  // 4. F178 — 76-mission-control-hud.js + car-test.html + photomatch/frustum_jobs.mjs
  // =========================================================================
  {
    const f178Fails = [];
    const m76Path = path.join(worldDir, 'adapters/76-mission-control-hud.js');
    delete require.cache[require.resolve(m76Path)];
    const m76 = require(m76Path);

    try {
      const c0 = m76.computeCrc32(null);
      if (typeof c0 !== 'number') f178Fails.push('76hud_crc32_null_bad');
    } catch (_) { f178Fails.push('76hud_crc32_null_throw'); }
    try {
      const n1 = m76.projectQuaternionNavball(null, null, null);
      const n2 = m76.projectQuaternionNavball([NaN, 0, 0, 0], [NaN, 0, 0], [0, NaN, 0]);
      if (!n1 || !Number.isFinite(n1.rollDeg) || !n2 || !Number.isFinite(n2.rollDeg) || !Number.isFinite(n2.progradeMarker.x) || !Number.isFinite(n2.gfoldDirectorMarker.y)) {
        f178Fails.push('76hud_navball_null_or_NaN');
      }
    } catch (_) { f178Fails.push('76hud_navball_null_throw'); }
    try {
      const rNull = m76.createBlackBoxFdrRecorder(null);
      const rZero = m76.createBlackBoxFdrRecorder({ capacity: 0 });
      const rNeg = m76.createBlackBoxFdrRecorder({ capacity: -5 });
      const rFrac = m76.createBlackBoxFdrRecorder({ capacity: 3.7 });
      if (rZero.capacity < 1 || rNeg.capacity < 1 || !Number.isInteger(rFrac.capacity)) f178Fails.push('76hud_fdr_bad_capacity');
      const rec = rNull.recordFrame(null);
      const recNan = rNull.recordFrame({ tSec: NaN, snrDb: NaN, p: [NaN, 0, 0] });
      const rd = rNull.readFrameByNormalizedScrub(1);
      if (!rec || !recNan || !rd || !Number.isFinite(rd.snrDb) || !Number.isFinite(rd.tSec)) f178Fails.push('76hud_fdr_record_null_or_NaN');
    } catch (_) { f178Fails.push('76hud_fdr_throw'); }
    try {
      const fakeCtx = {
        clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {}, moveTo() {}, lineTo() {},
        stroke() {}, save() {}, restore() {}, clip() {}, translate() {}, rotate() {},
        arc(x, y, r) { if (!(r >= 0)) throw new RangeError('IndexSizeError negative radius'); }
      };
      m76.renderVectorHudCanvas({ width: 0, height: 0, getContext: () => fakeCtx }, null, null, null);
      m76.renderVectorHudCanvas({ width: 320, height: 180, getContext: () => fakeCtx }, null, null, null);
    } catch (_) { f178Fails.push('76hud_render_0x0_or_null_throw'); }

    // car-test.html static checks
    const carTestSrc = fs.readFileSync(path.join(worldDir, 'car-test.html'), 'utf8');
    if (!/pagehide/.test(carTestSrc)) f178Fails.push('cartest_missing_pagehide_dispose');
    if (!/Number\.isFinite/.test(carTestSrc)) f178Fails.push('cartest_view_no_finite_guard');

    // photomatch/frustum_jobs.mjs static checks (Windows path bug + empty ring div-by-0)
    const fjSrc = fs.readFileSync(path.join(twinDir, 'integration/tools/photomatch/frustum_jobs.mjs'), 'utf8');
    if (/new URL\(import\.meta\.url\)\.pathname/.test(fjSrc)) f178Fails.push('frustum_jobs_win32_url_pathname_bug');
    if (!/if\s*\(\s*!P\.length\s*\)\s*continue/.test(fjSrc)) f178Fails.push('frustum_jobs_empty_ring_div0');

    report.f178 = { fails: f178Fails };
    if (f178Fails.length) findings.push({ id: 'F178', desc: '76-mission-control-hud, car-test.html & frustum_jobs.mjs', fails: f178Fails });
  }

  // =========================================================================
  // 5. LIVE PLAYWRIGHT VERIFICATION (car-test.html + main world + 48-veg/68-map-layers/62-beautyday)
  // =========================================================================
  const { server, port } = await startStaticServer(twinDir);
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    // 5a. car-test.html live probe
    {
      const ctx = await browser.newContext({ viewport: { width: 640, height: 420 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error' && !/favicon|GL Driver/.test(m.text())) errs.push(m.text()); });
      await page.goto(`http://127.0.0.1:${port}/integration/world/car-test.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => window.ready === 1, null, { timeout: 25000 }).catch(() => {});
      const probe = await page.evaluate(() => {
        try { window.view(NaN, NaN, NaN); } catch (e) { return { err: e.message }; }
        return { ready: window.ready === 1 };
      });
      if (tag === 'after') {
        await page.screenshot({ path: path.join(SHOTS, 'dh35_cartest_after.jpg'), type: 'jpeg', quality: 80 });
      }
      report.carTest = { errs, probe };
      if (errs.length || !probe.ready || probe.err) findings.push({ id: 'F178-live', desc: 'car-test.html live error', errs, probe });
      await ctx.close();
    }

    // 5b. Main world live integration check (48-veg, 62-beautyday, 68-map-layers, 63-hud-clean)
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      const consoleErrs = [];
      page.on('pageerror', e => consoleErrs.push('pageerror:' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/favicon|GL Driver|ERR_FAILED|net::/.test(m.text())) consoleErrs.push(m.text()); });
      await page.route('**/*', r => {
        const u = r.request().url();
        if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
        return r.abort('blockedbyclient');
      });
      await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&nointro&tier=medium&nat=0&bd_tree=bogus`, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 90000 });
      await page.waitForTimeout(2000);
      const liveProbe = await page.evaluate(() => {
        const faults = (YZW.faults || []).length;
        const ml = window.YZMapLayers;
        const bucketNaN = ml ? ml.bucket(NaN) : null;
        let bColOk = false;
        try { bColOk = ml ? /^rgb\(/.test(ml.bucketColor(-1)) : false; } catch (_) {}
        const bdTreeFinite = window.YZDay ? Number.isFinite(window.YZDay.treeNight) : null;
        return { faults, bucketNaN, bColOk, bdTreeFinite, hasVeg: !!(window.YZVeg && window.YZVeg.veg) };
      });
      if (tag === 'after') {
        await page.screenshot({ path: path.join(SHOTS, 'dh35_world_after.jpg'), type: 'jpeg', quality: 80 });
      }
      report.world = { consoleErrs, liveProbe };
      if (consoleErrs.length || liveProbe.faults > 0 || liveProbe.bucketNaN !== 0 || !liveProbe.bColOk || !liveProbe.bdTreeFinite) {
        findings.push({ id: 'WORLD-LIVE', desc: 'Live world probe failed', consoleErrs, liveProbe });
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R35_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R35 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  console.log(JSON.stringify(report, null, 2));
  process.exit(findings.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
