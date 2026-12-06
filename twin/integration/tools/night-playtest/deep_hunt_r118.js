#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r118.js — Round 118 TDD Deep Hunt (F507–F510)
 * Targets:
 *   F507: twin/sky/plugin/15-sky.js (×4 synced via sync-copies)
 *   F508: twin/integration/world/adapters/48-vegetation.js (×2 synced via sync-copies)
 *   F509: twin/integration/world/adapters/64-map.js
 *   F510: twin/integration/world/adapters/65-multiplayer.js (×2 synced via sync-copies)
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

  // ---- F507: sky/plugin/15-sky.js ----
  {
    const src = read('sky/plugin/15-sky.js');
    let reg = null;
    const win = {
      YZW: { register: d => { reg = d; } },
      ESH27Sky: {
        itmConvergenceDeg: () => -0.29,
        createSkyState: () => ({
          obs: { lat: 31.8, lon: 34.65 },
          stars: { n: 1, eq: new Float32Array([0, 1, 0]), bv: new Float32Array([0.5]), mag: new Float32Array([1]) },
          bodies: { Sun: { altApparent: 20, vec: { x: 0, y: 1, z: 0 } }, Moon: { altApparent: 10, phase: 0.5, waxing: true, vec: { x: 0, y: 1, z: 0 }, semidiameter: 0.26 } },
          update: () => ({ matrix: [1,0,0,0,1,0,0,0,1], bodies: {} }),
        }),
        milkyWay: () => [{ v: [0, 1, 0], w: 0.5 }],
        zmanim: () => ({ utcOffsetHours: 2, times: {}, list: [{ key: 'sunrise', he: '<img src=x onerror=1>', local: '06:00' }] }),
        jdFromDate: () => 2460000,
        hebrew: { hebrewDate: () => ({ text: '<script>xss</script>' }) },
      },
      THREE: {
        Matrix4: class { set() {} setPosition() {} },
        Vector3: class { set() {} },
        ShaderMaterial: class { constructor(o) { this.uniforms = o.uniforms; } dispose() {} },
        BufferGeometry: class { setAttribute() {} dispose() {} },
        BufferAttribute: class { constructor(a) { this.array = a; } },
        SphereGeometry: class { dispose() {} },
        Points: class { constructor(g, m) { this.geometry = g; this.material = m; } },
        Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } },
        AdditiveBlending: 1,
      },
      Date, Math, Number, String, Object, Array, Float32Array, isFinite, console,
    };
    win.window = win;
    vm.runInNewContext(src, win);

    // F507a: moonScale setting rejects Symbol without throwing
    let setSymOk = false;
    try {
      const ms = reg.settings.find(s => s.id === 'sky.moonScale');
      ms.set(Symbol('ms'));
      setSymOk = ms.get() === 1;
    } catch (_) { setSymOk = false; }
    check('F507a_sky_plugin_moonScale_symbol', setSymOk, `setSymOk=${setSymOk}`);

    // F507b: init + dispose safe when world.providers is frozen
    let frozenProvOk = false;
    try {
      const w = { clock: { date: new Date('2026-12-06T06:00:00Z') }, providers: Object.freeze({}), coords: null, player: { pos: { x: 0, z: 0 } } };
      reg.init(w, { group: () => ({ add() {}, parent: null }), on: () => {} });
      reg.dispose(w);
      frozenProvOk = true;
    } catch (e) { frozenProvOk = false; }
    check('F507b_sky_plugin_frozen_providers', frozenProvOk, `frozenProvOk=${frozenProvOk}`);

    // F507c: hudPanels escapes HTML in hebrewDate text and zmanim label (no raw <script>/<img)
    let xssEscaped = false;
    try {
      const w = { clock: { date: new Date('2026-12-06T06:00:00Z') }, providers: {}, coords: null, player: { pos: { x: 0, z: 0 } } };
      reg.init(w, { group: () => ({ add() {}, parent: null }), on: () => {} });
      const el = { innerHTML: '', textContent: '' };
      reg.hudPanels[0].render(el, w);
      xssEscaped = !el.innerHTML.includes('<script>') && !el.innerHTML.includes('<img ') && el.innerHTML.includes('&lt;script&gt;');
      reg.dispose(w);
    } catch (_) { xssEscaped = false; }
    check('F507c_sky_plugin_hud_xss_escape', xssEscaped, `xssEscaped=${xssEscaped}`);
  }

  // ---- F508: adapters/48-vegetation.js ----
  {
    const src = read('integration/world/adapters/48-vegetation.js');
    // F508a: throwing location.search at load time does not crash
    let loadSafe = false;
    let reg = null;
    try {
      const win = {
        YZW: { register: d => { reg = d; } },
        location: { get search() { throw new Error('blocked'); } },
        URLSearchParams, Set, Map, Math, Number, String, Object, Array, Float64Array, Float32Array, Uint8Array, console,
      };
      win.window = win;
      vm.runInNewContext(src, win);
      loadSafe = !!reg;
    } catch (_) { loadSafe = false; }
    check('F508a_veg_throwing_location_search', loadSafe, `loadSafe=${loadSafe}`);

    // F508b: update() with missing THREE/camera does not throw (farLight guards THREE)
    let updateSafe = false;
    try {
      const win2 = {
        YZW: { register: d => { reg = d; } },
        location: { search: '' },
        URLSearchParams, Set, Map, Math, Number, String, Object, Array, Float64Array, Float32Array, Uint8Array, console,
      };
      win2.window = win2;
      vm.runInNewContext(src, win2);
      win2.YZVeg.veg = { update() {}, setLight() {}, dispose() {} };
      win2.YZVeg.lightT = 0;
      reg.update(0.1, { hemi: { intensity: 1, color: { r: 1, g: 1, b: 1 }, groundColor: { r: 0.5, g: 0.5, b: 0.5 } }, camera: null });
      updateSafe = true;
    } catch (_) { updateSafe = false; }
    check('F508b_veg_update_missing_three_camera', updateSafe, `updateSafe=${updateSafe}`);

    // F508c: emptyTile handles Symbol key + dispose isolates throwing W.setTreesExternal
    const hasSymGuard = /typeof key === 'symbol'/.test(src) || /key == null \|\| typeof key === 'symbol'/.test(src);
    let dispSafe = false;
    try {
      const win3 = {
        YZW: { register: d => { reg = d; } },
        location: { search: '' },
        URLSearchParams, Set, Map, Math, Number, String, Object, Array, Float64Array, Float32Array, Uint8Array, console,
      };
      win3.window = win3;
      vm.runInNewContext(src, win3);
      reg.dispose({ data: { W: { setTreesExternal() { throw new Error('boom'); } } } });
      dispSafe = true;
    } catch (_) { dispSafe = false; }
    check('F508c_veg_symbol_key_dispose_isolation', hasSymGuard && dispSafe, `hasSymGuard=${hasSymGuard} dispSafe=${dispSafe}`);
  }

  // ---- F509: adapters/64-map.js ----
  {
    const src = read('integration/world/adapters/64-map.js');
    // F509a: load safe when document.head is null
    let nullHeadOk = false;
    let reg = null;
    let win = null;
    try {
      win = {
        location: { search: '' },
        URLSearchParams, Map, Math, Number, String, Object, Array, console,
        document: {
          head: null,
          body: { classList: { remove() {}, add() {} }, appendChild() {} },
          createElement: () => ({ id: '', textContent: '', isConnected: false, remove() {}, setAttribute() {}, querySelector: () => null, classList: { add() {}, remove() {} }, style: {} }),
          getElementById: () => null,
          addEventListener() {}, removeEventListener() {},
        },
        YZW: { register: d => { reg = d; }, notice() {} },
      };
      win.window = win;
      vm.runInNewContext(src, win);
      nullHeadOk = !!reg && !!win.YZMap;
    } catch (_) { nullHeadOk = false; }
    check('F509a_map_null_document_head', nullHeadOk, `nullHeadOk=${nullHeadOk}`);

    // F509b: sceneToLL & llToSample isolate throwing world.coords methods
    let coordsSafe = false;
    try {
      if (reg && win) {
        const fakeW = { coords: { toITM() { throw new Error('boom'); }, itmToWgs84() { throw new Error('boom'); }, wgs84ToItm() { throw new Error('boom'); } } };
        reg.init(fakeW);
        const r1 = win.YZMap.sceneToLL(10, 20);
        const r2 = win.YZMap.llToSample(31.8, 34.65);
        coordsSafe = r1 === null && r2 === null;
      }
    } catch (_) { coordsSafe = false; }
    check('F509b_map_coords_throw_isolation', coordsSafe, `coordsSafe=${coordsSafe}`);

    // F509c: dispose resets M.pick & M.looping & M.acc, and esc is Symbol-safe
    let dispReset = false;
    const hasEscSym = /typeof s === 'symbol'/.test(src);
    try {
      if (reg && win) {
        win.YZMap.pick = { lat: 31.8, lon: 34.65 };
        win.YZMap.looping = true;
        win.YZMap.acc = 5;
        reg.dispose();
        dispReset = win.YZMap.pick === null && win.YZMap.looping === false && win.YZMap.acc === 0;
      }
    } catch (_) { dispReset = false; }
    check('F509c_map_dispose_reset_symbol_esc', hasEscSym && dispReset, `hasEscSym=${hasEscSym} dispReset=${dispReset}`);
  }

  // ---- F510: adapters/65-multiplayer.js ----
  {
    delete require.cache[require.resolve(path.join(WORLD, 'adapters/65-multiplayer.js'))];
    const mp = require(path.join(WORLD, 'adapters/65-multiplayer.js'));

    check('F510a_mp_freeze_core_modes', Object.isFrozen(mp) && Object.isFrozen(mp.MODES),
      `core=${Object.isFrozen(mp)} modes=${Object.isFrozen(mp.MODES)}`);

    let symOk = false;
    try {
      const n = mp.cleanNick(Symbol('nick'));
      const lbl = mp.label(Symbol('st'), 2, false);
      const u = mp.shareUrl('https://world.esh27.com/?x=1', Symbol('r'), Symbol('s'));
      const sh = mp.shouldSend({ E: Symbol('e'), N: 634000, y: 1, h: 0, m: 'walk', w: 0 }, { E: 165000, N: 634000, y: 1, h: 0, m: 'walk', w: 0 }, 1);
      symOk = n === '' && typeof lbl === 'string' && typeof u === 'string' && typeof sh === 'boolean';
    } catch (_) { symOk = false; }
    check('F510b_mp_symbol_safe_core', symOk, `symOk=${symOk}`);

    let frozenBufOk = false;
    try {
      const b1 = Object.freeze([]);
      const r1 = mp.push(b1, 1, { E: 165000, N: 634000, y: 1 });
      const b2 = Object.freeze([{ t: 1 }, { t: 2 }, { t: 3 }]);
      const r2 = mp.prune(b2, 5);
      frozenBufOk = Array.isArray(r1) && Array.isArray(r2);
    } catch (_) { frozenBufOk = false; }
    check('F510c_mp_frozen_buffer_guard', frozenBufOk, `frozenBufOk=${frozenBufOk}`);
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
    hasMap: typeof window.YZMap === 'object',
    hasVeg: typeof window.YZVeg === 'object',
  }));
  const shot = path.join(__dirname, 'shots', `dh118_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0 && st.hasMap && st.hasVeg, errs, st, shot };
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
  console.log(`\nDEEP_HUNT_R118 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R118_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
