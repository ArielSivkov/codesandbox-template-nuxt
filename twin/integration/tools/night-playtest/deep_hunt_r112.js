/* deep_hunt_r112.js — סבב 112 (F483-F486)
 * מטרות:
 *   F483: twin/present/js/present.js (×3) — strict UMD headless guard, createPresenter(null/{}) guard, safe P.on/emit (Object.create(null) + throwing listener isolation) + canvas 2d null guard
 *   F484: twin/present/js/app.js (×3) — headless load guard (no unhandledRejection), missing DOM (#busy/#cv) guard, Symbol-safe esc/f1/fmt & history.replaceState try/catch
 *   F485: twin/aviation/src/geo.js (sync-copies) — freeze WGS84/GRS80/ASHDOD_ORIGIN_ITM, LocalFrame.up Symbol & frozen-out guards, degenerate ellipsoid (a<=0 / f>=1) fallback to WGS84
 *   F486: twin/aviation/src/camera.js (sync-copies) — CameraRig(null/{}) partial-THREE guard, huge dist/height/ahead overflow clamping, apply() partial-camera (.copy check) guard
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD_DIR = path.join(ROOT, 'integration/world');
const SHOTS_DIR = path.join(__dirname, 'shots');
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R112_RESULTS.json');
const MODE = process.argv.includes('--before') ? 'before' : 'after';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

const results = { round: 112, mode: MODE, ts: new Date().toISOString(), checks: [], findings: [], errors: [] };
function check(id, pass, detail) {
  results.checks.push({ id, pass: !!pass, detail: String(detail || '') });
  if (!pass) results.findings.push({ id, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + id + '  ' + (detail || ''));
}

function loadScriptStrict(relPath, extra) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const keys = Object.keys(extra || {});
  const vals = keys.map(k => extra[k]);
  const fn = new Function(...keys, '"use strict";\n' + code);
  return fn.apply(undefined, vals);
}

async function run() {
  // === F483: twin/present/js/present.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('present/js/present.js', { self: undefined, window: undefined, document: undefined, module: undefined });
      aOk = true; aDet = 'strict headless load ok';
    } catch (e) { aDet = 'strict load threw: ' + e.message; }
    check('F483a_present_strict_headless', aOk, aDet);

    let bOk = false, bDet = '';
    try {
      const box = { PGEO: {} };
      loadScriptStrict('present/js/present.js', { self: box, window: box, document: undefined, module: undefined });
      const r1 = await box.ESHPresent.createPresenter(null);
      const r2 = await box.ESHPresent.createPresenter({});
      bOk = r1 === null && r2 === null;
      bDet = bOk ? 'createPresenter(null/{}) returned null' : 'r1=' + r1 + ' r2=' + r2;
    } catch (e) { bDet = 'createPresenter threw: ' + e.message; }
    check('F483b_present_null_opts_guard', bOk, bDet);

    const src = fs.readFileSync(path.join(ROOT, 'present/js/present.js'), 'utf8');
    const cOk = /Object\.create\(null\)/.test(src) && /typeof fn !== 'function'/.test(src) && /try\s*\{\s*f\(a\)/.test(src);
    check('F483c_present_safe_emitter', cOk, cOk ? 'safe null-proto emitter + try/catch present' : 'unsafe listeners/emit in present.js');
  }

  // === F484: twin/present/js/app.js ===
  {
    let aOk = false, aDet = '';
    const rejections = [];
    const onRej = err => rejections.push(err);
    process.on('unhandledRejection', onRej);
    try {
      loadScriptStrict('present/js/app.js', { window: undefined, document: undefined, location: undefined, ESHPresent: undefined, ESHStory: undefined });
      await new Promise(r => setTimeout(r, 40));
      aOk = rejections.length === 0;
      aDet = aOk ? 'headless app.js clean' : 'unhandledRejection: ' + (rejections[0] && rejections[0].message);
    } catch (e) { aDet = 'headless app.js threw: ' + e.message; }
    finally { process.off('unhandledRejection', onRej); }
    check('F484a_present_app_headless', aOk, aDet);

    let bOk = false, bDet = '';
    const rej2 = [];
    const onRej2 = err => rej2.push(err);
    process.on('unhandledRejection', onRej2);
    try {
      const win = { PGEO: { decodeScenario: () => ({}) }, ESHPresent: { createPresenter: async () => null }, addEventListener: () => {} };
      const doc = { getElementById: () => null, querySelector: () => null, addEventListener: () => {}, body: { classList: { toggle() {}, add() {}, remove() {} } } };
      loadScriptStrict('present/js/app.js', { window: win, document: doc, location: { hash: '', search: '', href: 'http://x/' }, ESHPresent: win.ESHPresent, ESHStory: { createStory: () => null } });
      await new Promise(r => setTimeout(r, 40));
      bOk = rej2.length === 0;
      bDet = bOk ? 'missing #busy/#cv handled cleanly' : 'unhandledRejection: ' + (rej2[0] && rej2[0].message);
    } catch (e) { bDet = 'missing DOM threw: ' + e.message; }
    finally { process.off('unhandledRejection', onRej2); }
    check('F484b_present_app_missing_dom', bOk, bDet);

    const src = fs.readFileSync(path.join(ROOT, 'present/js/app.js'), 'utf8');
    const cOk = /typeof s === 'symbol'/.test(src) && /try\s*\{\s*history\.replaceState/.test(src) && /const el = \$\('toast'\);\s*if \(!el\) return/.test(src);
    check('F484c_present_app_symbol_history_toast', cOk, cOk ? 'Symbol-safe esc + safe toast/history.replaceState' : 'missing esc/toast/history guards in app.js');
  }

  // === F485: twin/aviation/src/geo.js ===
  {
    const GEO = await import(pathToFileURL(path.join(ROOT, 'aviation/src/geo.js')).href + '?r112=' + Date.now());
    const aOk = Object.isFrozen(GEO.WGS84) && Object.isFrozen(GEO.GRS80) && Object.isFrozen(GEO.ASHDOD_ORIGIN_ITM);
    check('F485a_av_geo_frozen_constants', aOk, aOk ? 'WGS84/GRS80/ASHDOD_ORIGIN_ITM frozen' : 'mutable geodesy constants');

    let bOk = false, bDet = '';
    try {
      const lf = new GEO.LocalFrame();
      const u1 = lf.up(Symbol('x'), 0, 0);
      const u2 = lf.up(10, 20, 30, Object.freeze({ x: 0, y: 0, z: 0 }));
      bOk = u1 && Number.isFinite(u1.x) && Number.isFinite(u1.y) && Number.isFinite(u1.z)
        && u2 && Number.isFinite(u2.x) && Number.isFinite(u2.y) && Number.isFinite(u2.z);
      bDet = bOk ? 'LocalFrame.up Symbol & frozen-out safe' : 'unexpected up result';
    } catch (e) { bDet = 'LocalFrame.up threw: ' + e.message; }
    check('F485b_av_geo_up_symbol_frozen', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const p1 = GEO.llaToEcef(90, 0, 0, { a: 6378137, f: 1 });
      const p2 = GEO.llaToEcef(31.8, 34.65, 0, { a: 0, f: 5 });
      const l1 = GEO.ecefToLla(0, 0, 6356752, { a: -1, f: 2 });
      cOk = p1.every(Number.isFinite) && p2.every(Number.isFinite) && p2[0] > 1e6
        && Number.isFinite(l1.lat) && Number.isFinite(l1.lon) && Number.isFinite(l1.h) && Math.abs(l1.h) < 1e4;
      cDet = cOk ? 'degenerate ellipsoid falls back to WGS84' : JSON.stringify({ p1, p2, l1 });
    } catch (e) { cDet = 'degenerate ellipsoid threw: ' + e.message; }
    check('F485c_av_geo_degenerate_ellipsoid', cOk, cDet);
  }

  // === F486: twin/aviation/src/camera.js ===
  {
    const { CameraRig } = await import(pathToFileURL(path.join(ROOT, 'aviation/src/camera.js')).href + '?r112=' + Date.now());
    let aOk = false, aDet = '';
    try {
      const r1 = new CameraRig(null);
      const r2 = new CameraRig({});
      r1.update(0.016, { pos: { x: 0, y: 10, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 });
      r1.apply({});
      aOk = r1.valid === false && r2.valid === false;
      aDet = aOk ? 'CameraRig(null/{}) safe no-op' : 'valid=' + r1.valid;
    } catch (e) { aDet = 'CameraRig(null/{}) threw: ' + e.message; }
    check('F486a_av_camera_partial_three', aOk, aDet);

    // Minimal real-like THREE mock for b & c
    class V3 {
      constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
      set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
      copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
      applyQuaternion() { return this; }
      lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
      lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
      normalize() { const l = Math.sqrt(this.lengthSq()) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
      crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; }
      applyAxisAngle() { return this; }
    }
    class Q4 {
      constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
      set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
      copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
      slerp() { return this; }
      setFromRotationMatrix() { return this; }
      setFromEuler() { return this; }
      multiply() { return this; }
    }
    class M4 { makeBasis() { return this; } }
    class Eu { constructor(x, y, z, o) { this.x = x; this.y = y; this.z = z; this.order = o; } }
    const T = { Vector3: V3, Quaternion: Q4, Matrix4: M4, Euler: Eu };

    let bOk = false, bDet = '';
    try {
      const rig = new CameraRig(T);
      rig.update(0.016, { pos: { x: 0, y: 100, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }, { dist: 1e308, height: 1e308, ahead: 1e308, stiff: 1e9 });
      bOk = Number.isFinite(rig.pos.x) && Number.isFinite(rig.pos.y) && Number.isFinite(rig.pos.z) && Math.abs(rig.pos.z) <= 1e8;
      bDet = bOk ? 'huge dist/height/ahead clamped finite: z=' + rig.pos.z : 'overflow pos=' + JSON.stringify(rig.pos);
    } catch (e) { bDet = 'huge dist threw: ' + e.message; }
    check('F486b_av_camera_huge_params_clamp', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const rig = new CameraRig(T);
      rig.update(0.016, { pos: { x: 1, y: 2, z: 3 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 });
      rig.apply({ position: {}, quaternion: {} });
      cOk = true; cDet = 'apply() partial camera safe';
    } catch (e) { cDet = 'apply() partial camera threw: ' + e.message; }
    check('F486c_av_camera_apply_partial', cOk, cDet);
  }

  // === LIVE_world_clean (--after only) ===
  if (MODE === 'after') {
    const { chromium } = findPW();
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.bin': 'application/octet-stream' };
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(WORLD_DIR, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
      if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const errs = [];
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));
      page.on('console', m => {
        if (m.type() === 'error') {
          const t = m.text();
          if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push('console: ' + t);
        }
      });
      await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button')];
        const b = btns.find(x => (x.textContent || '').includes('הדמות'));
        if (b) b.click();
      });
      await page.waitForTimeout(3000);
      fs.mkdirSync(SHOTS_DIR, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS_DIR, 'dh112_world_after.jpg'), type: 'jpeg', quality: 82 });
      const liveOk = await page.evaluate(() => ({
        faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0,
        ok: true
      }));
      check('LIVE_world_clean', errs.length === 0 && liveOk.faults === 0, JSON.stringify({ errs, liveOk }));
    } finally {
      await browser.close();
      server.close();
    }
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  const passed = results.checks.filter(c => c.pass).length;
  console.log(`\nSUMMARY R112 [${MODE}]: ${passed}/${results.checks.length} PASS, ${results.findings.length} findings`);
  process.exit(results.findings.length === 0 ? 0 : 1);
}

run().catch(e => { console.error(e); process.exit(2); });
