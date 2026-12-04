// Deep interactive bug hunt Round 41 (lane l029 — Continuous Base Packet 029)
// Targets core audio/vegetation/flora/gpslock/sim engines and lab/cloud workers + accounts test suite:
// 1. F199 (audio/audio.js synced 3x across audio/, integration/world/mods/audio/, preview/world/mods/audio/):
//    - synthFootstep(null, ...), synthNoise/Dust/Rain(NaN/-1/1e6), synthChatter(0/NaN) infinite-loop/OOM guards;
//    - setBusGain('toString'), _eng.buf('toString') prototype lookup guards;
//    - setEnvironment(null), attachToVehicle('car', fn, null), playVoice(null, null), prewarm(null);
//    - setMuted(true) + immediate dispose() cancels pending suspend timer; installUnlock() cleans prior listeners.
// 2. F200 (vegetation/vegetation.js synced 3x + integration/world/js/flora.js synced 2x):
//    - vegetation.js: phenology(null), hash32(null), slotSpecies(null), buildSpeciesGeometry(THREE, null / arch:'toString' proto lookup),
//      createVegetation(THREE, null), addTile(k, null), fillSlots(k, null/[null]), plantsNear(NaN, NaN, -1);
//    - flora.js: ESHFlora.speciesModel(null / code:'toString' proto lookup), ESHFlora.update with null lamp entries, hash32(null).
// 3. F201 (integration/world/js/gpslock.js + integration/world/js/sim.js synced 3x):
//    - gpslock.js: dist(null), create(NaN), push(null), estimate() with acc<=0/corrupt fix -> NaN, label() with NaN acc;
//    - sim.js: sunVector(null), itmConvergence(NaN), rayPolyEntry(null), sunHours(null / step:0 / bad day), sunRiseSet(null/'bad'),
//      facadePoints(null), airDensity(0, {temperature:-273.15, pressureMSL:1013}) div-by-0/NaN, openMeteoURL(null), seaZ0(NaN),
//      seaUstar(10, 0), meanWind(NaN), drydenParams(NaN), windAt(..., null), limitTilt(NaN), stepDrone(null / dt=NaN poisons s.acc).
// 4. F202 (lab/cloud/{esh27-accounts,esh27-scan,esh27-vision}.worker.js + lab/tests/{accounts.test,accounts-server}.mjs):
//    - esh27-accounts.worker.js: /api/google spoofing via evil-accounts.google.com + missing sub, WeakSet READY per-DB init,
//      missing env.DB -> 503, nosniff header;
//    - esh27-scan.worker.js: missing env.SCAN -> 503, caches/ctx guard, nosniff header;
//    - esh27-vision.worker.js: missing env.KV -> 503, Object.create(null) for /status counts (blocks s:'toString' poison),
//      nosniff on /img, bad id guard;
//    - lab/tests/accounts.test.mjs & accounts-server.mjs broken './worker.mjs' import -> '../cloud/esh27-accounts.worker.js'.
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

function makeMockAudioCtx() {
  let suspended = 0, resumed = 0, closed = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({
    connect() { return this; }, disconnect() {}, start() {}, stop() {},
    gain: param(), frequency: param(), Q: param(), playbackRate: param(), pan: param(),
    positionX: param(), positionY: param(), positionZ: param(),
    threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
    reduction: 0, setPosition() {},
  });
  return {
    sampleRate: 24000, currentTime: 0, state: 'running',
    destination: node(),
    listener: { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param(), upX: param(), upY: param(), upZ: param(), setPosition() {}, setOrientation() {} },
    createGain: node, createOscillator: node, createBiquadFilter: node, createDynamicsCompressor: node,
    createWaveShaper: node, createPanner: node, createStereoPanner: node, createBufferSource: node,
    createBuffer(ch, len, sr) { const d = new Float32Array(len); return { duration: len / sr, getChannelData: () => d }; },
    suspend() { suspended++; return Promise.resolve(); },
    resume() { resumed++; return Promise.resolve(); },
    close() { closed++; return Promise.resolve(); },
    _counts: () => ({ suspended, resumed, closed }),
  };
}

