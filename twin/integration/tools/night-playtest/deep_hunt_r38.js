// Deep interactive bug hunt Round 38 (lane l029 — Continuous Base Packet 029)
// Targets lightly-audited runtime adapters & core department modules across r1-r37:
// 1. F187 (adapters/34-negev-desert-biome.js + adapters/02-security-and-unhang-fixes.js + adapters/05-mapi-itm-and-dem-bridge-v2.js):
//    - 34-negev-desert-biome.js: hexToRgbLinear('#ZZZZZZ') silent black [0,0,0] instead of fallback;
//      generateWadiFloraPlacements({ tileE_km: NaN }) -> NaN coordinates; wadiPolylineItm with null/short/NaN points crashes;
//      applyNegevLookToWorld with non-object world.biome crashes; double init resets _negevBiomeActive without disposing; update missing camera.position/toItm throw.
//    - 02-security-and-unhang-fixes.js: formatBuildingPopupSafe({ fl: null, fh: '' }) renders false "0 קומות · 0 מ'";
//      computeToastOffsetTopPx(true, 'abc') returns NaN; getIsolatedAccountStorageKey({ hostname: null }) returns 'w27.sandbox.null._';
//      installLoadingWatchdog(doc, { timeoutMs: -5 | NaN | 'bad' }) keeps invalid timeoutMs.
//    - 05-mapi-itm-and-dem-bridge-v2.js: hermite01(NaN) returns NaN; double init(world) overwrites prevSampler with sampleAshdodBareEarthDtm
//      so dispose(world) fails to restore original sampler or delete it!
// 2. F188 (adapters/74-uav-6dof-aerospace.js):
//    - quatMul/quatNormalize/quatToRotMat/quatToEulerDeg crash on null or return NaN on [NaN,0,0,0];
//      evaluateAshdodWindField(null, NaN, NaN) crashes / NaN windVec when z=NaN;
//      evaluateReferenceCorridor(NaN) & evaluateDa38ccHybridPowerplant(NaN, NaN, NaN, NaN) return NaN;
//      stepUav6DofRk4(null, ...) / options=null / dt=NaN|0|10 crashes or blows up to NaN;
//      runAshdod6DofWindBenchmark(null) / steps=0|1e9 crashes / NaN / DoS;
//      createThreeUav6DofLayer(THREE, null) / updateUavPose(null) / updateWindVectors(NaN) crashes / poisons GPU buffers.
// 3. F189 (adapters/77-floating-origin-lod.js + adapters/78-eoir-lidar-gimbal.js):
//    - 77-floating-origin-lod.js: splitDoubleToTwoFloat32(Infinity/NaN) -> NaN; splitVec3Double(null) crashes;
//      computeDepthBufferPrecision(100, 10, 10) div-by-0 / logC<=0 -> NaN;
//      computeAtmosphericScattering(100, 0, NaN) silently overrides zenith=0 with 35 & NaN skyColorRGB;
//      computeScreenSpaceErrorPx(..., fovYDeg=0|180|NaN) -> Infinity/NaN;
//      runCurbstoneJitterBenchmark(0|NaN|1e9) -> NaN / DoS;
//      new FloatingOriginScaleController(null) / updateAtDistance(100, NaN, NaN, NaN) crashes / NaN;
//      createThreeCurbstoneMicroLayer(THREE, null) / applyJitterSimulation(false, NaN) crashes / NaN pos.
//    - 78-eoir-lidar-gimbal.js: computeGimbalOpticsAndGsd(65, 0, 3, NaN) silently overrides nadir=0 with 25 & NaN LOS;
//      planckSpectralRadiance(0, 0) & integrateLwirBandRadianceRk4(0) & evaluateThermalInspectionSignature(NaN, -300, -300) -> NaN/Infinity;
//      computeLidarRangeUncertainty(71.72, 90|NaN) -> huge/NaN;
//      runLidarPermitComparisonScan('toString') PROTOTYPE LOOKUP -> 640 NaN points;
//      createThreeEoirLidarLayer(THREE, null, null) / applyPointCloud(null) / updateGimbalFrustum(null, NaN) / renderEoirLidarPipCanvas(..., null, null) crashes.
// 4. F190 (sky/src/{hebrew,zmanim,calib}.js + sky/dist + maritime/src/{geom,grid}.js + physics/src/drone.js):
//    - sky/src/hebrew.js: rdFromHebrew(NaN|5785, 1e9, 1) NaN/DoS; formatHebrew(null) crash; hebrewFromRd(1e18) infinite loop guard.
//    - sky/src/zmanim.js: zmanim(..., null) crash; zmanim(NaN,...) NaN.
//    - sky/src/calib.js: project(..., {yaw:NaN}) NaN; solveCamera([null], ...) & calibrateFromPhoto({marks:[null]}) crash; solveCamera f=0 div-by-0.
//    - maritime/src/grid.js: terrainSampler(null) / fillFromTiles(null, null) / buildGrid(null | nx:0 | profile:[]) / contour(null) crashes; breakDepth(NaN) NaN; resample(line, 1e-9) OOM cap.
//    - maritime/src/geom.js: makeKit(null) crash; hullGeo(..., bowFrac=0, ..., N=0) div-by-0 NaN; instanced(..., count<=0) / setCol(OOB|null) crash; merge([null]) crash.
//    - physics/src/drone.js: createDrone(null | {params:{mass:0}}) crash/NaN; qMul/qRotate/qFromAxisAngle(null) crash; createStepper(drone, {h:0|-1|NaN}) INFINITE LOOP; boxCollider([null]) crash.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');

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

