// Deep interactive bug hunt Round 45 (lane l029 — Continuous Base Packet 029)
// Targets 4 high-impact adapter/module clusters not yet deeply hardened in r1-r44:
// 1. F215 (SpaceX A27 Aerospace Core Adapters — live in world/index.html):
//    - 71-starlink-leo-shell.js: computeGmstRad(NaN)/computeSunVectorEci(NaN)/geodeticToEcefAndBasis(NaN) -> NaN,
//      createConstellationEngine({ planes:1e6, satsPerPlane:1e6 } | planes:0 | altitudeM:-1e7 | ecc:1.5) -> OOM/NaN,
//      getSatelliteTelemetry(NaN | 1.5 | null) returns garbage SL-S1-PNaN-NaN,
//      createThreeLeoLayer(null) crash & update(NaN, {x:NaN}) NaN beam vertices;
//    - 72-rf-link-budget.js: rayIntersectsAabb(..., null) crash, azElToSceneDir(NaN, NaN) -> NaN,
//      traceUrbanLos(null) / obstacles:[null] crash, evaluateSatelliteLink({slantRangeKm:NaN}) NaN,
//      analyzeAshdodSkyAndSelectBeam(null, null) crash & azBins:1e6 OOM,
//      createThreeObstructionDome(null)/azBins:1e6/updateDome(null, null) crash/OOM;
//    - 73-gnss-leo-ekf.js: createIdentity15(NaN) NaN, josephScalarUpdate15(null) crash,
//      LIVE stepNavigation(NaN, NaN, null, null) poisons nlosBiasM/naiveGpsPos with NaN (raw tSec vs truth.tSec),
//      stepNavigation(0, 0.1, {}, null) crash, createThreeEkfLayer(null)/historyPoints:0|1e9/updateVisuals(null) crash/OOM;
//    - 75-gfold-precision-landing.js: LIVE evaluatePadState('toString', 0) prototype lookup crash,
//      solveGfoldConvexGuidance(null, ..., null) crash & N:1e9 OOM,
//      runAshdodGfoldLandingBenchmark(null | {padKey:'toString', tfSec:0, N:1e9}) crash/NaN/OOM,
//      createThreeGfoldLayer(null)/options:null/rebuildTrajectories('toString') crash.
// 2. F216 (9 Ashdod/Givat Yona street-furniture lab adapters — adapters/lab/{71,72,75,76,77,78,79,80,81}-*.js):
//    - 77-givat-yona-graffiti-wall.js & 79-jonah-plaque.js: init(null)/init({}) crash (`world.scene.add`),
//      double-dispose tex, document undefined crash;
//    - All 9 (71,72,75,76,77,78,79,80,81): orphaned GPU allocation when !hasPlace && !hasScene,
//      crash when THREE or YZW undefined.
// 3. F217 (Ariel Car lab prototypes — lab/ariel-car-{v2,v3,g4}/57-ariel-car-*.js):
//    - v2: crash without YZW, plateTex/rimTex crash on missing document/ctx2d, init(null);
//    - v3: buildAudiA1Mesh(null)/buildParkingBayMesh(null)/itmToWorldXZ(null, NaN, NaN),
//      mountInWorld().dispose() GPU leak (never disposes meshes/materials/textures),
//      createHostDescriptor().init() double-init leak, spinWheels(Infinity, NaN),
//      bottom wrapper flipWinding(null)/mergeByMaterial(null);
//    - g4: plateTex()/rimTex()/build() crash when THREE undefined.
// 4. F218 (Live world adapters 65-bina-bonah-assets, jlm/01-kotel, 33-lookpro + scan/measure & scan/measure-site):
//    - 65-bina-bonah-assets.js: double-init leaks previous spawned meshes, dispose() without world arg leaves
//      meshes attached to parent, buildLowPolyUnit heightM:NaN -> NaN BoxGeometry;
//    - jlm/01-kotel.js: area2/offsetRing/edges/westChain/along crash on null elements, blocks(period:1e9) OOM,
//      blocks('herod', 25.6, ()=>-10) infinite loop, getContext('2d')===null crash, double-init leak;
//    - 33-lookpro.js: crash without YZW, missing LookPro crash in init, double-init leak without disposing old _dispose;
//    - scan/measure.js & scan/measure-site.js: calStat('toString') prototype lookup, solve(null)/mismatch crash,
//      stats([NaN,1]) -> NaN, computeHeight(f0<=0) div-by-0, draw/loupe null ctx2d crash, load() unhandled rejection
//      + rapid-load race, save() without M.file crash, missing main crash in measure.js, pagehide ImageBitmap cleanup.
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
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.hdr': 'application/octet-stream',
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

const TWIN = path.resolve(__dirname, '../../..');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

