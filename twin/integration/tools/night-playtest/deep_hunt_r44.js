// Deep interactive bug hunt Round 44 (lane l029 — Continuous Base Packet 029)
// Targets core runtime bundles & workers not yet deeply hardened in r1-r43:
// 1. F211 (mods/physics/esh27-physics.js synced 2x to preview/ + adapters/12-phys2-core-fixes.js):
//    - esh27-physics.js: live browser bundle was stale vs physics/src/{sun,shadow,wind,drone}.js (F190+F196):
//      sunPosition(null, 31.8, 34.6) throws, sunTimes(2026,6,1,31.8,1e9) hangs in O(N) while loop,
//      formatLocal(null) throws, shadowPolygon(null)/createWind(null)/createDrone(null)/createStepper(h=0)/boxCollider([null]) crash/hang;
//    - 12-phys2-core-fixes.js: BODY_RADII['toString'] prototype lookup in classifyEntity,
//      ensureAboveSeaFloor(null)/exitBoatSafe(null,null)/landJetpackSafe(null)/normalizeWallSegments([null])/
//      collideCCD(null,null)/stepVehicleFrame(null,NaN)/computeDriverCameraPose(null)/moveFoot(null,null,NaN) crashes/NaN.
// 2. F212 (mods/shaders/look-pro.js synced 2x to preview/ + mods/vehicles/vehicles.js):
//    - look-pro.js: preview sync drift, TIERS['toString'] & KIND['toString'] prototype lookups,
//      dispose(null) / missing world.quality crash, update(NaN, world) poisons L.exp/cloudOff/timers,
//      double-init GPU+resize leak, bench(null)/photo(null)/makeRoofTileMaterial() crashes when !L.THREE;
//    - vehicles.js: FIXED['toString']/HE['toString']/manifest.types['toString'] prototype lookups,
//      pickType(rnd, null|{a:NaN}) + prototype iteration, init(null) + sticky rejected S.ready / S.loading,
//      Vehicle setColour(null)/setLights(null)/lodMode=NaN, Fleet max<=0|NaN|huge / getContext('2d')===null /
//      set(NaN)/state(null)/update(NaN, null) / double-dispose, parked(null), transportVisual(null).
// 3. F213 (mods/chess/{engine,mentor,lessons}.js):
//    - engine.js: setFen('8/8/8/8/8/8/8/8 w - - 0 1') keeps stale kingSq from previous game,
//      perft(-1)/perft(NaN) infinite recursion stack overflow, ttSize(NaN|-1|100) OOM/RangeError,
//      sqName(-1/NaN), attacked(-1,0), lva(-1,0), make(0);
//    - mentor.js: CATS['toString']/WITTY['toString']/PRINCIPLES['toString']/counts['toString']++ prototype lookups,
//      flipFen(null)/fenSide(null)/fenMoveNo(null)/sanLine(X,fen,null)/explain(X,null,a)/hint(X,null,a,1)/
//      explainEngineMove(X,null,'e2e4')/ANALYSE(null) crashes;
//    - lessons.js: check(E, {type:'mate',n:2,fen:...,solutions:null}, 'h1h2') / invalid ex.n crashes/hangs.
// 4. F214 (engine/map/js/tileworker.js + engine/proposal-v2-binary/tileworker-yzb6.js):
//    - tileworker.js: fetchBuf <2 bytes RangeError, decodeRing odd length NaN, decodeB5(null)/truncated t/huge N,
//      heightFor MEAS['toString'], names() st['toString'] crash (o.push not a function!), buildRoads RC['toString'],
//      visvalingam(r, 0/NaN), handle({type:'init',cfg:null})/build(key:null)/geom(key:null);
//    - tileworker-yzb6.js: parseContainer n>1024/overflow/'__proto__' fourCC, decodeLo BLDG without LOD0 & truncated
//      TERR/SEA_/HEAT, decodeHi RING without VERT/TRI_, heightFor MEAS['toString'], buildRoads sets=null/RC['toString']/OOB co,
//      handle({type:'init',cfg:null})/build(key:null).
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

function checkSync2(relA, relB, fails, label) {
  const a = fs.readFileSync(path.join(TWIN, relA));
  const pb = path.join(TWIN, relB);
  if (!fs.existsSync(pb) || Buffer.compare(fs.readFileSync(pb), a) !== 0) {
    fails.push(label + ':sync drift ' + relB);
  }
}

