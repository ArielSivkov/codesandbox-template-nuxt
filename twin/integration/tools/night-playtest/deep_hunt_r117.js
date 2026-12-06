#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r117.js — Round 117 TDD Deep Hunt (F503–F506)
 * Targets:
 *   F503: twin/integration/world/js/flora.js (×2 synced via sync-copies)
 *   F504: twin/integration/world/mods/shaders/look-pro.js (×2 synced to preview)
 *   F505: twin/integration/world/mods/vehicles/vehicles.js
 *   F506: twin/pipeline/client/yazam-tiles.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

function makeMockThree() {
  class V2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new V3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
    divide(v) { this.x /= (v.x || 1); this.y /= (v.y || 1); this.z /= (v.z || 1); return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
    cross(v) { const x = this.y * v.z - this.z * v.y, y = this.z * v.x - this.x * v.z, z = this.x * v.y - this.y * v.x; this.x = x; this.y = y; this.z = z; return this; }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
    normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
  }
  class V4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } }
  class Color { constructor(c) { this.r = 1; this.g = 1; this.b = 1; this.c = c; } set(c) { this.c = c; return this; } setScalar(s) { this.r = this.g = this.b = s; return this; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } copy(o) { this.r = o.r; this.g = o.g; this.b = o.b; return this; } }
  class Obj3D { constructor() { this.children = []; this.position = new V3(); this.quaternion = new Quat(); this.userData = {}; this.parent = null; } add(...os) { for (const o of os) { if (o) { o.parent = this; this.children.push(o); } } return this; } remove(o) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } } traverse(fn) { fn(this); for (const c of this.children) if (c.traverse) c.traverse(fn); } }
  class Group extends Obj3D {}
  class Quat { setFromAxisAngle() { return this; } copy() { return this; } clone() { return new Quat(); } }
  class Mat3 { getNormalMatrix() { return this; } }
  class Mat4 { compose() { return this; } copy() { return this; } invert() { return this; } multiplyMatrices() { return this; } determinant() { return 1; } }
  class BufferAttribute { constructor(a, s) { this.array = a; this.itemSize = s; this.count = a ? a.length / s : 0; } }
  class BufferGeometry {
    constructor() { this.attributes = {}; this.boundingBox = { min: new V3(0, 0, 0), max: new V3(1, 5, 1) }; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(i) { this.index = { count: Array.isArray(i) ? i.length : (i && i.count) || 0 }; }
    computeBoundingBox() {} computeBoundingSphere() {} computeVertexNormals() {} dispose() {}
  }
  class Material { constructor(o) { Object.assign(this, o || {}); this.userData = {}; } dispose() {} }
  class Texture { constructor(c) { this.image = c; } dispose() {} }
  class BatchedMesh extends Obj3D {
    constructor(max, mv, mi, mat) { super(); this.max = max; this.mat = mat; this.disposed = false; }
    addGeometry() { return 0; } addInstance() { return 0; } setColorAt() {} setMatrixAt() {} setVisibleAt() {} setGeometryIdAt() {} deleteInstance() {}
    dispose() { this.disposed = true; }
  }
  return {
    Vector2: V2, Vector3: V3, Vector4: V4, Color, Object3D: Obj3D, Group, Quaternion: Quat, Matrix3: Mat3, Matrix4: Mat4,
    BufferAttribute, Float32BufferAttribute: BufferAttribute, Uint16BufferAttribute: BufferAttribute, Uint32BufferAttribute: BufferAttribute,
    BufferGeometry, PlaneGeometry: BufferGeometry, ShapeGeometry: BufferGeometry,
    Mesh: class extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } },
    MeshLambertMaterial: Material, MeshStandardMaterial: Material, MeshPhysicalMaterial: Material, MeshPhongMaterial: Material, MeshDepthMaterial: Material, MeshBasicMaterial: Material,
    CanvasTexture: Texture, DataTexture: Texture, BatchedMesh,
    Shape: class { constructor(p) { this.p = p; this.holes = []; } },
    Path: class { constructor(p) { this.p = p; } },
    ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
    ShaderChunk: { lights_lambert_pars_fragment: 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', normal_fragment_begin: 'normal *= faceDirection;' },
    SRGBColorSpace: 'srgb', NoColorSpace: '', RepeatWrapping: 1, ClampToEdgeWrapping: 2, LinearMipmapLinearFilter: 3, DoubleSide: 4, RGBADepthPacking: 5, RGBAFormat: 6, FloatType: 7,
  };
}

