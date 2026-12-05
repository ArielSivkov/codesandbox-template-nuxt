#!/usr/bin/env node
/* ציד עומק סבב 76 — deep_hunt_r76.js
 * מטרות (F339–F342):
 *  1) plugins/buildings/dept/typology.js (מסונכרן 2× עם preview) — תקינות prev/dist ב-lodFor, תקרות OOM ב-roofKit, תיקון גלישת 32-ביט ב-pack, וגידור null/NaN/|coord|>1e8 ב-footprintDims
 *  2) plugins/buildings/dept/facades.js (מסונכרן 2× עם preview) — גידור טעינה headless ללא typology, גידור fixHeight(null/H=NaN/<=0/>1000), תקרת CAP<=20000 ו-YZ=null ב-attach, וגידור labels(w,h)
 *  3) plugins/buildings/dept/landmarks.js (מסונכרן 2× עם preview) — תחימת targetHeight(1e9), גידור |itm|>1e8 ב-toSample, וגידור root ב-UMD
 *  4) plugins/buildings/plugin.js (מסונכרן 2× עם preview) — גידור null ctx2d ב-barsTex, תקינות pal[i] ב-setPalette, תחימת גובה/קומות רמזים ב-patchHeight, וגידור W.H=NaN ב-buildStandalone/update
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + אימות YZBuildings פעיל + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const PLUG = path.join(WORLD, 'mods', 'plugins', 'buildings');
const DEPT = path.join(PLUG, 'dept');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R76_RESULTS.json');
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

function testDeptTypology() {
  const ty = require(path.join(DEPT, 'typology.js'));

  // F339a: lodFor(NaN, 99) must not return invalid prev=99
  const l1 = ty.lodFor(NaN, 99);
  const l2 = ty.lodFor(100, 99);
  check('F339a_dept_typology_lodFor_valid_prev',
    (l1 === 0 || l1 === 1 || l1 === 2) && (l2 === 0 || l2 === 1 || l2 === 2),
    { l1, l2 });

  // F339b: roofKit caps extreme area=1e12 / floors=1e9 against OOM
  const rk = ty.roofKit(ty.T.BLOCK, 1e9, 1e12, 1e6, 7);
  check('F339b_dept_typology_roofKit_oom_caps',
    rk && rk.solar <= 200 && rk.tank <= 100 && rk.ac <= 200 && rk.stair <= 20,
    { rk });

  // F339c: pack clamps negative code and 1e12 floors without 32-bit wraparound + footprintDims handles null/NaN/huge coords
  const uNeg = ty.unpack(ty.pack(-1, 1e12, { pil: 1, shop: 0, mat: 99 }));
  let fdOk = false, fdErr = null;
  try {
    const fd = ty.footprintDims([null, [NaN, 0, 1, 1], [1e15, 0, 1e15 + 1, 0]]);
    fdOk = !!(fd && Number.isFinite(fd.len) && Number.isFinite(fd.wid) && fd.len === 0);
  } catch (e) { fdErr = String(e && e.message || e); }
  check('F339c_dept_typology_pack_clamp_and_footprintDims_guard',
    uNeg.code === 0 && uNeg.floors === 63 && fdOk,
    { uNeg, fdOk, fdErr });
}

function testDeptFacades() {
  const src = fs.readFileSync(path.join(DEPT, 'facades.js'), 'utf8');

  // F340a: headless load without typology.js loaded first must not throw
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Set, Map, Int16Array, Float32Array }), { filename: 'dept/facades.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F340a_dept_facades_headless_without_typology_guard', headlessOk, { err });

  // F340b: fixHeight guards null mesh and non-finite / non-positive / extreme H
  const fhBlk = src.slice(src.indexOf('function fixHeight'), src.indexOf('// ---------- ציוד גג'));
  const fhOk = /Number\.isFinite\(H\)\s*&&\s*H\s*>\s*0|!Number\.isFinite\(H\)\s*\|\|\s*!\(H\s*>\s*0\)/.test(fhBlk) &&
    /!mesh\s*\|\|\s*!mesh\.geometry/.test(fhBlk);
  check('F340b_dept_facades_fixHeight_nan_null_guard', fhOk, { fhOk });

  // F340c: attach CAP bounded (<=20000) and labels(w,h) guards non-finite/non-positive dimensions
  const attBlk = src.slice(src.indexOf('function attach('));
  const capAndLbl = /Math\.min\(\s*20000/.test(attBlk) &&
    /function labels\(w,\s*h\)[\s\S]{0,160}Number\.isFinite\(w\)/.test(attBlk);
  check('F340c_dept_facades_cap_oom_and_labels_wh_guard', capAndLbl, { capAndLbl });
}

function testDeptLandmarks() {
  const lm = require(path.join(DEPT, 'landmarks.js'));
  const src = fs.readFileSync(path.join(DEPT, 'landmarks.js'), 'utf8');

  // F341a: targetHeight caps extreme h=1e9 and floors=1e9
  const th1 = lm.targetHeight({ h: 1e9 });
  const th2 = lm.targetHeight({ floors: 1e9 });
  check('F341a_dept_landmarks_targetHeight_caps',
    th1 && th1.h <= 1000 && th2 && th2.h <= 1000,
    { th1, th2 });

  // F341b: toSample guards huge coordinates [1e200, -1e200]
  const ts = lm.toSample([1e200, -1e200]);
  check('F341b_dept_landmarks_toSample_extreme_coord_guard',
    Array.isArray(ts) && ts[0] === 0 && ts[1] === 0,
    { ts });

  // F341c: UMD wrapper guards missing root
  const rootGuard = /if\s*\(\s*root\s*\)\s*\{/.test(src);
  check('F341c_dept_landmarks_umd_root_guard', rootGuard, { rootGuard });
}

function testBuildingsPlugin() {
  const src = fs.readFileSync(path.join(PLUG, 'plugin.js'), 'utf8');

  // F342a: barsTex guards null 2d context without throwing
  const barsBlk = src.slice(src.indexOf('function barsTex('), src.indexOf('function awningGeo('));
  const barsOk = /if\s*\(\s*x\s*\)\s*\{|if\s*\(\s*!x\s*\)/.test(barsBlk);
  check('F342a_plugin_barsTex_null_ctx2d_guard', barsOk, { barsOk });

  // F342b: setPalette validates pal[i] array & finite RGB entries
  const palBlk = src.slice(src.indexOf('function setPalette('), src.indexOf('async function loadLook('));
  const palOk = /Array\.isArray\(/.test(palBlk.slice(palBlk.indexOf('for'))) && /Number\.isFinite/.test(palBlk);
  check('F342b_plugin_setPalette_malformed_entry_guard', palOk, { palOk });

  // F342c: patchHeight clamps extreme/NaN H & floors + buildStandalone/update guards NaN W.H
  const phBlk = src.slice(src.indexOf('function patchHeight('), src.indexOf('function patchHeight(') + 450);
  const stBlk = src.slice(src.indexOf('function buildStandalone('), src.indexOf('function updLabels('));
  const phOk = /Number\.isFinite\(H\)/.test(phBlk) && /1000/.test(phBlk);
  const stOk = /Number\.isFinite\(/.test(stBlk);
  check('F342c_plugin_patchHeight_cap_and_standalone_nan_guard', phOk && stOk, { phOk, stOk });
}

function startStaticServer(rootDir) {
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gz': 'application/gzip', '.bin': 'application/octet-stream',
  };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(u);
      if (rel === '/') rel = '/integration/world/index.html';
      const fp = path.resolve(rootDir, '.' + rel);
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function runLiveBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await startStaticServer(ROOT);
  const url = `http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  let probe = null;
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errors.push('console.error: ' + m.text());
      }
    });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && window.YZBuildings && window.ESHBuildings), { timeout: 35000 });
    await page.waitForTimeout(1500);
    probe = await page.evaluate(() => {
      const b = window.ESHBuildings || {};
      const ty = b.typology, lm = b.landmarks;
      const yb = window.YZBuildings || null;
      const Y = window.YZW;
      return {
        ready: !!(Y && Y.world && Y.world.player),
        hasPlugin: !!yb,
        bldsStats: yb ? yb.stats().buildings : 0,
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
        tyLodOk: ty ? (ty.lodFor(NaN, 99) <= 2 && ty.unpack(ty.pack(-1, 1e9, {})).code === 0) : false,
        lmCapOk: lm ? (lm.targetHeight({ h: 1e9 }).h <= 1000) : false,
      };
    });
    if (AFTER) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh76_world_after.jpg'), type: 'jpeg', quality: 78 });
    }
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = !!(probe && probe.ready && probe.hasPlugin && probe.faults === 0 && probe.tyLodOk && probe.lmCapOk && errors.length === 0);
  check('F342d_live_world_buildings_plugin_no_errors', liveOk, { probe, errors });
  return { probe, errors };
}

(async () => {
  testDeptTypology();
  testDeptFacades();
  testDeptLandmarks();
  testBuildingsPlugin();
  let live = null;
  if (AFTER) live = await runLiveBrowser();
  const passCount = checks.filter(c => c.ok).length;
  const out = {
    round: 76, mode: AFTER ? 'after' : 'before',
    timestamp: new Date().toISOString(),
    pass: passCount, total: checks.length,
    findingsCount: findings.length,
    findings, checks, live,
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`DEEP_HUNT_R76 (${out.mode}): PASS=${passCount}/${checks.length} FINDINGS=${findings.length} ERRS=${live ? live.errors.length : 0}`);
  if (findings.length) {
    for (const f of findings) console.log('  FINDING:', f.id, JSON.stringify(f.detail));
  }
  process.exit(AFTER && findings.length > 0 ? 1 : 0);
})();
