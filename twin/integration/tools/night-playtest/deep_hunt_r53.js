#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt Round 53 (--before / --after):
 *   F247: adapters/10-physics.js & 45-maritime.js (sparse world.data/weather/G.S.cam/sky.uniforms, sunVector(null), maritime fetch !resp.ok & lights pts empty & pos NaN & hudPanels state null)
 *   F248: adapters/55-aviation.js & 35-camera.js (mapInput keys without .has, restoreEnv negative/NaN visibility fog clamp, hudPanels G=NaN; camera getComputedStyle guard, insertBefore #bMine moved, S.t=Infinity / S.cam.dist<0)
 *   F249: adapters/65-bina-bonah-assets.js & 70-present.js (buildLowPolyUnit(null) / spawnInScene missing scene.add & 200 cap; present enter pos=NaN, non-finite hour, missing document.body, update pos NaN)
 *   F250: adapters/69-compare.js & 62-telemetry.js (compare applyCamera b.h=0 div-by-0, capture pn.cam.w=0 / ctx2d=null / blob=null, loadStored corrupt meta, toLatLon null; telemetry typeof fetch, non-object push, NaN coords)
 *   Live browser check on /integration/world/index.html
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../..'); // twin/
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R53_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

const results = { mode: MODE, ts: new Date().toISOString(), groups: {}, findings: [], browser: null };
function rec(group, name, ok, detail) {
  if (!results.groups[group]) results.groups[group] = { pass: 0, fail: 0, checks: [] };
  const g = results.groups[group];
  if (ok) g.pass++; else { g.fail++; results.findings.push({ group, name, detail }); }
  g.checks.push({ name, ok, detail: detail || '' });
}

// =========================================================================
// GROUP 1: F247 — adapters/10-physics.js & 45-maritime.js
// =========================================================================
{
  const src10 = fs.readFileSync(path.join(WORLD, 'adapters/10-physics.js'), 'utf8');
  let reg10 = null;
  const ctx10 = {
    window: null, Math, Number, Date, Object, Array,
    ESH27Physics: {
      itmConvergence: () => -0.3,
      sunPosition: () => ({ elevation: 30, azimuth: 180 }),
      sunVector: (el, az) => ({ x: el, y: az, z: 0 }),
      sunTimes: () => ({}),
    },
    YZW: { register: r => { reg10 = r; }, setTime() {}, notice() {} },
  };
  ctx10.window = ctx10;
  vm.runInNewContext(src10, ctx10);
  let sunVecNullErr = null;
  const w10 = { providers: {}, data: {} };
  try {
    reg10.init(w10);
    w10.providers.sunVector(null);
    reg10.dispose(w10);
  } catch (e) { sunVecNullErr = e.message; }
  const g10Sparse = /function\s+nearBoxes\s*\(world,\s*x,\s*z,\s*r\)\s*\{[^}]*!world\s*\|\|\s*!world\.data\s*\|\|\s*typeof\s+world\.data\.near\s*!==\s*'function'/.test(src10)
    && /function\s+buildWind\s*\(world,\s*x,\s*z\)\s*\{[^}]*!world\s*\|\|\s*!world\.weather/.test(src10);
  rec('F247_physics_maritime', '10-physics.js guards sunVector(null), nearBoxes/buildWind sparse world',
    !sunVecNullErr && g10Sparse,
    `sunVecNullErr=${sunVecNullErr} g10Sparse=${g10Sparse}`);

  const src45 = fs.readFileSync(path.join(WORLD, 'adapters/45-maritime.js'), 'utf8');
  const g45Sky = /u\s*&&\s*u\.top\s*&&\s*u\.top\.value/.test(src45);
  const g45Resp = /!resp\.ok|!r\.ok/.test(src45);
  const g45Hud = /const\s+s\s*=\s*X\.boat\.state;\s*if\s*\(\s*!s\s*\)\s*return/.test(src45);
  rec('F247_physics_maritime', '45-maritime.js guards sky u.top/u.hor, fetch !resp.ok and hudPanels null state',
    g45Sky && g45Resp && g45Hud,
    `sky=${g45Sky} resp=${g45Resp} hud=${g45Hud}`);
}

// =========================================================================
// GROUP 2: F248 — adapters/55-aviation.js & 35-camera.js
// =========================================================================
{
  const avPath = path.join(WORLD, 'adapters/55-aviation.js');
  delete require.cache[require.resolve(avPath)];
  const AV = require(avPath);
  let keysErr = null;
  try { AV.mapInput('ship', { thr: 0.5 }, { keys: {} }, 0.016, 100); } catch (e) { keysErr = e.message; }
  const wNegVis = { scene: { fog: { near: 300, far: 1500 } }, weather: { visibility: -50 } };
  const stAv = { fogNear0: 300, fogFar0: 1500 };
  AV.restoreEnv(stAv, wNegVis);
  const fogRestoredOk = wNegVis.scene.fog.far === 1500;
  const src55 = fs.readFileSync(avPath, 'utf8');
  const g55Hud = /Number\.isFinite\(\+h\.G\)/.test(src55);
  rec('F248_aviation_camera', '55-aviation.js guards keys without .has, negative visibility in restoreEnv & NaN G in HUD',
    !keysErr && fogRestoredOk && g55Hud,
    `keysErr=${keysErr} fogFar=${wNegVis.scene.fog.far} g55Hud=${g55Hud}`);

  const src35 = fs.readFileSync(path.join(WORLD, 'adapters/35-camera.js'), 'utf8');
  const g35Style = /typeof\s+getComputedStyle\s*===\s*'function'/.test(src35);
  const g35Bm = /bm\s*&&\s*bm\.parentNode\s*===\s*top\s*\?\s*bm\s*:\s*null/.test(src35);
  const g35Dist = /S\.cam\s*&&\s*Number\.isFinite\(S\.cam\.dist\)\s*&&\s*S\.cam\.dist\s*>\s*0/.test(src35);
  const g35Bob = /Number\.isFinite\(S\.t\)/.test(src35) && /Number\.isFinite\(S\.speed\)/.test(src35);
  rec('F248_aviation_camera', '35-camera.js guards getComputedStyle, moved #bMine insertBefore, negative S.cam.dist & Infinity S.t/speed',
    g35Style && g35Bm && g35Dist && g35Bob,
    `style=${g35Style} bm=${g35Bm} dist=${g35Dist} bob=${g35Bob}`);
}

// =========================================================================
// GROUP 3: F249 — adapters/65-bina-bonah-assets.js & 70-present.js
// =========================================================================
{
  let reg65 = null;
  class Obj { constructor() { this.children = []; this.position = { set() {} }; this.userData = {}; } add(c) { this.children.push(c); } remove() {} traverse(fn) { fn(this); for (const c of this.children) fn(c); } }
  const T65 = { Group: Obj, Mesh: Obj, BoxGeometry: class { dispose() {} }, MeshStandardMaterial: class { dispose() {} } };
  const ctx65 = { window: null, THREE: T65, YZW: { register: r => { reg65 = r; } }, Math, Number, Object, Array, Set };
  ctx65.window = ctx65;
  vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/65-bina-bonah-assets.js'), 'utf8'), ctx65);
  let err65 = null, capOk = false;
  try {
    // Missing scene.add should not crash
    reg65.init({ scene: {} });
    ctx65.ESHBinaBonah.spawnInScene('BL-01', 0, 0, 0);
    reg65.dispose({ scene: {} });
    // Cap spawned at <= 200 to prevent unbounded GPU growth
    const sc65 = new Obj();
    reg65.init({ scene: sc65 });
    for (let i = 0; i < 220; i++) ctx65.ESHBinaBonah.spawnInScene('BL-01', i, 0, 0);
    capOk = sc65.children.length <= 200;
    reg65.dispose({ scene: sc65 });
  } catch (e) { err65 = e.message; }
  rec('F249_bina_present', '65-bina-bonah-assets.js guards missing scene.add and caps spawned instances <= 200',
    !err65 && capOk,
    `err=${err65} capOk=${capOk}`);

  const src70 = fs.readFileSync(path.join(WORLD, 'adapters/70-present.js'), 'utf8');
  const g70Pos = /Number\.isFinite\(pos\.x\)\s*&&\s*Number\.isFinite\(pos\.z\)/.test(src70);
  const g70Hour = /Number\.isFinite\(hour\)/.test(src70);
  const g70Doc = /typeof\s+document\s*===\s*'undefined'\s*\|\|\s*!document\.body/.test(src70);
  rec('F249_bina_present', '70-present.js guards NaN pos, non-finite hour & missing document.body',
    g70Pos && g70Hour && g70Doc,
    `pos=${g70Pos} hour=${g70Hour} doc=${g70Doc}`);
}

// =========================================================================
// GROUP 4: F250 — adapters/69-compare.js & 62-telemetry.js
// =========================================================================
{
  const src69 = fs.readFileSync(path.join(WORLD, 'adapters/69-compare.js'), 'utf8');
  const g69Aspect = /if\s*\(\s*b\s*&&\s*b\.w\s*>\s*0\s*&&\s*b\.h\s*>\s*0\s*\)/.test(src69);
  const g69Cap = /if\s*\(\s*!pn\s*\|\|\s*!pn\.cam\s*\|\|\s*pn\.cam\.w\s*<=\s*0/.test(src69) && /if\s*\(\s*!ba\s*\|\|\s*!bb\s*\)/.test(src69);
  const g69Load = /if\s*\(\s*!m\s*\|\|\s*!m\.worldSample\s*\|\|\s*!m\.heading\s*\|\|\s*!m\.fov\s*\)\s*continue/.test(src69);
  const g69LL = /const\s+c\s*=\s*W0\s*&&\s*W0\.coords;\s*if\s*\(\s*!c\s*\|\|\s*!c\.toRealITM/.test(src69);
  rec('F250_compare_telemetry', '69-compare.js guards aspect div-by-0, capture null blobs/zero pane, corrupt IDB meta & toLatLon null',
    g69Aspect && g69Cap && g69Load && g69LL,
    `aspect=${g69Aspect} cap=${g69Cap} load=${g69Load} ll=${g69LL}`);

  const src62t = fs.readFileSync(path.join(WORLD, 'adapters/62-telemetry.js'), 'utf8');
  const g62Fetch = /typeof\s+fetch\s*===\s*'function'/.test(src62t);
  const g62Obj = /o\s*&&\s*typeof\s+o\s*===\s*'object'\s*\?\s*o\s*:\s*\{\}/.test(src62t);
  rec('F250_compare_telemetry', '62-telemetry.js guards typeof fetch and non-object push payload',
    g62Fetch && g62Obj,
    `fetch=${g62Fetch} obj=${g62Obj}`);
}

// =========================================================================
// GROUP 5: LIVE BROWSER CHECK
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
    await page.waitForFunction(() => !!(window.W27 && window.W27.ready && window.YZW && window.YZW.ready), { timeout: 30000 });
    await page.waitForTimeout(1000);

    const probe = await page.evaluate(() => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1 };
      // 1) live sunVector(null) from 10-physics.js
      try {
        if (YZW.world && YZW.world.providers && YZW.world.providers.sunVector) {
          const sv = YZW.world.providers.sunVector(null);
          out.sunVecNullOk = !!sv;
        } else out.sunVecNullOk = true;
      } catch (_) { out.sunVecNullOk = false; }

      // 2) live YZCam view cycle & restore
      try {
        if (window.YZCam) {
          const prev = YZCam.view;
          YZCam.view = NaN;
          const v0 = YZCam.view;
          YZCam.view = prev;
          out.camViewOk = v0 === 0;
        } else out.camViewOk = true;
      } catch (_) { out.camViewOk = false; }

      // 3) live ESHBinaBonah getAsset(null)
      try {
        if (window.ESHBinaBonah) {
          const a = ESHBinaBonah.getAsset(null);
          out.binaNullOk = a === undefined;
        } else out.binaNullOk = true;
      } catch (_) { out.binaNullOk = false; }

      return out;
    });

    if (MODE === 'after') {
      await page.screenshot({ path: path.join(SHOTS, 'dh53_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
    results.browser = { probe, errs };
    rec('BROWSER_live', 'zero pageerrors/console errors and zero YZW.faults', errs.length === 0 && probe.faults === 0, JSON.stringify({ errs, faults: probe.faults }));
    rec('BROWSER_live', 'live sunVector(null) safe without TypeError', probe.sunVecNullOk, JSON.stringify(probe));
    rec('BROWSER_live', 'live YZCam and ESHBinaBonah edge calls safe', probe.camViewOk && probe.binaNullOk, JSON.stringify(probe));
  } catch (e) {
    rec('BROWSER_live', 'browser run failed', false, e.message);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (srvObj) srvObj.srv.close();
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  const totPass = Object.values(results.groups).reduce((a, g) => a + g.pass, 0);
  const totFail = results.findings.length;
  console.log(`DEEP_HUNT_R53 [${MODE}] PASS=${totPass} FINDINGS=${totFail}`);
  for (const f of results.findings) console.log(`  FAIL [${f.group}] ${f.name}: ${f.detail}`);
  process.exit(totFail > 0 ? 1 : 0);
})();
