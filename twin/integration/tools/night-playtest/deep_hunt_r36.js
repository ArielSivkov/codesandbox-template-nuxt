// Deep interactive bug hunt Round 36 (lane l029 — Continuous Base Packet 029)
// Targets uncovered runtime adapter, synced present app, procgen engine & photomatch tools across r1-r35:
// 1. F179 (adapters/14-drawcall-coalescer-120gate.js):
//    - ADAPTER_SPEC.init/tick resolve `T` then pass bare `THREE` -> ReferenceError when global THREE absent.
//    - handle.dispose() leaks promoted InstancedMesh GPU buffers (never calls obj.dispose()) & leaves empty batchRoot.
//    - tick(world, -1e9 / NaN) poisons tickAcc; double init() leaks activeHandles; dispose() doesn't reset tickAcc.
//    - countActiveDrawCalls(null), coalesceIntegrationScene(null, null), static mesh with geometry=null crash.
//    - mergeStaticMeshBucket null args / 0-vert geometry / geom.index.count < idxArr.length overflow; resolveCoalescedHit NaN/OOB.
// 2. F180 (present/js/{geo,story,app}.js synced across present/, integration/world/mods/present/, preview/world/mods/present/):
//    - Copy drift across the 3 copies (present/ & preview/ still crash on malformed #site=%E0%A4%A, surfaceSamples(0,0), hhmm 12:60, windowView null).
//    - geo.js: null/empty crashes in signedArea/perimeter/bbox/pointInPolygon/isConvex/convexHull/dedupe/principalAngle/rotate/translate/encodeScenario,
//      insetPolygon div-by-0 & NaN d, buildMassing null & negative floorHeight, israelToUTC bad date / NaN.
//    - story.js: fmt(NaN)/f1(NaN)->'NaN', go(NaN) crash, untracked wait() timer on stop()/pause(), walkPath len<=0 empty pts.
//    - app.js: f1(NaN)/fmt(NaN)->'NaN', bare e.target.dataset, unescaped b.id/b.conf in innerHTML, empty iDate / NaN rebuild, missing pagehide cleanup.
// 3. F181 (procgen/js/procgen.js):
//    - styleProbs prototype lookup ('toString') -> style=undefined -> TypeError crash.
//    - generateTile infinite loop on lamp_spacing_m.v<=0 or tree_spacing_m.v<=0 or NaN.
//    - pick(rng, {}) returns undefined -> buf[undefined].push crash + prototype iteration + negative weight.
//    - decode([10,20,30]) odd-length NaN poison & decode(null) crash.
//    - fnv1a(null), generateTile(null, null), missing rules.rules/observed_points/b.h NaN, digest(null) crashes.
// 4. F182 (integration/tools/photomatch/{lib/world_page,render,probe_map}.js + live present/procgen/world browser check):
//    - world_page.js: Linux-only /tmp/pw & /usr/bin/google-chrome, worldURL(null) & NaN atReal -> '?at=NaN,NaN'.
//    - render.js & probe_map.js: no require.main guard (importing executes CLI!), invalid --shard (n=0/NaN) & --sizes,
//      semanticPass 0x0 canvas IndexSizeError, missing try/finally browser close & mkdirSync for output dir.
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
  '.ktx2': 'application/octet-stream',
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

const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

function makeFakeThree() {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    fromBufferAttribute(a, i) { this.x = a.array[i * 3]; this.y = a.array[i * 3 + 1]; this.z = a.array[i * 3 + 2]; return this; }
    applyMatrix4() { return this; }
    applyMatrix3() { return this; }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
  }
  class Matrix3 { getNormalMatrix() { return this; } }
  class Matrix4 { clone() { return new Matrix4(); } }
  class BufferAttribute {
    constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = Math.floor(arr.length / itemSize); }
    getX(i) { return this.array[i * this.itemSize]; }
    getY(i) { return this.array[i * this.itemSize + 1]; }
    getZ(i) { return this.array[i * this.itemSize + 2]; }
  }
  class BufferGeometry {
    constructor() { this.uuid = 'g' + Math.random(); this.attributes = {}; this.index = null; this.disposed = false; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(v) { this.index = v; }
    computeBoundingSphere() {}
    dispose() { this.disposed = true; }
  }
  class Group {
    constructor() { this.children = []; this.visible = true; this.parent = null; this.name = ''; this.userData = {}; }
    add(c) { c.parent = this; this.children.push(c); }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
    traverse(fn) { fn(this); for (const c of this.children.slice()) if (c.traverse) c.traverse(fn); else fn(c); }
    getObjectByName(nm) { let out = null; this.traverse(n => { if (!out && n.name === nm) out = n; }); return out; }
    updateMatrixWorld() {}
  }
  class Mesh extends Group {
    constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; this.matrixWorld = new Matrix4(); }
  }
  class InstancedMesh extends Mesh {
    constructor(g, m, n) {
      super(g, m); this.isInstancedMesh = true; this.count = n;
      this.instanceMatrix = { needsUpdate: false }; this.disposed = false;
    }
    setMatrixAt() {}
    dispose() { this.disposed = true; }
  }
  return { Vector3, Matrix3, Matrix4, BufferAttribute, BufferGeometry, Group, Mesh, InstancedMesh };
}

