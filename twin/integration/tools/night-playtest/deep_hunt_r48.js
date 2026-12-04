#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt Round 48 (--before / --after):
 *   F227: integration/world/js/world.js (core terrain/buildings/streaming/spatial engine)
 *   F228: npc/js/{life,npc}.js (+ synced copies in integration/world/mods/npc/js & preview/world/mods/npc/js)
 *   F229: integration/world/js/flora.js (synced 2x) + adapters/34-negev-desert-biome.js
 *   F230: adapters/50-life-lite.js + adapters/lab/{69-place-itm,84-haerez-bins,93-haerez-electric-cabinet,93-iriya-scan-cloud,98-haerez-water-meters}.js
 *   Live browser check on /integration/world/index.html (live W27, ESHFlora, NPCLife, ESHNegevBiome, YZTraffic)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../..'); // twin/
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R48_RESULTS.json');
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
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new Vec3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
    divide(v) { this.x /= (v.x || 1); this.y /= (v.y || 1); this.z /= (v.z || 1); return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    cross(v) { const ax = this.x, ay = this.y, az = this.z; this.x = ay * v.z - az * v.y; this.y = az * v.x - ax * v.z; this.z = ax * v.y - ay * v.x; return this; }
    negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
    applyQuaternion() { return this; }
    project() { return this; }
  }
  class Vec4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } }
  class Quat { setFromAxisAngle() { return this; } setFromEuler() { return this; } }
  class Euler { set() { return this; } }
  class Mat4 {
    constructor() { this.elements = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }
    compose() { return this; } makeScale() { return this; } makeTranslation() { return this; } makeRotationX() { return this; } multiply() { return this; } clone() { return new Mat4(); }
  }
  class Color {
    constructor(r = 1, g = 1, b = 1) { if (typeof r === 'string' || g === undefined) { this.r = 0.5; this.g = 0.5; this.b = 0.5; } else { this.r = r; this.g = g; this.b = b; } }
    setHex() { return this; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } setScalar(s) { this.r = this.g = this.b = s; return this; }
  }
  class Attr { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; this.needsUpdate = false; } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } setXY(i, x, y) { this.array[i * 2] = x; this.array[i * 2 + 1] = y; } setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; } }
  class Geo {
    constructor() { this.attributes = { position: new Attr(new Float32Array(9), 3), normal: new Attr(new Float32Array(9), 3), uv: new Attr(new Float32Array(6), 2) }; this.groups = []; this.disposed = false; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(idx) { this.index = idx; }
    addGroup(s, c, m) { this.groups.push({ start: s, count: c, materialIndex: m }); }
    translate() { return this; } rotateX() { return this; } rotateZ() { return this; } scale() { return this; }
    toNonIndexed() { return this; } computeVertexNormals() {}
    computeBoundingBox() {
      const p = this.attributes.position ? this.attributes.position.array : [];
      let minx = 0, miny = 0, minz = 0, maxx = 0, maxy = 0, maxz = 0;
      for (let i = 0; i < p.length; i += 3) {
        if (p[i] < minx) minx = p[i]; if (p[i] > maxx) maxx = p[i];
        if (p[i+1] < miny) miny = p[i+1]; if (p[i+1] > maxy) maxy = p[i+1];
        if (p[i+2] < minz) minz = p[i+2]; if (p[i+2] > maxz) maxz = p[i+2];
      }
      this.boundingBox = { min: new Vec3(minx, miny, minz), max: new Vec3(maxx, maxy, maxz) };
    }
    computeBoundingSphere() { this.boundingSphere = { center: new Vec3(), radius: 1 }; }
    setDrawRange() {}
    dispose() { this.disposed = true; }
  }
  class Mat { constructor(o) { Object.assign(this, o || {}); this.disposed = false; } dispose() { this.disposed = true; } }
  class Tex { constructor(c) { this.image = c; this.disposed = false; this.needsUpdate = false; } dispose() { this.disposed = true; } }
  class Obj {
    constructor() { this.children = []; this.position = new Vec3(); this.rotation = new Vec3(); this.userData = {}; this.visible = true; this.parent = null; }
    add(...a) { for (const c of a) { if (c) { c.parent = this; this.children.push(c); } } }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
    traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse && c.traverse(fn); }
  }
  class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); this.isMesh = true; } }
  class Points extends Obj { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); } }
  class InstancedMesh extends Mesh {
    constructor(g, m, c) { super(g, m); this.count = c || 0; this.isInstancedMesh = true; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.disposed = false; }
    setMatrixAt() {} getMatrixAt(i, m) { return m; } setColorAt() {} computeBoundingSphere() {} dispose() { this.disposed = true; }
  }
  return {
    Vector2: Vec2, Vector3: Vec3, Vector4: Vec4, Quaternion: Quat, Euler, Matrix4: Mat4, Color,
    BufferGeometry: Geo, BoxGeometry: Geo, CylinderGeometry: Geo, PlaneGeometry: Geo, CircleGeometry: Geo, IcosahedronGeometry: Geo, SphereGeometry: Geo,
    BufferAttribute: Attr, Float32BufferAttribute: Attr,
    MeshLambertMaterial: Mat, MeshStandardMaterial: Mat, MeshBasicMaterial: Mat, MeshPhongMaterial: Mat, MeshDepthMaterial: Mat, PointsMaterial: Mat,
    CanvasTexture: Tex, DataTexture: Tex, Group: Obj, Mesh, Points, InstancedMesh,
    SRGBColorSpace: 'srgb', NoColorSpace: '', RepeatWrapping: 1, ClampToEdgeWrapping: 2, LinearMipmapLinearFilter: 3, DoubleSide: 2, RGBADepthPacking: 1, AdditiveBlending: 2,
    ShapeUtils: { triangulateShape: () => [] },
    ShaderChunk: { lights_lambert_pars_fragment: 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', normal_fragment_begin: 'normal *= faceDirection;' },
  };
}

