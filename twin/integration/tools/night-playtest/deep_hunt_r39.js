// Deep interactive bug hunt Round 39 (lane l029 — Continuous Base Packet 029)
// Targets lightly-audited runtime adapters, pure compare/mapi modules, Windows test suites & canonical maritime sync:
// 1. F191 (adapters/52-procgen.js + adapters/65-multiplayer.js + integration/tools/test-mp.js):
//    - 52-procgen.js: dispose() leaks all 3 InstancedMesh geometries/materials/buffers & crashes on dispose(null);
//      init() lacks generation guard after await fetch(style_rules.json) and lacks r.ok / fetchJSON byteLength<2 guard;
//      update(NaN, world) permanently locks G.T=NaN so street lamps/crosswalks stop updating forever;
//      MAXL[tier]/MAXC[tier]/COL[kind] prototype lookup ('toString') -> NaN; addTile(world, null) crashes.
//    - 65-multiplayer.js: core.label('toString', 0, false) prototype lookup returns "function toString()...";
//      core.shareUrl('bad-url', 'r') throws; core.wrap(NaN)/lerpAngle(NaN)/backoff(NaN,NaN) return NaN (0ms reconnect storm);
//      core.push(null)/push(buf, NaN, s)/sample(null, 0)/sample(buf, NaN)/prune(null, 0)/shouldSend(last, null, NaN) crash or return NaN;
//      double init() leaks DOM nodes/listeners; update(NaN, world) poisons rotor/spin rotation.y=NaN.
//    - test-mp.js: Windows ERR_UNSUPPORTED_ESM_URL_SCHEME on dynamic import(path.join(...)) without pathToFileURL.
// 2. F192 (adapters/79-starlink-mesh-resilience.js):
//    - evaluateMeshLink(999, 0) / (-1, 0) / (0, 1, null) crashes;
//    - evaluateEmergencyMeshScenario('toString') prototype lookup crashes on sc.activeGateways not iterable;
//    - computeLaplacianFiedlerLambda2(null | [[NaN,1],[1,NaN]] | [[]]) crashes or returns NaN;
//    - simulateSolarMicrogrid72h(-5 | NaN | 1e9) crashes RangeError / wrong step count / 4GB OOM;
//    - createThreeMeshResilienceLayer(THREE, null, null) crashes; updatePulse(NaN) poisons UAV InstancedMesh matrices with NaN.
// 3. F193 (integration/world/js/{comparepose,comparecov,mapi-bridge}.js + integration/tools/test-compare-cov.js):
//    - comparepose.js: norm360(NaN)/angDiff(NaN,0)/axes(NaN)/pose(NaN)/forward(NaN)/euler(NaN)/gameYaw(NaN)/headingFromGameYaw(NaN) return NaN;
//      gridConvergence(null, 31.8, 34.6) crashes; panes(-10, NaN) returns negative/NaN dimensions.
//    - comparecov.js: area(null)/area([0,0,1]) odd length -> crash/NaN; edges(null)/blocked(0,0,1,1,null)/accumulate(null)/status(null)/rayHit(null)/diffGrid(null)/crc32(null)/zip(null) crash;
//      ring(caps, here, { binDeg: 1e-6 }) OOM crash; bearing(NaN)/bin(NaN,0) -> NaN.
//    - mapi-bridge.js: wgs84ToItm(90, 35) / (-90, 35) / (95, 35) blows up near pole or accepts out-of-range lat;
//      plugin double-init/dispose leaves mutated world.coords.sampleOffset instead of restoring previous offset.
//    - test-compare-cov.js: Windows spawnSync('python3') EACCES -> fails suite on Windows; resolve py/python/python3 cleanly.
// 4. F194 (maritime/maritime.js + maritime/src/{ais,boat,seastate,traffic,waves,beach,port}.js synced across all 3 copies):
//    - Canonical twin/maritime/ and preview/world/mods/maritime/ drifted far behind integration/world/mods/maritime/ (unhardened);
//    - Even in integration/world/mods/maritime/:
//      ais.js: AISAdapter.label prototype lookup ('toString'), _emit(null|[null]) crash, FixtureAIS(null).start() crash, ServerProxyAIS(url, null) crash;
//      seastate.js: coastFrame(NaN) -> NaN, seaStateFromWind(v, { swell:{Hs:1,Tp:NaN,fromDeg:NaN} }) -> NaN, deepWavelength(NaN) -> NaN;
//      boat.js: createBoat(null | {heightAt:null} | {params:{m:0,addedMass:-1}}) crash/NaN, wrap(1e9) O(N) hang loop, knots(NaN) -> NaN;
//      waves.js: buildWaveSet(null) / phasesAt(null, NaN) / createSurface(null) / packUniforms(null, NaN, -1) crash;
//      traffic.js: createTraffic(T, null | empty marina.pts) / setAIS([null]) / update(NaN, null, null) crash;
//      maritime.js: decodeMarLayer(null) / useAIS(null) / setSky(null) / setSun(v, null) / setWind(v, null) / update(dt, null) crash.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const cp = require('child_process');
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
  const disposed = { geo: 0, mat: 0, im: 0 };
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
  }
  class Euler { set() { return this; } }
  class Quat {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
    setFromAxisAngle() { return this; }
    setFromEuler() { return this; }
  }
  class Matrix4 {
    constructor() { this.elements = new Float32Array(16); this.elements[0] = this.elements[5] = this.elements[10] = this.elements[15] = 1; }
    compose(v) { this.elements[12] = v.x; this.elements[13] = v.y; this.elements[14] = v.z; return this; }
  }
  class Color {
    constructor(c = 0xffffff) { this.r = 1; this.g = 1; this.b = 1; this.setHex(c); }
    setHex(h) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; return this; }
    set(c) { return this; }
  }
  class BufferAttribute {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = Math.floor(array.length / itemSize); this.needsUpdate = false; }
  }
  class Float32BufferAttribute extends BufferAttribute {
    constructor(array, itemSize) { super(new Float32Array(array), itemSize); }
  }
  class BufferGeometry {
    constructor() { this.attributes = { position: new BufferAttribute(new Float32Array(9), 3), normal: new BufferAttribute(new Float32Array(9), 3) }; this.disposed = false; }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    translate() { return this; }
    rotateX() { return this; }
    applyMatrix4() { return this; }
    clone() { return new BufferGeometry(); }
    toNonIndexed() { return new BufferGeometry(); }
    computeVertexNormals() {} computeBoundingSphere() {} computeBoundingBox() {}
    dispose() { if (!this.disposed) { this.disposed = true; disposed.geo++; } }
  }
  class Material {
    constructor(o = {}) { Object.assign(this, o); this.disposed = false; }
    dispose() { if (!this.disposed) { this.disposed = true; disposed.mat++; } }
  }
  class Object3D {
    constructor() { this.children = []; this.position = new Vec3(); this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; this.scale = new Vec3(1, 1, 1); this.matrix = new Matrix4(); this.parent = null; }
    add(...objs) { for (const o of objs) { this.children.push(o); o.parent = this; } return this; }
    remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); if (o && o.parent === this) o.parent = null; }
    rotateX() {} rotateY() {} rotateZ() {}
    updateMatrix() { this.matrix.elements[12] = this.position.x; this.matrix.elements[13] = this.position.y; this.matrix.elements[14] = this.position.z; }
    traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
  }
  class Group extends Object3D {}
  class Mesh extends Object3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  class LineSegments extends Object3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  class InstancedMesh extends Mesh {
    constructor(g, m, count) {
      super(g, m);
      this.isInstancedMesh = true;
      this.count = count;
      this.matrices = Array.from({ length: Math.max(1, count) }, () => new Float32Array(16));
      this.instanceMatrix = { count, needsUpdate: false, setUsage() {} };
      this.instanceColor = { needsUpdate: false };
      this._imDisposed = false;
    }
    setMatrixAt(i, mat) { if (i >= 0 && i < this.matrices.length) this.matrices[i] = new Float32Array(mat.elements); }
    setColorAt() {}
    computeBoundingSphere() {}
    dispose() { if (!this._imDisposed) { this._imDisposed = true; disposed.im++; } }
  }
  return {
    disposed,
    Vector3: Vec3, Quaternion: Quat, Euler, Matrix4, Color,
    BufferAttribute, Float32BufferAttribute, InstancedBufferAttribute: BufferAttribute, BufferGeometry,
    DynamicDrawUsage: 1,
    OctahedronGeometry: BufferGeometry, BoxGeometry: BufferGeometry,
    CylinderGeometry: BufferGeometry, PlaneGeometry: BufferGeometry,
    TubeGeometry: BufferGeometry, SphereGeometry: BufferGeometry,
    QuadraticBezierCurve3: class { constructor() {} },
    MeshBasicMaterial: Material, MeshLambertMaterial: Material,
    LineBasicMaterial: Material, ShaderMaterial: Material,
    Object3D, Group, Mesh, LineSegments, InstancedMesh,
  };
}

