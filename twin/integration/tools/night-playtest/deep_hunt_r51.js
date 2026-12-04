#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt Round 51 (--before / --after):
 *   F239: adapters/68-map-layers.js (shoelace/perimeter/centroid NaN & null, pip bounds, search negative max & missing name, buildIndex NaN, sparse world init/getIdx)
 *   F240: adapters/14-drawcall-coalescer-120gate.js (getMaterialSignature NaN roughness/metalness/opacity & cyclic array, canUseVertexColorBucket NaN color, InstancedMesh frustumCulled=false, options NaN/<=0, parent cycle guard, resolveCoalescedHit null fLut entry)
 *   F241: adapters/57-ariel-car.js & 62-beautyday.js (clamp/sstep/smax NaN/zero-div, applyLight(NaN) poison, setTier/init sparse & ST.world cleanup on throw; beautyday hookHints prototype lookup, init(null), obb(null), tryClub sparse world.data)
 *   F242: adapters/02-security-and-unhang-fixes.js, 18-carmel-judea-terrain-skirts.js, 60-audio.js, 68-step-ecosystem-bridge.js (whitespace fl/fh, safeInsertBefore HierarchyRequestError; fractional cols/rows, IDW power overflow NaN, non-multiple-of-3 toTileLocalFloat32Positions; audio init(null)/NaN sun.elevation/shoreDist; step-ecosystem null smp/sc & dt<=0/NaN)
 *   Live browser check on /integration/world/index.html
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../..'); // twin/
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R51_RESULTS.json');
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
    fromBufferAttribute(a, i) { this.x = a.array[i * 3] || 0; this.y = a.array[i * 3 + 1] || 0; this.z = a.array[i * 3 + 2] || 0; return this; }
    applyMatrix4() { return this; }
    applyMatrix3() { return this; }
    normalize() { return this; }
  }
  class Mat3 { getNormalMatrix() { return this; } }
  class Mat4 {
    clone() { return new Mat4(); }
    makeBasis() { return this; }
    setPosition() { return this; }
    compose() { return this; }
  }
  class Color {
    constructor(r = 1, g = 1, b = 1) {
      if (typeof r === 'number' && g === undefined) { this.r = ((r >> 16) & 255) / 255; this.g = ((r >> 8) & 255) / 255; this.b = (r & 255) / 255; }
      else if (typeof r === 'string') { this.r = 0.5; this.g = 0.5; this.b = 0.5; }
      else { this.r = r; this.g = g; this.b = b; }
    }
    setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
    setHex() { return this; }
    getHexString() { return 'ffffff'; }
    getHex() { return 0; }
  }
  class Attr {
    constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; this.needsUpdate = false; }
    getX(i) { return this.array[i * this.itemSize]; }
    getY(i) { return this.array[i * this.itemSize + 1]; }
    getZ(i) { return this.array[i * this.itemSize + 2]; }
  }
  class Geo {
    constructor() { this.uuid = 'g' + Math.random().toString(36).slice(2); this.attributes = {}; this.index = null; this.disposed = false; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(v) { this.index = Array.isArray(v) ? new Attr(v, 1) : v; }
    computeBoundingSphere() {}
    rotateX() {} rotateY() {} rotateZ() {} translate() {}
    dispose() { this.disposed = true; }
  }
  class Mat {
    constructor(o) { Object.assign(this, o || {}); this.type = this.type || 'MeshStandardMaterial'; this.disposed = false; }
    clone() { return new Mat(this); }
    dispose() { this.disposed = true; }
  }
  class Obj {
    constructor() {
      this.children = []; this.position = new Vec3(); this.rotation = { x: 0, y: 0, z: 0, set() {} };
      this.scale = { set() {} }; this.matrix = new Mat4(); this.matrixWorld = new Mat4();
      this.userData = {}; this.visible = true; this.parent = null; this.name = '';
    }
    add(...a) { for (const c of a) if (c) { c.parent = this; this.children.push(c); } }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
    updateMatrix() {}
    updateMatrixWorld() {}
    getObjectByName(nm) {
      if (this.name === nm) return this;
      for (const c of this.children) { const f = c.getObjectByName && c.getObjectByName(nm); if (f) return f; }
      return null;
    }
    traverse(fn) { fn(this); for (const c of this.children.slice()) { if (c.traverse) c.traverse(fn); else fn(c); } }
  }
  class Group extends Obj { constructor() { super(); this.isGroup = true; } }
  class Scene extends Obj { constructor() { super(); this.isScene = true; } }
  class Mesh extends Obj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
  class InstancedMesh extends Obj {
    constructor(g, m, n) {
      super(); this.isInstancedMesh = true; this.geometry = g; this.material = m; this.count = n;
      this.frustumCulled = true; this.instanceMatrix = { needsUpdate: false };
    }
    setMatrixAt() {} setColorAt() {} dispose() { this.disposed = true; }
  }
  return {
    Vector2: Vec2, Vector3: Vec3, Matrix3: Mat3, Matrix4: Mat4, Color,
    BufferAttribute: Attr, Float32BufferAttribute: Attr, BufferGeometry: Geo,
    CylinderGeometry: class extends Geo {}, PlaneGeometry: class extends Geo {},
    MeshStandardMaterial: Mat, MeshLambertMaterial: Mat, MeshBasicMaterial: Mat,
    Object3D: Obj, Group, Scene, Mesh, InstancedMesh,
    CanvasTexture: class { constructor(c) { this.image = c; } dispose() { this.disposed = true; } },
    DataTexture: class { constructor() {} dispose() { this.disposed = true; } },
    SRGBColorSpace: 'srgb', FrontSide: 0,
  };
}

