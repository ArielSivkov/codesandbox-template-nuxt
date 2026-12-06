'use strict';
// Deep Hunt Round 96 (F419-F422):
// F419: twin/integration/world/adapters/02-security-and-unhang-fixes.js
// F420: twin/integration/world/adapters/05-mapi-itm-and-dem-bridge-v2.js
// F421: twin/integration/world/adapters/05-safety.js (+ preview mirror)
// F422: twin/integration/world/adapters/10-physics.js (+ preview mirror)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R96_RESULTS.json');
const AFTER = process.argv.includes('--after');

const checks = [];
const findings = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail: String(detail || '') });
  if (!ok) findings.push({ id: name, msg: name, detail: String(detail || '') });
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) { try { return require(p); } catch (e) {} }
  throw new Error('playwright not found');
}

function serveStatic(rootDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(rootDir, decodeURIComponent(u === '/' ? '/integration/world/index.html' : u));
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

function runStatic() {
  // === F419: 02-security-and-unhang-fixes.js ===
  const p02 = path.join(ROOT, 'integration', 'world', 'adapters', '02-security-and-unhang-fixes.js');
  const s02 = fs.readFileSync(p02, 'utf8');
  delete require.cache[require.resolve(p02)];
  const S02 = require(p02);

  // F419a: Symbol-safe numeric parsing in formatBuildingPopupSafe, computeToastOffsetTopPx, installLoadingWatchdog
  let f419a = false;
  try {
    const h = S02.formatBuildingPopupSafe({ f: Symbol('f'), id: Symbol('i'), fl: Symbol('fl'), fh: Symbol('fh') });
    const off = S02.computeToastOffsetTopPx(true, Symbol('h'));
    const wd = S02.installLoadingWatchdog(null, { timeoutMs: Symbol('t') });
    f419a = typeof h === 'string' && h.includes('<strong') && Number.isFinite(off) && wd.timeoutMs === 4500;
  } catch (e) { f419a = false; }
  check('F419a_sec02_symbol_safe_numeric_guards', f419a, '02-security handles Symbol inputs without TypeError in popup/toast/watchdog');

  // F419b: sanitizeRuntimeParams guards Symbol/throwing searchStr & getIsolatedAccountStorageKey guards non-string pathname
  let f419b = false;
  try {
    const r = S02.sanitizeRuntimeParams(Symbol('bad'), { hostname: 'world.esh27.com' });
    const k = S02.getIsolatedAccountStorageKey({ hostname: 'raw.githack.com', pathname: Symbol('p') });
    f419b = r && Array.isArray(r.blocked) && typeof k === 'string' && !k.includes('Symbol(');
  } catch (e) { f419b = false; }
  check('F419b_sec02_sanitize_and_storage_key_guards', f419b, '02-security guards Symbol searchStr and non-string pathname in storage key');

  // F419c: installLoadingWatchdog.clearSplash catches throwing doc.getElementById & ADAPTER_02.init catches throwing location
  let f419c = false;
  try {
    const wd = S02.installLoadingWatchdog({ getElementById() { throw new Error('dom boom'); } }, 2000);
    const st = wd.clearSplash('timeout');
    let reg = null;
    const ctx = {
      window: {
        YZW: { register: p => { reg = p; } },
        location: { get search() { throw new Error('loc boom'); } },
      },
      URL, URLSearchParams, Math, Number, Object, Array, String, console,
    };
    vm.runInNewContext(s02, ctx);
    reg.init();
    reg.dispose();
    f419c = st && st.cleared === true;
  } catch (e) { f419c = false; }
  check('F419c_sec02_watchdog_and_adapter_throw_guards', f419c, '02-security clearSplash and ADAPTER_02.init catch throwing DOM/location access');

  // === F420: 05-mapi-itm-and-dem-bridge-v2.js ===
  const p05m = path.join(ROOT, 'integration', 'world', 'adapters', '05-mapi-itm-and-dem-bridge-v2.js');
  const s05m = fs.readFileSync(p05m, 'utf8');
  delete require.cache[require.resolve(p05m)];
  const M05 = require(p05m);

  // F420a: SHORELINE_TIE_POINTS_ITM tuples and DTM_PROVENANCE.sources are deeply frozen
  let f420a = false;
  try {
    f420a = Object.isFrozen(M05.SHORELINE_TIE_POINTS_ITM) &&
      M05.SHORELINE_TIE_POINTS_ITM.every(pt => Object.isFrozen(pt)) &&
      Object.isFrozen(M05.DTM_PROVENANCE.sources);
  } catch (e) { f420a = false; }
  check('F420a_mapi05_deep_freeze_constants', f420a, '05-mapi-itm-and-dem-bridge-v2 deeply freezes shoreline tuples and provenance sources');

  // F420b: init() and dispose() tolerate frozen world object without throwing
  let f420b = false;
  try {
    const fw = Object.freeze({ existing: 1 });
    M05.ADAPTER_SPEC.init(fw);
    M05.ADAPTER_SPEC.dispose(fw);
    f420b = true;
  } catch (e) { f420b = false; }
  check('F420b_mapi05_frozen_world_guard', f420b, '05-mapi-itm-and-dem-bridge-v2 init/dispose tolerate frozen world objects');

  // F420c: dispose() preserves prior getOsmShorelineEastItm/dtmProvenance & exposes update()
  let f420c = false;
  try {
    const prevShore = () => 123;
    const prevProv = { custom: true };
    const w = { getOsmShorelineEastItm: prevShore, dtmProvenance: prevProv };
    M05.ADAPTER_SPEC.init(w);
    M05.ADAPTER_SPEC.dispose(w);
    f420c = w.getOsmShorelineEastItm === prevShore && w.dtmProvenance === prevProv && typeof M05.ADAPTER_SPEC.update === 'function';
  } catch (e) { f420c = false; }
  check('F420c_mapi05_restore_prior_fields_and_update', f420c, '05-mapi-itm-and-dem-bridge-v2 restores prior shoreline/provenance and exposes update()');

  // === F421: 05-safety.js ===
  const p05s = path.join(ROOT, 'integration', 'world', 'adapters', '05-safety.js');
  const s05s = fs.readFileSync(p05s, 'utf8');

  // F421a: init() catches throwing toITM/toScene during migration & guards YZW.notice
  let f421a = false;
  try {
    let reg = null, onlineCb = null;
    const ctx = {
      YZW: { register: p => { reg = p; } }, // no notice fn!
      addEventListener: (ev, fn) => { if (ev === 'online') onlineCb = fn; },
      removeEventListener: () => {},
      console, Math, Number, Object, Array, Map, Set,
    };
    vm.runInNewContext(s05s, ctx);
    const tiles = new Map([['t1', { failed: true }]]);
    const mine = new Map([['m1', { cx: 10, cz: 20 }]]);
    reg.init({
      G27: { S: {}, mine },
      data: { tiles, W: { toITM: () => { throw new Error('itm boom'); }, toScene: () => { throw new Error('sc boom'); } } },
    }, { on() {} });
    if (onlineCb) onlineCb(); // must not throw when YZW.notice is missing
    reg.dispose();
    f421a = typeof onlineCb === 'function' && tiles.size === 0;
  } catch (e) { f421a = false; }
  check('F421a_safety05_migration_throw_and_notice_guard', f421a, '05-safety catches throwing toITM/toScene and guards missing YZW.notice');

  // F421b: tile listener uses generation token so stale post-dispose callbacks do not mutate world
  let f421b = false;
  try {
    let reg = null, tileCb = null;
    const ctx = { YZW: { register: p => { reg = p; } }, console, Math, Number, Object, Array };
    vm.runInNewContext(s05s, ctx);
    const S = { p: { x: 0, y: -5, z: 0 }, vy: -2 };
    const stats = { lifted: 0 };
    reg.init({ G27: { S }, stats, data: { H: () => 10, floorAt: () => 10 } }, { on: (ev, fn) => { if (ev === 'tile') tileCb = fn; } });
    reg.dispose();
    tileCb({ kind: 'add', tile: { blds: [] } });
    f421b = S.p.y === -5 && stats.lifted === 0;
  } catch (e) { f421b = false; }
  check('F421b_safety05_stale_tile_gen_guard', f421b, '05-safety tile listener ignores stale events after dispose() via generation token');

  // F421c: update() guards camera.position without .set() & preview mirror stays byte-identical
  let f421c = false;
  try {
    let reg = null;
    const ctx = { YZW: { register: p => { reg = p; } }, console, Math, Number, Object, Array };
    vm.runInNewContext(s05s, ctx);
    const w = { G27: { S: { p: { x: 1, y: 2, z: 3 } } }, camera: { position: { x: NaN, y: 0, z: 0 }, quaternion: {} } };
    reg.update(0.016, w);
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '05-safety.js'), 'utf8');
    f421c = s05s === pPrev;
  } catch (e) { f421c = false; }
  check('F421c_safety05_camera_set_guard_and_preview_sync', f421c, '05-safety guards camera.position without .set() and stays synced with preview');

  // === F422: 10-physics.js ===
  const p10 = path.join(ROOT, 'integration', 'world', 'adapters', '10-physics.js');
  const s10 = fs.readFileSync(p10, 'utf8');

  // F422a: guards YZW without register fn & missing YZW.setTime / PH.itmConvergence
  let f422a = false;
  try {
    vm.runInNewContext(s10, { YZW: {}, console, Math, Number, Object, Array, Date });
    let reg = null;
    const ctx = {
      YZW: { register: p => { reg = p; } }, // no setTime!
      window: { ESH27Physics: { sunPosition: () => ({ elevation: 30, azimuth: 180 }), sunVector: () => ({}), sunTimes: () => ({}) } },
      console, Math, Number, Object, Array, Date,
    };
    vm.runInNewContext(s10, ctx);
    reg.init({ providers: {}, clock: { date: new Date() }, sun: {} });
    reg.dispose();
    f422a = true;
  } catch (e) { f422a = false; }
  check('F422a_physics10_register_and_optional_api_guards', f422a, '10-physics guards missing YZW.register, YZW.setTime, and PH.itmConvergence');

  // F422b: init() guards missing SIM.sunPosition & enter() guards missing W.H/W.floorAt/G.S.cam/YZW.notice
  let f422b = false;
  try {
    let reg = null;
    const ctx = {
      YZW: { register: p => { reg = p; } },
      window: {
        ESH27Physics: {
          itmConvergence: () => 0,
          sunPosition: () => ({ elevation: 30, azimuth: 180 }),
          createDrone: () => ({ s: { p: { x: 0, y: 1, z: 0 }, v: { x: 0, y: 0, z: 0 } } }),
          createWind: () => ({}),
          createStepper: () => ({ advance: () => 0, pose: () => ({ p: { x: 0, y: 1, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }) }),
        },
      },
      console, Math, Number, Object, Array, Date,
    };
    vm.runInNewContext(s10, ctx);
    const w = { providers: {}, sun: {}, G27: { SIM: {}, S: {} }, data: {}, player: {} };
    reg.init(w);
    reg.modes[0].enter(w, 'walk', { x: 0, y: 0, z: 0 });
    reg.modes[0].exit(w);
    reg.dispose(w);
    f422b = true;
  } catch (e) { f422b = false; }
  check('F422b_physics10_sim_and_enter_missing_hooks_guard', f422b, '10-physics guards missing SIM.sunPosition and missing W.H/floorAt/S.cam/YZW.notice in enter()');

  // F422c: drone update() tolerates missing THREE / sky.material.uniforms.sun & preview synced
  let f422c = false;
  try {
    let reg = null;
    const ctx = {
      YZW: { register: p => { reg = p; } },
      window: {
        ESH27Physics: {
          itmConvergence: () => 0,
          createDrone: () => ({ s: { p: { x: 0, y: 1, z: 0 }, v: { x: 0, y: 0, z: 0 }, collided: 0, landed: true }, heading: () => 0, soc: () => 0.9 }),
          createWind: () => ({}),
          createStepper: () => ({ advance: () => 0, pose: () => ({ p: { x: 0, y: 1, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }) }),
        },
      },
      console, Math, Number, Object, Array, Date,
    };
    vm.runInNewContext(s10, ctx);
    const w = { providers: {}, G27: { S: { cam: { yaw: 0, pitch: 0.3 } } }, data: { H: () => 0, floorAt: () => 0 }, player: {}, sky: {}, sunLight: {} };
    reg.init(w);
    reg.modes[0].enter(w, 'walk', { x: 0, y: 0, z: 0 });
    const out = reg.modes[0].update(0.016, w, {});
    reg.dispose(w);
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '10-physics.js'), 'utf8');
    f422c = !!(out && Number.isFinite(out.x) && s10 === pPrev);
  } catch (e) { f422c = false; }
  check('F422c_physics10_update_no_three_sky_and_preview_sync', f422c, '10-physics drone update guards missing THREE/sky.uniforms and stays synced with preview');
}

async function runBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await serveStatic(ROOT);
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('CONSOLE: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene && window.YZW_SecUnhang && window.YZW_MapiDtmV2), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, sec: !!window.YZW_SecUnhang, dtm: !!window.YZW_MapiDtmV2, phys: !!(YZW.world.providers && YZW.world.providers.sun) }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh96_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.sec && diag.dtm && diag.phys, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 96, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R96 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
