'use strict';
/**
 * Deep Hunt Round 173 (l029):
 *  F727: npc/js/dialogue.js (synced 3x) — frozen root guarded; validate() survives Symbol tree.start; Runner.node() survives non-string o.cond & choose() guards non-array/proto options; LLMHook sanitizes NaN/0 config
 *  F728: npc/js/bridge-game.js (synced 3x) — cleanup() detaches pagehide & clears window.G27NPC; boot() isolates throwing dispose/spawnAround/warmup & non-writable G27NPC; RAF tick() isolates throwing npc.update()
 *  F729: npc/js/life.js (synced 3x) — frozen root guarded & addNamed() survives Symbol n.key; findSpots()/findBeach() clamp step>=4 (no DoS hang) & isolate throwing world callbacks; settle()/update() isolate wantHook()/presence()
 *  F730: buildings/src/typology.js (synced 3x/5x) — frozen root/ESHBuildings guarded; classify()/pack() isolate throwing getters; roofKit() immune to external RESID.clear() mutation
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R173_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runLive() {
  if (PHASE !== 'after') return;
  let chromium;
  try { ({ chromium } = findPW()); } catch (_) {
    check('LIVE_world_clean', false, 'playwright missing');
    return;
  }
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh173_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F727: npc/js/dialogue.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'npc/js/dialogue.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F727a: frozen root guarded & validate() survives Symbol tree.start
    try {
      const fr = Object.freeze({});
      vm.runInNewContext(src, { self: fr, globalThis: fr, Object, Array, Set, Math, Number, String, Date, console });
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Set, Math, Number, String, Date, console });
      const res = m.exports.validate({ id: 't1', start: Symbol('st'), nodes: {} });
      aOk = !!res && res.ok === false && res.errors.length >= 1;
    } catch (_) {}

    // F727b: Runner.node() survives non-string o.cond ({ 0: '!' } / number / Symbol)
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Set, Math, Number, String, Date, console });
      const run = m.exports.Runner({ id: 't2', start: 'a', nodes: { a: { text: 'hi', options: [{ text: 'o1', cond: { 0: '!' }, end: true }, { text: 'o2', cond: Symbol('c'), end: true }] } } }, { flags: {} });
      const nd = run.node();
      bOk = !!nd && Array.isArray(nd.options);
    } catch (_) {}

    // F727c: Runner.choose() blocks prototype key on non-array options & LLMHook sanitizes NaN/0 config
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Set, Math, Number, String, Date, console });
      const run = m.exports.Runner({ id: 't3', start: 'a', nodes: { a: { text: 'hi', options: {} } } }, {});
      const ch = run.choose('toString');
      const hook = m.exports.LLMHook({ endpoint: 'https://x.test', perMinute: NaN, perSession: -5, timeoutMs: -1, maxChars: NaN });
      cOk = !!ch && ch.end === true && run.history.length === 0 && Number.isFinite(hook.remaining()) && hook.remaining() > 0;
    } catch (_) {}

    check('F727a_dialogue_frozen_root_symbol_start', aOk, aOk ? 'frozen root & Symbol start guarded' : 'threw');
    check('F727b_dialogue_nonstring_cond', bOk, bOk ? 'condOK survives non-string cond' : 'threw');
    check('F727c_dialogue_choose_proto_llmhook_cfg', cOk, cOk ? 'choose guards proto/non-array & LLMHook sanitizes cfg' : 'failed/NaN');
  }

  // ---- F728: npc/js/bridge-game.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'npc/js/bridge-game.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F728a: cleanup() removes pagehide listener & clears window.G27NPC
    try {
      let pagehideFn = null, removed = false, disposed = false;
      const win = {
        G27: { S: { started: true, mode: 'foot', p: { x: 0, z: 0 } }, scene: {}, camera: {}, renderer: {} },
        W27: { ready: true, pending: () => 0 },
        NPC: { async create() { return { spawnAround() {}, warmup() {}, update() {}, dispose() { disposed = true; } }; } },
        addEventListener(ev, fn) { if (ev === 'pagehide') pagehideFn = fn; },
        removeEventListener(ev, fn) { if (ev === 'pagehide' && fn === pagehideFn) removed = true; },
      };
      vm.runInNewContext(src, { window: win, document: {}, setTimeout, clearTimeout, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, performance: { now: () => 0 }, Object, Array, Math, Number, String, Date, Promise, console });
      await new Promise(r => setTimeout(r, 20));
      const hadNpc = !!win.G27NPC;
      pagehideFn();
      aOk = hadNpc && disposed && removed && !win.G27NPC;
    } catch (_) {}

    // F728b: boot() catches throwing npc.dispose() after pagehide & survives throwing spawnAround/warmup & non-writable G27NPC
    try {
      let pagehideFn = null, resolveCreate = null;
      const win = {
        G27: { S: { started: true, mode: 'foot', p: { x: 0, z: 0 } }, scene: {}, camera: {}, renderer: {} },
        W27: { ready: true, pending: () => 0 },
        NPC: { create() { return new Promise(r => { resolveCreate = r; }); } },
        addEventListener(ev, fn) { if (ev === 'pagehide') pagehideFn = fn; },
        removeEventListener() {},
      };
      let unhandled = false;
      const onU = () => { unhandled = true; };
      process.on('unhandledRejection', onU);
      try {
        vm.runInNewContext(src, { window: win, document: {}, setTimeout, clearTimeout, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, performance: { now: () => 0 }, Object, Array, Math, Number, String, Date, Promise, console });
        pagehideFn(); // disposed BEFORE create resolves
        resolveCreate({ dispose() { throw new Error('disp-boom'); } });
        await new Promise(r => setTimeout(r, 25));
        let rafScheduled = false;
        const win2 = {
          G27: { S: { started: true, mode: 'foot', p: { x: 0, z: 0 } }, scene: {}, camera: {}, renderer: {} },
          W27: { ready: true, pending: () => 0 },
          NPC: { async create() { return { spawnAround() { throw new Error('sp'); }, warmup() { throw new Error('wm'); }, update() {}, dispose() {} }; } },
          addEventListener() {}, removeEventListener() {},
        };
        Object.defineProperty(win2, 'G27NPC', { value: null, writable: false, configurable: false });
        vm.runInNewContext(src, { window: win2, document: {}, setTimeout, clearTimeout, requestAnimationFrame: () => { rafScheduled = true; return 1; }, cancelAnimationFrame() {}, performance: { now: () => 0 }, Object, Array, Math, Number, String, Date, Promise, console });
        await new Promise(r => setTimeout(r, 25));
        bOk = !unhandled && rafScheduled;
      } finally { process.removeListener('unhandledRejection', onU); }
    } catch (_) {}

    // F728c: RAF tick() isolates throwing npc.update() without throwing out of RAF callback
    try {
      let rafFn = null, unhandledC = false;
      const onUC = () => { unhandledC = true; };
      process.on('unhandledRejection', onUC);
      try {
        const win = {
          G27: { S: { started: true, mode: 'foot', p: { x: 0, z: 0 } }, scene: {}, camera: {}, renderer: {} },
          W27: { ready: true, pending: () => 0 },
          NPC: { async create() { return { spawnAround() {}, warmup() {}, update() { throw new Error('upd-boom'); }, dispose() {} }; } },
          addEventListener() {}, removeEventListener() {},
        };
        vm.runInNewContext(src, { window: win, document: {}, setTimeout, clearTimeout, requestAnimationFrame: fn => { rafFn = fn; return 1; }, cancelAnimationFrame() {}, performance: { now: () => 0 }, Object, Array, Math, Number, String, Date, Promise, console });
        await new Promise(r => setTimeout(r, 20));
        let threw = false;
        try { if (rafFn) rafFn(16); } catch (_) { threw = true; }
        cOk = !unhandledC && !threw && !!rafFn;
      } finally { process.removeListener('unhandledRejection', onUC); }
    } catch (_) {}

    check('F728a_bridge_cleanup_pagehide_g27npc', aOk, aOk ? 'cleanup removes pagehide & clears G27NPC' : 'leaked listener/global');
    check('F728b_bridge_boot_dispose_spawn_isolated', bOk, bOk ? 'boot isolates post-dispose/spawnAround/non-writable G27NPC' : 'rejected/aborted');
    check('F728c_bridge_raf_update_isolated', cOk, cOk ? 'RAF tick isolates throwing npc.update' : 'threw');
  }

  // ---- F729: npc/js/life.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'npc/js/life.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F729a: frozen root guarded & addNamed() survives Symbol n.key
    try {
      const fr = Object.freeze({});
      vm.runInNewContext(src, { self: fr, globalThis: fr, Object, Array, Map, Set, Float32Array, Int32Array, Uint32Array, Math, Number, String, Date, Intl, console });
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Set, Float32Array, Int32Array, Uint32Array, Math, Number, String, Date, Intl, console });
      const sim = m.exports.createSim({ buildings: [], roads: [], places: { home: [{ x: 0, z: 0 }] } }, { count: 2 });
      const nm = sim.addNamed({ key: Symbol('k'), x: 10, z: 10 });
      aOk = nm === null || (!!nm && typeof nm.id === 'string');
    } catch (_) {}

    // F729b: findSpots()/findBeach() clamp step>=4 (no DoS hang on step=1e-6) & isolate throwing isSea/nearBuilding
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Set, Float32Array, Int32Array, Uint32Array, Math, Number, String, Date, Intl, console });
      const t0 = Date.now();
      const sp = m.exports.findSpots({ isSea() { throw new Error('s'); } }, 0, 0, 100, 1e-6);
      const fb = m.exports.findBeach({ isSea() { throw new Error('s'); } }, 0, 0, 100, 1e-6);
      const dt = Date.now() - t0;
      bOk = dt < 200 && !!sp && Array.isArray(sp.open) && Array.isArray(fb);
    } catch (_) {}

    // F729c: settle()/update() isolate throwing sim.wantHook() & throwing named.presence()
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Map, Set, Float32Array, Int32Array, Uint32Array, Math, Number, String, Date, Intl, console });
      const sim = m.exports.createSim({ buildings: [], roads: [], places: { home: [{ x: 0, z: 0 }] } }, { count: 3 });
      sim.wantHook = () => { throw new Error('wh-boom'); };
      sim.addNamed({ key: 'boss', x: 5, z: 5, presence() { throw new Error('pr-boom'); } });
      sim.settle(new Date('2026-06-21T10:00:00Z'));
      sim.update(0.1, new Date('2026-06-21T10:00:01Z'));
      cOk = true;
    } catch (_) {}

    check('F729a_life_frozen_root_symbol_key', aOk, aOk ? 'frozen root & Symbol n.key guarded' : 'threw');
    check('F729b_life_findSpots_step_clamp_isolated', bOk, bOk ? 'findSpots/findBeach clamp step>=4 & isolate throws' : 'hung/threw');
    check('F729c_life_wantHook_presence_isolated', cOk, cOk ? 'settle/update isolate throwing wantHook/presence' : 'threw');
  }

  // ---- F730: buildings/src/typology.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'buildings/src/typology.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F730a: frozen root & frozen ESHBuildings do not throw at load
    try {
      vm.runInNewContext(src, { self: Object.freeze({}), Object, Array, Set, Math, Number, String, console });
      vm.runInNewContext(src, { self: { ESHBuildings: Object.freeze({}) }, Object, Array, Set, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    // F730b: classify() & pack() isolate throwing getters
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Set, Math, Number, String, console });
      const badB = {}; Object.defineProperty(badB, 'typ', { get() { throw new Error('t-boom'); } });
      const badF = {}; Object.defineProperty(badF, 'mat', { get() { throw new Error('m-boom'); } });
      const c = m.exports.classify(badB);
      const p = m.exports.pack(4, 6, badF);
      bOk = !!c && typeof c.code === 'number' && Number.isFinite(p);
    } catch (_) {}

    // F730c: roofKit() stays intact even if caller calls exported RESID.clear()
    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Object, Array, Set, Math, Number, String, console });
      if (m.exports.RESID && typeof m.exports.RESID.clear === 'function') m.exports.RESID.clear();
      const rk = m.exports.roofKit(m.exports.T.BLOCK, 6, 400, 18, 42);
      cOk = !!rk && rk.solar > 0 && rk.tank > 0;
    } catch (_) {}

    check('F730a_typology_frozen_root', aOk, aOk ? 'frozen root & ESHBuildings guarded' : 'threw');
    check('F730b_typology_classify_pack_getters', bOk, bOk ? 'classify/pack survive throwing getters' : 'threw');
    check('F730c_typology_roofKit_resid_immutable', cOk, cOk ? 'roofKit immune to RESID.clear()' : 'corrupted by RESID.clear()');
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  console.log(`\n=== DEEP HUNT R173 (${PHASE}): ${passed}/${checks.length} ===`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 173, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  process.exit(passed === checks.length ? 0 : 1);
})();