// =========================================================================
// GROUP 1: F239 — adapters/68-map-layers.js
// =========================================================================
{
  const L = require(path.join(WORLD, 'adapters/68-map-layers.js'));
  const sh = L.shoelace([{ x: Infinity, z: 0 }, { x: 10, z: 0 }, { x: 0, z: 10 }]);
  const per = L.perimeter([{ x: Infinity, z: 0 }, { x: 10, z: 0 }]);
  const cen = L.centroid([{ x: Infinity, z: 0 }, { x: 10, z: 20 }]);
  const cenNull = L.centroid([null, { x: 10, z: 20 }]);
  rec('F239_map_layers', 'shoelace/perimeter/centroid reject Infinity/NaN and null entries cleanly',
    Number.isFinite(sh) && Number.isFinite(per) && cen && Number.isFinite(cen.x) && Number.isFinite(cen.z) && cenNull && cenNull.x === 10 && cenNull.z === 20,
    `sh=${sh} per=${per} cen=${JSON.stringify(cen)} cenNull=${JSON.stringify(cenNull)}`);

  let srchErr = null, negRes = null;
  try {
    negRes = L.search([{ kind: 'street', name: 'הארז', key: 'הארז' }, { kind: 'street', name: 'האשל', key: 'האשל' }], 'הא', -1);
    L.search([{ kind: 'street', key: 'הארז' }], 'הארז');
  } catch (e) { srchErr = e.message; }
  rec('F239_map_layers', 'search handles negative/NaN max and entry without name',
    !srchErr && Array.isArray(negRes) && negRes.length === 0,
    `err=${srchErr} negLen=${negRes && negRes.length}`);

  const pipOob = L.pip([0, 0, 10, 0, 10, 10], 10, 5, 5);
  const idx = L.buildIndex([{ roads: [{ name: 'הארז', p: [NaN, 0, 10, 20] }], blds: [{ id: 'b1', name: 'מגדל', cx: NaN, cz: 5 }] }]);
  const badIdx = idx.some(e => !Number.isFinite(e.x) || !Number.isFinite(e.z));
  rec('F239_map_layers', 'pip bounds-checks p.length and buildIndex skips non-finite coords',
    pipOob === false && !badIdx,
    `pipOob=${pipOob} idx=${JSON.stringify(idx)}`);
}

