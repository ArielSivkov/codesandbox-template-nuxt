#!/usr/bin/env node
/* ציד עומק סבב 71 — deep_hunt_r71.js
 * מטרות (F319–F322):
 *  1) aviation/src/geo.js (מסונכרן 2×) — גידור NaN ב-LocalFrame (ecefToLocal/localToEcef/itmToFlat/height), גלישת tmInv/itmToWgs בערכי קיצון, וחלוקה באפס ב-ecefToLla
 *  2) physics/src/shadow.js (מסונכרן 2×) — נרמול אזימוט שלילי [0,360) ב-shadowFromSun, גידור h<0 ו-sunDir.y זעיר ב-shadowPolygon ו-projectToGround
 *  3) mods/npc/js/crowd.js — גידור headless ללא window/THREE, גידור meshes/skeleton/box.y ריקים ו-clip/duration חסר ב-C.bake()
 *  4) mods/procgen/js/procgen.js — גידור styleProbs מול rules חלקי, וגידור tile.rd/rules.rules/P חסרים ב-generateTile()
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + בדיקת רינדור ו-0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R71_RESULTS.json');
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

async function testGeo() {
  const geo = await import(pathToFileURL(path.join(ROOT, 'aviation', 'src', 'geo.js')).href);
  const lf = new geo.LocalFrame();
  const flat = lf.itmToFlat(NaN, Infinity);
  const hNan = lf.height(NaN, 0, 0);
  const e2l = lf.ecefToLocal(NaN, 0, 0);
  const l2e = lf.localToEcef(NaN, 0, 0);
  check('F319a_geo_localframe_nan_guard',
    Number.isFinite(flat.x) && Number.isFinite(flat.z) && Number.isFinite(hNan) && Number.isFinite(e2l.x) && Number.isFinite(l2e[0]),
    { flat, hNan, e2l, l2e });

  const huge = geo.itmToWgs(5e9, 0);
  check('F319b_geo_itmToWgs_overflow_guard', Number.isFinite(huge.lat) && Number.isFinite(huge.lon), { huge });

  const src = fs.readFileSync(path.join(ROOT, 'aviation', 'src', 'geo.js'), 'utf8');
  const nearCenter = geo.ecefToLla(1e-5, 0, 1e-5);
  check('F319c_geo_ecefToLla_divzero_guard',
    Number.isFinite(nearCenter.lat) && Number.isFinite(nearCenter.h) && /Math\.abs\(N \+ h\)\s*>\s*1e-6/.test(src),
    { nearCenter });
}

async function testShadow() {
  const sh = await import(pathToFileURL(path.join(ROOT, 'physics', 'src', 'shadow.js')).href);
  const s = sh.shadowFromSun(10, { elevation: 30, azimuth: -200 });
  check('F320a_shadow_neg_azimuth_norm', s && s.azimuth >= 0 && s.azimuth < 360, { az: s && s.azimuth });

  const polyNeg = sh.shadowPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], -5, { x: 0.5, y: 0.5, z: 0.5 });
  const polyTiny = sh.shadowPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], 10, { x: 1, y: 1e-9, z: 0 });
  check('F320b_shadow_polygon_neg_h_and_tiny_y', polyNeg === null && polyTiny === null, { polyNeg, polyTiny });

  const pgTiny = sh.projectToGround({ x: 0, y: 10, z: 0 }, { x: 1, y: 1e-9, z: 0 }, 0);
  check('F320c_shadow_projectToGround_tiny_y', pgTiny === null, { pgTiny });
}

function testCrowd() {
  const src = fs.readFileSync(path.join(WORLD, 'mods', 'npc', 'js', 'crowd.js'), 'utf8');
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array }), { filename: 'crowd.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F321a_crowd_headless_load', headlessOk, { err });

  const bakeBlk = src.slice(src.indexOf('C.bake = function'), src.indexOf('C.create =') > 0 ? src.indexOf('C.create =') : src.length);
  const meshGuard = /!meshes\.length\s*\|\|\s*!meshes\[0\]\.skeleton/.test(bakeBlk) && /span\s*>\s*1e-6/.test(bakeBlk);
  check('F321b_crowd_bake_empty_mesh_and_span_guard', meshGuard, { meshGuard });

  const clipGuard = /if\s*\(\s*!c\s*\|\|\s*!\(c\.duration\s*>\s*0\)\s*\)/.test(bakeBlk);
  check('F321c_crowd_bake_missing_clip_guard', clipGuard, { clipGuard });
}

function testProcgen() {
  const pg = require(path.join(WORLD, 'mods', 'procgen', 'js', 'procgen.js'));
  let nullRdOk = false, err1 = null;
  try {
    const r = pg.generateTile({ k: '0_0', o: [0, 0], rd: [null, { n: 'bad' }] }, { params: { a: { lamp_spacing_m: { v: 20 }, lamp_side: { v: 'both' }, lamp_kind: 'lamp_led_white', lamp_h_m: { v: 8 }, tree_spacing_m: { v: 12 }, fence_setback_m: { v: 3 } } }, classes: {} });
    nullRdOk = r && typeof r.total === 'number';
  } catch (e) { err1 = String(e && e.message || e); }
  check('F322a_procgen_bad_roads_guard', nullRdOk, { err1 });

  let partialRulesOk = false, err2 = null;
  try {
    const r = pg.generateTile(
      { k: '0_0', o: [0, 0], rd: [{ n: 'רחוב', c: 2, r: [0, 0, 200, 0] }] },
      { params: { s1: { lamp_spacing_m: { v: 20 }, lamp_side: { v: 'both' }, lamp_kind: 'lamp_led_white', lamp_h_m: { v: 8 }, tree_spacing_m: { v: 12 }, fence_setback_m: { v: 3 } } }, classes: {} }
    );
    partialRulesOk = r && typeof r.total === 'number';
  } catch (e) { err2 = String(e && e.message || e); }
  check('F322b_procgen_partial_rules_guard', partialRulesOk, { err2 });

  const src = fs.readFileSync(path.join(WORLD, 'mods', 'procgen', 'js', 'procgen.js'), 'utf8');
  const rulesArrGuard = /Array\.isArray\(rules\.rules\)/.test(src) && /if\s*\(\s*!P\s*\)\s*return/.test(src);
  check('F322c_procgen_rules_array_and_P_guard', rulesArrGuard, { rulesArrGuard });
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
        crowdOk: !!window.NPCCrowd,
        procgenOk: !!window.ESH_PROCGEN,
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh71_world_after.jpg' : 'dh71_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0;
  check('LIVE_BROWSER_R71', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  await testGeo();
  await testShadow();
  testCrowd();
  testProcgen();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 71,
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
  console.log(`R71 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