function makeThreeMock() {
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  }
  class Quat {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
    set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
    setFromEuler() { return this; }
    normalize() {
      const l = Math.hypot(this.x, this.y, this.z, this.w) || 1;
      this.x /= l; this.y /= l; this.z /= l; this.w /= l; return this;
    }
  }
  class Euler { set() { return this; } }
  class Matrix4 {
    constructor() { this.elements = new Float32Array(16); }
    compose() { return this; }
  }
  class Color {
    constructor(c = 0xffffff) { this.isColor = true; this.r = 1; this.g = 1; this.b = 1; this.setHex(c); }
    setHex(h) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; return this; }
  }
  class BufferAttribute {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = Math.floor(array.length / itemSize); this.needsUpdate = false; }
    setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; }
    setUsage() { return this; }
  }
  class Float32BufferAttribute extends BufferAttribute {
    constructor(arr, itemSize) { super(new Float32Array(arr), itemSize); }
  }
  class InstancedBufferAttribute extends BufferAttribute {}
  class BufferGeometry {
    constructor() { this.attributes = {}; this.disposed = false; }
    setAttribute(n, a) { this.attributes[n] = a; return this; }
    getAttribute(n) { return this.attributes[n]; }
    rotateX() { return this; }
    applyMatrix4() { return this; }
    clone() {
      const g = new BufferGeometry();
      for (const k of Object.keys(this.attributes)) {
        const a = this.attributes[k];
        g.setAttribute(k, new BufferAttribute(new Float32Array(a.array), a.itemSize));
      }
      return g;
    }
    computeVertexNormals() {
      const p = this.attributes.position;
      if (p) this.attributes.normal = new BufferAttribute(new Float32Array(p.array.length), 3);
    }
    computeBoundingSphere() {}
    computeBoundingBox() {}
    dispose() { this.disposed = true; }
  }
  class BoxGeometry extends BufferGeometry {
    constructor() { super(); this.setAttribute('position', new Float32BufferAttribute(new Array(36 * 3).fill(0), 3)); this.computeVertexNormals(); }
  }
  class ConeGeometry extends BoxGeometry {}
  class CylinderGeometry extends BoxGeometry {}
  class SphereGeometry extends BoxGeometry {}
  class Material {
    constructor(o) { Object.assign(this, o || {}); this.color = new Color(o && o.color != null ? o.color : 0xffffff); this.disposed = false; }
    dispose() { this.disposed = true; }
  }
  class Object3D {
    constructor() { this.position = new Vec3(); this.scale = new Vec3(1, 1, 1); this.quaternion = new Quat(); this.matrix = new Matrix4(); this.children = []; this.parent = null; }
    add(c) { this.children.push(c); c.parent = this; }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; }
    updateMatrix() {}
  }
  class Group extends Object3D {}
  class Mesh extends Object3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  class LineSegments extends Mesh {}
  class InstancedMesh extends Mesh {
    constructor(g, m, count) {
      super(g, m);
      this.count = count;
      this.instanceMatrix = { needsUpdate: false, setUsage() {} };
      this.instanceColor = { needsUpdate: false };
    }
    setMatrixAt() {}
    setColorAt() {}
    dispose() { this.disposed = true; }
  }
  return {
    Vector3: Vec3, Quaternion: Quat, Euler, Matrix4, Color,
    BufferAttribute, Float32BufferAttribute, InstancedBufferAttribute,
    BufferGeometry, BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry,
    MeshStandardMaterial: Material, MeshLambertMaterial: Material, MeshBasicMaterial: Material, LineBasicMaterial: Material,
    Object3D, Group, Mesh, LineSegments, InstancedMesh,
    DoubleSide: 2, DynamicDrawUsage: 35048,
  };
}

