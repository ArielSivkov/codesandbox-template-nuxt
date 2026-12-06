#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r116.js — Round 116 TDD Deep Hunt (F499–F502)
 * Targets:
 *   F499: twin/integration/world/js/comparecov.js
 *   F500: twin/integration/world/js/comparepose.js
 *   F501: twin/maritime/maritime.js (×3 synced)
 *   F502: twin/integration/world/js/itm.js (×3 synced via sync-copies)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

function makeMockThree() {
  class V2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; return this; } }
  class V4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; this.w = a[o + 3]; return this; } }
  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new V3(this.x, this.y, this.z); }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
  }
  class Color { constructor(c) { this.c = c; this.r = 1; this.g = 1; this.b = 1; } set(c) { this.c = c; return this; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } setHex(c) { this.c = c; return this; } copy(o) { this.r = o.r; this.g = o.g; this.b = o.b; return this; } }
  class Euler { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
  class Obj3D {
    constructor() { this.children = []; this.position = new V3(); this.rotation = new V3(); this.scale = new V3(1, 1, 1); this.userData = {}; this.parent = null; this.matrix = new Matrix4(); }
    add(...os) { for (const o of os) { if (o) { o.parent = this; this.children.push(o); } } return this; }
    remove(o) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } }
    traverse(fn) { fn(this); for (const c of this.children) if (c.traverse) c.traverse(fn); }
    rotateX() {} rotateY() {} rotateZ() {} updateMatrix() {}
  }
  class Group extends Obj3D {}
  class BufferAttribute { constructor(arr, sz) { this.array = arr instanceof Float32Array ? arr : new Float32Array(arr || 9); this.itemSize = sz || 3; this.count = this.array.length / this.itemSize; } setXYZ() {} }
  class BufferGeometry {
    constructor() { this.attributes = { position: new BufferAttribute(new Float32Array(9), 3), normal: new BufferAttribute(new Float32Array(9), 3) }; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(i) { this.index = { count: Array.isArray(i) ? i.length : (i && i.count) || 0 }; }
    clone() { return new BufferGeometry(); }
    toNonIndexed() { return new BufferGeometry(); }
    applyMatrix4() { return this; }
    computeVertexNormals() {} computeBoundingBox() {} computeBoundingSphere() {}
    rotateX() {} rotateY() {} translate() {} scale() {} dispose() {}
  }
  class Mesh extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }
  class InstancedMesh extends Mesh {
    constructor(g, m, n) { super(g, m); this.count = n; this.isInstancedMesh = true; this.instanceMatrix = { needsUpdate: false, setUsage() {} }; }
    setMatrixAt() {} setColorAt() {} dispose() {}
  }
  class Material { constructor(o) { Object.assign(this, o || {}); this.uniforms = (o && o.uniforms) || {}; } dispose() {} }
  class DataTexture { constructor(d, w, h) { this.data = d; this.w = w; this.h = h; } dispose() {} }
  class Matrix4 { makeTranslation() { return this; } compose() { return this; } }
  class Quaternion { setFromAxisAngle() { return this; } setFromEuler() { return this; } }
  return {
    Vector2: V2, Vector3: V3, Vector4: V4, Euler, Color, Object3D: Obj3D, Group, Mesh, InstancedMesh, Sphere: class { constructor(c, r) { this.center = c; this.radius = r; } },
    BufferAttribute, Float32BufferAttribute: BufferAttribute, InstancedBufferAttribute: BufferAttribute, Uint16BufferAttribute: BufferAttribute, Uint32BufferAttribute: BufferAttribute,
    BufferGeometry, PlaneGeometry: BufferGeometry, BoxGeometry: BufferGeometry, CylinderGeometry: BufferGeometry,
    ConeGeometry: BufferGeometry, SphereGeometry: BufferGeometry, ShapeGeometry: BufferGeometry,
    MeshLambertMaterial: Material, MeshBasicMaterial: Material, ShaderMaterial: Material, MeshStandardMaterial: Material,
    DataTexture, Matrix4, Quaternion, SRGBColorSpace: 'srgb', DynamicDrawUsage: 1,
    RGBAFormat: 1, FloatType: 2, UnsignedByteType: 3, LinearFilter: 4, ClampToEdgeWrapping: 5, RepeatWrapping: 6, DoubleSide: 7,
  };
}