function makeThreeMock() {
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new Vec3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
    multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    divide(v) { this.x /= v.x || 1; this.y /= v.y || 1; this.z /= v.z || 1; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    cross(v) { const x = this.y * v.z - this.z * v.y, y = this.z * v.x - this.x * v.z, z = this.x * v.y - this.y * v.x; this.x = x; this.y = y; this.z = z; return this; }
    crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
    distanceToSquared(v) { return (this.x - v.x) ** 2 + (this.y - v.y) ** 2 + (this.z - v.z) ** 2; }
    setY(y) { this.y = y; return this; }
    negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  }
  class Vec4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } }
  class Color { constructor() { this.r = 1; this.g = 1; this.b = 1; } copy() { return this; } lerp() { return this; } setScalar() { return this; } }
  class Matrix4 { multiplyMatrices() { return this; } }
  class Frustum { setFromProjectionMatrix() { return this; } intersectsBox() { return true; } intersectsSphere() { return true; } }
  class Sphere { constructor() { this.center = new Vec3(); this.radius = 0; } }
  class Box3 { constructor() { this.min = new Vec3(); this.max = new Vec3(); } }
  class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = Math.floor(array.length / itemSize); } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } getZ(i) { return this.array[i * this.itemSize + 2]; } clearUpdateRanges() {} addUpdateRange() {} }
  class BufferGeometry {
    constructor() { this.attributes = {}; }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    getAttribute(k) { return this.attributes[k]; }
    setIndex(i) { this.index = i; return this; }
    toNonIndexed() { return this; }
    computeBoundingBox() {
      const p = this.attributes.position;
      let minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
      for (let i = 0; i < (p ? p.count : 0); i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (x < minx) minx = x; if (y < miny) miny = y; if (z < minz) minz = z;
        if (x > maxx) maxx = x; if (y > maxy) maxy = y; if (z > maxz) maxz = z;
      }
      this.boundingBox = { min: new Vec3(minx, miny, minz), max: new Vec3(maxx, maxy, maxz) };
    }
    computeBoundingSphere() {}
    dispose() {}
  }
  class IcosahedronGeometry extends BufferGeometry {
    constructor() { super(); this.setAttribute('position', new BufferAttribute(new Float32Array([0, 1, 0, 1, 0, 0, 0, 0, 1]), 3)); }
  }
  class PlaneGeometry extends BufferGeometry {}
  class Group { constructor() { this.children = []; } add(c) { this.children.push(c); c.parent = this; } remove(c) { this.children = this.children.filter(x => x !== c); } }
  class Mat { clone() { return new Mat(); } dispose() {} }
  class InstancedMesh {
    constructor(geo, mat, cap) { this.geometry = geo; this.material = mat; this.instanceMatrix = new BufferAttribute(new Float32Array(cap * 16), 16); this.count = 0; }
    dispose() {}
  }
  class DataTexture { dispose() {} }
  return {
    Vector2: Vec2, Vector3: Vec3, Vector4: Vec4, Color, Matrix4, Frustum, Sphere, Box3,
    BufferAttribute, Float32BufferAttribute: BufferAttribute, InstancedBufferAttribute: BufferAttribute,
    BufferGeometry, IcosahedronGeometry, PlaneGeometry, Group, InstancedMesh, DataTexture,
    MeshLambertMaterial: Mat, MeshDepthMaterial: Mat, MeshBasicMaterial: Mat,
    FrontSide: 0, DoubleSide: 2, RGBADepthPacking: 1, RGBAFormat: 1, LinearFilter: 1,
  };
}