function testF187() {
  const fails = [];
  // 1. 34-negev-desert-biome.js
  const negev = require(path.join(TWIN, 'integration/world/adapters/34-negev-desert-biome.js'));
  const badHex = negev.hexToRgbLinear('#ZZZZZZ');
  const defHex = negev.hexToRgbLinear('#D4BA8E');
  if (badHex[0] === 0 && badHex[1] === 0 && badHex[2] === 0) {
    fails.push('34-negev: hexToRgbLinear("#ZZZZZZ") returned black [0,0,0] instead of fallback #D4BA8E');
  }
  if (Math.abs(badHex[0] - defHex[0]) > 1e-5) {
    fails.push('34-negev: hexToRgbLinear("#ZZZZZZ") did not match fallback');
  }
  try {
    const fl = negev.generateWadiFloraPlacements({ tileE_km: NaN, tileN_km: NaN, maxInstances: 10, wadiPolylineItm: [null, [NaN, 1], [180500, 572500]] });
    if (fl.some(p => !Number.isFinite(p.itmE) || !Number.isFinite(p.itmN) || !Number.isFinite(p.wadiDistanceM))) {
      fails.push('34-negev: generateWadiFloraPlacements produced NaN coordinates on NaN tileE/tileN');
    }
  } catch (e) {
    fails.push('34-negev: generateWadiFloraPlacements crashed on malformed wadiPolylineItm: ' + e.message);
  }
  try {
    const w = { biome: 'corrupted-string', fog: { density: 0.001 } };
    negev.applyNegevLookToWorld(w, null);
    if (!w.biome || typeof w.biome !== 'object' || w.biome.active !== 'negev_desert_v1') {
      fails.push('34-negev: applyNegevLookToWorld failed when world.biome was non-object');
    }
  } catch (e) {
    fails.push('34-negev: applyNegevLookToWorld crashed on non-object world.biome: ' + e.message);
  }

  // 2. 02-security-and-unhang-fixes.js
  const sec = require(path.join(TWIN, 'integration/world/adapters/02-security-and-unhang-fixes.js'));
  const popNull = sec.formatBuildingPopupSafe({ f: 'בית', fl: null, fh: '' });
  if (/0 קומות|0 מ'/.test(popNull)) {
    fails.push('02-sec: formatBuildingPopupSafe({fl:null, fh:""}) falsely rendered 0 floors/height: ' + popNull);
  }
  const toastOff = sec.computeToastOffsetTopPx(true, 'abc');
  if (!Number.isFinite(toastOff)) {
    fails.push('02-sec: computeToastOffsetTopPx(true, "abc") returned NaN');
  }
  const isoNull = sec.getIsolatedAccountStorageKey({ hostname: null, pathname: null });
  if (isoNull.includes('.null.')) {
    fails.push('02-sec: getIsolatedAccountStorageKey({hostname:null}) produced literal .null.: ' + isoNull);
  }
  const wdNeg = sec.installLoadingWatchdog(null, { timeoutMs: -5 });
  const wdNan = sec.installLoadingWatchdog(null, { timeoutMs: NaN });
  if (!(Number.isFinite(wdNeg.timeoutMs) && wdNeg.timeoutMs > 0 && Number.isFinite(wdNan.timeoutMs) && wdNan.timeoutMs > 0)) {
    fails.push(`02-sec: installLoadingWatchdog kept invalid timeoutMs (${wdNeg.timeoutMs}, ${wdNan.timeoutMs})`);
  }

  // 3. 05-mapi-itm-and-dem-bridge-v2.js
  const dtm = require(path.join(TWIN, 'integration/world/adapters/05-mapi-itm-and-dem-bridge-v2.js'));
  if (!Number.isFinite(dtm.hermite01(NaN))) {
    fails.push('05-mapi-dtm: hermite01(NaN) returned NaN');
  }
  const origFn = () => 42;
  const fakeW = { sampleBareEarthDtm: origFn };
  dtm.ADAPTER_SPEC.init(fakeW);
  dtm.ADAPTER_SPEC.init(fakeW); // double init!
  dtm.ADAPTER_SPEC.dispose(fakeW);
  if (fakeW.sampleBareEarthDtm !== origFn) {
    fails.push('05-mapi-dtm: double init() clobbered prevSampler so dispose() failed to restore original sampler');
  }
  return { fails };
}

