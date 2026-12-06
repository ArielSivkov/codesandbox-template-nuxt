'use strict';
// Deep Hunt Round 99 (F431-F434):
// F431: twin/integration/world/adapters/58-npc.js (+ preview mirror)
// F432: twin/integration/world/adapters/60-audio.js (+ preview mirror)
// F433: twin/integration/world/adapters/62-telemetry.js (+ preview mirror)
// F434: twin/integration/world/adapters/66-wanted.js (+ preview mirror)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R99_RESULTS.json');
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
  // === F431: 58-npc.js ===
  const p58 = path.join(ROOT, 'integration', 'world', 'adapters', '58-npc.js');
  const s58 = fs.readFileSync(p58, 'utf8');

  // F431a: guards YZW without register fn & null pointer/key events
  let f431a = false;
  try {
    vm.runInNewContext(s58, { YZW: {}, console, Math, Number, Object, Array });
    let reg = null, pd = null, pu = null, kd = null;
    const cv = { addEventListener: (ev, fn) => { if (ev === 'pointerdown') pd = fn; if (ev === 'pointerup') pu = fn; }, removeEventListener: () => {} };
    const ctx = {
      window: {},
      YZW: { register: p => { reg = p; } },
      NPC: { create: async () => ({ spawnAround() {}, warmup() {}, update() {}, talking: true, ui: { close() {} }, dispose() {} }) },
      addEventListener: (ev, fn) => { if (ev === 'keydown') kd = fn; },
      removeEventListener: () => {},
      console, Math, Number, Object, Array, Promise,
    };
    vm.runInNewContext(s58, ctx);
    await reg.init({ G27: { S: {} }, renderer: { domElement: cv }, providers: {} }, { group: () => ({}), on() {} });
    pd(null); pu(null); kd(null); kd({ code: 'Escape' }); // no stopImmediatePropagation!
    reg.dispose();
    f431a = true;
  } catch (e) { f431a = false; }
  check('F431a_npc58_register_and_null_event_guards', f431a, '58-npc guards YZW.register, null events, and missing stopImmediatePropagation');

  // F431b: init() handles null NPC.create() result cleanly without leaking N.root
  let f431b = false;
  try {
    let reg = null, removed = false;
    const rootGrp = { parent: { remove() { removed = true; } } };
    const ctx = {
      window: {},
      YZW: { register: p => { reg = p; } },
      NPC: { create: async () => null },
      console, Math, Number, Object, Array, Promise,
    };
    vm.runInNewContext(s58, ctx);
    await reg.init({ G27: { S: {} }, providers: {} }, { group: () => rootGrp, on() {} });
    reg.dispose();
    f431b = removed === true;
  } catch (e) { f431b = false; }
  check('F431b_npc58_null_create_result_cleanup', f431b, '58-npc handles null NPC.create() cleanly and removes root group');

  // F431c: dispose() isolates throwing ui.close() & preview mirror synced
  let f431c = false;
  try {
    let reg = null;
    const ctx = {
      window: {},
      YZW: { register: p => { reg = p; } },
      NPC: { create: async () => ({ spawnAround() {}, warmup() {}, ui: { close() { throw new Error('ui boom'); } }, dispose() {} }) },
      console, Math, Number, Object, Array, Promise,
    };
    vm.runInNewContext(s58, ctx);
    await reg.init({ G27: { S: {} }, providers: {} }, { group: () => ({}), on() {} });
    reg.dispose();
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '58-npc.js'), 'utf8');
    f431c = s58 === pPrev;
  } catch (e) { f431c = false; }
  check('F431c_npc58_throwing_ui_close_and_preview_sync', f431c, '58-npc isolates throwing ui.close() in dispose() and stays synced with preview');

  // === F432: 60-audio.js ===
  const p60 = path.join(ROOT, 'integration', 'world', 'adapters', '60-audio.js');
  const s60 = fs.readFileSync(p60, 'utf8');

  // F432a: guards non-function YZW.register & throwing attachToVehicle
  let f432a = false;
  try {
    vm.runInNewContext(s60, { YZW: { register: 42 }, console, Math, Number, Object, Array });
    f432a = /typeof YZW\.register\s*!==\s*'function'/.test(s60) && /typeof A\.au\.attachToVehicle\s*===\s*'function'/.test(s60);
  } catch (e) { f432a = false; }
  check('F432a_audio60_register_and_attachToVehicle_guard', f432a, '60-audio guards non-function YZW.register and attachToVehicle');

  // F432b: update() guards partial audio engine missing setEnvironment / update methods
  let f432b = false;
  try {
    f432b = /typeof A\.au\.setEnvironment\s*===\s*'function'/.test(s60) && /typeof A\.au\.update\s*===\s*'function'/.test(s60);
  } catch (e) { f432b = false; }
  check('F432b_audio60_partial_engine_update_guard', f432b, '60-audio guards missing setEnvironment/update methods on audio engine');

  // F432c: dispose(world) uses fallback world arg & preview mirror synced
  let f432c = false;
  try {
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '60-audio.js'), 'utf8');
    f432c = /const w = world \|\| A\.world/.test(s60) && s60 === pPrev;
  } catch (e) { f432c = false; }
  check('F432c_audio60_dispose_world_fallback_and_preview_sync', f432c, '60-audio dispose(world) handles world fallback and stays synced with preview');

  // === F433: 62-telemetry.js ===
  const p62 = path.join(ROOT, 'integration', 'world', 'adapters', '62-telemetry.js');
  const s62 = fs.readFileSync(p62, 'utf8');

  // F433a: idempotent boot (second run does not double-install intervals) & catches throwing location.search
  let f433a = false;
  try {
    let ivCount = 0;
    const ctx = {
      location: { search: '?p=tester', hostname: 'localhost' },
      window: { addEventListener() {} },
      document: { hidden: false, addEventListener() {}, getElementById: () => null, createElement: () => ({ style: {} }), body: { appendChild() {} }, querySelector: () => null },
      URLSearchParams, Date, Math, Number, Object, String,
      setInterval: () => ++ivCount, clearInterval: () => {},
      innerWidth: 412, innerHeight: 915, devicePixelRatio: 2,
    };
    vm.runInNewContext(s62, ctx);
    vm.runInNewContext(s62, ctx); // second load must be no-op!
    vm.runInNewContext(s62, {
      location: { get search() { throw new Error('loc boom'); } },
      window: {}, document: {}, URLSearchParams, Date, Math, Number, Object, String,
    });
    f433a = ivCount === 2;
  } catch (e) { f433a = false; }
  check('F433a_tel62_idempotent_and_location_throw_guard', f433a, '62-telemetry prevents duplicate intervals on reload and catches throwing location.search');

  // F433b: error & unhandledrejection handlers tolerate null event
  let f433b = false;
  try {
    const handlers = {};
    const ctx = {
      location: { search: '?p=tester', hostname: 'localhost' },
      window: { addEventListener: (ev, fn) => { handlers[ev] = fn; } },
      document: { hidden: false, addEventListener() {}, getElementById: () => null, createElement: () => ({ style: {} }), body: { appendChild() {} }, querySelector: () => null },
      URLSearchParams, Date, Math, Number, Object, String,
      setInterval: () => 1, clearInterval: () => {},
      innerWidth: 412, innerHeight: 915, devicePixelRatio: 2,
    };
    vm.runInNewContext(s62, ctx);
    handlers.error(null);
    handlers.unhandledrejection(null);
    f433b = true;
  } catch (e) { f433b = false; }
  check('F433b_tel62_null_error_and_rejection_event_guard', f433b, '62-telemetry error and unhandledrejection handlers tolerate null events');

  // F433c: tolerates missing innerWidth/innerHeight/devicePixelRatio & preview synced
  let f433c = false;
  try {
    const ctx = {
      location: { search: '?p=tester', hostname: 'localhost' },
      window: { addEventListener() {} },
      document: { hidden: false, addEventListener() {}, getElementById: () => null, createElement: () => ({ style: {} }), body: { appendChild() {} }, querySelector: () => null },
      URLSearchParams, Date, Math, Number, Object, String,
      setInterval: () => 1, clearInterval: () => {},
    };
    vm.runInNewContext(s62, ctx);
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '62-telemetry.js'), 'utf8');
    f433c = !!(ctx.window.__w27tel && s62 === pPrev);
  } catch (e) { f433c = false; }
  check('F433c_tel62_headless_viewport_and_preview_sync', f433c, '62-telemetry tolerates missing viewport globals and stays synced with preview');

  // === F434: 66-wanted.js ===
  const p66 = path.join(ROOT, 'integration', 'world', 'adapters', '66-wanted.js');
  const s66 = fs.readFileSync(p66, 'utf8');
  delete require.cache[require.resolve(p66)];
  const W66 = require(p66);

  // F434a: Symbol-safe levelOf(), stars(), and add()
  let f434a = false;
  try {
    const lv = W66.levelOf(Symbol('h'));
    const st = W66.stars(Symbol('n'));
    const w = W66.create();
    const r = W66.add(w, Symbol('a'), Symbol('r'));
    f434a = lv === 0 && st === '☆☆☆☆☆' && r.to === 0;
  } catch (e) { f434a = false; }
  check('F434a_wanted66_symbol_safe_core', f434a, '66-wanted handles Symbol inputs in levelOf(), stars(), and add() without TypeError');

  // F434b: guards non-function YZW.register & headless init/dispose without document
  let f434b = false;
  try {
    vm.runInNewContext(s66, { window: { YZW: {} }, location: { search: '' }, Math, Number, Object, WeakMap, console });
    let reg = null;
    const ctx = { window: { YZW: { register: p => { reg = p; } } }, YZW: {}, location: { search: '' }, Math, Number, Object, WeakMap, console };
    vm.runInNewContext(s66, ctx);
    reg.init({}, {});
    ctx.window.YZWanted.add(Symbol('h'), Symbol('r'));
    reg.dispose();
    f434b = true;
  } catch (e) { f434b = false; }
  check('F434b_wanted66_register_and_headless_dom_guard', f434b, '66-wanted guards non-function YZW.register and headless init/dispose without document');

  // F434c: update() guards non-iterable YZTraffic.cars & preview synced
  let f434c = false;
  try {
    let reg = null;
    const ctx = { window: { YZW: { register: p => { reg = p; } }, YZTraffic: { cars: 12345 } }, YZW: {}, location: { search: '' }, Math, Number, Object, WeakMap, console };
    vm.runInNewContext(s66, ctx);
    reg.init({}, {});
    reg.update(0.016, { player: { mode: 'car' } });
    reg.dispose();
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '66-wanted.js'), 'utf8');
    f434c = s66 === pPrev;
  } catch (e) { f434c = false; }
  check('F434c_wanted66_noniterable_cars_and_preview_sync', f434c, '66-wanted guards non-iterable YZTraffic.cars and stays synced with preview');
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene && window.YZWanted), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, wanted: !!window.YZWanted, audio: !!(YZW.world && YZW.world.audio) }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh99_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.wanted, JSON.stringify({ errs, diag }));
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
  const res = { round: 99, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R99 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