async function testF199() {
  const fails = [];
  const audioMod = await import(pathToFileURL(path.join(TWIN, 'audio/audio.js')).href + '?r41=' + Date.now());
  try { const x = audioMod.synthFootstep(null, 0, 24000, 1); if (!(x && x.length > 0 && Number.isFinite(x[0]))) fails.push('audio:synthFootstep(null) invalid'); }
  catch (e) { fails.push('audio:synthFootstep(null) throws: ' + e.message); }
  try { const x = audioMod.synthNoise('white', NaN, 24000, 1); if (!(x && x.length > 0 && Number.isFinite(x[0]))) fails.push('audio:synthNoise(NaN) invalid'); }
  catch (e) { fails.push('audio:synthNoise(NaN) throws: ' + e.message); }
  try { const x = audioMod.synthNoise('white', -2, 24000, 1); if (!(x && x.length > 0)) fails.push('audio:synthNoise(-2) empty'); }
  catch (e) { fails.push('audio:synthNoise(-2) throws: ' + e.message); }
  try { const x = audioMod.synthDust(NaN, 24000, 100, 1); if (!(x && x.length > 0)) fails.push('audio:synthDust(NaN) invalid'); }
  catch (e) { fails.push('audio:synthDust(NaN) throws: ' + e.message); }
  try { const x = audioMod.synthRain(-1, 24000, 1); if (!(x && x.length > 0)) fails.push('audio:synthRain(-1) invalid'); }
  catch (e) { fails.push('audio:synthRain(-1) throws: ' + e.message); }
  // synthChatter(0) would infinite-loop without guard; probe source/behavior safely:
  const src = fs.readFileSync(path.join(TWIN, 'audio/audio.js'), 'utf8');
  if (!/function safeSr|sr\s*=\s*Math\.max|clampSr/.test(src)) {
    fails.push('audio:synthChatter/synth* missing sr/seconds guard (sr=0 infinite loop risk)');
  } else {
    try { const x = audioMod.synthChatter(0, 1); if (!(x && x.length > 0 && Number.isFinite(x[0]))) fails.push('audio:synthChatter(0) invalid'); }
    catch (e) { fails.push('audio:synthChatter(0) throws: ' + e.message); }
  }
  const ctx = makeMockAudioCtx();
  const a = audioMod.createAudio({ ctx, prewarm: false, autoVisibility: false });
  await a.unlock();
  try { a.setBusGain('toString', 0.5); } catch (e) { fails.push('audio:setBusGain(toString) proto crash: ' + e.message); }
  try {
    let threw = false;
    try { a._eng.buf('toString'); } catch (_) { threw = true; }
    if (!threw) fails.push('audio:_eng.buf(toString) returned Object.prototype.toString');
  } catch (e) { fails.push('audio:_eng.buf(toString) err: ' + e.message); }
  try { a.setEnvironment(null); } catch (e) { fails.push('audio:setEnvironment(null) throws: ' + e.message); }
  try { a.playVoice(null, null); } catch (e) { fails.push('audio:playVoice(null,null) throws: ' + e.message); }
  try { a.prewarm(null); } catch (e) { fails.push('audio:prewarm(null) throws: ' + e.message); }
  try {
    const h = a.attachToVehicle('car', () => ({ x: 0, y: 0, z: 0 }), null);
    a.update(0.016);
    h.detach();
  } catch (e) { fails.push('audio:attachToVehicle(null opts) throws: ' + e.message); }
  // setMuted(true) + immediate dispose() should not call ctx.suspend() after 150ms
  const ctx2 = makeMockAudioCtx();
  const a2 = audioMod.createAudio({ ctx: ctx2, prewarm: false, autoVisibility: false });
  await a2.unlock();
  a2.setMuted(true);
  a2.dispose();
  await new Promise(r => setTimeout(r, 170));
  if (ctx2._counts().suspended > 0) fails.push('audio:setMuted(true)+dispose() leaked suspend timer (suspended=' + ctx2._counts().suspended + ')');
  a.dispose();
  // 3-way sync check
  const p0 = fs.readFileSync(path.join(TWIN, 'audio/audio.js'));
  for (const rel of ['integration/world/mods/audio/audio.js', 'preview/world/mods/audio/audio.js']) {
    const p = path.join(TWIN, rel);
    if (!fs.existsSync(p) || Buffer.compare(fs.readFileSync(p), p0) !== 0) fails.push('audio:sync drift ' + rel);
  }
  return { fails };
}