// =========================================================================
// GROUP 2: F240 — adapters/14-drawcall-coalescer-120gate.js
// =========================================================================
{
  const C = require(path.join(WORLD, 'adapters/14-drawcall-coalescer-120gate.js'));
  const T = makeThreeMock();

  const sig = C.getMaterialSignature({ type: 'MeshStandardMaterial', roughness: NaN, metalness: NaN, color: { r: 1, g: 1, b: 1 } });
  const vcolNan = C.canUseVertexColorBucket({ color: { r: NaN, g: 0.5, b: 0.5 } });
  const cycArr = []; cycArr.push(cycArr);
  let cycArrErr = null;
  try { C.getMaterialSignature(cycArr); } catch (e) { cycArrErr = e.message; }
  rec('F240_coalescer', 'getMaterialSignature/canUseVertexColorBucket guard NaN and cyclic arrays',
    !sig.includes('NaN') && vcolNan === false && !cycArrErr,
    `sig=${sig} vcolNan=${vcolNan} cycArrErr=${cycArrErr}`);

  // Promoted InstancedMesh must disable frustumCulled so off-origin static props don't vanish
  const sc = new T.Scene();
  const sharedGeo = new T.BufferGeometry();
  sharedGeo.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
  const sharedMat = new T.MeshStandardMaterial({ color: new T.Color(1, 1, 1) });
  for (let i = 0; i < 4; i++) {
    const m = new T.Mesh(sharedGeo, sharedMat);
    m.name = 'static_bench_' + i;
    sc.add(m);
  }
  const res = C.coalesceIntegrationScene(T, sc, { minInstancedCount: 4 });
  const batchRoot = sc.getObjectByName('yzw_adapter14_batches');
  const inst = batchRoot && batchRoot.children.find(c => c.isInstancedMesh);
  rec('F240_coalescer', 'promoted InstancedMesh sets frustumCulled=false',
    !!inst && inst.frustumCulled === false,
    `inst=${!!inst} frustumCulled=${inst && inst.frustumCulled}`);
  res.dispose();

  // resolveCoalescedHit with null entry + options minInstancedCount<=0 + parent cycle guard
  let hitErr = null;
  try { C.resolveCoalescedHit({ object: { userData: { faceRangeLut: [null] } }, faceIndex: 0 }); } catch (e) { hitErr = e.message; }
  const src14 = fs.readFileSync(path.join(WORLD, 'adapters/14-drawcall-coalescer-120gate.js'), 'utf8');
  const hasDepthGuard = /(?:depth|hops)\+\+\s*<\s*\d+|(?:depth|hops)\s*<\s*\d+/i.test(src14);
  // Check minInstancedCount=0 doesn't promote a 1-mesh group
  const sc1 = new T.Scene();
  const m1 = new T.Mesh(sharedGeo, sharedMat); m1.name = 'solo_prop'; sc1.add(m1);
  const res1 = C.coalesceIntegrationScene(T, sc1, { minInstancedCount: 0 });
  const badPromote = res1.batchesCreated > 0;
  res1.dispose();
  rec('F240_coalescer', 'resolveCoalescedHit null entry, minInstancedCount<=0 & parent-cycle depth guard',
    !hitErr && !badPromote && hasDepthGuard,
    `hitErr=${hitErr} badPromote=${badPromote} hasDepthGuard=${hasDepthGuard}`);
}

// =========================================================================
// GROUP 3: F241 — adapters/57-ariel-car.js & 62-beautyday.js
// =========================================================================
{
  const src57 = fs.readFileSync(path.join(WORLD, 'adapters/57-ariel-car.js'), 'utf8');
  const clampGuardsNan = /const\s+clamp\s*=\s*\([^)]*\)\s*=>\s*[^;\n]*Number\.isFinite/.test(src57);
  const applyLightGuardsNan = /function\s+applyLight\s*\(day,\s*lightsOn\)\s*\{[^}]*Number\.isFinite\(day\)/.test(src57);
  const sstepGuardsZero = /const\s+sstep\s*=[^;\n]*b\s*===\s*a|Math\.abs\(b\s*-\s*a\)/.test(src57);
  const initResetsOnThrow = /if\s*\(!ST\.car\)\s*\{\s*ST\.world\s*=\s*null;\s*throw/.test(src57);
  rec('F241_car_beautyday', '57-ariel-car guards clamp/sstep/applyLight(NaN) and cleans ST.world on throw',
    clampGuardsNan && applyLightGuardsNan && sstepGuardsZero && initResetsOnThrow,
    `clamp=${clampGuardsNan} light=${applyLightGuardsNan} sstep=${sstepGuardsZero} reset=${initResetsOnThrow}`);

  // Run 62-beautyday.js in VM
  let reg62 = null;
  const ctx62 = {
    location: { search: '' }, URLSearchParams,
    window: {}, console, Math, Number, Object, Array, Set, Map,
    setTimeout, clearTimeout,
    THREE: makeThreeMock(),
    YZW: { register(o) { reg62 = o; } },
  };
  ctx62.window = ctx62;
  vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/62-beautyday.js'), 'utf8'), ctx62);
  let initNullErr = null;
  try { reg62.init(null, null); } catch (e) { initNullErr = e.message; }
  // Test hookHints prototype lookup
  const w62 = {
    providers: { buildingHints: { w1: { ty: 'test' } } },
    sun: { elevation: 15 },
    data: {},
  };
  const api62 = { group() { return new ctx62.THREE.Group(); }, on() {}, emit() {}, eachTile() {} };
  let protoLeak = false, sparseErr = null;
  try {
    reg62.init(w62, api62);
    const rProto = w62.providers.buildingHints('toString');
    protoLeak = typeof rProto === 'function';
    reg62.dispose();
  } catch (e) { sparseErr = e.message; }
  rec('F241_car_beautyday', '62-beautyday guards init(null), sparse world.data and buildingHints prototype lookup',
    !initNullErr && !sparseErr && !protoLeak,
    `initNullErr=${initNullErr} sparseErr=${sparseErr} protoLeak=${protoLeak}`);
}

