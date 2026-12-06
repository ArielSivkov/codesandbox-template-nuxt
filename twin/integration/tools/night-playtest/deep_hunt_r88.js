#!/usr/bin/env node
/* ציד עומק סבב 88 — deep_hunt_r88.js
 * מטרות (F387–F390):
 *  1) webgpu-lab/js/tileworker.js — גידור buf.byteLength<2 ב-fetchBuf, שימוש ב-Object.create(null) ב-names() נגד קריסת constructor, אימות key ב-geom וגידור CFG/NaN ב-decodeB5
 *  2) js/comparecov.js — דחיית מרחק/זווית שליליים ב-quality(), מניעת הרעלת NaN ב-accumulate(), ונרמול שם קובץ נגד traversal/גלישת 16-ביט ב-zip()
 *  3) js/gpslock.js — סינון קריאות עתידיות ב-estimate(), מניעת גלישת Infinity ב-1/(acc*acc) עבור acc זעיר, ושחזור tFirst/t0 מושחת ב-push()/status()
 *  4) mods/plugins/_common/mathooks.js (מסונכרן 2× ל-preview) — דחיית slot שאינו מחרוזת ו-meta פרימיטיבי, החזרת עותק מגן מ-meta(), וניקוי מטאדטה/חריץ ריק ב-withdraw()
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const WGPU = path.join(ROOT, 'webgpu-lab', 'js', 'tileworker.js');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R88_RESULTS.json');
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

async function runStatic() {
  // === F387: webgpu-lab/js/tileworker.js ===
  const wgSrc = fs.readFileSync(WGPU, 'utf8');
  let f387a = false, f387b = false, f387c = false;
  try {
    f387a = /buf\.byteLength\s*>=\s*2/.test(wgSrc);
  } catch (_) {}
  check('F387a_wgpu_tileworker_short_buf_guard', f387a, 'webgpu-lab/tileworker.js guards buf.byteLength >= 2 before new Uint8Array(buf, 0, 2)');

  try {
    const stripped = wgSrc.replace(/^import .*$/m, '').replace('const __T = { ShapeUtils, Vector2 };', 'const __T = { ShapeUtils: { triangulateShape: () => [[0,1,2]] }, Vector2: class { constructor(x,y){this.x=x;this.y=y;} } };').replace('const api = { handle };', 'const api = { handle, names, decodeB5 };');
    const win = {};
    const ctx = vm.createContext({ window: win, document: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, performance: { now: () => 0 } });
    vm.runInContext(stripped, ctx);
    const out = win.YZWorkerLocal.names({ n: 0, names: [], cen: new Float32Array(0), typ: [], roads: [{ name: 'constructor', pts: new Float32Array([1, 2, 3, 4]) }] }, 0, 0);
    f387b = Array.isArray(out.streets) && out.streets.length === 1 && out.streets[0][0] === 'constructor';
  } catch (_) { f387b = false; }
  check('F387b_wgpu_tileworker_names_proto_safe', f387b, 'webgpu-lab/tileworker.js names() uses Object.create(null) avoiding prototype crash');

  try {
    const stripped = wgSrc.replace(/^import .*$/m, '').replace('const __T = { ShapeUtils, Vector2 };', 'const __T = { ShapeUtils: { triangulateShape: () => [[0,1,2]] }, Vector2: class { constructor(x,y){this.x=x;this.y=y;} } };').replace('const api = { handle };', 'const api = { handle, decodeB5 };');
    const win = {};
    const ctx = vm.createContext({ window: win, document: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, performance: { now: () => 0 } });
    vm.runInContext(stripped, ctx);
    let geomRejected = false;
    try {
      const r = await win.YZWorkerLocal.handle({ type: 'geom', key: '../../etc/passwd', k: 0 });
      geomRejected = r && r.ok === false;
    } catch (_) { geomRejected = true; }
    // Verify valid terrain buf + null/NaN building entry in decodeB5
    const tbuf = new ArrayBuffer(20 + 2 * 2 * 2);
    const dv = new DataView(tbuf); dv.setUint16(14, 2, true); dv.setUint16(18, 25, true);
    const M = win.YZWorkerLocal.decodeB5({ b: [null, { i: 'w1', a: NaN, z: undefined, h: NaN, s: Infinity, r: [[[0, 0, 100, 0, 0, 100]]] }] }, tbuf, '164_634');
    f387c = geomRejected && Number.isFinite(M.base[1]) && Number.isFinite(M.h[1]) && Number.isFinite(M.area[1]);
  } catch (_) { f387c = false; }
  check('F387c_wgpu_tileworker_geom_key_and_decodeB5_null', f387c, 'webgpu-lab/tileworker.js validates geom key & guards null/NaN buildings in decodeB5');

  // === F388: js/comparecov.js ===
  delete require.cache[require.resolve(path.join(WORLD, 'js', 'comparecov.js'))];
  const CC = require(path.join(WORLD, 'js', 'comparecov.js'));
  let f388a = false, f388b = false, f388c = false;
  try {
    f388a = CC.quality(-10, -5) === 0 && CC.quality(10, -1) === 0 && CC.quality(10, 10) === 2;
  } catch (_) {}
  check('F388a_comparecov_negative_quality', f388a, 'comparecov.quality rejects negative distance/incidence angle');

  try {
    const cov = new Map();
    CC.accumulate(cov, [{ id: 'b1', edges: [{ i: 0, q: NaN, d: NaN, f: NaN }, { i: 0, q: 2, d: 10, f: 1 }] }]);
    const st = cov.get('b1') && cov.get('b1').get(0);
    f388b = !!(st && st.q === 2 && st.d === 10 && st.f === 1);
  } catch (_) {}
  check('F388b_comparecov_accumulate_nan_poison', f388b, 'comparecov.accumulate ignores NaN edge metrics so valid observations are not locked out');

  try {
    const z = CC.zip([{ name: '../../etc/passwd', data: new Uint8Array([65]) }, { name: 'a'.repeat(500) + '.txt', data: new Uint8Array([66]) }]);
    const txt = Buffer.from(z).toString('latin1');
    const dv = new DataView(z.buffer, z.byteOffset, z.byteLength);
    const n1 = dv.getUint16(26, true);
    f388c = !txt.includes('..') && n1 > 0 && n1 <= 255;
  } catch (_) {}
  check('F388c_comparecov_zip_filename_sanitize', f388c, 'comparecov.zip strips path traversal (..) & caps filename length <= 255');

  // === F389: js/gpslock.js ===
  delete require.cache[require.resolve(path.join(WORLD, 'js', 'gpslock.js'))];
  const GPS = require(path.join(WORLD, 'js', 'gpslock.js'));
  let f389a = false, f389b = false, f389c = false;
  try {
    const st = GPS.create(100);
    GPS.push(st, { lat: 31.8, lon: 34.65, acc: 3, t: 999999 }); // far future timestamp
    const e = GPS.estimate(st, 105);
    f389a = e === null;
  } catch (_) {}
  check('F389a_gpslock_reject_future_fixes', f389a, 'gpslock.estimate ignores fixes far in the future');

  try {
    const st = GPS.create(100);
    GPS.push(st, { lat: 31.8, lon: 34.65, acc: 1e-200, t: 101 });
    GPS.push(st, { lat: 31.8, lon: 34.65, acc: 1e-200, t: 102 });
    const e = GPS.estimate(st, 103);
    f389b = !!(e && Number.isFinite(e.lat) && Number.isFinite(e.lon) && e.n === 2);
  } catch (_) {}
  check('F389b_gpslock_tiny_acc_no_overflow', f389b, 'gpslock.estimate avoids 1/(acc*acc) Infinity overflow on tiny acc');

  try {
    const st = { t0: NaN, tFirst: NaN, fixes: [] };
    GPS.push(st, { lat: 31.8, lon: 34.65, acc: 3, t: 10 });
    const s = GPS.status(st, 25);
    f389c = st.tFirst === 10 && s.done === true && s.reason === 'nofix';
  } catch (_) {}
  check('F389c_gpslock_corrupt_tFirst_recovery', f389c, 'gpslock recovers from non-finite tFirst in push() and status()');

  // === F390: mods/plugins/_common/mathooks.js (2x synced) ===
  const mhSrc = fs.readFileSync(path.join(WORLD, 'mods', 'plugins', '_common', 'mathooks.js'), 'utf8');
  let f390a = false, f390b = false, f390c = false;
  try {
    const ctx = vm.createContext({ console, Map, Set, Object, Array, String });
    vm.runInContext(mhSrc, ctx);
    const M = ctx.YZMAT;
    M.provide(123, { a: 1 }, 'primitive-meta');
    M.provide('wall', { a: 2 }, 'primitive-meta');
    const meta = M.meta('wall');
    f390a = M.get(123) === null && meta && !('0' in meta);
  } catch (_) {}
  check('F390a_mathooks_slot_type_and_meta_object', f390a, 'mathooks rejects non-string slot & primitive meta spread');

  try {
    const ctx = vm.createContext({ console, Map, Set, Object, Array, String });
    vm.runInContext(mhSrc, ctx);
    const M = ctx.YZMAT;
    M.provide('roof', { a: 1 }, { owner: 'bld' });
    const m1 = M.meta('roof');
    m1.owner = 'MUTATED';
    f390b = M.meta('roof').owner === 'bld';
  } catch (_) {}
  check('F390b_mathooks_meta_defensive_copy', f390b, 'mathooks.meta() returns defensive copy protecting internal metadata');

  try {
    const ctx = vm.createContext({ console, Map, Set, Object, Array, String });
    vm.runInContext(mhSrc, ctx);
    const M = ctx.YZMAT;
    M.provide('tempSlot', { a: 1 }, { owner: 'temp' });
    M.withdraw('tempSlot');
    f390c = M.meta('tempSlot') === null && M.slots().length === 0;
  } catch (_) {}
  check('F390c_mathooks_withdraw_cleans_empty_slot', f390c, 'mathooks.withdraw() clears stale meta & prunes empty unreferenced slot');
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
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, yzmat: !!window.YZMAT, gps: !!window.GPSLock }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh88_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.yzmat && diag.gps, JSON.stringify({ errs, diag }));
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
  const res = { round: 88, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R88 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
