'use strict';
// Deep Hunt Round 176 — F739–F742 (sky/src/state.js, sky/src/hebrew.js, sky/src/calib.js, sky/src/zmanim.js)
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const phase = process.argv.includes('--before') ? 'before' : 'after';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

function throwingObj(keys) {
  const o = {};
  for (const k of keys) {
    Object.defineProperty(o, k, { enumerable: true, get() { throw new Error('getter boom: ' + k); } });
  }
  return o;
}

async function run() {
  const bust = '?t=' + Date.now();
  const stateMod = await import(pathToFileURL(path.join(TWIN, 'sky/src/state.js')).href + bust);
  const hebrewMod = await import(pathToFileURL(path.join(TWIN, 'sky/src/hebrew.js')).href + bust);
  const calibMod = await import(pathToFileURL(path.join(TWIN, 'sky/src/calib.js')).href + bust);
  const zmanimMod = await import(pathToFileURL(path.join(TWIN, 'sky/src/zmanim.js')).href + bust);

  // --- F739: sky/src/state.js ---
  // F739a: createSkyState isolates throwing opts getters
  try {
    const s = stateMod.createSkyState(throwingObj(['lat', 'lon', 'elev', 'gammaDeg', 'maxRefreshPerFrame', 'refraction', 'pressure', 'temperature']));
    const ok = !!s && typeof s.update === 'function';
    record('F739a_sky_state_throwing_opts', ok, ok ? 'createSkyState isolated throwing opts' : 'invalid state');
  } catch (e) {
    record('F739a_sky_state_throwing_opts', false, 'threw: ' + e.message);
  }

  // F739b: S.update isolates throwing time object getters & Symbol
  try {
    const s = stateMod.createSkyState({ lat: 31.8, lon: 34.65 });
    s.update(throwingObj(['jdUT', 'jdTT']));
    s.update(Symbol('bad'));
    record('F739b_sky_state_throwing_time_arg', true, 'S.update isolated throwing time getters & Symbol');
  } catch (e) {
    record('F739b_sky_state_throwing_time_arg', false, 'threw: ' + e.message);
  }

  // F739c: huge stale jump (maxRefresh=0) keeps distKm > 0, dec in [-90,90], phase & alt finite
  try {
    const s = stateMod.createSkyState({ lat: 31.8, lon: 34.65 });
    const t0 = Date.UTC(2026, 5, 21, 12, 0, 0);
    s.update(t0, 7);
    s.update(t0 + 1e14, 0);
    const mn = s.bodies.Moon, sun = s.bodies.Sun, jup = s.bodies.Jupiter;
    const ok = Number.isFinite(mn.distKm) && mn.distKm > 0 &&
               Math.abs(mn.decGeo) <= 90 &&
               Number.isFinite(mn.phase) && Number.isFinite(mn.alt) &&
               Number.isFinite(sun.alt) && Number.isFinite(jup.phase);
    record('F739c_sky_state_huge_stale_jump_clamps', ok, `mn.dist=${mn.distKm} mn.dec=${mn.decGeo} mn.phase=${mn.phase} jup.phase=${jup.phase}`);
  } catch (e) {
    record('F739c_sky_state_huge_stale_jump_clamps', false, 'threw: ' + e.message);
  }

  // --- F740: sky/src/hebrew.js ---
  // F740a: hebrewFromRd(9e7) does not throw
  try {
    const h = hebrewMod.hebrewFromRd(9e7);
    const ok = !!h && Number.isFinite(h.y) && h.m >= 1 && h.m <= 13 && h.d >= 1 && h.d <= 30;
    record('F740a_hebrew_fromRd_high_rd_no_throw', ok, 'returned ' + JSON.stringify(h));
  } catch (e) {
    record('F740a_hebrew_fromRd_high_rd_no_throw', false, 'threw: ' + e.message);
  }

  // F740b: hebrewDate & formatHebrew isolate throwing getters
  try {
    const hd = hebrewMod.hebrewDate(2461367.6, throwingObj(['tzHours', 'lon', 'afterSunset']));
    const fh = hebrewMod.formatHebrew(throwingObj(['d', 'm', 'y']));
    const ok = !!hd && typeof hd.text === 'string' && typeof fh === 'string';
    record('F740b_hebrew_date_format_throwing_getters', ok, 'hd.text=' + (hd && hd.text) + ' fh=' + JSON.stringify(fh));
  } catch (e) {
    record('F740b_hebrew_date_format_throwing_getters', false, 'threw: ' + e.message);
  }

  // F740c: monthName & monthLength floor fractional month numbers
  try {
    const mn = hebrewMod.monthName(12.7, 5784);
    const ml = hebrewMod.monthLength(2.5, 5787);
    const ok = mn === 'אדר א׳' && ml === 29;
    record('F740c_hebrew_fractional_month_floored', ok, `monthName(12.7,5784)=${JSON.stringify(mn)} monthLength(2.5,5787)=${ml}`);
  } catch (e) {
    record('F740c_hebrew_fractional_month_floored', false, 'threw: ' + e.message);
  }

  // --- F741: sky/src/calib.js ---
  // F741a: project & solveCamera isolate throwing getters
  try {
    const p = calibMod.project(180, 30, throwingObj(['yaw', 'pitch', 'roll', 'W', 'H', 'f']));
    const sc = calibMod.solveCamera([throwingObj(['az', 'alt', 'u', 'v'])], throwingObj(['W', 'H', 'f', 'fovDeg', 'roll', 'solveRoll', 'solveFocal']));
    const ok = p && p.front === false && sc === null;
    record('F741a_calib_throwing_getters', ok, 'project=' + JSON.stringify(p) + ' sc=' + sc);
  } catch (e) {
    record('F741a_calib_throwing_getters', false, 'threw: ' + e.message);
  }

  // F741b: solveCamera keeps focal length positive & outputs finite even on extreme contradictory marks
  try {
    const sol = calibMod.solveCamera(
      [{ az: 10, alt: 10, u: 100, v: 100 }, { az: 10.0001, alt: 10, u: 3900, v: 2900 }],
      { W: 4000, H: 3000, f: 1000, solveFocal: true, solveRoll: true }
    );
    const ok = !!sol && Number.isFinite(sol.f) && sol.f > 0 && sol.f < 1e8 &&
               Number.isFinite(sol.yaw) && Number.isFinite(sol.pitch) && Number.isFinite(sol.roll) && Number.isFinite(sol.rmsPx);
    record('F741b_calib_solveCamera_positive_focal', ok, JSON.stringify(sol));
  } catch (e) {
    record('F741b_calib_solveCamera_positive_focal', false, 'threw: ' + e.message);
  }

  // F741c: calibrateFromPhoto isolates throwing getters & invalid date
  try {
    const r1 = calibMod.calibrateFromPhoto(throwingObj(['marks', 'date', 'lat', 'lon', 'elev', 'W', 'H', 'f', 'fovDeg']));
    const r2 = calibMod.calibrateFromPhoto({ date: NaN, lat: 31.8, lon: 34.6, W: 4000, H: 3000, marks: [throwingObj(['body', 'u', 'v'])] });
    const ok = r1 === null && r2 === null;
    record('F741c_calib_fromPhoto_throwing_and_bad_date', ok, `r1=${r1} r2=${r2}`);
  } catch (e) {
    record('F741c_calib_fromPhoto_throwing_and_bad_date', false, 'threw: ' + e.message);
  }

  // --- F742: sky/src/zmanim.js ---
  // F742a: zmanim & shaahZmanitOf isolate throwing getters
  try {
    const z = zmanimMod.zmanim(2026, 6, 21, 31.8, 34.6, throwingObj(['tz', 'elev', 'useElevation', 'horizonDeg', 'calendar']));
    const sz = zmanimMod.shaahZmanitOf(2461212.5, throwingObj(['times']));
    const ok = !!z && z.times && Number.isFinite(z.transit) && sz === null;
    record('F742a_zmanim_throwing_getters', ok, `transit=${z && z.transit} sz=${sz}`);
  } catch (e) {
    record('F742a_zmanim_throwing_getters', false, 'threw: ' + e.message);
  }

  // F742b: extreme year in zmanim & huge jd in fmtLocal do not produce NaN strings or hang
  try {
    const z = zmanimMod.zmanim(1e12, 6, 21, 31.8, 34.6);
    const fl = zmanimMod.fmtLocal(1e18, 'Asia/Jerusalem', 34.6);
    const ok = !!z && z.transit === null && fl === '—' && !String(z.local.chatzos).includes('NaN');
    record('F742b_zmanim_extreme_year_and_fmtLocal', ok, `transit=${z && z.transit} chatzos=${z && z.local && z.local.chatzos} fl=${JSON.stringify(fl)}`);
  } catch (e) {
    record('F742b_zmanim_extreme_year_and_fmtLocal', false, 'threw: ' + e.message);
  }

  // F742c: tzOffsetHours numeric tz clamped to [-14, 14] & zmanim clamps extreme elev/horizonDeg
  try {
    const off = zmanimMod.tzOffsetHours(2461212.5, 1e15, 34.6);
    const z = zmanimMod.zmanim(2026, 6, 21, 31.8, 34.6, { tz: 1e15, elev: 1e308, useElevation: true, horizonDeg: 1e9 });
    const ok = Number.isFinite(off) && Math.abs(off) <= 14 &&
               Math.abs(z.utcOffsetHours) <= 14 &&
               Math.abs(z.params.horizonDeg) <= 45 &&
               z.params.elev <= 100000 &&
               !String(z.local.chatzos).includes('NaN');
    record('F742c_zmanim_clamp_tz_elev_horizon', ok, `off=${off} utcOff=${z.utcOffsetHours} hz=${z.params.horizonDeg} elev=${z.params.elev} chatzos=${z.local.chatzos}`);
  } catch (e) {
    record('F742c_zmanim_clamp_tz_elev_horizon', false, 'threw: ' + e.message);
  }

  if (phase === 'after') {
    const { chromium } = findPW();
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream' };
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(WORLD, clean === '/' ? 'index.html' : clean);
      if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errs = [];
      page.on('pageerror', e => errs.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
      await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
      await page.screenshot({ path: path.join(SHOTS, 'dh176_world_after.jpg'), type: 'jpeg', quality: 80 });
      record('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const total = results.length;
  console.log(`\n=== DEEP HUNT R176 (${phase}): ${passed}/${total} ===`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R176_RESULTS.json'), JSON.stringify({ round: 176, phase, passed, total, checks: results }, null, 2));
  process.exit(phase === 'after' && passed < total ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