// =========================================================================
// GROUP 1 (F227): integration/world/js/world.js
// =========================================================================
(function testWorldJs() {
  const G = 'F227_world_js';
  const src = fs.readFileSync(path.join(WORLD, 'js/world.js'), 'utf8');
  const THREE = makeThreeMock();
  const win = {
    THREE,
    location: { search: '?nat=0', href: 'http://localhost/integration/world/index.html' },
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) },
    performance: { now: () => Date.now() },
    YZ_BOVR: {},
    TextDecoder, Uint8Array, Float32Array, Float64Array, Int16Array, DataView, Map, Set, Math, Object, Number, Array, Promise, Error, Response, Blob, console,
  };
  win.window = win;
  vm.runInNewContext(src, win, { filename: 'world.js' });
  const W = win.W27;

  // 1) W.near with huge/Infinity radius must NOT hang & NaN must return empty
  try {
    const t0 = Date.now();
    const ok = vm.runInNewContext('const rInf = W27.near(0, 0, Infinity); const rBig = W27.near(0, 0, 1e9); const rNaN = W27.near(NaN, NaN, 50); Array.isArray(rInf) && Array.isArray(rBig) && Array.isArray(rNaN);', win, { timeout: 300 });
    const dt = Date.now() - t0;
    rec(G, 'W.near guards Infinity/huge/NaN without hang', !!ok && dt < 250, `dt=${dt}ms`);
  } catch (e) { rec(G, 'W.near guards Infinity/huge/NaN without hang', false, String(e)); }

  // 2) W.H(NaN, NaN) / W.toScene(NaN, NaN) / W.toITM(NaN, NaN) / W.collide(NaN,...) return finite
  try {
    W.tiles.set('165_634', { key: '165_634', tx: 165, ty: 634, hgt: new Float32Array(41 * 41).fill(12.5) });
    W.OX = 165000; W.OY = 635000;
    const hNaN = W.H(NaN, NaN);
    const colNaN = W.collide(NaN, NaN, NaN, 0, 2);
    const flNaN = W.floorAt(NaN, NaN, NaN);
    const scNaN = W.toScene(NaN, NaN);
    const itmNaN = W.toITM(NaN, NaN);
    const ok = Number.isFinite(hNaN) && Number.isFinite(colNaN.x) && Number.isFinite(colNaN.z) && Number.isFinite(flNaN) && Number.isFinite(scNaN.x) && Number.isFinite(itmNaN.E);
    rec(G, 'W.H/collide/floorAt/toScene/toITM finite on NaN', ok, `h=${hNaN} col=(${colNaN.x},${colNaN.z}) fl=${flNaN} sc=${scNaN.x} itm=${itmNaN.E}`);
  } catch (e) { rec(G, 'W.H/collide/floorAt/toScene/toITM finite on NaN', false, String(e)); }

  // 3) W.update(NaN, NaN) must NOT poison W.sea.position with NaN
  try {
    W.ready = true;
    W.sea = { position: { x: 100, y: -0.05, z: 200 } };
    W.update(NaN, NaN, 5);
    const ok = Number.isFinite(W.sea.position.x) && Number.isFinite(W.sea.position.z);
    rec(G, 'W.update(NaN,NaN) keeps W.sea.position finite', ok, `sea=(${W.sea.position.x},${W.sea.position.z})`);
  } catch (e) { rec(G, 'W.update(NaN,NaN) keeps W.sea.position finite', false, String(e)); }

  // 4) W.updatePalms / updateTrees / updateStreet / updateSigns / updateSignals tolerate NaN & null scene & null ctx2d
  try {
    const sc = new THREE.Group();
    W.updatePalms(NaN, NaN, null);
    W.updateTrees(NaN, NaN, null);
    W.updateStreet(NaN, NaN, null);
    W.updateSigns(NaN, NaN, sc);
    W.updateSigns(0, 0, sc); // ctx2d is null in mock!
    W.updateSignals(NaN);
    rec(G, 'W.updatePalms/Trees/Street/Signs/Signals handle NaN + null scene/ctx2d', true);
  } catch (e) { rec(G, 'W.updatePalms/Trees/Street/Signs/Signals handle NaN + null scene/ctx2d', false, String(e)); }

  // 5) Static checks for prototype lookup YZ_BOVR, hipRoof bl===0 div0, fetchBuf<2B, decodeTerrain<20B, nearHidden unload purge, hash32 null
  rec(G, 'YZ_BOVR uses hasOwnProperty guard', /hasOwnProperty\.call\(window\.YZ_BOVR|hasOwn\(window\.YZ_BOVR/.test(src), 'prototype lookup on YZ_BOVR[b.i]');
  rec(G, 'hipRoof guards bl < 1e-6 / zero-length edges', /if\s*\(\s*!?bl\b|bl\s*<\s*1e-6|bl\s*<=\s*0/.test(src), 'hipRoof div-by-0 when bl===0');
  rec(G, 'fetchBuf guards buf.byteLength < 2', /buf\.byteLength\s*>=\s*2/.test(src), 'new Uint8Array(buf,0,2) RangeError on <2B');
  rec(G, 'decodeTerrain guards buf.byteLength < 20 before DataView read', /byteLength\s*<\s*20/.test(src), 'dv.getUint16(14) before length check');
  rec(G, 'unload purges nearHidden refs to disposed tile palms', /nearHidden\s*=\s*nearHidden\.filter/.test(src), 'nearHidden retains disposed InstancedMesh on unload');
  rec(G, 'hash32 coerces non-string safely', /hash32\s*=\s*s\s*=>\s*\{\s*s\s*=\s*s\s*==\s*null/.test(src), 'hash32(null) throws TypeError');
})();

// =========================================================================
// GROUP 2 (F228): npc/js/{life,npc}.js (+ 3x sync check)
// =========================================================================
(function testNpcLife() {
  const G = 'F228_npc_life';
  const lifePath = path.join(ROOT, 'npc/js/life.js');
  const lifeIntPath = path.join(WORLD, 'mods/npc/js/life.js');
  const lifePrevPath = path.join(ROOT, 'preview/world/mods/npc/js/life.js');
  const npcPath = path.join(ROOT, 'npc/js/npc.js');
  const npcIntPath = path.join(WORLD, 'mods/npc/js/npc.js');
  const npcPrevPath = path.join(ROOT, 'preview/world/mods/npc/js/npc.js');

  delete require.cache[require.resolve(lifePath)];
  const L = require(lifePath);

  // 1) scheduledActivity('toString', ...) prototype lookup crash + null clock
  try {
    const a1 = L.scheduledActivity('toString', L.clockAt(1, 600), 1, { rain: 0 });
    const a2 = L.scheduledActivity('worker', null, 1, null);
    rec(G, 'scheduledActivity guards prototype persona & null clock', !!(a1 && a1.act && a2 && a2.act), JSON.stringify({ a1, a2 }));
  } catch (e) { rec(G, 'scheduledActivity guards prototype persona & null clock', false, String(e)); }

  // 2) L.angD O(1) safe on NaN / Infinity / 1e12 (run with VM timeout to catch while-loop hang!)
  try {
    const t0 = Date.now();
    const out = vm.runInNewContext('({ d1: L.angD(0, NaN), d2: L.angD(0, Infinity), d3: L.angD(0, 1e12) })', { L, NaN, Infinity }, { timeout: 300 });
    const dt = Date.now() - t0;
    rec(G, 'L.angD O(1) safe on NaN/Infinity/1e12', Number.isFinite(out.d1) && Number.isFinite(out.d2) && Number.isFinite(out.d3) && Math.abs(out.d3) <= Math.PI + 1e-4 && dt < 100, `d1=${out.d1} d2=${out.d2} d3=${out.d3} dt=${dt}`);
  } catch (e) { rec(G, 'L.angD O(1) safe on NaN/Infinity/1e12', false, String(e)); }

  // 3) L.astar / sidewalkPath / makeLook / findSpots / findBeach invalid inputs
  try {
    const g = L.buildGraph([{ p: new Float32Array([0, 0, 50, 0]), w: 6 }]);
    const rA = L.astar(g, NaN, 1);
    const rA2 = L.astar(g, 0.5, 1);
    const rSW = L.sidewalkPath(null, null, null, null);
    const rML = L.makeLook(null, null);
    const rFS = vm.runInNewContext('L.findSpots(null, NaN, NaN, Infinity)', { L, NaN, Infinity }, { timeout: 300 });
    const rFB = vm.runInNewContext('L.findBeach(null, NaN, NaN, Infinity)', { L, NaN, Infinity }, { timeout: 300 });
    rec(G, 'astar/sidewalkPath/makeLook/findSpots/findBeach handle invalid inputs', rA === null && rA2 === null && Array.isArray(rSW) && !!rML && !!rFS && Array.isArray(rFB), '');
  } catch (e) { rec(G, 'astar/sidewalkPath/makeLook/findSpots/findBeach handle invalid inputs', false, String(e)); }

  // 4) createSim(null), populate() resets byId/pathQueue/groups, settle(null), setPlayer({x:NaN}), addNamed(null), busiest(NaN,NaN,Infinity)
  try {
    const s0 = L.createSim(null);
    s0.populate();
    const w = { buildings: [{ id: 'b1', cx: 0, cz: 0, area: 300, h: 12, floors: 4, type: 'apartments' }], roads: [], H: () => 1, isSea: () => false };
    const sim = L.createSim(w, { maxAgents: 10 });
    sim.populate();
    sim.update(0.1, L.clockAt(1, 600));
    const firstAgent = sim.agents[0];
    sim.populate(); // repopulate!
    const byIdFresh = !sim.byId || !firstAgent || sim.byId[firstAgent.id] !== firstAgent;
    sim.settle(null);
    sim.setPlayer({ x: NaN, z: NaN, speed: NaN });
    const plFinite = Number.isFinite(sim.player.x) && Number.isFinite(sim.player.z);
    const nn = sim.addNamed(null);
    const bs = sim.busiest(NaN, NaN, Infinity);
    rec(G, 'createSim/populate/settle/setPlayer/addNamed/busiest hardened', byIdFresh && plFinite && nn === null && bs === null, `byIdFresh=${byIdFresh} plFinite=${plFinite} nn=${nn}`);
  } catch (e) { rec(G, 'createSim/populate/settle/setPlayer/addNamed/busiest hardened', false, String(e)); }

  // 5) npc.js static guards + 3x copy sync check
  const npcSrc = fs.readFileSync(npcPath, 'utf8');
  rec(G, 'npc.js uses hasOwn for tags[n.key] & guards spawnAround/pick', /hasOwnProperty\.call\(tags,\s*n\.key\)/.test(npcSrc) && /!Number\.isFinite\(x\)\s*\|\|\s*!Number\.isFinite\(z\)/.test(npcSrc), 'npc.js missing tags hasOwn or spawnAround NaN guard');
  const lifeSync = Buffer.compare(fs.readFileSync(lifePath), fs.readFileSync(lifeIntPath)) === 0 && Buffer.compare(fs.readFileSync(lifePath), fs.readFileSync(lifePrevPath)) === 0;
  const npcSync = Buffer.compare(fs.readFileSync(npcPath), fs.readFileSync(npcIntPath)) === 0 && Buffer.compare(fs.readFileSync(npcPath), fs.readFileSync(npcPrevPath)) === 0;
  rec(G, 'life.js & npc.js synced across 3 copies', lifeSync && npcSync, `lifeSync=${lifeSync} npcSync=${npcSync}`);
})();

// =========================================================================
// GROUP 3 (F229): flora.js (2x synced) + 34-negev-desert-biome.js
// =========================================================================
(function testFloraAndNegev() {
  const G = 'F229_flora_negev';
  const floraSrc = fs.readFileSync(path.join(WORLD, 'js/flora.js'), 'utf8');
  const THREE = makeThreeMock();
  const win = {
    THREE,
    location: { search: '' },
    navigator: { deviceMemory: 8 },
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) },
    performance: { now: () => Date.now() },
    URLSearchParams, Math, Object, Number, Array, Float32Array, Uint8Array, console,
  };
  win.window = win;
  vm.runInNewContext(floraSrc, win, { filename: 'flora.js' });
  const F = win.ESHFlora;

  // 1) F.init() tolerates null ctx2d without crashing
  try {
    F.init({ size: 256 });
    rec(G, 'ESHFlora.init tolerates null ctx2d', !!F.ok && !!F.tex);
  } catch (e) { rec(G, 'ESHFlora.init tolerates null ctx2d', false, String(e)); }

  // 2) F.speciesModel prototype arch ('toString') + Infinity h/crown must NOT crash or emit NaN
  try {
    const m1 = F.speciesModel({ code: 'X', arch: 'toString', h: [4, 6], crown: [3, 4] }, false);
    const m2 = F.speciesModel({ code: 'Y', arch: 'round_dense', h: [Infinity, NaN], crown: [Infinity, NaN] }, false);
    const p1 = m1 && m1.geo && m1.geo.attributes.position.array;
    const p2 = m2 && m2.geo && m2.geo.attributes.position.array;
    const ok1 = !!p1 && p1.length > 0 && Array.from(p1).every(Number.isFinite);
    const ok2 = !!p2 && p2.length > 0 && Array.from(p2).every(Number.isFinite);
    rec(G, 'ESHFlora.speciesModel guards prototype arch & Infinity h/crown', ok1 && ok2, `ok1=${ok1} ok2=${ok2}`);
  } catch (e) { rec(G, 'ESHFlora.speciesModel guards prototype arch & Infinity h/crown', false, String(e)); }

  // 3) F.patch(null) & F.update with NaN camera/missing renderer.info
  try {
    const r = F.patch(null);
    F.update({ camera: { position: { x: NaN, y: NaN, z: NaN } }, renderer: {}, sun: { elevation: NaN }, weather: { wind: { x: NaN, z: NaN } }, quality: { tier: 'toString' } });
    const shC = F.uniforms.uFloraShadowC.value;
    const ok = r === null && Number.isFinite(shC.x) && Number.isFinite(shC.w) && Number.isFinite(F.uniforms.uFloraWind.value.w);
    rec(G, 'ESHFlora.patch(null) & update(NaN/empty renderer) safe', ok, `shC=(${shC.x},${shC.w}) windW=${F.uniforms.uFloraWind.value.w}`);
  } catch (e) { rec(G, 'ESHFlora.patch(null) & update(NaN/empty renderer) safe', false, String(e)); }

  // 4) 34-negev-desert-biome.js NaN defaults instead of min-clamped extreme values (-90, -430, 0, 1)
  const negevPath = path.join(WORLD, 'adapters/34-negev-desert-biome.js');
  delete require.cache[require.resolve(negevPath)];
  const N = require(negevPath);
  try {
    const def = N.computeNegevBiomeState({});
    const nan = N.computeNegevBiomeState({ solarElevationDeg: NaN, hourLocal: NaN, terrainElevM: NaN, wadiDistanceM: NaN, dayOfYear: NaN });
    const ok = nan.dayFactor === def.dayFactor && nan.surfaceAlbedo === def.surfaceAlbedo && nan.ambientTempC === def.ambientTempC && !nan.radiativeCoolingActive;
    rec(G, 'Negev computeNegevBiomeState falls back to defaults on NaN (not -90/-430)', ok, `def.day=${def.dayFactor} nan.day=${nan.dayFactor} def.temp=${def.ambientTempC} nan.temp=${nan.ambientTempC}`);
  } catch (e) { rec(G, 'Negev computeNegevBiomeState falls back to defaults on NaN (not -90/-430)', false, String(e)); }
})();

