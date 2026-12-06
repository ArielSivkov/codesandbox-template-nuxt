/* deep_hunt_r114.js — סבב 114 (F491-F494)
 * מטרות:
 *   F491: twin/physics/src/sun.js (sync-copies) — israelOffsetRule Symbol/NaN/range guard, formatLocal out-of-range Date guard, throwing date.getTime() isolation & huge lon normalization
 *   F492: twin/aviation/src/sun.js (sync-copies) — throwing date.getTime() isolation, out-of-range ms clamping, huge lon0=1e308 NaN prevention
 *   F493: twin/integration/world/mods/chess/engine.js (+ preview) — strict UMD + freeze LEVELS, think() throwing onInfo isolation + perft depth cap, Symbol-safe moveToUci/san/make/see
 *   F494: twin/integration/world/mods/chess/mentor.js (+ preview) — strict UMD + deep-freeze constants/WITTY, evalText/mateIn NaN & witty frozen-state guards, null engine guards in winningCaptures/mateInOne/features/pawnStruct
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD_DIR = path.join(ROOT, 'integration/world');
const SHOTS_DIR = path.join(__dirname, 'shots');
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R114_RESULTS.json');
const MODE = process.argv.includes('--before') ? 'before' : 'after';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

const results = { round: 114, mode: MODE, ts: new Date().toISOString(), checks: [], findings: [], errors: [] };
function check(id, pass, detail) {
  results.checks.push({ id, pass: !!pass, detail: String(detail || '') });
  if (!pass) results.findings.push({ id, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + id + '  ' + (detail || ''));
}

function loadScriptStrict(relPath, extra) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const keys = Object.keys(extra || {});
  const vals = keys.map(k => extra[k]);
  const fn = new Function(...keys, '"use strict";\n' + code);
  return fn.apply(undefined, vals);
}

async function run() {
  const qs = '?r114=' + Date.now();
  const PSUN = await import(pathToFileURL(path.join(ROOT, 'physics/src/sun.js')).href + qs);
  const ASUN = await import(pathToFileURL(path.join(ROOT, 'aviation/src/sun.js')).href + qs);

  // === F491: physics/src/sun.js ===
  {
    let aOk = false, aDet = '';
    try {
      const o1 = PSUN.israelOffsetRule(Symbol('t'));
      const o2 = PSUN.israelOffsetRule(1e20);
      const o3 = PSUN.israelOffsetRule(NaN);
      aOk = (o1 === 120 || o1 === 180) && (o2 === 120 || o2 === 180) && (o3 === 120 || o3 === 180);
      aDet = aOk ? 'israelOffsetRule Symbol/NaN/1e20 safe' : JSON.stringify({ o1, o2, o3 });
    } catch (e) { aDet = 'israelOffsetRule threw: ' + e.message; }
    check('F491a_phys_sun_israel_offset_safe', aOk, aDet);

    let bOk = false, bDet = '';
    try {
      const s = PSUN.formatLocal(1e20);
      bOk = typeof s === 'string' && /^\d\d:\d\d:\d\d$/.test(s);
      bDet = bOk ? 'formatLocal(1e20)=' + s : 'bad formatLocal: ' + s;
    } catch (e) { bDet = 'formatLocal threw: ' + e.message; }
    check('F491b_phys_sun_formatlocal_range', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const badDate = { getTime() { throw new Error('getTime boom'); } };
      const jd = PSUN.julianDay(badDate);
      const sp = PSUN.sunPosition(badDate, 31.8, 1e308);
      const tz = PSUN.tzOffsetMinutes(badDate);
      cOk = Number.isFinite(jd) && Number.isFinite(sp.elevation) && Number.isFinite(sp.azimuth) && Number.isFinite(tz);
      cDet = cOk ? 'throwing getTime & huge lon safe' : JSON.stringify({ jd, sp, tz });
    } catch (e) { cDet = 'throwing getTime/huge lon threw: ' + e.message; }
    check('F491c_phys_sun_gettime_hugelon', cOk, cDet);
  }

  // === F492: aviation/src/sun.js ===
  {
    let aOk = false, aDet = '';
    try {
      const r = ASUN.sunLocal({ getTime() { throw new Error('boom'); } }, null);
      aOk = r && r.dir && Number.isFinite(r.dir.x) && Number.isFinite(r.elevation);
      aDet = aOk ? 'sunLocal throwing getTime isolated' : 'bad result';
    } catch (e) { aDet = 'sunLocal threw: ' + e.message; }
    check('F492a_av_sun_throwing_gettime', aOk, aDet);

    let bOk = false, bDet = '';
    try {
      const r = ASUN.sunLocal(1e308, { lat0: 31.8, lon0: 34.65 });
      const aLen = r && r.dir ? Math.hypot(r.dir.x, r.dir.y, r.dir.z) : 0;
      bOk = r && Number.isFinite(r.elevation) && Math.abs(aLen - 1) < 1e-6 && r.subsolar && Number.isFinite(r.subsolar.lon) && Number.isFinite(r.subsolar.lat) && Math.abs(r.subsolar.lat) <= 25;
      bDet = bOk ? 'sunLocal(1e308) clamped to valid epoch' : JSON.stringify(r);
    } catch (e) { bDet = 'sunLocal(1e20) threw: ' + e.message; }
    check('F492b_av_sun_ms_range_clamp', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const r = ASUN.sunLocal(Date.UTC(2026, 5, 21, 9), { lat0: 31.8, lon0: 1e308, gamma: 1e308 });
      cOk = r && r.dir && Number.isFinite(r.dir.x) && Number.isFinite(r.dir.y) && Number.isFinite(r.dir.z) && Number.isFinite(r.elevation) && Number.isFinite(r.azimuth);
      cDet = cOk ? 'sunLocal huge lon0/gamma finite' : JSON.stringify(r);
    } catch (e) { cDet = 'sunLocal huge lon0 threw: ' + e.message; }
    check('F492c_av_sun_huge_lon_gamma', cOk, cDet);
  }

  // === F493: integration/world/mods/chess/engine.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('integration/world/mods/chess/engine.js', { window: undefined, self: undefined, module: undefined });
      const CH = require(path.join(ROOT, 'integration/world/mods/chess/engine.js'));
      aOk = Object.isFrozen(CH.LEVELS) && Object.isFrozen(CH.LEVELS[0]);
      aDet = aOk ? 'strict UMD + frozen LEVELS ok' : 'mutable LEVELS';
    } catch (e) { aDet = 'strict UMD threw: ' + e.message; }
    check('F493a_chess_engine_umd_frozen', aOk, aDet);

    const CH = require(path.join(ROOT, 'integration/world/mods/chess/engine.js'));
    let bOk = false, bDet = '';
    try {
      const E = CH.ENGINE({ ttBits: 10 });
      const r = E.think({ maxDepth: 2, time: 300, onInfo() { throw new Error('onInfo boom'); } });
      const pBig = E.perft(200);
      bOk = r && r.move > 0 && pBig === 0;
      bDet = bOk ? 'throwing onInfo isolated & perft(200) capped to 0' : JSON.stringify({ move: r && r.move, pBig });
    } catch (e) { bDet = 'think/perft threw: ' + e.message; }
    check('F493b_chess_engine_oninfo_perft_cap', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const E = CH.ENGINE({ ttBits: 10 });
      const u = E.moveToUci(Symbol('m'));
      const s = E.san(Symbol('m'));
      const mk = E.make(Symbol('m'));
      const se = E.see(Symbol('m'));
      cOk = u === '' && s === '' && mk === false && se === 0;
      cDet = cOk ? 'Symbol-safe moveToUci/san/make/see ok' : JSON.stringify({ u, s, mk, se });
    } catch (e) { cDet = 'engine Symbol threw: ' + e.message; }
    check('F493c_chess_engine_symbol_safe', cOk, cDet);
  }

  // === F494: integration/world/mods/chess/mentor.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('integration/world/mods/chess/mentor.js', { window: undefined, self: undefined, module: undefined });
      const MN = require(path.join(ROOT, 'integration/world/mods/chess/mentor.js'));
      aOk = Object.isFrozen(MN.THRESHOLDS) && Object.isFrozen(MN.CATS) && Object.isFrozen(MN.CATS.best)
        && Object.isFrozen(MN.ORDER) && Object.isFrozen(MN.PIECE) && Object.isFrozen(MN.PRINCIPLES)
        && Object.isFrozen(MN.WITTY) && Object.isFrozen(MN.WITTY.best);
      aDet = aOk ? 'strict UMD + frozen mentor tables ok' : 'mutable mentor tables';
    } catch (e) { aDet = 'mentor strict UMD threw: ' + e.message; }
    check('F494a_chess_mentor_umd_frozen', aOk, aDet);

    const MN = require(path.join(ROOT, 'integration/world/mods/chess/mentor.js'));
    let bOk = false, bDet = '';
    try {
      const et = MN.evalText(NaN, 0);
      const mi = MN.mateIn(NaN);
      const wt = MN.witty({ cat: 'blunder', principle: 'hanging' }, Object.freeze({ n: 1 }));
      bOk = typeof et === 'string' && !et.includes('NaN') && Number.isFinite(mi) && typeof wt === 'string';
      bDet = bOk ? 'evalText/mateIn NaN & frozen witty state safe' : JSON.stringify({ et, mi, wt });
    } catch (e) { bDet = 'mentor evalText/mateIn/witty threw: ' + e.message; }
    check('F494b_chess_mentor_nan_frozen_state', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const wc = MN.winningCaptures(null, null, 0);
      const m1 = MN.mateInOne(null, null, 0);
      const ft = MN.features(null, null, 'e2e4');
      const ps = MN.pawnStruct(null, null, 0);
      cOk = Array.isArray(wc) && wc.length === 0 && m1 === '' && ft === null && ps && Array.isArray(ps.doubled) && Array.isArray(ps.isolated);
      cDet = cOk ? 'null engine guards in winningCaptures/mateInOne/features/pawnStruct ok' : 'unexpected return';
    } catch (e) { cDet = 'mentor null engine threw: ' + e.message; }
    check('F494c_chess_mentor_null_engine', cOk, cDet);
  }

  // === LIVE_world_clean (--after only) ===
  if (MODE === 'after') {
    const { chromium } = findPW();
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.bin': 'application/octet-stream' };
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(WORLD_DIR, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
      if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const errs = [];
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));
      page.on('console', m => {
        if (m.type() === 'error') {
          const t = m.text();
          if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push('console: ' + t);
        }
      });
      await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button')];
        const b = btns.find(x => (x.textContent || '').includes('הדמות'));
        if (b) b.click();
      });
      await page.waitForTimeout(3000);
      fs.mkdirSync(SHOTS_DIR, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS_DIR, 'dh114_world_after.jpg'), type: 'jpeg', quality: 82 });
      const liveOk = await page.evaluate(() => ({
        faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0,
        ok: true
      }));
      check('LIVE_world_clean', errs.length === 0 && liveOk.faults === 0, JSON.stringify({ errs, liveOk }));
    } finally {
      await browser.close();
      server.close();
    }
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  const passed = results.checks.filter(c => c.pass).length;
  console.log(`\nSUMMARY R114 [${MODE}]: ${passed}/${results.checks.length} PASS, ${results.findings.length} findings`);
  process.exit(results.findings.length === 0 ? 0 : 1);
}

run().catch(e => { console.error(e); process.exit(2); });
