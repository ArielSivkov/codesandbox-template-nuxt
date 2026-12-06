'use strict';
// Deep Hunt Round 103 (F447-F450):
// F447: twin/sky/src/time.js
// F448: twin/sky/src/hebrew.js
// F449: twin/sky/src/zmanim.js
// F450: twin/sky/src/calib.js + twin/sky/src/state.js (+ sky/dist build & 3x sync-copies)
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R103_RESULTS.json');
const AFTER = process.argv.includes('--after');

const checks = [];
const findings = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail: String(detail || '') });
  if (!ok) findings.push({ id: name, msg: name, detail: String(detail || '') });
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) { try { return require(p); } catch (e) {} }
  throw new Error('playwright not found');
}

function serveStatic(rootDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(rootDir, decodeURIComponent(u === '/' ? '/integration/world/index.html' : u));
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function runStatic() {
  const q = '?t=' + Date.now();
  const timeMod = await import(pathToFileURL(path.join(ROOT, 'sky/src/time.js')).href + q);
  const hebMod = await import(pathToFileURL(path.join(ROOT, 'sky/src/hebrew.js')).href + q);
  const zmanMod = await import(pathToFileURL(path.join(ROOT, 'sky/src/zmanim.js')).href + q);
  const calibMod = await import(pathToFileURL(path.join(ROOT, 'sky/src/calib.js')).href + q);
  const stateMod = await import(pathToFileURL(path.join(ROOT, 'sky/src/state.js')).href + q);

  // === F447: sky/src/time.js ===
  // F447a: dateFromJd clamps extreme JD so it never returns Invalid Date
  let f447a = false;
  try {
    const dHi = timeMod.dateFromJd(1e12);
    const dLo = timeMod.dateFromJd(-1e12);
    f447a = Number.isFinite(dHi.getTime()) && Number.isFinite(dLo.getTime());
  } catch (e) { f447a = false; }
  check('F447a_time_dateFromJd_clamped_valid_date', f447a, 'sky/src/time.js dateFromJd clamps extreme JD so getTime() is always finite');

  // F447b: isJulianDate Symbol-safe & calendarFromJd clamps extreme JD
  let f447b = false;
  try {
    const jSym = timeMod.isJulianDate(Symbol('y'), 1, 1);
    const cExt = timeMod.calendarFromJd(1e16);
    const jDateSym = timeMod.jdFromDate(Symbol('d'));
    f447b = jSym === false && Math.abs(cExt.y) <= 1e7 && Number.isFinite(jDateSym);
  } catch (e) { f447b = false; }
  check('F447b_time_symbol_and_extreme_jd_guards', f447b, 'sky/src/time.js guards Symbol in isJulianDate/jdFromDate and extreme JD in calendarFromJd');

  // F447c: decimalYear(1e16) & jdFromCalendar(1e10) finite without div-by-zero
  let f447c = false;
  try {
    const dy = timeMod.decimalYear(1e16);
    const jc = timeMod.jdFromCalendar(1e10, 1, 1);
    const dt = timeMod.deltaT(1e10);
    f447c = Number.isFinite(dy) && Number.isFinite(jc) && Math.abs(jc) < 1e11 && Number.isFinite(dt);
  } catch (e) { f447c = false; }
  check('F447c_time_decimalYear_and_extreme_year_guard', f447c, 'sky/src/time.js avoids 0/0 NaN in decimalYear and caps extreme years');

  // === F448: sky/src/hebrew.js ===
  // F448a: MONTHS_HE/DAYS_HE frozen + isLeap/newYear/daysInYear/rdFromJd/jdFromRd NaN & Symbol safe
  let f448a = false;
  try {
    const fr = Object.isFrozen(hebMod.MONTHS_HE) && Object.isFrozen(hebMod.DAYS_HE);
    const l1 = hebMod.isLeap(Symbol('y'));
    const ny = hebMod.newYear(NaN);
    const diy = hebMod.daysInYear(NaN);
    const rd = hebMod.rdFromJd(NaN);
    const jd = hebMod.jdFromRd(NaN);
    f448a = fr && l1 === false && Number.isFinite(ny) && Number.isFinite(diy) && Number.isFinite(rd) && Number.isFinite(jd);
  } catch (e) { f448a = false; }
  check('F448a_hebrew_frozen_arrays_and_nan_symbol_guards', f448a, 'sky/src/hebrew.js freezes MONTHS_HE/DAYS_HE and guards NaN/Symbol in calendar arithmetic');

  // F448b: hebrewFromRd floors fractional RD so day d is always an integer >= 1
  let f448b = false;
  try {
    const h1 = hebMod.hebrewFromRd(738000.5);
    const h2 = hebMod.hebrewFromRd(738000.99);
    f448b = Number.isInteger(h1.d) && h1.d >= 1 && h1.d <= 30 && Number.isInteger(h2.d) && h2.d >= 1 && h2.d <= 30;
  } catch (e) { f448b = false; }
  check('F448b_hebrew_fromRd_floors_fractional_rd', f448b, 'sky/src/hebrew.js floors fractional RD in hebrewFromRd so day is always an integer');

  // F448c: molad clamps extreme y and invalid m (no NaN hours/chalakim)
  let f448c = false;
  try {
    const m1 = hebMod.molad(1e15, 7);
    const m2 = hebMod.molad(5786, 99);
    f448c = Number.isFinite(m1.hours) && Number.isFinite(m1.chalakim) && Number.isFinite(m1.jdUT) && m2.m >= 1 && m2.m <= 13;
  } catch (e) { f448c = false; }
  check('F448c_hebrew_molad_clamps_year_and_month', f448c, 'sky/src/hebrew.js clamps extreme year and out-of-range month in molad()');

  // === F449: sky/src/zmanim.js ===
  // F449a: ZMAN_LABELS & ZMAN_ORDER frozen
  const f449a = Object.isFrozen(zmanMod.ZMAN_LABELS) && Object.isFrozen(zmanMod.ZMAN_ORDER);
  check('F449a_zmanim_frozen_registries', f449a, 'sky/src/zmanim.js freezes ZMAN_LABELS and ZMAN_ORDER');

  // F449b: zmanim(Symbol('y'), ...) & elevationDip(Symbol('e')) do not throw TypeError
  let f449b = false;
  try {
    const zSym = zmanMod.zmanim(Symbol('y'), 1, 1, 31.8, 34.65);
    const dipSym = zmanMod.elevationDip(Symbol('e'));
    f449b = !!(zSym && zSym.times && zSym.times.sunrise === null && dipSym === 0);
  } catch (e) { f449b = false; }
  check('F449b_zmanim_symbol_safe_year_and_elevation', f449b, 'sky/src/zmanim.js guards Symbol year in zmanim() and Symbol elevation in elevationDip()');

  // F449c: shaahZmanitOf rejects NaN sunrise/sunset & zmanim clamps extreme lat/year
  let f449c = false;
  try {
    const sz = zmanMod.shaahZmanitOf(2451545.2, { times: { sunrise: NaN, sunset: NaN } });
    const zLat = zmanMod.zmanim(2026, 6, 21, 999, 35);
    f449c = sz === null && !!(zLat && zLat.times);
  } catch (e) { f449c = false; }
  check('F449c_zmanim_shaahZmanitOf_nan_and_lat_clamp', f449c, 'sky/src/zmanim.js rejects NaN sunrise/sunset in shaahZmanitOf() and handles out-of-range lat');

  // === F450: sky/src/calib.js + sky/src/state.js + sky/dist build ===
  // F450a: calib.js guards Symbol/NaN pixelSigma & gammaDeg in calibrateFromPhoto & caps obs length
  let f450a = false;
  try {
    const res = calibMod.calibrateFromPhoto({
      date: Date.UTC(2026, 5, 21, 9, 0, 0), lat: 31.8, lon: 34.65, W: 1000, H: 1000, fovDeg: 66,
      marks: [{ body: 'Sun', u: 500, v: 500 }],
      pixelSigma: Symbol('s'), gammaDeg: Symbol('g'),
    });
    f450a = !!(res && Number.isFinite(res.sigmaHeading) && Number.isFinite(res.headingGrid));
  } catch (e) { f450a = false; }
  check('F450a_calib_symbol_pixelSigma_and_gammaDeg', f450a, 'sky/src/calib.js guards Symbol/NaN pixelSigma and gammaDeg in calibrateFromPhoto()');

  // F450b: state.js uses sanitized obs.lat/obs.lon & finite gammaDeg in S.matrix & finite maxRefresh
  let f450b = false;
  try {
    const st = stateMod.createSkyState({ lat: undefined, lon: undefined, gammaDeg: NaN, maxRefreshPerFrame: NaN });
    st.update(Date.UTC(2026, 5, 21, 9, 0, 0), NaN);
    const mOk = Array.isArray(st.matrix) && st.matrix.length === 9 && st.matrix.every(Number.isFinite);
    const ref0 = st.refreshed;
    st.update(Date.UTC(2026, 5, 25, 9, 0, 0), NaN); // jump > window: budget must default to >= 1
    f450b = mOk && st.refreshed > ref0;
  } catch (e) { f450b = false; }
  check('F450b_state_sanitized_matrix_and_refresh_budget', f450b, 'sky/src/state.js produces finite S.matrix with missing lat/lon/gammaDeg and sanitizes NaN refresh budget');

  // F450c: sky/dist/esh27-sky.js synced with integration/world & preview/world and contains latest time/hebrew guards
  let f450c = false;
  try {
    const dist = fs.readFileSync(path.join(ROOT, 'sky/dist/esh27-sky.js'));
    const dInt = fs.readFileSync(path.join(ROOT, 'integration/world/mods/sky/esh27-sky.js'));
    const dPrv = fs.readFileSync(path.join(ROOT, 'preview/world/mods/sky/esh27-sky.js'));
    const txt = dist.toString('utf8');
    f450c = Buffer.compare(dist, dInt) === 0 && Buffer.compare(dist, dPrv) === 0
      && /8\.64e15/.test(txt) && /Object\.freeze\(\['', 'ניסן'/.test(txt);
  } catch (e) { f450c = false; }
  check('F450c_sky_dist_built_and_synced', f450c, 'sky/dist/esh27-sky.js rebuilt with R103 guards and synced byte-for-byte');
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && window.ESH27Sky), null, { timeout: 35000 });
    await page.waitForTimeout(1200);
    const diag = await page.evaluate(() => ({
      faults: (YZW.faults || []).length,
      skyOk: !!(window.ESH27Sky && typeof ESH27Sky.zmanim === 'function' && Number.isFinite(ESH27Sky.dateFromJd(1e12).getTime())),
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh103_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.skyOk, JSON.stringify({ errs, diag }));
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
  const res = { round: 103, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R103 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