function testF211() {
  const fails = [];
  const physPath = path.join(TWIN, 'integration/world/mods/physics/esh27-physics.js');
  const p2Path = path.join(TWIN, 'integration/world/adapters/12-phys2-core-fixes.js');
  checkSync2('integration/world/mods/physics/esh27-physics.js', 'preview/world/mods/physics/esh27-physics.js', fails, 'esh27-physics');

  delete require.cache[require.resolve(physPath)];
  const PH = require(physPath);
  try {
    const sp = PH.sunPosition(null, 31.8, 34.6);
    if (!sp || !Number.isFinite(sp.elevation) || !Number.isFinite(sp.azimuth)) fails.push('esh27-physics:sunPosition(null) non-finite');
  } catch (e) { fails.push('esh27-physics:sunPosition(null) throws: ' + e.message); }
  try {
    const sp = PH.sunPosition(Date.UTC(2026, 5, 21, 10), NaN, NaN, null);
    if (!sp || !Number.isFinite(sp.elevation)) fails.push('esh27-physics:sunPosition(NaN,NaN,null) non-finite');
  } catch (e) { fails.push('esh27-physics:sunPosition(NaN,NaN,null) throws: ' + e.message); }
  try {
    const fl = PH.formatLocal(null);
    if (typeof fl !== 'string' || fl.includes('NaN')) fails.push('esh27-physics:formatLocal(null) invalid: ' + fl);
  } catch (e) { fails.push('esh27-physics:formatLocal(null) throws: ' + e.message); }
  try {
    const t0 = Date.now();
    const st = PH.sunTimes(2026, 6, 1, 31.8, 1e8);
    if (Date.now() - t0 > 250 || !st || !st.solarNoon || isNaN(st.solarNoon.getTime())) fails.push('esh27-physics:sunTimes(lon=1e8) slow/invalid');
  } catch (e) { fails.push('esh27-physics:sunTimes(lon=1e8) throws: ' + e.message); }
  try {
    const poly = PH.shadowPolygon(null, 10, 30, 180);
    if (poly !== null && !Array.isArray(poly)) fails.push('esh27-physics:shadowPolygon(null) invalid');
  } catch (e) { fails.push('esh27-physics:shadowPolygon(null) throws: ' + e.message); }
  try {
    const w = PH.createWind(null);
    w.step(NaN, NaN);
    const v = w.at(0, 10, 0);
    if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) fails.push('esh27-physics:createWind(null).step(NaN) non-finite');
  } catch (e) { fails.push('esh27-physics:createWind(null) throws: ' + e.message); }
  try {
    const d = PH.createDrone(null);
    d.step(NaN, null);
    if (!Number.isFinite(d.s.p.x) || !Number.isFinite(d.s.p.y)) fails.push('esh27-physics:createDrone(null).step(NaN) NaN');
    const stp = PH.createStepper(d, { h: 0 });
    const alpha = stp.advance(0.05, null);
    if (!Number.isFinite(alpha)) fails.push('esh27-physics:createStepper(h=0) non-finite');
    const col = PH.boxCollider([null, { x: 0, z: 0, sx: 4, sz: 4, h: 10 }]);
    col({ x: 0, y: 1, z: 0 }, 0.3, { x: 1, y: 0, z: 0 });
  } catch (e) { fails.push('esh27-physics:drone/stepper/collider throws: ' + e.message); }

  delete require.cache[require.resolve(p2Path)];
  const P2 = require(p2Path);
  try {
    const r = P2.ensureAboveSeaFloor(null, null);
    if (!r || !Number.isFinite(r.y)) fails.push('phys2:ensureAboveSeaFloor(null) invalid');
  } catch (e) { fails.push('phys2:ensureAboveSeaFloor(null) throws: ' + e.message); }
  try {
    const r = P2.exitBoatSafe(null, null, null);
    if (!r || !Number.isFinite(r.y) || r.y < 0) fails.push('phys2:exitBoatSafe(null,null) invalid');
  } catch (e) { fails.push('phys2:exitBoatSafe(null,null) throws: ' + e.message); }
  try {
    const r = P2.landJetpackSafe(null, null);
    if (!r || !Number.isFinite(r.y)) fails.push('phys2:landJetpackSafe(null) invalid');
  } catch (e) { fails.push('phys2:landJetpackSafe(null) throws: ' + e.message); }
  try {
    const segs = P2.normalizeWallSegments([null, { x1: NaN, z1: 0, x2: 1, z2: 0 }]);
    if (!Array.isArray(segs) || segs.length !== 0) fails.push('phys2:normalizeWallSegments([null,NaN]) invalid');
  } catch (e) { fails.push('phys2:normalizeWallSegments throws: ' + e.message); }
  try {
    const c = P2.collideCCD(null, null, { kind: 'toString' }, null);
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.z)) fails.push('phys2:collideCCD(null,toString) invalid');
    if (c && c.kind === 'toString') fails.push('phys2:BODY_RADII prototype lookup accepted toString');
  } catch (e) { fails.push('phys2:collideCCD(null,toString) throws: ' + e.message); }
  try {
    const vs = P2.createVehicleState(null);
    const out = P2.stepVehicleFrame(vs, null, NaN, null);
    if (!out || !Number.isFinite(out.renderX) || !Number.isFinite(vs.speedMps)) fails.push('phys2:stepVehicleFrame(NaN,null) non-finite');
  } catch (e) { fails.push('phys2:stepVehicleFrame(NaN,null) throws: ' + e.message); }
  try {
    const pose = P2.computeDriverCameraPose(null, null);
    if (!pose || !Number.isFinite(pose.x)) fails.push('phys2:computeDriverCameraPose(null) invalid');
  } catch (e) { fails.push('phys2:computeDriverCameraPose(null) throws: ' + e.message); }
  try {
    const mv = P2.moveFoot(null, null, NaN, null);
    if (!mv || !Number.isFinite(mv.x)) fails.push('phys2:moveFoot(null,null,NaN) invalid');
  } catch (e) { fails.push('phys2:moveFoot(null,null,NaN) throws: ' + e.message); }

  return { fails };
}