function testF188() {
  const fails = [];
  const uav = require(path.join(TWIN, 'integration/world/adapters/74-uav-6dof-aerospace.js'));
  try {
    const qn = uav.quatNormalize([NaN, 0, 0, 0]);
    if (!qn.every(Number.isFinite)) fails.push('74-uav: quatNormalize([NaN,0,0,0]) returned NaN');
    const qm = uav.quatMul(null, [1, 0, 0, 0]);
    if (!qm.every(Number.isFinite)) fails.push('74-uav: quatMul(null, ...) returned non-finite');
    const eu = uav.quatToEulerDeg(null);
    if (!Number.isFinite(eu.rollDeg) || !Number.isFinite(eu.pitchDeg) || !Number.isFinite(eu.yawDeg)) {
      fails.push('74-uav: quatToEulerDeg(null) returned NaN');
    }
  } catch (e) {
    fails.push('74-uav: quaternion helpers crashed on null/NaN: ' + e.message);
  }
  try {
    const wf = uav.evaluateAshdodWindField([0, 0, NaN], NaN, NaN);
    if (!wf.windVec.every(Number.isFinite) || !Number.isFinite(wf.windSpeedMps)) {
      fails.push('74-uav: evaluateAshdodWindField produced NaN on NaN inputs');
    }
    const wfNull = uav.evaluateAshdodWindField(null, 0, 14);
    if (!wfNull.windVec.every(Number.isFinite)) fails.push('74-uav: evaluateAshdodWindField(null) non-finite');
  } catch (e) {
    fails.push('74-uav: evaluateAshdodWindField crashed on null/NaN: ' + e.message);
  }
  const ref = uav.evaluateReferenceCorridor(NaN);
  if (!ref.pRef.every(Number.isFinite) || !ref.vRef.every(Number.isFinite)) {
    fails.push('74-uav: evaluateReferenceCorridor(NaN) produced NaN');
  }
  const pp = uav.evaluateDa38ccHybridPowerplant(NaN, NaN, NaN, NaN);
  if (!Number.isFinite(pp.reqElectricalPowerW) || !Number.isFinite(pp.soc) || !Number.isFinite(pp.rpm)) {
    fails.push('74-uav: evaluateDa38ccHybridPowerplant(NaN...) produced NaN');
  }
  try {
    const st0 = { p: [0, 38, 42], v: [5, 0, 0], q: [1, 0, 0, 0], omega: [0, 0, 0], soc: 0.82 };
    const st1 = uav.stepUav6DofRk4(st0, NaN, NaN, null);
    const st2 = uav.stepUav6DofRk4(st0, 10, 0, {}); // huge dt blowup check
    const st3 = uav.stepUav6DofRk4(null, 0.05, 0, {});
    if (!st1.p.every(Number.isFinite) || !st2.p.every(Number.isFinite) || !st3.p.every(Number.isFinite)) {
      fails.push('74-uav: stepUav6DofRk4 returned non-finite state on NaN/huge dt/null');
    }
  } catch (e) {
    fails.push('74-uav: stepUav6DofRk4 crashed on null/NaN: ' + e.message);
  }
  try {
    const bm0 = uav.runAshdod6DofWindBenchmark({ steps: 0, dt: NaN });
    const bmNull = uav.runAshdod6DofWindBenchmark(null);
    if (!Number.isFinite(bm0.rmseSo3M) || !Number.isFinite(bmNull.rmseSo3M)) {
      fails.push('74-uav: runAshdod6DofWindBenchmark returned NaN on steps=0 or null options');
    }
  } catch (e) {
    fails.push('74-uav: runAshdod6DofWindBenchmark crashed on null/steps=0: ' + e.message);
  }
  try {
    const T = makeThreeMock();
    const layer = uav.createThreeUav6DofLayer(T, null);
    layer.updateUavPose(null);
    layer.updateWindVectors(NaN, NaN);
    const arr = layer.windLines.geometry.getAttribute('position').array;
    if (Array.from(arr).some(x => !Number.isFinite(x))) {
      fails.push('74-uav: updateWindVectors(NaN) poisoned wind position buffer');
    }
    layer.dispose();
  } catch (e) {
    fails.push('74-uav: createThreeUav6DofLayer/updateUavPose crashed on null: ' + e.message);
  }
  return { fails };
}

