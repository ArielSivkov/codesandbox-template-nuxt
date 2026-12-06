/* Deep Hunt Round 107 (F463-F466):
 *   F463: twin/maritime/src/seastate.js (x3) — beaufort(Symbol/NaN), fetchLimited(10, Infinity) fully developed, seaStateFromWind huge vector unit dir
 *   F464: twin/maritime/src/waves.js (x3) — rng(Symbol), phasesAt frozen/short out, displace/solve/normal/surfaceVelocity frozen out & normal(Symbol)
 *   F465: twin/maritime/src/boat.js (x3) — freeze SPEEDBOAT, isolate throwing heightAt/solid/depthAt & Symbol depthAt, safe t overflow + place() reset
 *   F466: twin/maritime/src/beach.js (x3) — partial THREE guard, null vertices in exclude poly & missing grid.knownAt, post-dispose update() no-op
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const TWIN = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright'),
    'playwright',
  ]) { try { return require(p); } catch (_e) {} }
  throw new Error('playwright not found');
}

function serveDir(dir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.gz': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    let fp = path.join(dir, u === '/' ? 'index.html' : u);
    if (!fp.startsWith(dir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(fp).toLowerCase();
    const h = { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
    if (ext === '.gz') h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h);
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, port: srv.address().port })));
}

(async () => {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });
  const q = '?r107=' + Date.now();

  // ---------- F463: maritime/src/seastate.js ----------
  {
    const ss = await import(pathToFileURL(path.join(TWIN, 'maritime', 'src', 'seastate.js')).href + q);
    let aOk = false;
    try {
      aOk = ss.beaufort(Symbol('u')) === 0 && ss.beaufort(NaN) === 0 && ss.beaufort(Infinity) === 12;
    } catch (_e) { aOk = false; }
    check('F463a_seastate_beaufort_symbol', aOk, { aOk });

    let bOk = false;
    try {
      const fl = ss.fetchLimited(10, Infinity);
      bOk = fl && fl.fullyDeveloped === true && fl.Hs > 1.0 && Number.isFinite(fl.Hs) && Number.isFinite(fl.Tp);
    } catch (_e) { bOk = false; }
    check('F463b_seastate_infinite_fetch', bOk, { bOk });

    let cOk = false;
    try {
      const st = ss.seaStateFromWind({ x: 1.5e308, z: 1.5e308 });
      const mag = Math.hypot(st.wind.dirX, st.wind.dirZ);
      cOk = Number.isFinite(mag) && Math.abs(mag - 1) < 1e-6;
    } catch (_e) { cOk = false; }
    check('F463c_seastate_huge_wind_unit_dir', cOk, { cOk });
  }

  // ---------- F464: maritime/src/waves.js ----------
  {
    const wv = await import(pathToFileURL(path.join(TWIN, 'maritime', 'src', 'waves.js')).href + q);
    let aOk = false;
    try {
      const r = wv.rng(Symbol('s'));
      const ws = wv.buildWaveSet({ wind: { Hs: 1, Tp: 6, dirX: 1, dirZ: 0 }, seed: Symbol('s') });
      aOk = Number.isFinite(r()) && ws && ws.waves.length > 0;
    } catch (_e) { aOk = false; }
    check('F464a_waves_rng_symbol', aOk, { aOk });

    let bOk = false;
    try {
      const ws = wv.buildWaveSet({ wind: { Hs: 1, Tp: 6, dirX: 1, dirZ: 0 } });
      const p1 = wv.phasesAt(ws, 1.5, Object.freeze([]));
      const p2 = wv.phasesAt(ws, 1.5, new Float64Array(1));
      const p3 = wv.phasesAt(ws, 1.5, 42);
      bOk = p1.length === ws.waves.length && p2.length === ws.waves.length && p3.length === ws.waves.length;
    } catch (_e) { bOk = false; }
    check('F464b_waves_phasesAt_out', bOk, { bOk });

    let cOk = false;
    try {
      const ws = wv.buildWaveSet({ wind: { Hs: 1, Tp: 6, dirX: 1, dirZ: 0 } });
      const surf = wv.createSurface(ws);
      const d = surf.displace(0, 0, 0, Object.freeze({}));
      const s = surf.solve(0, 0, 0, Object.freeze({}));
      const n1 = surf.normal(Symbol('x'), Symbol('z'), 0, 0.35, Object.freeze({}));
      const v1 = surf.surfaceVelocity(0, 0, 0, Object.freeze({}));
      cOk = Number.isFinite(d.y) && Number.isFinite(s.y) && Number.isFinite(n1.y) && Number.isFinite(v1.x);
    } catch (_e) { cOk = false; }
    check('F464c_waves_surface_frozen_symbol', cOk, { cOk });
  }

  // ---------- F465: maritime/src/boat.js ----------
  {
    const bt = await import(pathToFileURL(path.join(TWIN, 'maritime', 'src', 'boat.js')).href + q);
    check('F465a_boat_freeze', Object.isFrozen(bt.SPEEDBOAT), { frozen: Object.isFrozen(bt.SPEEDBOAT) });

    let bOk = false;
    try {
      const b1 = bt.createBoat({
        heightAt: () => { throw new Error('h-fail'); },
        solid: () => { throw new Error('s-fail'); },
        depthAt: () => Symbol('d'),
      });
      b1.step(0.05, { throttle: 0.8, steer: 0.2 });
      const b2 = bt.createBoat({ depthAt: () => { throw new Error('d-fail'); } });
      b2.step(0.05, { throttle: 0.5 });
      bOk = Number.isFinite(b1.state.y) && b1.state.grounded === false && Number.isFinite(b2.state.x);
    } catch (_e) { bOk = false; }
    check('F465b_boat_callback_isolation', bOk, { bOk });

    let cOk = false;
    try {
      const b = bt.createBoat({ t: 1e15 });
      const x0 = b.state.x;
      b.step(0.1, { throttle: 1 });
      const moved = Math.hypot(b.state.x - x0, b.state.z) > 0;
      b.state.bumped = 0.5; b.state.grounded = true; b.state.airborne = true;
      b.place(10, 20, 0, 1e15);
      cOk = moved && b.state.bumped === 0 && b.state.grounded === false && b.state.airborne === false && Number.isSafeInteger(b.state.ticks);
    } catch (_e) { cOk = false; }
    check('F465c_boat_time_overflow_place_reset', cOk, { cOk });
  }

  // ---------- F466: maritime/src/beach.js ----------
  {
    const bc = await import(pathToFileURL(path.join(TWIN, 'maritime', 'src', 'beach.js')).href + q);
    let aOk = false;
    try {
      const r = bc.createBeach({}, { grid: { nx: 2, nz: 2, cs: 10, x0: 0, z0: 0, depth: new Float32Array(4), dist: new Float32Array(4) } });
      aOk = r === null;
    } catch (_e) { aOk = false; }
    check('F466a_beach_partial_three', aOk, { aOk });

    let bOk = false;
    try {
      class V { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} }
      class C { constructor(){this.r=1;this.g=1;this.b=1;} }
      class BA { constructor(a,s){this.array=a;this.itemSize=s;this.count=Math.floor(a.length/s);} }
      class BG { constructor(){this.attributes={position:new BA(new Float32Array(9),3),normal:new BA(new Float32Array(9),3)};} setAttribute(k,v){this.attributes[k]=v;} setIndex(i){this.index=i;} clone(){return new BG();} applyMatrix4(){return this;} computeVertexNormals(){} computeBoundingSphere(){} computeBoundingBox(){} dispose(){} }
      class Obj { constructor(){this.children=[];this.position=new V();this.rotation=new V();this.scale=new V(1,1,1);this.matrix={};} add(c){this.children.push(c);c.parent=this;} remove(c){const i=this.children.indexOf(c);if(i>=0)this.children.splice(i,1);} traverse(fn){fn(this);this.children.forEach(c=>c.traverse&&c.traverse(fn));} updateMatrix(){} }
      const T = { Matrix4: class{compose(){}}, Quaternion: class{setFromEuler(){}}, Euler: class{set(){}}, Vector3: V, Color: C, BufferGeometry: BG, BufferAttribute: BA, Float32BufferAttribute: class extends BA{constructor(a,s){super(new Float32Array(a),s);}}, InstancedBufferAttribute: BA, BoxGeometry: BG, CylinderGeometry: BG, ConeGeometry: BG, SphereGeometry: BG, Group: Obj, Object3D: Obj, Mesh: class extends Obj{constructor(g,m){super();this.geometry=g;this.material=m;}}, ShaderMaterial: class{constructor(o){this.uniforms=o.uniforms||{};} dispose(){}}, MeshLambertMaterial: class{dispose(){}}, InstancedMesh: class extends Obj{constructor(g,m,c){super();this.geometry=g;this.material=m;this.count=c;this.isInstancedMesh=true;this.instanceMatrix={setUsage(){},needsUpdate:false};} setMatrixAt(){} dispose(){}}, DynamicDrawUsage: 1, DoubleSide: 2 };
      // Simple grid with coast contour > 600m
      const nx = 40, nz = 40, cs = 30;
      const depth = new Float32Array(nx * nz), dist = new Float32Array(nx * nz), atten = new Float32Array(nx * nz), shelter = new Float32Array(nx * nz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { depth[j * nx + i] = (i - 20) * 0.5; dist[j * nx + i] = Math.abs(i - 20) * cs; }
      const gridNoKnown = { nx, nz, cs, x0: 0, z0: 0, depth, dist, atten, shelter }; // missing knownAt!
      const res = bc.createBeach(T, { grid: gridNoKnown, exclude: [[null, [0, 0], [10, 10], undefined]] });
      bOk = !!res && !!res.group;
      if (res) res.dispose();
    } catch (_e) { bOk = false; }
    check('F466b_beach_null_poly_missing_knownAt', bOk, { bOk });

    let cOk = false;
    try {
      class V { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} }
      class C { constructor(){this.r=1;this.g=1;this.b=1;} }
      class BA { constructor(a,s){this.array=a;this.itemSize=s;this.count=Math.floor(a.length/s);} }
      class BG { constructor(){this.attributes={position:new BA(new Float32Array(9),3),normal:new BA(new Float32Array(9),3)};} setAttribute(k,v){this.attributes[k]=v;} setIndex(i){this.index=i;} clone(){return new BG();} applyMatrix4(){return this;} computeVertexNormals(){} computeBoundingSphere(){} computeBoundingBox(){} dispose(){} }
      class Obj { constructor(){this.children=[];this.position=new V();this.rotation=new V();this.scale=new V(1,1,1);this.matrix={};} add(c){this.children.push(c);c.parent=this;} remove(c){const i=this.children.indexOf(c);if(i>=0)this.children.splice(i,1);} traverse(fn){fn(this);this.children.forEach(c=>c.traverse&&c.traverse(fn));} updateMatrix(){} }
      const T = { Matrix4: class{compose(){}}, Quaternion: class{setFromEuler(){}}, Euler: class{set(){}}, Vector3: V, Color: C, BufferGeometry: BG, BufferAttribute: BA, Float32BufferAttribute: class extends BA{constructor(a,s){super(new Float32Array(a),s);}}, InstancedBufferAttribute: BA, BoxGeometry: BG, CylinderGeometry: BG, ConeGeometry: BG, SphereGeometry: BG, Group: Obj, Object3D: Obj, Mesh: class extends Obj{constructor(g,m){super();this.geometry=g;this.material=m;}}, ShaderMaterial: class{constructor(o){this.uniforms=o.uniforms||{};} dispose(){}}, MeshLambertMaterial: class{dispose(){}}, InstancedMesh: class extends Obj{constructor(g,m,c){super();this.geometry=g;this.material=m;this.count=c;this.isInstancedMesh=true;this.instanceMatrix={setUsage(){},needsUpdate:false};} setMatrixAt(){} dispose(){}}, DynamicDrawUsage: 1, DoubleSide: 2 };
      const nx = 40, nz = 40, cs = 30;
      const depth = new Float32Array(nx * nz), dist = new Float32Array(nx * nz), atten = new Float32Array(nx * nz), shelter = new Float32Array(nx * nz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { depth[j * nx + i] = (i - 20) * 0.5; dist[j * nx + i] = Math.abs(i - 20) * cs; }
      const grid = { nx, nz, cs, x0: 0, z0: 0, depth, dist, atten, shelter, knownAt: () => true };
      const res = bc.createBeach(T, { grid });
      res.update(5);
      res.dispose();
      res.update(99);
      cOk = res.shore && res.shore.material.uniforms.uTime.value === 5;
    } catch (_e) { cOk = false; }
    check('F466c_beach_post_dispose_noop', cOk, { cOk });
  }

  // ---------- LIVE PLAYWRIGHT CHECK (after mode only) ----------
  let errs = [];
  if (MODE === 'after') {
    const { chromium } = findPW();
    const { srv, port } = await serveDir(TWIN);
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      page.on('pageerror', e => errs.push(String(e)));
      page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
      await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.data && YZW.world.data.W && document.getElementById('go'), null, { timeout: 35000 });
      await page.click('#go').catch(() => {});
      await page.waitForTimeout(3000);
      const liveOk = await page.evaluate(() => ({
        hasWorld: !!(window.YZW && YZW.world && YZW.world.player),
        hasOcean: !!(window.YZW && YZW.world && YZW.world.scene && YZW.world.scene.getObjectByName('maritime-ocean')),
      }));
      await page.screenshot({ path: path.join(SHOTS, 'dh107_world_after.jpg'), type: 'jpeg', quality: 65 });
      check('LIVE_world_clean', liveOk.hasWorld && errs.length === 0, { ...liveOk, errs });
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const findings = results.length - passed;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R107_RESULTS.json'), JSON.stringify({ mode: MODE, passed, total: results.length, findings, errs, results }, null, 2));
  console.log(`DEEP_HUNT_R107 (${MODE}): PASS=${passed}/${results.length} FINDINGS=${findings} ERRS=${errs.length}`);
  if (findings > 0 && MODE === 'after') {
    for (const r of results.filter(x => !x.pass)) console.log('  FAIL:', r.id, JSON.stringify(r.detail));
    process.exit(1);
  }
})();