async function runNodeChecks() {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });

  // ---- F499: comparecov.js ----
  {
    delete require.cache[require.resolve(path.join(WORLD, 'js/comparecov.js'))];
    const cov = require(path.join(WORLD, 'js/comparecov.js'));
    const src = read('integration/world/js/comparecov.js');

    let umdSafe = false;
    try {
      vm.runInNewContext(src, { module: undefined, window: undefined, globalThis: undefined, Math, Number, Array, Object, Map, Uint8Array, Uint32Array, DataView, Date, String });
      umdSafe = true;
    } catch (_) { umdSafe = false; }
    check('F499a_comparecov_freeze_umd', Object.isFrozen(cov) && Object.isFrozen(cov.SECTORS) && umdSafe,
      `frozen=${Object.isFrozen(cov)} secFrozen=${Object.isFrozen(cov.SECTORS)} umdSafe=${umdSafe}`);

    let ringSafe = false;
    try {
      const r1 = cov.ring([{ x: 0, z: 0, heading: 10, hfov: Symbol('hf') }], { x: 0, z: 0 }, { binDeg: Symbol('bd'), radius: Symbol('r') });
      ringSafe = Array.isArray(r1) && r1.length === 36;
    } catch (_) { ringSafe = false; }
    check('F499b_comparecov_ring_symbol', ringSafe, `ringSafe=${ringSafe}`);

    let zipAccSafe = false;
    try {
      const z = cov.zip([{ name: Symbol('n'), data: new Uint8Array([1, 2]), date: Object.create(Date.prototype) }]);
      const m = cov.accumulate(new Map(), { notIterable: true });
      const h = cov.segHit(Symbol('a'), 0, 1, 1, 0, 1, 1, 0);
      zipAccSafe = z instanceof Uint8Array && z.length > 22 && m instanceof Map && h === false;
    } catch (_) { zipAccSafe = false; }
    check('F499c_comparecov_zip_acc_seghit', zipAccSafe, `zipAccSafe=${zipAccSafe}`);
  }

  // ---- F500: comparepose.js ----
  {
    delete require.cache[require.resolve(path.join(WORLD, 'js/comparepose.js'))];
    const pose = require(path.join(WORLD, 'js/comparepose.js'));
    const src = read('integration/world/js/comparepose.js');

    let umdSafe = false;
    try {
      vm.runInNewContext(src, { module: undefined, window: undefined, globalThis: undefined, Math, Number, Object });
      umdSafe = true;
    } catch (_) { umdSafe = false; }
    check('F500a_comparepose_freeze_umd', Object.isFrozen(pose) && umdSafe,
      `frozen=${Object.isFrozen(pose)} umdSafe=${umdSafe}`);

    const cr = pose.cropRect(1e308, 1e308, 1e-308, 1e-308);
    const crOk = cr && Number.isFinite(cr.x) && Number.isFinite(cr.y) && Number.isFinite(cr.w) && Number.isFinite(cr.h);
    check('F500b_comparepose_cropRect_underflow', crOk, `cr=${JSON.stringify(cr)}`);

    const dHuge = pose.angDiff(1e308, -1e308);
    const dExpected = pose.angDiff(pose.norm360(1e308), pose.norm360(-1e308));
    const cs = pose.compassState({ source: 'webkit', accuracy: 99999 });
    const csOk = cs && cs.state === 'ok' && !cs.text.includes('99999') && cs.text.includes('180');
    check('F500c_comparepose_angDiff_compassClamp', Math.abs(dHuge - dExpected) < 1e-6 && dExpected !== 0 && csOk,
      `dHuge=${dHuge} dExpected=${dExpected} cs=${cs && cs.text}`);
  }

  // ---- F501: maritime/maritime.js ----
  {
    const mod = await import(pathToFileURL(path.join(ROOT, 'maritime/maritime.js')).href + '?r116=' + Date.now());
    check('F501a_maritime_freeze_kinds', Object.isFrozen(mod.MAR_KINDS), `frozen=${Object.isFrozen(mod.MAR_KINDS)}`);

    let decOk = false;
    try {
      const out = mod.decodeMarLayer({
        o: [165000, 634000],
        mar: [
          { i: 1, k: Symbol('k'), g: 'l', r: [Symbol('x'), 10] },
          { i: 2, k: 'toString', g: 'p', p: [10, 20] },
        ],
      });
      decOk = Array.isArray(out) && out.length === 1 && out[0].kind === 'other';
    } catch (_) { decOk = false; }
    check('F501b_maritime_decodeMarLayer_symbol_proto', decOk, `decOk=${decOk}`);

    const THREE = makeMockThree();
    let badOptsMsg = '';
    try { mod.createMaritime(THREE, {}); } catch (e) { badOptsMsg = String(e && e.message); }
    let postDisposeOk = false, postErr = '';
    try {
      const scene = new THREE.Group();
      const tf = { toScene: (E, N) => ({ x: E - 165000, z: -(N - 634000) }), toITM: (x, z) => ({ E: x + 165000, N: 634000 - z }) };
      const M = mod.createMaritime(THREE, { scene, tileFrame: tf, toScene: tf.toScene, bboxITM: [164000, 633000, 166000, 635000], cs: 500, seaPadM: 500, padNS: 500, classify: () => ({ land: false, h: -5 }) });
      const tBefore = M.time;
      M.dispose();
      M.update(0.05, { position: new THREE.Vector3() });
      M.setWind({ x: 8, z: 2 });
      M.setSun({ x: 0, y: 1, z: 0 });
      M.setSky({ top: 0x112233 });
      const b = M.createBoat(0, 0, 0);
      postDisposeOk = M.time === tBefore && b === null && /scene|tileFrame|requires/i.test(badOptsMsg);
    } catch (e) { postDisposeOk = false; postErr = String(e && e.message); }
    check('F501c_maritime_opts_post_dispose', postDisposeOk, `badOptsMsg=${badOptsMsg} postDisposeOk=${postDisposeOk} err=${postErr}`);
  }

  // ---- F502: itm.js ----
  {
    delete require.cache[require.resolve(path.join(WORLD, 'js/itm.js'))];
    const ITM = require(path.join(WORLD, 'js/itm.js'));
    const src = read('integration/world/js/itm.js');

    check('F502a_itm_freeze', Object.isFrozen(ITM) && Object.isFrozen(ITM.SAMPLE_OFFSET),
      `frozen=${Object.isFrozen(ITM)} offFrozen=${Object.isFrozen(ITM.SAMPLE_OFFSET)}`);

    let nullModOk = false;
    try {
      const ctx = { module: null, window: {}, Math, Number, Object };
      vm.runInNewContext(src, ctx);
      nullModOk = !!ctx.window.ITM;
    } catch (_) { nullModOk = false; }
    check('F502b_itm_null_module_guard', nullModOk, `nullModOk=${nullModOk}`);

    let frozenGlobalOk = false;
    try {
      const frozenWin = Object.freeze({});
      const modObj = { exports: {} };
      vm.runInNewContext(src, { module: modObj, window: frozenWin, Math, Number, Object });
      frozenGlobalOk = !!(modObj.exports && typeof modObj.exports.wgs84ToItm === 'function');
    } catch (_) { frozenGlobalOk = false; }
    check('F502c_itm_frozen_global_guard', frozenGlobalOk, `frozenGlobalOk=${frozenGlobalOk}`);
  }

  return results;
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}
async function runLiveCheck() {
  const { chromium } = findPW();
  const http = require('http');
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
    itmFrozen: !!(window.ITM && Object.isFrozen(window.ITM)),
    hasYzw: typeof window.YZW === 'object',
  }));
  const shot = path.join(__dirname, 'shots', `dh116_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0 && st.itmFrozen && st.hasYzw, errs, st, shot };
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
  console.log(`\nDEEP_HUNT_R116 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R116_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
