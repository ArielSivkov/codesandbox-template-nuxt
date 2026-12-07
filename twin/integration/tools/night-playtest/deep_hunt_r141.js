#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R141_RESULTS.json');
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
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
    await page.waitForTimeout(2500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh141_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F599: servers/esh27-scan-hq/worker.js ----
  {
    const mod = (await import(pathToFileURL(path.join(TWIN, 'servers/esh27-scan-hq/worker.js')).href + '?t=' + Date.now())).default;
    let aOk = false, bOk = false, cOk = false;
    try {
      const r1 = await mod.fetch(null, {});
      const r2 = await mod.fetch({ url: 'bad-url', method: 'GET', headers: new Headers() }, {});
      aOk = r1.status === 400 && r2.status === 400;
    } catch (_) {}
    check('F599a_scan_hq_null_and_bad_req_400', aOk, `aOk=${aOk}`);

    try {
      const r1 = await mod.fetch(new Request('https://hq.esh27.com/health', { method: 'POST' }), {});
      const r2 = await mod.fetch(new Request('https://hq.esh27.com/health', { method: 'GET' }), {});
      bOk = r1.status === 405 && r2.status === 200;
    } catch (_) {}
    check('F599b_scan_hq_health_method_405', bOk, `bOk=${bOk}`);

    try {
      let abCalled = false;
      const key = 'H'.repeat(40);
      const fakeDb = { prepare() { return { bind() { return this; }, run: async () => ({}) }; } };
      const fakeReq = {
        url: 'https://hq.esh27.com/api/chunk?session=hq_test&name=p1.jpg&idx=0&total=1',
        method: 'POST',
        headers: new Headers({ 'X-Key': key, 'Content-Length': '99999999' }),
        arrayBuffer: async () => { abCalled = true; return new ArrayBuffer(10); }
      };
      const r = await mod.fetch(fakeReq, { HQ_KEY: key, DB: fakeDb });
      cOk = r.status === 413 && !abCalled;
    } catch (_) {}
    check('F599c_scan_hq_chunk_prechecks_content_length', cOk, `cOk=${cOk}`);
  }

  // ---- F600: lab/ariel-car-g4/57-ariel-car-g4.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'lab/ariel-car-g4/57-ariel-car-g4.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;
    try {
      const defs = [];
      const badLoc = { get search() { throw new Error('loc'); } };
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: {}, location: badLoc, window: {}, console, Object, Math, Array, Set, Number, String, Float32Array, Uint8Array, isFinite });
      const { init, update, dispose } = defs[0];
      init({ S: { car: { children: [], add() {}, remove() {} } } });
      update();
      dispose();
      aOk = true;
    } catch (_) {}
    check('F600a_ariel_car_g4_throwing_location_partial_three_unbound_init', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const modObj = { exports: {} };
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: {}, module: modObj, exports: modObj.exports, window: {}, console, Object, Math, Array, Set, Number, String, Float32Array, Uint8Array, isFinite });
      bOk = modObj.exports.build() === null;
    } catch (_) {}
    check('F600b_ariel_car_g4_build_partial_three_returns_null', bOk, `bOk=${bOk}`);

    try {
      const defs = [];
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: undefined, window: {}, console, Object, Math, Array, Set, Number, String, Float32Array, Uint8Array, isFinite });
      const frzW = Object.freeze({ arielCar: { plate: 'x' } });
      defs[0].init(frzW);
      defs[0].dispose();
      // Also test isolated dispose inside source (per-resource try/catch)
      const disp = src.slice(src.indexOf('dispose()'));
      cOk = /try\s*\{[\s\S]*?o\.geometry\.dispose/.test(disp) && /try\s*\{[\s\S]*?delete activeWorld\.arielCar/.test(disp);
    } catch (_) {}
    check('F600c_ariel_car_g4_dispose_isolated_and_frozen_world_safe', cOk, `cOk=${cOk}`);
  }

  // ---- F601: lab/ariel-car-v3/57-ariel-car-v3.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'lab/ariel-car-v3/57-ariel-car-v3.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;
    try {
      const frzRoot = Object.freeze({});
      const defs = [];
      vm.runInNewContext(src, { globalThis: frzRoot, YZW: { register(d) { defs.push(d); } }, THREE: {}, console, Object, Math, Array, Set, Map, Number, String, Float32Array, Uint8Array, isFinite });
      aOk = true;
    } catch (_) {}
    check('F601a_ariel_car_v3_frozen_root_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const gt = {};
      vm.runInNewContext(src, { globalThis: gt, YZW: { register(d) { defs.push(d); } }, THREE: {}, console, Object, Math, Array, Set, Map, Number, String, Float32Array, Uint8Array, isFinite });
      const car = { isGroup: true, userData: { wheels: [] }, children: [], add() {}, remove() {} };
      const { init, dispose } = defs[0];
      init({ scene: { traverse(fn) { fn(car); } } });
      dispose();
      bOk = !!gt.ESHArielCar57 && gt.ESHArielCar57.signedVolume({ attributes: { position: { count: 3, getX: () => Symbol('x'), getY: () => 0, getZ: () => 0 } } }) === 0;
    } catch (_) {}
    check('F601b_ariel_car_v3_partial_three_unbound_init_and_symbol_volume', bOk, `bOk=${bOk}`);

    try {
      const disp = src.slice(src.indexOf('dispose()'));
      cOk = /try\s*\{[\s\S]*?o\.geometry\.dispose/.test(disp) && /try\s*\{[\s\S]*?delete S\.world\.arielCar/.test(disp) && !/if\s*\(\s*S\.model\s*\)\s*this\.dispose\(\)/.test(src);
    } catch (_) {}
    check('F601c_ariel_car_v3_dispose_isolated_and_no_unbound_this_dispose', cOk, `cOk=${cOk}`);
  }

  // ---- F602: lab/ariel-car-v2/57-ariel-car-v2.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'lab/ariel-car-v2/57-ariel-car-v2.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;
    try {
      const defs = [];
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: {}, console, Object, Math, Array, Set, Number, String, Float32Array, Uint8Array, isFinite });
      const car = { isGroup: true, userData: { wheels: [] }, children: [], add() {}, remove() {} };
      const { init, dispose } = defs[0];
      init({ scene: { traverse(fn) { fn(car); } } });
      dispose();
      aOk = true;
    } catch (_) {}
    check('F602a_ariel_car_v2_partial_three_and_unbound_init_safe', aOk, `aOk=${aOk}`);

    try {
      const disp = src.slice(src.indexOf('dispose()'));
      bOk = /try\s*\{[\s\S]*?o\.geometry\.dispose/.test(disp) && /try\s*\{[\s\S]*?delete S\.world\.arielCar/.test(disp) && !/if\s*\(\s*S\.model\s*\)\s*this\.dispose\(\)/.test(src);
    } catch (_) {}
    check('F602b_ariel_car_v2_dispose_isolated_and_no_unbound_this_dispose', bOk, `bOk=${bOk}`);

    try {
      const T = makeTHREE([]);
      const defs = [];
      const badDoc = { createElement() { throw new Error('dom'); } };
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: T, document: badDoc, console, Object, Math, Array, Set, Number, String, Float32Array, Uint8Array, isFinite });
      const car = { isGroup: true, userData: { wheels: [] }, children: [], add() { throw new Error('add_boom'); }, remove() {} };
      defs[0].init({ scene: { traverse(fn) { fn(car); } } });
      defs[0].dispose();
      cOk = true;
    } catch (_) {}
    check('F602c_ariel_car_v2_throwing_dom_and_car_add_safe', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R141 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
