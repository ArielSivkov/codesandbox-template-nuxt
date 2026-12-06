'use strict';
// Deep Hunt Round 101 (F439-F442):
// F439: twin/maritime/src/geom.js (synced 3x: maritime/src, integration/world/mods, preview/world/mods)
// F440: twin/maritime/src/grid.js (synced 3x)
// F441: twin/maritime/src/ocean.js (synced 3x)
// F442: twin/buildings/src/interiors.js (synced 3x)
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R101_RESULTS.json');
const AFTER = process.argv.includes('--after');

const checks = [];
const findings = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail: String(detail || '') });
  if (!ok) findings.push({ id: name, msg: name, detail: String(detail || '') });
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) { try { return require(p); } catch (e) {} }
  throw new Error('playwright not found');
}

function serveStatic(rootDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(rootDir, decodeURIComponent(u === '/' ? '/integration/world/index.html' : u));
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

function makeFakeThree() {
  const stats = { geoDisp: 0, matDisp: 0, texDisp: 0, texCreated: 0 };
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; return this; } }
  class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
  class Vec4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; this.w = a[o + 3]; return this; } }
  class Euler { set() { return this; } }
  class Quat { setFromEuler() { return this; } }
  class Mat4 { compose() { return this; } }
  class Color { constructor(c) { this.isColor = true; this.r = 1; this.g = 1; this.b = 1; this._c = c; } }
  class Sphere { constructor(c, r) { this.center = c; this.radius = r; } }
  class Attr { constructor(a, n) { this.array = a instanceof Float32Array ? a : new Float32Array(a); this.itemSize = n; this.count = this.array.length / n; this.needsUpdate = false; } }
  class Geo {
    constructor() { this.attributes = {}; this.index = null; this._disposed = false; }
    setAttribute(k, a) { this.attributes[k] = a; }
    setIndex(idx) { this.index = { count: idx.length, array: idx }; }
    applyMatrix4() { return this; }
    computeVertexNormals() { const n = this.attributes.position ? this.attributes.position.count : 0; this.attributes.normal = new Attr(new Float32Array(n * 3), 3); }
    computeBoundingSphere() {}
    computeBoundingBox() {}
    clone() { const g = new Geo(); for (const k of Object.keys(this.attributes)) { const a = this.attributes[k]; g.attributes[k] = new Attr(new Float32Array(a.array), a.itemSize); } g.index = this.index; return g; }
    toNonIndexed() { return this.clone(); }
    dispose() { stats.geoDisp++; this._disposed = true; }
  }
  class BoxGeo extends Geo { constructor(w, h, d) { super(); this.setAttribute('position', new Attr(new Float32Array(24), 3)); this.computeVertexNormals(); } }
  class Mat { constructor(o = {}) { Object.assign(this, o); } dispose() { stats.matDisp++; } }
  class Tex { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; stats.texCreated++; } dispose() { stats.texDisp++; } }
  class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.parent = null; this.children = []; } add(c) { c.parent = this; this.children.push(c); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } } }
  class InstMesh extends Mesh { constructor(g, m, c) { super(g, m); this.count = c; this.instanceMatrix = { setUsage() {} }; } }
  return {
    stats,
    Vector2: Vec2, Vector3: Vec3, Vector4: Vec4, Euler, Quaternion: Quat, Matrix4: Mat4, Color, Sphere,
    BufferAttribute: Attr, Float32BufferAttribute: Attr, InstancedBufferAttribute: Attr,
    BufferGeometry: Geo, BoxGeometry: BoxGeo, CylinderGeometry: BoxGeo, ConeGeometry: BoxGeo, SphereGeometry: BoxGeo,
    MeshLambertMaterial: Mat, ShaderMaterial: Mat, DataTexture: Tex, Mesh, Group: Mesh, InstancedMesh: InstMesh,
    DoubleSide: 2, DynamicDrawUsage: 1, RGBAFormat: 1, RGFormat: 2, FloatType: 3, RepeatWrapping: 4, LinearFilter: 5, LinearMipmapLinearFilter: 6, NearestFilter: 7, NoColorSpace: 8,
  };
}