function loadScriptWithGlobals(relPath, globals) {
  const vm = require('vm');
  const code = fs.readFileSync(path.join(TWIN, relPath), 'utf8');
  const ctx = vm.createContext(Object.assign({
    console, Math, Number, String, Array, Object, Set, Map, Float32Array, Float64Array, Int32Array, Uint8Array, Uint32Array,
    DataView, Promise, URL, URLSearchParams, TextDecoder, TextEncoder, Blob, Response,
    setTimeout, clearTimeout, setInterval, clearInterval, performance,
    isFinite, isNaN, parseFloat, parseInt, encodeURIComponent, decodeURIComponent,
  }, globals));
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInContext(code, ctx, { filename: relPath });
  return ctx;
}

async function testF191() {
  const fails = [];
  // 1a. 52-procgen.js
  {
    const T = makeThreeMock();
    let reg = null;
    const emitted = [];
    const ctx = loadScriptWithGlobals('integration/world/adapters/52-procgen.js', {
      THREE: T,
      YZW: { register(p) { reg = p; }, bus: { emit(k, v) { emitted.push([k, v]); } } },
      ESH_PROCGEN: { generateTile: () => ({ origin: [0, 0], kinds: {} }) },
      fetch: async () => ({ ok: true, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) }),
      document: { createElement: () => ({ width: 4, height: 4, getContext: () => null }) },
    });
    const grp = new T.Group();
    const world = {
      player: { pos: { x: 0, y: 0, z: 0 }, mode: 'walk' },
      quality: { tier: 'toString' },
      data: { tiles: new Map(), H: () => 0, onRoad: () => false, W: { toScene: (x, y) => ({ x, z: -y }) } },
      providers: {},
    };
    await reg.init(world, { group: () => grp, eachTile() {}, on() {} });
    // update(NaN) should NOT lock G.T to NaN
    try {
      reg.update(NaN, world);
      emitted.length = 0;
      world.player.pos.x = 200;
      for (let i = 0; i < 8; i++) reg.update(0.25, world);
      if (emitted.length === 0) fails.push('52-procgen: update(NaN) permanently locked G.T=NaN');
    } catch (e) { fails.push('52-procgen: update(NaN) threw: ' + e.message); }
    // update(dt, null)
    try { reg.update(0.1, null); } catch (e) { fails.push('52-procgen: update(dt, null) threw: ' + e.message); }
    // dispose GPU resources + dispose(null)
    const beforeIm = T.disposed.im;
    const beforeMat = T.disposed.mat;
    reg.dispose(world);
    if (T.disposed.im - beforeIm < 3) fails.push(`52-procgen: dispose() leaked InstancedMesh buffers (${T.disposed.im - beforeIm}/3)`);
    if (T.disposed.mat - beforeMat < 3) fails.push(`52-procgen: dispose() leaked materials (${T.disposed.mat - beforeMat}/3)`);
    try { reg.dispose(null); } catch (e) { fails.push('52-procgen: dispose(null) threw: ' + e.message); }
    // stale init race: dispose during await fetch should not create leaked meshes
    let resolveFetch;
    const ctx2 = loadScriptWithGlobals('integration/world/adapters/52-procgen.js', {
      THREE: T,
      YZW: { register(p) { reg = p; }, bus: { emit() {} } },
      ESH_PROCGEN: { generateTile: () => ({ origin: [0, 0], kinds: {} }) },
      fetch: () => new Promise(r => { resolveFetch = r; }),
      document: { createElement: () => ({ width: 4, height: 4, getContext: () => null }) },
    });
    const grp2 = new T.Group();
    const pInit = reg.init(world, { group: () => grp2, eachTile() {}, on() {} });
    reg.dispose(world);
    resolveFetch({ ok: true, json: async () => ({}) });
    await pInit;
    if (grp2.children.length > 0) fails.push(`52-procgen: stale init after dispose added ${grp2.children.length} meshes`);
    void ctx; void ctx2;
  }

  // 1b. 65-multiplayer.js
  {
    const MP = require(path.join(TWIN, 'integration/world/adapters/65-multiplayer.js'));
    if (MP.label('toString', 0, false) !== 'toString') fails.push('65-mp: label("toString") prototype lookup -> ' + String(MP.label('toString', 0, false)).slice(0, 40));
    try {
      const su = MP.shareUrl('not-a-valid-url', 'room1');
      if (typeof su !== 'string') fails.push('65-mp: shareUrl invalid href non-string');
    } catch (e) { fails.push('65-mp: shareUrl("not-a-valid-url") threw: ' + e.message); }
    if (!Number.isFinite(MP.wrap(NaN))) fails.push('65-mp: wrap(NaN) -> NaN');
    if (!Number.isFinite(MP.lerpAngle(NaN, 1, 0.5))) fails.push('65-mp: lerpAngle(NaN) -> NaN');
    if (!Number.isFinite(MP.backoff(NaN, NaN))) fails.push('65-mp: backoff(NaN,NaN) -> NaN');
    try { MP.push(null, 1, { E: 164751, N: 634164, y: 0 }); } catch (e) { fails.push('65-mp: push(null) threw'); }
    const b = [];
    MP.push(b, NaN, { E: 164751, N: 634164, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' });
    if (b.length && !Number.isFinite(b[0].t)) fails.push('65-mp: push(buf, NaN, s) inserted NaN timestamp');
    try {
      if (MP.sample(null, 1) !== null) fails.push('65-mp: sample(null) != null');
      const b2 = [{ t: 1, E: 164751, N: 634164, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' }, { t: 2, E: 164761, N: 634164, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' }];
      const sn = MP.sample(b2, NaN);
      if (sn && !Number.isFinite(sn.E)) fails.push('65-mp: sample(buf, NaN) returned E=NaN');
    } catch (e) { fails.push('65-mp: sample null/NaN threw: ' + e.message); }
    try { MP.prune(null, 1); } catch (e) { fails.push('65-mp: prune(null) threw'); }
    try {
      if (MP.shouldSend({ E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, null, 5) !== false) fails.push('65-mp: shouldSend(last, null, 5) != false');
      if (MP.shouldSend({ E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, { E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, NaN) !== false) fails.push('65-mp: shouldSend(..., NaN) != false');
    } catch (e) { fails.push('65-mp: shouldSend(null/NaN) threw: ' + e.message); }
  }

  // 1c. test-mp.js runs cleanly on Windows
  {
    const r = cp.spawnSync(process.execPath, [path.join(TWIN, 'integration/tools/test-mp.js')], { encoding: 'utf8' });
    if (r.status !== 0) fails.push('test-mp.js failed on Windows (status=' + r.status + ')');
  }
  return { fails };
}

async function testF192() {
  const fails = [];
  const M = require(path.join(TWIN, 'integration/world/adapters/79-starlink-mesh-resilience.js'));
  try {
    if (M.evaluateMeshLink(999, 0) !== null) fails.push('79-mesh: evaluateMeshLink(999,0) != null');
    if (M.evaluateMeshLink(-1, 0) !== null) fails.push('79-mesh: evaluateMeshLink(-1,0) != null');
    M.evaluateMeshLink(0, 1, null);
  } catch (e) { fails.push('79-mesh: evaluateMeshLink OOB/null threw: ' + e.message); }
  try {
    const r = M.evaluateEmergencyMeshScenario('toString');
    if (!r || !r.scenarioId) fails.push('79-mesh: evaluateEmergencyMeshScenario("toString") bad result');
  } catch (e) { fails.push('79-mesh: evaluateEmergencyMeshScenario("toString") prototype crash: ' + e.message); }
  try {
    if (M.computeLaplacianFiedlerLambda2(null) !== 0) fails.push('79-mesh: fiedler(null) != 0');
    const lNan = M.computeLaplacianFiedlerLambda2([[0, NaN], [NaN, 0]]);
    if (!Number.isFinite(lNan)) fails.push('79-mesh: fiedler(NaN) -> NaN');
    const lJag = M.computeLaplacianFiedlerLambda2([[0, 1], []]);
    if (!Number.isFinite(lJag)) fails.push('79-mesh: fiedler(jagged) -> NaN');
  } catch (e) { fails.push('79-mesh: computeLaplacianFiedlerLambda2 threw: ' + e.message); }
  try {
    const gNeg = M.simulateSolarMicrogrid72h(-5);
    if (!gNeg || !Number.isFinite(gNeg.minSoc72hPct) || gNeg.socSeries.length < 11) fails.push('79-mesh: simulateSolarMicrogrid72h(-5) bad');
    const gNan = M.simulateSolarMicrogrid72h(NaN);
    if (!gNan || gNan.socSeries.length < 11) fails.push('79-mesh: simulateSolarMicrogrid72h(NaN) bad length=' + (gNan && gNan.socSeries.length));
    const gBig = M.simulateSolarMicrogrid72h(200000);
    if (!gBig || gBig.socSeries.length > 100001) fails.push('79-mesh: simulateSolarMicrogrid72h(200000) uncapped len=' + (gBig && gBig.socSeries.length));
  } catch (e) { fails.push('79-mesh: simulateSolarMicrogrid72h(-5/NaN/1e9) threw: ' + e.message); }
  try {
    const T = makeThreeMock();
    const layer = M.createThreeMeshResilienceLayer(T, null, null);
    layer.updatePulse(NaN);
    const anyNan = layer.nodeInst.matrices.some(arr => Array.from(arr).some(v => !Number.isFinite(v)));
    if (anyNan) fails.push('79-mesh: updatePulse(NaN) poisoned UAV InstancedMesh matrices with NaN');
    layer.dispose();
  } catch (e) { fails.push('79-mesh: createThreeMeshResilienceLayer(null, null) threw: ' + e.message); }
  return { fails };
}

async function testF193() {
  const fails = [];
  // 3a. comparepose.js
  {
    const CP = require(path.join(TWIN, 'integration/world/js/comparepose.js'));
    if (!Number.isFinite(CP.norm360(NaN))) fails.push('comparepose: norm360(NaN) -> NaN');
    if (!Number.isFinite(CP.angDiff(NaN, 10))) fails.push('comparepose: angDiff(NaN,10) -> NaN');
    const p = CP.pose(NaN, NaN, NaN, NaN);
    if (!Number.isFinite(p.heading) || !Number.isFinite(p.pitch) || !Number.isFinite(p.roll)) fails.push('comparepose: pose(NaN) -> NaN');
    const fw = CP.forward(NaN, NaN);
    if (!Number.isFinite(fw.x) || !Number.isFinite(fw.y) || !Number.isFinite(fw.z)) fails.push('comparepose: forward(NaN) -> NaN');
    const eu = CP.euler(NaN, NaN, NaN);
    if (!Number.isFinite(eu.x) || !Number.isFinite(eu.y) || !Number.isFinite(eu.z)) fails.push('comparepose: euler(NaN) -> NaN');
    if (!Number.isFinite(CP.gameYaw(NaN)) || !Number.isFinite(CP.headingFromGameYaw(NaN))) fails.push('comparepose: gameYaw/headingFromGameYaw(NaN) -> NaN');
    try {
      const gc = CP.gridConvergence(null, 31.8, 34.6);
      if (!Number.isFinite(gc)) fails.push('comparepose: gridConvergence(null) -> NaN');
    } catch (e) { fails.push('comparepose: gridConvergence(null) threw: ' + e.message); }
    const pn = CP.panes(-10, NaN);
    if (pn.cam.w < 0 || pn.cam.h < 0 || !Number.isFinite(pn.world.h)) fails.push('comparepose: panes(-10,NaN) negative/NaN');
  }
  // 3b. comparecov.js
  {
    const CC = require(path.join(TWIN, 'integration/world/js/comparecov.js'));
    if (!Number.isFinite(CC.bearing(NaN, 0, 1, 1))) fails.push('comparecov: bearing(NaN) -> NaN');
    if (!Number.isFinite(CC.bin(NaN, 0))) fails.push('comparecov: bin(NaN,0) -> NaN');
    try {
      const rSmall = CC.ring([], { x: 0, z: 0 }, { binDeg: 0.01 });
      if (rSmall.length > 360) fails.push('comparecov: ring binDeg=0.01 uncapped len=' + rSmall.length);
    } catch (e) { fails.push('comparecov: ring binDeg=1e-6 threw: ' + e.message); }
    try {
      if (CC.area(null) !== 0 || !Number.isFinite(CC.area([0, 0, 1]))) fails.push('comparecov: area(null|odd) bad');
      if (CC.edges(null).length !== 0 || CC.edges([0, 0, 1]).some(e => !Number.isFinite(e.len))) fails.push('comparecov: edges(null|odd) bad');
      if (CC.blocked(0, 0, 10, 10, null) !== false) fails.push('comparecov: blocked(null) bad');
      CC.accumulate(null, [{ id: 'a', edges: null }]);
      if (CC.status(null, null).status !== 'missing') fails.push('comparecov: status(null) bad');
      if (CC.rayHit(null, null) !== null) fails.push('comparecov: rayHit(null) bad');
      const dg = CC.diffGrid(null, null, -3, NaN);
      if (!dg || !Number.isFinite(dg.mean)) fails.push('comparecov: diffGrid(null) bad');
      if (CC.crc32(null) !== 0) fails.push('comparecov: crc32(null) bad');
      const zp = CC.zip(null);
      if (!(zp instanceof Uint8Array)) fails.push('comparecov: zip(null) bad');
    } catch (e) { fails.push('comparecov: null/odd threw: ' + e.message); }
  }
  // 3c. mapi-bridge.js
  {
    const MB = require(path.join(TWIN, 'integration/world/js/mapi-bridge.js'));
    const pole = MB.wgs84ToItm(90, 35);
    if (!Number.isFinite(pole.easting) || !Number.isFinite(pole.northing) || Math.abs(pole.easting) > 1e8 || Math.abs(pole.northing) > 1e8) {
      fails.push('mapi-bridge: wgs84ToItm(90, 35) blew up: ' + JSON.stringify(pole));
    }
    const oob = MB.wgs84ToItm(200, 35);
    if (oob.easting !== 0 || oob.northing !== 0) fails.push('mapi-bridge: wgs84ToItm(200, 35) accepted out-of-range lat');
    let reg = null;
    loadScriptWithGlobals('integration/world/js/mapi-bridge.js', { YZW: { register(p) { reg = p; } } });
    const w = { coords: { sampleOffset: { dE: 1, dN: 2 } } };
    reg.init(w); reg.init(w); reg.dispose(w);
    if (!w.coords.sampleOffset || w.coords.sampleOffset.dE !== 1) fails.push('mapi-bridge: dispose did not restore prev sampleOffset');
  }
  // 3d. test-compare-cov.js runs cleanly on Windows
  {
    const r = cp.spawnSync(process.execPath, [path.join(TWIN, 'integration/tools/test-compare-cov.js')], { encoding: 'utf8' });
    if (r.status !== 0) fails.push('test-compare-cov.js failed on Windows (status=' + r.status + ')');
  }
  return { fails };
}

async function testF194() {
  const fails = [];
  // 4a. Check canonical vs integration/world vs preview maritime sync
  const marFiles = ['maritime.js', 'src/ais.js', 'src/boat.js', 'src/seastate.js', 'src/traffic.js', 'src/waves.js', 'src/beach.js', 'src/port.js'];
  for (const f of marFiles) {
    const a = fs.readFileSync(path.join(TWIN, 'maritime', f), 'utf8').replace(/\r\n/g, '\n');
    const b = fs.readFileSync(path.join(TWIN, 'integration/world/mods/maritime', f), 'utf8').replace(/\r\n/g, '\n');
    const c = fs.readFileSync(path.join(TWIN, 'preview/world/mods/maritime', f), 'utf8').replace(/\r\n/g, '\n');
    if (a !== b || a !== c) fails.push(`maritime sync drift: ${f} (canon=${a.length}, world=${b.length}, preview=${c.length})`);
  }

  // 4b. Test hardened behavior on canonical twin/maritime/
  const ais = await import(pathToFileURL(path.join(TWIN, 'maritime/src/ais.js')).href);
  const sea = await import(pathToFileURL(path.join(TWIN, 'maritime/src/seastate.js')).href);
  const boat = await import(pathToFileURL(path.join(TWIN, 'maritime/src/boat.js')).href);
  const waves = await import(pathToFileURL(path.join(TWIN, 'maritime/src/waves.js')).href);
  const mar = await import(pathToFileURL(path.join(TWIN, 'maritime/maritime.js')).href);
  const traf = await import(pathToFileURL(path.join(TWIN, 'maritime/src/traffic.js')).href);

  // ais
  try {
    const dr = ais.deadReckon(null, NaN);
    if (!Number.isFinite(dr.lat)) fails.push('maritime/ais: deadReckon(null) bad');
    const a1 = new ais.AISAdapter();
    a1.status = 'toString';
    if (a1.label !== 'toString') fails.push('maritime/ais: AISAdapter.label prototype lookup');
    a1._emit(null, 'offline');
    a1._emit([null], 'offline');
    new ais.FixtureAIS(null).start();
    new ais.ServerProxyAIS(null, null).start();
  } catch (e) { fails.push('maritime/ais: null/proto threw: ' + e.message); }

  // seastate
  try {
    const cf = sea.coastFrame(NaN);
    if (!Number.isFinite(cf.alongX)) fails.push('maritime/seastate: coastFrame(NaN) -> NaN');
    const ss = sea.seaStateFromWind(null, { swell: { Hs: 1, Tp: NaN, fromDeg: NaN } });
    if (!Number.isFinite(ss.HsTotal) || (ss.swell && !Number.isFinite(ss.swell.dirX))) fails.push('maritime/seastate: seaStateFromWind(null/NaN swell) -> NaN');
    if (!Number.isFinite(sea.deepWavelength(NaN))) fails.push('maritime/seastate: deepWavelength(NaN) -> NaN');
  } catch (e) { fails.push('maritime/seastate: threw: ' + e.message); }

  // boat
  try {
    const b = boat.createBoat(null);
    b.place(0, 0, 1e9, 0); // would hang if wrap uses while loop!
    const t0 = Date.now();
    b.step(0.05, { throttle: 1, steer: 0.2 });
    if (Date.now() - t0 > 500) fails.push('maritime/boat: wrap(1e9) hung');
    if (!Number.isFinite(b.state.x) || !Number.isFinite(b.state.h)) fails.push('maritime/boat: state NaN after place(1e9)');
    const bBad = boat.createBoat({ params: { m: 0, L: 0, B: 0, addedMass: -1 } });
    bBad.step(0.05, { throttle: 1 });
    if (!Number.isFinite(bBad.state.y) || !Number.isFinite(bBad.derived.omegaHeave)) fails.push('maritime/boat: bad params -> NaN');
    if (!Number.isFinite(boat.knots(NaN))) fails.push('maritime/boat: knots(NaN) -> NaN');
  } catch (e) { fails.push('maritime/boat: null/bad params threw: ' + e.message); }

  // waves
  try {
    const ws = waves.buildWaveSet(null);
    const ph = waves.phasesAt(null, NaN);
    const sf = waves.createSurface(null);
    const pk = waves.packUniforms(null, NaN, -1);
    if (!ws || !Array.isArray(ws.waves) || !(ph instanceof Float64Array) || !Number.isFinite(sf.height(NaN, NaN, NaN)) || !pk) {
      fails.push('maritime/waves: null guards incomplete');
    }
  } catch (e) { fails.push('maritime/waves: null threw: ' + e.message); }

  // traffic + maritime
  try {
    if (mar.decodeMarLayer(null).length !== 0) fails.push('maritime: decodeMarLayer(null) != []');
    if (mar.decodeMarLayer({ mar: [null, { g: 'a', r: null }], o: null }).length !== 0) fails.push('maritime: decodeMarLayer bad items');
    const T = makeThreeMock();
    const tr = traf.createTraffic(T, { features: [{ kind: 'marina', pts: [] }], seaHeight: () => 0, oceanUniforms: { uTime: { value: 0 } } });
    tr.setAIS([null], 'live');
    tr.update(NaN, null, null);
    tr.dispose();
  } catch (e) { fails.push('maritime/traffic: null/empty threw: ' + e.message); }

  return { fails };
}

async function runLiveBrowser() {
  const srv = await startStaticServer(TWIN);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const live = { world: {} };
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
    await page.goto(`http://127.0.0.1:${srv.port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&mp=test39&mpsrv=ws://127.0.0.1:1`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 45000 });
    await page.waitForTimeout(1500);
    live.world = await page.evaluate(async () => {
      // Load comparepose & comparecov if lazy-loaded so we test them live in browser too
      const loadJs = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      if (!window.ComparePose) await loadJs('js/comparepose.js');
      if (!window.CompareCov) await loadJs('js/comparecov.js');
      const mp = window.YZMP && window.YZMP.core;
      const cp = window.ComparePose;
      const cc = window.CompareCov;
      const mb = window.ESHMapiBridge;
      let ccAreaOk = false;
      try { ccAreaOk = !!(cc && cc.area(null) === 0 && cc.status(null, null).status === 'missing'); } catch (_) {}
      return {
        hasMp: !!mp,
        mpLabelOk: !!(mp && mp.label('toString', 0, false) === 'toString' && Number.isFinite(mp.backoff(NaN, NaN))),
        hasCp: !!cp,
        cpPoseOk: !!(cp && Number.isFinite(cp.pose(NaN, NaN, NaN, NaN).heading)),
        hasCc: !!cc,
        ccAreaOk,
        hasMb: !!mb,
        mbPoleOk: !!(mb && Number.isFinite(mb.wgs84ToItm(90, 35).easting) && mb.wgs84ToItm(200, 35).easting === 0),
        faults: (window.YZW && window.YZW.faults) ? window.YZW.faults.length : -1,
      };
    });
    live.world.errs = errs;
    if (tag === 'after') {
      await page.screenshot({ path: path.join(SHOTS, 'dh39_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
    await ctx.close();
  } finally {
    await browser.close().catch(() => {});
    srv.server.close();
  }
  return live;
}

(async () => {
  const f191 = await testF191();
  const f192 = await testF192();
  const f193 = await testF193();
  const f194 = await testF194();
  const live = await runLiveBrowser();
  const findings = [
    ...f191.fails.map(x => 'F191: ' + x),
    ...f192.fails.map(x => 'F192: ' + x),
    ...f193.fails.map(x => 'F193: ' + x),
    ...f194.fails.map(x => 'F194: ' + x),
  ];
  if (!live.world.mpLabelOk) findings.push('LIVE: mpLabelOk=false');
  if (!live.world.cpPoseOk) findings.push('LIVE: cpPoseOk=false');
  if (!live.world.ccAreaOk) findings.push('LIVE: ccAreaOk=false');
  if (!live.world.mbPoleOk) findings.push('LIVE: mbPoleOk=false');
  if (live.world.faults !== 0) findings.push('LIVE: faults=' + live.world.faults);
  if (live.world.errs && live.world.errs.length) findings.push('LIVE: errs=' + live.world.errs.join(' | '));
  const out = { tag, f191, f192, f193, f194, live, findings };
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R39_RESULTS.json'), JSON.stringify(out, null, 2));
  console.log(`=== DEEP HUNT R39 (${tag}) ===`);
  console.log('FINDINGS:', findings.length);
  console.log(JSON.stringify(out, null, 2));
  process.exit(tag === 'after' && findings.length ? 1 : 0);
})().catch(e => { console.error('R39 FATAL:', e); process.exit(2); });