// =========================================================================
// GROUP 4 (F230): 50-life-lite.js + lab/{69,84,93,93-iriya,98}
// =========================================================================
(function testLifeLiteAndLab() {
  const G = 'F230_lifelite_lab';
  const THREE = makeThreeMock();

  // 1) 50-life-lite.js
  try {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/50-life-lite.js'), 'utf8');
    let reg = null;
    const win = {
      THREE,
      YZW: { register: r => { reg = r; }, notice: () => {} },
      document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) },
      navigator: {},
      Math, Object, Number, Array, Float32Array, Map, Set, WeakMap, console,
    };
    win.window = win;
    vm.runInNewContext(src, win, { filename: '50-life-lite.js' });
    const grp = new THREE.Group();
    const api = { group: () => grp, on: () => {} };
    const world = { player: { pos: { x: 0, z: 0 }, mode: 'car' }, data: { tiles: new Map(), H: () => 1 }, G27: { S: { t: 0, car: null } }, quality: { tier: 'low' }, sun: null, clock: null };
    reg.init(world, api);
    reg.update(0.016, world);
    const sigOk = Number.isFinite(win.YZTraffic.sigState(null, NaN));
    reg.hudPanels[0].render({ textContent: '' }, null);
    reg.dispose();
    const detached = grp.children.length === 0;
    rec(G, '50-life-lite null sun/clock/car/hudPanel + dispose detaches from parent', sigOk && detached, `sigOk=${sigOk} grpChildren=${grp.children.length}`);
  } catch (e) { rec(G, '50-life-lite null sun/clock/car/hudPanel + dispose detaches from parent', false, String(e)); }

  // 2) lab/69-place-itm.js
  try {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/lab/69-place-itm.js'), 'utf8');
    let reg = null;
    const win = {
      YZW: { register: r => { reg = r; } },
      W27: { OX: 0, OY: 0, tiles: new Map(), toScene: (e, n) => ({ x: e, z: -n }) }, // note: no W.H!
      ITM: { itmToSample: (e, n) => ({ E: e, N: n }) },
      Number, Math, Object, Array,
    };
    win.window = win;
    vm.runInNewContext(src, win, { filename: '69-place-itm.js' });
    reg.init(null); // must not crash
    const scene = new THREE.Group();
    reg.init({ scene });
    const obj = new THREE.Group();
    win.YZW_placeITM(obj, 168000, 632700);
    scene.remove(obj); // detached before tile loads -> should be purged from G!
    win.W27.tiles.set('168_-633', { hgt: new Float32Array(1) });
    reg.update(); // must not crash even with no W.H and detached obj
    reg.dispose();
    rec(G, '69-place-itm guards init(null), missing W.H & detached objects', true);
  } catch (e) { rec(G, '69-place-itm guards init(null), missing W.H & detached objects', false, String(e)); }

  // 3) lab/{84-haerez-bins,93-haerez-electric-cabinet,98-haerez-water-meters,93-iriya-scan-cloud}.js
  const labs = [
    'adapters/lab/84-haerez-bins.js',
    'adapters/lab/93-haerez-electric-cabinet.js',
    'adapters/lab/98-haerez-water-meters.js',
    'adapters/lab/93-iriya-scan-cloud.js',
  ];
  for (const rel of labs) {
    try {
      const src = fs.readFileSync(path.join(WORLD, rel), 'utf8');
      let reg = null;
      const win = {
        THREE,
        YZW: { register: r => { reg = r; } },
        Math, Object, Number, Array, Set, Float32Array, Int16Array, Uint8Array, Promise, Error, console,
        atob: s => Buffer.from(s, 'base64').toString('binary'),
      };
      win.window = win;
      vm.runInNewContext(src, win, { filename: rel });
      // Must NOT crash on init(null) without YZW_placeITM, and must work cleanly with scene + double init + dispose
      reg.init(null);
      const scene = new THREE.Group();
      reg.init({ scene });
      reg.init({ scene });
      const addedCount = scene.children.length;
      reg.dispose();
      const afterDispose = scene.children.length;
      rec(G, `${path.basename(rel)} init(null) safe & double-init/dispose clean`, addedCount === 1 && afterDispose === 0, `added=${addedCount} after=${afterDispose}`);
    } catch (e) { rec(G, `${path.basename(rel)} init(null) safe & double-init/dispose clean`, false, String(e)); }
  }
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
    await page.waitForFunction(() => !!(window.W27 && window.W27.ready && window.ESHFlora && window.ESHFlora.ok && window.ESHNegevBiome && window.YZW), { timeout: 30000 });
    await page.waitForTimeout(1500);

    const probe = await page.evaluate(() => {
      const out = {};
      try {
        const seaX0 = W27.sea ? W27.sea.position.x : 0;
        W27.update(NaN, NaN, 5);
        out.worldSeaNanOk = W27.sea ? Number.isFinite(W27.sea.position.x) : true;
        if (W27.sea && !Number.isFinite(W27.sea.position.x)) W27.sea.position.x = seaX0;
      } catch (e) { out.worldSeaNanOk = false; out.worldSeaErr = String(e); }

      try {
        const h = W27.H(NaN, NaN);
        const r = W27.near(NaN, NaN, 50);
        out.worldSpatialOk = Number.isFinite(h) && Array.isArray(r);
      } catch (e) { out.worldSpatialOk = false; out.worldSpatialErr = String(e); }

      try {
        const m = ESHFlora.speciesModel({ code: 'X', arch: 'toString', h: [4, 6], crown: [3, 4] }, false);
        out.floraProtoOk = !!(m && m.geo && m.geo.attributes.position.count > 0);
      } catch (e) { out.floraProtoOk = false; out.floraProtoErr = String(e); }

      try {
        if (window.NPCLife) {
          const sa = NPCLife.scheduledActivity('toString', NPCLife.clockAt(1, 600), 1, { rain: 0 });
          out.npcProtoOk = !!(sa && sa.act);
        } else {
          out.npcProtoOk = true; out.npcSkipped = true;
        }
      } catch (e) { out.npcProtoOk = false; out.npcProtoErr = String(e); }

      try {
        const d1 = ESHNegevBiome.computeNegevBiomeState({});
        const d2 = ESHNegevBiome.computeNegevBiomeState({ solarElevationDeg: NaN, terrainElevM: NaN });
        out.negevNanOk = d1.dayFactor === d2.dayFactor && !d2.radiativeCoolingActive;
      } catch (e) { out.negevNanOk = false; out.negevNanErr = String(e); }

      out.faults = window.YZW && YZW.faults ? YZW.faults.length : 0;
      return out;
    });

    await page.screenshot({ path: path.join(SHOTS, `dh48_world_${MODE}.jpg`), type: 'jpeg', quality: 80 });
    results.browser = { probe, errs };
    rec('BROWSER_live', 'world W27.update(NaN) keeps sea finite', !!probe.worldSeaNanOk, probe.worldSeaErr || '');
    rec('BROWSER_live', 'world W27.H/near finite on NaN', !!probe.worldSpatialOk, probe.worldSpatialErr || '');
    rec('BROWSER_live', 'live ESHFlora.speciesModel prototype arch safe', !!probe.floraProtoOk, probe.floraProtoErr || '');
    rec('BROWSER_live', 'live NPCLife.scheduledActivity prototype persona safe', !!probe.npcProtoOk, probe.npcProtoErr || '');
    rec('BROWSER_live', 'live ESHNegevBiome NaN defaults safe', !!probe.negevNanOk, probe.negevNanErr || '');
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
  console.log(`DEEP_HUNT_R48 [${MODE}] PASS=${tp} FINDINGS=${tf}`);
  if (results.findings.length) {
    for (const f of results.findings) console.log(`  FAIL [${f.group}] ${f.name}: ${f.detail}`);
  }
  process.exit(MODE === 'after' && tf > 0 ? 1 : 0);
}
