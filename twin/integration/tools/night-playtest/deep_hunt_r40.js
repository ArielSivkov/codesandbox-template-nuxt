// Deep interactive bug hunt Round 40 (lane l029 — Continuous Base Packet 029)
// Targets 11 remaining lab adapters, physics/sky core modules, aviation/src engine modules, and npc/buildings 3x sync + prototype guards:
// 1. F195 (adapters/lab/{83-sean-orbital-datacenter,85,86,87,88,89,92,94,95,96,97}-haerez-*.js):
//    - 10 Ha'Erez lab adapters (85..97): init(null) / init({}) without YZW_placeITM crashes on world.scene.add(g);
//    - 83-sean-orbital-datacenter.js: createOrbitalDataCenterLayer(null, ...) crashes, stationCount:1e8 OOMs, orbitRadiusVis:NaN poisons matrices/lines with NaN.
// 2. F196 (physics/src/{shadow,sun,wind}.js + sky/src/{time,state,sky}.js + sky/dist rebuilt & synced 3x):
//    - shadow.js: shadowAt(..., null), heightFromShadow(NaN/null), penumbraWidth(..., NaN), projectToGround(NaN), shadowPolygon([null]), pointInPolygon([null]), convexHull([null]).
//    - sun.js: sunPosition(null/NaN/opts=null), sunVector(NaN), itmConvergence(NaN), formatLocal(null/NaN), localToUtc(NaN), sunTimes(zenith=NaN / lon=1e7 O(N) hang).
//    - wind.js: logLaw(10,1,0|-1|NaN), createWind(null|{buildings:[null]}|{z0:0,d:100}), zero-size building div-by-0 NaN, W.at(..., null).
//    - sky/time.js: jdFromCalendar(NaN), yearLabelHe(NaN), deltaTSigma(NaN), decimalYear(NaN), jdTT(NaN), gmst(NaN).
//    - sky/sky.js + state.js: time(d,null), vsopLBR('toString'), geocentric('toString'|opts=null), topocentric(NaN|null), body('toString'|opts=null), moon(opts=null), angSep(NaN), precessionMatrix(NaN), equatorialToTwinMatrix(NaN), milkyWay(1e7 OOM), skyAt(opts=null), riseSet('toString'|opts=null), createSkyState(null).
// 3. F197 (aviation/src/{atmo,geo,camera,jet,spaceship,modes,sun,ui}.js synced 3x):
//    - atmo.js: isa(1000, null).
//    - geo.js: llaToEcef/ecefToLla(el=null), wgsToItm(±90, 35) pole NaN, itmConvergence(NaN), new LocalFrame(NaN, NaN), frame.up(..., null).
//    - camera.js: rig.update(..., null), rig.apply(null).
//    - jet.js: liftSlope/liftCoef/cd0/dragCoef/thrustAvail(null), quatFromBasis(null/zero).
//    - spaceship.js: new ShipSim(SHIP, null), reset(null), renderPose(null), hud(NaN).
//    - modes.js: makeWorld(null/{}), enter(null), hudData(null), updateCamera(dt, null).
//    - sun.js: sunLocal(d, null), sunLocal(d, frame, null).
//    - ui.js: createControls(root, null), setThrottle(NaN), sync(null), hud layer:'toString' prototype lookup, drawLadder fov:0, sunText XSS in layer.innerHTML.
// 4. F198 (npc/js/{crowd,dialogue,life,npc,bridge-game}.js + buildings/src/{facades,landmarks,typology,interiors}.js hardened + 3x synced):
//    - buildings/src/interiors.js: planApartment('toString') prototype lookup crash.
//    - npc/js/dialogue.js: validate/Runner/fill/condOK prototype lookup ('toString') + LLMHook.ask(null).
//    - 3-way copy sync across canonical, integration/world/mods/, and preview/world/mods/ (9 files × 3 copies = 0 drift).
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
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
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new Vec3(this.x, this.y, this.z); }
    lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
    lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
    crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; }
    applyQuaternion() { return this; }
    applyAxisAngle() { return this; }
  }
  class Euler { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
  class Quat {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
    set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
    copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
    slerp() { return this; }
    invert() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
    multiply() { return this; }
    setFromEuler() { return this; }
    setFromRotationMatrix() { return this; }
  }
  class Matrix4 {
    constructor() { this.elements = new Float32Array(16); this.elements[0] = this.elements[5] = this.elements[10] = this.elements[15] = 1; }
    makeTranslation(x, y, z) { this.elements[12] = x; this.elements[13] = y; this.elements[14] = z; return this; }
    makeRotationX() { return this; } makeRotationY() { return this; } makeRotationZ() { return this; }
    makeBasis() { return this; }
    multiply() { return this; }
    compose(v) { this.elements[12] = v.x; this.elements[13] = v.y; this.elements[14] = v.z; return this; }
  }
  class Color { setHex() { return this; } }
  class BufferAttribute {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = Math.floor(array.length / itemSize); }
    getX(i) { return this.array[i * this.itemSize]; }
    getY(i) { return this.array[i * this.itemSize + 1]; }
    getZ(i) { return this.array[i * this.itemSize + 2]; }
    setXY(i, x, y) { this.array[i * this.itemSize] = x; this.array[i * this.itemSize + 1] = y; }
  }
  class BufferGeometry {
    constructor() {
      this.attributes = { position: new BufferAttribute(new Float32Array(12), 3), uv: new BufferAttribute(new Float32Array(8), 2) };
      this.disposed = false;
    }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; }
    translate() { return this; } scale() { return this; }
    clone() { return new BufferGeometry(); }
    dispose() { this.disposed = true; }
  }
  class Material {
    constructor(o = {}) { Object.assign(this, o); this.color = new Color(); this.disposed = false; }
    clone() { return new Material(this); }
    dispose() { this.disposed = true; }
  }
  class Shape { moveTo() {} lineTo() {} }
  class CanvasTexture { constructor() { this.disposed = false; } dispose() { this.disposed = true; } }
  class Object3D {
    constructor() {
      this.children = []; this.parent = null; this.position = new Vec3(); this.rotation = new Euler();
      this.scale = new Vec3(1, 1, 1); this.quaternion = new Quat(); this.matrix = new Matrix4();
      this.userData = {}; this.visible = true;
    }
    add(...objs) { for (const o of objs) { if (!o) continue; o.parent = this; this.children.push(o); } return this; }
    remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); if (o) o.parent = null; return this; }
    traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); }
    updateMatrix() { this.matrix.compose(this.position); }
    updateMatrixWorld() {}
  }
  class Mesh extends Object3D {
    constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; }
  }
  class InstancedMesh extends Mesh {
    constructor(g, m, count) {
      super(g, m);
      this.isInstancedMesh = true;
      this.count = count;
      this.matrices = [];
      this.instanceMatrix = { needsUpdate: false };
      this.disposed = false;
    }
    setMatrixAt(i, mat) { this.matrices[i] = Array.from(mat.elements); }
    dispose() { this.disposed = true; }
  }
  class LineSegments extends Object3D {
    constructor(g, m) { super(); this.geometry = g; this.material = m; }
  }
  return {
    Vector2: Vec2, Vector3: Vec3, Euler, Quaternion: Quat, Matrix4, Color, Shape, CanvasTexture,
    BufferAttribute, BufferGeometry,
    BoxGeometry: BufferGeometry, CylinderGeometry: BufferGeometry, SphereGeometry: BufferGeometry,
    LatheGeometry: BufferGeometry, ExtrudeGeometry: BufferGeometry, ConeGeometry: BufferGeometry,
    CircleGeometry: BufferGeometry, PlaneGeometry: BufferGeometry,
    MeshStandardMaterial: Material, MeshLambertMaterial: Material, MeshBasicMaterial: Material, LineBasicMaterial: Material,
    Object3D, Group: Object3D, Mesh, InstancedMesh, LineSegments,
    SRGBColorSpace: 'srgb', AdditiveBlending: 2, DoubleSide: 2,
  };
}

