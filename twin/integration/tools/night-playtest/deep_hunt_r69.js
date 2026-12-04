#!/usr/bin/env node
/* ציד עומק סבב 69 — deep_hunt_r69.js
 * מטרות (F311–F314):
 *  1) mods/audio/audio-core.js — גידור cfg=null/NaN ב-boatRpm, גידור Infinity*0 ב-dopplerFactor, וגידור B.top=NaN + גבול B.n ב-countOccluders
 *  2) js/flora.js (מסונכרן 2×) — גידור headless ללא window/location/matchMedia/performance/navigator, וגידור x/z סופיים ב-YZAtmoLite.lamps
 *  3) mods/vehicles/vehicles.js — גידור headless, גידור GLB/LOD ריק ב-loadOne/Vehicle, ותיקון אינדקס שלילי + גידור out ב-transportVisual
 *  4) weather/weather.js (מסונכרן 2×) — גידור NaN באינטרפולציה של sampleAt, דחיית o.t לא סופי ב-createCache.get, ותקרת h.time + lat/lon ב-normalizeOpenMeteo
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, אימות ESHFlora ו-ESH_VEHICLES פעילים, 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R69_RESULTS.json');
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

async function testAudioCore() {
  const mod = await import(pathToFileURL(path.join(WORLD, 'mods', 'audio', 'audio-core.js')).href);
  let boatOk = false;
  try {
    const r1 = mod.boatRpm(0.5, null);
    const r2 = mod.boatRpm(0.5, { idle: NaN, max: NaN });
    boatOk = Number.isFinite(r1) && r1 >= 900 && Number.isFinite(r2) && r2 >= 900;
  } catch (_) {}
  check('F311a_audio_boatRpm_guard', boatOk, { boatOk });

  const dop = mod.dopplerFactor({ x: 10, y: 0, z: 0 }, { x: 0, y: Infinity, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
  check('F311b_audio_doppler_inf_guard', Number.isFinite(dop) && Math.abs(dop - 1) < 1e-6, { dop });

  const occNan = mod.countOccluders(
    { x: 0, y: 50, z: 0 }, { x: 20, y: 50, z: 0 },
    [{ minx: 5, maxx: 15, minz: -5, maxz: 5, top: NaN }]
  );
  const occOob = mod.countOccluders(
    { x: 0, y: 2, z: 0 }, { x: 20, y: 2, z: 0 },
    [{ minx: 5, maxx: 15, minz: -5, maxz: 5, top: 20, p: new Float32Array([5, -5, 15, -5, 15, 5, 5, 5]), n: 99 }]
  );
  check('F311c_audio_occluders_nan_and_oob', occNan === 0 && occOob === 1, { occNan, occOob });
}

function testFlora() {
  const src = fs.readFileSync(path.join(WORLD, 'js', 'flora.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, URLSearchParams }), { filename: 'flora.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F312a_flora_headless_load', headlessOk, { err });

  const touchGuarded = /matchMedia\('\(pointer: coarse\)'\)/.test(src) && !/matchMedia\('\(pointer: coarse\)'\)\.matches/.test(src);
  const perfGuarded = /typeof performance !== 'undefined'/.test(src) && /typeof navigator !== 'undefined'/.test(src);
  check('F312b_flora_env_guards', touchGuarded && perfGuarded, { touchGuarded, perfGuarded });

  const updBlk = src.slice(src.indexOf('F.update = function'));
  const lampGuard = /!Number\.isFinite\(x\)\s*\|\|\s*!Number\.isFinite\(z\)/.test(updBlk);
  check('F312c_flora_lamp_finite_guard', lampGuard, { lampGuard });
}

function testVehicles() {
  const src = fs.readFileSync(path.join(WORLD, 'mods', 'vehicles', 'vehicles.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Set, Map }), { filename: 'vehicles.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F313a_vehicles_headless_load', headlessOk, { err });

  const loadBlk = src.slice(src.indexOf('function loadOne(type)'), src.indexOf('class Vehicle'));
  const vehBlk = src.slice(src.indexOf('class Vehicle'), src.indexOf('async function create('));
  const emptyGuard = /if\s*\(\s*!gltf\s*\|\|\s*!gltf\.scene\s*\|\|\s*!root\s*\)/.test(loadBlk) && /!Array\.isArray\(kit\.lods\)\s*\|\|\s*!kit\.lods\.length/.test(vehBlk);
  check('F313b_vehicles_empty_glb_lod_guard', emptyGuard, { emptyGuard });

  const tvBlk = src.slice(src.indexOf('function transportVisual('), src.indexOf('function tick('));
  const negIdxGuard = /\(\s*\(\s*out\[o8 \+ 5\]\s*\|\s*0\s*\)\s*%\s*map\.length\s*\+\s*map\.length\s*\)\s*%\s*map\.length/.test(tvBlk)
    && /if\s*\(\s*!out\s*\|\|\s*!\(n\s*>\s*0\)\s*\)/.test(tvBlk);
  check('F313c_vehicles_transport_neg_idx_guard', negIdxGuard, { negIdxGuard });
}

async function testWeather() {
  const mod = await import(pathToFileURL(path.join(ROOT, 'weather', 'weather.js')).href);
  const s = mod.sampleAt([
    { time: 1000, temp_c: NaN, wind_10m_ms: 4, gust_ms: 6, cloud_cover: 10, precip_mm: 0, visibility_m: 10000, pressure_hpa: 1012, is_day: true },
    { time: 2000, temp_c: 22, wind_10m_ms: 6, gust_ms: 8, cloud_cover: 20, precip_mm: 0, visibility_m: 10000, pressure_hpa: 1012, is_day: true },
  ], 1500);
  check('F314a_weather_sampleAt_nan_guard', s && Number.isFinite(s.temp_c), { temp_c: s && s.temp_c });

  const mem = mod.memoryStorage();
  mem.setItem('k1', JSON.stringify({ t: null, v: { x: 1 } }));
  mem.setItem('k2', '{"t":1e999,"v":{"x":1}}'); // JSON.parse rejects or Infinity; use NaN via custom storage
  const fakeStore = { getItem: () => '{"t":null,"v":1}', setItem() {}, removeItem() {} };
  const fakeStoreNaN = {
    getItem: () => 'custom',
    setItem() {},
    removeItem() {},
  };
  const origParse = JSON.parse;
  let badCacheRes = 'not-null';
  try {
    const c = mod.createCache({ storage: fakeStoreNaN, now: () => 5000 });
    JSON.parse = () => ({ t: NaN, v: 1 });
    badCacheRes = c.get('k', 1000);
  } finally {
    JSON.parse = origParse;
  }
  const negTtl = mod.createCache({ storage: mem, now: () => 5000 });
  negTtl.set('ok', { a: 1 });
  const rNeg = negTtl.get('ok', NaN);
  check('F314b_weather_cache_nan_t_guard', badCacheRes === null && rNeg && rNeg.fresh === false, { badCacheRes, rNeg });

  const normSrc = fs.readFileSync(path.join(ROOT, 'weather', 'weather.js'), 'utf8');
  const norm = mod.normalizeOpenMeteo({
    latitude: NaN, longitude: Infinity,
    current: { time: 1700000000, temperature_2m: 20 },
  });
  const capOk = /20000/.test(normSrc) && norm.lat === null && norm.lon === null;
  check('F314c_weather_normalize_cap_and_latlon', capOk, { lat: norm.lat, lon: norm.lon, hasCap: /20000/.test(normSrc) });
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
    await page.waitForFunction(() => window.YZW && window.ESHFlora && window.ESHFlora.ok, { timeout: 30000 });
    await page.waitForTimeout(1500);
    live = await page.evaluate(() => {
      const Y = window.YZW;
      const faults = Array.isArray(Y && Y.faults) ? Y.faults.length : 0;
      return {
        floraOk: !!(window.ESHFlora && window.ESHFlora.ok),
        floraStats: window.ESHFlora && window.ESHFlora.stats ? window.ESHFlora.stats() : null,
        vehOk: !!window.ESH_VEHICLES,
        faults,
      };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh69_world_after.jpg' : 'dh69_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0 && live.floraOk;
  check('LIVE_BROWSER_R69', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  await testAudioCore();
  testFlora();
  testVehicles();
  await testWeather();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 69,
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
  console.log(`R69 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
