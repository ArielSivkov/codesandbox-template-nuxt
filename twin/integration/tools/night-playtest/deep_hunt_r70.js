#!/usr/bin/env node
/* ציד עומק סבב 70 — deep_hunt_r70.js
 * מטרות (F315–F318):
 *  1) aviation/src/spaceship.js (מסונכרן 2×) — גידור o.q/heading/pitch ב-reset(), גידור r===0 ב-energy(), ותחימת warp ב-update() למניעת קפיאה
 *  2) aviation/src/jet.js (מסונכרן 2×) — גידור reset(null)/Infinity/nl===0, גידור _up(center), ומיזוג בטוח של params/world ב-JetSim
 *  3) physics/src/wind.js (מסונכרן 2×) — גידור meanSpeed(NaN), גידור Wd>1e-6 בקניון עירוני, וגידור flow() מול NaN
 *  4) physics/src/drone.js (מסונכרן 2×) — גידור Math.sqrt ב-qFromBasis, גידור rotorPower(Infinity), וגידור wind.at/wind.step מול ערכי NaN/חסר
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, כניסה לחללית ולרחפן + בדיקת מצב, 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R70_RESULTS.json');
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

async function testSpaceship() {
  const { ShipSim } = await import(pathToFileURL(path.join(ROOT, 'aviation', 'src', 'spaceship.js')).href);
  const s1 = new ShipSim();
  s1.reset({ heading: Infinity, pitch: NaN });
  const q1Ok = Number.isFinite(s1.q.x) && Number.isFinite(s1.q.y) && Number.isFinite(s1.q.z) && Number.isFinite(s1.q.w);
  s1.reset({ q: { x: NaN, y: 0, z: 0, w: 0 } });
  const q2Ok = Number.isFinite(s1.q.x) && Number.isFinite(s1.q.w) && Math.hypot(s1.q.x, s1.q.y, s1.q.z, s1.q.w) > 0.99;
  check('F315a_ship_reset_q_heading_guard', q1Ok && q2Ok, { q1Ok, q2Ok, q: s1.q });

  const s2 = new ShipSim();
  s2.pos = { ...s2.world.center };
  const en = s2.energy();
  check('F315b_ship_energy_zero_r_guard', Number.isFinite(en), { en });

  const src = fs.readFileSync(path.join(ROOT, 'aviation', 'src', 'spaceship.js'), 'utf8');
  const s3 = new ShipSim();
  s3.newtonian = true; s3.dampers = false; s3.warp = 50000;
  s3.update(0.001, {});
  const warpCapped = s3.t <= 2 && /clamp\(fin0\(this\.warp\),\s*1,\s*1000\)/.test(src);
  check('F315c_ship_warp_cap', warpCapped, { simT: s3.t, hasClamp: /1000/.test(src) });
}

async function testJet() {
  const { JetSim } = await import(pathToFileURL(path.join(ROOT, 'aviation', 'src', 'jet.js')).href);
  let nullResetOk = false;
  try {
    const j = new JetSim(null, null);
    j.reset(null);
    j.reset({ x: Infinity, heading: Infinity, pitch: NaN, speed: Infinity });
    nullResetOk = Number.isFinite(j.pos.x) && Number.isFinite(j.vel.x) && Number.isFinite(j.q.w);
  } catch (_) {}
  check('F316a_jet_ctor_and_reset_guard', nullResetOk, { nullResetOk });

  const j2 = new JetSim(undefined, { center: { x: 0, y: 0, z: 0 }, R: 6371000, surface: () => ({ y: 0, type: 'ground' }) });
  const uCenter = j2._up({ x: 0, y: 0, z: 0 }, {});
  check('F316b_jet_up_zero_len_guard', Number.isFinite(uCenter.x) && Number.isFinite(uCenter.y) && Number.isFinite(uCenter.z), { uCenter });

  const j3 = new JetSim(undefined, { center: { x: 0, y: 0, z: 0 }, R: 6371000, surface: () => ({ y: 0, type: 'ground' }) });
  j3.reset({ x: 0, y: 0, z: -6371000, speed: 100 });
  check('F316c_jet_pole_tangent_guard', Number.isFinite(j3.q.w) && Number.isFinite(j3.vel.z), { q: j3.q, vel: j3.vel });
}

async function testWind() {
  const { createWind } = await import(pathToFileURL(path.join(ROOT, 'physics', 'src', 'wind.js')).href);
  const w = createWind({ speed10: 8, buildings: [{ x: 0, z: 0, sx: 10, sz: 10, h: 20, rot: 0 }] });
  const msNan = w.meanSpeed(NaN);
  const msInf = w.meanSpeed(Infinity);
  check('F317a_wind_meanSpeed_nan_guard', Number.isFinite(msNan) && Number.isFinite(msInf), { msNan, msInf });

  const src = fs.readFileSync(path.join(ROOT, 'physics', 'src', 'wind.js'), 'utf8');
  const wdGuard = /Wd\s*>\s*1e-6/.test(src);
  check('F317b_wind_canyon_wd_guard', wdGuard, { wdGuard });

  const w2 = createWind({ speed10: 8, fromDeg: 270 });
  w2.fromDeg = NaN; w2.speed10 = NaN;
  const pt = w2.at(0, 10, 0);
  check('F317c_wind_mutated_nan_guard', Number.isFinite(pt.x) && Number.isFinite(pt.y) && Number.isFinite(pt.z) && Number.isFinite(pt.speed), { pt });
}

async function testDrone() {
  const { createDrone, createStepper } = await import(pathToFileURL(path.join(ROOT, 'physics', 'src', 'drone.js')).href);
  const src = fs.readFileSync(path.join(ROOT, 'physics', 'src', 'drone.js'), 'utf8');
  const qfbBlk = src.slice(src.indexOf('function qFromBasis'), src.indexOf('function invert4'));
  const sqrtGuards = (qfbBlk.match(/Math\.max\(1e-12/g) || []).length >= 4;
  check('F318a_drone_qFromBasis_sqrt_guard', sqrtGuards, { count: (qfbBlk.match(/Math\.max\(1e-12/g) || []).length });

  const d = createDrone({ position: [0, 20, 0] });
  const rpInf = d.rotorPower(Infinity);
  const rpNan = d.rotorPower(NaN);
  check('F318b_drone_rotorPower_finite_guard', Number.isFinite(rpInf) && rpInf === 0 && Number.isFinite(rpNan) && rpNan === 0, { rpInf, rpNan });

  let stepOk = false;
  try {
    d.s.landed = false;
    d.step(1 / 250, { throttle: 0.2 }, { at: () => ({ x: NaN, y: Infinity, z: NaN }) });
    const st = createStepper(d, { wind: { at: () => ({ x: 1, y: 0, z: 0 }) } });
    st.advance(0.01, { throttle: 0.1 });
    stepOk = Number.isFinite(d.s.p.x) && Number.isFinite(d.s.p.y) && Number.isFinite(d.s.v.y);
  } catch (_) {}
  check('F318c_drone_wind_nan_and_stepper_guard', stepOk, { stepOk, p: d.s.p });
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
    await page.waitForTimeout(800);
    const drOk = await page.evaluate(() => YZW.setMode('drone', true));
    await page.waitForFunction(() => YZW.mode() === 'drone', null, { timeout: 10000 }).catch(() => {});
    await page.evaluate(() => YZW.setMode('spaceship', true));
    await page.waitForFunction(() => YZW.mode() === 'spaceship', null, { timeout: 15000 }).catch(() => {});
    live = await page.evaluate(() => {
      const spOk = YZW.mode() === 'spaceship';
      const p = YZW.world.player.pos;
      const fin = Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
      YZW.setMode('walk', true);
      return { spOk, fin, faults: (YZW.faults || []).length };
    });
    live.drOk = !!drOk;
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh70_world_after.jpg' : 'dh70_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0 && live.drOk && live.spOk && live.fin;
  check('LIVE_BROWSER_R70', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  await testSpaceship();
  await testJet();
  await testWind();
  await testDrone();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 70,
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
  console.log(`R70 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
