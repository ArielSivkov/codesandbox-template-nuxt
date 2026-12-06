#!/usr/bin/env node
/* ציד עומק סבב 85 — deep_hunt_r85.js
 * מטרות (F375–F378):
 *  1) adapters/00-pres.js — גידור URLSearchParams חסר/זורק, אידמפוטנטיות נגד טיימרים/מאזינים כפולים, גידור p.after + YZW.bus.on + document.addEventListener
 *  2) adapters/19-ashdod-gis-layer13-heights.js — סימון userData.__disposed ב-dispose() (תאימות 69-place-itm), גידור THREE חלקי ו-geo/mat.dispose, נרמול c[6] ב-ingestCityRecords
 *  3) adapters/15-sea-lod-governor.js — מניעת גלישת Infinity ב-computeBoundingSphereSafe (Math.hypot), גידור createHostDescriptor().init(null) ו-hostApi.on שזורק, תחימת center/seaY נגד גלישת Float32
 *  4) adapters/90-pending.js — אידמפוטנטיות בטעינה כפולה, מתודות init/update/dispose בטוחות, שימור הגנת YZW חסר
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const ADP = path.join(WORLD, 'adapters');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R85_RESULTS.json');
const AFTER = process.argv.includes('--after');

const findings = [];
const checks = [];
function addFinding(id, msg, detail) { findings.push({ id, msg, detail }); }
function check(name, cond, detail) {
  checks.push({ name, ok: !!cond, detail });
  if (!cond) addFinding(name, name, detail);
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) {
    try { return require(p); } catch (e) { /* try next */ }
  }
  throw new Error('playwright not found');
}