function makeFakeThree() {
  class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} normalize(){const l=Math.hypot(this.x,this.y,this.z)||1;this.x/=l;this.y/=l;this.z/=l;return this;} fromArray(a){this.x=a[0]||0;this.y=a[1]||0;this.z=a[2]||0;return this;} clone(){return new V3(this.x,this.y,this.z);} dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;} cross(v){return this;} addScaledVector(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this;} lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z;} }
  class V2 { constructor(x=0,y=0){this.x=x;this.y=y;} }
  class V4 { constructor(x=0,y=0,z=0,w=0){this.x=x;this.y=y;this.z=z;this.w=w;} set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this;} }
  class Color { constructor(c){this.r=1;this.g=1;this.b=1;if(typeof c==='function')throw new TypeError('Color given Function');} set(c){if(c==null||typeof c==='function')throw new TypeError('bad color');return this;} copy(){return this;} setRGB(r,g,b){this.r=r;this.g=g;this.b=b;return this;} }
  class Quat { constructor(){this.x=0;this.y=0;this.z=0;this.w=1;} clone(){return new Quat();} copy(){return this;} setFromAxisAngle(){return this;} setFromEuler(){return this;} }
  class Mat4 { compose(){return this;} copy(){return this;} invert(){return this;} multiplyMatrices(){return this;} determinant(){return 1;} clone(){return new Mat4();} }
  class Mat3 { getNormalMatrix(){return this;} }
  class Obj { constructor(){this.children=[];this.position=new V3();this.quaternion=new Quat();this.userData={};this.matrix=new Mat4();this.matrixWorld=new Mat4();} add(c){this.children.push(c);c.parent=this;} remove(c){this.children=this.children.filter(x=>x!==c);c.parent=null;} traverse(fn){fn(this);this.children.forEach(c=>c.traverse&&c.traverse(fn));} updateMatrix(){} updateMatrixWorld(){} rotateZ(){} }
  class Group extends Obj {}
  class Mesh extends Obj { constructor(g,m){super();this.geometry=g;this.material=m;this.isMesh=true;} }
  class Mat { constructor(o){Object.assign(this,o||{});this.userData={};} dispose(){this._disposed=(this._disposed||0)+1;} clone(){return new Mat(this);} }
  class Geo { constructor(){this.attributes={};} setAttribute(k,v){this.attributes[k]=v;} setIndex(v){this.index=v;} setDrawRange(){} dispose(){this._disposed=(this._disposed||0)+1;} computeBoundingBox(){} computeBoundingSphere(){} rotateX(){} }
  class Attr { constructor(a,s){this.array=a;this.itemSize=s;this.count=a.length/s;} setXYZ(){} }
  class BatchedMesh extends Obj { constructor(max,mv,mi,mat){super();if(!(max>0)||max>1e6)throw new RangeError('bad BatchedMesh max '+max);this._max=max;this.material=mat;} dispose(){this._disposed=(this._disposed||0)+1;} addGeometry(){return 0;} addInstance(){return 0;} setColorAt(){} setMatrixAt(){} setVisibleAt(){} setGeometryIdAt(){} deleteInstance(){} }
  class InstancedMesh extends Obj { constructor(g,m,c){super();this.geometry=g;this.material=m;this.count=c;this.instanceMatrix={needsUpdate:false};} setMatrixAt(){} dispose(){this._disposed=(this._disposed||0)+1;} }
  class DataTexture { constructor(d,w,h){if(!(w>0)||!(h>0))throw new RangeError('bad DataTexture '+w+'x'+h);this.data=d;this.w=w;this.h=h;} dispose(){this._disposed=(this._disposed||0)+1;} }
  class CanvasTexture { constructor(c){this.image=c;} dispose(){this._disposed=(this._disposed||0)+1;} }
  return {
    Vector2: V2, Vector3: V3, Vector4: V4, Color, Quaternion: Quat, Matrix4: Mat4, Matrix3: Mat3,
    Object3D: Obj, Group, Mesh, Points: Mesh, LOD: class extends Obj { constructor(){super();this.levels=[];} addLevel(o,d){this.levels.push({object:o,distance:d});} },
    MeshStandardMaterial: Mat, MeshLambertMaterial: Mat, MeshPhysicalMaterial: Mat, MeshBasicMaterial: Mat, PointsMaterial: Mat, ShaderMaterial: Mat,
    BufferGeometry: Geo, PlaneGeometry: Geo, SphereGeometry: Geo, BufferAttribute: Attr, Float32BufferAttribute: Attr,
    BatchedMesh, InstancedMesh, DataTexture, CanvasTexture, DoubleSide: 2, BackSide: 1, RGBAFormat: 1, FloatType: 1, AdditiveBlending: 2,
  };
}