function makeFakeThree() {
  const stats = { geos: 0, mats: 0, texs: 0, insts: 0, geoDisposed: 0, matDisposed: 0, texDisposed: 0, instDisposed: 0 };
  class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } clone() { return new Vec3(this.x, this.y, this.z); } normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; } setScalar(s) { this.x = s; this.y = s; this.z = s; return this; } }
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class Quat { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } clone() { return new Quat(); } copy() { return this; } setFromEuler() { return this; } }
  class Euler { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } }
  class Mat4 { constructor() { this.elements = new Float32Array(16); this.elements[0] = this.elements[5] = this.elements[10] = this.elements[15] = 1; } makeTranslation() { return this; } makeScale() { return this; } setPosition() { return this; } copy() { return this; } invert() { return this; } multiplyMatrices() { return this; } compose() { return this; } }
  class Color { constructor(c = 0xffffff) { this.c = c; } getHexString() { return (Number(this.c) >>> 0).toString(16).padStart(6, '0'); } }
  class Attr { constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = arr.length / itemSize; this.needsUpdate = false; } setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; } getX(i) { return this.array[i * 3]; } getY(i) { return this.array[i * 3 + 1]; } getZ(i) { return this.array[i * 3 + 2]; } }
  class Geo {
    constructor() { stats.geos++; this.type = 'BufferGeometry'; this.attributes = {}; this.index = null; this._disposed = 0; }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    getAttribute(k) { return this.attributes[k]; }
    setIndex(idx) { this.index = { array: idx, needsUpdate: false }; return this; }
    setFromPoints(pts) { const a = new Float32Array(pts.length * 3); pts.forEach((p, i) => { a[i * 3] = p.x; a[i * 3 + 1] = p.y; a[i * 3 + 2] = p.z; }); this.setAttribute('position', new Attr(a, 3)); return this; }
    translate() { return this; } rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; } applyMatrix4() { return this; }
    computeVertexNormals() { if (!this.attributes.normal && this.attributes.position) this.attributes.normal = new Attr(new Float32Array(this.attributes.position.array.length), 3); return this; }
    computeBoundingSphere() { return this; }
    clone() { const g = new Geo(); if (this.attributes.position) g.attributes.position = new Attr(new Float32Array(this.attributes.position.array), 3); return g; }
    toNonIndexed() { return this.clone(); }
    dispose() { this._disposed++; stats.geoDisposed++; }
  }
  class BoxGeo extends Geo { constructor(w, h, d) { super(); this.w = w; this.h = h; this.d = d; this.setAttribute('position', new Attr(new Float32Array(24), 3)); } }
  class Mat { constructor(opts = {}) { stats.mats++; Object.assign(this, opts); this.color = new Color(opts.color || 0xffffff); this._disposed = 0; } dispose() { this._disposed++; stats.matDisposed++; } }
  class Tex { constructor() { stats.texs++; this._disposed = 0; } dispose() { this._disposed++; stats.texDisposed++; } }
  class Obj3D {
    constructor() { this.children = []; this.parent = null; this.position = new Vec3(); this.rotation = new Euler(); this.scale = new Vec3(1, 1, 1); this.quaternion = new Quat(); this.matrix = new Mat4(); this.matrixWorld = new Mat4(); this.userData = {}; this.visible = true; this.name = ''; }
    add(...os) { for (const o of os) { if (!o) continue; if (o.parent) o.parent.remove(o); o.parent = this; this.children.push(o); } return this; }
    remove(o) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } return this; }
    traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); }
    updateMatrix() {} updateMatrixWorld() {}
  }
  class Group extends Obj3D { constructor() { super(); this.isGroup = true; } }
  class Scene extends Group {}
  class Mesh extends Obj3D { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
  class Line extends Mesh {}
  class InstancedMesh extends Mesh {
    constructor(g, m, c) { super(g, m); stats.insts++; this.isInstancedMesh = true; this.count = c; this.instanceMatrix = { setUsage() {}, needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this._instDisposed = 0; }
    setMatrixAt() {} setColorAt() {}
    dispose() { this._instDisposed++; stats.instDisposed++; }
  }
  class Shape { constructor() {} }
  const THREE = {
    stats, Vector3: Vec3, Vector2: Vec2, Quaternion: Quat, Euler, Matrix4: Mat4, Color, Object3D: Obj3D,
    BufferGeometry: Geo, BufferAttribute: Attr, Float32BufferAttribute: Attr,
    BoxGeometry: BoxGeo, CylinderGeometry: BoxGeo, SphereGeometry: BoxGeo, PlaneGeometry: BoxGeo,
    ConeGeometry: BoxGeo, RingGeometry: BoxGeo, CircleGeometry: BoxGeo, TorusGeometry: BoxGeo,
    OctahedronGeometry: BoxGeo, ShapeGeometry: BoxGeo, LatheGeometry: BoxGeo, Shape,
    MeshStandardMaterial: Mat, MeshBasicMaterial: Mat, MeshLambertMaterial: Mat, MeshPhysicalMaterial: Mat, LineBasicMaterial: Mat,
    CanvasTexture: Tex, DataTexture: Tex, Group, Scene, Mesh, Line, InstancedMesh,
    DoubleSide: 2, FrontSide: 0, DynamicDrawUsage: 35048, SRGBColorSpace: 'srgb',
    Raycaster: class { set() {} intersectObject() { return []; } },
    ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
  };
  return THREE;
}

function testF215() {
  const fails = [];
  const p71 = path.join(TWIN, 'integration/world/adapters/71-starlink-leo-shell.js');
  const p72 = path.join(TWIN, 'integration/world/adapters/72-rf-link-budget.js');
  const p73 = path.join(TWIN, 'integration/world/adapters/73-gnss-leo-ekf.js');
  const p75 = path.join(TWIN, 'integration/world/adapters/75-gfold-precision-landing.js');
  for (const p of [p71, p72, p73, p75]) delete require.cache[require.resolve(p)];
  const S71 = require(p71);
  const S72 = require(p72);
  const S73 = require(p73);
  const S75 = require(p75);

  // --- 71-starlink-leo-shell ---
  if (!Number.isFinite(S71.computeGmstRad(NaN))) fails.push('71:computeGmstRad(NaN) non-finite');
  const sunNaN = S71.computeSunVectorEci(NaN);
  if (!sunNaN || !Number.isFinite(sunNaN.x) || !Number.isFinite(sunNaN.y) || !Number.isFinite(sunNaN.z)) fails.push('71:computeSunVectorEci(NaN) non-finite');
  const ecefNaN = S71.geodeticToEcefAndBasis(NaN, NaN, NaN);
  if (!ecefNaN || !Number.isFinite(ecefNaN.x) || !Number.isFinite(ecefNaN.up.z)) fails.push('71:geodeticToEcefAndBasis(NaN) non-finite');
  try {
    const eHuge = S71.createConstellationEngine({ planes: 256, satsPerPlane: 64 });
    if (eHuge.config.planes * eHuge.config.satsPerPlane > 4096) fails.push('71:createConstellationEngine huge planes uncapped (' + (eHuge.config.planes * eHuge.config.satsPerPlane) + ')');
  } catch (e) { fails.push('71:createConstellationEngine huge throws: ' + e.message); }
  try {
    const eBad = S71.createConstellationEngine({ planes: 0, satsPerPlane: -2, altitudeM: -1e7, eccentricity: 1.5, inclinationDeg: NaN });
    const p = eBad.propagate(NaN);
    if (!Number.isFinite(p.solarElevationDeg) || !Number.isFinite(eBad.orbitalMechanics.keplerPeriodSec)) fails.push('71:createConstellationEngine bad params non-finite');
    if (eBad.getSatelliteTelemetry(NaN) !== null) fails.push('71:getSatelliteTelemetry(NaN) returned non-null');
    if (eBad.getSatelliteTelemetry(0.5) !== null) fails.push('71:getSatelliteTelemetry(0.5) returned non-null');
  } catch (e) { fails.push('71:createConstellationEngine bad params throws: ' + e.message); }
  try {
    const r = S71.createThreeLeoLayer(null, null, null);
    if (r !== null) fails.push('71:createThreeLeoLayer(null) should return null');
  } catch (e) { fails.push('71:createThreeLeoLayer(null) throws: ' + e.message); }

  // --- 72-rf-link-budget ---
  try {
    if (S72.rayIntersectsAabb(0, 0, 0, 1, 0, 0, null) !== null) fails.push('72:rayIntersectsAabb(null) non-null');
  } catch (e) { fails.push('72:rayIntersectsAabb(null) throws: ' + e.message); }
  try {
    const lNaN = S72.traceUrbanLos({ x: 0, y: 0, z: 0 }, NaN, NaN);
    if (!lNaN || typeof lNaN.obstructed !== 'boolean') fails.push('72:traceUrbanLos(NaN,NaN) invalid');
  } catch (e) { fails.push('72:traceUrbanLos(NaN,NaN) throws: ' + e.message); }
  try {
    const l1 = S72.traceUrbanLos(null, 45, 45);
    const l2 = S72.traceUrbanLos({ x: 0, y: 0, z: 0 }, 45, 45, [null, {}]);
    if (!l1 || !l2) fails.push('72:traceUrbanLos(null/[null]) invalid');
  } catch (e) { fails.push('72:traceUrbanLos(null/[null]) throws: ' + e.message); }
  try {
    const ev = S72.evaluateSatelliteLink({ slantRangeKm: NaN, elevationDeg: NaN, azimuthDeg: NaN }, { x: 0, y: 0, z: 0 }, { obstacles: null });
    if (!ev || !Number.isFinite(ev.snrDb) || !Number.isFinite(ev.elevationDeg) || !Number.isFinite(ev.azimuthDeg)) fails.push('72:evaluateSatelliteLink(NaN) non-finite');
  } catch (e) { fails.push('72:evaluateSatelliteLink(NaN) throws: ' + e.message); }
  try {
    const aNull = S72.analyzeAshdodSkyAndSelectBeam(null, null);
    if (aNull !== null) fails.push('72:analyzeAshdodSkyAndSelectBeam(null) should return null');
    const engSmall = S71.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
    engSmall.propagate(Date.UTC(2026, 10, 25, 4));
    const aHuge = S72.analyzeAshdodSkyAndSelectBeam(engSmall, { x: 0, y: 2, z: 0 }, { azBins: 400, elBins: 100 });
    if (!aHuge || aHuge.totalDomeCells > 360 * 90) fails.push('72:analyzeAshdodSkyAndSelectBeam huge bins uncapped (' + (aHuge && aHuge.totalDomeCells) + ')');
  } catch (e) { fails.push('72:analyzeAshdodSkyAndSelectBeam null/huge throws: ' + e.message); }
  try {
    const dNull = S72.createThreeObstructionDome(null, null);
    if (dNull !== null) fails.push('72:createThreeObstructionDome(null) should return null');
    const T = makeFakeThree(), sc = new T.Scene();
    const dome = S72.createThreeObstructionDome(T, sc, { azBins: 400, elBins: 100 });
    if (dome.domeMesh.geometry.attributes.position.count > 360 * 90 * 6) fails.push('72:createThreeObstructionDome huge bins uncapped');
    dome.updateDome(null, null);
    dome.dispose();
  } catch (e) { fails.push('72:createThreeObstructionDome null/huge/updateDome throws: ' + e.message); }

  // --- 73-gnss-leo-ekf ---
  const idNaN = S73.createIdentity15(NaN);
  if (!Number.isFinite(idNaN[0])) fails.push('73:createIdentity15(NaN) non-finite');
  try {
    const u = S73.josephScalarUpdate15(null, null, null, 1, 1, 5);
    if (!u || u.accepted !== false) fails.push('73:josephScalarUpdate15(null) invalid');
  } catch (e) { fails.push('73:josephScalarUpdate15(null) throws: ' + e.message); }
  try {
    const ekf = S73.createNavigationEkfEngine(null);
    const st = ekf.stepNavigation(NaN, NaN, {}, null, null);
    if (!st || !Number.isFinite(st.tSec) || !Number.isFinite(st.ekfPosErrorM) || !Number.isFinite(st.naiveGpsErrorM) || !Number.isFinite(st.naiveGpsPos.x)) {
      fails.push('73:stepNavigation(NaN, {}) poisoned with NaN');
    }
  } catch (e) { fails.push('73:stepNavigation(NaN, {}) throws: ' + e.message); }
  try {
    const lNull = S73.createThreeEkfLayer(null, null);
    if (lNull !== null) fails.push('73:createThreeEkfLayer(null) should return null');
    const T = makeFakeThree(), sc = new T.Scene();
    const lyr = S73.createThreeEkfLayer(T, sc, { historyPoints: 0 });
    lyr.updateVisuals(null);
    lyr.dispose();
  } catch (e) { fails.push('73:createThreeEkfLayer(null/0/updateVisuals null) throws: ' + e.message); }

  // --- 75-gfold-precision-landing ---
  try {
    const ps = S75.evaluatePadState('toString', NaN);
    if (!ps || !ps.pad || ps.pad.id !== 'ashdod_port_barge' || !Number.isFinite(ps.pPadEnu[2])) fails.push('75:evaluatePadState("toString") invalid');
  } catch (e) { fails.push('75:evaluatePadState("toString") throws: ' + e.message); }
  try {
    const g = S75.solveGfoldConvexGuidance(null, null, null, null, NaN, null);
    if (!g || !Number.isFinite(g.touchdownErrM)) fails.push('75:solveGfoldConvexGuidance(null) non-finite');
    const gHuge = S75.solveGfoldConvexGuidance([0, 0, 50], [0, 0, -2], [0, 0, 6], [0, 0, 0], 14, { N: 5000, windAcc: null });
    if (!gHuge || gHuge.trajP.length > 2005 || !Number.isFinite(gHuge.touchdownErrM)) fails.push('75:solveGfoldConvexGuidance(N=5000) uncapped/NaN');
  } catch (e) { fails.push('75:solveGfoldConvexGuidance(null/5000) throws: ' + e.message); }
  try {
    const b1 = S75.runAshdodGfoldLandingBenchmark(null);
    const b2 = S75.runAshdodGfoldLandingBenchmark({ padKey: 'toString', tfSec: 0, N: 5000, windAcc: null });
    if (!b1 || !Number.isFinite(b1.gfoldTouchdownErrCm) || !b2 || !Number.isFinite(b2.uncompMissM)) fails.push('75:runAshdodGfoldLandingBenchmark(null/bad) non-finite');
  } catch (e) { fails.push('75:runAshdodGfoldLandingBenchmark(null/bad) throws: ' + e.message); }
  try {
    const glNull = S75.createThreeGfoldLayer(null, null, null);
    if (glNull !== null) fails.push('75:createThreeGfoldLayer(null) should return null');
    const T = makeFakeThree(), sc = new T.Scene();
    const gl = S75.createThreeGfoldLayer(T, sc, null);
    gl.rebuildTrajectories('toString', NaN);
    gl.updateLandingStep(NaN, NaN, NaN);
    gl.dispose();
  } catch (e) { fails.push('75:createThreeGfoldLayer(null/toString) throws: ' + e.message); }

  return { fails };
}

function testF216() {
  const fails = [];
  const labFiles = [
    '71-givat-yona-pergola.js',
    '72-givat-yona-water-towers.js',
    '75-promenade-bollards.js',
    '76-givat-yona-benches.js',
    '77-givat-yona-graffiti-wall.js',
    '78-street-gate.js',
    '79-jonah-plaque.js',
    '80-home-playground.js',
    '81-lido-railing.js',
  ];
  for (const name of labFiles) {
    const full = path.join(TWIN, 'integration/world/adapters/lab', name);
    const code = fs.readFileSync(full, 'utf8');
    // 1. Load without YZW must not throw
    try {
      vm.runInNewContext(code, { window: {}, globalThis: {} });
    } catch (e) { fails.push(name + ':load without YZW throws: ' + e.message); }
    // 2. init(null) without YZW_placeITM must not throw AND must not allocate GPU resources
    try {
      const T = makeFakeThree();
      let spec = null;
      const sandbox = {
        THREE: T,
        window: {},
        YZW: { register(s) { spec = s; } },
        document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) },
      };
      sandbox.globalThis = sandbox;
      vm.runInNewContext(code, sandbox);
      if (!spec) { fails.push(name + ':did not register'); continue; }
      const gBefore = T.stats.geos, mBefore = T.stats.mats;
      spec.init(null);
      if (T.stats.geos !== gBefore || T.stats.mats !== mBefore) {
        fails.push(name + ':init(null) leaked GPU allocations without scene/placeITM');
      }
      // 3. Normal init + dispose must dispose every texture at most once (no double dispose)
      const scene = new T.Scene();
      spec.init({ scene });
      if (scene.children.length !== 1) fails.push(name + ':init({scene}) did not add group');
      spec.dispose();
      if (scene.children.length !== 0) fails.push(name + ':dispose() left child in scene');
      if (T.stats.texDisposed > T.stats.texs) fails.push(name + ':double-disposed texture (' + T.stats.texDisposed + '>' + T.stats.texs + ')');
      if (T.stats.insts !== T.stats.instDisposed) fails.push(name + ':InstancedMesh leak (' + T.stats.instDisposed + '/' + T.stats.insts + ')');
    } catch (e) { fails.push(name + ':init/dispose throws: ' + e.message); }
  }
  return { fails };
}

