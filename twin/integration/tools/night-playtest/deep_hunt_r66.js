#!/usr/bin/env node
/* ציד עומק סבב 66 — deep_hunt_r66.js (ציון דרך ממצא F300!)
 * מטרות (F299–F302):
 *  1) adapters/35-camera.js — גידור headless (YZW/window/document/addEventListener), מונה דור C.gen במאזין mode, וגיבוי C.world ב-dispose()
 *  2) adapters/58-npc.js (ממצא F300!) — גידור headless (YZW/addEventListener/removeEventListener), בדיקת דור gen!==N.gen במאזין mode, וניתוק N.root + גיבוי N.world ב-dispose()
 *  3) adapters/69-compare.js — גידור headless (location/window/document/YZW/removeEventListener), בדיקת דור C.gen במאזיני mode/started, וניקוי #yzCmpCss כפול
 *  4) adapters/68-map-layers.js — ניקוי #yzMapLayersCss כפול ב-build(), גידור W.data.tiles ב-layer(), ותחימת קואורדינטות אינסופיות ב-L.shoelace/L.perimeter
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, אימות YZCam/YZCompare/YZMapLayers פעילים, 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R66_RESULTS.json');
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

function testCamera() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '35-camera.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array }), { filename: '35-camera.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F299a_camera_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('init(world, api)'), src.indexOf('update(dt, world)'));
  const genOk = /C\.gen/.test(initBlk) && /api\.on\('mode'[^\n]*C\.gen/.test(initBlk);
  check('F299b_camera_mode_gen', genOk, { hasGen: /C\.gen/.test(initBlk) });

  const dispBlk = src.slice(src.indexOf('dispose(world)'));
  check('F299c_camera_world_fallback_and_evt_guard', /C\.world/.test(dispBlk) && /typeof removeEventListener === 'function'/.test(dispBlk), { hasWorld: /C\.world/.test(dispBlk) });
}

function testNpc() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '58-npc.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array }), { filename: '58-npc.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F300a_npc_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('async init(world, api)'), src.indexOf('update(dt, world)'));
  const genOk = /api\.on\('mode'[^\n]*gen\s*!==\s*N\.gen/.test(initBlk) && /typeof addEventListener === 'function'/.test(initBlk);
  check('F300b_npc_mode_gen_and_evt_guard', genOk, { genOk });

  const dispBlk = src.slice(src.indexOf('dispose(world)'));
  const cleanOk = /N\.root\.parent/.test(dispBlk) && /N\.world/.test(dispBlk) && /typeof removeEventListener === 'function'/.test(dispBlk);
  check('F300c_npc_root_detach_and_world_fallback', cleanOk, { cleanOk });
}

function testCompare() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '69-compare.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Map, URLSearchParams, performance: { now: () => 0 } }), { filename: '69-compare.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F301a_compare_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('init(world, api)'), src.indexOf('update()'));
  const genOk = /C\.gen/.test(initBlk) && /api\.on\('mode'[^\n]*C\.gen/.test(initBlk);
  check('F301b_compare_gen_guards', genOk, { hasGen: /C\.gen/.test(initBlk) });

  const cssClean = /const oldCss = \$\('yzCmpCss'\); if \(oldCss\) oldCss\.remove\(\)/.test(initBlk) || /if \(W0 \|\| \$\('yzCmpCss'\)\) this\.dispose/.test(initBlk) && /C\.gen\+\+/.test(src.slice(src.indexOf('dispose(world)')));
  check('F301c_compare_dispose_gen_and_css', cssClean, { cssClean });
}

function testMapLayers() {
  const fp = path.join(WORLD, 'adapters', '68-map-layers.js');
  const src = fs.readFileSync(fp, 'utf8');
  delete require.cache[require.resolve(fp)];
  const L = require(fp);

  const huge = [{ x: 1e200, z: 0 }, { x: 0, z: 1e200 }, { x: -1e200, z: 0 }];
  const area = L.shoelace(huge);
  const per = L.perimeter(huge);
  check('F302a_maplayers_shoelace_perimeter_finite', Number.isFinite(area) && Number.isFinite(per), { area, per });

  const buildBlk = src.slice(src.indexOf('function build()'), src.indexOf('function onEsc()'));
  const cssDedup = /getElementById\('yzMapLayersCss'\)/.test(buildBlk);
  check('F302b_maplayers_css_dedupe', cssDedup, { cssDedup });

  const layerBlk = src.slice(src.indexOf('function layer(cx, V)'), src.indexOf('function hidePk()'));
  const tilesGuard = /S\.street\s*&&\s*W\.data\s*&&\s*W\.data\.tiles/.test(layerBlk);
  check('F302c_maplayers_street_tiles_guard', tilesGuard, { tilesGuard });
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
    await page.waitForFunction(() => window.YZW && window.YZCam && window.YZCompare && window.YZMapLayers, { timeout: 30000 });
    await page.waitForTimeout(1500);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const faults = Array.isArray(Y && Y.faults) ? Y.faults.length : 0;
      return { camOk: !!window.YZCam, cmpOk: !!window.YZCompare, mlOk: !!window.YZMapLayers, faults };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh66_world_after.jpg' : 'dh66_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0 && live.camOk && live.cmpOk && live.mlOk;
  check('LIVE_BROWSER_R66', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testCamera();
  testNpc();
  testCompare();
  testMapLayers();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 66,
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
  console.log(`R66 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
