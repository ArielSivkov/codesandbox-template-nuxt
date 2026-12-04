#!/usr/bin/env node
/* ציד עומק סבב 64 — deep_hunt_r64.js
 * מטרות (F291–F294):
 *  1) sky/plugin/15-sky.js (מסונכרן 3×) — גידור headless (YZW), מונה דור K.gen במאזין env, שמירת K.world לשחרור providers וניתוק K.g מהורהו
 *  2) adapters/48-vegetation.js (מסונכרן 2×) — גידור headless (window/location/YZW), בדיקות דור V.gen במאזיני env/eachTile, וניתוק V.root + גיבוי V.world ב-dispose
 *  3) adapters/jlm/01-kotel.js — root.YZW.register, גידור W.G27.W ו-W.player.pos ב-update(), ותחימת total<=1e6 / period<=1e5 ב-courses/blocks
 *  4) adapters/{45-maritime,55-aviation,10-physics}.js — גידור headless + דור X.gen במאזין env + ניתוק X.root ב-45-maritime; ניתוק A.root + גידור data.H ב-55-aviation; גידור headless + D.world ב-10-physics
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, אימות sky/vegetation/physics פעילים, 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R64_RESULTS.json');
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

function testSky() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '15-sky.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Float32Array, Date }), { filename: '15-sky.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F291a_sky_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('init(world, api) {'), src.indexOf('update(dt, world) {'));
  const genOk = /K\.gen/.test(initBlk) && /api\.on\('env'[^\n]*K\.gen/.test(initBlk);
  check('F291b_sky_env_gen_guard', genOk, { hasGen: /K\.gen/.test(initBlk) });

  const dispBlk = src.slice(src.indexOf('dispose(world)'));
  const cleanOk = /K\.world/.test(dispBlk) && /K\.g\.parent/.test(dispBlk);
  check('F291c_sky_world_and_group_detach', cleanOk, { hasWorld: /K\.world/.test(dispBlk), hasGDetach: /K\.g\.parent/.test(dispBlk) });
}

function testVeg() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '48-vegetation.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Set, URLSearchParams, Float64Array, Float32Array, Uint8Array }), { filename: '48-vegetation.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F292a_veg_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('async init(world, api)'), src.indexOf('update(dt, world)'));
  const genOk = /V\.gen\s*!==\s*gen/.test(initBlk.slice(initBlk.indexOf('const sync'))) && /api\.eachTile\([^\n]*V\.gen\s*!==\s*gen/.test(initBlk);
  check('F292b_veg_env_and_tile_gen', genOk, { genOk });

  const dispBlk = src.slice(src.indexOf('dispose(world)'));
  const cleanOk = /V\.root\.parent/.test(dispBlk) && /V\.world/.test(dispBlk);
  check('F292c_veg_root_and_world_dispose', cleanOk, { hasRoot: /V\.root\.parent/.test(dispBlk), hasWorld: /V\.world/.test(dispBlk) });
}

function testKotel() {
  const fp = path.join(WORLD, 'adapters', 'jlm', '01-kotel.js');
  const src = fs.readFileSync(fp, 'utf8');
  delete require.cache[require.resolve(fp)];
  const core = require(fp);

  const cs = core.courses(1e308);
  const bs = core.blocks('herod', 1e308);
  const cSum = Array.isArray(cs) ? cs.reduce((a, c) => a + (c && c.h || 0), 0) : Infinity;
  const bSum = Array.isArray(bs) ? bs.reduce((a, b) => a + b, 0) : Infinity;
  const finOk = Array.isArray(cs) && cs.every(c => Number.isFinite(c.h)) && cSum <= 1e6 + 1 && Array.isArray(bs) && bs.length > 0 && bs.every(Number.isFinite) && bSum <= 1e5 + 1;
  check('F293a_kotel_courses_blocks_overflow', finOk, { csLen: cs.length, cSum, bsLen: bs.length, bSum });

  const regOk = /root\.YZW\.register/.test(src);
  check('F293b_kotel_root_yzw_register', regOk, { regOk });

  const updBlk = src.slice(src.indexOf('update() {'));
  const nullOk = /!W\.G27\.W/.test(updBlk) && /!W\.player\s*\|\|\s*!W\.player\.pos/.test(updBlk);
  check('F293c_kotel_update_null_guards', nullOk, { nullOk });
}

function testMaritimeAviationPhysics() {
  const marSrc = fs.readFileSync(path.join(WORLD, 'adapters', '45-maritime.js'), 'utf8');
  let marHeadless = false, marErr = null;
  try {
    vm.runInContext(marSrc, vm.createContext({ console, Math, Number, Object, Array }), { filename: '45-maritime.js' });
    marHeadless = true;
  } catch (e) { marErr = String(e && e.message || e); }
  const marGenOk = /api\.on\('env'[^\n]*X\.gen/.test(marSrc) && /X\.root\.parent/.test(marSrc.slice(marSrc.indexOf('dispose(world)')));
  check('F294a_maritime_headless_gen_detach', marHeadless && marGenOk, { marHeadless, marGenOk, marErr });

  const avSrc = fs.readFileSync(path.join(WORLD, 'adapters', '55-aviation.js'), 'utf8');
  const avDisp = avSrc.slice(avSrc.indexOf('dispose(world)'));
  const avOk = /A\.root\.parent/.test(avDisp) && /typeof world\.data\.H === 'function'/.test(avSrc);
  check('F294b_aviation_root_and_h_guard', avOk, { avOk });

  const phSrc = fs.readFileSync(path.join(WORLD, 'adapters', '10-physics.js'), 'utf8');
  let phHeadless = false, phErr = null;
  try {
    vm.runInContext(phSrc, vm.createContext({ console, Math, Number, Object, Array }), { filename: '10-physics.js' });
    phHeadless = true;
  } catch (e) { phErr = String(e && e.message || e); }
  const phDisp = phSrc.slice(phSrc.indexOf('dispose(world)'));
  check('F294c_physics_headless_and_world_fallback', phHeadless && /D\.world/.test(phDisp), { phHeadless, hasWorld: /D\.world/.test(phDisp), phErr });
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
    await page.waitForFunction(() => window.YZW && window.YZW.world && window.YZW.world.providers && window.YZW.world.providers.sky && window.YZVeg && window.YZVeg.veg, { timeout: 30000 });
    await page.waitForTimeout(1500);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const w = Y.world;
      const skyOn = !!(w.providers && w.providers.sky);
      const vegOn = !!(window.YZVeg && window.YZVeg.veg);
      const faults = Array.isArray(Y && Y.faults) ? Y.faults.length : 0;
      return { skyOn, vegOn, faults };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh64_world_after.jpg' : 'dh64_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.skyOn === true && live.vegOn === true && live.faults === 0;
  check('LIVE_BROWSER_R64', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testSky();
  testVeg();
  testKotel();
  testMaritimeAviationPhysics();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 64,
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
  console.log(`R64 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