async function testF200() {
  const fails = [];
  const vegMod = await import(pathToFileURL(path.join(TWIN, 'vegetation/vegetation.js')).href + '?r41=' + Date.now());
  const THREE = makeThreeMock();
  try { const p = vegMod.phenology(null, new Date()); if (!p || !Number.isFinite(p.leaf)) fails.push('veg:phenology(null) invalid'); }
  catch (e) { fails.push('veg:phenology(null) throws: ' + e.message); }
  try { const h = vegMod.hash32(null); if (!Number.isFinite(h)) fails.push('veg:hash32(null) invalid'); }
  catch (e) { fails.push('veg:hash32(null) throws: ' + e.message); }
  try { const s = vegMod.slotSpecies(null); if (s !== null && typeof s !== 'string') fails.push('veg:slotSpecies(null) invalid'); }
  catch (e) { fails.push('veg:slotSpecies(null) throws: ' + e.message); }
  try { const g = vegMod.buildSpeciesGeometry(THREE, null); if (g !== null) fails.push('veg:buildSpeciesGeometry(null) non-null'); }
  catch (e) { fails.push('veg:buildSpeciesGeometry(null) throws: ' + e.message); }
  try {
    const g = vegMod.buildSpeciesGeometry(THREE, { code: 'x', arch: 'toString', h: [5, 8], crown: [3, 4] });
    const pos = g && g.geo && g.geo.getAttribute('position');
    let hasNan = false;
    for (let i = 0; pos && i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) { hasNan = true; break; }
    if (!g || !Number.isFinite(g.H) || hasNan) fails.push('veg:buildSpeciesGeometry(arch=toString) proto lookup produced NaN');
  } catch (e) { fails.push('veg:buildSpeciesGeometry(arch=toString) throws: ' + e.message); }
  try {
    const v = vegMod.createVegetation(THREE, null);
    if (!v) fails.push('veg:createVegetation(THREE,null) returned falsy');
    else {
      try { const r = v.addTile('0_0', null); if (!r || r.plants !== 0) fails.push('veg:addTile(null) invalid'); }
      catch (e) { fails.push('veg:addTile(null) throws: ' + e.message); }
      try { v.addTile('1_1', { k: '1_1', o: [165000, 634000], t: [], sp: [] }); const r2 = v.fillSlots('1_1', null); if (r2 !== 0) fails.push('veg:fillSlots(null) != 0'); }
      catch (e) { fails.push('veg:fillSlots(null) throws: ' + e.message); }
      try { const r3 = v.fillSlots('1_1', [null]); if (r3 !== 0) fails.push('veg:fillSlots([null]) != 0'); }
      catch (e) { fails.push('veg:fillSlots([null]) throws: ' + e.message); }
      try { const near = v.plantsNear(NaN, NaN, -5); if (!Array.isArray(near) || near.length !== 0) fails.push('veg:plantsNear(NaN,-5) invalid'); }
      catch (e) { fails.push('veg:plantsNear(NaN,-5) throws: ' + e.message); }
      v.dispose();
    }
  } catch (e) { fails.push('veg:createVegetation(THREE,null) throws: ' + e.message); }
  // 3-way sync check on vegetation.js and 2-way on flora.js
  const v0 = fs.readFileSync(path.join(TWIN, 'vegetation/vegetation.js'));
  for (const rel of ['integration/world/mods/vegetation/vegetation.js', 'preview/world/mods/vegetation/vegetation.js']) {
    if (Buffer.compare(fs.readFileSync(path.join(TWIN, rel)), v0) !== 0) fails.push('veg:sync drift ' + rel);
  }
  const fl0 = fs.readFileSync(path.join(TWIN, 'integration/world/js/flora.js'));
  if (Buffer.compare(fs.readFileSync(path.join(TWIN, 'preview/world/js/flora.js')), fl0) !== 0) fails.push('flora:sync drift preview');
  return { fails };
}