function makeFakeDocument() {
  const mkEl = (tag) => {
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      id: '', className: '', style: {}, textContent: '', _innerHTML: '', children: [],
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener() {}, removeEventListener() {}, setPointerCapture() {},
      appendChild(c) { this.children.push(c); return c; },
      remove() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
      getContext() {
        return {
          fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', direction: '',
          fillRect() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {},
          beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {}, fillText() {}, setLineDash() {},
        };
      },
    };
    Object.defineProperty(el, 'innerHTML', {
      get() { return this._innerHTML; },
      set(v) { this._innerHTML = String(v); },
    });
    return el;
  };
  return {
    body: mkEl('body'),
    head: mkEl('head'),
    createElement: mkEl,
    getElementById() { return null; },
  };
}

async function run() {
  const report = { tag, f195: { fails: [] }, f196: { fails: [] }, f197: { fails: [] }, f198: { fails: [] }, live: {}, findings: [] };
  const fail = (grp, msg) => { report[grp].fails.push(msg); report.findings.push(`${grp}: ${msg}`); };

  // =========================================================================
  // 1. F195 — Remaining 10 Ha'Erez lab adapters (85..97) + 83-sean-orbital-datacenter
  // =========================================================================
  const T = makeThreeMock();
  const labFiles = [
    '85-haerez-bollards.js', '86-haerez-blue-gate.js', '87-haerez-white-fence.js',
    '88-haerez-pergola-led.js', '89-haerez-planters.js', '92-haerez-gate-pillars.js',
    '94-haerez-mailboxes.js', '95-haerez-curb-paint.js', '96-haerez-bike-rack.js',
    '97-haerez-tree-guards.js',
  ];
  for (const lf of labFiles) {
    const src = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab', lf), 'utf8');
    let reg = null;
    const ctx = vm.createContext({ THREE: T, window: {}, YZW: { register(o) { reg = o; } } });
    vm.runInContext(src, ctx, { filename: lf });
    if (!reg) { fail('f195', `${lf} did not register`); continue; }
    try { reg.init(null); reg.dispose(); } catch (e) { fail('f195', `${lf} init(null) threw: ${e.message}`); }
    try { reg.init({}); reg.dispose(); } catch (e) { fail('f195', `${lf} init({}) threw: ${e.message}`); }
  }
  const orb = require(path.join(TWIN, 'integration/world/adapters/lab/83-sean-orbital-datacenter.js'));
  try {
    const rNull = orb.createOrbitalDataCenterLayer(null, null, {});
    if (rNull !== null) fail('f195', '83-sean createOrbitalDataCenterLayer(null) did not return null');
  } catch (e) { fail('f195', `83-sean createOrbitalDataCenterLayer(null) threw: ${e.message}`); }
  try {
    const scene = new T.Group();
    const rCap = orb.createOrbitalDataCenterLayer(T, scene, { stationCount: 5000, orbitRadiusVis: NaN });
    if (rCap.stationCount > 2000) fail('f195', `83-sean stationCount uncapped (${rCap.stationCount})`);
    const im = rCap.group.children.find(c => c.isInstancedMesh);
    if (!im || !im.matrices.length || !Number.isFinite(im.matrices[0][12])) fail('f195', '83-sean orbitRadiusVis=NaN poisoned matrices');
    rCap.dispose();
  } catch (e) { fail('f195', `83-sean cap/NaN threw: ${e.message}`); }

  // =========================================================================
  // 2. F196 — physics/src/{shadow,sun,wind}.js + sky/src/{time,state,sky}.js
  // =========================================================================
  const sh = await import(pathToFileURL(path.join(TWIN, 'physics/src/shadow.js')).href);
  const sn = await import(pathToFileURL(path.join(TWIN, 'physics/src/sun.js')).href);
  const wn = await import(pathToFileURL(path.join(TWIN, 'physics/src/wind.js')).href);
  const st = await import(pathToFileURL(path.join(TWIN, 'sky/src/time.js')).href);
  const sk = await import(pathToFileURL(path.join(TWIN, 'sky/src/sky.js')).href);
  const ss = await import(pathToFileURL(path.join(TWIN, 'sky/src/state.js')).href);

  const d0 = new Date('2026-06-21T09:00:00Z');
  const sd = { x: 0.3, y: 0.9, z: 0.3 };
  try { sh.shadowAt(10, d0, 31.8, 34.6, null); } catch (e) { fail('f196', `shadowAt(opts=null) threw: ${e.message}`); }
  try {
    const r = sh.heightFromShadow(NaN, d0, 31.8, 34.6, 0.5, 0.1, null);
    if (r && !Number.isFinite(r.h)) fail('f196', 'heightFromShadow(NaN) returned NaN');
  } catch (e) {
    if (!/invalid|finite|positive/i.test(e.message)) fail('f196', `heightFromShadow(NaN, null) unexpected error: ${e.message}`);
  }
  if (!Number.isFinite(sh.penumbraWidth(10, 45, NaN))) fail('f196', 'penumbraWidth(sunDiam=NaN) returned NaN');
  const pG = sh.projectToGround({ x: NaN, y: 10, z: 0 }, sd, NaN);
  if (pG !== null && (!Number.isFinite(pG.x) || !Number.isFinite(pG.y))) fail('f196', 'projectToGround(NaN) returned NaN');
  try { sh.shadowPolygon([null, [0, 0]], 10, sd); } catch (e) { fail('f196', `shadowPolygon([null]) threw: ${e.message}`); }
  try { sh.pointInPolygon(0, 0, [null, [1, 0], [0, 1]]); } catch (e) { fail('f196', `pointInPolygon([null]) threw: ${e.message}`); }
  try { sh.convexHull([null, [0, 0], [1, 0]]); } catch (e) { fail('f196', `convexHull([null]) threw: ${e.message}`); }

  try {
    const p1 = sn.sunPosition(null, 31.8, 34.6, null);
    if (!Number.isFinite(p1.elevation) || !Number.isFinite(p1.azimuth)) fail('f196', 'sunPosition(null, null) returned NaN');
  } catch (e) { fail('f196', `sunPosition(null) threw: ${e.message}`); }
  const p2 = sn.sunPosition(d0, NaN, 34.6);
  if (!Number.isFinite(p2.elevation) || !Number.isFinite(p2.azimuth)) fail('f196', 'sunPosition(lat=NaN) returned NaN');
  const sv = sn.sunVector(NaN, 180, NaN);
  if (!Number.isFinite(sv.x) || !Number.isFinite(sv.y)) fail('f196', 'sunVector(NaN) returned NaN');
  if (!Number.isFinite(sn.itmConvergence(NaN, 34.6))) fail('f196', 'itmConvergence(NaN) returned NaN');
  try {
    const fl = sn.formatLocal(null);
    if (!/^\d\d:\d\d:\d\d$/.test(fl)) fail('f196', `formatLocal(null) bad: ${fl}`);
  } catch (e) { fail('f196', `formatLocal(null) threw: ${e.message}`); }
  const fl2 = sn.formatLocal(NaN);
  if (fl2.includes('NaN')) fail('f196', `formatLocal(NaN) returned ${fl2}`);
  const lu = sn.localToUtc(NaN, 1, 1);
  if (!Number.isFinite(lu.getTime())) fail('f196', 'localToUtc(NaN) returned Invalid Date');
  const st1 = sn.sunTimes(2026, 6, 1, 31.8, 34.6, 'Asia/Jerusalem', NaN);
  if (st1.sunrise && !Number.isFinite(st1.sunrise.getTime())) fail('f196', 'sunTimes(zenith=NaN) returned Invalid Date');
  const t0 = Date.now();
  const st2 = sn.sunTimes(2026, 6, 1, 31.8, 360000);
  if (Date.now() - t0 > 300 || !Number.isFinite(st2.solarNoon.getTime())) fail('f196', 'sunTimes(lon=360000) slow or Invalid Date');
  if (Math.abs(st2.solarNoon.getTime() - Date.UTC(2026, 5, 1, 12, 0, 0)) > 86400000 * 2) fail('f196', 'sunTimes(lon=360000) drifted off calendar date (unwrapped lon)');

  if (!Number.isFinite(wn.logLaw(10, 1, 0)) || !Number.isFinite(wn.logLaw(10, 1, -1)) || !Number.isFinite(wn.logLaw(NaN, 1, 1))) {
    fail('f196', 'wind.logLaw(z0<=0|NaN) returned non-finite');
  }
  try { wn.createWind(null).at(0, 10, 0); } catch (e) { fail('f196', `createWind(null) threw: ${e.message}`); }
  try { wn.createWind({ buildings: [null] }).at(0, 10, 0); } catch (e) { fail('f196', `createWind(buildings:[null]) threw: ${e.message}`); }
  try {
    const wBad = wn.createWind({ speed10: NaN, fromDeg: NaN, z0: 0, d: 100 });
    const vBad = wBad.at(0, 10, 0);
    if (!Number.isFinite(vBad.speed)) fail('f196', 'createWind(z0=0,d=100,NaN) returned NaN speed');
  } catch (e) { fail('f196', `createWind(bad) threw: ${e.message}`); }
  try {
    const wZero = wn.createWind({ buildings: [{ x: 0, z: 0, sx: 0, sz: 0, h: 0 }] });
    const vZero = wZero.at(10, 5, 0, null);
    if (!Number.isFinite(vZero.speed)) fail('f196', 'createWind(zero building / out=null) returned NaN');
  } catch (e) { fail('f196', `createWind(zero building / out=null) threw: ${e.message}`); }

  if (!Number.isFinite(st.jdFromCalendar(NaN, 1, 1))) fail('f196', 'sky/time jdFromCalendar(NaN) returned NaN');
  if (st.yearLabelHe(NaN).includes('NaN')) fail('f196', 'sky/time yearLabelHe(NaN) returned NaN');
  if (!Number.isFinite(st.deltaTSigma(NaN))) fail('f196', 'sky/time deltaTSigma(NaN) returned NaN');
  if (!Number.isFinite(st.decimalYear(NaN))) fail('f196', 'sky/time decimalYear(NaN) returned NaN');
  if (!Number.isFinite(st.jdTT(NaN))) fail('f196', 'sky/time jdTT(NaN) returned NaN');
  if (!Number.isFinite(st.gmst(NaN))) fail('f196', 'sky/time gmst(NaN) returned NaN');

  const obs = sk.observer(31.8, 34.6);
  const ctx0 = sk.time(d0);
  try { sk.time(d0, null); } catch (e) { fail('f196', `sky.time(d, null) threw: ${e.message}`); }
  try { const r = sk.vsopLBR('toString', 2451545); if (r !== null) fail('f196', 'vsopLBR(toString) did not reject prototype key'); }
  catch (e) { fail('f196', `vsopLBR(toString) threw: ${e.message}`); }
  try { const r = sk.geocentric('toString', d0); if (r !== null) fail('f196', 'geocentric(toString) did not return null'); }
  catch (e) { fail('f196', `geocentric(toString) threw: ${e.message}`); }
  try { sk.geocentric('Sun', d0, null); } catch (e) { fail('f196', `geocentric(opts=null) threw: ${e.message}`); }
  try {
    const tp = sk.topocentric(NaN, 0, 1e8, ctx0, obs, null);
    if (!Number.isFinite(tp.alt) || !Number.isFinite(tp.az)) fail('f196', 'topocentric(NaN, null) returned NaN');
    sk.topocentric(0, 0, 1e8, null, null, null);
  } catch (e) { fail('f196', `topocentric(null/NaN) threw: ${e.message}`); }
  try { const r = sk.body('toString', d0, obs); if (r !== null) fail('f196', 'sky.body(toString) did not return null'); }
  catch (e) { fail('f196', `sky.body(toString) threw: ${e.message}`); }
  try { sk.body('Mars', d0, obs, null); } catch (e) { fail('f196', `sky.body(opts=null) threw: ${e.message}`); }
  try { sk.moon(d0, obs, null); } catch (e) { fail('f196', `sky.moon(opts=null) threw: ${e.message}`); }
  if (!Number.isFinite(sk.angSep(NaN, 0, 0, 0))) fail('f196', 'sky.angSep(NaN) returned NaN');
  if (!Number.isFinite(sk.precessionMatrix(NaN)[0])) fail('f196', 'sky.precessionMatrix(NaN) returned NaN');
  if (!Number.isFinite(sk.equatorialToTwinMatrix(d0, NaN, 34.6, NaN)[0])) fail('f196', 'sky.equatorialToTwinMatrix(NaN) returned NaN');
  try {
    const mw = sk.milkyWay(d0, 15000);
    if (mw.length > 10000) fail('f196', `sky.milkyWay(15000) uncapped (${mw.length})`);
  } catch (e) { fail('f196', `sky.milkyWay(15000) threw: ${e.message}`); }
  try { sk.skyAt(d0, 31.8, 34.6, null); } catch (e) { fail('f196', `sky.skyAt(opts=null) threw: ${e.message}`); }
  try {
    const rs1 = sk.riseSet('toString', 2461041, 31.8, 34.6);
    if (rs1.rise !== null) fail('f196', 'sky.riseSet(toString) unexpected rise');
    sk.riseSet('Sun', 2461041, 31.8, 34.6, null);
  } catch (e) { fail('f196', `sky.riseSet(toString|null) threw: ${e.message}`); }
  try { ss.createSkyState(null).update(d0); } catch (e) { fail('f196', `createSkyState(null) threw: ${e.message}`); }

  // =========================================================================
  // 3. F197 — aviation/src/{atmo,geo,camera,jet,spaceship,modes,sun,ui}.js
  // =========================================================================
  const avAtmo = await import(pathToFileURL(path.join(TWIN, 'aviation/src/atmo.js')).href);
  const avGeo = await import(pathToFileURL(path.join(TWIN, 'aviation/src/geo.js')).href);
  const avCam = await import(pathToFileURL(path.join(TWIN, 'aviation/src/camera.js')).href);
  const avJet = await import(pathToFileURL(path.join(TWIN, 'aviation/src/jet.js')).href);
  const avShip = await import(pathToFileURL(path.join(TWIN, 'aviation/src/spaceship.js')).href);
  const avModes = await import(pathToFileURL(path.join(TWIN, 'aviation/src/modes.js')).href);
  const avSun = await import(pathToFileURL(path.join(TWIN, 'aviation/src/sun.js')).href);
  const avUi = await import(pathToFileURL(path.join(TWIN, 'aviation/src/ui.js')).href);

  try { avAtmo.isa(1000, null); } catch (e) { fail('f197', `atmo.isa(1000, null) threw: ${e.message}`); }
  try { avGeo.llaToEcef(31.8, 34.6, 0, null); } catch (e) { fail('f197', `geo.llaToEcef(el=null) threw: ${e.message}`); }
  try { avGeo.ecefToLla(5e6, 3e6, 3e6, null); } catch (e) { fail('f197', `geo.ecefToLla(el=null) threw: ${e.message}`); }
  const poleItm = avGeo.wgsToItm(90, 35);
  if (!Number.isFinite(poleItm.E) || !Number.isFinite(poleItm.N)) fail('f197', `geo.wgsToItm(90,35) returned NaN (${poleItm.E},${poleItm.N})`);
  if (!Number.isFinite(avGeo.itmConvergence(NaN, 35))) fail('f197', 'geo.itmConvergence(NaN) returned NaN');
  const lfNan = new avGeo.LocalFrame(NaN, NaN);
  if (!Number.isFinite(lfNan.E0) || !Number.isFinite(lfNan.itmToFlat(166265, 634406).x)) fail('f197', 'LocalFrame(NaN,NaN) poisoned E0/itmToFlat');
  try { lfNan.up(0, 0, 0, null); } catch (e) { fail('f197', `LocalFrame.up(..., null) threw: ${e.message}`); }

  const rig = new avCam.CameraRig(T);
  try {
    rig.update(0.016, { pos: { x: 0, y: 100, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }, null);
    rig.apply(null);
  } catch (e) { fail('f197', `CameraRig.update/apply(null) threw: ${e.message}`); }

  try {
    if (!Number.isFinite(avJet.liftSlope(null, 0))) fail('f197', 'jet.liftSlope(null) NaN');
    if (!Number.isFinite(avJet.liftCoef(null, 0))) fail('f197', 'jet.liftCoef(null) NaN');
    if (!Number.isFinite(avJet.cd0(null, 0))) fail('f197', 'jet.cd0(null) NaN');
    if (!Number.isFinite(avJet.dragCoef(null, 0, 0, 0))) fail('f197', 'jet.dragCoef(null) NaN');
    if (!Number.isFinite(avJet.thrustAvail(null, 1, 0, 1.2, 0.5))) fail('f197', 'jet.thrustAvail(null) NaN');
    const q0 = avJet.quatFromBasis(null, null);
    const qz = avJet.quatFromBasis({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
    if (!Number.isFinite(q0.w) || !Number.isFinite(qz.w)) fail('f197', 'jet.quatFromBasis(null/zero) returned NaN');
  } catch (e) { fail('f197', `jet pure helpers threw: ${e.message}`); }

  try {
    const sp = new avShip.ShipSim(avShip.SHIP, null);
    sp.reset(null);
    const rp = sp.renderPose(null);
    const hd = sp.hud(NaN);
    if (!Number.isFinite(rp.pos.x) || !Number.isFinite(hd.heading)) fail('f197', 'ShipSim(null)/hud(NaN) returned NaN');
  } catch (e) { fail('f197', `ShipSim(null) threw: ${e.message}`); }

  try {
    const wNull = avModes.makeWorld(null);
    if (!wNull || !Number.isFinite(wNull.R)) fail('f197', 'makeWorld(null) invalid');
    const prevDoc = global.document;
    global.document = makeFakeDocument();
    const sc = new T.Group();
    const jm = avModes.createJetMode({ THREE: T, scene: sc, world: wNull, frame: wNull.frame });
    const sm = avModes.createShipMode({ THREE: T, scene: sc, world: wNull, frame: wNull.frame });
    jm.enter(null); jm.hudData(null); jm.updateCamera(0.016, null); jm.dispose();
    sm.enter(null); sm.hudData(null); sm.updateCamera(0.016, null); sm.dispose();
    global.document = prevDoc;
  } catch (e) { fail('f197', `modes(null) threw: ${e.message}`); }

  try {
    const s1 = avSun.sunLocal(d0, null);
    const s2 = avSun.sunLocal(d0, lfNan, null);
    if (!Number.isFinite(s1.elevation) || !Number.isFinite(s2.elevation)) fail('f197', 'aviation/sunLocal(null) returned NaN');
  } catch (e) { fail('f197', `aviation/sunLocal(null) threw: ${e.message}`); }

  {
    const prevDoc = global.document, prevAdd = global.addEventListener, prevRem = global.removeEventListener;
    const prevW = global.innerWidth, prevH = global.innerHeight, prevDpr = global.devicePixelRatio;
    global.document = makeFakeDocument();
    global.addEventListener = () => {};
    global.removeEventListener = () => {};
    global.innerWidth = 412; global.innerHeight = 915; global.devicePixelRatio = 1;
    try {
      const ctrl = avUi.createControls(global.document.body, null);
      ctrl.setThrottle(NaN);
      if (!Number.isFinite(ctrl.throttle)) fail('f197', 'ui.setThrottle(NaN) poisoned throttle');
      ctrl.sync(null);
      ctrl.destroy();
    } catch (e) { fail('f197', `ui.createControls(null)/sync(null) threw: ${e.message}`); }
    try {
      const hud = avUi.createHUD(global.document.body);
      hud.update({ mode: 'jet', layer: 'toString', view: 'cockpit', pitch: 0, fov: 0, sunText: '<img src=x onerror=alert(1)>' });
      const layerEl = hud.root.children.find(c => c.className === 'av-layer');
      if (layerEl && layerEl.innerHTML.includes('function toString')) fail('f197', 'ui.HUD layer prototype lookup leaked toString');
      if (layerEl && layerEl.innerHTML.includes('<img')) fail('f197', 'ui.HUD sunText raw HTML injection');
      hud.destroy();
    } catch (e) { fail('f197', `ui.createHUD threw: ${e.message}`); }
    global.document = prevDoc; global.addEventListener = prevAdd; global.removeEventListener = prevRem;
    global.innerWidth = prevW; global.innerHeight = prevH; global.devicePixelRatio = prevDpr;
  }

  // =========================================================================
  // 4. F198 — buildings/interiors + npc/dialogue prototype guards + 3x sync
  // =========================================================================
  const interiors = require(path.join(TWIN, 'integration/world/mods/buildings/src/interiors.js'));
  try {
    const p = interiors.planApartment('toString');
    if (!p || p.n !== 4) fail('f198', `interiors.planApartment('toString') bad result`);
  } catch (e) { fail('f198', `interiors.planApartment('toString') threw: ${e.message}`); }

  const dlg = require(path.join(TWIN, 'integration/world/mods/npc/js/dialogue.js'));
  try {
    const v = dlg.validate({ id: 'x', start: 'toString', nodes: {} });
    if (v.ok || !v.errors.some(s => s.includes('צומת ההתחלה חסר'))) fail('f198', 'dialogue.validate(start:toString) missed prototype key');
  } catch (e) { fail('f198', `dialogue.validate(start:toString) threw: ${e.message}`); }
  try {
    const rn = dlg.Runner({ start: 'toString', nodes: {} }, { flags: {} }).node();
    if (rn.text !== '' || rn.options.length !== 0) fail('f198', 'dialogue.Runner(start:toString) returned prototype value');
  } catch (e) { fail('f198', `dialogue.Runner(start:toString) threw: ${e.message}`); }
  const filled = dlg.fill('{toString}', {});
  if (filled !== '{toString}') fail('f198', `dialogue.fill('{toString}', {}) leaked prototype: ${filled}`);
  {
    const rnCond = dlg.Runner({ start: 'a', nodes: { a: { text: 'hi', options: [{ text: 'opt', cond: 'toString', end: true }] } } }, { flags: {} }).node();
    if (rnCond.options.length !== 0) fail('f198', 'dialogue.condOK(toString) matched Object.prototype.toString');
  }
  try {
    const hook = dlg.LLMHook({ endpoint: 'http://127.0.0.1:1/x', timeoutMs: 200 });
    const prevFetch = global.fetch;
    global.fetch = async () => ({ ok: true, json: async () => ({ answer: 'ok' }) });
    const res = await hook.ask(null, 'hi', null);
    global.fetch = prevFetch;
    if (!res || !res.ok) fail('f198', 'dialogue.LLMHook.ask(null) failed');
  } catch (e) { fail('f198', `dialogue.LLMHook.ask(null) threw: ${e.message}`); }

  // 3-way copy sync for npc/ (5 files) and buildings/ (4 files)
  const syncGroups = [
    ['npc/js/crowd.js', 'integration/world/mods/npc/js/crowd.js', 'preview/world/mods/npc/js/crowd.js'],
    ['npc/js/dialogue.js', 'integration/world/mods/npc/js/dialogue.js', 'preview/world/mods/npc/js/dialogue.js'],
    ['npc/js/life.js', 'integration/world/mods/npc/js/life.js', 'preview/world/mods/npc/js/life.js'],
    ['npc/js/npc.js', 'integration/world/mods/npc/js/npc.js', 'preview/world/mods/npc/js/npc.js'],
    ['npc/js/bridge-game.js', 'integration/world/mods/npc/js/bridge-game.js', 'preview/world/mods/npc/js/bridge-game.js'],
    ['buildings/src/facades.js', 'integration/world/mods/buildings/src/facades.js', 'preview/world/mods/buildings/src/facades.js'],
    ['buildings/src/landmarks.js', 'integration/world/mods/buildings/src/landmarks.js', 'preview/world/mods/buildings/src/landmarks.js'],
    ['buildings/src/typology.js', 'integration/world/mods/buildings/src/typology.js', 'preview/world/mods/buildings/src/typology.js'],
    ['buildings/src/interiors.js', 'integration/world/mods/buildings/src/interiors.js', 'preview/world/mods/buildings/src/interiors.js'],
  ];
  for (const [a, b, c] of syncGroups) {
    const ba = fs.readFileSync(path.join(TWIN, a));
    const bb = fs.readFileSync(path.join(TWIN, b));
    const bc = fs.readFileSync(path.join(TWIN, c));
    if (Buffer.compare(ba, bb) !== 0) fail('f198', `sync drift ${a} vs ${b}`);
    if (Buffer.compare(bb, bc) !== 0) fail('f198', `sync drift ${b} vs ${c}`);
  }

  // =========================================================================
  // 5. Live Chromium browser check on main world
  // =========================================================================
  const { server, port } = await startStaticServer(TWIN);
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/GL Driver|SwiftShader|ERR_FAILED|ERR_BLOCKED|WebSocket/.test(m.text())) errs.push('console: ' + m.text()); });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });

    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForTimeout(1200);

    const liveWorld = await page.evaluate(async () => {
      const out = { faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 };
      out.hasSky = !!window.ESH27Sky;
      if (window.ESH27Sky) {
        try { out.skyProtoOk = window.ESH27Sky.vsopLBR('toString', 2451545) === null; } catch (_) { out.skyProtoOk = false; }
      }
      out.hasDlg = !!window.NPCDialogue;
      if (window.NPCDialogue) {
        out.dlgProtoOk = window.NPCDialogue.fill('{toString}', {}) === '{toString}';
      }
      out.hasInteriors = !!(window.ESHBuildings && window.ESHBuildings.interiors);
      if (out.hasInteriors) {
        try { out.interiorsProtoOk = window.ESHBuildings.interiors.planApartment('toString').n === 4; } catch (_) { out.interiorsProtoOk = false; }
      }
      try {
        const uiMod = await import('./mods/aviation/src/ui.js');
        const h = uiMod.createHUD(document.body);
        h.update({ mode: 'jet', layer: 'toString', view: 'cockpit', pitch: 0, fov: 0, sunText: '<img src=x onerror=window.__avXss40=1>' });
        const layerHtml = (h.root.querySelector('.av-layer') || {}).innerHTML || '';
        out.avHudOk = !layerHtml.includes('function toString') && !layerHtml.includes('<img') && !window.__avXss40;
        h.destroy();
      } catch (e) { out.avHudOk = false; out.avHudErr = e.message; }
      return out;
    });

    await page.screenshot({ path: path.join(SHOTS, `dh40_world_${tag}.jpg`), type: 'jpeg', quality: 65 });
    report.live.world = { ...liveWorld, errs };
    if (liveWorld.faults > 0) fail('f196', `live world faults=${liveWorld.faults}`);
    if (liveWorld.hasSky && !liveWorld.skyProtoOk) fail('f196', 'live ESH27Sky.vsopLBR(toString) failed');
    if (liveWorld.hasDlg && !liveWorld.dlgProtoOk) fail('f198', 'live NPCDialogue.fill(toString) failed');
    if (liveWorld.hasInteriors && !liveWorld.interiorsProtoOk) fail('f198', 'live ESHBuildings.interiors.planApartment(toString) failed');
    if (!liveWorld.avHudOk) fail('f197', `live aviation/ui.js HUD failed (${liveWorld.avHudErr || 'proto/xss'})`);
    if (errs.length) fail('f197', `live world console/page errors: ${errs.join('; ')}`);
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R40_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R40 (${tag}) ===`);
  console.log(`FINDINGS: ${report.findings.length}`);
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.findings.length ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(2); });
