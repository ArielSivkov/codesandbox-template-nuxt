/* deep_hunt_r115.js — סבב 115 (F495-F498)
 * מטרות:
 *   F495: twin/integration/world/mods/chess/lessons.js — strict UMD + deep-freeze PATH/TEACHING, guard !E.make(m) before finally unmake, reject blank whitespace ex.fen
 *   F496: twin/integration/world/mods/chess/ui.js — headless load guard (no window crash), missing NS.ENGINE/Mentor/Lessons guard returning null, Symbol-safe clampLevel + throwing store isolation + headless open() guard
 *   F497: twin/integration/world/js/gpslock.js — strict UMD + freeze core constants, frozen state guard in push(), out-of-range lat/lon guard in dist()
 *   F498: twin/integration/world/js/mapi-bridge.js (×2 preview) — strict UMD + freeze api, frozen world/coords guard in plugin init/dispose, clamp coarseDemMeters [-12000, 12000]
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD_DIR = path.join(ROOT, 'integration/world');
const SHOTS_DIR = path.join(__dirname, 'shots');
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R115_RESULTS.json');
const MODE = process.argv.includes('--before') ? 'before' : 'after';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

const results = { round: 115, mode: MODE, ts: new Date().toISOString(), checks: [], findings: [], errors: [] };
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
  // === F495: chess/lessons.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('integration/world/mods/chess/lessons.js', { window: undefined, self: undefined, module: undefined });
      const LS = require(path.join(ROOT, 'integration/world/mods/chess/lessons.js'));
      aOk = Object.isFrozen(LS.PATH) && Object.isFrozen(LS.PATH[0]) && Object.isFrozen(LS.PATH[0].ex[0].solutions)
        && Object.isFrozen(LS.TEACHING) && Object.isFrozen(LS.TEACHING.sections[0].items);
      aDet = aOk ? 'strict UMD + deep-frozen PATH/TEACHING ok' : 'mutable PATH/TEACHING';
    } catch (e) { aDet = 'lessons strict UMD threw: ' + e.message; }
    check('F495a_chess_lessons_umd_frozen', aOk, aDet);

    const LS = require(path.join(ROOT, 'integration/world/mods/chess/lessons.js'));
    let bOk = false, bDet = '';
    try {
      let unmade = 0;
      const fakeE = { setFen() {}, uciToMove: () => 123, make: () => false, unmake: () => { unmade++; }, status: () => 'play' };
      const r = LS.check(fakeE, { type: 'mate', n: 1, fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', solutions: ['h1h8'] }, 'h1h8');
      bOk = r && r.ok === false && r.legal === false && unmade === 0;
      bDet = bOk ? 'make()===false skips unmake()' : 'unmade=' + unmade + ' r=' + JSON.stringify(r);
    } catch (e) { bDet = 'make()===false threw: ' + e.message; }
    check('F495b_chess_lessons_make_false_no_unmake', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const CH = require(path.join(ROOT, 'integration/world/mods/chess/engine.js'));
      const E = CH.ENGINE({ ttBits: 10 });
      const r = LS.check(E, { type: 'sound', fen: '   ', solutions: ['e2e4'] }, 'e2e4');
      cOk = r && r.ok === false && r.legal === false;
      cDet = cOk ? 'blank whitespace fen rejected' : 'accepted blank fen: ' + JSON.stringify(r);
    } catch (e) { cDet = 'blank fen threw: ' + e.message; }
    check('F495c_chess_lessons_blank_fen_reject', cOk, cDet);
  }

  // === F496: chess/ui.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('integration/world/mods/chess/ui.js', { window: undefined, self: undefined, document: undefined });
      aOk = true; aDet = 'headless ui.js load ok';
    } catch (e) { aDet = 'headless ui.js threw: ' + e.message; }
    check('F496a_chess_ui_headless_load', aOk, aDet);

    let bOk = false, bDet = '';
    try {
      const win = {};
      loadScriptStrict('integration/world/mods/chess/ui.js', { window: win, self: win, document: undefined });
      const ui = win.ESH27Chess.UI.create({});
      bOk = ui === null;
      bDet = bOk ? 'create() without deps returns null' : 'ui=' + ui;
    } catch (e) { bDet = 'create() without deps threw: ' + e.message; }
    check('F496b_chess_ui_missing_deps_null', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const CH = require(path.join(ROOT, 'integration/world/mods/chess/engine.js'));
      const MN = require(path.join(ROOT, 'integration/world/mods/chess/mentor.js'));
      const LS = require(path.join(ROOT, 'integration/world/mods/chess/lessons.js'));
      const win = { ESH27Chess: { ENGINE: CH.ENGINE, WORKER_MAIN: CH.WORKER_MAIN, LEVELS: CH.LEVELS, Mentor: MN, Lessons: LS } };
      loadScriptStrict('integration/world/mods/chess/ui.js', { window: win, self: win, document: undefined });
      const ui = win.ESH27Chess.UI.create({
        store: { get() { throw new Error('store get boom'); }, set() { throw new Error('store set boom'); } }
      });
      ui.newGame(Symbol('lv'), 0);
      ui.open(); // headless document undefined must not crash
      ui.destroy();
      cOk = ui.state.level === 1;
      cDet = cOk ? 'Symbol level, throwing store & headless open() safe' : 'level=' + ui.state.level;
    } catch (e) { cDet = 'ui runtime threw: ' + e.message; }
    check('F496c_chess_ui_symbol_store_headless', cOk, cDet);
  }

  // === F497: js/gpslock.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('integration/world/js/gpslock.js', { window: undefined, globalThis: undefined, module: undefined });
      const GPS = require(path.join(ROOT, 'integration/world/js/gpslock.js'));
      aOk = Object.isFrozen(GPS);
      aDet = aOk ? 'strict UMD + frozen GPSLock ok' : 'mutable GPSLock';
    } catch (e) { aDet = 'gpslock strict UMD threw: ' + e.message; }
    check('F497a_gpslock_umd_frozen', aOk, aDet);

    const GPS = require(path.join(ROOT, 'integration/world/js/gpslock.js'));
    let bOk = false, bDet = '';
    try {
      const frozenSt = Object.freeze({ t0: 0, tFirst: null, fixes: Object.freeze([]) });
      const r = GPS.push(frozenSt, { lat: 31.8, lon: 34.65, acc: 5, t: 10 });
      bOk = r === false;
      bDet = bOk ? 'push(frozenSt) returned false cleanly' : 'r=' + r;
    } catch (e) { bDet = 'push(frozenSt) threw: ' + e.message; }
    check('F497b_gpslock_frozen_state', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const d = GPS.dist({ lat: 31.8, lon: 1e308 }, { lat: 31.8, lon: 0 });
      cOk = Number.isFinite(d) && d === 0;
      cDet = cOk ? 'out-of-range lat/lon in dist() rejected -> 0' : 'd=' + d;
    } catch (e) { cDet = 'dist() threw: ' + e.message; }
    check('F497c_gpslock_dist_range', cOk, cDet);
  }

  // === F498: js/mapi-bridge.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('integration/world/js/mapi-bridge.js', { globalThis: undefined, window: undefined, module: undefined });
      const MB = require(path.join(ROOT, 'integration/world/js/mapi-bridge.js'));
      aOk = Object.isFrozen(MB);
      aDet = aOk ? 'strict UMD + frozen ESHMapiBridge ok' : 'mutable ESHMapiBridge';
    } catch (e) { aDet = 'mapi-bridge strict UMD threw: ' + e.message; }
    check('F498a_mapi_umd_frozen', aOk, aDet);

    let bOk = false, bDet = '';
    try {
      let reg = null;
      const box = { YZW: { register: d => { reg = d; } } };
      loadScriptStrict('integration/world/js/mapi-bridge.js', { globalThis: box, window: box, module: undefined });
      const fw = Object.freeze({ coords: Object.freeze({}) });
      reg.init(fw);
      reg.dispose(fw);
      bOk = true; bDet = 'frozen world/coords init+dispose safe';
    } catch (e) { bDet = 'frozen world init/dispose threw: ' + e.message; }
    check('F498b_mapi_frozen_world_lifecycle', bOk, bDet);

    const MB = require(path.join(ROOT, 'integration/world/js/mapi-bridge.js'));
    const z1 = MB.fuseCoarseDemWithMapiPeaks(166617, 635832, 1e308);
    const z2 = MB.fuseCoarseDemWithMapiPeaks(100000, 500000, -1e308);
    const cOk = Number.isFinite(z1) && z1 <= 12000 && Number.isFinite(z2) && z2 >= -12000;
    check('F498c_mapi_dem_elevation_clamp', cOk, cOk ? 'coarseDem clamped to [-12000,12000]: z1=' + z1 + ' z2=' + z2 : JSON.stringify({ z1, z2 }));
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
      await page.screenshot({ path: path.join(SHOTS_DIR, 'dh115_world_after.jpg'), type: 'jpeg', quality: 82 });
      const liveOk = await page.evaluate(() => ({
        gpsFrozen: !!(window.GPSLock && Object.isFrozen(window.GPSLock)),
        mapiFrozen: !!(window.ESHMapiBridge && Object.isFrozen(window.ESHMapiBridge)),
        faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0
      }));
      check('LIVE_world_clean', errs.length === 0 && liveOk.faults === 0 && liveOk.gpsFrozen && liveOk.mapiFrozen, JSON.stringify({ errs, liveOk }));
    } finally {
      await browser.close();
      server.close();
    }
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  const passed = results.checks.filter(c => c.pass).length;
  console.log(`\nSUMMARY R115 [${MODE}]: ${passed}/${results.checks.length} PASS, ${results.findings.length} findings`);
  process.exit(results.findings.length === 0 ? 0 : 1);
}

run().catch(e => { console.error(e); process.exit(2); });