function testF201() {
  const fails = [];
  const gps = require(path.join(TWIN, 'integration/world/js/gpslock.js'));
  const sim = require(path.join(TWIN, 'integration/world/js/sim.js'));
  // gpslock checks
  try { const d = gps.dist(null, { lat: 31.8, lon: 34.65 }); if (!Number.isFinite(d)) fails.push('gps:dist(null) NaN'); }
  catch (e) { fails.push('gps:dist(null) throws: ' + e.message); }
  try { const st = gps.create(NaN); if (!Number.isFinite(st.t0)) fails.push('gps:create(NaN) produced NaN t0'); }
  catch (e) { fails.push('gps:create(NaN) throws: ' + e.message); }
  try { const r = gps.push(null, { lat: 31.8, lon: 34.65, acc: 3, t: 1 }); if (r !== false) fails.push('gps:push(null) != false'); }
  catch (e) { fails.push('gps:push(null) throws: ' + e.message); }
  try {
    const e = gps.estimate({ fixes: [{ lat: 31.8, lon: 34.65, acc: 0, t: 10 }] }, 10);
    if (e !== null && (!Number.isFinite(e.lat) || !Number.isFinite(e.lon))) fails.push('gps:estimate(acc=0) produced NaN');
  } catch (e) { fails.push('gps:estimate(acc=0) throws: ' + e.message); }
  try {
    const lb = gps.label({ e: { acc: NaN, n: 1 } });
    if (/NaN/.test(lb)) fails.push('gps:label(NaN) contains NaN: ' + lb);
  } catch (e) { fails.push('gps:label(NaN) throws: ' + e.message); }
  // sim.js checks
  try { const v = sim.sunVector(null); if (!v || !Number.isFinite(v.x)) fails.push('sim:sunVector(null) invalid'); }
  catch (e) { fails.push('sim:sunVector(null) throws: ' + e.message); }
  if (!Number.isFinite(sim.itmConvergence(NaN, NaN))) fails.push('sim:itmConvergence(NaN) NaN');
  try { const t = sim.rayPolyEntry(null, 3, 0, 0, 1, 0); if (t !== Infinity) fails.push('sim:rayPolyEntry(null) != Infinity'); }
  catch (e) { fails.push('sim:rayPolyEntry(null) throws: ' + e.message); }
  try { const r = sim.sunHours(null); if (!r || !Number.isFinite(r.hours)) fails.push('sim:sunHours(null) invalid'); }
  catch (e) { fails.push('sim:sunHours(null) throws: ' + e.message); }
  try { const r = sim.sunHours({ day: 'bad-date', step: 0, x: 0, y: 0, z: 0, lat: 31.8, lon: 34.65, near: () => [] }); if (!r || !Number.isFinite(r.hours)) fails.push('sim:sunHours(bad/step=0) invalid'); }
  catch (e) { fails.push('sim:sunHours(bad/step=0) throws: ' + e.message); }
  try { const r = sim.sunRiseSet(null, 31.8, 34.65); if (!r || !('rise' in r)) fails.push('sim:sunRiseSet(null) invalid'); }
  catch (e) { fails.push('sim:sunRiseSet(null) throws: ' + e.message); }
  try { const r = sim.facadePoints(null); if (!r || typeof r !== 'object') fails.push('sim:facadePoints(null) invalid'); }
  catch (e) { fails.push('sim:facadePoints(null) throws: ' + e.message); }
  try {
    const a = sim.airDensity(0, { temperature: -273.15, pressureMSL: 1013 });
    if (!Number.isFinite(a.rho) || !Number.isFinite(a.T) || a.T <= 0) fails.push('sim:airDensity(-273.15C) non-finite/zero T');
  } catch (e) { fails.push('sim:airDensity(-273.15C) throws: ' + e.message); }
  try { const u = sim.openMeteoURL(null, null); if (!u || /NaN/.test(u)) fails.push('sim:openMeteoURL(null) invalid: ' + u); }
  catch (e) { fails.push('sim:openMeteoURL(null) throws: ' + e.message); }
  if (!Number.isFinite(sim.seaZ0(NaN))) fails.push('sim:seaZ0(NaN) NaN');
  if (!Number.isFinite(sim.seaUstar(10, 0))) fails.push('sim:seaUstar(10,0) non-finite');
  if (!Number.isFinite(sim.meanWind(NaN, 10, 0, false))) fails.push('sim:meanWind(NaN) NaN');
  const dp = sim.drydenParams(NaN, NaN);
  if (!Number.isFinite(dp.sigmaU) || !Number.isFinite(dp.Lu)) fails.push('sim:drydenParams(NaN) NaN');
  try { const w = sim.windAt(0, 10, 0, 0, null); if (!w || !Number.isFinite(w.speed)) fails.push('sim:windAt(null world) invalid'); }
  catch (e) { fails.push('sim:windAt(null world) throws: ' + e.message); }
  const lt = sim.limitTilt(NaN, 0, 0.5);
  if (!Number.isFinite(lt[0]) || !Number.isFinite(lt[1])) fails.push('sim:limitTilt(NaN) NaN');
  try { sim.stepDrone(null, null, NaN, 0, null); }
  catch (e) { fails.push('sim:stepDrone(null) throws: ' + e.message); }
  try {
    const d = sim.newDrone(0, 10, 0, 0);
    const mockW = { H: () => 0, near: () => [], collide: () => ({ hit: false }), floor: () => 0 };
    sim.stepDrone(d, {}, NaN, 0, mockW);
    if (!Number.isFinite(d.acc)) fails.push('sim:stepDrone(dt=NaN) poisoned s.acc=NaN');
  } catch (e) { fails.push('sim:stepDrone(dt=NaN) throws: ' + e.message); }
  // 3-way sync check for sim.js
  const s0 = fs.readFileSync(path.join(TWIN, 'integration/world/js/sim.js'));
  for (const rel of ['game/js/sim.js', 'preview/world/js/sim.js']) {
    if (Buffer.compare(fs.readFileSync(path.join(TWIN, rel)), s0) !== 0) fails.push('sim:sync drift ' + rel);
  }
  return { fails };
}

