'use strict';
/**
 * Deep Hunt Round 174 (l029):
 *  F731: buildings/src/landmarks.js (synced 3x) — frozen root/ESHBuildings guarded; targetHeight() isolates throwing getters; toSample() isolates throwing array getters
 *  F732: buildings/src/facades.js (synced 3x) — frozen root/ESHBuildings guarded; attach().dispose() isolates every GPU/scene/texture/material disposal; attach() cleans up mat/kitMat on setMaterials/scene.add throw & setTime guards null/throw E.setTime
 *  F733: buildings/src/interiors.js (synced 3x) — frozen root/ESHBuildings guarded; buildProperty().dispose() isolates every mesh/parent disposal; buildProperty() isolates throwing opts getters
 *  F734: present/js/data.js (synced 3x) — frozen root guarded; loadWorld() survives Symbol in bbox_itm & b.{z,h,s}; world.ground() guards missing/short T.z & non-finite tile heights
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R174_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runLive() {
  if (PHASE !== 'after') return;
  let chromium;
  try { ({ chromium } = findPW()); } catch (_) {
    check('LIVE_world_clean', false, 'playwright missing');
    return;
  }
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh174_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F731: buildings/src/landmarks.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'buildings/src/landmarks.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      vm.runInNewContext(src, { self: Object.freeze({}), Object, Array, Map, Math, Number, String, console });
      vm.runInNewContext(src, { self: { ESHBuildings: Object.freeze({}) }, Object, Array, Map, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Math, Number, String, console });
      const badL = {}; Object.defineProperty(badL, 'h', { get() { throw new Error('h-boom'); } });
      const r = m.exports.targetHeight(badL);
      bOk = r === null;
    } catch (_) {}

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Math, Number, String, console });
      const badArr = []; Object.defineProperty(badArr, 0, { get() { throw new Error('a0-boom'); } });
      badArr.length = 2;
      const r = m.exports.toSample(badArr);
      cOk = Array.isArray(r) && r.length === 2 && Number.isFinite(r[0]) && Number.isFinite(r[1]);
    } catch (_) {}

    check('F731a_landmarks_frozen_root', aOk, aOk ? 'frozen root & ESHBuildings guarded' : 'threw');
    check('F731b_landmarks_targetHeight_getter', bOk, bOk ? 'targetHeight isolates throwing getter' : 'threw');
    check('F731c_landmarks_toSample_getter', cOk, cOk ? 'toSample isolates throwing array getter' : 'threw');
  }

  // ---- F732: buildings/src/facades.js ----
  {
    const srcTyp = fs.readFileSync(path.join(TWIN, 'buildings/src/typology.js'), 'utf8');
    const srcLm = fs.readFileSync(path.join(TWIN, 'buildings/src/landmarks.js'), 'utf8');
    const srcFac = fs.readFileSync(path.join(TWIN, 'buildings/src/facades.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    function makeMiniT(opts = {}) {
      class Color { constructor(){this.r=1;this.g=1;this.b=1;} setRGB(){return this;} clone(){return new Color();} copy(){return this;} lerp(){return this;} }
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} subVectors(a,b){this.x=a.x-b.x;this.y=a.y-b.y;this.z=a.z-b.z;return this;} cross(){return this;} normalize(){return this;} project(){return this;} distanceTo(){return 10;} }
      class BG { constructor(){this.attributes={position:{array:new Float32Array(9)}};} setAttribute(k,v){this.attributes[k]=v;} computeBoundingSphere(){} dispose(){ if(opts.onGeoDisp) opts.onGeoDisp(this); } }
      class FBA { constructor(a,s){this.array=new Float32Array(a);this.itemSize=s;} }
      class MLM { constructor(o){this.userData={};this.defines={};} dispose(){ if(opts.onMatDisp) opts.onMatDisp(this); } }
      class Group { constructor(){this.children=[];} add(x){this.children.push(x);} remove(){} }
      class Mesh { constructor(g,m){this.geometry=g;this.material=m;} }
      class IM { constructor(g,m){this.geometry=g;this.material=m;this.count=0;this.instanceMatrix={};} dispose(){ if(opts.onImDisp) opts.onImDisp(this); } }
      return { Color, Vector3: V3, BufferGeometry: BG, Float32BufferAttribute: FBA, MeshLambertMaterial: MLM, Group, Mesh, InstancedMesh: IM, SRGBColorSpace: 'srgb' };
    }

    // F732a: frozen root & frozen ESHBuildings do not throw at load
    try {
      vm.runInNewContext(srcFac, { self: Object.freeze({}), Object, Array, Map, Set, Math, Number, String, console });
      const ns = {};
      const c1 = { self: { ESHBuildings: ns }, Object, Array, Map, Set, Math, Number, String, console };
      vm.runInNewContext(srcTyp, c1);
      vm.runInNewContext(srcLm, c1);
      Object.freeze(ns);
      vm.runInNewContext(srcFac, c1);
      aOk = true;
    } catch (_) {}

    // F732b: attach().dispose() isolates throwing scene.remove / inst.dispose / tex.dispose so mat & kitMat still dispose
    try {
      let matDisposed = 0;
      const ctx = { self: {}, Object, Array, Map, Set, Float32Array, Int16Array, Math, Number, String, Date, Intl, console };
      ctx.self = ctx;
      vm.runInNewContext(srcTyp, ctx);
      vm.runInNewContext(srcLm, ctx);
      vm.runInNewContext(srcFac, ctx);
      const T = makeMiniT({ onMatDisp: () => { matDisposed++; } });
      const sc = { children: [], add() {}, remove() { throw new Error('rm-boom'); }, traverse() {} };
      const YZ = { engine: { scene: sc, camera: { position: new T.Vector3() }, setMaterials() {}, requestRender() {}, groundHeight: () => 0, toScene: () => new T.Vector3(), VO: { x: 0, n: 0 }, info: () => ({}) } };
      const api = ctx.ESHBuildings.attach(T, YZ, { lite: true, standalone: false });
      api.instances.solar.geometry.dispose = () => { throw new Error('sg-boom'); };
      api.uniforms.uTexP.value = { dispose() { throw new Error('tp-boom'); } };
      api.dispose();
      bOk = matDisposed >= 2 && api.uniforms.uTexP.value === null;
    } catch (_) {}

    // F732c: attach() cleans up mat on setMaterials throw & setTime() survives throwing E.setTime
    try {
      let matDisposed = 0;
      const ctx = { self: {}, Object, Array, Map, Set, Float32Array, Int16Array, Math, Number, String, Date, Intl, console };
      ctx.self = ctx;
      vm.runInNewContext(srcTyp, ctx);
      vm.runInNewContext(srcLm, ctx);
      vm.runInNewContext(srcFac, ctx);
      const T = makeMiniT({ onMatDisp: () => { matDisposed++; } });
      const sc = { children: [], add() {}, remove() {}, traverse() {} };
      const rNull = ctx.ESHBuildings.attach(T, { engine: { scene: sc, camera: { position: new T.Vector3() }, setMaterials() { throw new Error('sm-boom'); }, requestRender() {} } }, { lite: true, standalone: false });
      const api2 = ctx.ESHBuildings.attach(T, { engine: { scene: sc, camera: { position: new T.Vector3() }, setMaterials() {}, requestRender() {}, setTime() { throw new Error('st-boom'); }, groundHeight: () => 0, toScene: () => new T.Vector3(), VO: { x: 0, n: 0 } } }, { lite: true, standalone: false });
      const stRes = api2.setTime(new Date());
      api2.dispose();
      cOk = rNull === null && matDisposed >= 1 && !!stRes && Number.isFinite(stRes.night);
    } catch (_) {}

    check('F732a_facades_frozen_root', aOk, aOk ? 'frozen root & ESHBuildings guarded' : 'threw');
    check('F732b_facades_dispose_isolated', bOk, bOk ? 'attach().dispose isolates scene/inst/tex/mat throws' : 'aborted/leaked');
    check('F732c_facades_attach_cleanup_setTime', cOk, cOk ? 'attach cleans up on throw & setTime survives E.setTime throw' : 'threw/leaked');
  }

  // ---- F733: buildings/src/interiors.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'buildings/src/interiors.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    function makeIntT() {
      class BG { setAttribute(){} dispose(){} }
      class FBA { constructor(a,s){this.array=a;this.itemSize=s;} }
      class MLM { dispose(){} }
      class Mesh { constructor(g,m){this.geometry=g;this.material=m;} }
      class Group { constructor(){this.children=[];this.parent=null;} add(x){this.children.push(x);} }
      return { BufferGeometry: BG, Float32BufferAttribute: FBA, MeshLambertMaterial: MLM, Mesh, Group };
    }

    try {
      vm.runInNewContext(src, { self: Object.freeze({}), Object, Array, Set, Math, Number, String, console });
      vm.runInNewContext(src, { self: { ESHBuildings: Object.freeze({}) }, Object, Array, Set, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Set, Math, Number, String, console });
      const prop = m.exports.buildProperty(makeIntT(), { rooms: 4 });
      let g2Disp = 0, parentRm = 0;
      prop.group.children[0].geometry.dispose = () => { throw new Error('g1-boom'); };
      prop.group.children[1].geometry.dispose = () => { g2Disp++; };
      prop.group.parent = { remove() { parentRm++; } };
      prop.dispose();
      bOk = g2Disp === 1 && parentRm === 1;
    } catch (_) {}

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Set, Math, Number, String, console });
      const badOpts = {}; Object.defineProperty(badOpts, 'rooms', { get() { throw new Error('r-boom'); } });
      const prop = m.exports.buildProperty(makeIntT(), badOpts);
      cOk = !!prop && !!prop.group && prop.drawCalls === 2;
      if (prop) prop.dispose();
    } catch (_) {}

    check('F733a_interiors_frozen_root', aOk, aOk ? 'frozen root & ESHBuildings guarded' : 'threw');
    check('F733b_interiors_dispose_isolated', bOk, bOk ? 'buildProperty().dispose isolates mesh/parent throws' : 'aborted/leaked');
    check('F733c_interiors_throwing_opts_getters', cOk, cOk ? 'buildProperty isolates throwing opts getters' : 'threw');
  }

  // ---- F734: present/js/data.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'present/js/data.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const fr = Object.freeze({});
      vm.runInNewContext(src, { self: fr, TextDecoder, Object, Array, Map, Uint8Array, Int16Array, DataView, Math, Number, String, Promise, console });
      aOk = true;
    } catch (_) {}

    try {
      const pgeo = {
        centroid: r => [r[0][0], r[0][1]],
        dedupe: r => r,
        ccw: r => r,
        area: () => 100,
        bbox: () => [0, 0, 10, 10],
      };
      const ctx = {
        PGEO: pgeo, TextDecoder, Object, Array, Map, Uint8Array, Int16Array, DataView, Math, Number, String, Promise, console,
        fetch: async (url) => {
          if (url.endsWith('manifest.json')) {
            return { ok: true, arrayBuffer: async () => Buffer.from(JSON.stringify({ tiles: ['100_200'], bbox_itm: [100000, 200000, 101000, 201000] })) };
          }
          if (url.includes('/v/100_200')) {
            return { ok: true, arrayBuffer: async () => Buffer.from(JSON.stringify({ o: [100000, 200000], b: [{ i: 'b1', r: [[0, 0, 100, 0, 0, 100]], z: 0, h: 100, s: 10, f: 3, c: 'toString' }] })) };
          }
          return { ok: false, status: 404 };
        },
      };
      ctx.self = ctx;
      vm.runInNewContext(src, ctx);
      const w = await ctx.PDATA.loadWorld({ siteTile: '999_999', siteId: 'missing' });
      bOk = !!w && w.buildings.length === 1 && w.buildings[0].conf === '?';
      w.terrain.push({ key: 'bad', x0: 0, y1: 100, nt: 5, step: 25, z: new Int16Array(2) });
      const g = w.ground(10, 90);
      cOk = g === null;
    } catch (_) {}

    check('F734a_present_data_frozen_root', aOk, aOk ? 'frozen root guarded' : 'threw');
    check('F734b_present_data_proto_conf_siteTile_fallback', bOk, bOk ? 'CONF blocks proto lookup & siteTile 404 falls back' : 'proto leak or crashed on siteTile 404');
    check('F734c_present_data_ground_short_tz', cOk, cOk ? 'world.ground guards short/missing T.z (no NaN)' : 'returned NaN/threw');
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  console.log(`\n=== DEEP HUNT R174 (${PHASE}): ${passed}/${checks.length} ===`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 174, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  process.exit(passed === checks.length ? 0 : 1);
})();
