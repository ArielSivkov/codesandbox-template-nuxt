'use strict';
// Deep Hunt Round 95 (F415-F418):
// F415: twin/integration/world/adapters/80-spacex-a27-world-orchestrator.js
// F416: twin/integration/world/adapters/76-mission-control-hud.js
// F417: twin/integration/world/adapters/01-version-hud.js
// F418: twin/integration/world/adapters/33-lookpro.js (+ preview mirror)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R95_RESULTS.json');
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

async function runStatic() {
  // === F415: 80-spacex-a27-world-orchestrator.js ===
  const p80 = path.join(ROOT, 'integration', 'world', 'adapters', '80-spacex-a27-world-orchestrator.js');
  const s80 = fs.readFileSync(p80, 'utf8');

  // F415a: guards partial THREE (no Group) & missing scene.add / scene.remove
  let f415a = false;
  try {
    const ctx = { THREE: {}, Math, Number, Object, Array, String, Boolean, console };
    ctx.globalThis = ctx;
    let reg = null;
    ctx.YZW = { register: p => { reg = p; } };
    vm.runInNewContext(s80, ctx);
    reg.init({ scene: {} }, {});
    reg.dispose({ scene: {} });
    f415a = true;
  } catch (e) { f415a = false; }
  check('F415a_orch80_partial_three_and_scene_guard', f415a, '80-spacex-a27-world-orchestrator guards partial THREE and missing scene.add/remove');

  // F415b: closeOtherPanels isolates throwing panel closers & UMD tolerates null root
  let f415b = false;
  try {
    vm.runInNewContext(s80, { globalThis: null, Math, Number, Object, Array, String, Boolean, console });
    let closedMp = false;
    let keyCb = null;
    const ctx = {
      YZW: { register: () => {}, closeSheet: () => { throw new Error('sheet boom'); } },
      YZMP: { close: () => { closedMp = true; } },
      window: { addEventListener: (ev, fn) => { if (ev === 'keydown') keyCb = fn; }, removeEventListener: () => {} },
      Math, Number, Object, Array, String, Boolean, console,
    };
    ctx.globalThis = ctx;
    let reg = null;
    ctx.YZW.register = p => { reg = p; };
    vm.runInNewContext(s80, ctx);
    reg.init({}, {});
    keyCb({ altKey: true, key: 'x' });
    reg.dispose();
    f415b = closedMp === true;
  } catch (e) { f415b = false; }
  check('F415b_orch80_closeOtherPanels_and_null_root_guard', f415b, '80-spacex-a27-world-orchestrator isolates throwing closers and null global root');

  // F415c: getStatus returns defensive copy & negative BOM/step counts fallback safely
  let f415c = false;
  try {
    let reg = null;
    const ctx = {
      YZW: { register: p => { reg = p; } },
      ESHBinaBonah: { hour: -5, stepGlbAssemblies: -10, serialBomIls: -999 },
      Math, Number, Object, Array, String, Boolean, console,
    };
    ctx.globalThis = ctx;
    vm.runInNewContext(s80, ctx);
    reg.init({}, {});
    const st1 = ctx.ESH27UnifiedSuite.getStatus();
    st1.scenario = 'HACKED';
    st1.starlinkSatsShell1 = -1;
    const st2 = ctx.ESH27UnifiedSuite.getStatus();
    reg.dispose();
    f415c = st2.scenario !== 'HACKED' && st2.starlinkSatsShell1 === 1584 && st2.a27SerialBomIls >= 0 && st2.a27StepGlbCount >= 0 && st2.a27Hour >= 0;
  } catch (e) { f415c = false; }
  check('F415c_orch80_defensive_status_and_nonneg_bina', f415c, '80-spacex-a27-world-orchestrator returns defensive status copy and clamps negative Bina metrics');

  // === F416: 76-mission-control-hud.js ===
  const p76 = path.join(ROOT, 'integration', 'world', 'adapters', '76-mission-control-hud.js');
  const s76 = fs.readFileSync(p76, 'utf8');
  delete require.cache[require.resolve(p76)];
  const HUD76 = require(p76);

  // F416a: UMD tolerates null/undefined global root in strict headless mode
  let f416a = false;
  try {
    vm.runInNewContext(s76, { globalThis: null, Math, Number, Object, Array, Float32Array, Float64Array, Uint8Array, Uint32Array, Boolean, console });
    f416a = true;
  } catch (e) { f416a = false; }
  check('F416a_hud76_null_root_guard', f416a, '76-mission-control-hud UMD wrapper tolerates null global root');

  // F416b: evaluateTelemetryInvariants clamps extreme velocity diff preventing Infinity G-load
  let f416b = false;
  try {
    const r = HUD76.evaluateTelemetryInvariants([1e308, 0, 0], [-1e308, 0, 0], 1e-4, 20);
    f416b = Number.isFinite(r.properGLoad) && r.properGLoad >= 0 && r.properGLoad <= 1e6 && Number.isFinite(r.shannonCapacityMbps);
  } catch (e) { f416b = false; }
  check('F416b_hud76_finite_properGLoad_clamp', f416b, '76-mission-control-hud clamps extreme velocity delta so properGLoad never overflows to Infinity');

  // F416c: projectQuaternionNavball rescales huge 1.2e308 quat & vectors avoiding hypot Infinity collapse
  let f416c = false;
  try {
    const ref = HUD76.projectQuaternionNavball([1, 1, 1, 1], [2, 2, 1], [1, 2, 2]);
    const big = HUD76.projectQuaternionNavball([1.2e308, 1.2e308, 1.2e308, 1.2e308], [1.2e308, 1.2e308, 0.6e308], [0.6e308, 1.2e308, 1.2e308]);
    f416c = Number.isFinite(big.yawDeg) && Math.abs(big.yawDeg - ref.yawDeg) < 1e-3 && Math.abs(big.pitchDeg - ref.pitchDeg) < 1e-3 && Math.abs(big.progradeMarker.x - ref.progradeMarker.x) < 1e-3;
  } catch (e) { f416c = false; }
  check('F416c_hud76_huge_quat_vec_rescale', f416c, '76-mission-control-hud rescales 1e308 quaternion and vectors before hypot normalization');

  // === F417: 01-version-hud.js ===
  const p01 = path.join(ROOT, 'integration', 'world', 'adapters', '01-version-hud.js');
  const s01 = fs.readFileSync(p01, 'utf8');
  delete require.cache[require.resolve(p01)];
  const VER01 = require(p01);

  // F417a: DEFAULT_VERSION_INFO frozen, getVersionInfo returns defensive copy, ignores array/null budgets
  let f417a = false;
  try {
    let reg = null;
    const ctx = {
      window: {
        YZW: { register: p => { reg = p; } },
        YZW_VERSION: ['not', 'an', 'object'],
        addEventListener: () => {}, removeEventListener: () => {},
      },
      Math, Number, Object, Array, String, console,
    };
    vm.runInNewContext(s01, ctx);
    reg.init({}, {});
    const info1 = ctx.window.YZW_VersionHUD.getVersionInfo();
    info1.semver = 'HACKED';
    const info2 = ctx.window.YZW_VersionHUD.getVersionInfo();
    reg.dispose();
    f417a = Object.isFrozen(VER01.DEFAULT_VERSION_INFO) && Object.isFrozen(VER01.DEFAULT_VERSION_INFO.budgets) && Object.isFrozen(VER01.DEFAULT_VERSION_INFO.highlights) && info2.semver !== 'HACKED' && info2.semver === VER01.DEFAULT_VERSION_INFO.semver;
  } catch (e) { f417a = false; }
  check('F417a_ver01_freeze_defensive_copy_and_custom_guard', f417a, '01-version-hud freezes defaults, clones getVersionInfo, and ignores array YZW_VERSION');

  // F417b: init guards window without addEventListener & keyFn guards Escape missing stopImmediatePropagation
  let f417b = false;
  try {
    let reg1 = null;
    vm.runInNewContext(s01, { window: { YZW: { register: p => { reg1 = p; } } }, Math, Number, Object, Array, String, console });
    reg1.init({}, {});
    reg1.dispose();
    let reg2 = null, keyCb = null, clickCb = null;
    const fakeEl = () => ({ style: {}, setAttribute() {}, addEventListener(ev, fn) { if (ev === 'click') clickCb = fn; }, parentNode: { removeChild() {} } });
    const ctx2 = {
      window: { YZW: { register: p => { reg2 = p; } }, addEventListener: (ev, fn) => { if (ev === 'keydown') keyCb = fn; }, removeEventListener: () => {} },
      document: { body: { appendChild() {}, classList: { remove() {} } }, getElementById: () => null, createElement: fakeEl },
      Math, Number, Object, Array, String, console,
    };
    vm.runInNewContext(s01, ctx2);
    reg2.init({}, {});
    clickCb(); // open panel
    keyCb({ key: 'Escape' }); // no stopImmediatePropagation!
    reg2.dispose();
    f417b = true;
  } catch (e) { f417b = false; }
  check('F417b_ver01_headless_window_and_escape_guard', f417b, '01-version-hud guards window without addEventListener and Escape without stopImmediatePropagation');

  // F417c: formatBadgeLabel guards Symbol fields & closeOtherPanels isolates throwing panel hooks
  let f417c = false;
  try {
    const lbl = VER01.formatBadgeLabel({ semver: Symbol('s'), build_number: Symbol('b'), commit: Symbol('c') });
    let reg = null, clickCb = null, closedMp = false;
    const fakeEl = () => ({ style: {}, setAttribute() {}, addEventListener(ev, fn) { if (ev === 'click') clickCb = fn; }, parentNode: { removeChild() {} } });
    const ctx = {
      window: {
        YZW: { register: p => { reg = p; }, closeSheet: () => { throw new Error('sheet boom'); } },
        YZMP: { close: () => { closedMp = true; } },
        addEventListener: () => {}, removeEventListener: () => {},
      },
      document: { body: { appendChild() {}, classList: { remove() {} } }, getElementById: () => null, createElement: fakeEl },
      Math, Number, Object, Array, String, console,
    };
    vm.runInNewContext(s01, ctx);
    reg.init({}, {});
    clickCb();
    reg.dispose();
    f417c = typeof lbl === 'string' && lbl.startsWith('v') && closedMp === true;
  } catch (e) { f417c = false; }
  check('F417c_ver01_symbol_badge_and_closeOtherPanels_guard', f417c, '01-version-hud guards Symbol badge fields and isolates throwing closeOtherPanels hooks');

  // === F418: 33-lookpro.js ===
  const p33 = path.join(ROOT, 'integration', 'world', 'adapters', '33-lookpro.js');
  const s33 = fs.readFileSync(p33, 'utf8');

  // F418a: guards non-array YZW.plugins() & missing YZW.enable
  let f418a = false;
  try {
    let reg = null;
    const ctx = {
      window: {
        YZW: { register: p => { reg = p; }, plugins: () => null },
        LookPro: { plugin: () => ({ init: () => 'ok', dispose: () => {} }) },
      },
      clearTimeout, setTimeout, console,
    };
    vm.runInNewContext(s33, ctx);
    const res = await reg.init({ ok: 1 }, {});
    reg.dispose();
    f418a = res === 'ok';
  } catch (e) { f418a = false; }
  check('F418a_lookpro33_plugins_array_and_enable_guard', f418a, '33-lookpro.js guards non-array YZW.plugins() and missing YZW.enable');

  // F418b: catches throwing LP.plugin & argless dispose() passes saved world to _dispose(world)
  let f418b = false;
  try {
    let reg1 = null;
    vm.runInNewContext(s33, {
      window: { YZW: { register: p => { reg1 = p; } }, LookPro: { plugin: () => { throw new Error('plugin boom'); } } },
      clearTimeout, setTimeout, console,
    });
    await reg1.init({ w: 1 }, {});

    let reg2 = null, disposedWith = null;
    const fakeW = { id: 'saved-world' };
    vm.runInNewContext(s33, {
      window: {
        YZW: { register: p => { reg2 = p; }, plugins: () => [] },
        LookPro: { plugin: () => ({ init: () => 'ok', dispose: w => { disposedWith = w; } }) },
      },
      clearTimeout, setTimeout, console,
    });
    await reg2.init(fakeW, {});
    reg2.dispose(); // argless!
    f418b = disposedWith === fakeW;
  } catch (e) { f418b = false; }
  check('F418b_lookpro33_plugin_throw_and_argless_dispose_world', f418b, '33-lookpro.js catches throwing LP.plugin and forwards saved _world on argless dispose()');

  // F418c: guards throwing YZW.enable('atmosphere') & preview/world/adapters/33-lookpro.js synced
  let f418c = false;
  try {
    const p33Prev = path.join(ROOT, 'preview', 'world', 'adapters', '33-lookpro.js');
    const s33Prev = fs.readFileSync(p33Prev, 'utf8');
    f418c = /try\s*\{[^}]*enable\('atmosphere'/.test(s33) && s33 === s33Prev;
  } catch (e) { f418c = false; }
  check('F418c_lookpro33_enable_trycatch_and_preview_sync', f418c, '33-lookpro.js wraps atmosphere re-enable in try/catch and stays synced with preview mirror');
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene && window.YZW_VersionHUD && window.ESH27UnifiedSuite), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({
      faults: (YZW.faults || []).length,
      suite: !!(window.ESH27UnifiedSuite && typeof window.ESH27UnifiedSuite.getStatus === 'function'),
      ver: !!(window.YZW_VersionHUD && typeof window.YZW_VersionHUD.getVersionInfo === 'function'),
      verRaw: typeof window.YZW_VersionHUD,
      verPlug: (YZW.plugins ? YZW.plugins().find(p => p.id === 'studio-version-hud') : null),
      hud76: !!window.TwinMissionControlHud,
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh95_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.suite && diag.ver && diag.hud76, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  await runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 95, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R95 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
