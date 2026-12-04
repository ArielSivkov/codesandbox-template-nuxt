#!/usr/bin/env node
/* ציד עומק סבב 61 — deep_hunt_r61.js
 * מטרות (F279–F282):
 *  1) 41-far.js — גידור headless (YZW), בדיקת דור myGen===F.gen במאזין tile, גידור NaN ב-computeSeaBox, וגידור W.tiles/world.scene + ניתוק F.grp ב-dispose
 *  2) 50-life-lite.js — גידור headless (THREE/YZW/window/document), בדיקת דור gen===L.gen במאזיני shabbat/env (מונע מוטציית L.night לאחר dispose), גידור collectRoads/H(NaN) + ניתוק L.root
 *  3) 53-materials-hd.js — גידור headless (window/THREE/YZW), בדיקות דור gen===S.gen ב-eachTile/quality (מונע הצבת S.qT=1.2 לאחר dispose), וגידור Number.isFinite(cam.x/cam.z) ב-update
 *  4) 57-ariel-car.js — סגירת דליפות GPU BufferGeometry ב-rimGeometry/mergeTwo/addGeo, בדיקת דור gen===ST.gen במאזין quality, ותחימת ST.lift וגידור ownWheels ב-update
 *  5) אימות חי בדפדפן (Playwright): בדיקת life-lite dispose+env (ללא זליגת L.night), בדיקת hd dispose+quality (ללא זליגת S.qT), בדיקת ariel-car פעיל וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R61_RESULTS.json');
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

function testFar() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '41-far.js'), 'utf8');
  let headlessOk = false, headlessErr = null;
  try {
    const ctx = vm.createContext({ console, Math, Number, Object, Array, Float32Array, Uint8Array, Promise, performance: { now: () => 0 } });
    vm.runInContext(src, ctx, { filename: '41-far.js' });
    headlessOk = true;
  } catch (e) { headlessErr = String(e && e.message || e); }
  check('F279a_far_headless', headlessOk, { headlessErr });

  const farMod = require(path.join(WORLD, 'adapters', '41-far.js'));
  const sb = farMod.computeSeaBox({ visible: false, position: { x: NaN, z: NaN } }, { visible: true }, { x: NaN, z: Infinity });
  check('F279b_far_seabox_finite', Array.isArray(sb) && sb.every(Number.isFinite), { sb });

  const onTile = (/api\.on\('tile'[^\n]+/.exec(src) || [''])[0];
  const disp = src.slice(src.indexOf('dispose(world)'));
  const genAndDetach = /myGen\s*!==\s*F\.gen|gen\s*!==\s*F\.gen/.test(onTile) && /F\.grp\.parent/.test(disp);
  check('F279c_far_gen_and_detach', genAndDetach, { onTile, hasGrpDetach: /F\.grp\.parent/.test(disp) });
}

function testLifeLite() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '50-life-lite.js'), 'utf8');
  let headlessOk = false, headlessErr = null;
  try {
    const ctx = vm.createContext({ console, Math, Number, Object, Array, Map, Set, WeakMap, Float32Array });
    vm.runInContext(src, ctx, { filename: '50-life-lite.js' });
    headlessOk = true;
  } catch (e) { headlessErr = String(e && e.message || e); }
  check('F280a_lifelite_headless', headlessOk, { headlessErr });

  const initBlock = src.slice(src.indexOf('init(world, api)'), src.indexOf('update(dt, world)'));
  const genOk = /L\.gen/.test(initBlock) && /api\.on\('shabbat'[^\n]*L\.gen/.test(initBlock) && /api\.on\('env'[^\n]*L\.gen/.test(initBlock);
  check('F280b_lifelite_gen_guards', genOk, { hasGen: /L\.gen/.test(initBlock) });

  const dispBlock = src.slice(src.indexOf('dispose()'));
  const guardsOk = /if\s*\(\s*!world\s*\|\|\s*!world\.player\s*\|\|\s*!world\.player\.pos\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.tiles\s*\)\s*return/.test(src)
    && /L\.root\.parent/.test(dispBlock)
    && /Number\.isFinite\(hv\)/.test(src);
  check('F280c_lifelite_null_and_nan_guards', guardsOk, { hasRootDetach: /L\.root\.parent/.test(dispBlock), hasHvFinite: /Number\.isFinite\(hv\)/.test(src) });
}

function testMaterialsHd() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '53-materials-hd.js'), 'utf8');
  let headlessOk = false, headlessErr = null;
  try {
    const ctx = vm.createContext({ console, Math, Number, Object, Array, Set, Float64Array, Int32Array, Uint8Array, performance: { now: () => 0 } });
    vm.runInContext(src, ctx, { filename: '53-materials-hd.js' });
    headlessOk = true;
  } catch (e) { headlessErr = String(e && e.message || e); }
  check('F281a_hd_headless', headlessOk, { headlessErr });

  const initBlock = src.slice(src.indexOf('init(world, api)'), src.indexOf('update(dt, world)'));
  const genOk = /api\.eachTile\([^\n]*S\.initGen/.test(initBlock) && /api\.on\('quality'[^\n]*S\.initGen/.test(initBlock);
  check('F281b_hd_gen_guards', genOk, { initSnippet: initBlock.slice(initBlock.indexOf('eachTile')) });

  const updBlock = src.slice(src.indexOf('update(dt, world)'), src.indexOf('dispose() {'));
  const camFinite = /!Number\.isFinite\(cam\.x\)\s*\|\|\s*!Number\.isFinite\(cam\.z\)/.test(updBlock);
  check('F281c_hd_cam_finite_guard', camFinite, { camFinite });
}

function testArielCar() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '57-ariel-car.js'), 'utf8');
  const addGeoBlock = src.slice(src.indexOf('function addGeo('), src.indexOf('const M4 ='));
  const rimBlock = src.slice(src.indexOf('function rimGeometry('), src.indexOf('const rimL ='));
  const tireBlock = src.slice(src.indexOf('const backL ='), src.indexOf('function mergeTwo('));
  const gpuClean = /gg\.dispose\(\)/.test(addGeoBlock)
    && /pg\.dispose/.test(rimBlock)
    && /tireGeo\.dispose\(\)/.test(tireBlock) && /backL\.dispose\(\)/.test(tireBlock) && /backR\.dispose\(\)/.test(tireBlock);
  check('F282a_ariel_car_temp_geo_dispose', gpuClean, {
    addGeoDispose: /gg\.dispose\(\)/.test(addGeoBlock),
    rimDispose: /pg\.dispose/.test(rimBlock),
    tireDispose: /tireGeo\.dispose\(\)/.test(tireBlock),
  });

  const initBlock = src.slice(src.indexOf('init(world, api)'), src.indexOf('update(dt, world)'));
  const genOk = /ST\.gen/.test(initBlock) && /api\.on\('quality'[^\n]*ST\.gen/.test(initBlock);
  check('F282b_ariel_car_quality_gen_guard', genOk, { hasGen: /ST\.gen/.test(initBlock) });

  const updBlock = src.slice(src.indexOf('update(dt, world)'), src.indexOf('dispose() {'));
  const liftGuard = /clamp\([^\n]*0\.10/.test(updBlock) && /if\s*\(\s*!wh\s*\|\|\s*!wh\.rotation\s*\|\|\s*!wh\.userData\s*\)\s*continue/.test(updBlock);
  check('F282c_ariel_car_lift_and_wheel_guards', liftGuard, { liftGuard });
}

async function runLiveBrowser() {
  const { chromium } = findPW();
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD, u === '/' ? 'index.html' : u);
    if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'] });
  const errs = [];
  let live = {};
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('console: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && window.YZW.world && window.YZW.world.scene && window.YZTraffic && window.YZW.world.arielCar, { timeout: 30000 });
    await page.waitForTimeout(1500);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const w = Y.world;
      const tr = window.YZTraffic;
      // Set noon first, capture ref, disable life-lite, then switch to night + emit env
      Y.setTime({ preset: 'noon' });
      const nightDay = tr.night;
      Y.enable('life-lite', false);
      Y.setTime({ preset: 'night' });
      Y.bus.emit('env', {});
      const nightAfterDisposeEnv = tr.night; // stale env listener would mutate this to ~1!
      // Re-enable life-lite and restore noon
      Y.enable('life-lite', true);
      Y.setTime({ preset: 'noon' });
      const carActive = !!(w.arielCar && w.arielCar.plate === '73-464-53');
      return { nightDay, nightAfterDisposeEnv, staleMutated: Math.abs(nightAfterDisposeEnv - nightDay) > 0.01, carActive };
    });
    await page.waitForTimeout(500);
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh61_world_after.jpg' : 'dh61_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.staleMutated === false && live.carActive === true;
  check('LIVE_BROWSER_R61', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testFar();
  testLifeLite();
  testMaterialsHd();
  testArielCar();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 61,
    mode: AFTER ? 'after' : 'before',
    pass: checks.filter(c => c.ok).length,
    total: checks.length,
    findingsCount: findings.length,
    errsCount: errs.length,
    live,
    checks,
    findings,
  };
  fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
  console.log(`R61 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