function runStatic() {
  // === F375: adapters/00-pres.js ===
  const s00 = fs.readFileSync(path.join(ADP, '00-pres.js'), 'utf8');
  let f375a = false, f375b = false, f375c = false;
  try {
    vm.runInContext(s00, vm.createContext({ window: {}, document: {}, location: { search: '?pres=1' } }));
    f375a = true;
  } catch (e) { f375a = false; }
  check('F375a_pres_no_URLSearchParams', f375a, '00-pres must not crash when URLSearchParams is absent');

  try {
    let onCalls = 0, ivCalls = 0;
    const win = { addEventListener() {} };
    const doc = { readyState: 'complete', head: null, getElementById() { return null; } };
    const yzw = { bus: { on() { onCalls++; } } };
    win.YZW = yzw;
    const ctx = vm.createContext({
      window: win, document: doc, location: { search: '?pres=1', pathname: '/', hash: '' },
      URLSearchParams, YZW: yzw,
      setInterval(fn) { ivCalls++; fn(); return ivCalls; }, clearInterval() {},
    });
    vm.runInContext(s00, ctx);
    vm.runInContext(s00, ctx);
    f375b = onCalls === 1 && ivCalls === 2;
  } catch (e) { f375b = false; }
  check('F375b_pres_idempotent_double_load', f375b, '00-pres double load must not duplicate bus listeners or intervals');

  try {
    let inserted = false;
    const pEl = { parentNode: { insertBefore(n) { inserted = true; return n; } }, nextSibling: null };
    const loadEl = { querySelector(sel) { return sel === 'p' ? pEl : null; } };
    const win = { YZW: { bus: {} } };
    const doc = {
      readyState: 'complete', head: null,
      getElementById(id) { return id === 'load' ? loadEl : null; },
      createElement() { return { className: '', innerHTML: '' }; },
    };
    const ctx = vm.createContext({
      window: win, document: doc, location: { search: '?pres=1', pathname: '/', hash: '' },
      URLSearchParams, YZW: win.YZW,
      setInterval(fn) { fn(); return 1; }, clearInterval() {},
    });
    vm.runInContext(s00, ctx);
    f375c = inserted === true;
  } catch (e) { f375c = false; }
  check('F375c_pres_dom_after_and_bus_on_guards', f375c, '00-pres handles missing p.after() and missing YZW.bus.on()');

  // === F376: adapters/19-ashdod-gis-layer13-heights.js ===
  const s19 = fs.readFileSync(path.join(ADP, '19-ashdod-gis-layer13-heights.js'), 'utf8');
  let f376a = false, f376b = false, f376c = false;
  try {
    let reg = null, placed = null;
    class Obj { constructor() { this.children = []; this.userData = {}; this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } add(x) { x.parent = this; this.children.push(x); } remove(x) { x.parent = null; } updateMatrix() {} }
    class Geo { dispose() {} }
    class Mat { dispose() {} }
    class Inst extends Obj { constructor(g, m, c) { super(); this.geometry = g; this.material = m; this.count = c; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} dispose() {} }
    class Col { setHex() {} }
    const THREE = { Group: Obj, Object3D: Obj, BoxGeometry: Geo, MeshStandardMaterial: Mat, InstancedMesh: Inst, Color: Col };
    const win = { THREE, YZW: { register(d) { reg = d; } }, YZW_placeITM(g) { placed = g; } };
    vm.runInContext(s19, vm.createContext({ window: win, globalThis: win, Math, Number, Object, Array, console }));
    const w = { scene: { add() {}, remove() {} } };
    reg.init(w);
    delete placed.userData;
    reg.dispose(w);
    f376a = !!(placed && placed.userData && placed.userData.__disposed === true);
  } catch (e) { f376a = false; }
  check('F376a_gis19_disposed_flag', f376a, '19-ashdod-gis dispose marks S.group.userData.__disposed=true');

  try {
    let reg = null;
    const win = { THREE: { Group: function () { this.children = []; this.add = () => {}; } }, YZW: { register(d) { reg = d; } } };
    vm.runInContext(s19, vm.createContext({ window: win, globalThis: win, Math, Number, Object, Array, console }));
    const w = { scene: { add() {}, remove() {} } };
    reg.init(w); // partial THREE lacking BoxGeometry/InstancedMesh
    reg.dispose(w);
    f376b = true;
  } catch (e) { f376b = false; }
  check('F376b_gis19_partial_THREE_guard', f376b, '19-ashdod-gis init/dispose must not crash on partial THREE');

  try {
    const win = {};
    vm.runInContext(s19, vm.createContext({ window: win, globalThis: win, Math, Number, Object, Array, console }));
    const api = win.TwinAshdodGisHeights;
    api.ingestCityRecords([[166000, 634000, 15, 5, 200, 999888777, NaN, 0.55, 10]]);
    const hit = api.queryNearest(166000, 634000, 5);
    f376c = !!(hit && Number.isFinite(hit.tier));
  } catch (e) { f376c = false; }
  check('F376c_gis19_ingest_tier_finite', f376c, '19-ashdod-gis ingestCityRecords normalizes non-finite c[6] tier');

  // === F377: adapters/15-sea-lod-governor.js ===
  const gov = require(path.join(ADP, '15-sea-lod-governor.js'));
  let f377a = false, f377b = false, f377c = false;
  try {
    const bs = gov.computeBoundingSphereSafe([1e200, 0, 0, -1e200, 0, 0]);
    f377a = bs && bs.hasNaN === false && Number.isFinite(bs.radius) && bs.radius > 0;
  } catch (e) { f377a = false; }
  check('F377a_sealod_boundingSphere_no_overflow', f377a, '15-sea-lod computeBoundingSphereSafe avoids dx*dx Infinity overflow');

  try {
    const desc = gov.createHostDescriptor();
    const rNull = desc.init(null);
    const w = {};
    let threw = false;
    try { desc.init(w, { on() { throw new Error('boom'); } }); } catch (_) { threw = true; }
    desc.dispose();
    f377b = rNull === null && !threw && !w.seaLodGovernor;
  } catch (e) { f377b = false; }
  check('F377b_sealod_descriptor_init_guards', f377b, '15-sea-lod createHostDescriptor.init(null) returns null & guards hostApi.on throw');

  try {
    const ring = gov.buildSingleRingGeometry(gov.TIER_PROFILES.low.rings[0], { x: 1e50, z: -1e50 }, { seaLevel: 1e50 });
    f377c = ring && ring.boundingSphere && ring.boundingSphere.hasNaN === false && Number.isFinite(ring.boundingSphere.radius);
  } catch (e) { f377c = false; }
  check('F377c_sealod_clamp_extreme_coords', f377c, '15-sea-lod clamps extreme center/seaLevel against Float32 Infinity overflow');

  // === F378: adapters/90-pending.js ===
  const s90 = fs.readFileSync(path.join(ADP, '90-pending.js'), 'utf8');
  let f378a = false, f378b = false, f378c = false;
  try {
    const regs = [];
    const yzw = { register(d) { regs.push(d); } };
    const ctx = vm.createContext({ YZW: yzw, Object, Array });
    vm.runInContext(s90, ctx);
    vm.runInContext(s90, ctx);
    f378a = regs.length === 2;
  } catch (e) { f378a = false; }
  check('F378a_pending_idempotent_double_load', f378a, '90-pending double load must not duplicate pending registrations');

  try {
    const regs = [];
    const yzw = { register(d) { regs.push(d); } };
    vm.runInContext(s90, vm.createContext({ YZW: yzw, Object, Array }));
    f378b = regs.length === 2 && regs.every(d => typeof d.init === 'function' && typeof d.update === 'function' && typeof d.dispose === 'function');
  } catch (e) { f378b = false; }
  check('F378b_pending_lifecycle_hooks', f378b, '90-pending descriptors expose safe no-op init/update/dispose');

  try {
    const regs = [];
    const yzw = { register(d) { regs.push(d); } };
    vm.runInContext(s90, vm.createContext({ YZW: yzw, Object, Array }));
    for (const d of regs) { d.init(null); d.update(NaN, null); d.dispose(null); }
    f378c = regs.every(d => typeof d.id === 'string' && typeof d.pending === 'string' && Array.isArray(d.provides));
  } catch (e) { f378c = false; }
  check('F378c_pending_safe_invocation', f378c, '90-pending lifecycle methods execute cleanly with null/NaN');
}

function serveStatic(root) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gz': 'application/gzip' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(root, decodeURIComponent(u));
      if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({
      faults: (YZW.faults || []).length,
      gis: !!(window.TwinAshdodGisHeights),
      gov: !!(window.ESHSeaLodGovernor),
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh85_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.gov, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 85, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R85 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
