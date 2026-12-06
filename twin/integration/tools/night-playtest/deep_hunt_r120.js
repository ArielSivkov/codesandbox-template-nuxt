#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r120.js — Round 120 TDD Deep Hunt (F515–F518)
 * Targets:
 *   F515: twin/integration/world/adapters/70-present.js
 *   F516: twin/integration/world/adapters/41-far.js
 *   F517: twin/integration/world/adapters/50-life-lite.js
 *   F518: twin/integration/world/mods/plugins/buildings/plugin.js (×2 synced to preview)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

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

  // ---- F515: adapters/70-present.js ----
  {
    const src = read('integration/world/adapters/70-present.js');
    let reg = null;
    const win = {
      YZW: { register: d => { reg = d; }, closeSheet() {}, setMode() {}, world: Object.freeze({}) },
      PGEO: { itmToWgs84: () => ({ lat: 31.8, lon: 34.65 }), wgs84ToItm: () => ({ E: 165000, N: 634000 }), encodeScenario: () => 'abc' },
      document: {
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: () => ({ id: '', style: {}, setAttribute() {}, appendChild() {}, remove() {} }),
      },
      Intl, Date, Math, Number, String, Object, Array, encodeURIComponent, console,
    };
    win.window = win;
    vm.runInNewContext(src, win);

    // F515a: init & dispose safe on frozen world / world.coords
    let frozenInitOk = false;
    try {
      const fw = Object.freeze({ coords: Object.freeze({}) });
      reg.init(fw);
      reg.dispose(fw);
      frozenInitOk = true;
    } catch (_) { frozenInitOk = false; }
    check('F515a_present_frozen_world_coords', frozenInitOk, `frozenInitOk=${frozenInitOk}`);

    // F515b: enter() tolerates Symbol clock.date and throwing buildingAt()
    let symEnterOk = false;
    try {
      const w = {
        clock: { date: Symbol('d') },
        player: { pos: { x: 0, y: 0, z: 0 } },
        data: { buildingAt() { throw new Error('boom'); } },
      };
      reg.modes[0].enter(w, 'walk', { x: 0, z: 0 });
      reg.modes[0].exit();
      symEnterOk = true;
    } catch (e) { symEnterOk = false; }
    check('F515b_present_enter_symbol_date_throwing_bld', symEnterOk, `symEnterOk=${symEnterOk}`);

    // F515c: enter() safe when YZW.world is frozen (presentFrom assignment)
    const hasFrozenPresentFrom = /try\s*\{\s*if\s*\(_win[\s\S]*presentFrom/.test(src) || /Object\.isExtensible\(YZW\.world\)/.test(src);
    check('F515c_present_frozen_yzw_world', hasFrozenPresentFrom, `hasFrozenPresentFrom=${hasFrozenPresentFrom}`);
  }

  // ---- F516: adapters/41-far.js ----
  {
    delete require.cache[require.resolve(path.join(WORLD, 'adapters/41-far.js'))];
    const far = require(path.join(WORLD, 'adapters/41-far.js'));

    check('F516a_far_freeze_exports', Object.isFrozen(far), `frozen=${Object.isFrozen(far)}`);

    let frozenTileOk = false;
    try {
      const hgt = new Float32Array(1681).fill(-2.5);
      hgt[0] = 1.5;
      const t = Object.freeze({ hgt });
      const n = far.fixSeaBorderSpikes(t);
      const hArr = Object.freeze(new Array(1681).fill(-2.5));
      const n2 = far.fixSeaBorderSpikes({ hgt: hArr });
      frozenTileOk = n === 1 && n2 === 0;
    } catch (_) { frozenTileOk = false; }
    check('F516b_far_frozen_tile_and_hgt', frozenTileOk, `frozenTileOk=${frozenTileOk}`);

    let symHgtOk = false;
    try {
      const arr = new Array(1681).fill(-2.5);
      arr[0] = Symbol('h');
      const n = far.fixSeaBorderSpikes({ hgt: arr });
      const box = far.computeSeaBox({ get visible() { throw new Error('boom'); } }, null, null);
      symHgtOk = n === 0 && Array.isArray(box) && box.length === 3;
    } catch (_) { symHgtOk = false; }
    check('F516c_far_symbol_hgt_throwing_sea', symHgtOk, `symHgtOk=${symHgtOk}`);
  }

  // ---- F517: adapters/50-life-lite.js ----
  {
    const src = read('integration/world/adapters/50-life-lite.js');
    let reg = null;
    const win = {
      YZW: { register: d => { reg = d; }, notice() {} },
      THREE: {}, // partial THREE missing Matrix4/BoxGeometry/InstancedMesh
      Map, Set, WeakMap, Math, Number, String, Object, Array, Float32Array, console,
    };
    win.window = win;
    vm.runInNewContext(src, win);

    // F517a: init with partial THREE does not throw
    let partialThreeOk = false;
    try {
      reg.init({ sun: { elevation: 30 } }, { group: () => ({ add() {} }), on() {} });
      partialThreeOk = true;
    } catch (_) { partialThreeOk = false; }
    check('F517a_lifelite_partial_three_guard', partialThreeOk, `partialThreeOk=${partialThreeOk}`);

    // F517b: counts() handles world.providers.density() returning null
    const hasNullDensity = /const d = world\.providers\.density\(\);\s*if\s*\(d/.test(src) || /density\(\);\s*if\s*\(d\s*&&/.test(src);
    check('F517b_lifelite_null_density_provider', hasNullDensity, `hasNullDensity=${hasNullDensity}`);

    // F517c: sigState handles Symbol p.ph safely and dispose() safe when window.YZTraffic is non-configurable
    const hasSigSym = /typeof p\.ph === 'number'/.test(src);
    const hasSafeDel = /try\s*\{\s*if\s*\(typeof window !== 'undefined' && window\.YZTraffic === L\) delete window\.YZTraffic;\s*\}/.test(src);
    check('F517c_lifelite_frozen_window_dispose', hasSigSym && hasSafeDel, `hasSigSym=${hasSigSym} hasSafeDel=${hasSafeDel}`);
  }

  // ---- F518: mods/plugins/buildings/plugin.js ----
  {
    const src = read('integration/world/mods/plugins/buildings/plugin.js');

    // F518a: headless load without document/location does not throw
    let headlessOk = false;
    let reg = null;
    try {
      const win = { YZW: { register: d => { reg = d; } }, Map, Set, Math, Number, String, Object, Array, console };
      win.window = win;
      vm.runInNewContext(src, win);
      headlessOk = !!reg;
    } catch (_) { headlessOk = false; }
    check('F518a_buildings_plugin_headless_load', headlessOk, `headlessOk=${headlessOk}`);

    // F518b: CAPS frozen + cap() uses hasOwn & guards S.world null + hash32 Symbol-safe
    const hasCapsFreeze = /CAPS\s*=\s*Object\.freeze\(/.test(src);
    const hasCapGuard = /S\.world\s*&&\s*S\.world\.quality/.test(src) && /hasOwn|hasOwnProperty\.call\(CAPS/.test(src);
    const hasHashSym = /typeof s === 'symbol'/.test(src);
    check('F518b_buildings_plugin_caps_hash_guards', hasCapsFreeze && hasCapGuard && hasHashSym,
      `capsFreeze=${hasCapsFreeze} capGuard=${hasCapGuard} hashSym=${hasHashSym}`);

    // F518c: dispose() safe headless (no window.YZMAT / frozen window) + preview parity
    let dispOk = false;
    try {
      if (reg) { reg.dispose({}); dispOk = true; }
    } catch (_) { dispOk = false; }
    const prevSame = src === read('preview/world/mods/plugins/buildings/plugin.js');
    check('F518c_buildings_plugin_dispose_preview_sync', dispOk && prevSame, `dispOk=${dispOk} prevSame=${prevSame}`);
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
  await pg.waitForTimeout(3000);
  const st = await pg.evaluate(() => ({
    faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0,
    hasFar: typeof window.YZFar === 'object',
    hasTraffic: typeof window.YZTraffic === 'object',
  }));
  const shot = path.join(__dirname, 'shots', `dh120_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0 && st.hasFar && st.hasTraffic, errs, st, shot };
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
  console.log(`\nDEEP_HUNT_R120 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R120_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