async function runNodeChecks() {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });
  const THREE = makeMockThree();

  // ---- F503: flora.js ----
  {
    const src = read('integration/world/js/flora.js');
    const win = { THREE, URLSearchParams, performance: { now: () => 0 }, Math, Number, Object, Array, Float32Array, String, Date, console };
    win.window = win; win.globalThis = win;
    vm.runInNewContext(src, win);
    const F = win.ESHFlora;

    check('F503a_flora_freeze_tables', F && Object.isFrozen(F.CELL) && Object.isFrozen(F.BARK) && Object.isFrozen(F.CELL.ficus),
      `cell=${F && Object.isFrozen(F.CELL)} bark=${F && Object.isFrozen(F.BARK)} nested=${F && F.CELL && Object.isFrozen(F.CELL.ficus)}`);

    let headlessInitOk = false;
    try {
      const r = F.init({ size: Symbol('s') });
      headlessInitOk = !!r && F.ok === true;
    } catch (_) { headlessInitOk = false; }
    check('F503b_flora_headless_init_symbol', headlessInitOk, `headlessInitOk=${headlessInitOk}`);

    let symSafe = false;
    try {
      const m = F.material({ key: Symbol('k'), onBeforeCompile: 123 });
      const dm = F.depthMaterial({ key: Symbol('k2'), onBeforeCompile: 'notfn' });
      const sp = F.speciesModel({ code: Symbol('sp'), arch: 'round_dense', h: [4, 6], crown: [3, 4] }, false);
      symSafe = !!m && !!dm && !!sp && typeof m.customProgramCacheKey() === 'string';
    } catch (e) { symSafe = false; }
    check('F503c_flora_symbol_material_species', symSafe, `symSafe=${symSafe}`);
  }

  // ---- F504: look-pro.js ----
  {
    const src = read('integration/world/mods/shaders/look-pro.js');
    const win = { THREE, URLSearchParams, performance: { now: () => 0 }, Math, Number, Object, Array, String, console, LOOKPRO_MANUAL: true };
    win.window = win; win.globalThis = win;
    vm.runInNewContext(src, win);
    const LP = win.LookPro;

    check('F504a_lookpro_freeze_tiers', LP && Object.isFrozen(LP.TIERS) && Object.isFrozen(LP.TIERS.low) && Object.isFrozen(LP.TIERS.high),
      `tiers=${LP && Object.isFrozen(LP.TIERS)} low=${LP && LP.TIERS && Object.isFrozen(LP.TIERS.low)}`);

    let setOptSafe = false;
    try {
      LP.setOptions('bad-primitive');
      LP.setOptions(Symbol('s'));
      LP.setBuildingStyle(42);
      setOptSafe = LP.state.styleFn == null;
    } catch (_) { setOptSafe = false; }
    check('F504b_lookpro_setOptions_setBuildingStyle', setOptSafe, `setOptSafe=${setOptSafe} styleFn=${LP && LP.state && LP.state.styleFn}`);

    let pluginSymOk = false;
    try {
      const p = LP.plugin({ order: Symbol('o') });
      const p2 = LP.plugin({ order: NaN });
      pluginSymOk = p && p.order === 33 && p2 && p2.order === 33;
    } catch (_) { pluginSymOk = false; }
    check('F504c_lookpro_plugin_order_guard', pluginSymOk, `pluginSymOk=${pluginSymOk}`);
  }

  // ---- F505: vehicles.js ----
  {
    const src = read('integration/world/mods/vehicles/vehicles.js');
    const win = { THREE, performance: { now: () => 0 }, Math, Number, Object, Array, Map, Set, Float32Array, Int8Array, Uint8Array, Promise, Error, String, console };
    win.window = win; win.globalThis = win;
    vm.runInNewContext(src, win);
    const V = win.ESH_VEHICLES;

    check('F505a_vehicles_freeze_catalogs', V && Object.isFrozen(V.TYPES) && Object.isFrozen(V.HE) && Object.isFrozen(V.LIGHT) && Object.isFrozen(V.MIX_TRAFFIC),
      `types=${V && Object.isFrozen(V.TYPES)} he=${V && Object.isFrozen(V.HE)} light=${V && Object.isFrozen(V.LIGHT)}`);

    let symLoadOk = false;
    try {
      const p = V.load([Symbol('bad')]).catch(e => ({ rejected: true, msg: String(e && e.message) }));
      const r = await p;
      const mul = V.mulberry(Symbol('seed'));
      const v0 = mul();
      const rc = V.randomColour('sedan', () => { throw new Error('boom'); });
      const pt = V.pickType(() => { throw new Error('boom'); });
      symLoadOk = !!(r && r.rejected && Number.isFinite(v0) && rc && typeof pt === 'string');
    } catch (_) { symLoadOk = false; }
    check('F505b_vehicles_symbol_throwing_rnd', symLoadOk, `symLoadOk=${symLoadOk}`);

    let tierDisposeOk = false;
    try {
      V.tier = 'medium';
      V.tier = Symbol('bad');
      V.tier = '__proto__';
      const tierKept = V.tier === 'medium';
      const fl = V.fleet({ max: 4, blobs: false, glow: false });
      fl.dispose();
      const addRes = fl.add('sedan', {});
      fl.update(0.016, { position: new THREE.Vector3() });
      tierDisposeOk = tierKept && addRes === -1;
    } catch (_) { tierDisposeOk = false; }
    check('F505c_vehicles_tier_validation_post_dispose', tierDisposeOk, `tierDisposeOk=${tierDisposeOk}`);
  }

  // ---- F506: pipeline/client/yazam-tiles.js ----
  {
    const mod = await import(pathToFileURL(path.join(ROOT, 'pipeline/client/yazam-tiles.js')).href + '?r117=' + Date.now());
    let badScene = 'threw';
    try { badScene = mod.createYazamTiles(THREE, {}, {}); } catch (_) { badScene = 'threw'; }
    check('F506a_yazam_invalid_scene_returns_null', badScene === null, `badScene=${badScene}`);

    const scene = new THREE.Group();
    const cam = { near: 1, far: 1000, updateProjectionMatrix() {} };
    const yt = mod.createYazamTiles(THREE, scene, cam, {});
    const qbNeg = yt.quoteBasis({ h: -50, s: -20, f: 2, fl: 1, fh: 3, c: 0, src: 'M' }, 40);
    const qbOk = qbNeg && qbNeg.height_m === 0 && qbNeg.sigma_m === 0 && qbNeg.facade_gross_m2 === 0;
    check('F506b_yazam_quoteBasis_negative_clamp', qbOk, `qb=${JSON.stringify(qbNeg)}`);

    yt.dispose();
    let postDispOk = false;
    try {
      let openRej = false;
      try { await yt.openCity('ashdod'); } catch (e) { openRej = /disposed/i.test(String(e && e.message)); }
      yt.state.manifest = { tiles: ['166_635'] };
      yt.state.origin = { x: 166000, y: 635000 };
      yt.update({ x: 0, z: 0 }, 2500);
      yt.tuneCamera(500);
      postDispOk = openRej && yt.state.loading.size === 0;
    } catch (_) { postDispOk = false; }
    check('F506c_yazam_post_dispose_guards', postDispOk, `postDispOk=${postDispOk}`);
  }

  return results;
}

async function runLiveCheck() {
  const { chromium } = findPW();
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const p = path.join(WORLD, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!p.startsWith(WORLD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(p).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const br = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
  await pg.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await pg.waitForTimeout(3500);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
  await pg.waitForTimeout(3000);
  const st = await pg.evaluate(() => ({
    faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0,
    floraFrozen: !!(window.ESHFlora && Object.isFrozen(window.ESHFlora.CELL)),
    lpOk: !window.LookPro || Object.isFrozen(window.LookPro.TIERS),
  }));
  const shot = path.join(__dirname, 'shots', `dh117_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0 && st.floraFrozen && st.lpOk, errs, st, shot };
}

(async () => {
  const checks = await runNodeChecks();
  if (MODE === 'after') {
    const live = await runLiveCheck();
    checks.push({ id: 'LIVE_world_clean', pass: live.pass, detail: JSON.stringify(live.st) + (live.errs.length ? ' errs=' + live.errs.join('|') : '') });
  }
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} [${c.id}] ${c.detail}`);
  console.log(`\nDEEP_HUNT_R117 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R117_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