(async () => {
  const twinDir = path.resolve(__dirname, '../../..'); // twin/
  const worldDir = path.join(twinDir, 'integration/world');
  const findings = [];
  const report = { tag };

  // =========================================================================
  // 1. F179 — adapters/14-drawcall-coalescer-120gate.js
  // =========================================================================
  {
    const fails = [];
    const src = fs.readFileSync(path.join(worldDir, 'adapters/14-drawcall-coalescer-120gate.js'), 'utf8');
    const mod = { exports: {} };
    const ctx = vm.createContext({ module: mod, exports: mod.exports, Map, Set, Float32Array, Uint16Array, Uint32Array, Object, Array, Number, Math, String, Boolean });
    vm.runInContext(src, ctx);
    const api = mod.exports;
    const T = makeFakeThree();

    // 1a. ADAPTER_SPEC.init(world) with world.THREE only (no global THREE)
    try {
      const sc = new T.Group();
      for (let i = 0; i < 4; i++) {
        const g = new T.BufferGeometry();
        g.uuid = 'shared-box';
        g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
        const m = new T.Mesh(g, { type: 'MeshStandardMaterial', color: { r: 1, g: 1, b: 1, getHexString: () => 'ffffff' }, roughness: 0.5, metalness: 0 });
        sc.add(m);
      }
      api.ADAPTER_SPEC.init({ THREE: T, scene: sc });
      api.ADAPTER_SPEC.dispose();
    } catch (e) {
      fails.push('adapter14_init_bare_THREE_ref_err:' + e.name);
    }

    // 1b. InstancedMesh GPU dispose + batchRoot cleanup
    {
      const sc = new T.Group();
      const sharedG = new T.BufferGeometry();
      sharedG.uuid = 'shared-inst';
      sharedG.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
      const sharedM = { type: 'MeshStandardMaterial', color: { r: 1, g: 0.5, b: 0.2, getHexString: () => 'ff8033' }, roughness: 0.5, metalness: 0 };
      for (let i = 0; i < 5; i++) sc.add(new T.Mesh(sharedG, sharedM));
      const h = api.coalesceIntegrationScene(T, sc);
      const batchRoot = sc.getObjectByName('yzw_adapter14_batches');
      const inst = batchRoot && batchRoot.children.find(c => c.isInstancedMesh);
      h.dispose();
      if (!inst || !inst.disposed) fails.push('adapter14_instancedmesh_dispose_leak');
      if (sc.getObjectByName('yzw_adapter14_batches')) fails.push('adapter14_empty_batchroot_left');
    }

    // 1c. Null scene / null geometry mesh / null merge args / empty geometry / sliced index overflow
    try {
      if (api.countActiveDrawCalls(null) !== 0) fails.push('adapter14_count_null_nonzero');
    } catch (_) { fails.push('adapter14_count_null_throw'); }

    try {
      const sc = new T.Group();
      sc.add(new T.Mesh(null, { type: 'MeshBasicMaterial', color: { r: 1, g: 1, b: 1 } }));
      api.coalesceIntegrationScene(T, sc);
    } catch (_) { fails.push('adapter14_null_geometry_throw'); }

    try {
      api.coalesceIntegrationScene(null, null);
    } catch (_) { fails.push('adapter14_coalesce_null_throw'); }

    try {
      api.mergeStaticMeshBucket(null, null, null, false);
    } catch (_) { fails.push('adapter14_merge_null_throw'); }

    // 1d. Sliced index buffer where geom.index.count < geom.index.array.length
    try {
      const makeM = () => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
        const idx = new T.BufferAttribute(new Uint16Array([0, 1, 2, 0, 1, 2]), 1);
        idx.count = 3; // logical count < backing array length
        g.setIndex(idx);
        return new T.Mesh(g, { type: 'MeshStandardMaterial', color: { r: 1, g: 1, b: 1 }, clone() { return { ...this }; } });
      };
      const res = api.mergeStaticMeshBucket(T, [makeM(), makeM()], makeM().material, true);
      if (!res || !res.mergedMesh || res.mergedMesh.geometry.index.count !== 6) fails.push('adapter14_sliced_index_bad');
      else if (res.mergedMesh.userData.faceRangeLut[1].startFace !== 1) fails.push('adapter14_sliced_index_overflow');
    } catch (_) { fails.push('adapter14_sliced_index_throw'); }

    // 1e. tick(world, -1e9) poisons tickAcc
    try {
      api.ADAPTER_SPEC.dispose();
      const sc = new T.Group();
      let traversed = 0;
      sc.traverse = () => { traversed++; };
      api.ADAPTER_SPEC.tick({ THREE: T, scene: sc }, -1e9);
      api.ADAPTER_SPEC.tick({ THREE: T, scene: sc }, 0.6);
      if (traversed === 0) fails.push('adapter14_tick_neg_dt_poison');
      api.ADAPTER_SPEC.dispose();
    } catch (e) { fails.push('adapter14_tick_throw:' + e.name); }

    // 1f. resolveCoalescedHit NaN / negative faceIndex / instanceId
    try {
      const r1 = api.resolveCoalescedHit({ object: { userData: { faceRangeLut: [{ startFace: 0, endFace: 1, name: 'a' }] } }, faceIndex: NaN });
      if (r1 !== null) fails.push('adapter14_resolve_nan_face');
      const r2 = api.resolveCoalescedHit({ object: { isInstancedMesh: true, userData: { instanceLut: [{ name: 'x' }] } }, instanceId: NaN });
      if (r2 && r2.name === 'x') fails.push('adapter14_resolve_nan_inst');
    } catch (_) { fails.push('adapter14_resolve_throw'); }

    report.f179 = { fails };
    if (fails.length) findings.push({ id: 'F179', fails });
  }

  // =========================================================================
  // 2. F180 — present/js/{geo,story,app}.js synced across all 3 copies
  // =========================================================================
  {
    const fails = [];
    const copies = [
      path.join(twinDir, 'present/js'),
      path.join(twinDir, 'integration/world/mods/present/js'),
      path.join(twinDir, 'preview/world/mods/present/js'),
    ];
    for (const fname of ['geo.js', 'story.js', 'app.js']) {
      const bufs = copies.map(d => fs.readFileSync(path.join(d, fname), 'utf8'));
      if (bufs[0] !== bufs[1] || bufs[1] !== bufs[2]) fails.push(`present_desync_${fname}`);
    }

    // Test geo.js directly from twin/present/js/geo.js
    const geoPath = path.join(twinDir, 'present/js/geo.js');
    delete require.cache[require.resolve(geoPath)];
    const G = require(geoPath);
    try {
      const sc = G.decodeScenario('#site=%E0%A4%A&fl=10');
      if (sc.floors !== 10) fails.push('geo_decode_malformed_pct_fail');
    } catch (_) { fails.push('geo_decode_malformed_pct_throw'); }

    try {
      if (G.signedArea(null) !== 0) fails.push('geo_signedArea_null');
      if (G.perimeter(null) !== 0) fails.push('geo_perimeter_null');
      const c0 = G.centroid([]);
      if (!Number.isFinite(c0[0]) || !Number.isFinite(c0[1])) fails.push('geo_centroid_empty_nan');
      const b0 = G.bbox([]);
      if (!b0.every(Number.isFinite)) fails.push('geo_bbox_empty_inf');
      if (G.pointInPolygon(0, 0, null) !== false) fails.push('geo_pip_null');
      if (G.isConvex(null) !== false) fails.push('geo_isConvex_null');
      if (!Array.isArray(G.convexHull(null))) fails.push('geo_hull_null');
      if (!Array.isArray(G.dedupe(null))) fails.push('geo_dedupe_null');
      if (!Number.isFinite(G.principalAngle(null))) fails.push('geo_pangle_null');
      if (!Array.isArray(G.rotate(null, 10))) fails.push('geo_rotate_null');
      if (!Array.isArray(G.translate(null, 1, 2))) fails.push('geo_translate_null');
      if (G.encodeScenario(null) !== '') fails.push('geo_encode_null');
    } catch (e) { fails.push('geo_null_guards_throw:' + e.message.slice(0, 50)); }

    try {
      const p2 = G.insetPolygon([[0, 0], [0, 0], [10, 0], [10, 10]], 1);
      if (p2 && p2.some(pt => !Number.isFinite(pt[0]) || !Number.isFinite(pt[1]))) fails.push('geo_inset_zero_edge_nan');
      const pNan = G.insetPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], NaN);
      if (pNan && pNan.some(pt => !Number.isFinite(pt[0]))) fails.push('geo_inset_nan_d');
      const pSmall = G.insetPolygon([[0, 0], [10, 0]], 1);
      if (pSmall !== null) fails.push('geo_inset_lt3_not_null');
    } catch (_) { fails.push('geo_inset_throw'); }

    try {
      const mNull = G.buildMassing(null);
      if (!mNull || mNull.height !== 0) fails.push('geo_massing_null');
      const mNeg = G.buildMassing({ footprint: [[0, 0], [10, 0], [10, 10], [0, 10]], floors: 3, floorHeight: -5, groundFloorHeight: -4 });
      if (!(mNeg.height > 0)) fails.push('geo_massing_neg_fh');
    } catch (_) { fails.push('geo_massing_throw'); }

    try {
      const utcBad = G.israelToUTC(null, NaN);
      if (!Number.isFinite(utcBad)) fails.push('geo_israelToUTC_bad_nan');
    } catch (_) { fails.push('geo_israelToUTC_bad_throw'); }

    try {
      const proj = G.projectToPlane(1, 2, 10, 0, [0, 0, 0]);
      if (!Number.isFinite(proj[0]) || !Number.isFinite(proj[1])) fails.push('geo_project_zero_sv');
    } catch (_) { fails.push('geo_project_throw'); }

    // Safe non-hanging check for surfaceSamples step<=0 guard (inspect source before calling!)
    const geoSrc = fs.readFileSync(geoPath, 'utf8');
    if (!/step\s*=\s*Number\.isFinite\(step\)\s*&&\s*step\s*>\s*0/.test(geoSrc)) {
      fails.push('geo_surfaceSamples_zero_step_loop');
    } else {
      const smps = G.surfaceSamples([[0, 0], [10, 0], [10, 10], [0, 10]], 0, 12, 0, -1);
      if (!Array.isArray(smps) || !smps.length) fails.push('geo_surfaceSamples_zero_step_empty');
    }

    // Test story.js directly from twin/present/js/story.js
    const storySrc = fs.readFileSync(path.join(twinDir, 'present/js/story.js'), 'utf8');
    const sRoot = { PGEO: G };
    let clearedTimers = 0;
    const timers = new Set();
    const sCtx = vm.createContext({
      self: sRoot, console, Math, Number, String, Array, Promise,
      setTimeout(fn, ms) { const id = { fn, ms }; timers.add(id); return id; },
      clearTimeout(id) { if (timers.delete(id)) clearedTimers++; },
    });
    vm.runInContext(storySrc, sCtx);
    const S = sRoot.ESHStory;
    try {
      if (S.nearestStreet(null, null) !== null) fails.push('story_nearestStreet_null');
    } catch (_) { fails.push('story_nearestStreet_null_throw'); }

    const fakeP = {
      world: {
        roads: [{ name: 'הארז', cls: 2, pts: [[0, 0], [100, 0]] }],
        byId: new Map([['b1', { id: 'b1', cx: 0, cy: 0 }]]),
        near: () => [],
        ground: () => 10,
      },
      state: { site: 'missing', proposal: { center: [0, 0], baseZ: 10, height: NaN }, date: '2026-12-21', hour: 12 },
      camera: { aspect: 1, position: { copy() {} }, lookAt() {} },
      ctl: { target: { copy() {} } },
      S: (x, y, z) => ({ x, y, z }),
      metrics: () => ({ existing: { floors: 4, floorsRange: [3, 5], height: NaN, sigma: NaN, footprintArea: NaN }, proposal: { floors: 10, height: NaN, grossArea: NaN }, neighbors: { medianH: 10, maxH: 20, count: 5, radius: 100, sigmaTypical: 6 } }),
      lastAnalysis: { date: '2026-12-21', h0: 9, h1: 12.999, affected1h: 1, roofAffected: 0, per: [] },
      stopAnim() {}, setFan() {}, setHeat() {}, setFov() {}, setSun() {}, setView() {}, select() {},
      windowView: () => null,
      animate: () => Promise.resolve(true),
    };
    let lastText = '';
    const stObj = S.createStory(fakeP, { onShot: (_i, _sh, t) => { lastText = t; } });
    try {
      await stObj.go(NaN);
    } catch (_) { fails.push('story_go_nan_throw'); }
    try {
      await stObj.go(5); // shadow shot with h1=12.999
      if (lastText.includes(':60')) fails.push('story_hhmm_60_bug');
      await stObj.go(1); // existing shot with NaN height/sigma/area
      if (lastText.includes('NaN')) fails.push('story_fmt_f1_nan_leak');
      await stObj.go(6); // window shot where windowView() returns null
      await stObj.go(7); // top shot where windowView() returns null
    } catch (e) { fails.push('story_shot_null_throw:' + e.message.slice(0, 50)); }

    // Check walkPath len <= 0
    try {
      const wp = S.walkPath(fakeP, [0, 0], -50);
      if (wp && (!wp.pts || !wp.pts.length)) fails.push('story_walkPath_neg_len_empty_pts');
    } catch (_) { fails.push('story_walkPath_throw'); }

    // Check wait timer cancelled on stop()
    timers.clear(); clearedTimers = 0;
    stObj.play(0);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    const hadTimer = timers.size > 0;
    stObj.stop();
    if (hadTimer && clearedTimers === 0) fails.push('story_stop_leaks_wait_timer');

    // Check app.js guards (f1/fmt NaN, pagehide cleanup, esc, closest)
    const appSrc = fs.readFileSync(path.join(twinDir, 'present/js/app.js'), 'utf8');
    if (!/addEventListener\(\s*['"]pagehide['"]/.test(appSrc)) fails.push('present_app_missing_pagehide');
    if (!/function\s+esc\s*\(|const\s+esc\s*=/.test(appSrc)) fails.push('present_app_missing_esc');
    if (/const f1 = n => n == null \?/.test(appSrc)) fails.push('present_app_f1_nan_unguarded');
    if (/e\.target\.dataset\./.test(appSrc)) fails.push('present_app_bare_dataset');

    report.f180 = { fails };
    if (fails.length) findings.push({ id: 'F180', fails });
  }

  // =========================================================================
  // 3. F181 — procgen/js/procgen.js
  // =========================================================================
  {
    const fails = [];
    const pgPath = path.join(twinDir, 'procgen/js/procgen.js');
    delete require.cache[require.resolve(pgPath)];
    const PG = require(pgPath);
    const pgSrc = fs.readFileSync(pgPath, 'utf8');
    const rules = JSON.parse(fs.readFileSync(path.join(twinDir, 'procgen/data/style_rules.json'), 'utf8'));

    // 3a. fnv1a(null), digest(null), generateTile(null, null)
    try { PG.fnv1a(null); } catch (_) { fails.push('procgen_fnv1a_null_throw'); }
    try { PG.digest(null); } catch (_) { fails.push('procgen_digest_null_throw'); }
    try { PG.digest({ kinds: {} }); } catch (_) { fails.push('procgen_digest_missing_kind_throw'); }
    try {
      const r = PG.generateTile(null, null);
      if (!r || !r.kinds) fails.push('procgen_generateTile_null_bad');
    } catch (_) { fails.push('procgen_generateTile_null_throw'); }

    // 3b. Prototype lookup on road class 'toString'
    try {
      const tile = { k: 't1', o: [164000, 634000], rd: [{ n: 'הארז', c: 'toString', r: [0, 0, 500, 0] }], b: [] };
      PG.generateTile(tile, rules);
    } catch (_) { fails.push('procgen_road_class_proto_throw'); }

    // 3c. Odd-length ring decode NaN poison + building missing h
    try {
      const tile = { k: 't2', o: [164000, 634000], rd: [{ n: 'א', c: 2, r: [0, 0, 200] }], b: [{ i: 'b1', r: [[0, 0, 100, 0, 100, 100, 0]], f: 4 }] };
      const res = PG.generateTile(tile, rules);
      for (const k of PG.KINDS) {
        const d = res.kinds[k].data;
        for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) { fails.push('procgen_nan_in_output_' + k); break; }
      }
    } catch (_) { fails.push('procgen_odd_ring_throw'); }

    // 3d. Infinite loop guard on lamp_spacing_m.v <= 0 / tree_spacing_m.v <= 0 (inspect source first!)
    if (!/Number\.isFinite\(.*lamp_spacing|Math\.max\(\s*2\s*,/.test(pgSrc)) {
      fails.push('procgen_zero_spacing_infinite_loop');
    } else {
      const badRules = JSON.parse(JSON.stringify(rules));
      for (const k of Object.keys(badRules.params)) {
        badRules.params[k].lamp_spacing_m.v = 0;
        badRules.params[k].tree_spacing_m.v = -5;
      }
      badRules.classes = {};
      badRules.rules = null;
      const tile = { k: 't3', o: [164000, 634000], rd: [{ n: 'א', c: 2, r: [0, 0, 500, 0] }], b: [] };
      const res = PG.generateTile(tile, badRules);
      if (!res || !res.kinds) fails.push('procgen_bad_spacing_fail');
    }

    // 3e. Empty tree distribution in pri.tree -> pick() returns undefined -> buf[undefined].push crash
    try {
      const emptyTreeRules = JSON.parse(JSON.stringify(rules));
      for (const k of Object.keys(emptyTreeRules.classes)) {
        emptyTreeRules.classes[k].priors.tree = { _n_total: 10, unknown_sp: { p: 1 } };
      }
      const tile = { k: 't4', o: [164000, 634000], rd: [{ n: 'א', c: 2, r: [0, 0, 800, 0] }], b: [] };
      PG.generateTile(tile, emptyTreeRules);
    } catch (_) { fails.push('procgen_empty_tree_dist_throw'); }

    report.f181 = { fails };
    if (fails.length) findings.push({ id: 'F181', fails });
  }

  // =========================================================================
  // 4. F182 — integration/tools/photomatch/{lib/world_page,render,probe_map}.js
  // =========================================================================
  {
    const fails = [];
    const wpPath = path.join(twinDir, 'integration/tools/photomatch/lib/world_page.js');
    const rdPath = path.join(twinDir, 'integration/tools/photomatch/render.js');
    const pmPath = path.join(twinDir, 'integration/tools/photomatch/probe_map.js');
    const wpSrc = fs.readFileSync(wpPath, 'utf8');
    const rdSrc = fs.readFileSync(rdPath, 'utf8');
    const pmSrc = fs.readFileSync(pmPath, 'utf8');

    // 4a. world_page.js cross-platform PW/CHROME + worldURL null/NaN guards
    if (!/PW_MODULE/.test(wpSrc) || !/Program Files/.test(wpSrc)) fails.push('photomatch_world_page_linux_only');
    try {
      delete require.cache[require.resolve(wpPath)];
      const wp = require(wpPath);
      const uNull = wp.worldURL(null);
      if (!uNull.includes('auto')) fails.push('photomatch_worldURL_null_bad');
      const uNan = wp.worldURL({ atReal: { E: NaN, N: 634000 } });
      if (uNan.includes('NaN')) fails.push('photomatch_worldURL_nan_at');
    } catch (e) { fails.push('photomatch_world_page_require_throw:' + e.message.slice(0, 50)); }

    // 4b. render.js & probe_map.js CLI main guard + helper guards
    if (!/require\.main\s*===\s*module/.test(rdSrc)) fails.push('photomatch_render_missing_main_guard');
    if (!/require\.main\s*===\s*module/.test(pmSrc)) fails.push('photomatch_probe_missing_main_guard');
    if (!/sz\.x\s*<=\s*0|sz\.x\s*<\s*1/.test(rdSrc)) fails.push('photomatch_render_semantic_0x0_unguarded');
    if (!/finally\s*\{[\s\S]*browser/.test(rdSrc)) fails.push('photomatch_render_no_finally_close');
    if (!/finally\s*\{[\s\S]*browser/.test(pmSrc)) fails.push('photomatch_probe_no_finally_close');

    if (/require\.main\s*===\s*module/.test(rdSrc)) {
      try {
        delete require.cache[require.resolve(rdPath)];
        const rd = require(rdPath);
        if (typeof rd.parseShard !== 'function' || rd.parseShard('0/0') !== null || rd.parseShard('a/b') !== null) {
          fails.push('photomatch_render_parseShard_bad');
        }
        if (typeof rd.parseSize !== 'function' || rd.parseSize('0x800') !== null || rd.parseSize('bad') !== null) {
          fails.push('photomatch_render_parseSize_bad');
        }
      } catch (e) { fails.push('photomatch_render_require_throw:' + e.message.slice(0, 50)); }
    }

    report.f182 = { fails };
    if (fails.length) findings.push({ id: 'F182', fails });
  }

  // =========================================================================
  // 5. Live browser verification (present/index.html with malformed hash + procgen/viewer.html + main world)
  // =========================================================================
  const srv = await startStaticServer(twinDir);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    // 5a. present/index.html with malformed percent-encoding in hash!
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/GL Driver|SwiftShader|status of 404/.test(m.text())) errs.push('console: ' + m.text()); });
      await page.goto(`http://127.0.0.1:${srv.port}/present/index.html#site=%E0%A4%A&fl=12`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => window.__ready === true || document.querySelector('#busy')?.textContent?.includes('שגיאה'), null, { timeout: 25000 }).catch(() => {});
      await page.waitForTimeout(800);
      const ready = await page.evaluate(() => Boolean(window.__ready));
      await page.screenshot({ path: path.join(SHOTS, `dh36_present_${tag}.jpg`), type: 'jpeg', quality: 72 });
      report.presentLive = { ready, errs };
      if (!ready || errs.length) findings.push({ id: 'LIVE_PRESENT', ready, errs });
      await ctx.close();
    }

    // 5b. procgen/viewer.html live check
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/GL Driver|SwiftShader|status of 404/.test(m.text())) errs.push('console: ' + m.text()); });
      await page.goto(`http://127.0.0.1:${srv.port}/procgen/viewer.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => (document.getElementById('status')?.textContent || '').length > 5 && !(document.getElementById('status')?.textContent || '').includes('טוען'), null, { timeout: 25000 }).catch(() => {});
      await page.waitForTimeout(600);
      const statusTxt = await page.evaluate(() => document.getElementById('status')?.textContent || '');
      report.procgenLive = { statusTxt: statusTxt.slice(0, 100), errs };
      if (errs.length) findings.push({ id: 'LIVE_PROCGEN', errs });
      await ctx.close();
    }

    // 5c. Main world live check with adapter 14 active
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/GL Driver|SwiftShader|ERR_FAILED|ERR_BLOCKED/.test(m.text())) errs.push('console: ' + m.text()); });
      await page.route('**/*', r => {
        const u = r.request().url();
        if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
        return r.abort('blockedbyclient');
      });
      await page.goto(`http://127.0.0.1:${srv.port}/integration/world/index.html?auto&nointro&tier=medium&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 45000 });
      await page.waitForTimeout(1500);
      const liveProbe = await page.evaluate(() => {
        const faults = (window.YZW && YZW.faults) ? YZW.faults.length : -1;
        const hasCoalescer = Boolean(window.YZW_DrawCallCoalescer);
        let safeNullCount = false;
        try { safeNullCount = window.YZW_DrawCallCoalescer.countActiveDrawCalls(null) === 0; } catch (_) {}
        return { faults, hasCoalescer, safeNullCount };
      });
      await page.screenshot({ path: path.join(SHOTS, `dh36_world_${tag}.jpg`), type: 'jpeg', quality: 72 });
      report.world = { consoleErrs: errs, liveProbe };
      if (errs.length || liveProbe.faults !== 0 || !liveProbe.safeNullCount) {
        findings.push({ id: 'LIVE_WORLD', errs, liveProbe });
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R36_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R36 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  console.log(JSON.stringify(report, null, 2));
  process.exit(tag === 'after' && findings.length > 0 ? 1 : 0);
})();
