#!/usr/bin/env node
/* ציד עומק סבב 67 — deep_hunt_r67.js
 * מטרות (F303–F306):
 *  1) adapters/64-map.js — גידור headless (location/document/window/YZW), ניקוי #yzMap יתום + גידור add/removeEventListener, וניקוי W=null ו-M.tiles.clear() ב-dispose()
 *  2) adapters/67-globe.js — root.YZW.register + root.location.search, גידור removeEventListener וניקוי S.ptr/S.gest ב-dispose(), וגידור !world||!world.player ב-modes[0].update
 *  3) adapters/69-gates.js — root.YZW.register, מונה דור gen במאזין plApi.on('mode'), וגידור root.location && root.location.search ב-init()
 *  4) adapters/40-dev.js — גידור headless (window/YZW), מונה דור D.gen במאזיני eachTile/mode, וניתוק D.grp.parent + גידור removeEventListener ב-dispose()
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, אימות YZMap/YZGlobe/YZGates/YZDev פעילים, 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R67_RESULTS.json');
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

function testMap() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Map, URLSearchParams }), { filename: '64-map.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F303a_map_headless', headlessOk, { err });

  const uiBlk = src.slice(src.indexOf('function ui()'), src.indexOf('YZW.register'));
  const uiOk = /getElementById\('yzMap'\)/.test(uiBlk) && /typeof addEventListener === 'function'/.test(uiBlk);
  check('F303b_map_ui_dedupe_and_evt_guard', uiOk, { uiOk });

  const dispBlk = src.slice(src.indexOf('dispose() {'));
  const dispOk = /W\s*=\s*null/.test(dispBlk) && /M\.tiles\.clear\(\)/.test(dispBlk) && /typeof removeEventListener === 'function'/.test(dispBlk);
  check('F303c_map_dispose_cleanup', dispOk, { dispOk });
}

function testGlobe() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
  const regOk = /root\.YZW\.register/.test(src) && /new URLSearchParams\(root\.location/.test(src);
  check('F304a_globe_root_register_and_qs', regOk, { regOk });

  const dispBlk = src.slice(src.indexOf('dispose(world) {'), src.indexOf('modes: [{'));
  const dispOk = /typeof removeEventListener === 'function'/.test(dispBlk) && /S\.ptr\.clear\(\)/.test(dispBlk);
  check('F304b_globe_dispose_evt_and_ptr', dispOk, { dispOk });

  const modeBlk = src.slice(src.indexOf('modes: [{'));
  const modeOk = /world\s*&&\s*world\.player\s*&&\s*world\.player\.pos/.test(modeBlk);
  check('F304c_globe_mode_update_guard', modeOk, { modeOk });
}

function testGates() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '69-gates.js'), 'utf8');
  const regOk = /root\.YZW\.register/.test(src);
  check('F305a_gates_root_yzw_register', regOk, { regOk });

  const initBlk = src.slice(src.indexOf('init(world, plApi) {'), src.indexOf('dispose() {'));
  const genOk = /plApi\.on\('mode'[^\n]*myGen\s*===\s*gen/.test(initBlk);
  check('F305b_gates_mode_gen_guard', genOk, { genOk });

  const locOk = /root\.location\s*\?\s*root\.location\.search/.test(initBlk) && /gen\+\+/.test(src.slice(src.indexOf('dispose() {')));
  check('F305c_gates_location_guard_and_dispose_gen', locOk, { locOk });
}

function testDev() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Map, Set }), { filename: '40-dev.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F306a_dev_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('init(world, api) {'), src.indexOf('dispose(world) {'));
  const genOk = /D\.gen/.test(initBlk) && /api\.eachTile\([^\n]*myGen\s*!==\s*D\.gen/.test(initBlk) && /api\.on\('mode'[^\n]*myGen\s*!==\s*D\.gen/.test(initBlk);
  check('F306b_dev_eachTile_and_mode_gen', genOk, { genOk });

  const dispBlk = src.slice(src.indexOf('dispose(world) {'), src.indexOf('render(world, orig)'));
  const dispOk = /D\.gen\+\+/.test(dispBlk) && /D\.grp\.parent/.test(dispBlk) && /typeof removeEventListener === 'function'/.test(dispBlk);
  check('F306c_dev_dispose_gen_grp_evt', dispOk, { dispOk });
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
    await page.waitForFunction(() => window.YZW && window.YZMap && window.YZGlobe && window.YZGates && window.YZDev, { timeout: 30000 });
    await page.waitForTimeout(1500);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const faults = Array.isArray(Y && Y.faults) ? Y.faults.length : 0;
      return { mapOk: !!window.YZMap, globeOk: !!window.YZGlobe, gatesOk: !!window.YZGates, devOk: !!window.YZDev, faults };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh67_world_after.jpg' : 'dh67_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0 && live.mapOk && live.globeOk && live.gatesOk && live.devOk;
  check('LIVE_BROWSER_R67', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testMap();
  testGlobe();
  testGates();
  testDev();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 67,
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
  console.log(`R67 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