// =========================================================================
// GROUP 4: F242 — 02-security, 18-carmel-judea-skirts, 60-audio, 68-step-ecosystem
// =========================================================================
{
  const S02 = require(path.join(WORLD, 'adapters/02-security-and-unhang-fixes.js'));
  const htmlBlank = S02.formatBuildingPopupSafe({ f: 'בית', fl: '   ', fh: '   ' });
  const badInsert = S02.safeInsertBefore({ insertBefore() { throw new Error('HierarchyRequestError'); } }, {}, { parentNode: null });
  rec('F242_core_adapters', '02-security rejects whitespace fl/fh and catches DOM insertBefore errors',
    !htmlBlank.includes('0 קומות') && !htmlBlank.includes("0 מ'") && badInsert === false,
    `htmlBlank=${htmlBlank} badInsert=${badInsert}`);

  const S18 = require(path.join(WORLD, 'adapters/18-carmel-judea-terrain-skirts.js'));
  let fracColsRejected = false;
  try {
    S18.createTerrainSampler({ originE: 0, originN: 0, cellSizeM: 10, cols: 2.5, rows: 2.5, elevations: new Float64Array(16) });
  } catch (_) { fracColsRejected = true; }
  const idwSampler = S18.createTerrainSampler({ controlPoints: [{ e: 0, n: 0, z: 100 }, { e: 50, n: 0, z: 120 }], idwPower: 500 });
  let idwVal = NaN;
  try { idwVal = idwSampler(20, 0); } catch (_) { idwVal = NaN; }
  let nonMult3Rejected = false;
  try {
    const out = S18.toTileLocalFloat32Positions([100, 200], [0, 0, 0]);
    nonMult3Rejected = out.length === 0;
  } catch (_) { nonMult3Rejected = true; }
  rec('F242_core_adapters', '18-carmel-judea rejects fractional cols/rows, handles IDW power overflow, rejects non-multiple-of-3 positions',
    fracColsRejected && Number.isFinite(idwVal) && nonMult3Rejected,
    `fracCols=${fracColsRejected} idwVal=${idwVal} nonMult3=${nonMult3Rejected}`);

  // 60-audio.js static + VM check
  const src60 = fs.readFileSync(path.join(WORLD, 'adapters/60-audio.js'), 'utf8');
  const audioGuardsNull = /async\s+init\s*\(world,\s*api\)\s*\{[^}]*if\s*\(\s*!world\s*\|\|\s*!api\s*\|\|/.test(src60);
  const audioGuardsSunNan = /Number\.isFinite\((?:rawEl|el)\)/.test(src60);
  rec('F242_core_adapters', '60-audio guards init(null,null) and NaN world.sun.elevation',
    audioGuardsNull && audioGuardsSunNan,
    `initNull=${audioGuardsNull} sunNan=${audioGuardsSunNan}`);

  // 68-step-ecosystem-bridge.js VM test
  let reg68 = null;
  const T68 = makeThreeMock();
  const ctx68 = {
    window: null, THREE: T68, Math, Number, Object, Array,
    ITM: { itmToSample() { return null; } },
    YZW: { register(o) { reg68 = o; } },
  };
  ctx68.window = ctx68;
  vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/68-step-ecosystem-bridge.js'), 'utf8'), ctx68);
  const w68 = { scene: new T68.Scene(), data: { W: { toScene() { return null; }, H() { return 0; } } } };
  let err68 = null, yAfterNan = null;
  try {
    reg68.init(w68);
    reg68.update(NaN);
    reg68.update(0);
    reg68.update(-1);
    const grp = w68.scene.children[0];
    yAfterNan = grp && grp.children[0] ? grp.children[0].position.y : null;
    reg68.dispose(w68);
  } catch (e) { err68 = e.message; }
  rec('F242_core_adapters', '68-step-ecosystem-bridge survives null itmToSample/toScene and ignores NaN/<=0 dt',
    !err68 && yAfterNan === 0,
    `err=${err68} yAfterNan=${yAfterNan}`);
}

// =========================================================================
// GROUP 5: LIVE BROWSER CHECK
// =========================================================================
function startServer() {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(ROOT, decodeURIComponent(u.replace(/^\/+/, '')));
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'C:/27Devs/_work/pw/node_modules/playwright', 'playwright']) {
    try { return require(p); } catch (e) { /* */ }
  }
  return null;
}

