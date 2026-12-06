'use strict';
// Deep Hunt Round 105 (F455-F458):
// F455: twin/npc/js/life.js (synced 3x)
// F456: twin/npc/js/dialogue.js (synced 3x)
// F457: twin/present/js/geo.js (synced 3x)
// F458: twin/integration/world/adapters/79-starlink-mesh-resilience.js
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R105_RESULTS.json');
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

function same3(rel) {
  const a = fs.readFileSync(path.join(ROOT, rel));
  for (const m of ['integration/world/mods', 'preview/world/mods']) {
    if (Buffer.compare(a, fs.readFileSync(path.join(ROOT, m, rel))) !== 0) return false;
  }
  return true;
}

async function runStatic() {
  const pLife = path.join(ROOT, 'npc/js/life.js');
  const pDlg = path.join(ROOT, 'npc/js/dialogue.js');
  const pGeo = path.join(ROOT, 'present/js/geo.js');
  const pMesh = path.join(ROOT, 'integration/world/adapters/79-starlink-mesh-resilience.js');
  for (const p of [pLife, pDlg, pGeo, pMesh]) delete require.cache[require.resolve(p)];
  const L = require(pLife);
  const D = require(pDlg);
  const G = require(pGeo);
  const M79 = require(pMesh);

  // === F455: npc/js/life.js ===
  // F455a: hash32/hash2/rng Symbol-safe & strict UMD root guard
  let f455a = false;
  try {
    const h1 = L.hash32(Symbol('s'));
    const h2 = L.hash2(Symbol('a'), Symbol('b'));
    const r = L.rng(Symbol('r'))();
    const src = fs.readFileSync(pLife, 'utf8');
    f455a = Number.isFinite(h1) && Number.isFinite(h2) && Number.isFinite(r) && /else if\s*\(root\)/.test(src);
  } catch (e) { f455a = false; }
  check('F455a_life_symbol_hash_rng_and_umd', f455a, 'npc/js/life.js guards Symbol in hash32/hash2/rng and strict UMD root');

  // F455b: israelParts clamps extreme ms (no Invalid Date / NaN cache poison) & density guards Symbol rain
  let f455b = false;
  try {
    const ip = L.israelParts(1e18);
    const dn = L.density(L.clockAt(1, 720), { rain: Symbol('r') });
    f455b = Number.isFinite(ip.y) && Number.isFinite(ip.min) && Number.isFinite(ip.off) && Number.isFinite(dn.pedestrians);
  } catch (e) { f455b = false; }
  check('F455b_life_israelParts_extreme_ms_and_symbol_rain', f455b, 'npc/js/life.js clamps extreme ms in israelParts and guards Symbol rain in density()');

  // F455c: sidewalkPath validates out-of-bounds node indices, classifyBuilding Symbol-safe, & 3x sync
  let f455c = false;
  try {
    const g = L.buildGraph([{ p: [0, 0, 10, 0], w: 6 }]);
    const sw = L.sidewalkPath(g, [-1, 0, 999, 1], { x: 0, z: 0 }, { x: 10, z: 0 });
    const cb = L.classifyBuilding({ area: Symbol('a'), floors: Symbol('f') });
    f455c = Array.isArray(sw) && sw.length >= 4 && sw.every(Number.isFinite) && cb.kind === 'none' && same3('npc/js/life.js');
  } catch (e) { f455c = false; }
  check('F455c_life_sidewalkPath_bounds_classify_symbol_and_sync', f455c, 'npc/js/life.js guards out-of-bounds nodes in sidewalkPath, Symbol in classifyBuilding, and syncs 3x');

  // === F456: npc/js/dialogue.js ===
  // F456a: validate() tolerates null option entries and Symbol text without TypeError
  let f456a = false;
  try {
    const v = D.validate({ id: 't', start: 'a', nodes: { a: { text: Symbol('hi'), options: [null, { text: 'ok', end: true }] } } });
    f456a = !!(v && Array.isArray(v.errors) && v.ok === false);
  } catch (e) { f456a = false; }
  check('F456a_dialogue_validate_null_option_and_symbol', f456a, 'npc/js/dialogue.js validate() handles null options and Symbol text safely');

  // F456b: fill() Symbol-safe & Runner.node() skips null options
  let f456b = false;
  try {
    const s1 = D.fill(Symbol('t'), {});
    const s2 = D.fill('hi {x}', { x: Symbol('v') });
    const run = D.Runner({ id: 't', start: 'a', nodes: { a: { text: 'hello', options: [null, { text: 'bye', end: true }] } } }, {});
    const nd = run.node();
    f456b = typeof s1 === 'string' && typeof s2 === 'string' && nd && nd.options.length === 1;
  } catch (e) { f456b = false; }
  check('F456b_dialogue_fill_symbol_and_runner_null_option', f456b, 'npc/js/dialogue.js fill() guards Symbol and Runner.node() skips null options');

  // F456c: LLMHook.ask guards Symbol question, null rejection, null JSON, UMD root, & 3x sync
  let f456c = false;
  const origFetch = global.fetch;
  try {
    global.fetch = async () => Promise.reject(null);
    const h1 = D.LLMHook({ endpoint: 'https://example.invalid/llm' });
    const r1 = await h1.ask({}, Symbol('q'), {});
    global.fetch = async () => ({ ok: true, json: async () => null });
    const r2 = await h1.ask({}, 'hello', {});
    const src = fs.readFileSync(pDlg, 'utf8');
    f456c = r1 && r1.ok === false && r2 && r2.ok === false && /else if\s*\(root\)/.test(src) && same3('npc/js/dialogue.js');
  } catch (e) { f456c = false; } finally {
    if (origFetch === undefined) delete global.fetch; else global.fetch = origFetch;
  }
  check('F456c_dialogue_llm_guards_umd_and_sync', f456c, 'npc/js/dialogue.js LLMHook handles Symbol question, null reject, null json, strict UMD root, and syncs 3x');

  // === F457: present/js/geo.js ===
  // F457a: polygon helpers tolerate null vertices without TypeError
  let f457a = false;
  try {
    const dirty = [null, [0, 0], [10, 0], [10, 10], [0, 10]];
    const sa = G.signedArea(dirty);
    const ct = G.centroid(dirty);
    const bb = G.bbox(dirty);
    const pm = G.perimeter(dirty);
    const pi = G.pointInPolygon(5, 5, dirty);
    const ic = G.isConvex(dirty);
    const rt = G.rotate(dirty, 45);
    const tr = G.translate(dirty, 1, 2);
    const pa = G.principalAngle(dirty);
    f457a = Number.isFinite(sa) && sa > 0 && ct.every(Number.isFinite) && bb.every(Number.isFinite)
      && Number.isFinite(pm) && pi === true && ic === true && rt.length === 4 && tr.length === 4 && Number.isFinite(pa);
  } catch (e) { f457a = false; }
  check('F457a_present_geo_null_vertices_guards', f457a, 'present/js/geo.js polygon helpers handle null vertices safely');

  // F457b: solarPosition/itmToWgs84/sunVector NaN guards + buildMassing floor OOM cap & Symbol guard
  let f457b = false;
  try {
    const sp = G.solarPosition(NaN, NaN, NaN);
    const ll = G.itmToWgs84(NaN, NaN);
    const sv = G.sunVector(NaN, NaN);
    const mBig = G.buildMassing({ footprint: [[0, 0], [10, 0], [10, 10], [0, 10]], floors: 50000 });
    const mSym = G.buildMassing({ footprint: [[0, 0], [10, 0], [10, 10], [0, 10]], floors: Symbol('f'), floorHeight: Symbol('h') });
    f457b = Number.isFinite(sp.azimuth) && Number.isFinite(sp.elevation) && ll.every(Number.isFinite) && sv.every(Number.isFinite)
      && mBig.floorsBuilt <= 200 && mSym.floorsBuilt === 1;
  } catch (e) { f457b = false; }
  check('F457b_present_geo_solar_itm_and_massing_oom_symbol', f457b, 'present/js/geo.js guards NaN in solar/ITM/sunVector and caps/guards buildMassing floors');

  // F457c: surfaceSamples OOM cap + prismShadow/rayPrism null guards + strict UMD + 3x sync
  let f457c = false;
  try {
    const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const ss = G.surfaceSamples(sq, 0, 500, 0.2, 0.5);
    const ps = G.prismShadow(null, 0, 10, 0, 180, 45);
    const rp = G.rayPrism(null, null, null, 0, 10);
    const src = fs.readFileSync(pGeo, 'utf8');
    f457c = Array.isArray(ss) && ss.length <= 20000 && ps === null && rp === -1 && /else if\s*\(root\)/.test(src) && same3('present/js/geo.js');
  } catch (e) { f457c = false; }
  check('F457c_present_geo_samples_oom_prism_null_umd_and_sync', f457c, 'present/js/geo.js caps surfaceSamples against OOM, guards null prism/ray, strict UMD, and syncs 3x');

  // === F458: adapters/79-starlink-mesh-resilience.js ===
  // F458a: deeply frozen ASHDOD_MESH_NODES & EMERGENCY_SCENARIOS
  const f458a = Object.isFrozen(M79.ASHDOD_MESH_NODES[0]) && Object.isFrozen(M79.ASHDOD_MESH_NODES[0].enu)
    && Object.isFrozen(M79.ASHDOD_MESH_NODES[0].scene)
    && Object.isFrozen(M79.EMERGENCY_SCENARIOS.NOMINAL_FIBER_AND_STARLINK)
    && Object.isFrozen(M79.EMERGENCY_SCENARIOS.NOMINAL_FIBER_AND_STARLINK.failedNodes);
  check('F458a_mesh79_deeply_frozen_nodes_and_scenarios', f458a, '79-starlink-mesh-resilience deeply freezes nodes and scenarios');

  // F458b: createThreeMeshResilienceLayer guards partial THREE & idempotent dispose
  let f458b = false;
  try {
    const pNull = M79.createThreeMeshResilienceLayer({}, null, {});
    const disp = { g: 0, m: 0, i: 0 };
    class G3 { constructor() { this.attributes = {}; } setAttribute(k, a) { this.attributes[k] = a; } dispose() { disp.g++; } }
    class A3 { constructor(a) { this.array = a; this.needsUpdate = false; } }
    class M3 { dispose() { disp.m++; } }
    class C3 { setHex() {} }
    class O3 { constructor() { this.children = []; this.parent = null; this.position = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } add(c) { c.parent = this; this.children.push(c); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } } updateMatrix() {} }
    class I3 extends O3 { constructor() { super(); this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() { disp.i++; } }
    const fakeT = { Group: O3, OctahedronGeometry: G3, MeshBasicMaterial: M3, InstancedMesh: I3, BufferGeometry: G3, BufferAttribute: A3, LineBasicMaterial: M3, LineSegments: O3, Object3D: O3, Color: C3 };
    const layer = M79.createThreeMeshResilienceLayer(fakeT, null, {});
    layer.dispose();
    const g1 = disp.g, m1 = disp.m, i1 = disp.i;
    layer.dispose();
    f458b = pNull === null && disp.g === g1 && disp.m === m1 && disp.i === i1;
  } catch (e) { f458b = false; }
  check('F458b_mesh79_partial_three_and_idempotent_dispose', f458b, '79-starlink-mesh-resilience guards partial THREE and makes dispose() idempotent');

  // F458c: post-dispose applyScenario/updatePulse do not touch GPU buffers + strict UMD root guard
  let f458c = false;
  try {
    let touches = 0;
    class G3 { constructor() { this.attributes = {}; } setAttribute(k, a) { this.attributes[k] = a; } dispose() {} }
    class A3 { constructor(a) { this.array = a; this.needsUpdate = false; } }
    class M3 { dispose() {} }
    class C3 { setHex() {} }
    class O3 { constructor() { this.children = []; this.parent = null; this.position = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } add(c) { c.parent = this; this.children.push(c); } remove(c) { c.parent = null; } updateMatrix() {} }
    class I3 extends O3 { constructor() { super(); this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setMatrixAt() { touches++; } setColorAt() { touches++; } dispose() {} }
    const fakeT = { Group: O3, OctahedronGeometry: G3, MeshBasicMaterial: M3, InstancedMesh: I3, BufferGeometry: G3, BufferAttribute: A3, LineBasicMaterial: M3, LineSegments: O3, Object3D: O3, Color: C3 };
    const layer = M79.createThreeMeshResilienceLayer(fakeT, null, {});
    layer.dispose();
    const t0 = touches;
    layer.applyScenario('nominal');
    layer.updatePulse(5);
    const src = fs.readFileSync(pMesh, 'utf8');
    f458c = touches === t0 && /else if\s*\(root\)/.test(src);
  } catch (e) { f458c = false; }
  check('F458c_mesh79_post_dispose_noop_and_umd_guard', f458c, '79-starlink-mesh-resilience skips buffer writes after dispose() and guards strict UMD root');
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && window.NPCLife && window.NPCDialogue), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({
      faults: (YZW.faults || []).length,
      npcOk: !!(window.NPCLife && Number.isFinite(NPCLife.israelParts(1e18).y) && window.NPCDialogue && NPCDialogue.validate({ id: 'x', start: 'a', nodes: { a: { text: 'hi', options: [null, { text: 'ok', end: true }] } } }).ok === false),
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh105_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.npcOk, JSON.stringify({ errs, diag }));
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
  const res = { round: 105, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R105 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