async function testF202() {
  const fails = [];
  const { DatabaseSync } = require('node:sqlite');
  const makeDB = () => {
    const sql = new DatabaseSync(':memory:');
    return {
      prepare(q) {
        let args = [];
        const st = {
          bind(...a) { args = a; return st; },
          async run() { sql.prepare(q).run(...args); return {}; },
          async first() { return sql.prepare(q).get(...args) || null; },
          async all() { return { results: sql.prepare(q).all(...args) }; },
        };
        return st;
      },
    };
  };
  const accW = (await import(pathToFileURL(path.join(TWIN, 'lab/cloud/esh27-accounts.worker.js')).href + '?r41=' + Date.now())).default;
  // 1. Missing env.DB -> 503
  try {
    const r = await accW.fetch(new Request('https://x/api/health'), {});
    if (r.status !== 503) fails.push('accounts:missing DB status=' + r.status + ' (expected 503)');
  } catch (e) { fails.push('accounts:missing DB threw: ' + e.message); }
  // 2. WeakSet per-DB READY: call on DB1, then DB2
  const db1 = makeDB(), db2 = makeDB();
  const r1 = await accW.fetch(new Request('https://x/api/health'), { DB: db1 });
  if (r1.status !== 200) fails.push('accounts:db1 health status=' + r1.status);
  if (r1.headers.get('x-content-type-options') !== 'nosniff') fails.push('accounts:missing nosniff header');
  const r2 = await accW.fetch(new Request('https://x/api/signup', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'user_two', password: 'Password-1234' }),
  }), { DB: db2 });
  if (r2.status !== 200) fails.push('accounts:second fresh DB failed init (status=' + r2.status + ', READY global boolean bug)');
  // 3. Google issuer spoofing check (evil-accounts.google.com)
  const origFetch = global.fetch;
  global.fetch = async () => new Response(JSON.stringify({
    aud: 'cid-test', iss: 'https://evil-accounts.google.com',
    sub: '12345', exp: String(Math.floor(Date.now() / 1000) + 3600),
  }), { status: 200, headers: { 'content-type': 'application/json' } });
  try {
    const rg = await accW.fetch(new Request('https://x/api/google', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credential: 'fake-tok' }),
    }), { DB: db1, GOOGLE_CLIENT_ID: 'cid-test' });
    if (rg.status !== 401) fails.push('accounts:/api/google accepted spoofed iss evil-accounts.google.com (status=' + rg.status + ')');
  } finally { global.fetch = origFetch; }

  // 4. esh27-scan.worker.js checks
  const scanW = (await import(pathToFileURL(path.join(TWIN, 'lab/cloud/esh27-scan.worker.js')).href + '?r41=' + Date.now())).default;
  try {
    const rs = await scanW.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', {
      method: 'POST', headers: { 'X-Key': 'k1' }, body: new Uint8Array(2000),
    }), { SCAN_KEY: 'k1' });
    if (rs.status !== 503) fails.push('scan:missing env.SCAN status=' + rs.status + ' (expected 503)');
    if (rs.headers.get('x-content-type-options') !== 'nosniff') fails.push('scan:missing nosniff header');
  } catch (e) { fails.push('scan:missing env.SCAN threw: ' + e.message); }

  // 5. esh27-vision.worker.js checks (resolve ./itm.js to integration/world/js/itm.js for local Node test)
  const visRaw = fs.readFileSync(path.join(TWIN, 'lab/cloud/esh27-vision.worker.js'), 'utf8')
    .replace(/from '\.\/radar\.js'/g, `from '${pathToFileURL(path.join(TWIN, 'lab/cloud/radar.js')).href}'`)
    .replace(/import '\.\/itm\.js'/g, `import '${pathToFileURL(path.join(TWIN, 'integration/world/js/itm.js')).href}'`)
    .replace(/from '\.\/frustum\.js'/g, `from '${pathToFileURL(path.join(TWIN, 'lab/cloud/frustum.js')).href}'`);
  const visW = (await import('data:text/javascript;base64,' + Buffer.from(visRaw).toString('base64'))).default;
  try {
    const rv = await visW.fetch(new Request('https://v/status'), {});
    if (rv.status !== 503) fails.push('vision:missing env.KV status=' + rv.status + ' (expected 503)');
  } catch (e) { fails.push('vision:missing env.KV threw: ' + e.message); }
  const mockKV = {
    async list() { return { keys: [{ name: 't:1', metadata: { s: 'toString' } }], list_complete: true }; },
    async get(k) { if (k === 'img:ok') return Buffer.from([0xff, 0xd8, 0xff]).toString('base64'); return null; },
  };
  try {
    const rv2 = await visW.fetch(new Request('https://v/status'), { KV: mockKV });
    const j2 = await rv2.json();
    if (j2.counts && j2.counts.toString !== 1) fails.push('vision:/status prototype lookup poisoned counts.toString=' + JSON.stringify(j2.counts.toString));
    const rvImg = await visW.fetch(new Request('https://v/img?id=ok'), { KV: mockKV });
    if (rvImg.headers.get('x-content-type-options') !== 'nosniff') fails.push('vision:/img missing nosniff header');
  } catch (e) { fails.push('vision:/status or /img threw: ' + e.message); }

  // 6. lab/tests/accounts.test.mjs & accounts-server.mjs broken import check
  const atSrc = fs.readFileSync(path.join(TWIN, 'lab/tests/accounts.test.mjs'), 'utf8');
  if (/from ['"]\.\/worker\.mjs['"]/.test(atSrc)) fails.push('lab/tests/accounts.test.mjs still imports missing ./worker.mjs');
  const asSrc = fs.readFileSync(path.join(TWIN, 'lab/tests/accounts-server.mjs'), 'utf8');
  if (/from ['"]\.\/worker\.mjs['"]/.test(asSrc)) fails.push('lab/tests/accounts-server.mjs still imports missing ./worker.mjs');

  return { fails };
}

async function runLiveBrowser() {
  const { server, port } = await startStaticServer(TWIN);
  const browser = await chromium.launch({
    headless: true, executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const live = { world: {} };
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        errs.push(m.text().slice(0, 180));
      }
    });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForTimeout(1000);
    const probe = await page.evaluate(() => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : 0, floraNullOk: false, floraProtoOk: false, floraLampNullOk: false, gpsOk: false, simOk: false };
      if (window.ESHFlora) {
        try {
          const rNull = ESHFlora.speciesModel(null);
          out.floraNullOk = (rNull === null);
        } catch (_) { out.floraNullOk = false; }
        try {
          const rProto = ESHFlora.speciesModel({ code: 'toString', arch: 'round_dense', h: [5, 7], crown: [3, 5] });
          out.floraProtoOk = !!(rProto && rProto.geo && Number.isFinite(rProto.H));
        } catch (_) { out.floraProtoOk = false; }
        try {
          const w = YZW.world;
          const prevL = w.providers && w.providers.lamps;
          const fakeW = { camera: w.camera, renderer: { info: { render: { frame: -9999 } } }, sun: { elevation: -10 }, weather: w.weather, quality: { tier: 'toString' }, providers: { lamps: [null, { x: NaN, z: NaN }] } };
          ESHFlora.update(fakeW);
          out.floraLampNullOk = true;
          if (w.providers) w.providers.lamps = prevL;
        } catch (_) { out.floraLampNullOk = false; }
      }
      if (window.GPSLock) {
        try {
          const d = GPSLock.dist(null, { lat: 31.8, lon: 34.65 });
          const lb = GPSLock.label({ e: { acc: NaN, n: 1 } });
          out.gpsOk = Number.isFinite(d) && !/NaN/.test(lb);
        } catch (_) { out.gpsOk = false; }
      }
      if (window.SIM) {
        try {
          const sv = SIM.sunVector(null);
          const ad = SIM.airDensity(0, { temperature: -273.15, pressureMSL: 1013 });
          const mw = SIM.meanWind(NaN, 10, 0, false);
          out.simOk = !!(sv && Number.isFinite(sv.x) && Number.isFinite(ad.rho) && Number.isFinite(mw));
        } catch (_) { out.simOk = false; }
      }
      return out;
    });
    if (tag === 'after') {
      await page.screenshot({ path: path.join(SHOTS, 'dh41_world_after.jpg'), type: 'jpeg', quality: 60 });
    }
    live.world = { ...probe, errs };
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  return live;
}

