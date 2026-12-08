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
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R143_RESULTS.json');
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

function makeFakeTerrainBuf(N = 4, step = 25) {
  const buf = new ArrayBuffer(20 + N * N * 2);
  const dv = new DataView(buf);
  dv.setUint8(0, 89); dv.setUint8(1, 90); dv.setUint8(2, 84); dv.setUint8(3, 49);
  dv.setUint16(14, N, true);
  dv.setUint16(18, step, true);
  const z = new Int16Array(buf, 20, N * N);
  z.fill(100);
  return buf;
}

function makeYzt1(sections) {
  const names = Object.keys(sections);
  const hdrLen = 20 + 12 * names.length;
  let total = hdrLen;
  const offs = {};
  for (const k of names) {
    offs[k] = total;
    total += sections[k].byteLength;
  }
  const buf = new ArrayBuffer(total);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  u8.set([89, 90, 84, 49], 0); // YZT1
  dv.setInt32(8, 1, true);
  dv.setInt32(12, 2, true);
  dv.setUint32(16, names.length, true);
  names.forEach((k, i) => {
    const o = 20 + 12 * i;
    for (let c = 0; c < 4; c++) dv.setUint8(o + c, k.charCodeAt(c));
    dv.setUint32(o + 4, offs[k], true);
    dv.setUint32(o + 8, sections[k].byteLength, true);
    u8.set(new Uint8Array(sections[k].buffer, sections[k].byteOffset, sections[k].byteLength), offs[k]);
  });
  return buf;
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
    await page.screenshot({ path: path.join(SHOTS, 'dh143_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const fakeTHREE = {
    Vector2: class { constructor(x, y) { this.x = x; this.y = y; } },
    ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
  };

  // ---- F607: engine/map/js/tileworker.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'engine/map/js/tileworker.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const posted = [];
      const wCtx = {
        THREE: fakeTHREE,
        postMessage: (m) => posted.push(m),
        Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      wCtx.self = wCtx;
      vm.runInNewContext(src, wCtx);
      await wCtx.onmessage(null);
      await wCtx.onmessage({ data: null });
      const lCtx = Object.assign({}, wCtx, { document: {} });
      lCtx.self = lCtx; lCtx.window = lCtx;
      vm.runInNewContext(src, lCtx);
      const rUnk = await lCtx.YZWorkerLocal.handle({ type: 'does-not-exist' });
      aOk = rUnk && rUnk.ok === false && Object.isFrozen(lCtx.YZWorkerLocal) && posted.length >= 2;
    } catch (_) {}
    check('F607a_map_tileworker_unknown_type_and_null_onmessage_safe', aOk, `aOk=${aOk}`);

    try {
      const badJson = JSON.stringify({
        b: [{ i: 'w1', r: 'not-array', h: 100 }, { i: 'w2', r: [[[0,0,100,0,0,100]]], h: 100 }],
        sea: [null, 'bad-poly'],
        rd: [null, { c: 'toString', n: 's1', r: [0, 0, 100, 0, 0, 100] }],
      });
      const vBuf = new TextEncoder().encode(badJson).buffer;
      const tBuf = makeFakeTerrainBuf(4, 25);
      const ctx = {
        document: {}, THREE: fakeTHREE,
        fetch: async (url) => ({
          ok: true, status: 200,
          headers: { get: () => null },
          arrayBuffer: async () => url.includes('/v/') ? vBuf.slice(0) : tBuf.slice(0),
        }),
        Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      ctx.self = ctx; ctx.window = ctx;
      vm.runInNewContext(src, ctx);
      const out = await ctx.YZWorkerLocal.handle({ type: 'build', key: '1_2', lod: 2, wantMeta: true });
      bOk = Array.isArray(out) && out[0] && out[0].key === '1_2';
    } catch (_) {}
    check('F607b_map_tileworker_malformed_sea_roads_and_building_rings_safe', bOk, `bOk=${bOk}`);

    try {
      let fetchedUrl = '';
      const vBuf = new TextEncoder().encode('{"b":[],"sea":[],"rd":[]}').buffer;
      const tBuf = makeFakeTerrainBuf(4, 25);
      const ctx = {
        document: {}, THREE: fakeTHREE,
        fetch: async (url) => {
          fetchedUrl = url;
          return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => url.includes('/v/') ? vBuf.slice(0) : tBuf.slice(0) };
        },
        Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      ctx.self = ctx; ctx.window = ctx;
      vm.runInNewContext(src, ctx);
      const rHuge = await ctx.YZWorkerLocal.handle({ type: 'build', key: '1234567890_1234567890', lod: 1 });
      await ctx.YZWorkerLocal.handle({ type: 'init', cfg: { base: 'x'.repeat(500), tile: 1e9 } });
      await ctx.YZWorkerLocal.handle({ type: 'build', key: '1_2', lod: 0 });
      const rGeom = await ctx.YZWorkerLocal.handle({ type: 'geom', key: '1_2', k: 'toString' });
      cOk = rHuge && rHuge.ok === false && fetchedUrl.startsWith('data/') && Array.isArray(rGeom.rings) && rGeom.rings.length === 0;
    } catch (_) {}
    check('F607c_map_tileworker_bounded_key_and_init_cfg_and_geom_k_bounds', cOk, `cOk=${cOk}`);
  }

  // ---- F608: engine/proposal-v2-binary/tileworker-yzb6.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'engine/proposal-v2-binary/tileworker-yzb6.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      // Craft YZT1 with 1 building (BLDG = 24 bytes padded) and truncated LOD0 claiming ln[0]=250
      const bldg = new Uint8Array(24);
      const lod0 = new Uint8Array(4);
      lod0[0] = 250; // huge vertex count exceeding section!
      const terr = new Uint8Array(4 * 4 * 3);
      const loBuf = makeYzt1({ BLDG: bldg, LOD0: lod0, TERR: terr });
      const ctx = {
        document: {},
        fetch: async () => ({ ok: true, status: 200, arrayBuffer: async () => loBuf.slice(0) }),
        Float32Array, Float64Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      ctx.self = ctx; ctx.window = ctx;
      vm.runInNewContext(src, ctx);
      await ctx.YZWorkerLocal.handle({ type: 'init', cfg: { tn: 4, gz: false } });
      const out = await ctx.YZWorkerLocal.handle({ type: 'build', key: '1_2', lod: 0, wantMeta: true });
      aOk = Array.isArray(out) && out[0] && out[0].meta && out[0].meta.n === 0;
    } catch (_) {}
    check('F608a_yzb6_lod0_bounds_prevents_oob_and_crash', aOk, `aOk=${aOk}`);

    try {
      // Craft valid 1-building lo + hi with out-of-bounds building idx=999 + road with truncated R.co
      const bldg = new Uint8Array(24);
      const lod0 = new Uint8Array(4 + 16 + 4); // ln=[3], 3 verts (12B->16B padded), 1 tri (3B->4B)
      lod0[0] = 3;
      const lv = new Int16Array(lod0.buffer, 4, 6);
      lv.set([0, 0, 100, 0, 0, 100]);
      lod0[20] = 0; lod0[21] = 1; lod0[22] = 2;
      const terr = new Uint8Array(4 * 4 * 3);
      terr.fill(255, 4 * 4 * 2);
      // Road with n=1, np=[5], co has 5 pairs (10 int16 = 20B) -> good; let's test hi with idx[0]=999
      const ring = new Uint8Array(4 + 4 + 4 + 4);
      new DataView(ring.buffer).setUint32(0, 1, true);
      new Uint16Array(ring.buffer, 4, 1)[0] = 999; // OOB building index!
      new Uint16Array(ring.buffer, 8, 1)[0] = 1;   // nr=1
      new Uint16Array(ring.buffer, 12, 1)[0] = 3;  // rl=3
      const vert = new Uint8Array(12);
      const tri = new Uint8Array(4 + 6);
      new Uint16Array(tri.buffer, 0, 1)[0] = 1;
      const loBuf = makeYzt1({ BLDG: bldg, LOD0: lod0, TERR: terr });
      const hiBuf = makeYzt1({ RING: ring, VERT: vert, TRI_: tri });
      const ctx = {
        document: {},
        fetch: async (url) => ({ ok: true, status: 200, arrayBuffer: async () => url.includes('.hi.') ? hiBuf.slice(0) : loBuf.slice(0) }),
        Float32Array, Float64Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      ctx.self = ctx; ctx.window = ctx;
      vm.runInNewContext(src, ctx);
      await ctx.YZWorkerLocal.handle({ type: 'init', cfg: { tn: 4, gz: false } });
      await ctx.YZWorkerLocal.handle({ type: 'build', key: '3_4', lod: 2, hasHi: true });
      const rOob = await ctx.YZWorkerLocal.handle({ type: 'geom', key: '3_4', k: 999 });
      bOk = rOob && Array.isArray(rOob.rings) && rOob.rings.length === 0;
    } catch (_) {}
    check('F608b_yzb6_hi_oob_building_idx_ignored_and_geom_k_bounded', bOk, `bOk=${bOk}`);

    try {
      // Craft SEA_ with out-of-bounds triangle vertex index 999
      const sea = new Uint8Array(8 + 3 * 4 + 3 * 2);
      const sdv = new DataView(sea.buffer);
      sdv.setUint32(0, 3, true); // nv=3
      sdv.setUint32(4, 3, true); // ni=3
      new Uint16Array(sea.buffer, 8 + 12, 3).set([0, 1, 999]); // OOB index 999!
      const terr = new Uint8Array(4 * 4 * 3);
      terr.fill(255, 4 * 4 * 2);
      const loBuf = makeYzt1({ TERR: terr, SEA_: sea });
      const ctx = {
        document: {},
        fetch: async () => ({ ok: true, status: 200, arrayBuffer: async () => loBuf.slice(0) }),
        Float32Array, Float64Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      ctx.self = ctx; ctx.window = ctx;
      vm.runInNewContext(src, ctx);
      await ctx.YZWorkerLocal.handle({ type: 'init', cfg: { tn: 4, gz: false } });
      const out = await ctx.YZWorkerLocal.handle({ type: 'build', key: '5_6', lod: 2 });
      const idx = out[0].m.idx;
      const nv = out[0].m.pos.length / 3;
      let maxIdx = 0;
      for (let i = 0; i < idx.length; i++) if (idx[i] > maxIdx) maxIdx = idx[i];
      cOk = Object.isFrozen(ctx.YZWorkerLocal) && idx.length > 0 && maxIdx < nv;
    } catch (_) {}
    check('F608c_yzb6_sea_oob_index_skipped_and_api_frozen', cOk, `cOk=${cOk}`);
  }

  // ---- F609: webgpu-lab/js/tileworker.js ----
  {
    const raw = fs.readFileSync(path.join(TWIN, 'webgpu-lab/js/tileworker.js'), 'utf8');
    // Strip ES import line for VM harness while preserving exact logic
    const src = raw.replace(/^import\s+[^\n]+\n/m, 'const { ShapeUtils, Vector2 } = __IMPORT_THREE;\n');
    let aOk = false, bOk = false, cOk = false;

    try {
      const vJson = JSON.stringify({
        b: [{ i: 'toString', r: [[[0, 0, 100, 0, 0, 100, 50]]], h: 100 }], // odd ring length + prototype id
        sea: [],
        rd: [{ c: 'toString', n: 's1', r: [0, 0, 100, 0, 0, 100] }],
      });
      const vBuf = new TextEncoder().encode(vJson).buffer;
      const tBuf = makeFakeTerrainBuf(4, 25);
      const ctx = {
        document: {}, __IMPORT_THREE: fakeTHREE,
        fetch: async (url) => ({
          ok: true, status: 200, headers: { get: () => null },
          arrayBuffer: async () => url.includes('/v/') ? vBuf.slice(0) : tBuf.slice(0),
        }),
        Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      ctx.self = ctx; ctx.window = ctx;
      vm.runInNewContext(src, ctx);
      const out = await ctx.YZWorkerLocal.handle({ type: 'build', key: '1_2', lod: 2, wantMeta: true });
      aOk = Array.isArray(out) && out[0] && out[0].r && out[0].r.pos.length > 0;
    } catch (_) {}
    check('F609a_webgpu_tileworker_hasown_meas_rc_and_odd_ring_safe', aOk, `aOk=${aOk}`);

    try {
      const posted = [];
      const wCtx = {
        __IMPORT_THREE: fakeTHREE,
        postMessage: (m) => posted.push(m),
        Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      wCtx.self = wCtx;
      vm.runInNewContext(src, wCtx);
      await wCtx.onmessage(null);
      await wCtx.onmessage({ data: null });
      const lCtx = Object.assign({}, wCtx, { document: {} });
      lCtx.self = lCtx; lCtx.window = lCtx;
      vm.runInNewContext(src, lCtx);
      const rUnk = await lCtx.YZWorkerLocal.handle({ type: 'bogus' });
      bOk = rUnk && rUnk.ok === false && Object.isFrozen(lCtx.YZWorkerLocal) && posted.length >= 2;
    } catch (_) {}
    check('F609b_webgpu_tileworker_unknown_type_null_onmessage_and_frozen_api', bOk, `bOk=${bOk}`);

    try {
      const vJson = JSON.stringify({
        b: [{ i: 'w1', r: [[[0, 0, 100, 0, 0, 100]]], h: 100 }],
        sea: [null, 'bad'],
        rd: [null],
      });
      const vBuf = new TextEncoder().encode(vJson).buffer;
      const tBuf = makeFakeTerrainBuf(4, 25);
      const ctx = {
        document: {}, __IMPORT_THREE: fakeTHREE,
        fetch: async (url) => ({
          ok: true, status: 200, headers: { get: () => null },
          arrayBuffer: async () => url.includes('/v/') ? vBuf.slice(0) : tBuf.slice(0),
        }),
        Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
        performance: { now: () => 0 },
      };
      ctx.self = ctx; ctx.window = ctx;
      vm.runInNewContext(src, ctx);
      await ctx.YZWorkerLocal.handle({ type: 'meas', meas: 'not-object' });
      const out = await ctx.YZWorkerLocal.handle({ type: 'build', key: '2_3', lod: 0, wantMeta: true });
      cOk = Array.isArray(out) && out[0] && out[0].key === '2_3';
    } catch (_) {}
    check('F609c_webgpu_tileworker_malformed_sea_rd_and_meas_guard_safe', cOk, `cOk=${cOk}`);
  }

  // ---- F610: assets/pack/LOADER-snippet.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'assets/pack/LOADER-snippet.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      // Headless (no window, only globalThis) + Symbol ASSETS
      const fakeA = {
        KTX2Loader: class { setTranscoderPath(p) { this.p = p; return this; } detectSupport() { return this; } dispose() {} },
        GLTFLoader: class { setMeshoptDecoder() { return this; } setKTX2Loader() { return this; } },
        HDRLoader: class {},
        MeshoptDecoder: {},
      };
      const ctx = { globalThis: { ESH_ASSETS: fakeA }, Object, String, Number, Error, Promise };
      ctx.globalThis.globalThis = ctx.globalThis;
      vm.runInNewContext(src, ctx);
      const L = ctx.eshCreateLoaders({}, Symbol('assets'));
      L.dispose();
      aOk = !!L && !!L.ktx2 && !!L.gltf && !!L.hdr && L.ktx2.p === 'assets/pack/vendor/basis/';
    } catch (_) {}
    check('F610a_loader_snippet_headless_and_symbol_assets_safe', aOk, `aOk=${aOk}`);

    try {
      let loadedUrl = '';
      const fakeT = {
        RepeatWrapping: 1000, SRGBColorSpace: 'srgb', NoColorSpace: '',
        TextureLoader: class { async loadAsync(u) { loadedUrl = u; return {}; } },
        MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); } },
      };
      const ctx = { window: { THREE: fakeT }, Object, String, Number, Error, Promise };
      vm.runInNewContext(src, ctx);
      const fakeL = { ktx2: { async loadAsync(u) { loadedUrl = u; return {}; } } };
      let rejTrav = false, rejSize = false, rejSym = false;
      try { await ctx.eshMaterial(fakeL, '../../etc/passwd', { size: 512, ktx: true }); } catch (_) { rejTrav = true; }
      try { await ctx.eshMaterial(fakeL, 'concrete', { size: -1, ktx: true }); } catch (_) { rejSize = true; }
      try { await ctx.eshMaterial(fakeL, Symbol('m'), { size: 512, ktx: true }); } catch (_) { rejSym = true; }
      bOk = rejTrav && rejSize && rejSym && loadedUrl === '';
    } catch (_) {}
    check('F610b_loader_snippet_eshMaterial_blocks_traversal_and_bad_size', bOk, `bOk=${bOk}`);

    try {
      let hdrLoaded = '';
      let pmremDisposed = 0, texDisposed = 0;
      const fakeT = {
        EquirectangularReflectionMapping: 303,
        PMREMGenerator: class {
          fromEquirectangular() { return { texture: {}, dispose() { pmremDisposed++; throw new Error('pmrem boom'); } }; }
          dispose() {}
        },
      };
      const ctx = { window: { THREE: fakeT }, Object, String, Number, Error, Promise };
      vm.runInNewContext(src, ctx);
      const fakeL = { hdr: { async loadAsync(u) { hdrLoaded = u; return { dispose() { texDisposed++; } }; } } };
      let rejTrav = false;
      try { await ctx.eshSky(fakeL, {}, { userData: Object.freeze({}) }, '../secret'); } catch (_) { rejTrav = true; }
      const scene = { userData: Object.freeze({}) };
      const res = await ctx.eshSky(fakeL, {}, scene, 'quarry_01');
      res.dispose();
      res.dispose(); // idempotent & isolated
      cOk = rejTrav && hdrLoaded.endsWith('sky/quarry_01_512.hdr') && pmremDisposed === 1 && texDisposed === 1;
    } catch (_) {}
    check('F610c_loader_snippet_eshSky_blocks_traversal_frozen_userData_and_dispose', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 143, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R143 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
