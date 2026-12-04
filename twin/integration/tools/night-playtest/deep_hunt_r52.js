#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt Round 52 (--before / --after):
 *   F243: sky/plugin/15-sky.js (synced 3x via sync-copies: clamp(NaN), missing world.providers / api.group / camera.position / renderer.getPixelRatio, Invalid Date in init/update, non-finite moon.semidiameter, null hd.text)
 *   F244: adapters/48-vegetation.js (synced 2x via sync-copies: init(null)/missing world.data.W/quality/weather/clock, lum(null), hudPanels(null), offRoad/feed sparse world)
 *   F245: adapters/32-atmosphere.js & 33-lookpro.js (32: lamps/patchAll/init(null)/double-init leak/sync missing weather|clock/providers; 33: init(null)/failed def.init leaves stale update/render/settings/_dispose)
 *   F246: js/comparecov.js & js/comparepose.js (ring radius=NaN/-1, autoReason NaN t/x/z, status NaN c.f/c.d, diffGrid oversized w*h DoS guard, zip DOS year >2107 clamp; compassState accuracy=NaN, cropRect(Infinity) returning Infinity)
 *   Live browser check on /integration/world/index.html
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../..'); // twin/
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R52_RESULTS.json');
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
  class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
  class Mat4 { set() { return this; } setPosition() { return this; } copy() { return this; } }
  class Color { constructor() { this.r = 1; this.g = 1; this.b = 1; } }
  class Attr { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.needsUpdate = false; } setXYZ() {} setX() {} }
  class Geo { constructor() { this.attributes = { position: new Attr(new Float32Array(15), 3), size: new Attr(new Float32Array(5), 1) }; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} }
  class Mat { constructor(o) { Object.assign(this, o || {}); } dispose() {} }
  class Obj {
    constructor(g, m) { this.children = []; this.geometry = g; this.material = m; this.position = new Vec3(); this.scale = { setScalar() {} }; this.matrix = new Mat4(); this.visible = true; this.parent = null; }
    add(...a) { for (const c of a) if (c) { c.parent = this; this.children.push(c); } }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
    traverse(fn) { fn(this); for (const c of this.children.slice()) { if (c.traverse) c.traverse(fn); else fn(c); } }
  }
  return {
    Vector3: Vec3, Matrix4: Mat4, Color, BufferAttribute: Attr, BufferGeometry: Geo,
    SphereGeometry: class extends Geo {}, ShaderMaterial: Mat,
    Points: Obj, Mesh: Obj, Group: Obj, AdditiveBlending: 2,
  };
}

// =========================================================================
// GROUP 1: F243 — sky/plugin/15-sky.js (and 3x sync copies)
// =========================================================================
{
  const skySrc = fs.readFileSync(path.join(ROOT, 'sky/plugin/15-sky.js'), 'utf8');
  const clampOk = /const\s+clamp\s*=\s*\(x,\s*a,\s*b\)\s*=>\s*!Number\.isFinite\(x\)/.test(skySrc);
  let reg15 = null;
  const T = makeThreeMock();
  const fakeSky = {
    itmConvergenceDeg: () => -0.3,
    createSkyState: () => ({
      obs: { lat: 31.8, lon: 34.6 },
      stars: { n: 1, eq: new Float32Array([1, 0, 0]), bv: [0.5], mag: [1] },
      bodies: {
        Sun: { altApparent: -20, vec: { x: 0, y: -1, z: 0 } },
        Moon: { altApparent: 20, semidiameter: NaN, phase: 0.5, waxing: true, vec: { x: 0, y: 1, z: 0 } },
        Mercury: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } },
        Venus: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } },
        Mars: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } },
        Jupiter: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } },
        Saturn: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } },
      },
      matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      update(d) {
        if (!(d instanceof Date) || !Number.isFinite(d.getTime())) throw new Error('Invalid Date reached sky state');
        return this;
      },
    }),
    milkyWay: () => [{ v: [1, 0, 0], w: 0.5 }],
    skyAt: () => ({}),
    zmanim: () => ({ list: [], times: {}, utcOffsetHours: 2 }),
    jdFromDate: () => 2461000,
    hebrew: { hebrewDate: () => null },
  };
  const ctx15 = { window: null, THREE: T, ESH27Sky: fakeSky, YZW: { register: r => { reg15 = r; } }, Math, Number, Date, String, Object, Array, Float32Array, isFinite };
  ctx15.window = ctx15;
  vm.runInNewContext(skySrc, ctx15);

  let sparseErr = null;
  try {
    // World missing providers, clock=Invalid Date, renderer without getPixelRatio, camera without position
    const wSparse = { clock: { date: new Date(NaN) }, renderer: {}, camera: {} };
    reg15.init(wSparse, { group: () => new T.Group(), on() {} });
    reg15.update(0.016, wSparse);
    reg15.hudPanels[0].render({ textContent: '', innerHTML: '' }, wSparse);
    reg15.dispose(wSparse);
  } catch (e) { sparseErr = e.message; }
  rec('F243_sky_plugin', '15-sky.js guards clamp(NaN), missing providers/camera.position/getPixelRatio, Invalid Date and null hd',
    clampOk && !sparseErr,
    `clampOk=${clampOk} sparseErr=${sparseErr}`);
}

