'use strict';
// Deep Hunt Round 178 — F747–F750 (engine/map/js/tileworker.js, lab/cloud/frustum.js, lab/cloud/radar.js, lab/cloud/fusion-addon.js)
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
  const bust = '?r178=' + Date.now();

  // --- F747: engine/map/js/tileworker.js ---
  const twSrc = fs.readFileSync(path.join(TWIN, 'engine/map/js/tileworker.js'), 'utf8');
  try {
    const fr = Object.freeze({});
    vm.runInNewContext(twSrc, { self: fr, window: fr, document: {}, Map, Set, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, Object, Array, Math, Number, String, Promise, console });
    record('F747a_tileworker_frozen_G', true, 'tileworker.js survives frozen global');
  } catch (e) {
    record('F747a_tileworker_frozen_G', false, 'threw: ' + e.message);
  }

  try {
    const ctx = {
      self: {}, window: {}, document: {},
      THREE: { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } },
      Map, Set, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, Object, Array, Math, Number, String, Promise, performance: { now: () => 0 }, TextDecoder, console,
    };
    ctx.self = ctx; ctx.window = ctx;
    vm.runInNewContext(twSrc, ctx);
    const r1 = await ctx.YZWorkerLocal.handle(throwingObj(['type']));
    const r2 = await ctx.YZWorkerLocal.handle({ type: 'init', cfg: throwingObj(['base', 'tile']) });
    const ok = r1 && r1.ok === false && r2 && r2.ok === true;
    record('F747b_tileworker_handle_throwing_getters', ok, `r1=${JSON.stringify(r1)} r2=${JSON.stringify(r2)}`);
  } catch (e) {
    record('F747b_tileworker_handle_throwing_getters', false, 'threw: ' + e.message);
  }

  try {
    const tileV = JSON.stringify({ b: [{ i: 'w1', r: [[0, 0, 100, 0, 0, 100]], h: 100, z: 0, f: 3 }], rd: [], sea: [] });
    const ctx = {
      self: {}, window: {}, document: {},
      THREE: { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } },
      fetch: async (url) => ({
        ok: true,
        headers: { get: () => null },
        arrayBuffer: async () => url.endsWith('.json.gz') ? new TextEncoder().encode(tileV).buffer : { byteLength: 40 },
      }),
      Map, Set, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, Object, Array, Math, Number, String, Promise, performance: { now: () => 0 }, TextDecoder, console,
    };
    ctx.self = ctx; ctx.window = ctx;
    vm.runInNewContext(twSrc, ctx);
    const res = await ctx.YZWorkerLocal.handle({ type: 'build', key: '165_631', lod: Symbol('lod') });
    const ok = Array.isArray(res) && res[0] && res[0].key === '165_631';
    record('F747c_tileworker_symbol_lod_and_non_ab_terrain', ok, ok ? 'survived Symbol lod & non-ArrayBuffer terrain' : 'bad res');
  } catch (e) {
    record('F747c_tileworker_symbol_lod_and_non_ab_terrain', false, 'threw: ' + e.message);
  }

  // --- F748: lab/cloud/frustum.js ---
  const frMod = await import(pathToFileURL(path.join(TWIN, 'lab/cloud/frustum.js')).href + bust);
  try {
    const tiles = new Map([['0_0', { o: [0, 0], b: [throwingObj(['r', 'i', 'h', 'n'])] }]]);
    const r1 = frMod.visible(tiles, throwingObj(['E', 'N', 'heading', 'hfov']), throwingObj(['range']));
    const r2 = frMod.visible(tiles, { E: 0, N: 0, heading: 0, hfov: 60 }, throwingObj(['range']));
    const ok = Array.isArray(r1) && r1.length === 0 && Array.isArray(r2) && r2.length === 0;
    record('F748a_frustum_visible_throwing_getters', ok, `r1=${r1.length} r2=${r2.length}`);
  } catch (e) {
    record('F748a_frustum_visible_throwing_getters', false, 'threw: ' + e.message);
  }

  try {
    // Building directly North (+Y = +50m, width 20m: x=-10..+10). Heading 720° === 0° North!
    const tiles = new Map([['0_0', { o: [0, 0], b: [{ i: 'bNorth', h: 120, f: 4, r: [[-100, 500, 200, 0, 0, 100, -200, 0]] }] }]]);
    const vis0 = frMod.visible(tiles, { E: 0, N: 0, heading: 0, hfov: 60 });
    const vis720 = frMod.visible(tiles, { E: 0, N: 0, heading: 720, hfov: 60 });
    const visNeg = frMod.visible(tiles, { E: 0, N: 0, heading: -720, hfov: 60 });
    const ok = vis0.length === 1 && vis720.length === 1 && visNeg.length === 1 && vis720[0].id === 'bNorth';
    record('F748b_frustum_wrapped_heading_720_and_neg', ok, `v0=${vis0.length} v720=${vis720.length} vNeg=${visNeg.length}`);
  } catch (e) {
    record('F748b_frustum_wrapped_heading_720_and_neg', false, 'threw: ' + e.message);
  }

  try {
    const fTiny = frMod.hfovDeg(1920, 1080, 1e-308);
    const fHuge = frMod.hfovDeg(1920, 1080, 1e308);
    const ok = Number.isFinite(fTiny) && fTiny > 0 && fTiny < 179 && Number.isFinite(fHuge) && fHuge > 0.1;
    record('F748c_frustum_hfovDeg_extreme_f35', ok, `fTiny=${fTiny} fHuge=${fHuge}`);
  } catch (e) {
    record('F748c_frustum_hfovDeg_extreme_f35', false, 'threw: ' + e.message);
  }

  // --- F749: lab/cloud/radar.js ---
  const radMod = await import(pathToFileURL(path.join(TWIN, 'lab/cloud/radar.js')).href + bust);
  try {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (String(url).includes('github.com')) {
        return {
          ok: true,
          json: async () => ({ items: [{ full_name: 'org/repo1', stargazers_count: 99, description: { bad: 1 }, html_url: 'https://gh/1' }, { full_name: 'org/repo2', stargazers_count: 50, description: 'good', html_url: 'https://gh/2' }] }),
        };
      }
      return { ok: true, json: async () => [{ id: 'hf/m1', likes: 10 }] };
    };
    const kv = new Map();
    const env = { KV: { get: async k => kv.get(k) || null, put: async (k, v) => kv.set(k, v) } };
    const rep = await radMod.radar(env, 'm', true);
    globalThis.fetch = origFetch;
    const hasGh = rep && rep.items && rep.items.some(x => x.id === 'org/repo1') && rep.items.some(x => x.id === 'org/repo2');
    record('F749a_radar_gh_nonstring_description', !!hasGh, hasGh ? 'non-string gh description handled without dropping batch' : 'dropped gh batch');
  } catch (e) {
    record('F749a_radar_gh_nonstring_description', false, 'threw: ' + e.message);
  }

  try {
    const r1 = await radMod.radar(throwingObj(['KV']), 'm', true);
    await radMod.radarSummary(throwingObj(['KV']), 'm');
    const kv = new Map([['radar:latest', JSON.stringify({ date: '2026-12-09', fresh: 1, items: [{ id: 'a' }] })]]);
    const env2 = {
      KV: { get: async k => kv.get(k) || null, put: async (k, v) => kv.set(k, v) },
      AI: { run: async () => ({ output_text: { notAString: true } }) },
    };
    await radMod.radarSummary(env2, 'm');
    const saved = JSON.parse(kv.get('radar:latest'));
    const ok = r1 === null && typeof saved.summary === 'string';
    record('F749b_radar_throwing_env_and_nonstring_summary', ok, `r1=${r1} typeofSummary=${typeof saved.summary}`);
  } catch (e) {
    record('F749b_radar_throwing_env_and_nonstring_summary', false, 'threw: ' + e.message);
  }

  try {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    const kv = new Map([['radar:latest', JSON.stringify({ date: '2026-12-08', scanned: 20, fresh: 5, items: [{ id: 'keep' }] })]]);
    const env = { KV: { get: async k => kv.get(k) || null, put: async (k, v) => kv.set(k, v) } };
    const rep = await radMod.radar(env, 'm', true);
    globalThis.fetch = origFetch;
    const kept = JSON.parse(kv.get('radar:latest'));
    const ok = rep === null && kept.date === '2026-12-08' && !kv.has('radar:last');
    record('F749c_radar_outage_preserves_latest_and_allows_retry', ok, `rep=${rep} keptDate=${kept.date} hasLast=${kv.has('radar:last')}`);
  } catch (e) {
    record('F749c_radar_outage_preserves_latest_and_allows_retry', false, 'threw: ' + e.message);
  }

  // --- F750: lab/cloud/fusion-addon.js ---
  const fusSrc = fs.readFileSync(path.join(TWIN, 'lab/cloud/fusion-addon.js'), 'utf8');
  function loadFusion() {
    const ctx = {
      OFFSET: [1507.82, 757.76],
      wgs84ToItm: () => ({ E: 165000, N: 634000 }),
      hfovDeg: () => 60,
      visible: () => [],
      fetch: async () => ({ ok: false }),
      Map, Set, Array, Object, Number, Math, String, JSON, Date, parseInt, Response, console,
    };
    vm.runInNewContext(fusSrc, ctx);
    return ctx;
  }

  try {
    const f = loadFusion();
    const kv = new Map();
    const env = { KV: { get: async k => kv.get(k) || null, put: async (k, v) => kv.set(k, v) } };
    const n = await f.fuse(env, 'p1', { buildings: [{ id: 'w1', dist_m: Symbol('d'), map_floors: 4 }] }, { buildings: [{ id: 'w1', floors_counted: 5, confidence: Symbol('c'), roof_visible: true, ground_visible: true }] });
    record('F750a_fusion_fuse_symbol_conf_dist', n === 1, 'fused=' + n);
  } catch (e) {
    record('F750a_fusion_fuse_symbol_conf_dist', false, 'threw: ' + e.message);
  }

  try {
    const f = loadFusion();
    const saved = [];
    const env = {
      KV: {
        get: async () => null,
        put: async (k, v) => { if (k === 'bld:w1') throw new Error('kv put fail'); saved.push(k); },
      },
    };
    const n = await f.fuse(env, 'p1',
      { buildings: [{ id: 'w1', dist_m: 30, map_floors: 4 }, { id: 'w2', dist_m: 40, map_floors: 6 }] },
      { buildings: [{ id: 'w1', floors_counted: 4, confidence: 0.8 }, { id: 'w2', floors_counted: 6, confidence: 0.9 }] });
    const nBadEnv = await f.fuse(throwingObj(['KV']), 'p1', { buildings: [] }, { buildings: [] });
    record('F750b_fusion_fuse_kv_put_isolated', n === 1 && saved.includes('bld:w2') && nBadEnv === 0, `n=${n} saved=${JSON.stringify(saved)} nBadEnv=${nBadEnv}`);
  } catch (e) {
    record('F750b_fusion_fuse_kv_put_isolated', false, 'threw: ' + e.message);
  }

  try {
    const f = loadFusion();
    const iv = await f.inView(null, throwingObj(['pos', 'gps', 'heading', 'video']));
    const vp = f.viewPrompt(throwingObj(['buildings']));
    const ok = iv === null && vp === '';
    record('F750c_fusion_inView_viewPrompt_throwing_getters', ok, `iv=${iv} vp=${JSON.stringify(vp)}`);
  } catch (e) {
    record('F750c_fusion_inView_viewPrompt_throwing_getters', false, 'threw: ' + e.message);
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
      await page.screenshot({ path: path.join(SHOTS, 'dh178_world_after.jpg'), type: 'jpeg', quality: 80 });
      record('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const total = results.length;
  console.log(`\n=== DEEP HUNT R178 (${phase}): ${passed}/${total} ===`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R178_RESULTS.json'), JSON.stringify({ round: 178, phase, passed, total, checks: results }, null, 2));
  process.exit(phase === 'after' && passed < total ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