function testF217() {
  const fails = [];
  // --- v2 ---
  const v2Path = path.join(TWIN, 'integration/world/lab/ariel-car-v2/57-ariel-car-v2.js');
  const v2Code = fs.readFileSync(v2Path, 'utf8');
  try {
    vm.runInNewContext(v2Code, { window: {}, globalThis: {} });
  } catch (e) { fails.push('ariel-car-v2:load without YZW throws: ' + e.message); }
  try {
    const T = makeFakeThree();
    let spec = null;
    const sb = { THREE: T, window: {}, YZW: { register(s) { spec = s; } }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) } };
    sb.globalThis = sb;
    vm.runInNewContext(v2Code, sb);
    const scene = new T.Scene(), car = new T.Group();
    car.userData.wheels = [];
    scene.add(car);
    spec.init({ scene });
    spec.dispose();
  } catch (e) { fails.push('ariel-car-v2:null ctx2d init/dispose throws: ' + e.message); }

  // --- v3 ---
  const v3Path = path.join(TWIN, 'integration/world/lab/ariel-car-v3/57-ariel-car-v3.js');
  delete require.cache[require.resolve(v3Path)];
  const V3 = require(v3Path);
  try {
    if (V3.buildAudiA1Mesh(null) !== null) fails.push('ariel-car-v3:buildAudiA1Mesh(null) should return null');
    if (V3.buildParkingBayMesh(null) !== null) fails.push('ariel-car-v3:buildParkingBayMesh(null) should return null');
  } catch (e) { fails.push('ariel-car-v3:build*(null) throws: ' + e.message); }
  const xz = V3.itmToWorldXZ(null, NaN, NaN);
  if (!xz || !Number.isFinite(xz.x) || !Number.isFinite(xz.z)) fails.push('ariel-car-v3:itmToWorldXZ(null,NaN,NaN) non-finite');
  try {
    const T = makeFakeThree(), scene = new T.Scene();
    const mnt = V3.mountInWorld({ THREE: T, scene });
    mnt.playerCarMesh.userData.spinWheels(Infinity, NaN);
    if (!Number.isFinite(mnt.playerCarMesh.children[mnt.playerCarMesh.children.length - 1].children[0].rotation.x)) {
      fails.push('ariel-car-v3:spinWheels(Infinity) poisoned rotation');
    }
    mnt.dispose();
    if (T.stats.geoDisposed < T.stats.geos || T.stats.matDisposed < T.stats.mats) {
      fails.push('ariel-car-v3:mountInWorld().dispose() leaked GPU geos=' + T.stats.geoDisposed + '/' + T.stats.geos + ' mats=' + T.stats.matDisposed + '/' + T.stats.mats);
    }
    // double-init via createHostDescriptor must dispose first instance
    const desc = V3.createHostDescriptor();
    const sc2 = new T.Scene();
    desc.init({ THREE: T, scene: sc2 });
    desc.init({ THREE: T, scene: sc2 });
    if (sc2.children.length !== 1) fails.push('ariel-car-v3:createHostDescriptor double-init leaked parkedGroup (' + sc2.children.length + ')');
    desc.dispose();
  } catch (e) { fails.push('ariel-car-v3:mountInWorld/descriptor throws: ' + e.message); }

  // --- g4 ---
  const g4Path = path.join(TWIN, 'integration/world/lab/ariel-car-g4/57-ariel-car-g4.js');
  delete require.cache[require.resolve(g4Path)];
  const G4 = require(g4Path);
  try {
    if (G4.plateTex() !== null) fails.push('ariel-car-g4:plateTex() without THREE should return null');
    if (G4.rimTex() !== null) fails.push('ariel-car-g4:rimTex() without THREE should return null');
    if (G4.build() !== null) fails.push('ariel-car-g4:build() without THREE should return null');
  } catch (e) { fails.push('ariel-car-g4:without THREE throws: ' + e.message); }

  return { fails };
}