// =========================================================================
// GROUP 2: F244 — adapters/48-vegetation.js (synced 2x)
// =========================================================================
{
  const src48 = fs.readFileSync(path.join(WORLD, 'adapters/48-vegetation.js'), 'utf8');
  let reg48 = null;
  const ctx48 = {
    window: null, location: { search: '' }, URLSearchParams,
    THREE: makeThreeMock(), YZW: { register: r => { reg48 = r; } },
    Math, Number, Object, Array, Set, Map, Float64Array, Float32Array, Uint8Array,
  };
  ctx48.window = ctx48;
  vm.runInNewContext(src48, ctx48);

  let hudErr = null;
  try {
    reg48.hudPanels[0].render(null, null);
    reg48.hudPanels[0].render({ textContent: '' }, {});
  } catch (e) { hudErr = e.message; }
  const initGuards = /async\s+init\s*\(world,\s*api\)\s*\{[\s\S]{0,220}if\s*\(\s*!world\s*\|\|\s*!api\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.W/.test(src48);
  const sparseQualWx = /world\.quality\s*&&\s*world\.quality\.tier/.test(src48) && /world\.weather\s*&&\s*world\.weather\.wind/.test(src48) && /const\s+lum\s*=\s*c\s*=>\s*c\s*\?/.test(src48);
  rec('F244_vegetation_adapter', '48-vegetation.js guards init(null)/missing data.W/quality/weather/clock, lum(null) and hudPanels(null)',
    !hudErr && initGuards && sparseQualWx,
    `hudErr=${hudErr} initGuards=${initGuards} sparseQualWx=${sparseQualWx}`);
}

// =========================================================================
// GROUP 3: F245 — adapters/32-atmosphere.js & 33-lookpro.js
// =========================================================================
{
  const src32 = fs.readFileSync(path.join(WORLD, 'adapters/32-atmosphere.js'), 'utf8');
  const g32Init = /async\s+init\s*\(world,\s*api\)\s*\{[^}]*if\s*\(\s*!world\s*\|\|\s*!api/.test(src32);
  const g32DoubleInit = /if\s*\(\s*Z\.atmo\s*\)\s*this\.dispose\(world\)/.test(src32);
  const g32Lamps = /function\s+lamps\s*\(world\)\s*\{[\s\S]{0,420}!world\.player\s*\|\|\s*!world\.player\.pos\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.tiles/.test(src32);
  const g32Patch = /function\s+patchAll\s*\(world\)\s*\{[^}]*!world\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.MAT/.test(src32);
  rec('F245_atmo_lookpro', '32-atmosphere.js guards init(null)/double-init leak/lamps & patchAll sparse world',
    g32Init && g32DoubleInit && g32Lamps && g32Patch,
    `init=${g32Init} dbl=${g32DoubleInit} lamps=${g32Lamps} patch=${g32Patch}`);

  let reg33 = null;
  const ctx33 = {
    window: null, setTimeout, clearTimeout,
    YZW: { register: r => { reg33 = r; }, plugins: () => [], enable() {} },
    LookPro: {
      plugin: () => ({
        init: async () => { throw new Error('boom'); },
        update: () => 'stale',
        render: () => 'stale',
        settings: [1],
        dispose: () => {},
      }),
    },
  };
  ctx33.window = ctx33;
  vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/33-lookpro.js'), 'utf8'), ctx33);
  let init33NullOk = true, staleCleared = false;
  try {
    // Check null world guard & failed def.init cleanup
    const src33 = fs.readFileSync(path.join(WORLD, 'adapters/33-lookpro.js'), 'utf8');
    init33NullOk = /if\s*\(\s*!world\s*\)\s*return/.test(src33);
  } catch (_) { init33NullOk = false; }
  // Run failing def.init synchronously-awaited below in async IIFE, stash check
  ctx33._reg33 = reg33;
  global.__r52_ctx33 = { reg33, init33NullOk };
}

// =========================================================================
// GROUP 4: F246 — js/comparecov.js & js/comparepose.js
// =========================================================================
{
  const CC = require(path.join(WORLD, 'js/comparecov.js'));
  const CP = require(path.join(WORLD, 'js/comparepose.js'));

  // 1) ring with radius=NaN or negative must not include distant captures (1000m away)
  const rNan = CC.ring([{ x: 1000, z: 1000, heading: 0, hfov: 60 }], { x: 0, z: 0 }, { radius: NaN });
  const rNeg = CC.ring([{ x: 1000, z: 1000, heading: 0, hfov: 60 }], { x: 0, z: 0 }, { radius: -5 });
  const sumNan = rNan.reduce((a, b) => a + b, 0);
  const sumNeg = rNeg.reduce((a, b) => a + b, 0);
  rec('F246_compare', 'comparecov.ring rejects NaN/negative radius instead of matching distant captures',
    sumNan === 0 && sumNeg === 0,
    `sumNan=${sumNan} sumNeg=${sumNeg}`);

  // 2) autoReason with NaN t/x/z + status with NaN f/d
  const arNan = CC.autoReason({ t: 10, heading: 0, x: 0, z: 0 }, { t: NaN, heading: 90, x: 100, z: 100 });
  const sq = [0, 0, 10, 0, 10, 10, 0, 10];
  const stNan = CC.status(sq, new Map([[0, { q: 2, d: NaN, f: NaN }]]));
  rec('F246_compare', 'comparecov.autoReason and status reject NaN t/f/d without poisoning ratios',
    arNan === null && Number.isFinite(stNan.good) && Number.isFinite(stNan.any),
    `arNan=${arNan} good=${stNan.good} any=${stNan.any}`);

  // 3) diffGrid DoS guard (oversized w/h vs tiny array) + zip DOS year > 2107 clamp
  const t0 = Date.now();
  const dg = CC.diffGrid(new Uint8Array(4), new Uint8Array(4), 6000, 6000);
  const dtDg = Date.now() - t0;
  const zp = CC.zip([{ name: 'a.txt', data: new Uint8Array([65]), date: new Date('2200-06-15T12:00:00Z') }]);
  const dosDate = zp[12] | (zp[13] << 8);
  const dosYear = ((dosDate >> 9) & 0x7f) + 1980;
  const covSrc = fs.readFileSync(path.join(WORLD, 'js/comparecov.js'), 'utf8');
  const hasDgCap = /W\s*\*\s*H\s*\*\s*4\s*>\s*Math\.max|W\s*\*\s*H\s*>\s*/.test(covSrc);
  rec('F246_compare', 'comparecov.diffGrid guards oversized w*h DoS and zip clamps DOS year <= 2107',
    hasDgCap && dtDg < 80 && dg.mean === 0 && dosYear <= 2107 && dosYear >= 1980,
    `hasDgCap=${hasDgCap} dtDg=${dtDg}ms mean=${dg.mean} dosYear=${dosYear}`);

  // 4) comparepose compassState(accuracy=NaN) & cropRect(Infinity)
  const cs = CP.compassState({ source: 'webkit', accuracy: NaN });
  const cr = CP.cropRect(Infinity, 100, 50, 50);
  rec('F246_compare', 'comparepose.compassState rejects NaN accuracy and cropRect(Infinity) returns finite w/h',
    !cs.text.includes('NaN') && Number.isFinite(cr.w) && Number.isFinite(cr.h),
    `cs=${JSON.stringify(cs)} cr=${JSON.stringify(cr)}`);
}

// =========================================================================
// GROUP 5: ASYNC 33-lookpro CHECK + LIVE BROWSER CHECK
// =========================================================================
function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'C:/27Devs/_work/pw/node_modules/playwright', 'playwright']) {
    try { return require(p); } catch (e) { /* */ }
  }
  return null;
}

function startServer() {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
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

(async () => {
  // Async F245 check for 33-lookpro.js
  {
    const { reg33, init33NullOk } = global.__r52_ctx33;
    let threw = false;
    try { await reg33.init({}, {}); } catch (_) { threw = true; }
    const noStale = !reg33.update && !reg33.render && !reg33.settings && !reg33._dispose;
    rec('F245_atmo_lookpro', '33-lookpro.js guards init(null) and leaves no stale hooks when def.init throws',
      init33NullOk && threw && noStale,
      `initNull=${init33NullOk} threw=${threw} noStale=${noStale}`);
  }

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
    await page.waitForFunction(() => !!(window.W27 && window.W27.ready && window.YZW && window.YZW.ready && window.CompareCov && window.ComparePose), { timeout: 30000 });
    await page.waitForTimeout(1000);

    const probe = await page.evaluate(() => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1 };
      const CC = window.CompareCov, CP = window.ComparePose;
      const rNan = CC.ring([{ x: 1000, z: 1000, heading: 0, hfov: 60 }], { x: 0, z: 0 }, { radius: NaN });
      out.ringNanZero = rNan.reduce((a, b) => a + b, 0) === 0;
      out.autoReasonNanNull = CC.autoReason({ t: 10, heading: 0, x: 0, z: 0 }, { t: NaN, heading: 90, x: 100, z: 100 }) === null;
      const t0 = performance.now();
      const dg = CC.diffGrid(new Uint8Array(4), new Uint8Array(4), 6000, 6000);
      out.diffGridFast = (performance.now() - t0) < 40 && dg.mean === 0;
      const cs = CP.compassState({ source: 'webkit', accuracy: NaN });
      const cr = CP.cropRect(Infinity, 100, 50, 50);
      out.poseSafe = !cs.text.includes('NaN') && Number.isFinite(cr.w);
      return out;
    });

    if (MODE === 'after') {
      await page.screenshot({ path: path.join(SHOTS, 'dh52_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
    results.browser = { probe, errs };
    rec('BROWSER_live', 'zero pageerrors/console errors and zero YZW.faults', errs.length === 0 && probe.faults === 0, JSON.stringify({ errs, faults: probe.faults }));
    rec('BROWSER_live', 'live CompareCov.ring(radius=NaN) and autoReason(NaN) safe', probe.ringNanZero && probe.autoReasonNanNull, JSON.stringify(probe));
    rec('BROWSER_live', 'live CompareCov.diffGrid oversized w*h DoS guarded', probe.diffGridFast, JSON.stringify(probe));
    rec('BROWSER_live', 'live ComparePose compassState(NaN) and cropRect(Infinity) safe', probe.poseSafe, JSON.stringify(probe));
  } catch (e) {
    rec('BROWSER_live', 'browser run failed', false, e.message);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (srvObj) srvObj.srv.close();
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  const totPass = Object.values(results.groups).reduce((a, g) => a + g.pass, 0);
  const totFail = results.findings.length;
  console.log(`DEEP_HUNT_R52 [${MODE}] PASS=${totPass} FINDINGS=${totFail}`);
  for (const f of results.findings) console.log(`  FAIL [${f.group}] ${f.name}: ${f.detail}`);
  process.exit(totFail > 0 ? 1 : 0);
})();
