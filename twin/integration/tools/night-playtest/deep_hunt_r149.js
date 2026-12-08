#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R149_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');
const { makeTHREE } = require('../lab-fake-three');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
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
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const p = path.join(WORLD, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!p.startsWith(WORLD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh149_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F631: adapters/56-assets.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/56-assets.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/56-assets.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = {};
      vm.runInNewContext(src, { window: win, YZW: { register(d) { defs.push(d); } }, Object, Array, Math, Number, Promise });
      const { init, dispose } = defs[0];
      await init({}, {}); // unbound init must not crash on this.dispose()
      dispose();
      aOk = !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F631a_assets_unbound_init_no_this_dispose_crash', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let geoDisposed = false;
      const T = makeTHREE();
      T.Box3 = class { setFromObject() { throw new Error('box boom'); } };
      const win = {
        ESH_GLTF: {
          GLTFLoader: class {
            load(u, ok) {
              ok({
                scene: {
                  traverse(fn) { fn({ geometry: { dispose() { geoDisposed = true; } } }); },
                },
              });
            }
          },
        },
      };
      vm.runInNewContext(src, { window: win, THREE: T, YZW: { register(d) { defs.push(d); } }, Object, Array, Math, Number, Promise });
      const car = { isGroup: true, userData: { wheels: [] }, children: [], add() {} };
      let caught = false;
      try { await defs[0].init({ scene: { traverse(fn) { fn(car); } } }, {}); } catch (_) { caught = true; }
      bOk = caught && geoDisposed;
    } catch (_) {}
    check('F631b_assets_disposes_gltf_on_mid_setup_throw', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc && /try\s*\{\s*hasAriel\s*=/.test(src);
    } catch (_) {}
    check('F631c_assets_dispose_guards_throwing_children_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F632: adapters/58-npc.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/58-npc.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/58-npc.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, Math, Number, Object, Array, Promise });
      const reqHeadless = defs[0].requires();
      const { init, dispose } = defs[0];
      await init(null, null); // unbound init must not crash on this.dispose()
      dispose();
      aOk = reqHeadless === false && !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F632a_npc_headless_requires_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let npcDisposed = false, rootRemoved = false;
      const win = Object.freeze({ NPC: { create: async () => ({ spawnAround() {}, warmup() {}, density: () => 1, update() { throw new Error('upd boom'); }, dispose() { npcDisposed = true; }, ui: { close() { throw new Error('close boom'); } } }) } });
      const fakeDoc = {
        body: { classList: { contains: () => false } },
        getElementById: () => ({ remove() { throw new Error('css rm boom'); } }),
        querySelectorAll: () => [{ remove() { throw new Error('el rm boom'); } }],
      };
      vm.runInNewContext(src, {
        window: win, NPC: win.NPC, document: fakeDoc,
        YZW: { register(d) { defs.push(d); } },
        addEventListener() {}, removeEventListener() { throw new Error('rmEvt boom'); },
        Math, Number, Object, Array, Promise,
      });
      const world = {
        G27: { S: {} },
        player: { pos: { x: 0, z: 0 }, mode: 'walk' },
        renderer: { domElement: { addEventListener() {}, removeEventListener() { throw new Error('cv rmEvt boom'); } } },
        providers: Object.freeze({}),
      };
      const api = { group: () => ({ parent: { remove() { rootRemoved = true; } } }), on() {} };
      await defs[0].init(world, api);
      defs[0].update(0.016, world); // throwing npc.update must be isolated
      defs[0].dispose(world);
      bOk = npcDisposed && rootRemoved;
    } catch (_) {}
    check('F632b_npc_frozen_window_providers_and_isolated_dispose_update', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc;
    } catch (_) {}
    check('F632c_npc_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F633: adapters/60-account.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/60-account.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/60-account.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const win = Object.freeze({});
      const mkEl = () => ({ id: '', hidden: true, textContent: '', innerHTML: '', setAttribute() {}, addEventListener() {}, remove() {}, querySelector: () => null });
      const fakeDoc = { head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } }, createElement: mkEl, getElementById: () => null };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '', hostname: 'example.com' },
        YZW: { register(d) { defs.push(d); } },
        addEventListener() {}, removeEventListener() {}, setInterval: () => 1, clearInterval() {},
        URLSearchParams, Set, Uint8Array, Math, Number, String, Object, Array, JSON, Date, encodeURIComponent,
      });
      const { init, dispose } = defs[0];
      init({}, { on() {} }); // unbound init without fetch must not crash
      init({}, { on() {} }); // 2nd unbound init must not crash on this.dispose()
      dispose();
      aOk = defs.length === 1 && defs[0].id === 'account';
    } catch (_) {}
    check('F633a_account_frozen_window_missing_fetch_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let btnRemoved = false;
      const win = {};
      const mkEl = (tag) => ({
        id: '', hidden: true, textContent: '', innerHTML: '', setAttribute() {}, addEventListener() {},
        remove() { if (tag === 'div') throw new Error('el rm boom'); },
        querySelector: () => null,
      });
      const fakeDoc = {
        head: { appendChild() {} },
        body: { appendChild() {}, classList: { add() {}, remove() { throw new Error('cl boom'); } } },
        createElement: mkEl,
        getElementById: (id) => {
          if (id === 'yzAcctCss') return { remove() { throw new Error('css rm boom'); } };
          if (id === 'yzAcct') return { remove() { btnRemoved = true; } };
          return null;
        },
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '', hostname: 'example.com' },
        YZW: { register(d) { defs.push(d); } },
        addEventListener() {}, removeEventListener() { throw new Error('rmEvt boom'); }, setInterval: () => 1, clearInterval() {},
        URLSearchParams, Set, Uint8Array, Math, Number, String, Object, Array, JSON, Date, encodeURIComponent,
      });
      defs[0].init({}, { on() {} });
      defs[0].dispose();
      bOk = btnRemoved && win.YZAcct.el === null && win.YZAcct.keyFn === null;
    } catch (_) {}
    check('F633b_account_dispose_isolated_per_resource_and_listener', bOk, `bOk=${bOk}`);

    try {
      cOk = src === prevSrc && !/\bthis\.dispose\s*\(/.test(src);
    } catch (_) {}
    check('F633c_account_no_unbound_this_dispose_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  // ---- F634: adapters/66-wanted.js (x2 synced) ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/66-wanted.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/66-wanted.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const badLoc = {};
      Object.defineProperty(badLoc, 'search', { get() { throw new Error('loc boom'); } });
      const win = Object.freeze({ YZW: { register(d) { defs.push(d); } } });
      vm.runInNewContext(src, { window: win, location: badLoc, YZW: win.YZW, WeakMap, Math, Number, String, Object, Array, Symbol });
      const { init, dispose } = defs[0];
      init({}, { on() {} });
      init({}, { on() {} }); // unbound 2nd init must not crash on this.dispose()
      dispose();
      aOk = defs.length === 1 && defs[0].id === 'wanted';
    } catch (_) {}
    check('F634a_wanted_frozen_root_throwing_location_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let cssRemoved = false;
      const yzw = { register(d) { defs.push(d); }, notice() {}, bus: { emit() {} } };
      const win = { YZW: yzw };
      const fakeDoc = {
        head: { appendChild() {} },
        body: { appendChild() {} },
        createElement: () => ({ id: '', hidden: true, textContent: '', setAttribute() {}, classList: { remove() {}, add() {} }, remove() { throw new Error('el rm boom'); } }),
        getElementById: (id) => id === 'yzWantedCss' ? { remove() { cssRemoved = true; } } : null,
      };
      vm.runInNewContext(src, { window: win, document: fakeDoc, location: { search: '' }, YZW: yzw, WeakMap, Math, Number, String, Object, Array, Symbol });
      defs[0].init({}, { on() {} });
      defs[0].dispose();
      bOk = cssRemoved && win.YZWanted.el === null && win.YZWanted.active === false;
    } catch (_) {}
    check('F634b_wanted_dispose_isolated_on_throwing_el_remove', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      const yzw = { register(d) { defs.push(d); }, notice() {}, bus: { emit() {} } };
      const win = { YZW: yzw, YZTraffic: { cars: [{ crash: Symbol('symCrash') }] } };
      vm.runInNewContext(src, { window: win, location: { search: '' }, YZW: yzw, WeakMap, Math, Number, String, Object, Array, Symbol });
      defs[0].init({}, { on() {} });
      defs[0].update(0.1, { player: { mode: 'car' }, G27: { S: { car: { v: 10 } } } }); // Symbol crash must not throw!
      cOk = src === prevSrc;
    } catch (_) {}
    check('F634c_wanted_update_symbol_crash_safe_and_preview_synced', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 149, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R149 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
