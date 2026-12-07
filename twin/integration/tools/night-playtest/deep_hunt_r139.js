#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const PREVIEW = path.join(TWIN, 'preview/world');
const LAB = path.join(WORLD, 'adapters/lab');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R139_RESULTS.json');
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
    await page.screenshot({ path: path.join(SHOTS, 'dh139_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F591: 60-kav.js ----
  {
    const src = fs.readFileSync(path.join(LAB, '60-kav.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;
    try {
      const defs = [];
      vm.runInNewContext(src, { YZW: { register(d) { defs.push(d); } }, THREE: {}, window: {}, location: { get search() { throw new Error('loc'); } }, URLSearchParams, console, Object, Math, Array, Number, String, isFinite, Promise });
      await defs[0].init({ scene: { add() {} } });
      aOk = true;
    } catch (_) {}
    check('F591a_kav_throwing_location_and_partial_three_safe', aOk, `aOk=${aOk}`);

    try {
      const cr = []; const T = makeTHREE(cr);
      const defs = [];
      const frzW = Object.freeze({ W27: { toScene: () => ({ x: 0, z: 0 }), H: () => 0 } });
      vm.runInNewContext(src, {
        YZW: { register(d) { defs.push(d); } }, THREE: T, window: frzW, location: { search: '' }, URLSearchParams,
        fetch: async () => ({ ok: true, json: async () => ({ ok: true, kav: { x: Symbol('x'), y: 0 }, home: { x: 0, y: Symbol('y') }, children: [{ x: Symbol('c'), y: 0 }], log: [{ msg: Symbol('m') }] }) }),
        console, Object, Math, Array, Number, String, isFinite, Promise
      });
      const sc = new T.Group();
      const { init, update, dispose, hudPanels } = defs[0];
      await init({ scene: sc });
      await init({ scene: sc });
      update(0.016, { scene: sc, camera: { position: { y: 5 } } });
      const el = { textContent: '' };
      hudPanels[0].render(el);
      dispose({ scene: sc });
      bOk = sc.children.length === 0 && !el.textContent.includes('Symbol');
    } catch (_) {}
    check('F591b_kav_symbol_unbound_init_and_frozen_window', bOk, `bOk=${bOk}`);

    try {
      const cr = []; const T = makeTHREE(cr);
      const defs = [];
      vm.runInNewContext(src, {
        YZW: { register(d) { defs.push(d); } }, THREE: T, window: {}, location: { search: '' }, URLSearchParams,
        fetch: async () => ({ ok: false }), console, Object, Math, Array, Number, String, isFinite, Promise
      });
      const sc = new T.Group();
      await defs[0].init({ scene: sc });
      sc.children[0].parent = { remove() { throw new Error('rm'); } };
      sc.children[0].geometry.dispose = () => { throw new Error('g'); };
      defs[0].dispose({ scene: sc });
      defs[0].dispose({ scene: sc });
      const mats = cr.filter(c => c.name.includes('Material'));
      cOk = mats.length > 0 && mats.every(c => c.obj.disposed);
    } catch (_) {}
    check('F591c_kav_dispose_isolated_against_throws', cOk, `cOk=${cOk}`);
  }

  // ---- F592: 19-sean-heights.js ----
  {
    const src = fs.readFileSync(path.join(LAB, '19-sean-heights.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;
    try {
      const frzW = Object.freeze({});
      vm.runInNewContext(src, { window: frzW, location: { search: '' }, URLSearchParams, Object, Math, Array });
      const badW = { get YZ_BOVR() { throw new Error('bovr'); }, get YZ_SEAN_HEIGHTS() { throw new Error('sh'); } };
      vm.runInNewContext(src, { window: badW, location: { search: '' }, URLSearchParams, Object, Math, Array });
      aOk = true;
    } catch (_) {}
    check('F592a_sean_heights_frozen_and_throwing_window_safe', aOk, `aOk=${aOk}`);

    try {
      const w = {};
      vm.runInNewContext(src, { window: w, location: { search: '' }, URLSearchParams, Object, Math, Array });
      bOk = !!w.YZ_SEAN_HEIGHTS && Object.isFrozen(w.YZ_SEAN_HEIGHTS) && w.YZ_SEAN_HEIGHTS.count > 4000;
    } catch (_) {}
    check('F592b_sean_heights_metadata_frozen', bOk, `bOk=${bOk}`);

    try {
      const w = { YZ_BOVR: { w100406021: { h: 99, src: 'M' } } };
      vm.runInNewContext(src, { window: w, location: { search: '' }, URLSearchParams, Object, Math, Array });
      cOk = w.YZ_BOVR.w100406021.h === 99 && !!w.YZ_BOVR.w100406023 && Object.isFrozen(w.YZ_BOVR.w100406023);
    } catch (_) {}
    check('F592c_sean_heights_preserves_existing_and_freezes_entries', cOk, `cOk=${cOk}`);
  }

  // ---- F593: mods/plugins/buildings/dept/typology.js (x2 preview) ----
  {
    const p1 = path.join(WORLD, 'mods/plugins/buildings/dept/typology.js');
    const p2 = path.join(PREVIEW, 'mods/plugins/buildings/dept/typology.js');
    const s1 = fs.readFileSync(p1, 'utf8'), s2 = fs.readFileSync(p2, 'utf8');
    delete require.cache[require.resolve(p1)];
    const ty = require(p1);
    const aOk = Object.isFrozen(ty) && Object.isFrozen(ty.T) && Object.isFrozen(ty.T_HE) && Object.isFrozen(ty.MAT)
      && Object.isFrozen(ty.FACADE) && Object.isFrozen(ty.FACADE[ty.T.VILLA]) && Object.isFrozen(ty.LOD) && Object.isFrozen(ty.LIT);
    check('F593a_dept_typology_deep_frozen', aOk, `aOk=${aOk}`);

    let bOk = false;
    try {
      const c = ty.classify({ area: Symbol('a'), floors: Symbol('f'), h: Symbol('h'), len: Symbol('l'), wid: Symbol('w') });
      const cl = ty.clutterOn(Symbol('d'), false);
      const sd = ty.seedOf(Symbol('id'));
      const rk = ty.roofKit(ty.T.BLOCK, Symbol('f'), Symbol('a'), Symbol('h'), Symbol('s'));
      bOk = !!c && typeof c.code === 'number' && cl === false && Number.isFinite(sd) && rk && rk.solar === 0;
    } catch (_) {}
    check('F593b_dept_typology_symbol_safe', bOk, `bOk=${bOk}`);

    let cOk = false;
    try {
      const frz = Object.freeze({});
      vm.runInNewContext(s1, { self: frz, Object, Math, Array, Set, Number, String, isFinite, RegExp });
      vm.runInNewContext(s1, { self: undefined, Object, Math, Array, Set, Number, String, isFinite, RegExp });
      cOk = s1 === s2;
    } catch (_) {}
    check('F593c_dept_typology_frozen_root_and_preview_parity', cOk, `cOk=${cOk} eq=${s1 === s2}`);
  }

  // ---- F594: mods/plugins/buildings/dept/landmarks.js (x2 preview) ----
  {
    const p1 = path.join(WORLD, 'mods/plugins/buildings/dept/landmarks.js');
    const p2 = path.join(PREVIEW, 'mods/plugins/buildings/dept/landmarks.js');
    const s1 = fs.readFileSync(p1, 'utf8'), s2 = fs.readFileSync(p2, 'utf8');
    delete require.cache[require.resolve(p1)];
    const lm = require(p1);
    const aOk = Object.isFrozen(lm) && Object.isFrozen(lm.GEOREF) && Object.isFrozen(lm.ON_TILE)
      && Object.isFrozen(lm.ON_TILE[0]) && Object.isFrozen(lm.STANDALONE) && Object.isFrozen(lm.STANDALONE[0])
      && Object.isFrozen(lm.BY_POINT) && Object.isFrozen(lm.BY_POINT[0]);
    check('F594a_dept_landmarks_deep_frozen', aOk, `aOk=${aOk}`);

    let bOk = false;
    try {
      const badObj = { toString() { throw new Error('ts'); } };
      const badH = { get h() { throw new Error('h'); }, get floors() { throw new Error('f'); } };
      const l = lm.landmarkOf(Symbol('x'));
      const l2 = lm.landmarkOf(badObj);
      const ts = lm.toSample([Symbol('e'), Symbol('n')]);
      const th = lm.targetHeight(badH);
      bOk = l === null && l2 === null && Array.isArray(ts) && ts[0] === 0 && th === null;
    } catch (_) {}
    check('F594b_dept_landmarks_symbol_safe', bOk, `bOk=${bOk}`);

    let cOk = false;
    try {
      const frz = Object.freeze({});
      vm.runInNewContext(s1, { self: frz, Object, Math, Array, Map, Number, String, isFinite });
      cOk = s1 === s2;
    } catch (_) {}
    check('F594c_dept_landmarks_frozen_root_and_preview_parity', cOk, `cOk=${cOk} eq=${s1 === s2}`);
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R139 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
