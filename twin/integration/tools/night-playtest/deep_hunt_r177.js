'use strict';
// Deep Hunt Round 177 — F743–F746 (sky/src/time.js, sky/src/sky.js, procgen/js/capture.js, procgen/js/viewer.js)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const phase = process.argv.includes('--before') ? 'before' : 'after';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

function throwingObj(keys) {
  const o = {};
  for (const k of keys) Object.defineProperty(o, k, { enumerable: true, get() { throw new Error('boom:' + k); } });
  return o;
}

async function run() {
  const bust = '?r177=' + Date.now();
  const timeMod = await import(pathToFileURL(path.join(TWIN, 'sky/src/time.js')).href + bust);
  const skyMod = await import(pathToFileURL(path.join(TWIN, 'sky/src/sky.js')).href + bust);

  // --- F743: sky/src/time.js ---
  try {
    const a = timeMod.jdFromDate({ getTime() { throw new Error('gt boom'); } });
    const b = timeMod.jdFromDate(throwingObj(['getTime']));
    record('F743a_time_jdFromDate_throwing_getTime', a === timeMod.J2000 && b === timeMod.J2000, `a=${a} b=${b}`);
  } catch (e) {
    record('F743a_time_jdFromDate_throwing_getTime', false, 'threw: ' + e.message);
  }

  try {
    const g = timeMod.gmst(1e120);
    record('F743b_time_gmst_huge_jdUT', Number.isFinite(g) && g >= 0 && g < 360, 'gmst(1e120)=' + g);
  } catch (e) {
    record('F743b_time_gmst_huge_jdUT', false, 'threw: ' + e.message);
  }

  try {
    const jt = timeMod.jdTT(1e308);
    const ok = Number.isFinite(jt) && Math.abs(jt) <= 1.1e8;
    record('F743c_time_jdTT_extreme_bounded', ok, 'jdTT(1e308)=' + jt);
  } catch (e) {
    record('F743c_time_jdTT_extreme_bounded', false, 'threw: ' + e.message);
  }

  // --- F744: sky/src/sky.js ---
  try {
    const c = skyMod.time(throwingObj(['_ctx', 'jdUT', 'jdTT']), throwingObj(['deltaT']));
    const b = skyMod.body('Sun', c, throwingObj(['lat', 'lon', 'rc', 'rs']), throwingObj(['refraction', 'pressure', 'temperature', 'gammaDeg']));
    const ok = !!c && Number.isFinite(c.jdUT) && !!b && Number.isFinite(b.alt);
    record('F744a_sky_time_body_throwing_getters', ok, `alt=${b && b.alt}`);
  } catch (e) {
    record('F744a_sky_time_body_throwing_getters', false, 'threw: ' + e.message);
  }

  try {
    const mars = skyMod.geocentric('Mars', { jdTT: 1e120 });
    const mn = skyMod.moonGeocentric({ jdTT: 1e120 });
    const ok = !!mars && Number.isFinite(mars.ra) && Number.isFinite(mars.dec) && Number.isFinite(mars.distKm) &&
               !!mn && Number.isFinite(mn.ra) && Number.isFinite(mn.dec) && Number.isFinite(mn.distKm);
    record('F744b_sky_vsop_moon_extreme_jd', ok, `mars.ra=${mars && mars.ra} mn.dist=${mn && mn.distKm}`);
  } catch (e) {
    record('F744b_sky_vsop_moon_extreme_jd', false, 'threw: ' + e.message);
  }

  try {
    const c = skyMod.time(Date.UTC(2026, 5, 21, 12, 0, 0));
    const obs = skyMod.observer(31.8, 34.65, 20);
    const tp = skyMod.topocentric(10, 20, 1e-300, c, obs);
    const rs = skyMod.riseSet('Sun', 2461212.5, 31.8, 34.65, throwingObj(['elev', 'h0', 'dip']));
    const ok = Number.isFinite(tp.ra) && Number.isFinite(tp.alt) && !!rs && rs.rise != null;
    record('F744c_sky_topocentric_tiny_dist_riseSet_opts', ok, `tp.alt=${tp.alt} rs.rise=${rs && rs.rise}`);
  } catch (e) {
    record('F744c_sky_topocentric_tiny_dist_riseSet_opts', false, 'threw: ' + e.message);
  }

  // --- F745: procgen/js/capture.js ---
  const capSrc = fs.readFileSync(path.join(TWIN, 'procgen/js/capture.js'), 'utf8');
  function bootCapture(customEls) {
    const els = new Map();
    const mk = id => ({ id, textContent: '', className: '', width: 100, height: 100, files: [], appendChild() {}, getContext: () => null, click() {} });
    const getEl = id => {
      if (customEls && Object.prototype.hasOwnProperty.call(customEls, id)) return customEls[id];
      if (!els.has(id)) els.set(id, mk(id));
      return els.get(id);
    };
    const winListeners = new Map();
    let geoSuccess = null, geoError = null;
    const win = {
      ESH_ITM: { DECL_DEFAULT: 5, wgs84ToITM: () => [165000, 634000], iosAlpha: v => v, cameraPose: () => ({ heading: 10, pitch: 0, roll: 0 }), magToTrue: h => h },
      addEventListener(ev, fn) { winListeners.set(ev, fn); },
      removeEventListener() { throw new Error('rm boom'); },
    };
    const nav = {
      geolocation: {
        watchPosition(ok, err) { geoSuccess = ok; geoError = err; return 1; },
        clearWatch() { throw new Error('cw boom'); },
      },
    };
    const sb = {
      window: win,
      document: { getElementById: getEl, createElement: () => mk('dyn') },
      navigator: nav,
      localStorage: { getItem: () => '0', setItem() {} },
      URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} },
      Blob: class { constructor(a) { this.a = a; } },
      File: class { constructor(a, n) { this.a = a; this.name = n; } },
      performance: { now: () => 0 },
      setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
      Date, Math, Number, String, Array, Object, Uint8Array, Promise, console,
    };
    vm.runInNewContext(capSrc, sb);
    return { els, winListeners, getGeo: () => ({ ok: geoSuccess, err: geoError }) };
  }

  try {
    const env = bootCapture();
    env.els.get('perm').onclick();
    const { ok: geoOk, err: geoErr } = env.getGeo();
    geoOk({ coords: { latitude: null, longitude: NaN, accuracy: NaN }, timestamp: 0 });
    geoOk(null);
    geoErr(null);
    record('F745a_capture_geo_malformed_coords_null_err', true, 'watchPosition callbacks survive malformed coords & null err');
  } catch (e) {
    record('F745a_capture_geo_malformed_coords_null_err', false, 'threw: ' + e.message);
  }

  try {
    const env = bootCapture();
    env.els.get('perm').onclick();
    await new Promise(r => setTimeout(r, 10));
    const onOri = env.winListeners.get('deviceorientation') || env.winListeners.get('deviceorientationabsolute');
    onOri(null);
    onOri(throwingObj(['alpha', 'beta', 'gamma', 'webkitCompassHeading', 'absolute', 'type']));
    record('F745b_capture_ori_null_and_throwing_getters', true, 'onOri survives null & throwing getters');
  } catch (e) {
    record('F745b_capture_ori_null_and_throwing_getters', false, 'threw: ' + e.message);
  }

  try {
    let unhandled = 0;
    const onU = () => { unhandled++; };
    process.on('unhandledRejection', onU);
    const env = bootCapture({ last: null });
    const fileEl = env.els.get('file');
    fileEl.files = [{ arrayBuffer: () => Promise.reject(new Error('read fail')), type: 'image/jpeg' }];
    await fileEl.onchange();
    fileEl.files = [{ arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)), type: 'image/jpeg' }];
    await fileEl.onchange();
    const onPh = env.winListeners.get('pagehide');
    onPh();
    await new Promise(r => setTimeout(r, 15));
    process.removeListener('unhandledRejection', onU);
    record('F745c_capture_file_reject_missing_last_pagehide', unhandled === 0, 'unhandled=' + unhandled);
  } catch (e) {
    record('F745c_capture_file_reject_missing_last_pagehide', false, 'threw: ' + e.message);
  }

  // --- F746: procgen/js/viewer.js ---
  const viewSrc = fs.readFileSync(path.join(TWIN, 'procgen/js/viewer.js'), 'utf8');
  // F746a: discByBld uses Object.create(null) (no prototype collision on 'toString') & buildInstances guards null 2d context
  {
    const hasNullProto = /const\s+discByBld\s*=\s*Object\.create\(null\)/.test(viewSrc);
    const hasOwnProv = /Object\.prototype\.hasOwnProperty\.call\(PROVCLS/.test(viewSrc);
    const hasNullCx = /const\s+cx\s*=\s*cv\.getContext\('2d'\);\s*if\s*\(cx\)/.test(viewSrc);
    record('F746a_viewer_null_proto_and_2d_ctx_guard', hasNullProto && hasOwnProv && hasNullCx, `nullProto=${hasNullProto} ownProv=${hasOwnProv} nullCx=${hasNullCx}`);
  }

  // F746b: pagehide cleanup + isolated disposeGroup
  {
    const hasPh = /addEventListener\(['"]pagehide['"]/.test(viewSrc) && /R\.dispose\(\)/.test(viewSrc) && /cancelAnimationFrame/.test(viewSrc);
    const hasIsoDisp = /function\s+disposeGroup\(grp\)\s*\{[\s\S]{0,420}try\s*\{[\s\S]{0,120}\.dispose\(\)/.test(viewSrc);
    record('F746b_viewer_pagehide_and_isolated_disposeGroup', hasPh && hasIsoDisp, `pagehide=${hasPh} isoDisp=${hasIsoDisp}`);
  }

  // F746c: non-writable window.__triBudget / __perf / __bench / __ready / __glb / __err guarded
  {
    const guarded = /try\s*\{\s*window\.__triBudget\s*=/.test(viewSrc) &&
                    /try\s*\{\s*window\.__perf\s*=/.test(viewSrc) &&
                    /try\s*\{\s*window\.__ready\s*=/.test(viewSrc);
    record('F746c_viewer_nonwritable_window_globals', guarded, 'window globals guarded=' + guarded);
  }

  if (phase === 'after') {
    const { chromium } = findPW();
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
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errs = [];
      page.on('pageerror', e => errs.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
      await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
      await page.screenshot({ path: path.join(SHOTS, 'dh177_world_after.jpg'), type: 'jpeg', quality: 80 });
      record('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const total = results.length;
  console.log(`\n=== DEEP HUNT R177 (${phase}): ${passed}/${total} ===`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R177_RESULTS.json'), JSON.stringify({ round: 177, phase, passed, total, checks: results }, null, 2));
  process.exit(phase === 'after' && passed < total ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
