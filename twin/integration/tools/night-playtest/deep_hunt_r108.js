/* Deep Hunt Round 108 (F467-F470):
 *   F467: twin/maritime/src/port.js (x3) — partial THREE guard, null pts & grid.cs<=0 infinite loop guard, post-dispose update() & throwing seaHeight isolation
 *   F468: twin/maritime/src/traffic.js (x3) — partial THREE guard, null marina pts & throwing llToScene isolation, post-dispose update()/setAIS() no-op
 *   F469: twin/physics/src/shadow.js (sync-copies) — overflow NaN/Infinity guards in shadowFromSun, projectToGround, penumbraWidth, heightFromShadow, shadowPolygon
 *   F470: twin/physics/src/wind.js (sync-copies) — makeRng(Symbol), building rot Symbol crash, frozen out in W.at() & speed10/dt clamping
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

function makeMockThree() {
  class V { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} }
  class C { constructor(){this.r=1;this.g=1;this.b=1;} setRGB(r,g,b){this.r=r;this.g=g;this.b=b;return this;} }
  class BA { constructor(a,s){this.array=a;this.itemSize=s;this.count=Math.floor(a.length/s);this.needsUpdate=false;} }
  class BG { constructor(){this.attributes={position:new BA(new Float32Array(9),3),normal:new BA(new Float32Array(9),3)};} setAttribute(k,v){this.attributes[k]=v;} setIndex(i){this.index=i;} clone(){return new BG();} applyMatrix4(){return this;} rotateX(){return this;} translate(){return this;} computeVertexNormals(){} computeBoundingSphere(){} computeBoundingBox(){} dispose(){} }
  class Obj { constructor(){this.children=[];this.position=new V();this.rotation=new V();this.scale=new V(1,1,1);this.matrix={};} add(c){this.children.push(c);c.parent=this;} remove(c){const i=this.children.indexOf(c);if(i>=0)this.children.splice(i,1);} traverse(fn){fn(this);this.children.forEach(c=>c.traverse&&c.traverse(fn));} updateMatrix(){} rotateX(){} rotateY(){} rotateZ(){} }
  return {
    Matrix4: class{compose(){}}, Quaternion: class{setFromEuler(){}}, Euler: class{set(){}}, Vector3: V, Color: C,
    BufferGeometry: BG, BufferAttribute: BA, Float32BufferAttribute: class extends BA{constructor(a,s){super(new Float32Array(a),s);}},
    InstancedBufferAttribute: BA, BoxGeometry: BG, CylinderGeometry: BG, ConeGeometry: BG, SphereGeometry: BG, PlaneGeometry: BG,
    Group: Obj, Object3D: Obj, Mesh: class extends Obj{constructor(g,m){super();this.geometry=g;this.material=m;}},
    ShaderMaterial: class{constructor(o){this.uniforms=o.uniforms||{};} dispose(){}},
    MeshLambertMaterial: class{constructor(){this.onBeforeCompile=()=>{};} dispose(){}},
    MeshPhongMaterial: class{dispose(){}},
    InstancedMesh: class extends Obj{constructor(g,m,c){super();this.geometry=g;this.material=m;this.count=c;this.isInstancedMesh=true;this.instanceMatrix={count:c,setUsage(){},needsUpdate:false};} setMatrixAt(){this._sets=(this._sets||0)+1;} setCol(){} dispose(){}},
    DynamicDrawUsage: 1, DoubleSide: 2, SRGBColorSpace: 'srgb',
  };
}

(async () => {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });
  const q = '?r108=' + Date.now();

  // ---------- F467: maritime/src/port.js ----------
  {
    const pt = await import(pathToFileURL(path.join(TWIN, 'maritime', 'src', 'port.js')).href + q);
    let aOk = false;
    try {
      aOk = pt.createPort({}, { grid: { nx: 2, nz: 2, cs: 10, x0: 0, z0: 0, depth: new Float32Array(4), dist: new Float32Array(4), atten: new Float32Array(4), shelter: new Float32Array(4) } }) === null;
    } catch (_e) { aOk = false; }
    check('F467a_port_partial_three', aOk, { aOk });

    let bOk = false;
    try {
      const T = makeMockThree();
      const grid = { nx: 4, nz: 4, cs: 0, x0: 0, z0: 0, depth: new Float32Array(16).fill(-2), dist: new Float32Array(16), atten: new Float32Array(16), shelter: new Float32Array(16) };
      const p = pt.createPort(T, {
        grid,
        features: [
          { kind: 'breakwater', pts: null },
          { kind: 'pier', pts: [null, [0, 0]] },
          { kind: 'basin', pts: [null, [10, 10]] },
          { kind: 'port_area', pts: [[0, 0], [50, 0], [50, 50], [0, 50]] }, // cs=0 would infinite loop!
        ],
      });
      bOk = !!p && !!p.group;
      if (p) p.dispose();
    } catch (_e) { bOk = false; }
    check('F467b_port_null_pts_and_zero_cs', bOk, { bOk });

    let cOk = false;
    try {
      const T = makeMockThree();
      const grid = { nx: 4, nz: 4, cs: 10, x0: 0, z0: 0, depth: new Float32Array(16).fill(5), dist: new Float32Array(16), atten: new Float32Array(16), shelter: new Float32Array(16) };
      let calls = 0;
      const p = pt.createPort(T, {
        grid,
        features: [{ kind: 'buoy', pts: [[10, 10]] }],
        seaHeight: () => { calls++; throw new Error('sea-fail'); },
      });
      p.update(1);
      const beforeDisposeCalls = calls;
      p.dispose();
      p.update(2);
      cOk = beforeDisposeCalls > 0 && calls === beforeDisposeCalls;
    } catch (_e) { cOk = false; }
    check('F467c_port_post_dispose_and_seaHeight', cOk, { cOk });
  }

  // ---------- F468: maritime/src/traffic.js ----------
  {
    const tr = await import(pathToFileURL(path.join(TWIN, 'maritime', 'src', 'traffic.js')).href + q);
    let aOk = false;
    try {
      aOk = tr.createTraffic({}) === null;
    } catch (_e) { aOk = false; }
    check('F468a_traffic_partial_three', aOk, { aOk });

    let bOk = false;
    try {
      const T = makeMockThree();
      const tf = tr.createTraffic(T, {
        features: [{ kind: 'marina', pts: [null, [100, 100]] }],
        llToScene: () => { throw new Error('proj-fail'); },
      });
      tf.setAIS([{ mmsi: 1, lat: 31.8, lon: 34.6 }], 'live');
      bOk = !!tf && tf.aisStatus === 'live';
      tf.dispose();
    } catch (_e) { bOk = false; }
    check('F468b_traffic_null_marina_and_llToScene', bOk, { bOk });

    let cOk = false;
    try {
      const T = makeMockThree();
      const tf = tr.createTraffic(T, { features: [] });
      tf.update(1, { x: 1, z: 0 });
      tf.dispose();
      tf.wakes.instanceMatrix.needsUpdate = false;
      tf.update(2, { x: 1, z: 0 });
      cOk = tf.wakes.instanceMatrix.needsUpdate === false;
    } catch (_e) { cOk = false; }
    check('F468c_traffic_post_dispose_noop', cOk, { cOk });
  }

  // ---------- F469: physics/src/shadow.js ----------
  {
    const sh = await import(pathToFileURL(path.join(TWIN, 'physics', 'src', 'shadow.js')).href + q);
    let aOk = false;
    try {
      const r = sh.shadowFromSun(1e308, { elevation: 10, azimuth: 180 });
      aOk = r === null || (Number.isFinite(r.length) && Number.isFinite(r.dx) && Number.isFinite(r.dz));
    } catch (_e) { aOk = false; }
    check('F469a_shadow_overflow_fromSun', aOk, { aOk });

    let bOk = false;
    try {
      const p = sh.projectToGround({ x: 1e308, y: 1e308, z: 0 }, { x: 0, y: 1e-3, z: 1 }, 0);
      const pw = sh.penumbraWidth(1e308, 89.9);
      bOk = (p === null || (Number.isFinite(p.x) && Number.isFinite(p.z))) && Number.isFinite(pw);
    } catch (_e) { bOk = false; }
    check('F469b_shadow_project_penumbra_finite', bOk, { bOk });

    let cOk = false;
    try {
      const sp = sh.shadowPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], 1e308, { x: 0.5, y: 1e-3, z: 0.5 });
      let hThrownOrFinite = false;
      try {
        const h = sh.heightFromShadow(1e308, new Date('2026-06-21T10:00:00Z'), 31.8, 34.65);
        hThrownOrFinite = Number.isFinite(h.h) && Number.isFinite(h.sigma);
      } catch (_e) { hThrownOrFinite = true; }
      cOk = (sp === null || sp.every(pt => Number.isFinite(pt[0]) && Number.isFinite(pt[1]))) && hThrownOrFinite;
    } catch (_e) { cOk = false; }
    check('F469c_shadow_polygon_height_finite', cOk, { cOk });
  }

  // ---------- F470: physics/src/wind.js ----------
  {
    const wd = await import(pathToFileURL(path.join(TWIN, 'physics', 'src', 'wind.js')).href + q);
    let aOk = false;
    try {
      const r = wd.makeRng(Symbol('s'));
      const w = wd.createWind({ seed: Symbol('s') });
      aOk = Number.isFinite(r.uniform()) && !!w;
    } catch (_e) { aOk = false; }
    check('F470a_wind_rng_symbol', aOk, { aOk });

    let bOk = false;
    try {
      const w = wd.createWind({ buildings: [{ x: 0, z: 0, sx: 10, sz: 10, h: 20, rot: Symbol('r') }] });
      const v = w.at(15, 5, 0);
      bOk = Number.isFinite(v.x) && Number.isFinite(v.z) && Number.isFinite(v.speed);
    } catch (_e) { bOk = false; }
    check('F470b_wind_building_rot_symbol', bOk, { bOk });

    let cOk = false;
    try {
      const w = wd.createWind({ speed10: 1e308 });
      w.step(1e308, 10);
      const v = w.at(0, 10, 0, Object.freeze({}));
      cOk = Number.isFinite(v.x) && Number.isFinite(v.speed) && v.speed < 1000 && Number.isFinite(w.gustState().t);
    } catch (_e) { cOk = false; }
    check('F470c_wind_frozen_out_and_clamp', cOk, { cOk });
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
      await page.evaluate(() => { const b = document.getElementById('go'); if (b) b.click(); });
      await page.waitForTimeout(3000);
      const liveOk = await page.evaluate(() => ({
        hasWorld: !!(window.YZW && YZW.world && YZW.world.player),
        hasPort: !!(window.YZW && YZW.world && YZW.world.scene && YZW.world.scene.getObjectByName('maritime-port')),
      }));
      await page.screenshot({ path: path.join(SHOTS, 'dh108_world_after.jpg'), type: 'jpeg', quality: 65 });
      check('LIVE_world_clean', liveOk.hasWorld && errs.length === 0, { ...liveOk, errs });
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const findings = results.length - passed;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R108_RESULTS.json'), JSON.stringify({ mode: MODE, passed, total: results.length, findings, errs, results }, null, 2));
  console.log(`DEEP_HUNT_R108 (${MODE}): PASS=${passed}/${results.length} FINDINGS=${findings} ERRS=${errs.length}`);
  if (findings > 0 && MODE === 'after') {
    for (const r of results.filter(x => !x.pass)) console.log('  FAIL:', r.id, JSON.stringify(r.detail));
    process.exit(1);
  }
})();
