#!/usr/bin/env node
/* ציד עומק סבב 65 — deep_hunt_r65.js
 * מטרות (F295–F298):
 *  1) adapters/32-atmosphere.js — גידור headless (YZW/addEventListener), בדיקות דור myGen!==Z.gen בכל מאזיני env/quality/tile/lamps, וגיבוי Z.world ב-dispose()
 *  2) adapters/33-lookpro.js — שחזור _atmoWasOn בעת כישלון def.init(), ובדיקת דור myGen===self._gen בטיימר החזרת atmosphere
 *  3) adapters/70-present.js — גידור headless (YZW/addEventListener/removeEventListener) וניקוי #yzOverlay יתום ב-enter()
 *  4) adapters/62-telemetry.js — גידור headless (location/window/document/navigator) והגנת try/catch סביב JSON.stringify/sendBeacon
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, 0 שגיאות, וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R65_RESULTS.json');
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

function testAtmo() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '32-atmosphere.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array }), { filename: '32-atmosphere.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F295a_atmo_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('async init(world, api)'), src.indexOf('update(dt, world)'));
  const genOk = /myGen\s*!==\s*Z\.gen/.test(initBlk.slice(initBlk.indexOf('const sync')))
    && /api\.on\('quality'[^\n]*myGen\s*!==\s*Z\.gen/.test(initBlk)
    && /api\.on\('tile'[^\n]*myGen\s*!==\s*Z\.gen/.test(initBlk)
    && /api\.on\('lamps'[^\n]*myGen\s*!==\s*Z\.gen/.test(initBlk);
  check('F295b_atmo_listeners_gen', genOk, { genOk });

  const dispBlk = src.slice(src.indexOf('dispose(world)'));
  check('F295c_atmo_world_fallback_and_rs_guard', /Z\.world/.test(dispBlk) && /typeof removeEventListener === 'function'/.test(dispBlk), { hasWorld: /Z\.world/.test(dispBlk) });
}

function testLookPro() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '33-lookpro.js'), 'utf8');
  const catchBlk = src.slice(src.indexOf('res = await def.init'), src.indexOf('if (myGen !== self._gen)'));
  const catchRestores = /_atmoWasOn/.test(catchBlk);
  check('F296a_lookpro_catch_restores_atmo', catchRestores, { catchRestores });

  const dispBlk = src.slice(src.indexOf('dispose(world)'));
  const timerGen = /dispGen\s*===\s*self\._gen|myGen\s*===\s*self\._gen/.test(dispBlk);
  check('F296b_lookpro_restore_timer_gen', timerGen, { timerGen });

  const cancelRestores = /_atmoWasOn/.test(src.slice(src.indexOf('if (myGen !== self._gen)'), src.indexOf('self.update = def.update')));
  check('F296c_lookpro_stale_init_restores_atmo', cancelRestores, { cancelRestores });
}

function testPresent() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '70-present.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array }), { filename: '70-present.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F297a_present_headless', headlessOk, { err });

  const closeOk = /typeof removeEventListener === 'function'/.test(src.slice(src.indexOf('function closeOvl()'), src.indexOf('YZW.register')));
  check('F297b_present_close_guard', closeOk, { closeOk });

  const strayClean = /getElementById\('yzOverlay'\)/.test(src);
  check('F297c_present_stray_overlay_cleanup', strayClean, { strayClean });
}

function testTelemetry() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '62-telemetry.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, URLSearchParams, Date }), { filename: '62-telemetry.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F298a_telemetry_headless', headlessOk, { err });

  const navGuard = /typeof navigator !== 'undefined'\s*&&\s*navigator\.sendBeacon/.test(src);
  check('F298b_telemetry_navigator_guard', navGuard, { navGuard });

  const flushTry = /function flush\(beacon\)\s*\{[\s\S]*?try\s*\{[\s\S]*?JSON\.stringify/.test(src);
  check('F298c_telemetry_flush_try_catch', flushTry, { flushTry });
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
    await page.waitForFunction(() => window.YZW && window.YZW.world && window.YZW.world.scene, { timeout: 30000 });
    await page.waitForTimeout(1500);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const faults = Array.isArray(Y && Y.faults) ? Y.faults.length : 0;
      const plugins = Y.plugins ? Y.plugins().map(p => p.id) : [];
      return { faults, hasAtmo: plugins.includes('atmosphere'), hasPresent: plugins.includes('present'), hasLookPro: plugins.includes('look-pro') };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh65_world_after.jpg' : 'dh65_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0 && live.hasAtmo && live.hasPresent;
  check('LIVE_BROWSER_R65', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testAtmo();
  testLookPro();
  testPresent();
  testTelemetry();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 65,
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
  console.log(`R65 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