function testF218() {
  const fails = [];
  // --- 65-bina-bonah-assets.js ---
  const binaCode = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/65-bina-bonah-assets.js'), 'utf8');
  try {
    const T = makeFakeThree();
    let spec = null;
    const win = { THREE: T, YZW: { register(s) { spec = s; } } };
    const sb = { window: win, globalThis: win };
    vm.runInNewContext(binaCode, sb);
    const sc = new T.Scene();
    spec.init({ scene: sc });
    win.ESHBinaBonah.spawnInScene('BL-01', 1, 2, 3);
    // double-init must clean old spawned mesh
    spec.init({ scene: sc });
    if (sc.children.length !== 0) fails.push('65-bina-bonah:double-init leaked previous spawned mesh (' + sc.children.length + ')');
    win.ESHBinaBonah.spawnInScene('SITE-06', 1, 2, 3);
    // dispose() with NO world arg must still remove mesh from parent scene
    spec.dispose();
    if (sc.children.length !== 0) fails.push('65-bina-bonah:dispose() without world arg left mesh in scene');
  } catch (e) { fails.push('65-bina-bonah throws: ' + e.message); }

  // --- jlm/01-kotel.js ---
  const kotelPath = path.join(TWIN, 'integration/world/adapters/jlm/01-kotel.js');
  delete require.cache[require.resolve(kotelPath)];
  const K = require(kotelPath);
  try {
    if (K.area2([null, [1, 2], [3, 4]]) !== 0) fails.push('01-kotel:area2([null,...]) non-zero');
    const o = K.offsetRing([null, [1, 2], [3, 4]], 0.3);
    if (!Array.isArray(o)) fails.push('01-kotel:offsetRing([null,...]) invalid');
    K.edges([null, [1, 2]]);
    K.westChain([null, [1, 2]]);
    if (K.along([null], 5) !== null) fails.push('01-kotel:along([null],5) non-null');
  } catch (e) { fails.push('01-kotel:null geometry throws: ' + e.message); }
  try {
    let calls = 0;
    const bNeg = K.blocks('herod', 25.6, () => { if (++calls > 500) throw new Error('infinite-loop'); return -10; });
    if (!Array.isArray(bNeg) || bNeg.length === 0) fails.push('01-kotel:blocks negative rnd failed');
    const bHuge = K.blocks('herod', 50000, () => 0.5);
    if (bHuge.length > 5000) fails.push('01-kotel:blocks huge period uncapped (' + bHuge.length + ')');
  } catch (e) { fails.push('01-kotel:blocks bad rnd/period throws: ' + e.message); }

  // --- 33-lookpro.js ---
  const lpCode = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/33-lookpro.js'), 'utf8');
  try {
    const win = {};
    vm.runInNewContext(lpCode, { window: win, globalThis: win });
  } catch (e) { fails.push('33-lookpro:load without YZW throws: ' + e.message); }
  try {
    let spec = null, disposedCount = 0;
    const win = {
      YZW: { register(s) { spec = s; }, plugins: () => [], enable() {} },
    };
    vm.runInNewContext(lpCode, { window: win, globalThis: win, YZW: win.YZW, setTimeout, clearTimeout });
    // init when LookPro missing must not crash
    spec.init({}, {}).catch(e => fails.push('33-lookpro:init without LookPro rejected: ' + e.message));
    win.LookPro = { plugin: () => ({ init: async () => {}, dispose: () => { disposedCount++; } }) };
    spec.init({}, {});
    spec.init({}, {});
    if (disposedCount < 1) fails.push('33-lookpro:double-init did not dispose prior instance');
    spec.dispose({});
  } catch (e) { fails.push('33-lookpro:init/dispose throws: ' + e.message); }

  // --- scan/measure.js & scan/measure-site.js ---
  for (const rel of ['scan/measure.js', 'scan/measure-site.js']) {
    const code = fs.readFileSync(path.join(TWIN, rel), 'utf8');
    // 1. Missing <main> in measure.js
    if (rel === 'scan/measure.js') {
      try {
        const sb = {
          window: { addEventListener() {} },
          document: { head: { appendChild() {} }, createElement: () => ({ style: {}, addEventListener() {}, querySelectorAll: () => [] }), querySelector: () => null, getElementById: () => null },
          localStorage: { getItem: () => null, setItem() {} },
        };
        sb.globalThis = sb;
        vm.runInNewContext(code, sb);
      } catch (e) { fails.push(rel + ':missing <main> throws: ' + e.message); }
    }
    // 2. Math & prototype lookup checks via mock DOM
    try {
      const els = Object.create(null);
      const mkEl = (id, val = '30') => ({
        id, value: val, textContent: '', innerHTML: '', hidden: false, className: '', style: {}, width: 280, height: 280, clientWidth: 300,
        addEventListener() {}, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200 }),
        querySelectorAll: () => [], parentNode: { insertBefore() {} },
      });
      for (const id of ['tShot', 'tMeas', 'mmP', 'mmH', 'mFile', 'mLast', 'mAutoH', 'mUndo', 'mClear', 'mSave', 'mW', 'mH', 'mWs', 'mHs', 'mCam', 'mCams', 'mF', 'mFs', 'mSigTap', 'mNote', 'mOut', 'mHint', 'mCv', 'mLoupe', 'mPlaneIn', 'mHgtIn', 'mFsrc']) {
        els[id] = mkEl(id, id === 'mCam' ? '1.5' : id === 'mF' ? '26' : id === 'mSigTap' ? '2' : '30');
      }
      const listeners = {};
      const win = {
        devicePixelRatio: 1,
        addEventListener(k, fn) { (listeners[k] = listeners[k] || []).push(fn); },
      };
      const doc = {
        head: { appendChild() {} },
        createElement: () => mkEl('dyn'),
        querySelector: () => mkEl('main'),
        getElementById: (id) => els[id] || null,
      };
      const sb = {
        window: win, document: doc, devicePixelRatio: 1,
        localStorage: { getItem: () => null, setItem() {} },
        Math, Number, Array, Object, Date, JSON, String, isFinite, DataView,
      };
      sb.globalThis = sb;
      vm.runInNewContext(code, sb);
      const api = win.__esh27measure;
      if (!api) { fails.push(rel + ':no __esh27measure'); continue; }
      // computeHeight with f35=0 or iw=0 must not return Infinity/NaN
      api.M.iw = 0; api.M.ih = 0; api.M.f35 = 0;
      api.M.pts = [[0, 100], [0, 200], [0, 50]];
      const ch0 = api.computeHeight();
      if (ch0 && ch0.rows && ch0.rows[0] && ch0.rows[0].H && !Number.isFinite(ch0.rows[0].H.m)) {
        fails.push(rel + ':computeHeight(iw=0) non-finite');
      }
      // computePlane with null entry in M.pts must not crash
      api.M.iw = 1000; api.M.ih = 1000; api.M.f35 = 26;
      api.M.pts = [[0, 0], [100, 0], [100, 100], [0, 100], null, [50, 50]];
      api.computePlane();
      // draw() with getContext('2d')===null must not crash
      api.M.img = { width: 100, height: 100, close() {} };
      if (typeof api.redraw === 'function') api.redraw();
      else if (listeners.resize && listeners.resize[0]) listeners.resize[0]();
      // calStat('toString') prototype check via mode('toString') + calc trigger
      api.M.mode = 'toString';
      els.mUndo.onclick();
      // pagehide listener should be registered for M.img cleanup
      if (!listeners.pagehide || !listeners.pagehide.length) {
        fails.push(rel + ':missing pagehide cleanup listener for ImageBitmap');
      }
    } catch (e) { fails.push(rel + ':edge-case throws: ' + e.message); }
  }

  return { fails };
}