function testF189() {
  const fails = [];
  // 1. 77-floating-origin-lod.js
  const fo = require(path.join(TWIN, 'integration/world/adapters/77-floating-origin-lod.js'));
  const spInf = fo.splitDoubleToTwoFloat32(Infinity);
  if (!Number.isFinite(spInf.hi) || !Number.isFinite(spInf.lo)) {
    fails.push('77-fo: splitDoubleToTwoFloat32(Infinity) returned non-finite');
  }
  try {
    const rel = fo.computeTwoFloatRelativeVec3(null, null);
    if (Array.from(rel).some(x => !Number.isFinite(x))) fails.push('77-fo: computeTwoFloatRelativeVec3(null,null) non-finite');
  } catch (e) {
    fails.push('77-fo: computeTwoFloatRelativeVec3(null,null) crashed: ' + e.message);
  }
  const dpEq = fo.computeDepthBufferPrecision(100, 10, 10, 0, 0);
  if (!Number.isFinite(dpEq.stdMinDeltaM) || !Number.isFinite(dpEq.logMinDeltaM) || !Number.isFinite(dpEq.logNdcValue)) {
    fails.push('77-fo: computeDepthBufferPrecision(100,10,10,0,0) returned NaN/Infinity');
  }
  const atm0 = fo.computeAtmosphericScattering(100, 0, 42, 32);
  const atm35 = fo.computeAtmosphericScattering(100, 35, 42, 32);
  if (Math.abs(atm0.opticalDepthRGB[2] - atm35.opticalDepthRGB[2]) < 1e-6) {
    fails.push('77-fo: computeAtmosphericScattering(100, 0) silently overrode viewZenithDeg=0 with 35');
  }
  const atmNan = fo.computeAtmosphericScattering(100, 20, NaN, 32);
  if (atmNan.skyColorRGB.some(x => !Number.isFinite(x))) {
    fails.push('77-fo: computeAtmosphericScattering(..., sunZenithDeg=NaN) returned NaN skyColorRGB');
  }
  const sse0 = fo.computeScreenSpaceErrorPx(100, 1, 800, 0);
  if (!Number.isFinite(sse0)) fails.push('77-fo: computeScreenSpaceErrorPx(fovY=0) returned Infinity/NaN');
  const jb0 = fo.runCurbstoneJitterBenchmark(0);
  if (!Number.isFinite(jb0.rmseEcefCm) || !Number.isFinite(jb0.jitterReductionPct)) {
    fails.push('77-fo: runCurbstoneJitterBenchmark(0) returned NaN');
  }
  try {
    const ctrl = new fo.FloatingOriginScaleController(null);
    const m = ctrl.updateAtDistance(100, NaN, NaN, NaN);
    if (!Number.isFinite(m.ssePx) || m.anchorEnu.some(x => !Number.isFinite(x))) {
      fails.push('77-fo: FloatingOriginScaleController.updateAtDistance(NaN) returned NaN');
    }
  } catch (e) {
    fails.push('77-fo: new FloatingOriginScaleController(null) crashed: ' + e.message);
  }
  try {
    const T = makeThreeMock();
    const micro = fo.createThreeCurbstoneMicroLayer(T, null);
    micro.applyJitterSimulation(false, NaN);
    if (!Number.isFinite(micro.group.position.x)) fails.push('77-fo: applyJitterSimulation(false, NaN) poisoned position');
    micro.dispose();
  } catch (e) {
    fails.push('77-fo: createThreeCurbstoneMicroLayer(T, null) crashed: ' + e.message);
  }

  // 2. 78-eoir-lidar-gimbal.js
  const eoir = require(path.join(TWIN, 'integration/world/adapters/78-eoir-lidar-gimbal.js'));
  const opt0 = eoir.computeGimbalOpticsAndGsd(65, 0, 3, NaN);
  if (opt0.nadirAngleDeg !== 0) {
    fails.push('78-eoir: computeGimbalOpticsAndGsd(65, 0) silently overrode nadirAngleDeg=0 with ' + opt0.nadirAngleDeg);
  }
  if (!Number.isFinite(opt0.residualLosUrad) || !Number.isFinite(opt0.losBlurRatioPx)) {
    fails.push('78-eoir: computeGimbalOpticsAndGsd(..., bodyVibrationMrad=NaN) returned NaN LOS');
  }
  const pl0 = eoir.planckSpectralRadiance(0, 0, NaN);
  const lw0 = eoir.integrateLwirBandRadianceRk4(0, 0.92, 16);
  const thBad = eoir.evaluateThermalInspectionSignature(NaN, -300, -300);
  if (!Number.isFinite(pl0) || !Number.isFinite(lw0) || !Number.isFinite(thBad.deltaRadianceCureAmb)) {
    fails.push('78-eoir: Planck/LWIR thermal helpers returned NaN/Infinity on 0/-300K');
  }
  const lu90 = eoir.computeLidarRangeUncertainty(NaN, 90);
  if (!Number.isFinite(lu90.sigmaRangeM) || lu90.sigmaRangeM > 1e6) {
    fails.push('78-eoir: computeLidarRangeUncertainty(NaN, 90) blew up: ' + lu90.sigmaRangeM);
  }
  const protoScan = eoir.runLidarPermitComparisonScan('toString');
  if (!protoScan || !Number.isFinite(protoScan.boqCompletionPct) || protoScan.points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
    fails.push('78-eoir: runLidarPermitComparisonScan("toString") prototype lookup poisoned 640 points with NaN');
  }
  try {
    const T = makeThreeMock();
    const layer = eoir.createThreeEoirLidarLayer(T, null, null);
    layer.applyPointCloud(null);
    layer.updateGimbalFrustum(null, NaN);
    layer.dispose();
  } catch (e) {
    fails.push('78-eoir: createThreeEoirLidarLayer/applyPointCloud/updateGimbalFrustum crashed on null: ' + e.message);
  }
  try {
    const fakeCanvas = {
      width: 280, height: 92,
      getContext: () => ({
        clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
        arc() {}, stroke() {}, setLineDash() {}, fillText() {},
      }),
    };
    eoir.renderEoirLidarPipCanvas(fakeCanvas, null, null, null, 'LIDAR_PERMIT', NaN);
  } catch (e) {
    fails.push('78-eoir: renderEoirLidarPipCanvas crashed on null reports: ' + e.message);
  }
  return { fails };
}

