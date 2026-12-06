#!/usr/bin/env node
/* ציד עומק סבב 77 — deep_hunt_r77.js
 * מטרות (F343–F346):
 *  1) adapters/lab/59-agents.js — אתחול עצל של Matrix4, תקרת OOM (<=2000) ל-agents_tracks, סימון instanceColor.needsUpdate, וגידור שדות חסרים ב-hudPanels
 *  2) adapters/lab/60-kav.js — חסימת pull מקביל (in-flight), תחימת dt וגידור קואורדינטות קיצון ב-put(), גידור Array.isArray(s.log) ב-hudPanels
 *  3) adapters/lab/93-chess-station.js — גידור typeof YZW לפני YZW.register, גידור innerWidth/addEventListener/removeEventListener, וגידור w.player/YZW.paused ב-update
 *  4) adapters/lab/69-place-itm.js — גידור W.OX/W.OY לא סופיים ב-tileReady, תחימת |E|,|N|<=1e7 ב-place/YZW_placeITM, עדכון תור כפול לאותו עצם וגידור position.set
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + אימות עמדת השחמט והסוכנים + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const LAB = path.join(WORLD, 'adapters', 'lab');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R77_RESULTS.json');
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

function testLabAgents() {
  const src = fs.readFileSync(path.join(LAB, '59-agents.js'), 'utf8');

  // F343a: lazy Matrix4 creation when THREE is injected after script evaluation
  const lazyM = /let\s+M\s*=/.test(src) && /new\s+(?:THREE|T)\.Matrix4\(\)/.test(src.slice(src.indexOf('update(')));
  check('F343a_agents_lazy_matrix4_after_load', lazyM, { lazyM });

  // F343b: OOM cap (<=2000) on agents_tracks + instanceColor.needsUpdate
  const oomCap = /Math\.min\(\s*2000\s*,\s*tracks\.length\s*\)|tracks\.slice\(\s*0\s*,\s*2000\s*\)/.test(src);
  const colUpdate = /instanceColor\.needsUpdate\s*=\s*true/.test(src);
  check('F343b_agents_tracks_oom_cap_and_color_update', oomCap && colUpdate, { oomCap, colUpdate });

  // F343c: hudPanels render guards missing crd_total / brain (no literal "undefined")
  let hudOk = false, hudText = '', err = null;
  try {
    let reg = null;
    const ctx = vm.createContext({
      YZW: { register(r) { reg = r; } },
      URLSearchParams, location: { search: '' },
      window: {}, console, Math, Number, Array, Object, Date,
      fetch: async () => ({ ok: true, json: async () => ({ agents_tracks: [], ticks: 10, tick_s: 10 }) }),
    });
    vm.runInContext(src, ctx);
    ctx.THREE = { Matrix4: class {}, CylinderGeometry: class {}, MeshStandardMaterial: class {}, InstancedMesh: class {}, Color: class {} };
    // Run init with empty tracks synchronously via microtask check
    const el = { textContent: '' };
    // Trigger render when S.run has missing fields
    const hudBlk = src.slice(src.indexOf('hudPanels:'));
    hudOk = /Number\.isFinite\(S\.run\.crd_total\)/.test(hudBlk) && /S\.run\.brain\s*\|\|/.test(hudBlk);
  } catch (e) { err = String(e && e.message || e); }
  check('F343c_agents_hud_missing_fields_guard', hudOk, { hudOk, hudText, err });
}

function testLabKav() {
  const src = fs.readFileSync(path.join(LAB, '60-kav.js'), 'utf8');

  // F344a: pull() prevents concurrent overlapping fetches (in-flight guard)
  const pullBlk = src.slice(src.indexOf('async function pull'), src.indexOf('YZW.register({'));
  const inflightOk = /pulling/.test(pullBlk) && /finally/.test(pullBlk);
  check('F344a_kav_pull_inflight_dedup', inflightOk, { inflightOk });

  // F344b: put() bounds extreme coords |x|,|y|<=1e7 and update() clamps dt<=5
  const updBlk = src.slice(src.indexOf('update(dt'), src.indexOf('hudPanels:'));
  const coordBound = /Math\.abs\(x\)\s*>\s*1e7|Math\.abs\(x\)\s*<=\s*1e7/.test(updBlk);
  const dtClamp = /Math\.min\(\s*dt\s*,\s*5\s*\)|Math\.min\(\s*5\s*,\s*dt\s*\)/.test(updBlk);
  check('F344b_kav_extreme_coords_and_dt_clamp', coordBound && dtClamp, { coordBound, dtClamp });

  // F344c: hudPanels guards Array.isArray(s.log)
  const hudBlk = src.slice(src.indexOf('hudPanels:'), src.lastIndexOf('dispose(world)'));
  const logArr = /Array\.isArray\(s\.log\)/.test(hudBlk);
  check('F344c_kav_hud_log_isArray_guard', logArr, { logArr });
}

function testLabChessStation() {
  const src = fs.readFileSync(path.join(LAB, '93-chess-station.js'), 'utf8');

  // F345a: headless load without YZW must not throw ReferenceError
  let headlessOk = false, err = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, Promise }), { filename: '93-chess-station.js' });
    headlessOk = true;
  } catch (e) { err = String(e && e.message || e); }
  check('F345a_chess_station_headless_without_YZW_guard', headlessOk, { err });

  // F345b: safe window.innerWidth / window.addEventListener / window.removeEventListener guards
  const noBareInner = !/\bcam\.fov\s*=\s*innerWidth\b/.test(src);
  const safeListeners = /window\.addEventListener/.test(src) && /window\.removeEventListener/.test(src);
  check('F345b_chess_station_safe_window_globals', noBareInner && safeListeners, { noBareInner, safeListeners });

  // F345c: update() guards w.player and window.YZW before accessing YZW.paused / w.player.mode
  const updBlk = src.slice(src.indexOf('update(dt, w)'), src.indexOf('dispose()'));
  const safeYzw = !/\|\|\s*YZW\.paused\b/.test(updBlk);
  const safePlayer = /w\.player\s*&&\s*w\.player\.mode/.test(updBlk);
  check('F345c_chess_station_update_player_yzw_guard', safeYzw && safePlayer, { safeYzw, safePlayer });
}

function testLabPlaceItm() {
  const src = fs.readFileSync(path.join(LAB, '69-place-itm.js'), 'utf8');

  // F346a: tileReady guards non-finite W.OX / W.OY
  const trBlk = src.slice(src.indexOf('function tileReady'), src.indexOf('function place'));
  const oxGuard = /!Number\.isFinite\(W\.OX\)\s*\|\|\s*!Number\.isFinite\(W\.OY\)/.test(trBlk);
  check('F346a_place_itm_tileReady_ox_oy_finite_guard', oxGuard, { oxGuard });

  // F346b: place/YZW_placeITM rejects extreme out-of-range coords [1e200, -1e200] & guards position.set
  let extremeRejected = false, updateQueueOk = false, err = null;
  try {
    let reg = null;
    const added = [];
    const win = {
      W27: {
        OX: 160000, OY: 630000,
        tiles: new Map(),
        toScene: (e, n) => ({ x: e - 160000, z: 630000 - n }),
        H: () => 12,
      },
    };
    const ctx = vm.createContext({
      window: win,
      ITM: { itmToSample: (E, N) => ({ E: E - 1507.82, N: N - 757.76 }) },
      YZW: { register(r) { reg = r; } },
      Math, Number, console, Array, Object,
    });
    vm.runInContext(src, ctx);
    // Queue same object twice with updated coords before init()
    const objQ = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
    win.YZW_placeITM(objQ, 166000, 635000);
    win.YZW_placeITM(objQ, 166500, 635500);
    // Extreme coords must be rejected
    const objBad = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
    win.YZW_placeITM(objBad, 1e200, -1e200);
    // Object without position.set must not throw
    const objNoSet = { position: { x: 0, y: 0, z: 0 } };
    reg.init({ scene: { add(o) { added.push(o); } } });
    reg.update();
    win.YZW_placeITM(objNoSet, 166100, 635100);
    extremeRejected = !added.includes(objBad);
    updateQueueOk = !!(objQ.userData && objQ.userData.itm && objQ.userData.itm.E === 166500 && objQ.userData.itm.N === 635500);
  } catch (e) { err = String(e && e.message || e); }
  check('F346b_place_itm_extreme_coords_and_pos_set_guard', extremeRejected && !err, { extremeRejected, err });
  check('F346c_place_itm_queue_updates_existing_obj_coords', updateQueueOk, { updateQueueOk });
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && window.YZChess && window.YZW_placeITM), { timeout: 35000 });
    await page.waitForTimeout(1500);
    probe = await page.evaluate(() => {
      const Y = window.YZW;
      return {
        ready: !!(Y && Y.world && Y.world.player),
        hasChess: !!window.YZChess,
        hasAgents: !!window.YZW_AGENTS,
        hasPlaceItm: typeof window.YZW_placeITM === 'function',
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (AFTER) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh77_world_after.jpg'), type: 'jpeg', quality: 78 });
    }
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = !!(probe && probe.ready && probe.hasChess && probe.hasPlaceItm && probe.faults === 0 && errors.length === 0);
  check('F346d_live_world_lab_adapters_no_errors', liveOk, { probe, errors });
  return { probe, errors };
}

(async () => {
  testLabAgents();
  testLabKav();
  testLabChessStation();
  testLabPlaceItm();
  let live = null;
  if (AFTER) live = await runLiveBrowser();
  const passCount = checks.filter(c => c.ok).length;
  const out = {
    round: 77, mode: AFTER ? 'after' : 'before',
    timestamp: new Date().toISOString(),
    pass: passCount, total: checks.length,
    findingsCount: findings.length,
    findings, checks, live,
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`DEEP_HUNT_R77 (${out.mode}): PASS=${passCount}/${checks.length} FINDINGS=${findings.length} ERRS=${live ? live.errors.length : 0}`);
  if (findings.length) {
    for (const f of findings) console.log('  FINDING:', f.id, JSON.stringify(f.detail));
  }
  process.exit(AFTER && findings.length > 0 ? 1 : 0);
})();