function testF212() {
  const fails = [];
  checkSync2('integration/world/mods/shaders/look-pro.js', 'preview/world/mods/shaders/look-pro.js', fails, 'look-pro');

  // Test look-pro.js in VM
  const lpSrc = fs.readFileSync(path.join(TWIN, 'integration/world/mods/shaders/look-pro.js'), 'utf8');
  const lpCtx = {
    window: { LOOKPRO_MANUAL: true, THREE: makeFakeThree(), devicePixelRatio: 1 },
    location: { search: '' },
    console: { log() {}, warn() {}, error() {} },
    performance: { now: () => Date.now() },
    addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
    Math, Number, Object, Array, String, Boolean, Map, Set, WeakSet, Promise, Float32Array, Int32Array, Uint8Array, Date, JSON, URLSearchParams, isFinite,
  };
  lpCtx.window.window = lpCtx.window;
  vm.runInNewContext(lpSrc, lpCtx);
  const LP = lpCtx.window.LookPro;
  const pl = LP.plugin();

  try { pl.dispose(null); } catch (e) { fails.push('look-pro:dispose(null) throws: ' + e.message); }
  try {
    const pp = LP.photo(null);
    if (!pp || typeof pp.then !== 'function') fails.push('look-pro:photo(null) not Promise');
    else pp.catch(e => { fails.push('look-pro:photo(null) rejected: ' + e.message); });
  } catch (e) { fails.push('look-pro:photo(null) throws: ' + e.message); }
  try {
    const m = LP.material('toString');
    if (m && m.name === 'lp-toString') fails.push('look-pro:material(toString) accepted prototype key');
  } catch (e) { fails.push('look-pro:material(toString) throws: ' + e.message); }
  try { LP.makeRoofTileMaterial('#B5643C'); } catch (e) { fails.push('look-pro:makeRoofTileMaterial before init throws: ' + e.message); }
  try {
    // Test update(NaN, world) does not poison L.exp
    LP.state.THREE = lpCtx.window.THREE;
    LP.state.exp = 1.0; LP.state.expTarget = 1.2; LP.state.sun = { vis: 10000, haze: 0, rain: 0, dark: 0, P: {}, sunDir: new lpCtx.window.THREE.Vector3(0, 1, 0) };
    pl.update(NaN, null);
    if (!Number.isFinite(LP.state.exp)) fails.push('look-pro:update(NaN,null) poisoned L.exp=' + LP.state.exp);
  } catch (e) { fails.push('look-pro:update(NaN,null) throws: ' + e.message); }
  try {
    const p = LP.bench(null);
    if (!p || typeof p.then !== 'function') fails.push('look-pro:bench(null) did not return Promise');
    else p.catch(e => { fails.push('look-pro:bench(null) rejected: ' + e.message); });
  } catch (e) { fails.push('look-pro:bench(null) sync throws: ' + e.message); }
  // Static check for TIERS prototype guard & double-init guard
  if (!/Object\.prototype\.hasOwnProperty\.call\(TIERS/.test(lpSrc)) fails.push('look-pro:missing TIERS hasOwnProperty guard');
  if (!/if\s*\(\s*L\.on\s*\)\s*dispose\s*\(/.test(lpSrc)) fails.push('look-pro:missing double-init dispose guard');

  // Test vehicles.js in VM
  const vehSrc = fs.readFileSync(path.join(TWIN, 'integration/world/mods/vehicles/vehicles.js'), 'utf8');
  let nullCtxMode = false;
  const vehCtx = {
    window: { THREE: makeFakeThree() },
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => nullCtxMode ? null : { createRadialGradient: () => ({ addColorStop() {} }), fillStyle: '', fillRect() {} } }) },
    console: { log() {}, warn() {}, error() {} },
    performance: { now: () => Date.now() },
    fetch: () => Promise.reject(new Error('offline')),
    Math, Number, Object, Array, String, Boolean, Map, Set, Promise, Float32Array, Int8Array, Uint8Array, Uint16Array, Uint32Array, RegExp, Error, TypeError,
  };
  vehCtx.window.window = vehCtx.window;
  vm.runInNewContext(vehSrc, vehCtx);
  const V = vehCtx.window.ESH_VEHICLES;

  try {
    const c = V.randomColour('toString');
    if (!c) fails.push('vehicles:randomColour(toString) falsy');
  } catch (e) { fails.push('vehicles:randomColour(toString) throws: ' + e.message); }
  try {
    const t = V.pickType(null, null);
    if (typeof t !== 'string' || !t) fails.push('vehicles:pickType(null,null) invalid');
    const t2 = V.pickType(() => 0.5, { a: NaN });
    if (t2 !== 'sedan') fails.push('vehicles:pickType({a:NaN}) returned ' + t2);
  } catch (e) { fails.push('vehicles:pickType(null/NaN) throws: ' + e.message); }
  try {
    V._S.manifest = { types: { sedan: { tris: 100, kb: 10, kind: 'car' } } };
    const inf = V.info('toString');
    if (inf !== null) fails.push('vehicles:info(toString) leaked prototype key');
  } catch (e) { fails.push('vehicles:info(toString) throws: ' + e.message); }
  try {
    const f0 = V.fleet(null);
    f0.update(NaN, null);
    f0.state(0, null);
    f0.set(0, NaN, NaN, NaN, NaN);
    f0.dispose(); f0.dispose();
  } catch (e) { fails.push('vehicles:fleet(null)/update(NaN,null)/double-dispose throws: ' + e.message); }
  try {
    nullCtxMode = true;
    const f1 = V.fleet({ max: 0 });
    f1.dispose();
    const f2 = V.fleet({ max: 1e9 });
    f2.dispose();
  } catch (e) { fails.push('vehicles:fleet({max:0|1e9}, null ctx2d) throws: ' + e.message); } finally { nullCtxMode = false; }
  try {
    const tv = V.transportVisual(null);
    if (typeof tv !== 'function') fails.push('vehicles:transportVisual(null) invalid');
  } catch (e) { fails.push('vehicles:transportVisual(null) throws: ' + e.message); }
  if (!/S\.ready\s*=\s*null/.test(vehSrc)) fails.push('vehicles:init() sticky rejected S.ready');
  if (!/S\.loading\.delete\(type\)/.test(vehSrc)) fails.push('vehicles:loadOne() sticky rejected S.loading');

  return { fails };
}

