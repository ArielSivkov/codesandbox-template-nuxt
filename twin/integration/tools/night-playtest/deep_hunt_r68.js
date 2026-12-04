#!/usr/bin/env node
/* ציד עומק סבב 68 — deep_hunt_r68.js
 * מטרות (F307–F310):
 *  1) adapters/60-account.js — גידור headless (location/window/document/YZW), בדיקת דור gen!==A.gen במאזין mode, וניקוי #yzAcctP יתום + גידור add/removeEventListener
 *  2) adapters/63-hud-clean.js — הרמת הצהרת obsNm/obsTop/onKey/onDown מעל build() למניעת TDZ, וגידור addEventListener/removeEventListener
 *  3) adapters/65-multiplayer.js (מסונכרן 2×) — root.YZW.register, מונה דור MP.gen במאזין mode, וניתוק MP.grp.parent + גידור add/removeEventListener ב-dispose()
 *  4) adapters/66-wanted.js — root.YZW.register, מונה דור WD.gen במאזין offense ו-dispose(), וניקוי #yzWanted/#yzWantedCss יתומים באתחול
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, אימות YZAcct/YZWanted/#yzMoreB פעילים, 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R68_RESULTS.json');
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

function testAccount() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '60-account.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Set, URLSearchParams }), { filename: '60-account.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F307a_account_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('init(world, api) {'), src.indexOf('update() {}'));
  const genOk = /api\.on\('mode'[^\n]*gen\s*!==\s*A\.gen/.test(initBlk);
  check('F307b_account_mode_gen', genOk, { genOk });

  const uiBlk = src.slice(src.indexOf('function ui()'), src.indexOf('YZW.register'));
  const dispBlk = src.slice(src.indexOf('dispose() {'));
  const uiDispOk = /getElementById\('yzAcctP'\)/.test(uiBlk) && /typeof removeEventListener === 'function'/.test(dispBlk);
  check('F307c_account_dedupe_and_evt_guard', uiDispOk, { uiDispOk });
}

function testHudClean() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
  const declIdx = src.indexOf('let obsNm = null');
  const buildIdx = src.indexOf('function build()');
  check('F308a_hud_no_tdz', declIdx > 0 && buildIdx > 0 && declIdx < buildIdx, { declIdx, buildIdx });

  const evtOk = /typeof addEventListener === 'function'/.test(src) && /typeof removeEventListener === 'function'/.test(src);
  check('F308b_hud_evt_guards', evtOk, { evtOk });

  let minDomOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({
      console, Math, Number, Object, Array, Set, URLSearchParams,
      location: { search: '' },
      document: { head: null, getElementById: () => null },
      setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
    }), { filename: '63-hud-clean.js' });
    minDomOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F308c_hud_minimal_dom_load', minDomOk, { err });
}

function testMultiplayer() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '65-multiplayer.js'), 'utf8');
  const regOk = /root\.YZW\.register/.test(src);
  check('F309a_mp_root_yzw_register', regOk, { regOk });

  const initBlk = src.slice(src.indexOf('init(world, api) {'), src.indexOf('update(dt, world) {'));
  const genOk = /MP\.gen/.test(initBlk) && /api\.on\('mode'[^\n]*MP\.gen/.test(initBlk) && /typeof addEventListener === 'function'/.test(initBlk);
  check('F309b_mp_mode_gen_and_evt_guard', genOk, { genOk });

  const dispBlk = src.slice(src.indexOf('dispose() {'));
  const dispOk = /MP\.gen\+\+/.test(dispBlk) && /MP\.grp\.parent/.test(dispBlk) && /typeof removeEventListener === 'function'/.test(dispBlk);
  check('F309c_mp_dispose_gen_grp_evt', dispOk, { dispOk });
}

function testWanted() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '66-wanted.js'), 'utf8');
  const regOk = /root\.YZW\.register/.test(src);
  check('F310a_wanted_root_yzw_register', regOk, { regOk });

  const initBlk = src.slice(src.indexOf('init(world, api) {'), src.indexOf('update(dt, world) {'));
  const genOk = /WD\.gen/.test(initBlk) && /api\.on\('offense'[^\n]*WD\.gen/.test(initBlk);
  check('F310b_wanted_offense_gen', genOk, { genOk });

  const dispBlk = src.slice(src.indexOf('dispose() {'));
  const dedupeOk = /getElementById\('yzWanted'\)/.test(initBlk) && /WD\.gen\+\+/.test(dispBlk);
  check('F310c_wanted_dedupe_and_dispose_gen', dedupeOk, { dedupeOk });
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
    await page.waitForFunction(() => window.YZW && window.YZAcct && window.YZWanted && document.getElementById('yzMoreB'), { timeout: 30000 });
    await page.waitForTimeout(1500);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const faults = Array.isArray(Y && Y.faults) ? Y.faults.length : 0;
      return { acctOk: !!window.YZAcct, wantedOk: !!window.YZWanted, moreOk: !!document.getElementById('yzMoreB'), faults };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh68_world_after.jpg' : 'dh68_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0 && live.acctOk && live.wantedOk && live.moreOk;
  check('LIVE_BROWSER_R68', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testAccount();
  testHudClean();
  testMultiplayer();
  testWanted();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 68,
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
  console.log(`R68 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
