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
const PREVIEW = path.join(TWIN, 'preview/world');
const LAB = path.join(WORLD, 'adapters/lab');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R136_RESULTS.json');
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

function loadLab(file, THREE, win, doc) {
  const src = fs.readFileSync(path.join(LAB, file), 'utf8');
  const defs = [];
  const YZW = { register(d) { defs.push(d); } };
  vm.runInNewContext(src, { THREE, YZW, window: win, document: doc, Uint8Array, console, Object, Math, Array, Set, Number, String, isFinite });
  return defs[0];
}

function testLabWithTex(tag, file) {
  let aOk = false;
  try {
    const d1 = loadLab(file, {}, {}, undefined);
    d1.init({ scene: { add() {} } });
    const badWin = { get YZW_placeITM() { throw new Error('win_boom'); } };
    const created = [];
    const T = makeTHREE(created);
    const d2 = loadLab(file, T, badWin, { createElement() { throw new Error('dom_boom'); } });
    const scene = new T.Group();
    const { init, dispose } = d2;
    init({ scene });
    init({ scene });
    dispose({ scene });
    aOk = scene.children.length === 0 && created.length > 0 && created.every(c => c.obj.disposed);
  } catch (_) { aOk = false; }
  check(`${tag}a_partial_three_dom_and_unbound_init`, aOk, `aOk=${aOk}`);

  let bOk = false;
  try {
    const created = [];
    const T = makeTHREE(created);
    const d = loadLab(file, T, { YZW_placeITM() { throw new Error('place_boom'); } }, undefined);
    const scene = new T.Group();
    d.init({ scene });
    d.dispose({ scene });
    bOk = created.length > 0 && created.every(c => c.obj.disposed) && scene.children.length === 0;
  } catch (_) { bOk = false; }
  check(`${tag}b_placement_throw_frees_gpu`, bOk, `bOk=${bOk}`);

  let cOk = false;
  try {
    const created = [];
    const T = makeTHREE(created);
    const d = loadLab(file, T, {}, undefined);
    const scene = new T.Group();
    d.init({ scene });
    const grp = scene.children[0];
    grp.userData = Object.freeze({});
    grp.parent = { remove() { throw new Error('rm_boom'); } };
    let geoHit = false;
    for (const c of created) {
      if (c.name.includes('Geometry') && !geoHit) {
        geoHit = true;
        c.obj.dispose = () => { throw new Error('geo_boom'); };
      }
    }
    d.dispose({ scene });
    d.dispose({ scene });
    const mats = created.filter(c => c.name.includes('Material'));
    cOk = mats.length > 0 && mats.every(c => c.obj.disposed);
  } catch (_) { cOk = false; }
  check(`${tag}c_dispose_isolated_against_throws_and_frozen_userdata`, cOk, `cOk=${cOk}`);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh136_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F579: audio-core.js (x3) ----
  {
    const p1 = path.join(TWIN, 'audio/audio-core.js');
    const p2 = path.join(WORLD, 'mods/audio/audio-core.js');
    const p3 = path.join(PREVIEW, 'mods/audio/audio-core.js');
    const mod = await import(pathToFileURL(p2).href + '?t=' + Date.now());
    const frozen = Object.isFrozen(mod.MODES) && Object.isFrozen(mod.MODE_ALIAS)
      && Object.isFrozen(mod.VEHICLE_SPATIAL) && Object.isFrozen(mod.VEHICLE_SPATIAL.car)
      && Object.isFrozen(mod.CAR) && Object.isFrozen(mod.CAR.gears)
      && Object.isFrozen(mod.HELI) && Object.isFrozen(mod.DRONE) && Object.isFrozen(mod.BOAT)
      && Object.isFrozen(mod.SURFACES) && Object.isFrozen(mod.SURFACES.asphalt)
      && Object.isFrozen(mod.BUSES) && Object.isFrozen(mod.SHABBAT_ALLOWED);
    check('F579a_audio_core_constants_deep_frozen', frozen, `frozen=${frozen}`);

    let symOk = false;
    try {
      const r = mod.rng(Symbol('x'))();
      const w = mod.waveParams(Symbol('x'));
      const st = mod.strideLength(Symbol('x'));
      const dp = mod.dopplerFactor({ x: Symbol('x'), y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
      const cl = mod.clamp(Symbol('x'), 0, 1);
      const sn = mod.smoothNoise(Symbol('s'))(Symbol('t'));
      symOk = Number.isFinite(r) && w.gain === 0 && Number.isFinite(st) && dp === 1 && cl === 0 && Number.isFinite(sn);
    } catch (_) { symOk = false; }
    check('F579b_audio_core_symbol_math_safe', symOk, `symOk=${symOk}`);

    const s1 = fs.readFileSync(p1, 'utf8'), s2 = fs.readFileSync(p2, 'utf8'), s3 = fs.readFileSync(p3, 'utf8');
    let occOk = false;
    try {
      const n = mod.countOccluders({ x: 0, y: 1, z: 0 }, { x: 10, y: 1, z: 0 }, [{ minx: 2, maxx: 6, minz: -2, maxz: 2, top: 20, p: [Symbol('x'), 0, 5, 0, 5, 5], n: 3 }]);
      occOk = Number.isFinite(n);
    } catch (_) { occOk = false; }
    check('F579c_audio_core_occluders_symbol_and_triple_parity', occOk && s1 === s2 && s2 === s3, `occOk=${occOk} p1==p2:${s1 === s2} p2==p3:${s2 === s3}`);
  }

  // ---- F580: scan/scan_sw.js ----
  {
    const swSrc = fs.readFileSync(path.join(TWIN, 'scan/scan_sw.js'), 'utf8');
    const listeners = {};
    const calls = [];
    const ctx = vm.createContext({
      self: {
        location: { origin: 'https://scan.esh27.com' },
        addEventListener(t, fn) { listeners[t] = fn; },
        skipWaiting() {},
        clients: { claim() { return Promise.resolve(); }, matchAll() { return Promise.reject(new Error('clients_boom')); } }
      },
      URL, atob, btoa, encodeURIComponent, Uint8Array, Promise, Date, String, JSON, Object, Math, Error, parseInt,
      fetch: async (u, opt) => { calls.push({ u, opt }); return { ok: true, status: 200 }; }
    });
    vm.runInContext(swSrc, ctx);

    // F580a: Symbol safety in itemSession & uploadOne (no 'Symbol(...)' leaked into URL/headers)
    let symOk = false;
    try {
      const s = ctx.itemSession({ id: Symbol('id'), session: Symbol('s') });
      const jpg = 'data:image/jpeg;base64,' + Buffer.from('abc').toString('base64');
      const res = await ctx.uploadOne({ id: Symbol('id'), name: Symbol('n'), dataUrl: jpg, meta: {} }, Symbol('k'), Symbol('l'));
      const u = calls[0] && new URL(calls[0].u);
      const qd = calls[0] && calls[0].opt && calls[0].opt.headers && calls[0].opt.headers['X-Queue-Depth'];
      const xk = calls[0] && calls[0].opt && calls[0].opt.headers && calls[0].opt.headers['X-Key'];
      symOk = typeof s === 'string' && !s.includes('Symbol') && res && res.ok === true
        && !!u && u.searchParams.get('name') === 'frame.jpg' && qd === '0' && xk === undefined;
    } catch (_) { symOk = false; }
    check('F580a_scan_sw_symbol_safe_session_and_upload', symOk, `symOk=${symOk}`);

    // F580b: null/malformed SW lifecycle events do not throw
    let evOk = false;
    try {
      listeners.install(null);
      listeners.activate(null);
      listeners.activate({});
      listeners.sync(null);
      listeners.sync({ tag: 'esh27-upload' });
      evOk = true;
    } catch (_) { evOk = false; }
    check('F580b_scan_sw_null_events_safe', evOk, `evOk=${evOk}`);

    // F580c: pageIsVisible survives throwing clients.matchAll & readKey survives missing indexedDB
    let resilientOk = false;
    try {
      const vis = await ctx.pageIsVisible();
      const k = await ctx.readKey();
      resilientOk = vis === false && k === '';
    } catch (_) { resilientOk = false; }
    check('F580c_scan_sw_clients_and_idb_resilience', resilientOk, `resilientOk=${resilientOk}`);
  }

  // ---- F581 & F582: 70-lighthouse & 77-givat-yona-graffiti-wall ----
  testLabWithTex('F581_lighthouse', '70-lighthouse.js');
  testLabWithTex('F582_graffiti_wall', '77-givat-yona-graffiti-wall.js');

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  console.log(`\nDEEP_HUNT_R136 (${PHASE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ phase: PHASE, passed, failed, total: checks.length, checks }, null, 2));
  process.exit(failed === 0 ? 0 : 1);
})();
