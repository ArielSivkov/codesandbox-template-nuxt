#!/usr/bin/env node
/* ציד עומק סבב 63 — deep_hunt_r63.js
 * מטרות (F287–F290):
 *  1) adapters/lab/83-sean-orbital-datacenter.js — תחימת tempC<=2000/powerKw<=1e9/mAst<=1e12/orbitRadiusVis<=1e7 נגד NaN/Infinity, ניתוק group.parent ואידמפוטנטיות dispose()
 *  2) adapters/lab/93-iriya-scan-cloud.js — גידור atob/fetch ב-headless, תקרת OOM n<=200000, וגידור byteOffset זוגי ל-Int16Array
 *  3) adapters/lab/82-haerez-construction.js — גידור headless (YZW/THREE/window) ובדיקת typeof world.scene.add === 'function'
 *  4) adapters/lab/69-place-itm.js — גידור headless (window) ותקרות Q/G <= 500 נגד גדילת תור בלתי חסומה
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, אימות 0 שגיאות קונסול/דף וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R63_RESULTS.json');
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

function testOrbital() {
  const fp = path.join(WORLD, 'adapters', 'lab', '83-sean-orbital-datacenter.js');
  const src = fs.readFileSync(fp, 'utf8');
  delete require.cache[require.resolve(fp)];
  const mod = require(fp);

  const p1 = mod.computeFlatPillowVsSphere({ tempC: 1e308, powerKw: 1e308, altKm: 1e308 });
  const ok1 = Number.isFinite(p1.areaRatioSphereToPillow) && Number.isFinite(p1.totalAreaPillowM2) && Number.isFinite(p1.mmodSurvivingCapacity5YrPct);
  check('F287a_orbital_pillow_overflow', ok1, { p1 });

  const p2 = mod.computeAsteroidRendezvousTradeoff(1e308, 1e308, 100);
  const ok2 = Number.isFinite(p2.leoDirectXeTonnes) && Number.isFinite(p2.xenonSavingsHybridVsLeoPct);
  check('F287b_orbital_asteroid_overflow', ok2, { p2 });

  const dispIdx = src.indexOf('function dispose()');
  const dispBlk = dispIdx >= 0 ? src.slice(dispIdx) : '';
  const ok3 = /orbitRadiusVis/.test(src) && /1e7|10000000/.test(src) && /group\.parent/.test(dispBlk) && /disposed/.test(dispBlk);
  check('F287c_orbital_radius_and_dispose', ok3, { hasCap: /1e7|10000000/.test(src), hasParent: /group\.parent/.test(dispBlk), hasDisposed: /disposed/.test(dispBlk) });
}

function testIriyaScan() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '93-iriya-scan-cloud.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Uint8Array, Int16Array, Float32Array }), { filename: '93-iriya-scan-cloud.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  const atobGuard = /typeof\s+atob\s*[!=]==\s*'function'/.test(src) && /typeof\s+window\s*!==\s*'undefined'\s*&&\s*window\.fetch/.test(src);
  check('F288a_iriya_headless_and_atob', headlessOk && atobGuard, { headlessOk, atobGuard, err });

  const capOk = /200000/.test(src) && /Math\.min\s*\(\s*200000/.test(src);
  check('F288b_iriya_oom_cap', capOk, { capOk });

  const alignOk = /byteOffset\s*%\s*2/.test(src);
  check('F288c_iriya_int16_alignment', alignOk, { alignOk });
}

function testHaerezConstruction() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '82-haerez-construction.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Set }), { filename: '82-haerez-construction.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F289a_haerez_headless', headlessOk, { err });

  const initBlk = src.slice(src.indexOf('init(world)'), src.indexOf('update(dt)'));
  const guardsOk = /typeof\s+THREE\s*===\s*'undefined'/.test(initBlk) && /typeof\s+world\.scene\.add\s*===\s*'function'/.test(initBlk);
  check('F289b_haerez_three_and_scene_add_guard', guardsOk, { guardsOk });

  const dtCap = /Math\.min\(dt,\s*0\.25\)/.test(src);
  check('F289c_haerez_dt_cap', dtCap, { dtCap });
}

function testPlaceItm() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '69-place-itm.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array }), { filename: '69-place-itm.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F290a_place_itm_headless', headlessOk, { err });

  const queueCaps = /Q\.length\s*<\s*500/.test(src) && /G\.length\s*<\s*500/.test(src);
  check('F290b_place_itm_queue_caps', queueCaps, { queueCaps });

  const wGuard = /typeof\s+window\s*!==\s*'undefined'\s*\?\s*window\.W27/.test(src);
  check('F290c_place_itm_w27_guard', wGuard, { wGuard });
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
    await page.waitForFunction(() => window.YZW && window.YZW.world && window.YZW.world.scene && typeof window.YZW_placeITM === 'function', { timeout: 30000 });
    await page.waitForTimeout(1500);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const hasPlaceItm = typeof window.YZW_placeITM === 'function';
      const pluginsCount = Y && Y.plugins ? Y.plugins().length : 0;
      const faults = Array.isArray(Y && Y.faults) ? Y.faults.length : 0;
      return { hasPlaceItm, pluginsCount, faults };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh63_world_after.jpg' : 'dh63_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.hasPlaceItm === true && live.faults === 0;
  check('LIVE_BROWSER_R63', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testOrbital();
  testIriyaScan();
  testHaerezConstruction();
  testPlaceItm();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 63,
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
  console.log(`R63 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
