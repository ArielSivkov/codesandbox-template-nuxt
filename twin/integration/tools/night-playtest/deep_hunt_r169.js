'use strict';
/**
 * Deep Hunt Round 169 (l029):
 *  F711: physics/src/sun.js (synced 3x) — solarCoordinates() clamps eccentricity/R for extreme epochs (no NaN/neg distanceAU); localToUtc() clamps extreme year to valid Date; itmConvergence() clamps extreme lat/lon (no NaN/Infinity)
 *  F712: physics/src/wind.js (synced 3x) — meanSpeed() guards mutated W.z0<=0 / W.d>=W.zb; W.at()/ray() survive non-array/null W.buildings & non-writable out.x; W.at() survives Symbol/NaN W.turbulenceScale/groundY
 *  F713: physics/src/drone.js (synced 3x) — createDrone() sanitizes vEmpty/maxTiltDeg(<80)/maxSpeed/maxUp/maxDown/maxRateDeg/yawRateDeg/angDamp/cdaSide/cdaTop; D.step() rejects non-finite collide() p/v; createStepper().advance() isolates throwing input() & wind.step()
 *  F714: aviation/src/geo.js (synced 3x) — wgsToItm(0, ITM_LON0+90) fixes atanh(1)=Infinity->NaN singularity; itmConvergence(0, ITM_LON0+90) stays finite; LocalFrame.up() survives non-extensible / non-writable out
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R169_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runLive() {
  if (PHASE !== 'after') return;
  let chromium;
  try { ({ chromium } = findPW()); } catch (_) {
    check('LIVE_world_clean', false, 'playwright missing');
    return;
  }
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
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh169_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const tag = '?v=' + Date.now();

  // ---- F711: physics/src/sun.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'physics/src/sun.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F711a: extreme future epoch keeps distanceAU positive & finite and sunPosition(parallax) finite
    try {
      const sc = mod.solarCoordinates(8.5e15);
      const sp = mod.sunPosition(8.5e15, 31.8, 34.65, { parallax: true });
      aOk = Number.isFinite(sc.distanceAU) && sc.distanceAU > 0.1 && Number.isFinite(sp.elevation) && Number.isFinite(sp.azimuth);
    } catch (_) {}

    // F711b: localToUtc() clamps huge year 1e9 to valid Date
    try {
      const d = mod.localToUtc(1e9, 6, 15, 12, 0, 0);
      bOk = d instanceof Date && Number.isFinite(d.getTime());
    } catch (_) {}

    // F711c: itmConvergence() stays finite on extreme lat/lon (1e308)
    try {
      const g = mod.itmConvergence(1e308, 1e308);
      cOk = Number.isFinite(g) && Math.abs(g) < 360;
    } catch (_) {}

    check('F711a_sun_extreme_epoch_distanceAU', aOk, aOk ? 'solarCoordinates/parallax stay positive & finite' : 'negative/NaN distanceAU');
    check('F711b_sun_localToUtc_extreme_year', bOk, bOk ? 'localToUtc returns valid Date on huge year' : 'Invalid Date');
    check('F711c_sun_itmConvergence_extreme', cOk, cOk ? 'itmConvergence stays finite on 1e308' : 'overflowed to NaN/Infinity');
  }

  // ---- F712: physics/src/wind.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'physics/src/wind.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F712a: step() & meanSpeed() survive mutated Symbol W.speed10 / W.Hm / W.z0<=0 / W.d>=W.zb
    try {
      const w = mod.createWind({ speed10: 8, sea: true });
      w.speed10 = Symbol('s');
      w.step(0.1, 10);
      w.speed10 = 8; w.Hm = Symbol('h');
      const s1 = w.meanSpeed(10);
      w.Hm = 0; w.z0 = -5; w.d = 500;
      const s2 = w.meanSpeed(10);
      aOk = Number.isFinite(s1) && Number.isFinite(s2);
    } catch (_) {}

    // F712b: W.at()/ray() survive mutated non-array/null buildings & non-writable out.x
    try {
      const w = mod.createWind({ speed10: 8, buildings: [{ x: 0, z: 0, sx: 10, sz: 10, h: 20 }] });
      w.buildings = [null, { x: 20, z: 0, sx: 10, sz: 10, h: 20 }, { x: -20, z: 0, sx: 10, sz: 10, h: 20 }];
      const out = {};
      Object.defineProperty(out, 'x', { value: 0, writable: false, configurable: false });
      const r1 = w.at(0, 5, 0, out);
      w.buildings = null;
      const r2 = w.at(0, 5, 0);
      bOk = !!r1 && Number.isFinite(r1.speed) && !!r2 && Number.isFinite(r2.speed);
    } catch (_) {}

    // F712c: W.at() survives mutated Symbol/NaN turbulenceScale & groundY
    try {
      const w = mod.createWind({ speed10: 8, gusts: true });
      w.step(0.1, 10);
      w.turbulenceScale = Symbol('t');
      w.groundY = NaN;
      const r = w.at(0, 10, 0);
      cOk = !!r && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.z) && Number.isFinite(r.speed);
    } catch (_) {}

    check('F712a_wind_mutated_z0_d', aOk, aOk ? 'meanSpeed stays finite on invalid mutated z0/d' : 'produced NaN');
    check('F712b_wind_mutated_buildings_out', bOk, bOk ? 'at/ray survive null buildings & non-writable out.x' : 'threw');
    check('F712c_wind_mutated_symbol_turb', cOk, cOk ? 'at survives Symbol turbulenceScale & NaN groundY' : 'threw or NaN');
  }

  // ---- F713: physics/src/drone.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'physics/src/drone.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F713a: createDrone() sanitizes vEmpty, maxTiltDeg(90/Symbol), cdaSide, angDamp
    try {
      const d = mod.createDrone({ params: { vEmpty: NaN, maxTiltDeg: 90, maxSpeed: Symbol('s'), cdaSide: -1, angDamp: NaN } });
      d.step(0.01, { throttle: 0.5, pitch: 1, roll: 0, yaw: 0 });
      aOk = Number.isFinite(d.voltage()) && Number.isFinite(d.s.p.x) && Number.isFinite(d.s.p.y) && d.P.maxTiltDeg < 80;
    } catch (_) {}

    // F713b: D.step() rejects non-finite collide() p/v instead of corrupting drone state to NaN
    try {
      const d = mod.createDrone({ position: [0, 10, 0] });
      d.s.landed = false;
      d.step(0.01, { throttle: 0.2 }, null, () => ({ p: { x: NaN, y: 10, z: 0 }, v: { x: 0, y: NaN, z: 0 }, impact: 5 }));
      bOk = Number.isFinite(d.s.p.x) && Number.isFinite(d.s.p.y) && Number.isFinite(d.s.v.y);
    } catch (_) {}

    // F713c: createStepper().advance() isolates throwing input() & throwing wind.step()
    try {
      const d = mod.createDrone({ position: [0, 10, 0] });
      const badWind = { step() { throw new Error('wstep-boom'); }, at() { return { x: 0, y: 0, z: 0 }; } };
      const st = mod.createStepper(d, { wind: badWind, input() { throw new Error('inp-boom'); } });
      const alpha = st.advance(0.02);
      cOk = Number.isFinite(alpha) && st.steps >= 1 && Number.isFinite(d.s.p.y);
    } catch (_) {}

    check('F713a_drone_sanitize_params', aOk, aOk ? 'createDrone sanitizes vEmpty/maxTiltDeg/Symbol params' : 'threw or NaN');
    check('F713b_drone_collide_nan_guard', bOk, bOk ? 'step rejects non-finite collider p/v' : 'corrupted drone state to NaN');
    check('F713c_drone_stepper_isolated', cOk, cOk ? 'createStepper isolates throwing input/wind.step' : 'threw');
  }

  // ---- F714: aviation/src/geo.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/geo.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F714a: wgsToItm(0, ITM_LON0 + 90) clamps atanh/eta1 singularity (no 1e56 explosion or NaN)
    try {
      const r = mod.wgsToItm(0, mod.ITM_LON0 + 90);
      aOk = !!r && Number.isFinite(r.E) && Number.isFinite(r.N) && Math.abs(r.E) < 1e8 && Math.abs(r.N) < 1e8;
    } catch (_) {}

    // F714b: itmConvergence(0, ITM_LON0 + 90) stays near 0 deg at equator (not garbage -110 deg from 1e56 explosion)
    try {
      const g = mod.itmConvergence(0, mod.ITM_LON0 + 90);
      bOk = Number.isFinite(g) && Math.abs(g) < 5;
    } catch (_) {}

    // F714c: LocalFrame.up() survives non-extensible & non-writable out
    try {
      const lf = new mod.LocalFrame();
      const out1 = Object.preventExtensions({ a: 1 });
      const out2 = {};
      Object.defineProperty(out2, 'x', { value: 0, writable: false, configurable: false });
      const u1 = lf.up(100, 50, 200, out1);
      const u2 = lf.up(100, 50, 200, out2);
      cOk = !!u1 && Number.isFinite(u1.y) && !!u2 && Number.isFinite(u2.y);
    } catch (_) {}

    check('F714a_geo_wgsToItm_atanh_singularity', aOk, aOk ? 'wgsToItm clamps atanh singularity' : 'returned NaN');
    check('F714b_geo_itmConvergence_finite', bOk, bOk ? 'itmConvergence finite at +90 deg lon' : 'returned NaN');
    check('F714c_geo_localframe_up_out_guard', cOk, cOk ? 'LocalFrame.up survives non-extensible/non-writable out' : 'threw');
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  console.log(`\n=== DEEP HUNT R169 (${PHASE}): ${passed}/${checks.length} ===`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 169, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  process.exit(passed === checks.length ? 0 : 1);
})();