async function testF190() {
  const fails = [];
  // 1. sky/src/{hebrew,zmanim,calib}.js
  const heb = await import(pathToFileURL(path.join(TWIN, 'sky/src/hebrew.js')).href);
  const zm = await import(pathToFileURL(path.join(TWIN, 'sky/src/zmanim.js')).href);
  const cal = await import(pathToFileURL(path.join(TWIN, 'sky/src/calib.js')).href);

  const rdBad = heb.rdFromHebrew(NaN, 7, 1);
  if (!Number.isFinite(rdBad)) fails.push('sky/hebrew: rdFromHebrew(NaN,7,1) returned NaN');
  const rdHugeM = heb.rdFromHebrew(5785, 50000, 1);
  if (!Number.isFinite(rdHugeM) || Math.abs(rdHugeM - heb.rdFromHebrew(5785, 7, 1)) > 500) {
    fails.push('sky/hebrew: rdFromHebrew accepted out-of-range month 50000');
  }
  try {
    const fh = heb.formatHebrew(null);
    if (typeof fh !== 'string') fails.push('sky/hebrew: formatHebrew(null) non-string');
  } catch (e) {
    fails.push('sky/hebrew: formatHebrew(null) crashed: ' + e.message);
  }
  const hebSrc = fs.readFileSync(path.join(TWIN, 'sky/src/hebrew.js'), 'utf8');
  if (!/Math\.abs\(rd\)\s*>\s*1e9|1e8|1e7/.test(hebSrc)) {
    fails.push('sky/hebrew: hebrewFromRd missing large-rd range guard against float64 infinite loop');
  } else {
    const hFar = heb.hebrewFromRd(1e18);
    if (!hFar || !Number.isFinite(hFar.y)) fails.push('sky/hebrew: hebrewFromRd(1e18) invalid');
  }

  try {
    const zNull = zm.zmanim(2026, 12, 3, 31.8, 34.65, null);
    if (!zNull || !zNull.times || !zNull.times.sunrise) fails.push('sky/zmanim: zmanim(..., null) missing sunrise');
    const zNan = zm.zmanim(NaN, NaN, NaN, NaN, NaN);
    if (!zNan || (zNan.transit !== null && !Number.isFinite(zNan.transit))) {
      fails.push('sky/zmanim: zmanim(NaN...) returned NaN transit instead of null/safe');
    }
  } catch (e) {
    fails.push('sky/zmanim: zmanim crashed on null/NaN: ' + e.message);
  }

  const prNan = cal.project(180, 30, { yaw: NaN, pitch: 0, W: 100, H: 100, f: 100 });
  if (!Number.isFinite(prNan.u) || !Number.isFinite(prNan.v)) {
    fails.push('sky/calib: project with yaw=NaN returned NaN pixel');
  }
  try {
    const scNull = cal.solveCamera([null], { W: 100, H: 100 });
    const scZeroF = cal.solveCamera([{ az: 180, alt: 30, u: 50, v: 50 }], { W: 0, H: 0, f: 0 });
    const cpNull = cal.calibrateFromPhoto({ date: new Date(), lat: 31.8, lon: 34.65, W: 100, H: 100, marks: [null] });
    if (scNull !== null) fails.push('sky/calib: solveCamera([null]) should return null');
    if (scZeroF && (!Number.isFinite(scZeroF.yaw) || !Number.isFinite(scZeroF.rmsPx))) {
      fails.push('sky/calib: solveCamera(f=0) returned NaN');
    }
    if (cpNull !== null) fails.push('sky/calib: calibrateFromPhoto({marks:[null]}) should return null');
  } catch (e) {
    fails.push('sky/calib: solveCamera/calibrateFromPhoto crashed on null/f=0: ' + e.message);
  }

  // 2. maritime/src/{grid,geom}.js
  const mGrid = await import(pathToFileURL(path.join(TWIN, 'maritime/src/grid.js')).href);
  const mGeom = await import(pathToFileURL(path.join(TWIN, 'maritime/src/geom.js')).href);
  try {
    const samp = mGrid.terrainSampler(null);
    const r = samp(166000, 635000);
    if (!r || !r.state) fails.push('maritime/grid: terrainSampler(null) invalid result');
    const bgNull = mGrid.buildGrid(null);
    if (bgNull !== null) fails.push('maritime/grid: buildGrid(null) should return null');
    const ctNull = mGrid.contour(null);
    if (!Array.isArray(ctNull)) fails.push('maritime/grid: contour(null) not array');
  } catch (e) {
    fails.push('maritime/grid: null guards missing: ' + e.message);
  }
  if (!Number.isFinite(mGrid.breakDepth(NaN))) {
    fails.push('maritime/grid: breakDepth(NaN) returned NaN');
  }
  const rsCap = mGrid.resample([[0, 0], [1000, 0]], 0.01);
  if (rsCap.length > 50000) {
    fails.push('maritime/grid: resample(1000m, 0.01) unbounded DoS length=' + rsCap.length);
  }

  try {
    const T = makeThreeMock();
    if (mGeom.makeKit(null) !== null) fails.push('maritime/geom: makeKit(null) should return null');
    const kit = mGeom.makeKit(T);
    const hg = kit.hullGeo(10, 3, 1.5, 0, 0.9, 0.5, 0);
    const posArr = hg.attributes.position.array;
    if (Array.from(posArr).some(x => !Number.isFinite(x))) {
      fails.push('maritime/geom: hullGeo(bowFrac=0, N=0) produced NaN vertices');
    }
    const mg = kit.merge([null]);
    if (!mg) fails.push('maritime/geom: merge([null]) failed');
    const im = mGeom.instanced(T, hg, new T.MeshLambertMaterial(), 2);
    im.setCol(-1, 0xff0000);
    im.setCol(99, 0xff0000);
    im.setCol(0, null);
  } catch (e) {
    fails.push('maritime/geom: crashed on null/degenerate inputs: ' + e.message);
  }

  // 3. physics/src/drone.js
  const droneMod = await import(pathToFileURL(path.join(TWIN, 'physics/src/drone.js')).href);
  try {
    const dNull = droneMod.createDrone(null);
    const dZero = droneMod.createDrone({ params: { mass: 0, omegaMax: 0, arm: 0, propRadius: 0 } });
    dZero.step(0.004, { throttle: 0.5 });
    if (!Number.isFinite(dNull.s.p.y) || !Number.isFinite(dZero.s.p.y) || !Number.isFinite(dZero.hoverOmega())) {
      fails.push('physics/drone: createDrone({mass:0/arm:0}) produced NaN');
    }
    const qm = droneMod.qMul(null, null);
    const qr = droneMod.qRotate(null, null);
    const qa = droneMod.qFromAxisAngle(null, NaN);
    if (!Number.isFinite(qm.w) || !Number.isFinite(qr.x) || !Number.isFinite(qa.w)) {
      fails.push('physics/drone: quaternion helpers returned NaN on null');
    }
    // Check stepper h<=0 does NOT hang!
    const stepper = droneMod.createStepper(dNull, { h: 0 });
    if (!(Number.isFinite(stepper.h) && stepper.h > 0)) {
      fails.push('physics/drone: createStepper({h:0}) kept non-positive h=' + stepper.h + ' (infinite loop risk in advance)');
    } else {
      const alpha = stepper.advance(0.016, {});
      if (!Number.isFinite(alpha)) fails.push('physics/drone: createStepper({h:0}).advance returned non-finite');
    }
    const col = droneMod.boxCollider([null]);
    if (col(null, 0.3, null) !== null) fails.push('physics/drone: boxCollider(null) should return null');
  } catch (e) {
    fails.push('physics/drone: crashed on null/degenerate inputs: ' + e.message);
  }
  return { fails };
}

