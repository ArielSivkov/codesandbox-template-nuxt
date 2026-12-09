#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R183 (F767-F770):
 *  - F767: twin/pipeline/worker/worker.js — fetch() isolates throwing req getters, HEAD returns 0-byte body & skips cache.put, saveCorrection rejects negative CL / Symbol header / throwing body getters
 *  - F768: twin/npc/worker/llm-proxy.js — fetch() isolates throwing req.headers/method, negative CL & throwing body getters -> 400, throwing env.AI -> 503
 *  - F769: twin/servers/esh27-mp/local-relay.mjs — createRelay isolates throwing opts getters, Sock.send/close Symbol-safe, kick/toReq isolate throwing handlers/headers
 *  - F770: twin/integration/world/adapters/64-map.js — throwing YZW.register guarded, choose() isolates throwing ll getters & normalizes extreme lon, openMap survives document.body=null & pointerup clears M.drag on onTap throw
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD_DIR = path.join(TWIN, 'integration/world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok: !!ok, detail: String(detail || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${detail || ''}`);
}

function throwingObj(keys) {
  const o = {};
  for (const k of keys) {
    Object.defineProperty(o, k, {
      enumerable: true,
      get() { throw new Error('boom:' + k); }
    });
  }
  return o;
}

function makeFakeReq(url, opts = {}) {
  const hdrMap = new Map();
  for (const [k, v] of Object.entries(opts.headers || {})) hdrMap.set(k.toLowerCase(), v);
  return {
    url,
    method: opts.method || 'GET',
    headers: { get: k => hdrMap.has(String(k).toLowerCase()) ? hdrMap.get(String(k).toLowerCase()) : null },
    async json() { return opts.json; }
  };
}

