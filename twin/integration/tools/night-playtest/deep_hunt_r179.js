'use strict';
// Deep Hunt Round 179 — F751–F754 (scan/measure.js, scan/measure-site.js, scan/scan_sw.js, servers/esh27-mp/worker.js)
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

function loadMeasure(relPath, extraEls = {}) {
  const src = fs.readFileSync(path.join(TWIN, relPath), 'utf8');
  const els = new Map();
  const listeners = new Map();
  const mkEl = id => {
    const el = {
      id, value: id === 'mCam' ? '1.5' : id === 'mF' ? '26' : id === 'mW' || id === 'mH' ? '30' : '0',
      textContent: '', innerHTML: '', className: '', hidden: false,
      clientWidth: 400, width: 400, height: 300, style: {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
      getContext: () => ({ setTransform() {}, drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, arc() {}, fill() {}, fillText() {}, setLineDash() {}, clearRect() {}, save() {}, restore() {}, clip() {} }),
      addEventListener(ev, fn) { listeners.set(id + ':' + ev, fn); },
      querySelectorAll: () => [],
      parentNode: { insertBefore() {} },
    };
    return el;
  };
  const getEl = id => {
    if (Object.prototype.hasOwnProperty.call(extraEls, id)) return extraEls[id];
    if (!els.has(id)) els.set(id, mkEl(id));
    return els.get(id);
  };
  const win = {
    addEventListener() {}, removeEventListener() {},
    __esh27sensors: () => ({ tilt: { pitch: 90 } }),
  };
  const sb = {
    window: win,
    document: {
      getElementById: getEl,
      createElement: () => mkEl('dyn'),
      querySelector: () => mkEl('main'),
      head: { appendChild() {} },
    },
    localStorage: { getItem: () => '{}', setItem() {} },
    devicePixelRatio: 1,
    Math, Number, Array, Object, String, Date, JSON, isFinite, parseFloat, parseInt, console,
  };
  vm.runInNewContext(src, sb);
  return { api: win.__esh27measure, els, listeners, win };
}

async function run() {
  const bust = '?r179=' + Date.now();

  // --- F751: scan/measure.js ---
  try {
    const { api } = loadMeasure('scan/measure.js');
    const h = api.homog([throwingObj(['0', '1']), [1, 0], [1, 1], [0, 1]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const a = api.apply([1, 0, 0, 0, 1, 0, 0, 0, 1], throwingObj(['0', '1']));
    const a2 = api.apply(throwingObj(['0', '6']), [1, 1]);
    record('F751a_measure_homog_apply_throwing_getters', h === null && a === null && a2 === null, `h=${h} a=${a} a2=${a2}`);
  } catch (e) {
    record('F751a_measure_homog_apply_throwing_getters', false, 'threw: ' + e.message);
  }

  try {
    const { api, els } = loadMeasure('scan/measure.js');
    els.get('mSigTap').value = '0.001'; els.get('mCams').value = '0'; els.get('mFs').value = '0';
    api.M.iw = 1000; api.M.ih = 1000; api.M.f35 = 26; api.M.mode = 'height';
    // Horizon below center (pitch < 0) + top point far above center -> aT > pi/2 -> tan(aT) flips sign (bogus negative height!)
    api.M.pts = [[500, 800], [500, 900], [500, -5000]];
    const r = api.computeHeight();
    const row = r && r.rows && r.rows[0];
    const ok = !row || !row.H || (Number.isFinite(row.H.m) && row.H.m > 0 && row.H.m < 1e6);
    record('F751b_measure_computeHeight_tan_blowup', ok, 'row=' + JSON.stringify(row));
  } catch (e) {
    record('F751b_measure_computeHeight_tan_blowup', false, 'threw: ' + e.message);
  }

  try {
    const { api, listeners } = loadMeasure('scan/measure.js', { mHint: null, mLoupe: null });
    api.M.img = { width: 100, height: 100 }; api.M.iw = 100; api.M.ih = 100;
    const down = listeners.get('mCv:touchstart');
    down({ preventDefault() {}, touches: [] });
    record('F751c_measure_empty_touches_and_missing_hint', true, 'down() survived empty touches & missing mHint/mLoupe');
  } catch (e) {
    record('F751c_measure_empty_touches_and_missing_hint', false, 'threw: ' + e.message);
  }

  // --- F752: scan/measure-site.js ---
  try {
    const { api } = loadMeasure('scan/measure-site.js');
    const h = api.homog([throwingObj(['0', '1']), [1, 0], [1, 1], [0, 1]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const a = api.apply([1, 0, 0, 0, 1, 0, 0, 0, 1], throwingObj(['0', '1']));
    record('F752a_measure_site_homog_apply_throwing_getters', h === null && a === null, `h=${h} a=${a}`);
  } catch (e) {
    record('F752a_measure_site_homog_apply_throwing_getters', false, 'threw: ' + e.message);
  }

  try {
    const { api, els } = loadMeasure('scan/measure-site.js');
    els.get('mSigTap').value = '0.001'; els.get('mCams').value = '0'; els.get('mFs').value = '0';
    api.M.iw = 1000; api.M.ih = 1000; api.M.f35 = 26; api.M.mode = 'height';
    api.M.pts = [[500, 800], [500, 900], [500, -5000]];
    const r = api.computeHeight();
    const row = r && r.rows && r.rows[0];
    const ok = !row || !row.H || (Number.isFinite(row.H.m) && row.H.m > 0 && row.H.m < 1e6);
    record('F752b_measure_site_computeHeight_tan_blowup', ok, 'row=' + JSON.stringify(row));
  } catch (e) {
    record('F752b_measure_site_computeHeight_tan_blowup', false, 'threw: ' + e.message);
  }

  try {
    const { api, els, listeners } = loadMeasure('scan/measure-site.js', { mHint: null, mLoupe: null });
    api.M.img = { width: 100, height: 100 }; api.M.iw = 100; api.M.ih = 100;
    const down = listeners.get('mCv:touchstart');
    down({ preventDefault() {}, touches: [] });
    // Trigger mAutoH with pitch=90° (tan(90°) = 1.63e16!)
    const autoH = els.get('mAutoH');
    autoH.onclick();
    const y = api.M.pts[0] && api.M.pts[0][1];
    const ok = Number.isFinite(y) && Math.abs(y) < 1e6;
    record('F752c_measure_site_autoH_pitch90_and_empty_touches', ok, 'autoH y=' + y);
  } catch (e) {
    record('F752c_measure_site_autoH_pitch90_and_empty_touches', false, 'threw: ' + e.message);
  }

  // --- F753: scan/scan_sw.js ---
  const swSrc = fs.readFileSync(path.join(TWIN, 'scan/scan_sw.js'), 'utf8');
  function loadSw(overrides = {}) {
    const sb = Object.assign({
      self: { location: { origin: 'null' }, addEventListener() {}, clients: { matchAll: async () => [] }, registration: { sync: { register: () => Promise.reject(new Error('sync reg fail')) } } },
      URL, Uint8Array, Promise, Date, Math, Number, String, Array, Object, JSON, RegExp, Error,
      atob: s => Buffer.from(s, 'base64').toString('binary'),
      btoa: s => Buffer.from(s, 'binary').toString('base64'),
      encodeURIComponent, parseInt, console,
      fetch: async (href) => ({ ok: true, status: 200, href }),
    }, overrides);
    vm.runInNewContext(swSrc, sb);
    return sb;
  }

  try {
    const sw = loadSw();
    let reqRejected = false;
    try { await sw.reqP(null); } catch (_) { reqRejected = true; }
    const sess = sw.itemSession(throwingObj(['session', 'meta', 'id']));
    const ok = reqRejected && typeof sess === 'string' && sess.startsWith('bg_');
    record('F753a_scansw_reqP_null_and_itemSession_getters', ok, `reqRej=${reqRejected} sess=${sess}`);
  } catch (e) {
    record('F753a_scansw_reqP_null_and_itemSession_getters', false, 'threw: ' + e.message);
  }

  try {
    let fetchedUrl = null;
    const sw = loadSw({ fetch: async (href) => { fetchedUrl = href; return { ok: true, status: 200 }; } });
    const res = await sw.uploadOne({ id: '1', dataUrl: 'data:image/jpeg;base64,AQID', meta: {} }, 'k1', 2);
    const ok = !!res && res.ok === true && typeof fetchedUrl === 'string' && fetchedUrl.startsWith('https://scan.esh27.com/api/upload');
    record('F753b_scansw_uploadOne_opaque_null_origin', ok, 'fetchedUrl=' + fetchedUrl);
  } catch (e) {
    record('F753b_scansw_uploadOne_opaque_null_origin', false, 'threw: ' + e.message);
  }

  try {
    let closed = false;
    const mkReq = (val, err) => {
      const r = {};
      setTimeout(() => { if (err) { r.error = err; r.onerror && r.onerror(); } else { r.result = val; r.onsuccess && r.onsuccess(); } }, 0);
      return r;
    };
    const fakeDb = {
      objectStoreNames: { contains: () => true },
      transaction: () => ({
        objectStore: () => ({
          getAllKeys: () => mkReq(['bad_id', 'good_id']),
          get: k => k === 'bad_id' ? mkReq(null, new Error('corrupt row')) : mkReq({ id: 'good_id', dataUrl: 'data:image/jpeg;base64,AQID' }),
          delete: () => {},
        }),
        set oncomplete(fn) { setTimeout(fn, 0); },
      }),
      close() { closed = true; },
    };
    let uploaded = 0;
    const sw = loadSw({
      indexedDB: { open: () => mkReq(fakeDb) },
      fetch: async () => { uploaded++; return { ok: true, status: 200 }; },
      setTimeout,
    });
    await sw.flushQueue();
    const ok = uploaded === 1 && closed;
    record('F753c_scansw_flushQueue_corrupt_row_isolated', ok, `uploaded=${uploaded} closed=${closed}`);
  } catch (e) {
    record('F753c_scansw_flushQueue_corrupt_row_isolated', false, 'threw: ' + e.message);
  }

  // --- F754: servers/esh27-mp/worker.js ---
  const mpMod = await import(pathToFileURL(path.join(TWIN, 'servers/esh27-mp/worker.js')).href + bust);
  try {
    const cs = mpMod.cleanState(throwingObj(['E', 'N', 'y', 'h', 'm', 'v', 'w']));
    record('F754a_mp_cleanState_throwing_getters', cs === null, 'cs=' + cs);
  } catch (e) {
    record('F754a_mp_cleanState_throwing_getters', false, 'threw: ' + e.message);
  }

  try {
    const room = new mpMod.Room(null, null);
    const r1 = await room.fetch({ url: 'https://x.test/room/r1', method: Symbol('m') });
    const r2 = await room.fetch(throwingObj(['url']));
    const ok = r1 && r1.status === 405 && r2 && r2.status >= 400;
    record('F754b_mp_room_fetch_symbol_and_throwing_req', ok, `r1=${r1 && r1.status} r2=${r2 && r2.status}`);
  } catch (e) {
    record('F754b_mp_room_fetch_symbol_and_throwing_req', false, 'threw: ' + e.message);
  }

  try {
    const req = {
      url: 'https://mp.esh27.com/room/ashdod',
      method: 'GET',
      headers: { get: k => k === 'upgrade' ? 'websocket' : k === 'origin' ? 'https://world.esh27.com' : null },
    };
    const env = {
      ROOMS: {
        idFromName: () => 'id1',
        get: () => ({ fetch: () => Promise.reject(new Error('DO down')) }),
      },
    };
    const res = await mpMod.default.fetch(req, env);
    record('F754c_mp_default_fetch_awaits_stub_reject', !!res && res.status === 500, 'status=' + (res && res.status));
  } catch (e) {
    record('F754c_mp_default_fetch_awaits_stub_reject', false, 'leaked rejection: ' + e.message);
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
      await page.screenshot({ path: path.join(SHOTS, 'dh179_world_after.jpg'), type: 'jpeg', quality: 80 });
      record('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const total = results.length;
  console.log(`\n=== DEEP HUNT R179 (${phase}): ${passed}/${total} ===`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R179_RESULTS.json'), JSON.stringify({ round: 179, phase, passed, total, checks: results }, null, 2));
  process.exit(phase === 'after' && passed < total ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
