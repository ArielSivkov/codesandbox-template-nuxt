#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R181 (F759-F762):
 *  - F759: twin/servers/esh27-scan-export/worker.js (safeSeg blocks '..', toBytes handles DataView/subarray, HEAD /frame sends null body & 0-byte blob rejected)
 *  - F760: twin/scan/worker.js (X-Meta base64url decode, clean blocks '..' + toBytes handles DataView, null body -> 413 & fetch(SRC) throw -> 503)
 *  - F761: twin/scan/worker_v3.js (findR2/D1/Kv isolate throwing env getters, toU8 handles DataView, null body/negative CL & Symbol SCAN_KEY guarded without touching PROFILE-SANITIZER)
 *  - F762: twin/webgpu-lab/js/tileworker.js (frozen G/self guarded, decodeB5 rejects fake buffer + caps N<=512, handle isolates throwing getters & Symbol lod)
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

const MASTER_KEY = 'K'.repeat(40);

function makeFakeD1(handler) {
  return {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...a) { args = a; return stmt; },
        async first() { return handler('first', sql, args); },
        async all() { return handler('all', sql, args); },
        async run() { return handler('run', sql, args); }
      };
      return stmt;
    },
    async batch(stmts) {
      return handler('batch', '', stmts);
    }
  };
}

function makeFakeReq(url, opts = {}) {
  const hdrMap = new Map();
  for (const [k, v] of Object.entries(opts.headers || {})) hdrMap.set(k.toLowerCase(), String(v));
  return {
    url,
    method: opts.method || 'GET',
    headers: { get: k => hdrMap.get(String(k).toLowerCase()) ?? null },
    async arrayBuffer() { return opts.body !== undefined ? opts.body : new ArrayBuffer(0); },
    async text() { return opts.text !== undefined ? opts.text : ''; }
  };
}

function makeTerrainBuf(N, step) {
  const ab = new ArrayBuffer(20 + N * N * 2);
  const dv = new DataView(ab);
  dv.setUint16(14, N, true);
  dv.setUint16(18, step, true);
  for (let i = 0; i < N * N; i++) dv.setInt16(20 + i * 2, 100, true);
  return ab;
}

