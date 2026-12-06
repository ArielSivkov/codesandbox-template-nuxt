#!/usr/bin/env node
/* ציד עומק סבב 89 — deep_hunt_r89.js
 * מטרות (F391–F394):
 *  1) adapters/14-drawcall-coalescer-120gate.js — שחזור WebGLRenderer.prototype.render ב-dispose(), ניקוי הפניות createdObjects/hiddenOriginals ב-handle.dispose(), ותקרת activeHandles
 *  2) adapters/18-carmel-judea-terrain-skirts.js — Math.hypot ב-IDW נגד גלישת Infinity, הזזת מקור ב-signedPolygonArea2D נגד ביטול קטסטרופלי, ושמירת S_world ל-dispose() ללא ארגומנט
 *  3) js/mapi-bridge.js (×2 אל preview) — שמירת lastWorld ב-init לשחרור ב-dispose() ללא ארגומנט, תחימת RGB [0,255] ב-decodeTerrariumRGB, ותחימת קואורדינטות קיצון ב-sampleToItm/itmToSample
 *  4) js/comparepose.js — דחיית accuracy<0 (לא רק -1) ב-compassState(), try/catch + גבולות lat/lon ב-gridConvergence(), וגידור f<=0/NaN ב-paneFov()
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R89_RESULTS.json');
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
  // === F391: adapters/14-drawcall-coalescer-120gate.js ===
  const c14Path = path.join(WORLD, 'adapters', '14-drawcall-coalescer-120gate.js');
  const c14Src = fs.readFileSync(c14Path, 'utf8');
  let f391a = false, f391b = false, f391c = false;
  try {
    const mod = { exports: {} };
    vm.runInContext(c14Src, vm.createContext({ module: mod, exports: mod.exports, Map, Set, Float32Array, Uint16Array, Uint32Array, Object, Array, Number, Math, String, Boolean }));
    const C14 = mod.exports;
    function origRender() { return 'orig'; }
    const FakeT = { WebGLRenderer: function () {} };
    FakeT.WebGLRenderer.prototype.render = origRender;
    C14.installRendererAutoCoalesceHook(FakeT);
    const hooked = FakeT.WebGLRenderer.prototype.render !== origRender;
    C14.ADAPTER_SPEC.dispose();
    f391a = hooked && FakeT.WebGLRenderer.prototype.render === origRender;
  } catch (_) { f391a = false; }
  check('F391a_coalescer_dispose_restores_render_hook', f391a, '14-drawcall-coalescer dispose() restores original WebGLRenderer.prototype.render');

  f391b = /createdObjects\.length\s*=\s*0/.test(c14Src) && /hiddenOriginals\.length\s*=\s*0/.test(c14Src);
  check('F391b_coalescer_handle_dispose_clears_refs', f391b, '14-drawcall-coalescer handle.dispose() clears createdObjects & hiddenOriginals arrays');

  f391c = /activeHandles\.length\s*<\s*200/.test(c14Src) && /typeof obj\.parent\.remove\s*===\s*'function'/.test(c14Src);
  check('F391c_coalescer_handle_cap_and_remove_guard', f391c, '14-drawcall-coalescer caps activeHandles & guards obj.parent.remove');

  // === F392: adapters/18-carmel-judea-terrain-skirts.js ===
  delete require.cache[require.resolve(path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js'))];
  const SK = require(path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js'));
  const skSrc = fs.readFileSync(path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js'), 'utf8');
  let f392a = false, f392b = false, f392c = false;
  try {
    const sampler = SK.createTerrainSampler({ controlPoints: [{ e: -1e200, n: 0, z: 10 }, { e: 1e160, n: 0, z: 20 }] });
    const z = sampler(0, 0);
    f392a = z === 20;
  } catch (_) { f392a = false; }
  check('F392a_skirts_idw_hypot_no_overflow', f392a, '18-carmel-judea-terrain-skirts IDW uses Math.hypot to prevent dx*dx Infinity overflow');

  try {
    // Huge translated ITM polygon where naive x1*y2 overflows Float64 precision
    const ccw = SK.normalizeFootprintCCW([[1e10, 1e10], [1e10 + 10, 1e10], [1e10 + 10, 1e10 + 10], [1e10, 1e10 + 10]]);
    f392b = Array.isArray(ccw) && ccw.length === 4 && /ring\[0\]/.test(skSrc.slice(skSrc.indexOf('function signedPolygonArea2D'), skSrc.indexOf('function normalizeFootprintCCW')));
  } catch (_) { f392b = false; }
  check('F392b_skirts_area_origin_shift_precision', f392b, '18-carmel-judea-terrain-skirts shifts polygon origin in signedPolygonArea2D');

  try {
    let reg = null;
    const win = { YZW: { register(d) { reg = d; } } };
    vm.runInContext(skSrc, vm.createContext({ globalThis: win, Math, Number, Object, Array, Float32Array, Float64Array, Uint32Array, TypeError, RangeError, Error }));
    const w = {};
    reg.init(w);
    const had = !!w.terrainSkirts;
    reg.dispose(); // no arg!
    f392c = had && !w.terrainSkirts && typeof reg.update === 'function';
  } catch (_) { f392c = false; }
  check('F392c_skirts_dispose_no_arg_and_update', f392c, '18-carmel-judea-terrain-skirts remembers world for argless dispose() and exposes update()');

  // === F393: js/mapi-bridge.js (×2 synced to preview) ===
  const mbSrc = fs.readFileSync(path.join(WORLD, 'js', 'mapi-bridge.js'), 'utf8');
  delete require.cache[require.resolve(path.join(WORLD, 'js', 'mapi-bridge.js'))];
  const MB = require(path.join(WORLD, 'js', 'mapi-bridge.js'));
  let f393a = false, f393b = false, f393c = false;
  try {
    let reg = null;
    const win = { YZW: { register(d) { reg = d; } } };
    vm.runInContext(mbSrc, vm.createContext({ globalThis: win, Math, Number, Object, Array }));
    const w = { coords: { sampleOffset: { dE: 1, dN: 2 } } };
    reg.init(w);
    reg.dispose(); // no arg!
    f393a = !w.mapiBridge && w.coords.sampleOffset.dE === 1 && typeof reg.update === 'function';
  } catch (_) { f393a = false; }
  check('F393a_mapibridge_dispose_no_arg_restores', f393a, 'mapi-bridge restores world.coords.sampleOffset and deletes mapibridge on argless dispose()');

  try {
    const hi = MB.decodeTerrariumRGB(9999, 9999, 9999);
    const lo = MB.decodeTerrariumRGB(-500, -500, -500);
    f393b = hi === MB.decodeTerrariumRGB(255, 255, 255) && lo === MB.decodeTerrariumRGB(0, 0, 0);
  } catch (_) { f393b = false; }
  check('F393b_mapibridge_terrarium_clamp_rgb', f393b, 'mapi-bridge clamps RGB channels to [0, 255] in decodeTerrariumRGB');

  try {
    const a = MB.sampleToItm(1e308, 1e308, true);
    const b = MB.itmToSample(-1e308, 1e308, true);
    f393c = a.easting === 0 && a.northing === 0 && b.sampleE === 0 && b.sampleN === 0;
  } catch (_) { f393c = false; }
  check('F393c_mapibridge_extreme_coords_guard', f393c, 'mapi-bridge rejects extreme 1e308 coordinates preventing Infinity overflow');

  // === F394: js/comparepose.js ===
  delete require.cache[require.resolve(path.join(WORLD, 'js', 'comparepose.js'))];
  const CP = require(path.join(WORLD, 'js', 'comparepose.js'));
  let f394a = false, f394b = false, f394c = false;
  try {
    const st = CP.compassState({ source: 'webkit', accuracy: -5 });
    f394a = st && st.state === 'uncal';
  } catch (_) {}
  check('F394a_comparepose_negative_accuracy_uncal', f394a, 'comparepose.compassState treats any accuracy < 0 as uncal');

  try {
    const c1 = CP.gridConvergence(() => { throw new Error('boom'); }, 31.8, 34.65);
    const c2 = CP.gridConvergence(() => ({ E: 1, N: 1 }), 120, 34.65);
    f394b = c1 === 0 && c2 === 0;
  } catch (_) { f394b = false; }
  check('F394b_comparepose_gridConvergence_guards', f394b, 'comparepose.gridConvergence catches throwing fn and rejects out-of-range lat/lon');

  try {
    const pf = CP.paneFov(1e-320, 1e-320, 67, 1e200, 1e200);
    f394c = pf && Number.isFinite(pf.v) && Number.isFinite(pf.h) && pf.v > 0 && pf.h > 0;
  } catch (_) { f394c = false; }
  check('F394c_comparepose_paneFov_underflow_guard', f394c, 'comparepose.paneFov guards f<=0/Infinity underflow');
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
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, mapi: !!window.ESHMapiBridge }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh89_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.mapi, JSON.stringify({ errs, diag }));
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
  const res = { round: 89, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R89 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
