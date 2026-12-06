#!/usr/bin/env node
/* ציד עומק סבב 87 — deep_hunt_r87.js
 * מטרות (F383–F386 — סורק ומנוע אריחים):
 *  1) scan/worker.js — try/catch+null req ב-fetch וגידור !env.DB (503), גידור c.data מושחת ו-r.results ב-/api/img+/api/list, גידור env.SCAN והסרת דליפת שגיאות ב-507
 *  2) scan/worker_v3.js — גידור req=null (400), דחיית העלאה ריקה של 0 בתים (400), גידור toU8 מול מחרוזת ותקרת MAX_FRAME_BYTES ב-readFrameD1
 *  3) scan/scan_sw.js — גידור headless ללא self, חסימת dataUrlToBytes ענק (>36M) או בלי data:, גידור uploadOne(null) + דחיית צילום 0-בתים ב-flushQueue
 *  4) engine/map/js/tileworker.js — גידור importScripts ב-headless, אימות key מספרי (/^-?\d+_-?\d+$/) ב-build/geom ו-CFG.tile, וגידור NaN בשדות בניינים ב-decodeB5
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SCAN = path.join(ROOT, 'scan');
const ENG = path.join(ROOT, 'engine', 'map', 'js');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R87_RESULTS.json');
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
  const w1Mod = await import(pathToFileURL(path.join(SCAN, 'worker.js')).href + '?r87=' + Date.now());
  const w3Mod = await import(pathToFileURL(path.join(SCAN, 'worker_v3.js')).href + '?r87=' + Date.now());
  const swSrc = fs.readFileSync(path.join(SCAN, 'scan_sw.js'), 'utf8');
  const twSrc = fs.readFileSync(path.join(ENG, 'tileworker.js'), 'utf8');

  // === F383: scan/worker.js ===
  let f383a = false, f383b = false, f383c = false;
  try {
    const rNull = await w1Mod.default.fetch(null, {});
    const rNoDb = await w1Mod.default.fetch(new Request('https://x/api/list', { headers: { 'X-Key': 'secret123456' } }), { SCAN_KEY: 'secret123456' });
    f383a = !!(rNull && rNull.status === 400 && rNoDb && rNoDb.status === 503);
  } catch (e) { f383a = false; }
  check('F383a_scan_w1_null_req_and_no_db', f383a, 'scan/worker.js guards null req (400) & missing env.DB (503)');

  try {
    const badDb = {
      prepare() {
        const st = { bind() { return st; }, async all() { return { results: [{ data: 'corrupt-str' }] }; } };
        return st;
      },
    };
    const rImg = await w1Mod.default.fetch(new Request('https://x/api/img?session=s1&name=a.jpg', { headers: { 'X-Key': 'secret123456' } }), { SCAN_KEY: 'secret123456', DB: badDb });
    f383b = rImg && rImg.status === 500;
  } catch (e) { f383b = false; }
  check('F383b_scan_w1_corrupt_chunk_data', f383b, 'scan/worker.js rejects non-buffer chunk data in /api/img');

  try {
    const failDb = { prepare() { return { bind() { return this; } }; }, async batch() { throw new Error('SECRET_D1_ERR'); } };
    const rFail = await w1Mod.default.fetch(new Request('https://x/api/upload?session=s1&name=a.jpg', { method: 'POST', headers: { 'X-Key': 'secret123456' }, body: new Uint8Array(1500) }), { SCAN_KEY: 'secret123456', DB: failDb });
    const j = await rFail.json();
    f383c = rFail.status === 507 && !JSON.stringify(j).includes('SECRET_D1_ERR');
  } catch (e) { f383c = false; }
  check('F383c_scan_w1_no_kv_crash_and_no_error_leak', f383c, 'scan/worker.js guards missing env.SCAN & omits raw D1/KV errors on 507');

  // === F384: scan/worker_v3.js ===
  const K3 = 'K12345678', ADM3 = 'ADMIN_secret_0123456789abcdef';
  let f384a = false, f384b = false, f384c = false;
  try {
    const rNull = await w3Mod.default.fetch(null, {});
    f384a = !!(rNull && rNull.status === 400);
  } catch (e) { f384a = false; }
  check('F384a_scan_w3_null_req', f384a, 'scan/worker_v3.js returns 400 cleanly on null req');

  try {
    const rEmpty = await w3Mod.default.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=e.jpg', { method: 'POST', headers: { 'X-Key': K3 }, body: new Uint8Array(0) }), { SCAN_KEY: K3 });
    f384b = !!(rEmpty && rEmpty.status === 400);
  } catch (e) { f384b = false; }
  check('F384b_scan_w3_reject_empty_upload', f384b, 'scan/worker_v3.js rejects 0-byte empty uploads with 400');

  try {
    const corruptDb = {
      prepare(sql) {
        const st = {
          bind() { return st; },
          async run() { return {}; },
          async first() { return { content_type: 'image/jpeg', byte_size: 10, meta_json: '{}', image_blob: 'not-bytes' }; },
          async all() { return { results: [] }; },
        };
        return st;
      },
    };
    const rC = await w3Mod.default.fetch(new Request('https://scan.esh27.com/api/frame?session=s1&name=x.jpg', { headers: { 'X-Admin-Key': ADM3 } }), { SCAN_KEY: K3, PROFILE_ADMIN_KEY: ADM3, DB: corruptDb });
    const w3Src = fs.readFileSync(path.join(SCAN, 'worker_v3.js'), 'utf8');
    f384c = rC.status === 500 && /ArrayBuffer\.isView/.test(w3Src);
  } catch (e) { f384c = false; }
  check('F384c_scan_w3_toU8_corrupt_type_guard', f384c, 'scan/worker_v3.js guards toU8 against corrupt string blob & caps readFrameD1');

  // === F385: scan/scan_sw.js ===
  let f385a = false, f385b = false, f385c = false;
  try {
    // Must load cleanly in headless context without `self`
    vm.runInContext(swSrc, vm.createContext({ console, Date, URL, Uint8Array, String, Number, Math, Object, Array, JSON, encodeURIComponent, atob, btoa, Promise, parseInt }));
    f385a = true;
  } catch (e) { f385a = false; }
  check('F385a_sw_headless_no_self', f385a, 'scan_sw.js must not throw when self is undefined');

  try {
    const ctx = vm.createContext({ console, Date, URL, Uint8Array, String, Number, Math, Object, Array, JSON, encodeURIComponent, atob, btoa, Promise, parseInt });
    vm.runInContext(swSrc + '\nthis.__d = dataUrlToBytes;', ctx);
    const bad1 = ctx.__d('not-a-data-url,AAAA');
    const bad2 = ctx.__d(12345);
    const ok1 = ctx.__d('data:image/jpeg;base64,AQI=');
    f385b = bad1.length === 0 && bad2.length === 0 && ok1.length === 2 && ok1[0] === 1 && ok1[1] === 2;
  } catch (e) { f385b = false; }
  check('F385b_sw_dataUrl_validation', f385b, 'scan_sw.js dataUrlToBytes requires string starting with data: and caps length');

  try {
    let called = false;
    const ctx = vm.createContext({
      self: { addEventListener() {}, location: { origin: 'https://scan.esh27.com' } },
      fetch: async () => { called = true; return { ok: true }; },
      console, Date, URL, Uint8Array, String, Number, Math, Object, Array, JSON, encodeURIComponent, atob, btoa, Promise, parseInt,
    });
    vm.runInContext(swSrc + '\nthis.__u = uploadOne;', ctx);
    const rNull = await ctx.__u(null, 'k', 0);
    f385c = rNull === null && !called;
  } catch (e) { f385c = false; }
  check('F385c_sw_uploadOne_null_guard', f385c, 'scan_sw.js uploadOne guards null/invalid item without crashing or calling fetch');

  // === F386: engine/map/js/tileworker.js ===
  let f386a = false, f386b = false, f386c = false;
  try {
    // Headless load without `document` AND without `importScripts`
    const ctx = vm.createContext({
      self: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON,
      Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer,
      performance: { now: () => 0 },
    });
    vm.runInContext(twSrc, ctx);
    f386a = typeof ctx.self.onmessage === 'function';
  } catch (e) { f386a = false; }
  check('F386a_tileworker_headless_no_importScripts', f386a, 'engine/map/js/tileworker.js loads cleanly without importScripts');

  try {
    const win = { THREE: { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } } };
    const ctx = vm.createContext({
      window: win, document: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON,
      Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer,
      performance: { now: () => 0 },
    });
    vm.runInContext(twSrc, ctx);
    const rTrav = await win.YZWorkerLocal.handle({ type: 'build', key: '../../etc/passwd', lod: 1 });
    const rBadInit = await win.YZWorkerLocal.handle({ type: 'init', cfg: { tile: -5, base: 123 } });
    const rGeom = await win.YZWorkerLocal.handle({ type: 'geom', key: 'bad_key', k: 0 });
    f386b = rTrav && rTrav.ok === false && rGeom && rGeom.ok === false && rBadInit && rBadInit.ok === true;
  } catch (e) { f386b = false; }
  check('F386b_tileworker_key_traversal_and_cfg_guard', f386b, 'engine/map/js/tileworker.js rejects non-numeric tile key & bad cfg');

  try {
    const win = { THREE: { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } } };
    const ctx = vm.createContext({
      window: win, document: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON,
      Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer,
      performance: { now: () => 0 },
    });
    vm.runInContext(twSrc.replace('const api = { handle };', 'const api = { handle, decodeB5 };'), ctx);
    const M = win.YZWorkerLocal.decodeB5({ b: [{ i: 'w1', a: NaN, z: undefined, h: NaN, s: Infinity, r: [[[0, 0, 100, 0, 0, 100]]] }] }, null, '164_634');
    f386c = Number.isFinite(M.area[0]) && Number.isFinite(M.base[0]) && Number.isFinite(M.h[0]) && Number.isFinite(M.sg[0]);
  } catch (e) { f386c = false; }
  check('F386c_tileworker_decodeB5_finite_fields', f386c, 'engine/map/js/tileworker.js decodeB5 sanitizes NaN/undefined building fields');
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
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh87_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0, JSON.stringify({ errs, diag }));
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
  const res = { round: 87, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R87 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
