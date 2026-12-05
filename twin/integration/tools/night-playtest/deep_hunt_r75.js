#!/usr/bin/env node
/* ציד עומק סבב 75 — deep_hunt_r75.js
 * מטרות (F335–F338):
 *  1) buildings/src/facades.js (מסונכרן 3×) — גידור טעינה headless ללא typology, גידור fixHeight(H=NaN/שלילי/אינסוף), ותקרת CAP + גידור labels(w,h)
 *  2) buildings/src/landmarks.js (מסונכרן 3×) — גידור root=undefined, תחימת גובה/קומות ב-targetHeight(1e9), ותחימת קואורדינטות קיצון ב-toSample([1e200,1e200])
 *  3) adapters/72-rf-link-budget.js — תחימת slantRangeKm קיצוני והחזרת ערך מנורמל ב-evaluateSatelliteLink, גידור elBuf/getSatelliteTelemetry ב-analyzeAshdodSkyAndSelectBeam, ו-dispose אידמפוטנטי
 *  4) adapters/73-gnss-leo-ekf.js — תחימת imuNoiseScale קיצוני וגידור truth=null ב-predictImu, גידור typeof rfModule.traceUrbanLos ו-elBuf/azBuf לא סופיים ב-stepNavigation, ו-dispose אידמפוטנטי
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + בדיקת רינדור ו-0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R75_RESULTS.json');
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

function testFacades() {
  const src = fs.readFileSync(path.join(ROOT, 'buildings', 'src', 'facades.js'), 'utf8');

  // F335a: headless load without typology.js loaded first must not throw
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Set, Map, Int16Array, Float32Array }), { filename: 'facades.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F335a_facades_headless_without_typology_guard', headlessOk, { err });

  // F335b: fixHeight guards null mesh and non-finite / non-positive H
  const fhBlk = src.slice(src.indexOf('function fixHeight'), src.indexOf('// ---------- ציוד גג'));
  const fhOk = /Number\.isFinite\(H\)\s*&&\s*H\s*>\s*0|!Number\.isFinite\(H\)\s*\|\|\s*!\(H\s*>\s*0\)/.test(fhBlk) &&
    /!mesh\s*\|\|\s*!mesh\.geometry/.test(fhBlk);
  check('F335b_facades_fixHeight_nan_null_guard', fhOk, { fhOk });

  // F335c: attach CAP bounded + labels(w,h) guards non-finite/non-positive dimensions
  const attBlk = src.slice(src.indexOf('function attach('));
  const capAndLbl = /Math\.min\(\s*20000/.test(attBlk) &&
    /function labels\(w,\s*h\)[\s\S]{0,160}Number\.isFinite\(w\)/.test(attBlk);
  check('F335c_facades_cap_oom_and_labels_wh_guard', capAndLbl, { capAndLbl });
}

function testLandmarks() {
  const lm = require(path.join(ROOT, 'buildings', 'src', 'landmarks.js'));
  const src = fs.readFileSync(path.join(ROOT, 'buildings', 'src', 'landmarks.js'), 'utf8');

  // F336a: targetHeight caps extreme h=1e9 and floors=1e9
  const th1 = lm.targetHeight({ h: 1e9 });
  const th2 = lm.targetHeight({ floors: 1e9 });
  check('F336a_landmarks_targetHeight_caps',
    th1 && th1.h <= 1000 && th2 && th2.h <= 1000,
    { th1, th2 });

  // F336b: toSample guards huge coordinates [1e200, 1e200]
  const ts = lm.toSample([1e200, -1e200]);
  check('F336b_landmarks_toSample_extreme_coord_guard',
    Array.isArray(ts) && ts[0] === 0 && ts[1] === 0,
    { ts });

  // F336c: UMD wrapper guards missing root (strict mode / headless)
  const rootGuard = /if\s*\(\s*root\s*\)\s*\{/.test(src);
  check('F336c_landmarks_umd_root_guard', rootGuard, { rootGuard });
}

function testRfLinkBudget() {
  const rf = require(path.join(WORLD, 'adapters', '72-rf-link-budget.js'));
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '72-rf-link-budget.js'), 'utf8');

  // F337a: evaluateSatelliteLink caps extreme slantRangeKm=1e300 and returns finite slantRangeKm
  const ev = rf.evaluateSatelliteLink({ satId: 'S1', index: 0, slantRangeKm: 1e300, elevationDeg: 45, azimuthDeg: 180 }, { x: 0, y: 10, z: 0 });
  const evNan = rf.evaluateSatelliteLink({ satId: 'S2', index: 1, slantRangeKm: NaN, elevationDeg: 45, azimuthDeg: 180 }, { x: 0, y: 10, z: 0 });
  check('F337a_rf_evaluateSatelliteLink_slant_cap_and_sanitize',
    ev && Number.isFinite(ev.fsplDb) && Number.isFinite(ev.snrDb) && ev.slantRangeKm <= 1e6 && evNan && Number.isFinite(evNan.slantRangeKm),
    { fspl: ev && ev.fsplDb, snr: ev && ev.snrDb, slant: ev && ev.slantRangeKm, nanSlant: evNan && evNan.slantRangeKm });

  // F337b: analyzeAshdodSkyAndSelectBeam guards missing elBuf / missing getSatelliteTelemetry / huge planes
  let skyOk = false, err = null;
  try {
    const r1 = rf.analyzeAshdodSkyAndSelectBeam({ config: { planes: 1e6, satsPerPlane: 100 }, buffers: {} }, { x: 0, y: 10, z: 0 }, { azBins: 4, elBins: 2 });
    const r2 = rf.analyzeAshdodSkyAndSelectBeam({ config: { planes: 1, satsPerPlane: 2 }, buffers: { elevationDeg: new Float32Array([50, 60]) } }, { x: 0, y: 10, z: 0 }, { azBins: 4, elBins: 2 });
    skyOk = !!(r1 && r2 && r1.visibleConeSats === 0 && r2.visibleConeSats === 0);
  } catch (e) { err = String(e && e.message || e); }
  check('F337b_rf_analyzeSky_missing_buf_telem_guard', skyOk, { err });

  // F337c: createThreeObstructionDome dispose idempotency
  const dispBlk = src.slice(src.indexOf('function dispose()'));
  const dispOk = /disposed/.test(dispBlk);
  check('F337c_rf_dome_dispose_idempotent', dispOk, { dispOk });
}

function testGnssEkf() {
  const ekf = require(path.join(WORLD, 'adapters', '73-gnss-leo-ekf.js'));
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '73-gnss-leo-ekf.js'), 'utf8');

  // F338a: predictImu / stepNavigation guards huge imuNoiseScale & bad rfModule (no traceUrbanLos)
  let stepOk = false, err1 = null;
  try {
    const eng = ekf.createNavigationEkfEngine({ seed: 42 });
    const r = eng.stepNavigation(1.0, 0.05, null, {}, {});
    stepOk = !!(r && Number.isFinite(r.ekfPos.x) && Number.isFinite(r.pos3SigmaM));
  } catch (e) { err1 = String(e && e.message || e); }
  const predBlk = src.slice(src.indexOf('function predictImu'), src.indexOf('function stepNavigation'));
  const predGuard = /Math\.min\(\s*100/.test(predBlk) && /!truth\s*\|\|\s*!truth\.acc/.test(predBlk);
  check('F338a_ekf_predictImu_and_rfModule_guard', stepOk && predGuard, { stepOk, predGuard, err1 });

  // F338b: stepNavigation guards non-finite elBuf/azBuf & negative/huge totalSats
  let leoBufOk = false, err2 = null;
  try {
    const eng = ekf.createNavigationEkfEngine({ seed: 42 });
    const r = eng.stepNavigation(2.0, 0.05, { config: { planes: 1, satsPerPlane: 2 }, buffers: { elevationDeg: new Float32Array([50, NaN]), azimuthDeg: new Float32Array([NaN, 90]) } }, null, {});
    leoBufOk = !!(r && Number.isFinite(r.ekfPos.x) && Number.isFinite(r.ekfPos.y) && Number.isFinite(r.ekfPos.z) && r.leoDopplerUpdates === 0);
  } catch (e) { err2 = String(e && e.message || e); }
  check('F338b_ekf_stepNavigation_nan_leo_buf_guard', leoBufOk, { err2 });

  // F338c: createThreeEkfLayer dispose idempotency
  const dispBlk = src.slice(src.indexOf('function dispose()'));
  const dispOk = /disposed/.test(dispBlk);
  check('F338c_ekf_layer_dispose_idempotent', dispOk, { dispOk });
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
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.player, { timeout: 30000 });
    await page.waitForTimeout(1500);
    live = await page.evaluate(() => {
      const Y = window.YZW;
      return {
        rfOk: !!window.TwinRfLinkBudget,
        ekfOk: !!window.TwinGnssLeoEkf,
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh75_world_after.jpg' : 'dh75_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0;
  check('LIVE_BROWSER_R75', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testFacades();
  testLandmarks();
  testRfLinkBudget();
  testGnssEkf();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 75,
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
  console.log(`R75 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