(async () => {
  const f215 = testF215();
  const f216 = testF216();
  const f217 = testF217();
  const f218 = testF218();

  // Live browser verification on world/index.html
  const { server, port } = await startStaticServer(TWIN);
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  let live = {};
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        errs.push('console: ' + m.text().slice(0, 180));
      }
    });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });

    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForTimeout(800);

    live = await page.evaluate(() => {
      const res = {
        faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1,
        leoOk: false, rfOk: false, ekfOk: false, gfoldOk: false, binaOk: false,
      };
      // 71-starlink-leo-shell live check
      if (window.TwinStarlinkLeoShell) {
        try {
          const eng = window.TwinStarlinkLeoShell.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
          eng.propagate(NaN);
          res.leoOk = eng.getSatelliteTelemetry(NaN) === null && Number.isFinite(window.TwinStarlinkLeoShell.computeGmstRad(NaN));
        } catch (e) { res.leoErr = e.message; }
      }
      // 72-rf-link-budget live check
      if (window.TwinRfLinkBudget) {
        try {
          const l = window.TwinRfLinkBudget.traceUrbanLos(null, NaN, NaN);
          const ev = window.TwinRfLinkBudget.evaluateSatelliteLink({ slantRangeKm: NaN, elevationDeg: NaN, azimuthDeg: NaN }, { x: 0, y: 0, z: 0 });
          res.rfOk = !!(l && ev && Number.isFinite(ev.snrDb) && Number.isFinite(ev.elevationDeg));
        } catch (e) { res.rfErr = e.message; }
      }
      // 73-gnss-leo-ekf live check (raw tSec NaN poison)
      if (window.TwinGnssLeoEkf) {
        try {
          const ekf = window.TwinGnssLeoEkf.createNavigationEkfEngine();
          const st = ekf.stepNavigation(NaN, NaN, null, null, null);
          res.ekfOk = Number.isFinite(st.tSec) && Number.isFinite(st.naiveGpsErrorM) && Number.isFinite(st.ekfPosErrorM);
        } catch (e) { res.ekfErr = e.message; }
      }
      // 75-gfold-precision-landing live check ('toString' prototype lookup)
      if (window.TwinGfoldPrecisionLanding) {
        try {
          const ps = window.TwinGfoldPrecisionLanding.evaluatePadState('toString', NaN);
          res.gfoldOk = !!(ps && ps.pad && ps.pad.id === 'ashdod_port_barge' && Number.isFinite(ps.pPadEnu[2]));
        } catch (e) { res.gfoldErr = e.message; }
      }
      // 65-bina-bonah live check
      if (window.ESHBinaBonah) {
        try {
          const m = window.ESHBinaBonah.spawnInScene('BL-01', NaN, NaN, NaN);
          res.binaOk = !!(m && m.position && Number.isFinite(m.position.x));
          if (m && m.parent) m.parent.remove(m);
        } catch (e) { res.binaErr = e.message; }
      } else {
        res.binaOk = true;
      }
      return res;
    });
    live.errs = errs;
    if (tag === 'after') {
      await page.screenshot({ path: path.join(SHOTS, `dh45_world_after.jpg`), type: 'jpeg', quality: 65 });
    }
  } finally {
    await browser.close();
    server.close();
  }

  const findings = [];
  if (f215.fails.length) findings.push('F215: ' + f215.fails.join('; '));
  if (f216.fails.length) findings.push('F216: ' + f216.fails.join('; '));
  if (f217.fails.length) findings.push('F217: ' + f217.fails.join('; '));
  if (f218.fails.length) findings.push('F218: ' + f218.fails.join('; '));
  if (!live.leoOk) findings.push('LIVE:71-starlink-leo-shell failed ' + (live.leoErr || ''));
  if (!live.rfOk) findings.push('LIVE:72-rf-link-budget failed ' + (live.rfErr || ''));
  if (!live.ekfOk) findings.push('LIVE:73-gnss-leo-ekf NaN poison ' + (live.ekfErr || ''));
  if (!live.gfoldOk) findings.push('LIVE:75-gfold prototype crash ' + (live.gfoldErr || ''));
  if (!live.binaOk) findings.push('LIVE:65-bina-bonah failed ' + (live.binaErr || ''));
  if (live.faults !== 0) findings.push('LIVE:faults=' + live.faults);
  if (live.errs && live.errs.length) findings.push('LIVE:errs=' + live.errs.join(' | '));

  const out = { tag, f215, f216, f217, f218, live, findings };
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R45_RESULTS.json'), JSON.stringify(out, null, 2));
  console.log(`=== DEEP HUNT R45 (${tag}) ===`);
  console.log('FINDINGS:', findings.length);
  console.log(JSON.stringify(out, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
