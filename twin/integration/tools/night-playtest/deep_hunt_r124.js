#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r124.js — Round 124 TDD Deep Hunt (F531–F534)
 * Targets:
 *   F531: twin/integration/world/adapters/57-ariel-car.js (×2 synced to preview)
 *   F532: twin/integration/world/mods/plugins/_common/mathooks.js (×2 synced to preview)
 *   F533: twin/engine/map/js/app.js
 *   F534: twin/webgpu-lab/js/lab.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

async function runNodeChecks() {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });

  // ---- F531: adapters/57-ariel-car.js ----
  {
    const p = path.join(WORLD, 'adapters/57-ariel-car.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src = read('integration/world/adapters/57-ariel-car.js');

    // F531a: exported module frozen & plateTex/rimTex return null safely when THREE is missing
    let noThreeOk = false;
    try {
      const a = mod.plateTex();
      const b = mod.rimTex();
      noThreeOk = Object.isFrozen(mod) && a === null && b === null;
    } catch (_) { noThreeOk = false; }
    check('F531a_ariel_car_frozen_and_missing_three', noThreeOk, `noThreeOk=${noThreeOk}`);

    // F531b: frozen world.arielCar assignment & delete guarded in init/dispose
    const hasFrozenWorldGuard = /try\s*\{\s*world\.arielCar\s*=/.test(src) && /try\s*\{\s*if\s*\(ST\.world && ST\.world\.arielCar\)\s*delete ST\.world\.arielCar;\s*\}/.test(src);
    check('F531b_ariel_car_frozen_world_guard', hasFrozenWorldGuard, `frozenWorld=${hasFrozenWorldGuard}`);

    // F531c: applyLight guards missing material entries + preview parity
    const hasMatNullGuard = /if\s*\(M\.paint\)\s*M\.paint\.envMapIntensity/.test(src);
    const prevSame = src === read('preview/world/adapters/57-ariel-car.js');
    check('F531c_ariel_car_mat_guard_and_preview_sync', hasMatNullGuard && prevSame, `matGuard=${hasMatNullGuard} prevSame=${prevSame}`);
  }

  // ---- F532: mods/plugins/_common/mathooks.js ----
  {
    const src = read('integration/world/mods/plugins/_common/mathooks.js');

    // F532a: YZMAT and YZMAT.geometry frozen + safe on frozen global
    let frozenOk = false;
    try {
      const win = { Map, Set, Object, Array, console };
      win.window = win;
      vm.runInNewContext(src, win);
      const isF = Object.isFrozen(win.YZMAT) && Object.isFrozen(win.YZMAT.geometry);
      const fwin = Object.freeze({ Map, Set, Object, Array, console });
      vm.runInNewContext(src, Object.assign(Object.create(null), { window: fwin, globalThis: fwin, Map, Set, Object, Array, console }));
      frozenOk = isF;
    } catch (_) { frozenOk = false; }
    check('F532a_mathooks_frozen_registry_and_global', frozenOk, `frozenOk=${frozenOk}`);

    // F532b: normMeta isolates throwing getter & on() unsubscribe cleans up empty slot entry
    let metaAndCleanupOk = false;
    try {
      const win = { Map, Set, Object, Array, console };
      win.window = win;
      vm.runInNewContext(src, win);
      const badMeta = {};
      Object.defineProperty(badMeta, 'owner', { enumerable: true, get() { throw new Error('boom'); } });
      win.YZMAT.provide('slot.x', { m: 1 }, badMeta);
      const off = win.YZMAT.on('ephemeral.slot', () => {});
      off();
      const leaked = win.YZMAT.slots().some(s => s.slot === 'ephemeral.slot');
      metaAndCleanupOk = !leaked && win.YZMAT.get('slot.x').m === 1;
    } catch (_) { metaAndCleanupOk = false; }
    check('F532b_mathooks_throwing_meta_and_slot_cleanup', metaAndCleanupOk, `metaAndCleanupOk=${metaAndCleanupOk}`);

    // F532c: preview parity
    const prevSame = src === read('preview/world/mods/plugins/_common/mathooks.js');
    check('F532c_mathooks_preview_sync', prevSame, `prevSame=${prevSame}`);
  }

  // ---- F533: engine/map/js/app.js ----
  {
    const src = read('engine/map/js/app.js');

    // F533a: headless load without window.THREE / document / location does not throw
    let headlessOk = false;
    try {
      const win = { Math, Number, String, Object, Array, Map, Set, console };
      win.window = win;
      await vm.runInNewContext(src, win);
      headlessOk = true;
    } catch (_) { headlessOk = false; }
    check('F533a_map_app_headless_guard', headlessOk, `headlessOk=${headlessOk}`);

    // F533b: fmt() is Symbol-safe & toast/prog/loadTxt/mCount DOM accesses are null-safe
    const hasSymFmt = /typeof v === 'symbol'/.test(src);
    const hasNullToast = /const t = \$\('toast'\);\s*if\s*\(!t\)\s*return/.test(src);
    const hasNullProg = /if\s*\(P\)\s*\{[\s\S]*טוען אריחים/.test(src);
    check('F533b_map_app_symbol_fmt_and_dom_guards', hasSymFmt && hasNullToast && hasNullProg,
      `symFmt=${hasSymFmt} toast=${hasNullToast} prog=${hasNullProg}`);

    // F533c: INDEX.cities / MAN.tiles / MAN.bbox_itm validated before destructuring
    const hasManGuard = /!INDEX\s*\|\|\s*!INDEX\.cities/.test(src) && /!MAN\s*\|\|\s*!Array\.isArray\(MAN\.bbox_itm\)/.test(src);
    check('F533c_map_app_manifest_validation', hasManGuard, `hasManGuard=${hasManGuard}`);
  }

  // ---- F534: webgpu-lab/js/lab.js ----
  {
    const src = read('webgpu-lab/js/lab.js');
    const mod = await import(pathToFileURL(path.join(ROOT, 'webgpu-lab/js/lab.js')).href + '?t=' + Date.now());

    // F534a: DEF frozen & summarize() sanitizes NaN/Symbol in inf.calls / inf.tris
    const hasDefFreeze = /const DEF = Object\.freeze\(/.test(src);
    let sumOk = false;
    try {
      const s = mod.summarize([16, 17, NaN, -1], [4, NaN], Symbol('f'), { calls: Symbol('c'), tris: NaN });
      sumOk = s.frames === 0 && s.calls === 0 && s.tris === 0 && Number.isFinite(s.fps);
    } catch (_) { sumOk = false; }
    check('F534a_webgpu_lab_def_freeze_and_summarize_symbol', hasDefFreeze && sumOk, `defFreeze=${hasDefFreeze} sumOk=${sumOk}`);

    // F534b: startLab(null) / missing canvas rejects cleanly with explicit Error
    let startRejectOk = false;
    try {
      await mod.startLab(null);
      startRejectOk = false;
    } catch (e) { startRejectOk = /canvas/i.test(String(e && e.message)); }
    check('F534b_webgpu_lab_startlab_canvas_validation', startRejectOk, `startRejectOk=${startRejectOk}`);

    // F534c: onStatus normalized when non-function & stop() is idempotent
    const hasStatusNorm = /typeof o\.onStatus !== 'function'/.test(src);
    const hasStopIdem = /stop\(\)\s*\{\s*if\s*\(!st\.running\)\s*return;/.test(src);
    check('F534c_webgpu_lab_status_and_idempotent_stop', hasStatusNorm && hasStopIdem, `statusNorm=${hasStatusNorm} stopIdem=${hasStopIdem}`);
  }

  return results;
}

async function runLiveCheck() {
  const { chromium } = findPW();
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const p = path.join(WORLD, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!p.startsWith(WORLD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(p).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const br = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
  await pg.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await pg.waitForTimeout(3500);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
  await pg.waitForTimeout(2500);
  const st = await pg.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0, hasMat: typeof window.YZMAT === 'object', hasCar: !!(window.YZW && window.YZW.world && window.YZW.world.arielCar) }));
  const shot = path.join(__dirname, 'shots', `dh124_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0 && st.hasMat && st.hasCar, errs, st, shot };
}

(async () => {
  const checks = await runNodeChecks();
  if (MODE === 'after') {
    const live = await runLiveCheck();
    checks.push({ id: 'LIVE_world_clean', pass: live.pass, detail: JSON.stringify(live.st) + (live.errs.length ? ' errs=' + live.errs.join('|') : '') });
  }
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} [${c.id}] ${c.detail}`);
  console.log(`\nDEEP_HUNT_R124 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R124_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