(async () => {
  const f199 = await testF199();
  const f200 = await testF200();
  const f201 = testF201();
  const f202 = await testF202();
  const live = await runLiveBrowser();
  const findings = [
    ...f199.fails.map(x => 'F199: ' + x),
    ...f200.fails.map(x => 'F200: ' + x),
    ...f201.fails.map(x => 'F201: ' + x),
    ...f202.fails.map(x => 'F202: ' + x),
  ];
  if (live.world.faults > 0) findings.push('LIVE: world faults=' + live.world.faults);
  if (live.world.errs && live.world.errs.length) findings.push('LIVE: world errs=' + live.world.errs.join(' | '));
  if (!live.world.floraNullOk) findings.push('F200-LIVE: ESHFlora.speciesModel(null) failed');
  if (!live.world.floraProtoOk) findings.push('F200-LIVE: ESHFlora.speciesModel(code=toString) failed');
  if (!live.world.floraLampNullOk) findings.push('F200-LIVE: ESHFlora.update(null lamp / tier=toString) failed');
  if (!live.world.gpsOk) findings.push('F201-LIVE: GPSLock null/NaN guard failed');
  if (!live.world.simOk) findings.push('F201-LIVE: SIM null/NaN/-273.15C guard failed');

  const out = { tag, f199, f200, f201, f202, live, findings };
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R41_RESULTS.json'), JSON.stringify(out, null, 2));
  console.log(`=== DEEP HUNT R41 (${tag}) ===`);
  console.log('FINDINGS:', findings.length);
  console.log(JSON.stringify(out, null, 2));
  process.exit(tag === 'after' && findings.length > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
