#!/usr/bin/env node
/* ציד עומק סבב 73 — deep_hunt_r73.js
 * מטרות (F327–F330):
 *  1) maritime/src/boat.js (מסונכרן 3×) — גידור params פיזיקליים (P/Tstatic/pitchW/rollW/yawMax וגלישת m=1e308), גידור typeof solid/depthAt, וגידור hullSample(NaN)
 *  2) maritime/src/waves.js (מסונכרן 3×) — גידור רשומות wave פגומות ב-phasesAt/packUniforms, גידור atten לא-פונקציה או מחזיר NaN, וגידור out=null/maxIt קיצוני ב-solve/normal
 *  3) maritime/src/seastate.js (מסונכרן 3×) — תחימת רוח קיצונית (U10=1e200) ב-frictionVelocity/fetchLimited, גידור openFetchM/offshoreRefM לא תקינים, ותחימת deepWavelength(1e200)
 *  4) maritime/src/traffic.js (מסונכרן 3×) — גידור createTraffic(null), גידור seaHeight לא-פונקציה/מחזיר NaN + setWake(NaN), וניתוק group.parent ואידמפוטנטיות ב-dispose()
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + בדיקת יציבות ו-0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R73_RESULTS.json');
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

async function testBoat() {
  const boat = await import(pathToFileURL(path.join(ROOT, 'maritime', 'src', 'boat.js')).href);

  // F327a: non-finite/extreme params must not poison state or d0
  const b1 = boat.createBoat({ params: { P: NaN, Tstatic: Infinity, pitchW: NaN, rollW: Infinity, yawMax: NaN, m: 1e308 } });
  b1.step(0.05, { throttle: 1, steer: 0.5 });
  check('F327a_boat_params_nan_overflow_guard',
    Number.isFinite(b1.derived.d0) && Number.isFinite(b1.state.u) && Number.isFinite(b1.state.x) && Number.isFinite(b1.state.pitch) && Number.isFinite(b1.state.roll),
    { d0: b1.derived.d0, u: b1.state.u, x: b1.state.x, pitch: b1.state.pitch, roll: b1.state.roll });

  // F327b: non-function solid / depthAt must not throw
  let fnGuardOk = false, err = null;
  try {
    const b2 = boat.createBoat({ solid: true, depthAt: 42 });
    b2.step(0.05, { throttle: 0.5 });
    fnGuardOk = Number.isFinite(b2.state.x) && typeof b2.state.grounded === 'boolean';
  } catch (e) { err = String(e && e.message || e); }
  check('F327b_boat_solid_depthAt_typeof_guard', fnGuardOk, { err });

  // F327c: hullSample(NaN) & bad heightAt return guarded
  const b3 = boat.createBoat({ heightAt: () => NaN });
  const hs = b3.hullSample(NaN);
  check('F327c_boat_hullSample_nan_time_guard',
    hs && Number.isFinite(hs.mean) && Number.isFinite(hs.bow) && /typeof\s+o\.solid\s*===\s*'function'/.test(fs.readFileSync(path.join(ROOT, 'maritime', 'src', 'boat.js'), 'utf8')),
    { hs });
}

async function testWaves() {
  const waves = await import(pathToFileURL(path.join(ROOT, 'maritime', 'src', 'waves.js')).href);

  // F328a: phasesAt & packUniforms with null/corrupt wave entries
  let badWaveOk = false, err1 = null;
  try {
    const badSet = { waves: [null, { dx: NaN, dz: 1, k: 0.1, A: Infinity, Q: 0.2, phi: NaN, w: 1 }] };
    const ph = waves.phasesAt(badSet, 10);
    const pk = waves.packUniforms(badSet, 10, 4);
    badWaveOk = Number.isFinite(ph[0]) && Number.isFinite(ph[1]) && [...pk.A].every(Number.isFinite) && [...pk.B].every(Number.isFinite);
  } catch (e) { err1 = String(e && e.message || e); }
  check('F328a_waves_phasesAt_packUniforms_bad_entries', badWaveOk, { err1 });

  // F328b: createSurface with non-function atten or NaN-returning atten
  let attenOk = false, err2 = null;
  try {
    const set = waves.buildWaveSet({ wind: { Hs: 1.0, Tp: 6, dirX: 1, dirZ: 0 } });
    const s1 = waves.createSurface(set, 0.5);
    const s2 = waves.createSurface(set, () => NaN);
    const d1 = s1.displace(10, 20, 1);
    const d2 = s2.displace(10, 20, 1);
    const v2 = s2.surfaceVelocity(10, 20, 1);
    attenOk = Number.isFinite(d1.y) && Number.isFinite(d2.y) && Number.isFinite(d2.jac) && Number.isFinite(v2.y);
  } catch (e) { err2 = String(e && e.message || e); }
  check('F328b_waves_surface_atten_guard', attenOk, { err2 });

  // F328c: solve/normal/displace with out=null & extreme maxIt
  let outOk = false, err3 = null;
  try {
    const set = waves.buildWaveSet({ wind: { Hs: 0.8, Tp: 5, dirX: 1, dirZ: 0 } });
    const sf = waves.createSurface(set);
    const d = sf.displace(5, 5, 1, null);
    const sv = sf.solve(5, 5, 1, null, 200, 0);
    const nm = sf.normal(5, 5, 1, 0.35, null);
    const vel = sf.surfaceVelocity(5, 5, 1, null);
    outOk = !!(d && Number.isFinite(d.y) && sv && sv.iters <= 64 && nm && Number.isFinite(nm.y) && vel && Number.isFinite(vel.y));
  } catch (e) { err3 = String(e && e.message || e); }
  check('F328c_waves_out_null_and_maxIt_cap', outOk, { err3 });
}

async function testSeaState() {
  const ss = await import(pathToFileURL(path.join(ROOT, 'maritime', 'src', 'seastate.js')).href);

  // F329a: extreme wind U10=1e200 must stay finite (no Infinity overflow)
  const fv = ss.frictionVelocity(1e200);
  const fl = ss.fetchLimited(1e200, 300e3);
  check('F329a_seastate_extreme_wind_cap',
    Number.isFinite(fv.ustar) && Number.isFinite(fl.Hs) && Number.isFinite(fl.Tp),
    { fv, fl });

  // F329b: invalid openFetchM / offshoreRefM / huge swell Hs in seaStateFromWind
  const r = ss.seaStateFromWind({ x: 8, z: 0 }, { openFetchM: NaN, offshoreRefM: -500, swell: { Hs: 1e200, Tp: 7, fromDeg: 285 } });
  const rOff = ss.seaStateFromWind({ x: -8, z: 0 }, { openFetchM: NaN, offshoreRefM: -500, swell: null });
  check('F329b_seastate_fetch_and_swell_guards',
    Number.isFinite(r.fetchM) && r.fetchM > 0 && Number.isFinite(r.HsTotal) && Number.isFinite(rOff.fetchM) && rOff.fetchM > 0,
    { rFetch: r.fetchM, rHs: r.HsTotal, rOffFetch: rOff.fetchM });

  // F329c: deepWavelength(1e200) must stay finite
  const dl = ss.deepWavelength(1e200);
  check('F329c_seastate_deepWavelength_overflow_guard', Number.isFinite(dl) && dl >= 0, { dl });
}

async function testTraffic() {
  const tr = await import(pathToFileURL(path.join(ROOT, 'maritime', 'src', 'traffic.js')).href);
  const src = fs.readFileSync(path.join(ROOT, 'maritime', 'src', 'traffic.js'), 'utf8');

  // F330a: createTraffic(null) returns null without throwing
  let nullOk = false, err = null;
  try { nullOk = tr.createTraffic(null, {}) === null; } catch (e) { err = String(e && e.message || e); }
  check('F330a_traffic_null_THREE_guard', nullOk, { err });

  // F330b: setWake & poseOnWaves NaN guards + seaHeight typeof guard
  const wakeBlk = src.slice(src.indexOf('m.setWake ='), src.indexOf('return m;'));
  const poseBlk = src.slice(src.indexOf('function poseOnWaves'), src.indexOf('function update'));
  const nanGuards = /Number\.isFinite\(x\)/.test(wakeBlk) && /Number\.isFinite\(len\)/.test(wakeBlk) &&
    /typeof\s+(?:o\.)?seaHeight\s*===\s*'function'/.test(src) && /Number\.isFinite\(/.test(poseBlk);
  check('F330b_traffic_setWake_poseOnWaves_nan_guards', nanGuards, { nanGuards });

  // F330c: dispose idempotency + parent detach
  const dispBlk = src.slice(src.indexOf('function dispose()'));
  const dispOk = /disposed/.test(dispBlk) && /group\.parent/.test(dispBlk);
  check('F330c_traffic_dispose_idempotent_detach', dispOk, { dispOk });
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
        mode: Y.mode ? Y.mode() : null,
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh73_world_after.jpg' : 'dh73_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0;
  check('LIVE_BROWSER_R73', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  await testBoat();
  await testWaves();
  await testSeaState();
  await testTraffic();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 73,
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
  console.log(`R73 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
