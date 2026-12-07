#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const WORLD = path.join(ROOT, 'twin/integration/world');
const PREVIEW = path.join(ROOT, 'twin/preview/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R130_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');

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
    const ext = path.extname(p).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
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
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
    await page.waitForTimeout(2500);
    const ok = await page.evaluate(() => ({
      faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0,
      hasSec: !!window.YZW_SecUnhang,
      hasDtm: !!window.YZW_MapiDtmV2,
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh130_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0 && ok.hasSec && ok.hasDtm,
      JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F555: adapters/90-pending.js ----
  {
    const p = path.join(WORLD, 'adapters/90-pending.js');
    const src90 = fs.readFileSync(p, 'utf8');

    // F555a: survives frozen YZW without TypeError
    let frzYzwOk = false;
    try {
      const reg = [];
      const frzYzw = Object.freeze({ register(d) { reg.push(d); } });
      vm.runInNewContext(src90, { YZW: frzYzw, Object, WeakSet });
      frzYzwOk = reg.length === 2;
    } catch (_) { frzYzwOk = false; }
    check('F555a_pending_survives_frozen_yzw', frzYzwOk, `frzYzwOk=${frzYzwOk}`);

    // F555b: registered descriptors & provides arrays are frozen + preview parity
    let descFrozen = false;
    try {
      const reg = [];
      const yzw = { register(d) { reg.push(d); } };
      vm.runInNewContext(src90, { YZW: yzw, Object, WeakSet });
      const prevSrc = fs.readFileSync(path.join(PREVIEW, 'adapters/90-pending.js'), 'utf8');
      descFrozen = reg.length === 2 && reg.every(d => Object.isFrozen(d) && Object.isFrozen(d.provides)) && prevSrc === src90;
    } catch (_) { descFrozen = false; }
    check('F555b_pending_descriptors_frozen_and_preview_synced', descFrozen, `descFrozen=${descFrozen}`);

    // F555c: throwing first register does not abort second registration
    let isoOk = false;
    try {
      let calls = 0;
      const yzw = { register() { calls++; if (calls === 1) throw new Error('reg1_boom'); } };
      vm.runInNewContext(src90, { YZW: yzw, Object, WeakSet });
      isoOk = calls === 2;
    } catch (_) { isoOk = false; }
    check('F555c_pending_register_throw_isolated', isoOk, `isoOk=${isoOk}`);
  }

  // ---- F556: adapters/02-security-and-unhang-fixes.js ----
  {
    const p = path.join(WORLD, 'adapters/02-security-and-unhang-fixes.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src02 = fs.readFileSync(p, 'utf8');

    check('F556a_sec_unhang_exports_frozen', Object.isFrozen(mod), `frozen=${Object.isFrozen(mod)}`);

    // F556b: isLocalHostPage isolates throwing getter & escHtml(Symbol('x')) returns ''
    let symGetterOk = false;
    try {
      const badLoc = { get hostname() { throw new Error('host_boom'); } };
      const r1 = mod.isLocalHostPage(badLoc);
      const r2 = mod.escHtml(Symbol('x'));
      symGetterOk = r1 === false && r2 === '';
    } catch (_) { symGetterOk = false; }
    check('F556b_sec_unhang_getter_and_symbol_esc_safe', symGetterOk, `symGetterOk=${symGetterOk}`);

    // F556c: browser ADAPTER_02 frozen & survives frozen window on init/dispose
    let frzWinOk = false;
    try {
      let reg = null;
      const frzWin = Object.freeze({ location: { search: '?acct=http://evil.example', hostname: 'world.esh27.com' }, YZW: { register(s) { reg = s; } } });
      vm.runInNewContext(src02, { window: frzWin, globalThis: frzWin, URL, URLSearchParams, Object, Number, Math, String, Array });
      // When window is frozen, YZW_SecUnhang isn't attached on frozen window, so test with mutable window holding frozen-props or non-writable __yzwSanitizedParams
      const win2 = { location: { search: '?acct=http://evil.example', hostname: 'world.esh27.com' }, YZW: { register(s) { reg = s; } } };
      Object.defineProperty(win2, '__yzwSanitizedParams', { value: null, writable: false, configurable: false });
      vm.runInNewContext(src02, { window: win2, globalThis: win2, URL, URLSearchParams, Object, Number, Math, String, Array });
      if (reg) { reg.init(); reg.dispose(); }
      frzWinOk = !!reg && Object.isFrozen(reg);
    } catch (_) { frzWinOk = false; }
    check('F556c_sec_unhang_adapter02_frozen_and_readonly_window_safe', frzWinOk, `frzWinOk=${frzWinOk}`);
  }

  // ---- F557: adapters/05-mapi-itm-and-dem-bridge-v2.js ----
  {
    const p = path.join(WORLD, 'adapters/05-mapi-itm-and-dem-bridge-v2.js');
    delete require.cache[require.resolve(p)];
    const mod = require(p);
    const src05 = fs.readFileSync(p, 'utf8');

    const frozen = Object.isFrozen(mod) && Object.isFrozen(mod.ADAPTER_SPEC);
    check('F557a_mapi_dtm_exports_frozen', frozen, `frozen=${frozen}`);

    // F557b: UMD boot survives frozen root
    let frzRootOk = false;
    try {
      let reg = null;
      const frzRoot = Object.freeze({ YZW: { register(s) { reg = s; } } });
      vm.runInNewContext(src05, { window: frzRoot, globalThis: frzRoot, Object, Number, Math, WeakMap });
      frzRootOk = !!reg && Object.isFrozen(reg);
    } catch (_) { frzRootOk = false; }
    check('F557b_mapi_dtm_frozen_root_umd_safe', frzRootOk, `frzRootOk=${frzRootOk}`);

    // F557c: ADAPTER_SPEC.init & dispose isolate throwing world getter
    let getterOk = false;
    try {
      const badW = {};
      Object.defineProperty(badW, 'sampleBareEarthDtm', { get() { throw new Error('dtm_get_boom'); }, configurable: true });
      mod.ADAPTER_SPEC.init(badW);
      mod.ADAPTER_SPEC.dispose(badW);
      getterOk = true;
    } catch (_) { getterOk = false; }
    check('F557c_mapi_dtm_init_dispose_getter_safe', getterOk, `getterOk=${getterOk}`);
  }

  // ---- F558: adapters/56-assets.js ----
  {
    const p = path.join(WORLD, 'adapters/56-assets.js');
    const src56 = fs.readFileSync(p, 'utf8');

    // F558a: descriptor frozen + preview parity
    let descFrozen = false;
    try {
      let reg = null;
      const win = {};
      vm.runInNewContext(src56, { window: win, YZW: { register(d) { reg = d; } }, Object, Number, Math, Array, Promise, Error });
      const prevSrc = fs.readFileSync(path.join(PREVIEW, 'adapters/56-assets.js'), 'utf8');
      descFrozen = !!reg && Object.isFrozen(reg) && prevSrc === src56;
    } catch (_) { descFrozen = false; }
    check('F558a_assets_descriptor_frozen_and_preview_synced', descFrozen, `descFrozen=${descFrozen}`);

    // F558b: dispose() isolates throwing car.remove and throwing geometry.dispose, restores hidden children
    let dispIsoOk = false;
    try {
      let reg = null, matDisposed = false;
      const hiddenChild = { name: 'box', visible: true };
      const car = {
        isGroup: true,
        userData: { wheels: [] },
        children: [hiddenChild],
        add(m) { this.children.push(m); },
        remove() { throw new Error('car_rm_boom'); }
      };
      const fakeModel = {
        scale: { setScalar() {} },
        rotation: { y: 0 },
        position: { y: 0 },
        traverse(fn) {
          fn({
            isMesh: true,
            geometry: { dispose() { throw new Error('geo_boom'); } },
            material: { map: { dispose() { throw new Error('tex_boom'); } }, dispose() { matDisposed = true; } }
          });
        }
      };
      const fakeTHREE = {
        Vector3: class { constructor() { this.x = 2; this.y = 1.5; this.z = 4; } },
        Box3: class { constructor() { this.min = { y: 0 }; } setFromObject() { return this; } getSize(v) { return v; } }
      };
      const win = { ESH_GLTF: { GLTFLoader: class { load(_u, ok) { ok({ scene: fakeModel }); } } } };
      vm.runInNewContext(src56, { window: win, THREE: fakeTHREE, YZW: { register(d) { reg = d; } }, Object, Number, Math, Array, Promise, Error });
      await reg.init({ scene: { traverse(fn) { fn(car); } } }, {});
      reg.dispose();
      dispIsoOk = matDisposed && hiddenChild.visible === true;
    } catch (_) { dispIsoOk = false; }
    check('F558b_assets_dispose_isolates_remove_and_gpu_throws', dispIsoOk, `dispIsoOk=${dispIsoOk}`);

    // F558c: init() cleans up & restores hidden children if S.car.add throws
    let addFailOk = false;
    try {
      let reg = null, modelDisposed = false;
      const hiddenChild = { name: 'box', visible: true };
      const car = {
        isGroup: true,
        userData: { wheels: [] },
        children: [hiddenChild],
        add() { throw new Error('car_add_boom'); },
        remove() {}
      };
      const fakeModel = {
        scale: { setScalar() {} },
        rotation: { y: 0 },
        position: { y: 0 },
        traverse(fn) { fn({ isMesh: true, geometry: { dispose() { modelDisposed = true; } } }); }
      };
      const fakeTHREE = {
        Vector3: class { constructor() { this.x = 2; this.y = 1.5; this.z = 4; } },
        Box3: class { constructor() { this.min = { y: 0 }; } setFromObject() { return this; } getSize(v) { return v; } }
      };
      const win = { ESH_GLTF: { GLTFLoader: class { load(_u, ok) { ok({ scene: fakeModel }); } } } };
      vm.runInNewContext(src56, { window: win, THREE: fakeTHREE, YZW: { register(d) { reg = d; } }, Object, Number, Math, Array, Promise, Error });
      try { await reg.init({ scene: { traverse(fn) { fn(car); } } }, {}); } catch (_) {}
      addFailOk = modelDisposed && hiddenChild.visible === true;
    } catch (_) { addFailOk = false; }
    check('F558c_assets_init_recovers_on_car_add_throw', addFailOk, `addFailOk=${addFailOk}`);
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R130 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