(async () => {
  let srvObj = null, browser = null;
  try {
    const pw = findPW();
    if (!pw) throw new Error('playwright not found');
    srvObj = await startServer();
    browser = await pw.chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror:' + e.message));
    page.on('console', m => { if (m.type() === 'error') { const txt = m.text(); if (!/ERR_FAILED|Failed to load resource/i.test(txt)) errs.push('console:' + txt); } });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith(`http://127.0.0.1:${srvObj.port}`) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
      return r.abort();
    });

    await page.goto(`http://127.0.0.1:${srvObj.port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => !!(window.W27 && window.W27.ready && window.YZW && window.YZW.ready && window.YZMapLayers && window.YZW_DrawCallCoalescer && window.YZW_SecUnhang), { timeout: 30000 });
    await page.waitForTimeout(1000);

    const probe = await page.evaluate(() => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1 };
      // 1) YZMapLayers live edge cases
      const ML = window.YZMapLayers;
      out.mlShoelaceFinite = Number.isFinite(ML.shoelace([{ x: Infinity, z: 0 }, { x: 10, z: 0 }, { x: 0, z: 10 }]));
      out.mlSearchNegEmpty = ML.search([{ kind: 'street', name: 'הארז', key: 'הארז' }], 'הא', -1).length === 0;
      try { ML.search([{ kind: 'street', key: 'הארז' }], 'הארז'); out.mlSearchNoNameOk = true; } catch (_) { out.mlSearchNoNameOk = false; }

      // 2) YZW_DrawCallCoalescer live edge cases
      const DC = window.YZW_DrawCallCoalescer;
      const sig = DC.getMaterialSignature({ type: 'MeshStandardMaterial', roughness: NaN, metalness: NaN, color: { r: 1, g: 1, b: 1 } });
      out.dcSigNoNan = !sig.includes('NaN');
      out.dcVcolRejectsNan = DC.canUseVertexColorBucket({ color: { r: NaN, g: 0.5, b: 0.5 } }) === false;

      // 3) YZW_SecUnhang live whitespace check
      const h = window.YZW_SecUnhang.formatBuildingPopupSafe({ f: 'בית', fl: '   ', fh: '  ' });
      out.secWhitespaceClean = !h.includes('0 קומות') && !h.includes("0 מ'");

      // 4) TwinCarmelJudeaSkirts live check
      if (window.TwinCarmelJudeaSkirts) {
        let rej = false;
        try { window.TwinCarmelJudeaSkirts.createTerrainSampler({ originE: 0, originN: 0, cellSizeM: 10, cols: 2.5, rows: 2.5, elevations: new Float64Array(16) }); } catch (_) { rej = true; }
        out.skirtsRejectsFrac = rej;
      } else out.skirtsRejectsFrac = true;

      return out;
    });

    if (MODE === 'after') {
      await page.screenshot({ path: path.join(SHOTS, 'dh51_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
    results.browser = { probe, errs };
    rec('BROWSER_live', 'zero pageerrors/console errors and zero YZW.faults', errs.length === 0 && probe.faults === 0, JSON.stringify({ errs, faults: probe.faults }));
    rec('BROWSER_live', 'live YZMapLayers handles NaN shoelace, negative max & missing name', probe.mlShoelaceFinite && probe.mlSearchNegEmpty && probe.mlSearchNoNameOk, JSON.stringify(probe));
    rec('BROWSER_live', 'live YZW_DrawCallCoalescer rejects NaN roughness/color', probe.dcSigNoNan && probe.dcVcolRejectsNan, JSON.stringify(probe));
    rec('BROWSER_live', 'live YZW_SecUnhang rejects whitespace fl/fh', probe.secWhitespaceClean, JSON.stringify(probe));
    rec('BROWSER_live', 'live TwinCarmelJudeaSkirts rejects fractional cols/rows', probe.skirtsRejectsFrac, JSON.stringify(probe));
  } catch (e) {
    rec('BROWSER_live', 'browser run failed', false, e.message);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (srvObj) srvObj.srv.close();
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  const totPass = Object.values(results.groups).reduce((a, g) => a + g.pass, 0);
  const totFail = results.findings.length;
  console.log(`DEEP_HUNT_R51 [${MODE}] PASS=${totPass} FINDINGS=${totFail}`);
  for (const f of results.findings) console.log(`  FAIL [${f.group}] ${f.name}: ${f.detail}`);
  process.exit(totFail > 0 ? 1 : 0);
})();