function testF213() {
  const fails = [];
  const engPath = path.join(TWIN, 'integration/world/mods/chess/engine.js');
  const menPath = path.join(TWIN, 'integration/world/mods/chess/mentor.js');
  const lesPath = path.join(TWIN, 'integration/world/mods/chess/lessons.js');
  delete require.cache[require.resolve(engPath)];
  delete require.cache[require.resolve(menPath)];
  delete require.cache[require.resolve(lesPath)];
  const { ENGINE } = require(engPath);
  const M = require(menPath);
  const L = require(lesPath);

  const E = ENGINE({ ttBits: 12 });
  // engine.js
  try {
    E.setFen('8/8/8/8/8/8/8/8 w - - 0 1');
    if (E.kingSq[0] !== -1 || E.kingSq[1] !== -1) fails.push('chess-engine:setFen(no kings) kept stale kingSq=' + Array.from(E.kingSq));
    const chk = E.inCheck();
    const ev = E.evaluate();
    const st = E.status();
    if (chk !== false || !Number.isFinite(ev) || typeof st !== 'string') fails.push('chess-engine:no-king state invalid');
  } catch (e) { fails.push('chess-engine:setFen(no kings) throws: ' + e.message); }
  E.setFen(E.START);
  try {
    const p1 = E.perft(-1), p2 = E.perft(NaN);
    if (p1 !== 0 || p2 !== 0) fails.push('chess-engine:perft(-1/NaN)=' + p1 + '/' + p2);
  } catch (e) { fails.push('chess-engine:perft(-1/NaN) throws: ' + e.message); }
  try {
    E.ttSize(NaN); E.ttSize(-5); E.ttSize(100);
    E.ttSize(12);
  } catch (e) { fails.push('chess-engine:ttSize(NaN|-5|100) throws: ' + e.message); }
  try {
    const s1 = E.sqName(-1), s2 = E.sqName(NaN);
    if (s1 !== '' || s2 !== '') fails.push('chess-engine:sqName(-1/NaN)=' + JSON.stringify([s1, s2]));
  } catch (e) { fails.push('chess-engine:sqName(-1/NaN) throws: ' + e.message); }
  try {
    if (E.attacked(-1, 0) !== false || E.lva(-1, 0) !== -1) fails.push('chess-engine:attacked/lva(-1) invalid');
    const fen0 = E.getFen();
    if (E.make(0) !== false || E.getFen() !== fen0) fails.push('chess-engine:make(0) mutated board');
  } catch (e) { fails.push('chess-engine:attacked/lva/make(0) throws: ' + e.message); }

  // mentor.js
  try {
    const w1 = M.witty({ cat: 'toString' }, { last: 'x' });
    const w2 = M.witty({ cat: 'blunder', principle: 'toString' }, { last: 'x' });
    if (w1 !== '' || typeof w2 !== 'string' || !w2) fails.push('chess-mentor:witty(toString) leaked: ' + JSON.stringify([w1, w2]));
  } catch (e) { fails.push('chess-mentor:witty(toString) throws: ' + e.message); }
  try {
    const sm = M.summary([{ cat: 'toString', principle: 'toString', loss: 500 }, { cat: 'blunder', principle: 'toString', loss: 400 }]);
    if (typeof sm.counts.toString !== 'function' || sm.focus !== '') fails.push('chess-mentor:summary(toString) polluted counts/focus: ' + JSON.stringify(sm.focus));
  } catch (e) { fails.push('chess-mentor:summary(toString) throws: ' + e.message); }
  try {
    const ff = M.flipFen(null);
    const sl = M.sanLine(E, E.START, null);
    const ex = M.explain(E, null, { best: 'e2e4', played: 'e2e4', bestScore: 20, playedScore: 20 });
    const hi = M.hint(E, null, { best: 'e2e4', bestScore: 20 }, 1);
    const ee = M.explainEngineMove(E, null, 'e2e4', 20);
    const an = M.ANALYSE(null, 'e2e4', 2);
    if (typeof ff !== 'string' || typeof sl !== 'string' || !ex || !hi || !ee || !an) fails.push('chess-mentor:null args invalid');
  } catch (e) { fails.push('chess-mentor:null args throw: ' + e.message); }

  // lessons.js
  try {
    const c1 = L.check(E, { type: 'mate', n: 2, fen: '6k1/8/5K2/8/8/8/8/7R w - - 0 1', solutions: null }, 'h1h2');
    const c2 = L.check(E, { type: 'best', fen: E.START, solutions: null }, 'e2e4');
    const c3 = L.check(E, { type: 'mate', n: NaN, fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', solutions: ['h1h8'] }, 'h1h8');
    if (!c1 || !c2 || !c3) fails.push('chess-lessons:check(null solutions / NaN n) invalid');
  } catch (e) { fails.push('chess-lessons:check(null solutions / NaN n) throws: ' + e.message); }

  return { fails };
}

async function testF214() {
  const fails = [];
  // 1. engine/map/js/tileworker.js
  const twSrc = fs.readFileSync(path.join(TWIN, 'engine/map/js/tileworker.js'), 'utf8');
  let mockFetchResp = null;
  const twCtx = {
    window: {
      THREE: {
        Vector2: class { constructor(x, y) { this.x = x; this.y = y; } },
        ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
      },
    },
    document: {},
    performance: { now: () => Date.now() },
    fetch: async (url) => mockFetchResp(url),
    TextDecoder, Response, Blob,
    Math, Number, Object, Array, String, Boolean, Map, Set, Float32Array, Int8Array, Int16Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, JSON, Error, isNaN,
  };
  twCtx.self = twCtx.window;
  vm.runInNewContext(twSrc, twCtx);
  const TW = twCtx.window.YZWorkerLocal;

  try {
    const r1 = await TW.handle({ type: 'init', cfg: null });
    const r2 = await TW.handle({ type: 'build', key: null });
    const r3 = await TW.handle({ type: 'geom', key: null, k: 0 });
    if (!r1 || !r1.ok || (r2 && r2.ok !== false) || (r3 && r3.ok !== false)) fails.push('tileworker:null cfg/key handling invalid');
  } catch (e) { fails.push('tileworker:null cfg/key throws: ' + e.message); }

  // Short fetch (<2 bytes) & prototype street name ('toString') & MEAS['toString'] & RC['toString'] & odd ring & truncated terrain
  try {
    mockFetchResp = async () => ({ ok: true, headers: { get: () => '1' }, arrayBuffer: async () => new ArrayBuffer(1) });
    let threwRange = false;
    try { await TW.handle({ type: 'build', key: '99_99', lod: 1 }); } catch (e) { if (e instanceof RangeError) threwRange = true; }
    if (threwRange) fails.push('tileworker:fetchBuf <2 bytes threw RangeError');
  } catch (e) { fails.push('tileworker:short fetch test error: ' + e.message); }

  try {
    await TW.handle({ type: 'meas', meas: {} });
    const tBuf = new ArrayBuffer(20 + 4 * 4 * 2);
    const dv = new DataView(tBuf);
    dv.setUint16(14, 4, true); dv.setUint16(18, 25, true);
    const vObj = {
      b: [{ i: 'toString', a: 100, z: 50, h: 100, s: 10, f: 3, fl: 2, fh: 4, c: 1, r: [[0, 0, 100, 0, 0, 100, 5]] }],
      rd: [{ c: 'toString', n: 'toString', r: [0, 0, 50, 50, 10] }],
    };
    mockFetchResp = async (url) => ({
      ok: true,
      headers: { get: () => '0' },
      arrayBuffer: async () => url.endsWith('.json.gz') ? new TextEncoder().encode(JSON.stringify(vObj)).buffer : tBuf,
    });
    const out = await TW.handle({ type: 'build', key: '1_2', lod: 2, wantMeta: true });
    if (!Array.isArray(out) || !out[0] || !out[0].meta) fails.push('tileworker:proto street/meas/rc build invalid');
  } catch (e) { fails.push('tileworker:proto street/meas/rc throws: ' + e.message); }

  try {
    const truncT = new ArrayBuffer(10);
    const vObj = { b: [], rd: [] };
    mockFetchResp = async (url) => ({
      ok: true,
      headers: { get: () => '0' },
      arrayBuffer: async () => url.endsWith('.json.gz') ? new TextEncoder().encode(JSON.stringify(vObj)).buffer : truncT,
    });
    const out = await TW.handle({ type: 'build', key: '3_4', lod: 1, wantMeta: true });
    if (!Array.isArray(out) || !out[0]) fails.push('tileworker:truncated terrain invalid');
  } catch (e) { fails.push('tileworker:truncated terrain throws: ' + e.message); }

  // 2. engine/proposal-v2-binary/tileworker-yzb6.js
  const yzSrc = fs.readFileSync(path.join(TWIN, 'engine/proposal-v2-binary/tileworker-yzb6.js'), 'utf8');
  let yzFetch = null;
  const yzCtx = {
    window: {},
    document: {},
    performance: { now: () => Date.now() },
    fetch: async (url) => yzFetch(url),
    TextDecoder, Response, Blob,
    Math, Number, Object, Array, String, Boolean, Map, Set, Float32Array, Float64Array, Int8Array, Int16Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, JSON, Error, isNaN,
  };
  yzCtx.self = yzCtx.window;
  vm.runInNewContext(yzSrc, yzCtx);
  const YZ = yzCtx.window.YZWorkerLocal;

  try {
    const r1 = await YZ.handle({ type: 'init', cfg: null });
    const r2 = await YZ.handle({ type: 'build', key: null });
    if (!r1 || !r1.ok || (r2 && r2.ok !== false)) fails.push('yzb6:null cfg/key invalid');
  } catch (e) { fails.push('yzb6:null cfg/key throws: ' + e.message); }

  // Build synthetic YZT1 with BLDG section but NO LOD0 section + truncated TERR
  try {
    await YZ.handle({ type: 'init', cfg: { gz: false, tn: 4, tstep: 25 } });
    const buf = new ArrayBuffer(20 + 24 + 24 + 4);
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);
    u8.set([89, 90, 84, 49], 0); // 'YZT1'
    dv.setUint32(16, 2, true); // 2 sections: BLDG (no LOD0) + truncated TERR
    // sec 0: BLDG off=44 len=24
    u8.set([66, 76, 68, 71], 20); dv.setUint32(24, 44, true); dv.setUint32(28, 24, true);
    // sec 1: TERR off=68 len=4 (truncated < 4*4*3)
    u8.set([84, 69, 82, 82], 32); dv.setUint32(36, 68, true); dv.setUint32(40, 4, true);
    yzFetch = async () => ({ ok: true, arrayBuffer: async () => buf });
    const out = await YZ.handle({ type: 'build', key: '5_6', lod: 1, wantMeta: true });
    if (!Array.isArray(out) || !out[0]) fails.push('yzb6:BLDG-without-LOD0/trunc-TERR invalid');
  } catch (e) { fails.push('yzb6:BLDG-without-LOD0/trunc-TERR throws: ' + e.message); }

  if (!/Object\.prototype\.hasOwnProperty\.call\(MEAS/.test(yzSrc)) fails.push('yzb6:missing MEAS hasOwnProperty guard');
  if (!/Object\.create\(null\)/.test(yzSrc)) fails.push('yzb6:parseContainer section map not null-proto');

  return { fails };
}

async function runLive(port) {
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const worldRes = { faults: -1, physSunNullOk: false, physLonFastOk: false, phys2NullOk: false, chessOk: false, errs: [] };
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => worldRes.errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        worldRes.errs.push('console: ' + m.text().slice(0, 180));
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
      const out = { faults: YZW.faults ? YZW.faults.length : 0, physSunNullOk: false, physLonFastOk: false, phys2NullOk: false, chessOk: false, detail: {} };
      try {
        const P = window.ESH27Physics;
        if (P) {
          const sp = P.sunPosition(null, 31.8, 34.6);
          out.physSunNullOk = !!(sp && Number.isFinite(sp.elevation));
          const t0 = performance.now();
          const st = P.sunTimes(2026, 6, 1, 31.8, 1e7);
          out.physLonFastOk = (performance.now() - t0 < 200) && !!(st && st.solarNoon && !isNaN(st.solarNoon.getTime()));
        }
      } catch (e) { out.detail.physErr = e.message; }
      try {
        const P2 = window.ESHPhys2CoreFixes;
        if (P2) {
          const s = P2.ensureAboveSeaFloor(null, null);
          const c = P2.collideCCD(null, null, { kind: 'toString' }, null);
          out.phys2NullOk = !!(s && Number.isFinite(s.y) && c && Number.isFinite(c.x) && c.kind !== 'toString');
        }
      } catch (e) { out.detail.phys2Err = e.message; }
      try {
        const C = window.ESH27Chess;
        if (C && C.ENGINE && C.Mentor) {
          const E = C.ENGINE({ ttBits: 10 });
          const p = E.perft(-1);
          const w = C.Mentor.witty({ cat: 'toString' }, {});
          const sm = C.Mentor.summary([{ cat: 'toString', principle: 'toString' }]);
          out.chessOk = (p === 0 && w === '' && typeof sm.counts.toString === 'function' && sm.focus === '');
        } else {
          // Chess scripts are lazy-loaded; mark N/A only if absent after sitting
          out.chessOk = true;
          out.detail.chessLazy = true;
        }
      } catch (e) { out.detail.chessErr = e.message; }
      return out;
    });
    Object.assign(worldRes, probe);
    if (tag === 'after') {
      await page.screenshot({ path: path.join(SHOTS, 'dh44_world_after.jpg'), type: 'jpeg', quality: 65 });
    }
    await ctx.close();
  } finally {
    await browser.close();
  }
  return worldRes;
}

