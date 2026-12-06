#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r119.js — Round 119 TDD Deep Hunt (F511–F514)
 * Targets:
 *   F511: twin/integration/world/adapters/67-globe.js
 *   F512: twin/integration/world/adapters/68-map-layers.js
 *   F513: twin/integration/world/adapters/69-compare.js
 *   F514: twin/integration/world/adapters/40-dev.js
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

  // ---- F511: adapters/67-globe.js ----
  {
    delete require.cache[require.resolve(path.join(WORLD, 'adapters/67-globe.js'))];
    const G = require(path.join(WORLD, 'adapters/67-globe.js'));

    check('F511a_globe_freeze_math', Object.isFrozen(G), `frozen=${Object.isFrozen(G)}`);

    let subOk = false;
    try {
      const s1 = G.subsolar(new Date(), { sunPosition() { throw new Error('boom'); } });
      const s2 = G.subsolar(new Date(), { sunPosition() { return null; } });
      subOk = s1 && s1.lat === 0 && s1.lon === 0 && s2 && s2.lat === 0 && s2.lon === 0;
    } catch (_) { subOk = false; }
    check('F511b_globe_subsolar_throw_null', subOk, `subOk=${subOk}`);

    let symOk = false;
    try {
      const v = G.v2ll(Symbol('x'), 0, 1);
      const r = G.raySphere([Symbol('x'), 0, 0], [0, 0, -1], 6371);
      const h = G.isHorizonVisible([Symbol('x'), 0, 0], [10000, 0, 0], 6371);
      symOk = v && v.lat === 0 && v.lon === 0 && r === null && h === false;
    } catch (_) { symOk = false; }
    check('F511c_globe_symbol_math_guards', symOk, `symOk=${symOk}`);
  }

  // ---- F512: adapters/68-map-layers.js ----
  {
    delete require.cache[require.resolve(path.join(WORLD, 'adapters/68-map-layers.js'))];
    const L = require(path.join(WORLD, 'adapters/68-map-layers.js'));

    check('F512a_maplayers_freeze_pure', Object.isFrozen(L), `frozen=${Object.isFrozen(L)}`);

    let symOk = false;
    try {
      const n = L.norm(Symbol('q'));
      const res = L.search([{ kind: 'street', name: 'הרצל', key: 'הרצל', x: 0, z: 0 }], Symbol('q'));
      const idx = L.buildIndex({ notIterable: true });
      symOk = n === '' && Array.isArray(res) && res.length === 0 && Array.isArray(idx) && idx.length === 0;
    } catch (_) { symOk = false; }
    check('F512b_maplayers_symbol_noniterable', symOk, `symOk=${symOk}`);

    let mathOk = false;
    try {
      const a = L.affine(() => { throw new Error('boom'); }, 0, 0);
      const p = L.apply({}, 10, 20);
      const mpp = L.mpp(31.8, -10000);
      mathOk = a === null && Number.isFinite(p.X) && Number.isFinite(p.Y) && Number.isFinite(mpp);
    } catch (_) { mathOk = false; }
    check('F512c_maplayers_affine_apply_mpp', mathOk, `mathOk=${mathOk}`);
  }

  // ---- F513: adapters/69-compare.js ----
  {
    const src = read('integration/world/adapters/69-compare.js');
    // F513a: throwing location.search does not crash load
    let loadSafe = false;
    let reg = null;
    try {
      const win = {
        location: { get search() { throw new Error('blocked'); } },
        URLSearchParams, Map, Math, Number, String, Object, Array, Promise, Date, performance: { now: () => 0 }, console,
        document: { head: null, body: null, getElementById: () => null, createElement: () => ({ id: '', textContent: '', remove() {} }) },
        YZW: { register: d => { reg = d; }, notice() {} },
      };
      win.window = win;
      vm.runInNewContext(src, win);
      loadSafe = !!reg && !!win.YZCompare;
    } catch (_) { loadSafe = false; }
    check('F513a_compare_throwing_location_search', loadSafe, `loadSafe=${loadSafe}`);

    // F513b: init with document.head === null + dispose resets captures/state cleanly
    let initDispOk = false;
    try {
      let reg2 = null;
      const win2 = {
        location: { search: '' },
        URLSearchParams, Map, Math, Number, String, Object, Array, Promise, Date, performance: { now: () => 0 }, console,
        document: { head: null, body: null, getElementById: () => null, createElement: () => ({ id: '', textContent: '', remove() {} }) },
        YZW: { register: d => { reg2 = d; }, notice() {} },
        ComparePose: { DEFAULT_FOV_LONG: 67, EYE_M: 1.5, compassState: () => ({ state: 'none', text: '' }) },
        CompareCov: {},
      };
      win2.window = win2;
      vm.runInNewContext(src, win2);
      reg2.init({ stats: {} }, { on: () => {}, store: { get: () => Symbol('s'), set: () => {} } });
      reg2.dispose();
      initDispOk = true;
    } catch (_) { initDispOk = false; }
    check('F513b_compare_null_head_init_dispose', initDispOk, `initDispOk=${initDispOk}`);

    // F513c: Symbol-safe store numeric coercion in enter0 (fov/offset) + state reset in dispose
    const hasSymCoerce = /typeof rawFov|safeNum|typeof .* === 'symbol'/.test(src);
    const hasDisposeReset = /C\.caps\s*=\s*\[\]/.test(src) && /dispose\(world\)[\s\S]*C\.caps\s*=\s*\[\]/.test(src);
    check('F513c_compare_symbol_store_dispose_reset', hasSymCoerce && hasDisposeReset, `hasSymCoerce=${hasSymCoerce} hasDisposeReset=${hasDisposeReset}`);
  }

  // ---- F514: adapters/40-dev.js ----
  {
    const src = read('integration/world/adapters/40-dev.js');
    let reg = null;
    const win = {
      YZW: { register: d => { reg = d; }, notice() {}, setMode() {} },
      Map, Set, Math, Number, String, Object, Array, console, performance: { now: () => 0 },
      document: { head: null, body: null, getElementById: () => null, createElement: () => ({ id: '', style: {}, setAttribute() {}, remove() {} }) },
    };
    win.window = win;
    vm.runInNewContext(src, win);
    const dev = win.YZDev;

    // F514a: YZDev.set({ dist: Symbol(), tilt: Symbol(), yaw: Symbol() }) does not throw
    let setSymOk = false;
    try {
      dev.set({ dist: Symbol('d'), tilt: Symbol('t'), yaw: Symbol('y') });
      setSymOk = Number.isFinite(dev.D.dist) && Number.isFinite(dev.D.phi);
    } catch (_) { setSymOk = false; }
    check('F514a_dev_set_symbol_guard', setSymOk, `setSymOk=${setSymOk}`);

    // F514b: YZDev.place() before init / after dispose does not crash
    let placeSafe = false;
    try {
      dev.place();
      placeSafe = true;
    } catch (_) { placeSafe = false; }
    check('F514b_dev_place_before_init_guard', placeSafe, `placeSafe=${placeSafe}`);

    // F514c: plotStats tolerates null point in D.pts + Symbol-safe fmt/esc
    let statsSafe = false;
    const hasSymFmtEsc = /typeof s === 'symbol'/.test(src) && /typeof n === 'symbol'/.test(src);
    try {
      dev.D.pts = [{ x: 0, z: 0 }, null, { x: 10, z: 0 }, { x: 10, z: 10 }];
      const st = dev.stats();
      statsSafe = st && Number.isFinite(st.area) && Number.isFinite(st.per);
    } catch (_) { statsSafe = false; }
    check('F514c_dev_plotStats_null_symbol_fmt', statsSafe && hasSymFmtEsc, `statsSafe=${statsSafe} hasSymFmtEsc=${hasSymFmtEsc}`);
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
    globeFrozen: !!(window.YZGlobe && Object.isFrozen(window.YZGlobe.MATH)),
    hasDev: typeof window.YZDev === 'object',
  }));
  const shot = path.join(__dirname, 'shots', `dh119_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0 && st.globeFrozen && st.hasDev, errs, st, shot };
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
  console.log(`\nDEEP_HUNT_R119 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R119_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
