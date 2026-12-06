'use strict';
// Deep Hunt Round 98 (F427-F430):
// F427: twin/integration/world/adapters/35-camera.js (+ preview mirror)
// F428: twin/integration/world/adapters/45-maritime.js (+ preview mirror)
// F429: twin/integration/world/adapters/52-procgen.js (+ preview mirror)
// F430: twin/integration/world/adapters/56-assets.js (+ preview mirror)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R98_RESULTS.json');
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
  // === F427: 35-camera.js ===
  const p35 = path.join(ROOT, 'integration', 'world', 'adapters', '35-camera.js');
  const s35 = fs.readFileSync(p35, 'utf8');

  // F427a: guards YZW without register fn, headless syncIcon without document, and Symbol in YZCam.view
  let f427a = false;
  try {
    vm.runInNewContext(s35, { YZW: {}, Math, Number, Object, Array, String, console });
    let reg = null;
    const ctx = { window: {}, YZW: { register: p => { reg = p; } }, Math, Number, Object, Array, String, console };
    vm.runInNewContext(s35, ctx);
    ctx.window.YZCam.view = Symbol('v'); // must not throw!
    ctx.window.YZCam.cycle();
    f427a = ctx.window.YZCam.view === 1;
  } catch (e) { f427a = false; }
  check('F427a_cam35_register_headless_and_symbol_guard', f427a, '35-camera guards YZW.register, headless document in syncIcon, and Symbol view');

  // F427b: guards missing innerWidth/innerHeight & null keydown event
  let f427b = false;
  try {
    let reg = null, keyCb = null;
    const ctx = {
      window: {}, YZW: { register: p => { reg = p; } },
      addEventListener: (ev, fn) => { if (ev === 'keydown') keyCb = fn; },
      removeEventListener: () => {},
      Math, Number, Object, Array, String, console,
    };
    vm.runInNewContext(s35, ctx);
    const w = { G27: { S: { started: false } }, camera: { near: 0.08, fov: 68 } };
    reg.init(w, {});
    keyCb(null);
    reg.update(0.016, w); // no innerWidth/innerHeight!
    reg.dispose();
    f427b = true;
  } catch (e) { f427b = false; }
  check('F427b_cam35_headless_viewport_and_null_key_guard', f427b, '35-camera guards missing innerWidth/innerHeight and null keydown event');

  // F427c: update() tolerates missing THREE & preview mirror synced
  let f427c = false;
  try {
    let reg = null;
    const ctx = { window: {}, YZW: { register: p => { reg = p; } }, Math, Number, Object, Array, String, console };
    vm.runInNewContext(s35, ctx);
    const w = { player: { mode: 'walk' }, G27: { S: { started: true, p: { x: 0, y: 0, z: 0 }, cam: { yaw: 0, pitch: 0.3 } } }, camera: { position: {} } };
    reg.init(w, {});
    reg.update(0.016, w); // no THREE!
    reg.dispose();
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '35-camera.js'), 'utf8');
    f427c = s35 === pPrev;
  } catch (e) { f427c = false; }
  check('F427c_cam35_missing_three_guard_and_preview_sync', f427c, '35-camera guards missing THREE in update() and stays synced with preview');

  // === F428: 45-maritime.js ===
  const p45 = path.join(ROOT, 'integration', 'world', 'adapters', '45-maritime.js');
  const s45 = fs.readFileSync(p45, 'utf8');

  // F428a: guards YZW without register fn & saves X.world for argless dispose()
  let f428a = false;
  try {
    vm.runInNewContext(s45, { YZW: {}, Math, Number, Object, Array, console });
    f428a = /typeof YZW\.register\s*!==\s*'function'/.test(s45) && /world\s*=\s*world\s*\|\|\s*X\.world/.test(s45);
  } catch (e) { f428a = false; }
  check('F428a_maritime45_register_and_argless_dispose_world', f428a, '45-maritime guards YZW.register and saves X.world for argless dispose()');

  // F428b: boat.enter guards headless document and missing YZW.notice
  let f428b = false;
  try {
    f428b = /typeof document\s*!==\s*'undefined'/.test(s45) && /typeof YZW\.notice\s*===\s*'function'/.test(s45);
  } catch (e) { f428b = false; }
  check('F428b_maritime45_boat_enter_headless_and_notice_guard', f428b, '45-maritime boat.enter guards headless document and missing YZW.notice');

  // F428c: boat.update guards missing G.S.cam / THREE / sky.uniforms & preview synced
  let f428c = false;
  try {
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '45-maritime.js'), 'utf8');
    f428c = /G\.S\s*&&\s*G\.S\.cam/.test(s45) && /typeof THREE\s*!==\s*'undefined'/.test(s45) && /world\.sky\.material\.uniforms\.sun/.test(s45) && s45 === pPrev;
  } catch (e) { f428c = false; }
  check('F428c_maritime45_boat_update_guards_and_preview_sync', f428c, '45-maritime boat.update guards missing cam/THREE/sky uniforms and stays synced with preview');

  // === F429: 52-procgen.js ===
  const p52 = path.join(ROOT, 'integration', 'world', 'adapters', '52-procgen.js');
  const s52 = fs.readFileSync(p52, 'utf8');

  // F429a: guards YZW without register fn & argless dispose clears saved world.providers.lamps
  let f429a = false;
  try {
    vm.runInNewContext(s52, { YZW: { register: 123 }, Map, Math, Number, Object, Array, console });
    f429a = /typeof YZW\.register\s*!==\s*'function'/.test(s52) && /world\s*=\s*world\s*\|\|\s*G\.world/.test(s52);
  } catch (e) { f429a = false; }
  check('F429a_procgen52_register_and_argless_dispose_world', f429a, '52-procgen guards YZW.register and clears world.providers.lamps on argless dispose()');

  // F429b: init() guards partial THREE before fetch & disposeMeshes guards typeof .dispose === 'function'
  let f429b = false;
  try {
    let reg = null, fetched = false;
    const ctx = {
      YZW: { register: p => { reg = p; } },
      THREE: {}, // partial!
      fetch: async () => { fetched = true; return { ok: true, json: async () => ({}) }; },
      Map, Math, Number, Object, Array, console,
    };
    vm.runInNewContext(s52, ctx);
    await reg.init({ providers: {} }, { group: () => ({ add() {} }), eachTile() {}, on() {} });
    reg.dispose();
    f429b = fetched === false && /typeof m\.geometry\.dispose\s*===\s*'function'/.test(s52);
  } catch (e) { f429b = false; }
  check('F429b_procgen52_partial_three_and_dispose_fn_guard', f429b, '52-procgen guards partial THREE before fetch and typeof .dispose in disposeMeshes');

  // F429c: update() guards NaN player.pos & preview mirror synced
  let f429c = false;
  try {
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '52-procgen.js'), 'utf8');
    f429c = /!Number\.isFinite\(P\.x\)\s*\|\|\s*!Number\.isFinite\(P\.z\)/.test(s52) && s52 === pPrev;
  } catch (e) { f429c = false; }
  check('F429c_procgen52_nan_pos_guard_and_preview_sync', f429c, '52-procgen guards NaN player.pos in update() and stays synced with preview');

  // === F430: 56-assets.js ===
  const p56 = path.join(ROOT, 'integration', 'world', 'adapters', '56-assets.js');
  const s56 = fs.readFileSync(p56, 'utf8');

  // F430a: disposeModel tolerates object without traverse & non-fn dispose
  let f430a = false;
  try {
    let reg = null;
    const ctx = {
      window: { ESH_GLTF: { GLTFLoader: class { load(u, ok) { ok({ scene: { bad: true } }); } } } },
      YZW: { register: p => { reg = p; } },
      console, Math, Number, Object, Array, Promise,
    };
    vm.runInNewContext(s56, ctx);
    await reg.init({ scene: null }, {});
    reg.dispose();
    f430a = true;
  } catch (e) { f430a = false; }
  check('F430a_assets56_disposeModel_traverse_guard', f430a, '56-assets disposeModel guards missing .traverse and non-function .dispose');

  // F430b: init() guards missing api.loadScript & missing THREE.Box3 (disposing loaded scene cleanly)
  let f430b = false;
  try {
    let reg1 = null;
    vm.runInNewContext(s56, { window: {}, YZW: { register: p => { reg1 = p; } }, console, Math, Number, Object, Array, Promise });
    await reg1.init({ scene: { traverse() {} } }, {}); // no loadScript!

    let reg2 = null, geoDisposed = false;
    const fakeScene = { traverse(fn) { fn({ geometry: { dispose() { geoDisposed = true; } } }); } };
    const ctx2 = {
      window: { ESH_GLTF: { GLTFLoader: class { load(u, ok) { ok({ scene: fakeScene }); } } } },
      YZW: { register: p => { reg2 = p; } },
      console, Math, Number, Object, Array, Promise,
    };
    vm.runInNewContext(s56, ctx2);
    await reg2.init({ scene: { traverse(fn) { fn({ isGroup: true, userData: { wheels: [] }, children: [] }); } } }, {}); // no THREE!
    f430b = geoDisposed === true;
  } catch (e) { f430b = false; }
  check('F430b_assets56_loadScript_and_missing_three_guard', f430b, '56-assets guards missing api.loadScript and missing THREE.Box3 without leaking GLTF');

  // F430c: dispose() guards S.car without remove/children array & preview synced
  let f430c = false;
  try {
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '56-assets.js'), 'utf8');
    f430c = /typeof S\.car\.remove\s*===\s*'function'/.test(s56) && /Array\.isArray\(S\.car\.children\)/.test(s56) && s56 === pPrev;
  } catch (e) { f430c = false; }
  check('F430c_assets56_dispose_car_guard_and_preview_sync', f430c, '56-assets dispose() guards S.car.remove/children and stays synced with preview');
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene && window.YZCam), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, cam: !!window.YZCam, plugins: (YZW.plugins ? YZW.plugins().length : 0) }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh98_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.cam && diag.plugins > 10, JSON.stringify({ errs, diag }));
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
  const res = { round: 98, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R98 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