async function runTests() {
  const bust = '?t=' + Date.now();
  const expMod = await import(pathToFileURL(path.join(TWIN, 'servers/esh27-scan-export/worker.js')).href + bust);
  const scan1Mod = await import(pathToFileURL(path.join(TWIN, 'scan/worker.js')).href + bust);
  const scan3Mod = await import(pathToFileURL(path.join(TWIN, 'scan/worker_v3.js')).href + bust);
  const wgSrc = fs.readFileSync(path.join(TWIN, 'webgpu-lab/js/tileworker.js'), 'utf8');

  // --- F759: servers/esh27-scan-export/worker.js ---
  // F759a: safeSeg blocks '..' substring in session & tokenFor
  try {
    let threw = false;
    try { await expMod.tokenFor(MASTER_KEY, 'foo..bar', Math.floor(Date.now() / 1000) + 600); } catch (_) { threw = true; }
    const db = makeFakeD1(async () => ({ results: [] }));
    const r = await expMod.default.fetch(makeFakeReq('https://exp.esh27.com/frames?session=foo..bar', { headers: { 'X-Key': MASTER_KEY } }), { EXPORT_KEY: MASTER_KEY, DB: db });
    record('F759a_scan_export_safeSeg_blocks_dotdot_sub', threw && r.status === 400, `threw=${threw} status=${r.status}`);
  } catch (e) {
    record('F759a_scan_export_safeSeg_blocks_dotdot_sub', false, 'threw: ' + e.message);
  }

  // F759b: toBytes preserves raw bytes of DataView (with byteOffset > 0)
  try {
    const raw = new Uint8Array([0, 0, 0xFF, 0xD8, 0xFF, 0xE0, 0x11, 0x22]);
    const dv = new DataView(raw.buffer, 2, 4); // FF D8 FF E0
    const db = makeFakeD1(async (op, sql) => {
      if (op === 'first' && /scan_frames/.test(sql)) return { content_type: 'image/jpeg', byte_size: 4, image_blob: dv };
      return null;
    });
    const r = await expMod.default.fetch(makeFakeReq('https://exp.esh27.com/frame?session=s1&name=a.jpg', { headers: { 'X-Key': MASTER_KEY } }), { EXPORT_KEY: MASTER_KEY, DB: db });
    const out = new Uint8Array(await r.arrayBuffer());
    const ok = r.status === 200 && out.length === 4 && out[0] === 0xFF && out[1] === 0xD8 && out[3] === 0xE0;
    record('F759b_scan_export_toBytes_dataview', ok, `status=${r.status} len=${out.length} first=${out[0]}`);
  } catch (e) {
    record('F759b_scan_export_toBytes_dataview', false, 'threw: ' + e.message);
  }

  // F759c: HEAD /frame returns null/empty body AND empty 0-byte image_blob returns 500 corrupt
  try {
    const db1 = makeFakeD1(async (op, sql) => {
      if (op === 'first' && /scan_frames/.test(sql)) return { content_type: 'image/jpeg', byte_size: 4, image_blob: new Uint8Array([1, 2, 3, 4]) };
      return null;
    });
    const rHead = await expMod.default.fetch(makeFakeReq('https://exp.esh27.com/frame?session=s1&name=a.jpg', { method: 'HEAD', headers: { 'X-Key': MASTER_KEY } }), { EXPORT_KEY: MASTER_KEY, DB: db1 });
    const headBytes = (await rHead.arrayBuffer()).byteLength;
    const db2 = makeFakeD1(async (op, sql) => {
      if (op === 'first' && /scan_frames/.test(sql)) return { content_type: 'image/jpeg', byte_size: 4, image_blob: new Uint8Array(0) };
      return null;
    });
    const rEmpty = await expMod.default.fetch(makeFakeReq('https://exp.esh27.com/frame?session=s1&name=a.jpg', { headers: { 'X-Key': MASTER_KEY } }), { EXPORT_KEY: MASTER_KEY, DB: db2 });
    const ok = rHead.status === 200 && headBytes === 0 && rEmpty.status === 500;
    record('F759c_scan_export_head_and_empty_blob', ok, `headStatus=${rHead.status} headBytes=${headBytes} emptyStatus=${rEmpty.status}`);
  } catch (e) {
    record('F759c_scan_export_head_and_empty_blob', false, 'threw: ' + e.message);
  }

  // --- F760: twin/scan/worker.js ---
  // F760a: X-Meta base64url (- and _ without padding) decoded instead of dropped
  try {
    let savedMeta = null;
    const payloadObj = { note: '>>>???>>>', uploadedBy: 'sw-3.2.0' };
    const b64url = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const env = {
      SCAN_KEY: 'secret-key-1234',
      DB: {
        prepare(sql) {
          let args = [];
          const st = { bind(...a) { args = a; return st; }, _sql: sql, _getArgs: () => args };
          return st;
        },
        async batch(stmts) {
          for (const st of stmts) {
            if (/INSERT OR REPLACE INTO photos/.test(st._sql)) savedMeta = st._getArgs()[4];
          }
          return [];
        }
      }
    };
    const body = new Uint8Array(2048).fill(7).buffer;
    const r = await scan1Mod.default.fetch(makeFakeReq('https://scan.esh27.com/api/upload?session=s1&name=p1.jpg', {
      method: 'POST',
      headers: { 'X-Key': 'secret-key-1234', 'X-Meta': b64url },
      body
    }), env, {});
    const ok = r.status === 200 && /[-_]/.test(b64url) && savedMeta && JSON.parse(savedMeta).note === '>>>???>>>';
    record('F760a_scan_v1_xmeta_base64url', ok, `status=${r.status} savedMeta=${savedMeta}`);
  } catch (e) {
    record('F760a_scan_v1_xmeta_base64url', false, 'threw: ' + e.message);
  }

  // F760b: clean blocks '..' substring AND toBytes handles DataView chunk on /api/img
  try {
    const raw = new Uint8Array([9, 9, 0xAA, 0xBB, 0xCC, 0xDD]);
    const dv = new DataView(raw.buffer, 2, 4);
    const env = {
      SCAN_KEY: 'secret-key-1234',
      DB: makeFakeD1(async () => ({ results: [{ data: dv }] }))
    };
    const rDot = await scan1Mod.default.fetch(makeFakeReq('https://scan.esh27.com/api/img?session=foo..bar&name=a.jpg', { headers: { 'X-Key': 'secret-key-1234' } }), env, {});
    const rImg = await scan1Mod.default.fetch(makeFakeReq('https://scan.esh27.com/api/img?session=s1&name=a.jpg', { headers: { 'X-Key': 'secret-key-1234' } }), env, {});
    const out = new Uint8Array(await rImg.arrayBuffer());
    const ok = rDot.status === 400 && rImg.status === 200 && out.length === 4 && out[0] === 0xAA && out[3] === 0xDD;
    record('F760b_scan_v1_dotdot_and_dataview', ok, `rDot=${rDot.status} rImg=${rImg.status} len=${out.length}`);
  } catch (e) {
    record('F760b_scan_v1_dotdot_and_dataview', false, 'threw: ' + e.message);
  }

  // F760c: null arrayBuffer / negative CL -> 413 (not 500) AND fetch(SRC) rejection -> 503
  try {
    const env = { SCAN_KEY: 'secret-key-1234' };
    const rNull = await scan1Mod.default.fetch(makeFakeReq('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', {
      method: 'POST', headers: { 'X-Key': 'secret-key-1234', 'Content-Length': '-5' }, body: null
    }), env, {});
    const origFetch = global.fetch;
    global.fetch = async () => { throw new Error('upstream network down'); };
    let rRoot;
    try {
      rRoot = await scan1Mod.default.fetch(makeFakeReq('https://scan.esh27.com/', { method: 'GET' }), env, {});
    } finally { global.fetch = origFetch; }
    const ok = rNull.status === 413 && rRoot.status === 503;
    record('F760c_scan_v1_null_body_and_fetch_503', ok, `rNull=${rNull.status} rRoot=${rRoot.status}`);
  } catch (e) {
    record('F760c_scan_v1_null_body_and_fetch_503', false, 'threw: ' + e.message);
  }

  // --- F761: twin/scan/worker_v3.js ---
  // F761a: findR2/D1/Kv isolate throwing env getters on /api/health
  try {
    const env = { DB: makeFakeD1(async () => ({})) };
    Object.defineProperty(env, 'BAD_BINDING', { enumerable: true, get() { throw new Error('boom env'); } });
    const r = await scan3Mod.default.fetch(makeFakeReq('https://scan.esh27.com/api/health'), env);
    const j = await r.json();
    const ok = r.status === 200 && j.ok === true && j.tiers && j.tiers.d1 === true;
    record('F761a_scan_v3_env_throwing_getter_isolated', ok, `status=${r.status} body=${JSON.stringify(j)}`);
  } catch (e) {
    record('F761a_scan_v3_env_throwing_getter_isolated', false, 'threw: ' + e.message);
  }

  // F761b: toU8 preserves raw bytes of DataView on /api/frame
  try {
    const raw = new Uint8Array([0, 0, 0x10, 0x20, 0x30, 0x40]);
    const dv = new DataView(raw.buffer, 2, 4);
    const ADMIN_KEY = 'A'.repeat(32);
    const env = {
      SCAN_KEY: 'upload-key-1234567890',
      PROFILE_ADMIN_KEY: ADMIN_KEY,
      DB: makeFakeD1(async (op, sql) => {
        if (op === 'first' && /scan_frames/.test(sql)) return { content_type: 'image/jpeg', byte_size: 4, meta_json: '{}', image_blob: dv };
        return {};
      })
    };
    const r = await scan3Mod.default.fetch(makeFakeReq('https://scan.esh27.com/api/frame?session=s1&name=a.jpg', {
      headers: { 'X-Admin-Key': ADMIN_KEY }
    }), env);
    const out = new Uint8Array(await r.arrayBuffer());
    const ok = r.status === 200 && out.length === 4 && out[0] === 0x10 && out[3] === 0x40;
    record('F761b_scan_v3_toU8_dataview', ok, `status=${r.status} len=${out.length} first=${out[0]}`);
  } catch (e) {
    record('F761b_scan_v3_toU8_dataview', false, 'threw: ' + e.message);
  }

  // F761c: Symbol SCAN_KEY & null arrayBuffer / negative CL handled cleanly (400/413, not 503 guarded)
  try {
    const rSym = await scan3Mod.default.fetch(makeFakeReq('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', {
      method: 'POST', headers: { 'X-Key': 'abc', 'Content-Length': '-10' }, body: null
    }), { SCAN_KEY: Symbol('key') });
    const rNull = await scan3Mod.default.fetch(makeFakeReq('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', {
      method: 'POST', body: null
    }), {});
    const ok = (rSym.status === 400 || rSym.status === 413) && rNull.status === 400;
    record('F761c_scan_v3_symbol_key_and_null_body', ok, `rSym=${rSym.status} rNull=${rNull.status}`);
  } catch (e) {
    record('F761c_scan_v3_symbol_key_and_null_body', false, 'threw: ' + e.message);
  }

  // --- F762: twin/webgpu-lab/js/tileworker.js ---
  // Load tileworker in a clean function wrapper stripping the static ESM import
  function loadWebgpuTileWorker(frozenG, fakeFetch) {
    const body = wgSrc.replace(/^\s*import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];\s*/m, '');
    const stubThree = {
      ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
      Vector2: function Vector2(x, y) { this.x = x; this.y = y; }
    };
    const G = frozenG ? Object.freeze({}) : {};
    const fn = new Function('ShapeUtils', 'Vector2', 'self', 'window', 'document', 'fetch', 'performance', body + '\nreturn typeof __YZ_RETURN !== "undefined" ? __YZ_RETURN : (self.__YZapi || window.__YZapi || null);');
    // Expose api even if G is frozen by capturing via local hook? Better: test frozen G doesn't throw, and non-frozen returns api!
    return fn(stubThree.ShapeUtils, stubThree.Vector2, G, G, {}, fakeFetch, { now: () => 0 });
  }

  // F762a: frozen global G / self does not throw on module init
  try {
    loadWebgpuTileWorker(true, async () => ({ ok: false, status: 404 }));
    record('F762a_webgpu_tileworker_frozen_global', true, 'no throw on frozen G');
  } catch (e) {
    record('F762a_webgpu_tileworker_frozen_global', false, 'threw: ' + e.message);
  }

  // F762b: decodeB5 rejects fake non-ArrayBuffer terrain & caps N <= 512 (no huge OOM alloc)
  try {
    const badFetch1 = async (u) => {
      if (/\/v\//.test(u)) return { ok: true, headers: { get: () => '2' }, arrayBuffer: async () => new TextEncoder().encode('{}').buffer };
      return { ok: true, headers: { get: () => '40' }, arrayBuffer: async () => ({ byteLength: 40 }) };
    };
    const api1 = loadWebgpuTileWorker(false, badFetch1);
    let err1 = '';
    try { await api1.handle({ type: 'build', key: '1_1', lod: 1 }); } catch (e) { err1 = e.message; }
    const hugeBuf = new ArrayBuffer(20 + 600 * 600 * 2);
    const dvHuge = new DataView(hugeBuf); dvHuge.setUint16(14, 600, true); dvHuge.setUint16(18, 25, true);
    const badFetch2 = async (u) => {
      if (/\/v\//.test(u)) return { ok: true, headers: { get: () => '2' }, arrayBuffer: async () => new TextEncoder().encode('{}').buffer };
      return { ok: true, headers: { get: () => String(hugeBuf.byteLength) }, arrayBuffer: async () => hugeBuf };
    };
    const api2 = loadWebgpuTileWorker(false, badFetch2);
    let err2 = '';
    try { await api2.handle({ type: 'build', key: '2_2', lod: 1 }); } catch (e) { err2 = e.message; }
    const ok = /bad terrain buffer/.test(err1) && /truncated|bad terrain|too large/i.test(err2);
    record('F762b_webgpu_tileworker_terrain_bounds', ok, `err1=${err1} err2=${err2}`);
  } catch (e) {
    record('F762b_webgpu_tileworker_terrain_bounds', false, 'threw: ' + e.message);
  }

  // F762c: handle() isolates throwing getters AND Symbol lod builds cleanly
  try {
    const okFetch = async (u) => {
      if (/\/v\//.test(u)) {
        const tileV = JSON.stringify({ b: [{ i: 'w1', a: 100, z: 100, h: 90, s: 0, f: 3, r: [[[0, 0, 100, 0, 0, 100, -100, 0]]] }], rd: [], sea: [] });
        return { ok: true, headers: { get: () => String(tileV.length) }, arrayBuffer: async () => new TextEncoder().encode(tileV).buffer };
      }
      const tb = makeTerrainBuf(4, 25);
      return { ok: true, headers: { get: () => String(tb.byteLength) }, arrayBuffer: async () => tb };
    };
    const api = loadWebgpuTileWorker(false, okFetch);
    const rThrow = await api.handle(throwingObj(['type', 'key', 'lod']));
    const rSym = await api.handle({ type: 'build', key: '3_3', lod: Symbol('lod') });
    const ok = rThrow && rThrow.ok === false && Array.isArray(rSym) && rSym[0] && rSym[0].key === '3_3' && typeof rSym[0].lod === 'number';
    record('F762c_webgpu_tileworker_throwing_and_symbol_lod', ok, `rThrow=${JSON.stringify(rThrow)} lod=${rSym && rSym[0] && rSym[0].lod}`);
  } catch (e) {
    record('F762c_webgpu_tileworker_throwing_and_symbol_lod', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh181_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R181 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R181_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
