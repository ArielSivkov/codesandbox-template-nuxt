#!/usr/bin/env node
/* ציד עומק סבב 84 — deep_hunt_r84.js
 * מטרות (F371–F374):
 *  1) adapters/lab/70-lighthouse.js — גידור THREE.DataTexture חסר + needsUpdate, גידור init() עם YZW_placeITM בלי world.scene וגידור scene.add, סימון userData.__disposed ב-dispose()
 *  2) adapters/lab/77-givat-yona-graffiti-wall.js — גידור THREE.DataTexture חסר + needsUpdate, גידור מתודות dispose() חסרות ב-free(), סימון userData.__disposed ב-dispose()
 *  3) adapters/lab/79-jonah-plaque.js — גידור THREE.DataTexture חסר + needsUpdate, גידור מתודות dispose() חסרות ב-free(), סימון userData.__disposed ב-dispose()
 *  4) adapters/lab/19-sean-heights.js — גידור window.YZ_BOVR מושחת (מחרוזת/מערך), אידמפוטנטיות בטעינה כפולה (לא דורס count ל-0), גידור רשומת null קיימת
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const LAB = path.join(WORLD, 'adapters', 'lab');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R84_RESULTS.json');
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

function makeRichThree(opts = {}) {
  const stats = { geos: [], mats: [], maps: [] };
  class Obj {
    constructor() {
      this.children = []; this.parent = null; this.userData = {};
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
      this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
      this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
    }
    add(...xs) { for (const x of xs) if (x) { x.parent = this; this.children.push(x); } return this; }
    remove(x) { const i = this.children.indexOf(x); if (i >= 0) { this.children.splice(i, 1); x.parent = null; } return this; }
    traverse(fn) { fn(this); for (const c of this.children.slice()) if (c.traverse) c.traverse(fn); }
  }
  class Geo {
    constructor() { this.disposed = false; stats.geos.push(this); }
    translate() { return this; }
    dispose() { this.disposed = true; }
  }
  class Tex {
    constructor() { this.disposed = false; this.needsUpdate = false; stats.maps.push(this); }
    dispose() { this.disposed = true; }
  }
  class Mat {
    constructor(p = {}) { this.disposed = false; this.map = p.map || null; stats.mats.push(this); }
    dispose() { this.disposed = true; }
  }
  class Mesh extends Obj {
    constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; }
  }
  const T = {
    Group: Obj, Mesh,
    BoxGeometry: Geo, CylinderGeometry: Geo, SphereGeometry: Geo, PlaneGeometry: Geo, TorusGeometry: Geo,
    MeshStandardMaterial: Mat, CanvasTexture: Tex, SRGBColorSpace: 'srgb',
  };
  if (!opts.noDataTex) T.DataTexture = Tex;
  return { THREE: T, stats };
}

function runStatic() {
  // === F371: 70-lighthouse.js ===
  const s70 = fs.readFileSync(path.join(LAB, '70-lighthouse.js'), 'utf8');
  let f371a = false, f371b = false, f371c = false;
  try {
    const { THREE } = makeRichThree({ noDataTex: true });
    let reg = null;
    vm.runInContext(s70, vm.createContext({ THREE, window: {}, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    const sc = new THREE.Group();
    reg.init({ scene: sc });
    f371a = sc.children.length === 1;
    reg.dispose();
  } catch (e) { f371a = false; }
  check('F371a_lighthouse_no_DataTexture', f371a, '70-lighthouse must not crash when THREE.DataTexture is absent in headless');

  try {
    const { THREE, stats } = makeRichThree();
    let reg = null, placed = null;
    const win = { YZW_placeITM(o, E, N) { placed = { o, E, N }; } };
    vm.runInContext(s70, vm.createContext({ THREE, window: win, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    reg.init({ scene: {} }); // world.scene without .add, using YZW_placeITM
    const okPlace = !!(placed && placed.o && stats.maps.every(t => t.needsUpdate === true));
    reg.dispose();
    // Also must not crash when scene has no .add and no YZW_placeITM
    delete win.YZW_placeITM;
    reg.init({ scene: {} });
    f371b = okPlace;
  } catch (e) { f371b = false; }
  check('F371b_lighthouse_placeITM_and_needsUpdate', f371b, '70-lighthouse init works with YZW_placeITM alone & sets DataTexture.needsUpdate');

  try {
    const { THREE } = makeRichThree();
    let reg = null;
    vm.runInContext(s70, vm.createContext({ THREE, window: {}, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    const sc = new THREE.Group();
    reg.init({ scene: sc });
    const root = sc.children[0];
    delete root.userData;
    reg.dispose();
    reg.dispose();
    f371c = !!(root.userData && root.userData.__disposed === true);
  } catch (e) { f371c = false; }
  check('F371c_lighthouse_disposed_flag', f371c, '70-lighthouse dispose marks userData.__disposed=true');

  // === F372: 77-givat-yona-graffiti-wall.js ===
  const s77 = fs.readFileSync(path.join(LAB, '77-givat-yona-graffiti-wall.js'), 'utf8');
  let f372a = false, f372b = false, f372c = false;
  try {
    const { THREE } = makeRichThree({ noDataTex: true });
    let reg = null;
    vm.runInContext(s77, vm.createContext({ THREE, window: {}, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    const sc = new THREE.Group();
    reg.init({ scene: sc });
    f372a = sc.children.length === 1;
    reg.dispose();
  } catch (e) { f372a = false; }
  check('F372a_graffiti_no_DataTexture', f372a, '77-graffiti must not crash when THREE.DataTexture is absent');

  try {
    const { THREE, stats } = makeRichThree();
    let reg = null;
    vm.runInContext(s77, vm.createContext({ THREE, window: {}, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    const sc = new THREE.Group();
    reg.init({ scene: sc });
    const root = sc.children[0];
    // Strip dispose methods on one geo/mat/tex to verify defensive guards
    if (stats.geos[0]) delete stats.geos[0].dispose;
    if (stats.mats[0]) delete stats.mats[0].dispose;
    if (stats.maps[0]) delete stats.maps[0].dispose;
    const dtOk = stats.maps.every(t => t.needsUpdate === true);
    reg.dispose();
    f372b = dtOk && sc.children.length === 0;
  } catch (e) { f372b = false; }
  check('F372b_graffiti_safe_dispose_and_needsUpdate', f372b, '77-graffiti sets needsUpdate & guards missing .dispose()');

  try {
    const { THREE } = makeRichThree();
    let reg = null;
    vm.runInContext(s77, vm.createContext({ THREE, window: {}, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    const sc = new THREE.Group();
    reg.init({ scene: sc });
    const root = sc.children[0];
    delete root.userData;
    reg.dispose();
    reg.dispose();
    f372c = !!(root.userData && root.userData.__disposed === true);
  } catch (e) { f372c = false; }
  check('F372c_graffiti_disposed_flag', f372c, '77-graffiti dispose marks userData.__disposed=true');

  // === F373: 79-jonah-plaque.js ===
  const s79 = fs.readFileSync(path.join(LAB, '79-jonah-plaque.js'), 'utf8');
  let f373a = false, f373b = false, f373c = false;
  try {
    const { THREE } = makeRichThree({ noDataTex: true });
    let reg = null;
    vm.runInContext(s79, vm.createContext({ THREE, window: {}, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    const sc = new THREE.Group();
    reg.init({ scene: sc });
    f373a = sc.children.length === 1;
    reg.dispose();
  } catch (e) { f373a = false; }
  check('F373a_plaque_no_DataTexture', f373a, '79-plaque must not crash when THREE.DataTexture is absent');

  try {
    const { THREE, stats } = makeRichThree();
    let reg = null;
    vm.runInContext(s79, vm.createContext({ THREE, window: {}, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    const sc = new THREE.Group();
    reg.init({ scene: sc });
    if (stats.geos[0]) delete stats.geos[0].dispose;
    if (stats.mats[0]) delete stats.mats[0].dispose;
    if (stats.maps[0]) delete stats.maps[0].dispose;
    const dtOk = stats.maps.every(t => t.needsUpdate === true);
    reg.dispose();
    f373b = dtOk && sc.children.length === 0;
  } catch (e) { f373b = false; }
  check('F373b_plaque_safe_dispose_and_needsUpdate', f373b, '79-plaque sets needsUpdate & guards missing .dispose()');

  try {
    const { THREE } = makeRichThree();
    let reg = null;
    vm.runInContext(s79, vm.createContext({ THREE, window: {}, YZW: { register(x) { reg = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
    const sc = new THREE.Group();
    reg.init({ scene: sc });
    const root = sc.children[0];
    delete root.userData;
    reg.dispose();
    reg.dispose();
    f373c = !!(root.userData && root.userData.__disposed === true);
  } catch (e) { f373c = false; }
  check('F373c_plaque_disposed_flag', f373c, '79-plaque dispose marks userData.__disposed=true');

  // === F374: 19-sean-heights.js ===
  const s19 = fs.readFileSync(path.join(LAB, '19-sean-heights.js'), 'utf8');
  let f374a = false, f374b = false, f374c = false;
  try {
    const win = { YZ_BOVR: 'corrupt-string' };
    vm.runInContext(s19, vm.createContext({ window: win, location: { search: '' }, URLSearchParams, Object, Math, Array }));
    f374a = win.YZ_BOVR && typeof win.YZ_BOVR === 'object' && !('0' in win.YZ_BOVR) && win.YZ_SEAN_HEIGHTS.count > 4000;
  } catch (e) { f374a = false; }
  check('F374a_sean_corrupt_BOVR', f374a, '19-sean-heights ignores corrupt string/array YZ_BOVR instead of spreading char keys');

  try {
    const win = {};
    const ctx = vm.createContext({ window: win, location: { search: '' }, URLSearchParams, Object, Math, Array });
    vm.runInContext(s19, ctx);
    const first = win.YZ_SEAN_HEIGHTS && win.YZ_SEAN_HEIGHTS.count;
    vm.runInContext(s19, ctx);
    const second = win.YZ_SEAN_HEIGHTS && win.YZ_SEAN_HEIGHTS.count;
    f374b = first > 4000 && second === first;
  } catch (e) { f374b = false; }
  check('F374b_sean_idempotent_reload', f374b, '19-sean-heights double load preserves YZ_SEAN_HEIGHTS.count instead of zeroing');

  try {
    const win = { YZ_BOVR: { w100406021: null, w100406023: { h: 99, f: 30 } } };
    vm.runInContext(s19, vm.createContext({ window: win, location: { search: '' }, URLSearchParams, Object, Math, Array }));
    f374c = !!(win.YZ_BOVR.w100406021 && win.YZ_BOVR.w100406021.h === 4.23 && win.YZ_BOVR.w100406023 && win.YZ_BOVR.w100406023.h === 99);
  } catch (e) { f374c = false; }
  check('F374c_sean_null_entry_does_not_block', f374c, '19-sean-heights lets null placeholder be filled while real override wins');
}

function serveStatic(root) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gz': 'application/gzip' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(root, decodeURIComponent(u));
      if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
      const ext = path.extname(fp).toLowerCase();
      const hdr = { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
      res.writeHead(200, hdr);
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
      sean: window.YZ_SEAN_HEIGHTS ? window.YZ_SEAN_HEIGHTS.count : 0,
      hasLH: !!(YZW.world && YZW.world.scene && YZW.world.scene.getObjectByName('lab-lighthouse')),
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh84_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.sean > 4000, JSON.stringify({ errs, diag }));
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
  const res = { round: 84, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R84 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
