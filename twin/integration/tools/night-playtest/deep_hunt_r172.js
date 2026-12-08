'use strict';
/**
 * Deep Hunt Round 172 (l029):
 *  F723: maritime/src/ais.js (synced 3x) — deadReckon() clamps extreme sog/lat/lon; ServerProxyAIS.stop() detaches ws & nulls this.ws BEFORE ws.close(); _emit() isolates throwing vessel mmsi getter
 *  F724: maritime/src/boat.js (synced 3x) — createBoat() guards throwing o.params getters & freezes derived; step() guards throwing input getters; tick()/hullSample() clamp extreme heightAt (no Infinity/NaN)
 *  F725: maritime/src/seastate.js (synced 3x) — seaStateFromWind() normalizes extreme fromDeg (1e308 no NaN dirX/dirZ), isolates throwing windVec getters, and isolates throwing opts/swell getters
 *  F726: npc/js/crowd.js (synced 3x) — frozen _root guarded at load; C.create() handles null bake/throwing scene.add & cr.dispose() isolates all GPU disposals; cr.end() survives null randomLook() & frozen shader uniforms
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R172_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh172_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const tag = '?v=' + Date.now();

  // ---- F723: maritime/src/ais.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/ais.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F723a: deadReckon clamps extreme sog (1e308) and out-of-range lat/lon so result stays in [-90,90] & [-180,180]
    try {
      const r1 = mod.deadReckon({ lat: 31.8, lon: 34.65, sog: 1e308, cog: 45, ts: 0 }, 60000);
      const r2 = mod.deadReckon({ lat: 999, lon: -999, sog: 10, cog: 0, ts: 0 }, 10000);
      aOk = Number.isFinite(r1.lat) && Number.isFinite(r1.lon) && Math.abs(r1.lat) <= 90 && Math.abs(r1.lon) <= 180
        && Math.abs(r2.lat) <= 90 && Math.abs(r2.lon) <= 180;
    } catch (_) {}

    // F723b: ServerProxyAIS.stop() detaches handlers & clears this.ws BEFORE ws.close() so sync onclose doesn't emit spurious 'offline'
    try {
      let emittedDuringStop = 0;
      class FakeWS {
        close() { if (this.onclose) this.onclose(); }
      }
      const ais = new mod.ServerProxyAIS('wss://example.test/ais', { WebSocketImpl: FakeWS });
      ais.on((_, st) => { emittedDuringStop++; });
      ais.start();
      emittedDuringStop = 0;
      ais.stop();
      bOk = emittedDuringStop === 0 && ais.ws === null && ais.timer === null;
    } catch (_) {}

    // F723c: AISAdapter._emit() isolates throwing vessel mmsi getter so other vessels still emit
    try {
      const a = new mod.AISAdapter();
      const badV = {}; Object.defineProperty(badV, 'mmsi', { get() { throw new Error('mmsi-boom'); } });
      a._emit([badV, { mmsi: 123456789, lat: 31.8, lon: 34.6 }], 'live');
      cOk = a.vessels.size === 1 && a.vessels.has(123456789);
    } catch (_) {}

    check('F723a_ais_deadReckon_clamped', aOk, aOk ? 'deadReckon clamps extreme sog & lat/lon' : 'overflowed/out-of-range');
    check('F723b_ais_stop_no_spurious_onclose', bOk, bOk ? 'stop detaches ws before close()' : 'spurious onclose emitted');
    check('F723c_ais_emit_throwing_mmsi', cOk, cOk ? '_emit isolates throwing vessel mmsi getter' : 'threw/aborted');
  }

  // ---- F724: maritime/src/boat.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/boat.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F724a: createBoat() survives throwing getter in o.params & freezes derived
    try {
      const badP = {}; Object.defineProperty(badP, 'm', { enumerable: true, get() { throw new Error('m-boom'); } });
      const b = mod.createBoat({ params: badP });
      aOk = !!b && Number.isFinite(b.params.m) && Object.isFrozen(b.derived);
    } catch (_) {}

    // F724b: step() survives throwing getter in input
    try {
      const b = mod.createBoat();
      const badInp = {}; Object.defineProperty(badInp, 'throttle', { get() { throw new Error('thr-boom'); } });
      const s = b.step(0.05, badInp);
      bOk = !!s && Number.isFinite(s.x) && Number.isFinite(s.u);
    } catch (_) {}

    // F724c: tick()/hullSample() clamp extreme heightAt (1e308) so s.y, s.vy, s.pitch, s.roll stay finite
    try {
      const b = mod.createBoat({ heightAt: () => 1e308 });
      b.step(0.05, { throttle: 0.5 });
      cOk = Number.isFinite(b.state.y) && Number.isFinite(b.state.vy) && Number.isFinite(b.state.pitch) && Number.isFinite(b.state.roll);
    } catch (_) {}

    check('F724a_boat_throwing_params_frozen_derived', aOk, aOk ? 'createBoat guards throwing params & freezes derived' : 'threw/mutable');
    check('F724b_boat_step_throwing_input', bOk, bOk ? 'step survives throwing input getters' : 'threw');
    check('F724c_boat_extreme_heightAt_finite', cOk, cOk ? 'tick/hullSample clamp extreme heightAt' : 'overflowed to Infinity/NaN');
  }

  // ---- F725: maritime/src/seastate.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'maritime/src/seastate.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F725a: seaStateFromWind() normalizes extreme fromDeg (1e308) so swell.dirX/dirZ stay finite
    try {
      const st = mod.seaStateFromWind({ x: 8, z: 0 }, { swell: { Hs: 0.6, Tp: 7, fromDeg: 1e308 } });
      aOk = !!st && !!st.swell && Number.isFinite(st.swell.dirX) && Number.isFinite(st.swell.dirZ);
    } catch (_) {}

    // F725b: seaStateFromWind() isolates throwing windVec getters
    try {
      const badW = {}; Object.defineProperty(badW, 'x', { get() { throw new Error('wx-boom'); } });
      const st = mod.seaStateFromWind(badW);
      bOk = !!st && Number.isFinite(st.U10) && Number.isFinite(st.HsTotal);
    } catch (_) {}

    // F725c: seaStateFromWind() isolates throwing opts / opts.swell getters
    try {
      const badS = {}; Object.defineProperty(badS, 'Hs', { get() { throw new Error('hs-boom'); } });
      const badO = {}; Object.defineProperty(badO, 'openFetchM', { get() { throw new Error('of-boom'); } });
      const st1 = mod.seaStateFromWind({ x: 5, z: 0 }, { swell: badS });
      const st2 = mod.seaStateFromWind({ x: 5, z: 0 }, badO);
      cOk = !!st1 && Number.isFinite(st1.HsTotal) && !!st2 && Number.isFinite(st2.HsTotal);
    } catch (_) {}

    check('F725a_seastate_extreme_fromDeg_finite', aOk, aOk ? 'seaStateFromWind normalizes extreme fromDeg' : 'NaN dirX/dirZ');
    check('F725b_seastate_throwing_windVec', bOk, bOk ? 'seaStateFromWind isolates throwing windVec getters' : 'threw');
    check('F725c_seastate_throwing_opts_swell', cOk, cOk ? 'seaStateFromWind isolates throwing opts/swell getters' : 'threw');
  }

  // ---- F726: npc/js/crowd.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'npc/js/crowd.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    function makeMiniThree() {
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} clone(){return new V3(this.x,this.y,this.z);} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} }
      class Q { setFromAxisAngle(){return this;} }
      class M4 { compose(){return this;} multiplyMatrices(){return this;} }
      class Sph { constructor(c,r){this.center=c||new V3();this.radius=r||1;} }
      class Frustum { setFromProjectionMatrix(){} intersectsSphere(){return true;} }
      class Color { copy(){return this;} }
      class Group { constructor(){this.children=[];} add(x){this.children.push(x);} remove(){} }
      class IBA { constructor(a,s){this.array=a;this.itemSize=s;} setUsage(){} setXYZW(){} clearUpdateRanges(){} addUpdateRange(){} }
      class BG { constructor(){this.attributes={position:{},uv:{}};this.index={};} clone(){return new BG();} setAttribute(k,v){this.attributes[k]=v;} dispose(){} }
      class IBG extends BG {}
      class PlaneGeometry extends BG { translate(){} }
      class MLM { constructor(){this.userData={};} dispose(){} }
      class SM { constructor(o){this.uniforms=o.uniforms||{};} dispose(){} }
      class IM { constructor(g,m){this.geometry=g;this.material=m;this.userData={};this.instanceMatrix={setUsage(){},clearUpdateRanges(){},addUpdateRange(){}};this.count=0;} setMatrixAt(){} dispose(){} }
      class Mesh { constructor(g,m){this.geometry=g;this.material=m;this.userData={};} }
      return { Vector3: V3, Quaternion: Q, Matrix4: M4, Sphere: Sph, Frustum, Color, Group, InstancedBufferAttribute: IBA, BufferGeometry: BG, InstancedBufferGeometry: IBG, PlaneGeometry, MeshLambertMaterial: MLM, ShaderMaterial: SM, InstancedMesh: IM, Mesh, DynamicDrawUsage: 1 };
    }

    // F726a: frozen _root does not throw at script load
    try {
      const fr = Object.freeze({ THREE: makeMiniThree() });
      vm.runInNewContext(src, { window: fr, globalThis: fr, Object, Array, Float32Array, Uint16Array, Uint8Array, Math, Number, String, Date, console });
      aOk = true;
    } catch (_) {}

    // F726b: C.create() handles null bake cleanly (disposes surviving body) & cr.dispose() isolates throws
    try {
      const T = makeMiniThree();
      let dispCalls = 0;
      const win = {
        THREE: T,
        ESH_GLTF: {
          GLTFLoader: class {
            setMeshoptDecoder() {}
            async loadAsync() { return { scene: {}, animations: [] }; }
          },
          MeshoptDecoder: {},
        },
      };
      vm.runInNewContext(src, { window: win, globalThis: win, Object, Array, Float32Array, Uint16Array, Uint8Array, Math, Number, String, Date, Promise, console });
      const C = win.NPCCrowd;
      let bakeIdx = 0;
      const mkBody = (throwOnDisp) => ({
        geo: { clone: () => new T.BufferGeometry(), dispose() { if (throwOnDisp) throw new Error('geo-boom'); dispCalls++; } },
        posTex: { dispose() { if (throwOnDisp) throw new Error('pt-boom'); dispCalls++; } },
        nrmTex: { dispose() { dispCalls++; } },
        clips: { idle: { row: 0, frames: 4, fps: 8, nom: 0 } },
        VW: 64, RPF: 1, ms: 1, gpuBytes: 100,
      });
      // First: second bake returns null -> create() returns null & disposes body[0]
      C.bake = () => (++bakeIdx === 1 ? mkBody(false) : null);
      const rNull = await C.create({ scene: new T.Group() });
      const leakedFirst = dispCalls < 3;
      // Second: both succeed, then dispose() throws on body[0] and scene.remove -> body[1] & far still disposed
      dispCalls = 0; bakeIdx = 0;
      C.bake = () => mkBody(++bakeIdx === 1);
      const sc = new T.Group(); sc.remove = () => { throw new Error('rm-boom'); };
      const cr = await C.create({ scene: sc });
      let farDisp = 0;
      cr.far.geometry.dispose = () => { throw new Error('fg-boom'); };
      cr.far.material.dispose = () => { farDisp++; };
      cr.dispose();
      bOk = rNull === null && !leakedFirst && dispCalls >= 4 && farDisp === 1;
    } catch (_) {}

    // F726c: cr.end() survives null C.randomLook() (missing NPCLife) & vatMaterial.onBeforeCompile survives frozen shader
    try {
      const T = makeMiniThree();
      const win = {
        THREE: T,
        ESH_GLTF: {
          GLTFLoader: class { setMeshoptDecoder() {} async loadAsync() { return { scene: {}, animations: [] }; } },
          MeshoptDecoder: {},
        },
      };
      vm.runInNewContext(src, { window: win, globalThis: win, Object, Array, Float32Array, Uint16Array, Uint8Array, Math, Number, String, Date, Promise, console });
      const C = win.NPCCrowd;
      C.bake = () => ({
        geo: new T.BufferGeometry(), posTex: { dispose() {} }, nrmTex: { dispose() {} },
        clips: { idle: { row: 0, frames: 4, fps: 8, nom: 0 } },
        VW: 64, RPF: 1, ms: 1, gpuBytes: 100,
      });
      const cr = await C.create({ scene: new T.Group() });
      cr.begin();
      cr.push({ x: 5, y: 0, z: 5, heading: 0, anim: 'idle', speed: 0, seed: 7 }); // no look, no NPCLife!
      cr.end({ position: { x: 0, y: 2, z: 0 }, updateMatrixWorld() {}, projectionMatrix: {}, matrixWorldInverse: {} }, 0.016);
      // Also test frozen shader in onBeforeCompile
      cr.mesh[0].material.onBeforeCompile(Object.freeze({ uniforms: Object.freeze({}), vertexShader: null, fragmentShader: null }));
      cr.dispose();
      cOk = true;
    } catch (_) {}

    check('F726a_crowd_frozen_root', aOk, aOk ? 'frozen _root guarded at load' : 'threw on frozen _root');
    check('F726b_crowd_create_null_bake_dispose_isolated', bOk, bOk ? 'create handles null bake & dispose isolates GPU throws' : 'threw/leaked');
    check('F726c_crowd_end_null_look_frozen_shader', cOk, cOk ? 'end survives missing NPCLife & frozen onBeforeCompile shader' : 'threw');
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  console.log(`\n=== DEEP HUNT R172 (${PHASE}): ${passed}/${checks.length} ===`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 172, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  process.exit(passed === checks.length ? 0 : 1);
})();