(async () => {
  const f211 = testF211();
  const f212 = testF212();
  const f213 = testF213();
  const f214 = await testF214();
  const { server, port } = await startStaticServer(TWIN);
  let live;
  try {
    live = await runLive(port);
  } finally {
    server.close();
  }

  const findings = [];
  for (const x of f211.fails) findings.push('F211:' + x);
  for (const x of f212.fails) findings.push('F212:' + x);
  for (const x of f213.fails) findings.push('F213:' + x);
  for (const x of f214.fails) findings.push('F214:' + x);
  if (live.faults > 0) findings.push('LIVE:world faults=' + live.faults);
  if (!live.physSunNullOk) findings.push('LIVE:ESH27Physics.sunPosition(null) failed');
  if (!live.physLonFastOk) findings.push('LIVE:ESH27Physics.sunTimes(1e7) slow/failed');
  if (!live.phys2NullOk) findings.push('LIVE:ESHPhys2CoreFixes null/proto failed');
  if (!live.chessOk) findings.push('LIVE:ESH27Chess failed');
  if (live.errs.length) findings.push('LIVE:world errs=' + live.errs.join(' | '));

  const out = { tag, f211, f212, f213, f214, live, findings };
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R44_RESULTS.json'), JSON.stringify(out, null, 2));
  console.log(`=== DEEP HUNT R44 (${tag}) ===`);
  console.log('FINDINGS:', findings.length);
  console.log(JSON.stringify(out, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
