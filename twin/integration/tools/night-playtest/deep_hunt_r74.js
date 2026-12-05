#!/usr/bin/env node
/* ציד עומק סבב 74 — deep_hunt_r74.js
 * מטרות (F331–F334):
 *  1) maritime/src/beach.js (מסונכרן 3×) — גידור exclude/features לא-מערך ותקרות OOM (maxTowers/umbrellas/swimmers), גידור groundH/seaHeight typeof+NaN, ו-dispose אידמפוטנטי
 *  2) maritime/src/port.js (מסונכרן 3×) — גידור רשומות null ב-features ו-coastAlong לא תקין, גידור solid(NaN)/groundH/סגמנט ענק, ו-dispose אידמפוטנטי + typeof seaHeight
 *  3) mods/chess/lessons.js — גידור מנוע חלקי (typeof setFen/uciToMove/make/unmake/status), שחזור E.unmake() בתוך finally מול זריקת שגיאה, וגידור E.think() מחזיר null/NaN
 *  4) buildings/src/typology.js (מסונכרן) — גידור lodFor(prev=5/NaN), תקרת OOM ב-roofKit (area=1e12/floors=1e6), וגידור גלישת 32-ביט ב-pack(code=-1, floors=1e12) + footprintDims(1e200)
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + בדיקת רינדור ו-0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R74_RESULTS.json');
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

async function testBeach() {
  const src = fs.readFileSync(path.join(ROOT, 'maritime', 'src', 'beach.js'), 'utf8');
  const arrAndCaps = /Array\.isArray\(opts\.exclude\)|Array\.isArray\(exclude\)/.test(src) &&
    /Array\.isArray\(opts\.features\)|Array\.isArray\(features\)/.test(src) &&
    /Math\.min\(\s*200/.test(src);
  check('F331a_beach_array_and_oom_caps', arrAndCaps, { arrAndCaps });

  const ghAndSea = /typeof\s+groundH\s*===\s*'function'/.test(src) &&
    /typeof\s+seaHeight\s*===\s*'function'/.test(src) &&
    /const\s+gH\s*=\s*\(x,\s*z\)\s*=>[\s\S]{0,140}Number\.isFinite/.test(src);
  check('F331b_beach_groundH_seaHeight_nan_typeof', ghAndSea, { ghAndSea });

  const dispBlk = src.slice(src.indexOf('function dispose()'));
  const dispOk = /disposed/.test(dispBlk) && /typeof\s+group\.parent\.remove\s*===\s*'function'/.test(dispBlk);
  check('F331c_beach_dispose_idempotent', dispOk, { dispOk });
}

async function testPort() {
  const src = fs.readFileSync(path.join(ROOT, 'maritime', 'src', 'port.js'), 'utf8');
  const byKindAndCoast = /features\.filter\(\s*f\s*=>\s*f\s*&&\s*f\.kind\s*===\s*k\s*\)/.test(src) &&
    /Array\.isArray\(rawCoastAlong\)/.test(src);
  check('F332a_port_null_feature_and_coastAlong_guard', byKindAndCoast, { byKindAndCoast });

  const solidBlk = src.slice(src.indexOf('function solid(x, z)'), src.indexOf('function update(t)'));
  const solidAndGh = /!Number\.isFinite\(x\)\s*\|\|\s*!Number\.isFinite\(z\)/.test(solidBlk) &&
    /typeof\s+groundH\s*===\s*'function'/.test(src) &&
    /const\s+gH\s*=\s*\(x,\s*z\)\s*=>[\s\S]{0,140}Number\.isFinite/.test(src);
  check('F332b_port_solid_nan_and_groundH_guard', solidAndGh, { solidAndGh });

  const updAndDisp = src.slice(src.indexOf('function update(t)'));
  const ok3 = /typeof\s+seaHeight\s*===\s*'function'/.test(updAndDisp) && /disposed/.test(updAndDisp);
  check('F332c_port_seaHeight_typeof_and_dispose_idempotent', ok3, { ok3 });
}

function testChessLessons() {
  const lessons = require(path.join(WORLD, 'mods', 'chess', 'lessons.js'));

  // F333a: partial engine object must not throw
  let partialOk = false, err1 = null;
  try {
    const r = lessons.check({}, lessons.PATH[0].ex[0], 'h1h8', false);
    partialOk = r && r.ok === false && r.legal === false;
  } catch (e) { err1 = String(e && e.message || e); }
  check('F333a_chess_lessons_partial_engine_guard', partialOk, { err1 });

  // F333b: if E.status() or E.think() throws after E.make(), E.unmake() MUST still run in finally
  let unmade = false, caught = false;
  try {
    lessons.check({
      setFen() {},
      uciToMove() { return { from: 0, to: 1 }; },
      make() {},
      unmake() { unmade = true; },
      status() { throw new Error('boom'); },
      think() { return { score: 0 }; },
    }, lessons.PATH[0].ex[0], 'h1h8', false);
  } catch (_) { caught = true; }
  check('F333b_chess_lessons_unmake_finally_guard', unmade && caught, { unmade, caught });

  // F333c: E.think() returning null / non-finite score must not throw
  let thinkNullOk = false, err3 = null;
  try {
    const r = lessons.check({
      setFen() {},
      uciToMove() { return { from: 0, to: 1 }; },
      make() {},
      unmake() {},
      status() { return 'play'; },
      think() { return null; },
    }, lessons.PATH[2].ex[2], 'h1h2', true);
    thinkNullOk = r && r.ok === false && r.legal === true;
  } catch (e) { err3 = String(e && e.message || e); }
  check('F333c_chess_lessons_think_null_guard', thinkNullOk, { err3 });
}

function testTypology() {
  const ty = require(path.join(ROOT, 'buildings', 'src', 'typology.js'));

  // F334a: lodFor with invalid prev (5, NaN, -1) must return valid 0|1|2
  const l1 = ty.lodFor(500, 5);
  const l2 = ty.lodFor(500, NaN);
  check('F334a_typology_lodFor_invalid_prev_guard', (l1 === 0 || l1 === 1 || l1 === 2) && (l2 === 0 || l2 === 1 || l2 === 2), { l1, l2 });

  // F334b: roofKit with huge area=1e12 / floors=1e6 stays bounded (no OOM)
  const rk = ty.roofKit(ty.T.TOWER, 1e6, 1e12, 5000, 42);
  check('F334b_typology_roofKit_oom_cap',
    Number.isFinite(rk.solar) && rk.solar <= 500 && rk.tank <= 200 && rk.ac <= 500 && rk.stair <= 50,
    { rk });

  // F334c: pack(code=-1, floors=1e12) no 32-bit wrap & footprintDims(1e200) finite
  const pk = ty.pack(-1, 1e12, { pil: 1, shop: 0, mat: 9 });
  const up = ty.unpack(pk);
  const fd = ty.footprintDims([[0, 0, 1e200, 1e200]]);
  check('F334c_typology_pack_32bit_and_footprintDims_overflow',
    up.code === 0 && up.floors === 63 && Number.isFinite(fd.len) && Number.isFinite(fd.wid),
    { up, fd });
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
        mode: Y.mode ? Y.mode() : null,
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh74_world_after.jpg' : 'dh74_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0;
  check('LIVE_BROWSER_R74', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  await testBeach();
  await testPort();
  testChessLessons();
  testTypology();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 74,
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
  console.log(`R74 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