(async () => {
  const report = { tag, f187: testF187(), f188: testF188(), f189: testF189(), f190: await testF190(), live: {}, findings: [] };

  const { server, port } = await startStaticServer(TWIN);
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: findChrome(),
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/GL Driver|SwiftShader|ERR_FAILED|ERR_BLOCKED/.test(m.text())) errs.push('console: ' + m.text()); });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&nointro&tier=medium&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 45000 });
    await page.waitForTimeout(1500);

    const wProbe = await page.evaluate(() => {
      const d = YZW.diag();
      const secOk = window.YZW_SecUnhang ? !/0 קומות/.test(window.YZW_SecUnhang.formatBuildingPopupSafe({ f: 'בדיקה', fl: null, fh: '' })) : null;
      const dtmHermiteOk = window.YZW_MapiDtmV2 ? Number.isFinite(window.YZW_MapiDtmV2.hermite01(NaN)) : null;
      const negevHexOk = window.ESHNegevBiome ? window.ESHNegevBiome.hexToRgbLinear('#ZZZZZZ')[0] > 0.1 : null;
      const skyOk = window.ESH27Sky && window.ESH27Sky.hebrew ? Number.isFinite(window.ESH27Sky.hebrew.rdFromHebrew(NaN, 7, 1)) : null;
      return {
        faults: d.faults,
        hasSec: !!window.YZW_SecUnhang, secOk,
        hasDtm: !!window.YZW_MapiDtmV2, dtmHermiteOk,
        hasNegev: !!window.ESHNegevBiome, negevHexOk,
        hasSky: !!window.ESH27Sky, skyOk,
      };
    });
    await page.screenshot({ path: path.join(SHOTS, `dh38_world_${tag}.jpg`), type: 'jpeg', quality: 75 });
    report.live.world = { ...wProbe, errs };
    if (errs.length) report.f187.fails.push('live world console/page errors: ' + errs.join('; '));
    if (wProbe.faults > 0) report.f187.fails.push('live world faults=' + wProbe.faults);
    if (wProbe.secOk === false) report.f187.fails.push('live world: 02-sec formatBuildingPopupSafe rendered 0 floors for null');
    if (wProbe.dtmHermiteOk === false) report.f187.fails.push('live world: 05-dtm hermite01(NaN) returned NaN');
    if (wProbe.negevHexOk === false) report.f187.fails.push('live world: 34-negev hexToRgbLinear("#ZZZZZZ") returned black');
    if (wProbe.skyOk === false) report.f190.fails.push('live world: ESH27Sky.hebrew.rdFromHebrew(NaN) returned NaN');
    await page.close();
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  for (const k of ['f187', 'f188', 'f189', 'f190']) {
    for (const f of report[k].fails) report.findings.push(`${k}: ${f}`);
  }
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R38_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R38 (${tag}) ===`);
  console.log(`FINDINGS: ${report.findings.length}`);
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.findings.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