function same3(rel) {
  const a = fs.readFileSync(path.join(ROOT, rel));
  for (const m of ['integration/world/mods', 'preview/world/mods']) {
    const b = fs.readFileSync(path.join(ROOT, m, rel));
    if (Buffer.compare(a, b) !== 0) return false;
  }
  return true;
}

async function runStatic() {
  const q = '?t=' + Date.now();
  const geomMod = await import(pathToFileURL(path.join(ROOT, 'maritime/src/geom.js')).href + q);
  const gridMod = await import(pathToFileURL(path.join(ROOT, 'maritime/src/grid.js')).href + q);
  const oceanMod = await import(pathToFileURL(path.join(ROOT, 'maritime/src/ocean.js')).href + q);
  const intPath = path.join(ROOT, 'buildings/src/interiors.js');
  delete require.cache[require.resolve(intPath)];
  const intMod = require(intPath);

  const T = makeFakeThree();

  // === F439: maritime/src/geom.js ===
  // F439a: containerShip / tanker / yacht / lighthouse clamp extreme/NaN dimensions (no OOM loop)
  let f439a = false;
  try {
    const kit = geomMod.makeKit(T);
    const s1 = kit.containerShip(50000, 30, 14);
    const s2 = kit.tanker(50000, 32, 15);
    const s3 = kit.lighthouse(NaN);
    const s4 = kit.yacht(-5, NaN, true, 999999);
    const pNull = kit.part(null, 0xffffff);
    f439a = !!(s1 && s1.attributes.position.count < 50000 && s2 && s2.attributes.position.count < 50000
      && s3 && s3.attributes.position.count > 0 && s4 && s4.attributes.position.count < 50000 && pNull === null);
  } catch (e) { f439a = false; }
  check('F439a_geom_ship_dimensions_and_part_null_guard', f439a, 'geom.js clamps containerShip/tanker/yacht/lighthouse dimensions against OOM/NaN and guards part(null)');

  // F439b: tintMaterial guards null/partial T and null shader in onBeforeCompile
  let f439b = false;
  try {
    const mNull = geomMod.tintMaterial(null);
    const mPart = geomMod.tintMaterial({});
    const mOk = geomMod.tintMaterial(T, null);
    mOk.onBeforeCompile(null);
    f439b = mNull === null && mPart === null && !!mOk;
  } catch (e) { f439b = false; }
  check('F439b_geom_tintMaterial_guards', f439b, 'geom.js tintMaterial guards null/partial THREE and null shader callback');

  // F439c: instanced caps count against OOM & makeKit guards partial T + 3x sync
  let f439c = false;
  try {
    const kPart = geomMod.makeKit({});
    const g0 = new T.BoxGeometry(1, 1, 1);
    const im = geomMod.instanced(T, g0, new T.MeshLambertMaterial(), 250000);
    f439c = kPart === null && !!im && im.count <= 100000 && same3('maritime/src/geom.js');
  } catch (e) { f439c = false; }
  check('F439c_geom_instanced_oom_cap_and_sync', f439c, 'geom.js caps instanced count <= 100000, guards partial THREE in makeKit, and syncs 3x');

  // === F440: maritime/src/grid.js ===
  // F440a: fillFromTiles and buildGrid cap nx*nz and profile LMAX against OOM + validate integers/finite origin
  let f440a = false;
  try {
    const r1 = gridMod.fillFromTiles([], { E0: 0, N1: 0, nx: 3000, nz: 3000, cs: 25 });
    const r2 = gridMod.fillFromTiles([], { E0: NaN, N1: 0, nx: 4, nz: 4, cs: 25 });
    const r3 = gridMod.buildGrid({ x0: 0, z0: 0, nx: 3000, nz: 3000, cs: 25, classify: () => ({ land: false, h: 0 }) });
    const r4 = gridMod.buildGrid({ x0: 0, z0: 0, nx: 4, nz: 4, cs: 25, classify: () => ({ land: false, h: 0 }), profile: [[0, 0], [500000, 500]] });
    f440a = r1 === null && r2 === null && r3 === null && !!r4 && r4.depth.length === 16;
  } catch (e) { f440a = false; }
  check('F440a_grid_oom_caps_and_origin_validation', f440a, 'grid.js caps nx*nz and profile LMAX against OOM and validates finite origin/integer dims');

  // F440b: decodeTerrainBin rejects nt=0/step=0/nt>4096 and terrainSampler guards short z array
  let f440b = false;
  try {
    const ab = new ArrayBuffer(20);
    const dv = new DataView(ab);
    dv.setUint8(0, 89); dv.setUint8(1, 90); dv.setUint8(2, 84); dv.setUint8(3, 49); // YZT1
    dv.setUint16(14, 0, true); dv.setUint16(18, 0, true); // nt=0, step=0
    let threw = false;
    try { gridMod.decodeTerrainBin(new Uint8Array(ab)); } catch (_) { threw = true; }
    const samp = gridMod.terrainSampler([{ tx: 0, ty: 0, nt: 41, step: 25, z: new Int16Array(2) }]);
    const sRes = samp(500, 500);
    f440b = threw && sRes && (sRes.state === 'unknown-sea' || sRes.state === 'unknown-land');
  } catch (e) { f440b = false; }
  check('F440b_grid_decodeTerrainBin_and_sampler_bounds', f440b, 'grid.js rejects nt=0/step=0 in decodeTerrainBin and validates z.length >= nt*nt in terrainSampler');

  // F440c: pointInPoly/polyBounds/smoothLine/resample/lineLength/sampleGrid guard null elements & null out + 3x sync
  let f440c = false;
  try {
    const p1 = gridMod.pointInPoly([null, [0, 0], [10, 0], [0, 10]], 1, 1);
    const b1 = gridMod.polyBounds([null, [1, 2], [3, 4]]);
    const sm = gridMod.smoothLine([[0, 0], null, [10, 10]], 2);
    const rs = gridMod.resample([[0, 0], null, [10, 10]], 2);
    const ll = gridMod.lineLength([[0, 0], null, [3, 4]]);
    const sg = gridMod.sampleGrid(null, 0, 0, null);
    f440c = typeof p1 === 'boolean' && b1[0] === 1 && b1[3] === 4 && Array.isArray(sm) && Array.isArray(rs) && Number.isFinite(ll) && sg && sg.depth === 250 && same3('maritime/src/grid.js');
  } catch (e) { f440c = false; }
  check('F440c_grid_null_vertices_out_guard_and_sync', f440c, 'grid.js geometry helpers and sampleGrid handle null elements/out safely and stay synced 3x');

  // === F441: maritime/src/ocean.js ===
  // F441a: createOcean guards partial THREE and sanitizes malicious/OOM levels array
  let f441a = false;
  try {
    const g = { x0: 0, z0: 0, nx: 4, nz: 4, cs: 25, depth: new Float32Array(16).fill(10), shelter: new Float32Array(16).fill(1) };
    const oPart = oceanMod.createOcean({}, { grid: g });
    const oBadLv = oceanMod.createOcean(T, { grid: g, levels: [null, { s: -1, n: 1000 }, { s: 4, n: 8 }] });
    f441a = oPart === null && !!oBadLv && oBadLv.vertices < 50000;
    if (oBadLv) oBadLv.dispose();
  } catch (e) { f441a = false; }
  check('F441a_ocean_partial_three_and_levels_oom_guard', f441a, 'ocean.js guards partial THREE and sanitizes/caps ring levels against OOM');

  // F441b: gridTexture validates integer dims, OOM cap, and buffer length
  let f441b = false;
  try {
    const tHuge = oceanMod.gridTexture(T, { nx: 2500, nz: 2500, depth: new Float32Array(4), shelter: new Float32Array(4) });
    const tShort = oceanMod.gridTexture(T, { nx: 10, nz: 10, depth: new Float32Array(4), shelter: new Float32Array(4) });
    const tFloat = oceanMod.gridTexture(T, { nx: 2.5, nz: 2.5, depth: new Float32Array(16), shelter: new Float32Array(16) });
    f441b = tHuge === null && tShort === null && tFloat === null;
  } catch (e) { f441b = false; }
  check('F441b_ocean_gridTexture_dims_oom_and_length_guard', f441b, 'ocean.js gridTexture validates integer dims, OOM cap, and array lengths');

  // F441c: dispose() is idempotent and setGrid()/setWaves() are no-ops after dispose() + 3x sync
  let f441c = false;
  try {
    const T2 = makeFakeThree();
    const g = { x0: 0, z0: 0, nx: 4, nz: 4, cs: 25, depth: new Float32Array(16).fill(10), shelter: new Float32Array(16).fill(1) };
    const oc = oceanMod.createOcean(T2, { grid: g, levels: [{ s: 4, n: 4 }] });
    oc.dispose();
    const d1 = T2.stats.geoDisp, m1 = T2.stats.matDisp, tc1 = T2.stats.texCreated;
    oc.dispose();
    oc.setGrid(g);
    oc.setWaves({ waves: [] }, 0);
    f441c = T2.stats.geoDisp === d1 && T2.stats.matDisp === m1 && T2.stats.texCreated === tc1 && same3('maritime/src/ocean.js');
  } catch (e) { f441c = false; }
  check('F441c_ocean_idempotent_dispose_post_dispose_guard_and_sync', f441c, 'ocean.js dispose() is idempotent, setGrid() cannot leak after dispose(), and synced 3x');

  // === F442: buildings/src/interiors.js ===
  // F442a: MIN/HE/TEMPLATES/BALCONY deeply frozen & Symbol-safe planApartment()
  let f442a = false;
  try {
    const frozen = Object.isFrozen(intMod.MIN) && Object.isFrozen(intMod.MIN.salon)
      && Object.isFrozen(intMod.HE) && Object.isFrozen(intMod.TEMPLATES)
      && Object.isFrozen(intMod.TEMPLATES[4]) && Object.isFrozen(intMod.TEMPLATES[4][0])
      && Object.isFrozen(intMod.BALCONY);
    const pSym = intMod.planApartment(Symbol('r'));
    f442a = frozen && pSym && pSym.n === 4;
  } catch (e) { f442a = false; }
  check('F442a_interiors_frozen_constants_and_symbol_plan', f442a, 'interiors.js deeply freezes MIN/HE/TEMPLATES/BALCONY and handles Symbol in planApartment()');

  // F442b: buildProperty guards null/partial THREE and Symbol floor/entranceWidth/rooms
  let f442b = false;
  try {
    const rNull = intMod.buildProperty(null, {});
    const rPart = intMod.buildProperty({}, {});
    const rSym = intMod.buildProperty(T, { rooms: Symbol('r'), floor: Symbol('f'), entranceWidth: Symbol('w') });
    if (rSym && rSym.dispose) rSym.dispose();
    f442b = rNull === null && rPart === null && !!rSym && rSym.plan.n === 4;
  } catch (e) { f442b = false; }
  check('F442b_interiors_partial_three_and_symbol_opts', f442b, 'interiors.js buildProperty guards null/partial THREE and Symbol opts');

  // F442c: idempotent dispose() + strict UMD root guard + 3x sync
  let f442c = false;
  try {
    const T3 = makeFakeThree();
    const prop = intMod.buildProperty(T3, { rooms: 3, floor: 1 });
    prop.dispose();
    const g1 = T3.stats.geoDisp, m1 = T3.stats.matDisp;
    prop.dispose();
    const src = fs.readFileSync(intPath, 'utf8');
    f442c = T3.stats.geoDisp === g1 && T3.stats.matDisp === m1 && /if\s*\(root\)/.test(src) && same3('buildings/src/interiors.js');
  } catch (e) { f442c = false; }
  check('F442c_interiors_idempotent_dispose_umd_and_sync', f442c, 'interiors.js dispose() is idempotent, guards strict UMD root, and stays synced 3x');
}

async function runBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await serveStatic(ROOT);
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('CONSOLE: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene && YZW.world.scene.getObjectByName('maritime-ocean')), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({
      faults: (YZW.faults || []).length,
      ocean: !!YZW.world.scene.getObjectByName('maritime-ocean'),
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh101_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.ocean, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  await runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 101, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R101 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