async function runTests() {
  const bust = '?t=' + Date.now();
  const pipeMod = await import(pathToFileURL(path.join(TWIN, 'pipeline/worker/worker.js')).href + bust);
  const npcMod = await import(pathToFileURL(path.join(TWIN, 'npc/worker/llm-proxy.js')).href + bust);
  const relayMod = await import(pathToFileURL(path.join(TWIN, 'servers/esh27-mp/local-relay.mjs')).href + bust);
  const relaySrc = fs.readFileSync(path.join(TWIN, 'servers/esh27-mp/local-relay.mjs'), 'utf8');
  const mapSrc = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/64-map.js'), 'utf8');

  // --- F767: pipeline/worker/worker.js ---
  // F767a: throwing req getters return 400 JSON instead of unhandled throw
  try {
    const r = await pipeMod.default.fetch(throwingObj(['url', 'method', 'headers']), {}, {});
    record('F767a_pipeline_worker_throwing_req', r && r.status === 400, `status=${r && r.status}`);
  } catch (e) {
    record('F767a_pipeline_worker_throwing_req', false, 'threw: ' + e.message);
  }

  // F767b: HEAD /map-data/index.json returns empty body (0 bytes) and does not cache.put
  try {
    let putCalled = false;
    const origCaches = global.caches;
    global.caches = { default: { async match() { return null; }, async put() { putCalled = true; } } };
    let r, len = -1;
    try {
      const env = { BUCKET: { async get() { return { body: '{"cities":{}}', httpEtag: '"e1"' }; } } };
      const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); } };
      r = await pipeMod.default.fetch(makeFakeReq('https://yazam.esh27.com/map-data/index.json', { method: 'HEAD' }), env, ctx);
      len = (await r.arrayBuffer()).byteLength;
    } finally {
      if (origCaches === undefined) delete global.caches; else global.caches = origCaches;
    }
    const ok = r && r.status === 200 && len === 0 && !putCalled;
    record('F767b_pipeline_worker_head_empty_no_cache', ok, `status=${r && r.status} len=${len} putCalled=${putCalled}`);
  } catch (e) {
    record('F767b_pipeline_worker_head_empty_no_cache', false, 'threw: ' + e.message);
  }

  // F767c: saveCorrection rejects negative Content-Length, guards Symbol contractor key, isolates throwing body getters -> 400
  try {
    const env = { BUCKET: { async put() {} }, CONTRACTOR_KEYS: 'k1' };
    const rNeg = await pipeMod.default.fetch(makeFakeReq('https://yazam.esh27.com/map-data/api/corrections', {
      method: 'POST', headers: { 'content-length': '-10' }, json: { osm_id: 'w1', floors: 3 }
    }), env, {});
    const rThrow = await pipeMod.default.fetch(makeFakeReq('https://yazam.esh27.com/map-data/api/corrections', {
      method: 'POST', headers: { 'x-contractor-key': Symbol('ck') }, json: throwingObj(['osm_id', 'floors', 'height_m'])
    }), env, {});
    const ok = rNeg.status === 400 && rThrow.status === 400;
    record('F767c_pipeline_worker_neg_cl_and_throwing_body', ok, `rNeg=${rNeg.status} rThrow=${rThrow.status}`);
  } catch (e) {
    record('F767c_pipeline_worker_neg_cl_and_throwing_body', false, 'threw: ' + e.message);
  }

  // --- F768: npc/worker/llm-proxy.js ---
  // F768a: throwing req.headers / req.method returns 400 instead of unhandled throw
  try {
    const r = await npcMod.default.fetch(throwingObj(['headers', 'method']), {});
    record('F768a_npc_proxy_throwing_req', r && r.status === 400, `status=${r && r.status}`);
  } catch (e) {
    record('F768a_npc_proxy_throwing_req', false, 'threw: ' + e.message);
  }

  // F768b: negative Content-Length -> 400 AND throwing body getters -> 400
  try {
    const rNeg = await npcMod.default.fetch(makeFakeReq('https://npc.esh27.com/', {
      method: 'POST', headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '10.0.0.1', 'content-length': '-5' },
      json: { role: 'בעל החנות', q: 'שלום' }
    }), { AI: { async run() { return { response: 'היי' }; } } });
    const rThrow = await npcMod.default.fetch(makeFakeReq('https://npc.esh27.com/', {
      method: 'POST', headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '10.0.0.2' },
      json: throwingObj(['role', 'q'])
    }), { AI: { async run() { return { response: 'היי' }; } } });
    const ok = rNeg.status === 400 && rThrow.status === 400;
    record('F768b_npc_proxy_neg_cl_and_throwing_body', ok, `rNeg=${rNeg.status} rThrow=${rThrow.status}`);
  } catch (e) {
    record('F768b_npc_proxy_neg_cl_and_throwing_body', false, 'threw: ' + e.message);
  }

  // F768c: throwing env.AI returns 503 instead of unhandled throw
  try {
    const r = await npcMod.default.fetch(makeFakeReq('https://npc.esh27.com/', {
      method: 'POST', headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '10.0.0.3' },
      json: { role: 'בעל החנות', q: 'שלום' }
    }), throwingObj(['AI']));
    record('F768c_npc_proxy_throwing_env_ai', r && r.status === 503, `status=${r && r.status}`);
  } catch (e) {
    record('F768c_npc_proxy_throwing_env_ai', false, 'threw: ' + e.message);
  }

  // --- F769: servers/esh27-mp/local-relay.mjs ---
  // F769a: createRelay isolates throwing opts getters
  try {
    const r = await relayMod.createRelay(throwingObj(['port', 'host']));
    const ok = !!(r && typeof r.port === 'number' && r.port > 0);
    if (r) await r.stop();
    record('F769a_relay_throwing_opts', ok, `port=${r && r.port}`);
  } catch (e) {
    record('F769a_relay_throwing_opts', false, 'threw: ' + e.message);
  }

  // F769b: Sock.send & Sock.close are Symbol-safe (guard against Symbol conversion crash)
  try {
    const sendGuard = /send\(s\)[^}]*typeof\s+s\s*===\s*['"]symbol['"]/.test(relaySrc);
    const closeGuard = /close\(code[^}]*typeof\s+reason\s*===\s*['"]symbol['"]/.test(relaySrc);
    record('F769b_relay_sock_symbol_safe', sendGuard && closeGuard, `sendGuard=${sendGuard} closeGuard=${closeGuard}`);
  } catch (e) {
    record('F769b_relay_sock_symbol_safe', false, 'threw: ' + e.message);
  }

  // F769c: kick() isolates throwing room.webSocketClose AND toReq() isolates throwing req getters
  try {
    const kickGuard = /kick\([^)]*\)[^}]*try\s*\{\s*r\.room\.webSocketClose/.test(relaySrc);
    const toReqGuard = /const\s+toReq\s*=\s*req\s*=>[\s\S]{0,400}try\s*\{/.test(relaySrc);
    record('F769c_relay_kick_and_toreq_isolated', kickGuard && toReqGuard, `kickGuard=${kickGuard} toReqGuard=${toReqGuard}`);
  } catch (e) {
    record('F769c_relay_kick_and_toreq_isolated', false, 'threw: ' + e.message);
  }

  // --- F770: integration/world/adapters/64-map.js ---
  function makeMockDom(nullBody) {
    const listeners = {};
    const makeEl = (tag) => {
      const cls = new Set();
      const children = {};
      const el = {
        tagName: tag, id: '', style: {}, isConnected: true, innerHTML: '', textContent: '',
        clientWidth: 400, clientHeight: 400, width: 400, height: 400,
        classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) },
        setAttribute() {}, appendChild(ch) { if (ch && ch.id) children[ch.id] = ch; return ch; },
        remove() { this.isConnected = false; },
        querySelector(sel) {
          if (sel === 'canvas') return el._cv || (el._cv = makeEl('canvas'));
          if (sel === '.pk') return el._pk || (el._pk = makeEl('div'));
          return children[sel] || (children[sel] = makeEl('button'));
        },
        getContext() { return { setTransform() {}, fillRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, arc() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {}, drawImage() {} }; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        removeEventListener() {},
        setPointerCapture() {}
      };
      return el;
    };
    const doc = {
      head: makeEl('head'),
      body: nullBody ? null : makeEl('body'),
      hidden: false,
      createElement: makeEl,
      getElementById: () => null,
      addEventListener() {},
      removeEventListener() {}
    };
    return { doc, listeners };
  }

  // F770a: throwing YZW.register at load time is caught cleanly
  try {
    const { doc } = makeMockDom(false);
    const W = { devicePixelRatio: 1 };
    const YZW = { register() { throw new Error('boom:register'); } };
    new Function('window', 'document', 'location', 'YZW', 'addEventListener', 'removeEventListener', 'requestAnimationFrame', 'performance', mapSrc)(
      W, doc, { search: '' }, YZW, () => {}, () => {}, () => {}, { now: () => 0 }
    );
    record('F770a_map64_throwing_register_caught', true, 'no throw on YZW.register throw');
  } catch (e) {
    record('F770a_map64_throwing_register_caught', false, 'threw: ' + e.message);
  }

  // F770b: choose() isolates throwing ll getters and normalizes extreme lon into [-180, 180]
  try {
    const { doc } = makeMockDom(false);
    const W = { devicePixelRatio: 1 };
    let def = null;
    const YZW = { register(d) { def = d; } };
    new Function('window', 'document', 'location', 'YZW', 'addEventListener', 'removeEventListener', 'requestAnimationFrame', 'performance', mapSrc)(
      W, doc, { search: '' }, YZW, () => {}, () => {}, () => {}, { now: () => 0 }
    );
    const worldStub = { coords: { itmToWgs84: () => ({ lat: 31.8, lon: 34.65 }), wgs84ToItm: () => ({ E: 165000, N: 634000 }), toScene: () => ({ x: 0, z: 0 }) } };
    def.init(worldStub);
    W.YZMap.choose(throwingObj(['lat', 'lon']));
    W.YZMap.choose({ lat: 31.8, lon: 1000000000 });
    const pickLon = W.YZMap.pick && W.YZMap.pick.lon;
    const ok = Number.isFinite(pickLon) && pickLon >= -180 && pickLon <= 180;
    record('F770b_map64_choose_throwing_and_lon_norm', ok, `pickLon=${pickLon}`);
  } catch (e) {
    record('F770b_map64_choose_throwing_and_lon_norm', false, 'threw: ' + e.message);
  }

  // F770c: openMap() survives document.body=null AND pointerup clears M.drag even if M.onTap throws
  try {
    const { doc, listeners } = makeMockDom(false);
    const W = { devicePixelRatio: 1 };
    let def = null;
    const YZW = { register(d) { def = d; } };
    new Function('window', 'document', 'location', 'YZW', 'addEventListener', 'removeEventListener', 'requestAnimationFrame', 'performance', mapSrc)(
      W, doc, { search: '' }, YZW, () => {}, () => {}, () => {}, { now: () => 100 }
    );
    const worldStub = { coords: { itmToWgs84: () => ({ lat: 31.8, lon: 34.65 }), wgs84ToItm: () => ({ E: 165000, N: 634000 }), toScene: () => ({ x: 0, z: 0 }) } };
    def.init(worldStub);
    doc.body = null;
    W.YZMap.openMap();
    W.YZMap.onTap = () => { throw new Error('boom:onTap'); };
    if (listeners.pointerdown && listeners.pointerdown[0]) listeners.pointerdown[0]({ pointerId: 1, offsetX: 100, offsetY: 100 });
    if (listeners.pointerup && listeners.pointerup[0]) listeners.pointerup[0]({ pointerId: 1, offsetX: 100, offsetY: 100, type: 'pointerup' });
    const ok = W.YZMap.open === true && W.YZMap.drag === null;
    record('F770c_map64_null_body_and_ontap_throw', ok, `open=${W.YZMap.open} drag=${W.YZMap.drag}`);
  } catch (e) {
    record('F770c_map64_null_body_and_ontap_throw', false, 'threw: ' + e.message);
  }
}

async function runLiveCheck() {
  if (MODE !== 'after') return;
  const { chromium } = require('C:/27Devs/spectra-graph-core/frontend/node_modules/playwright');
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD_DIR, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(fp).toLowerCase();
    const ct = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gz': 'application/octet-stream' }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': ct });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const faults = [];
    page.on('pageerror', e => faults.push('pageerror:' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') {
        const t = m.text();
        if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) faults.push('console:' + t);
      }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(SHOTS, 'dh183_world_after.jpg'), type: 'jpeg', quality: 75 });
    record('LIVE_world_clean', faults.length === 0, JSON.stringify({ faults: faults.length, list: faults.slice(0, 3) }));
  } finally {
    await browser.close();
    srv.close();
  }
}

(async () => {
  await runTests();
  await runLiveCheck();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== DEEP HUNT R183 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R183_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
