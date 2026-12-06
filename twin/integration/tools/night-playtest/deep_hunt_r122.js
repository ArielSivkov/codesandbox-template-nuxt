#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r122.js — Round 122 TDD Deep Hunt (F523–F526)
 * Targets:
 *   F523: twin/lab/cloud/fusion-addon.js
 *   F524: twin/lab/cloud/radar.js
 *   F525: twin/procgen/js/capture.js
 *   F526: twin/procgen/js/viewer.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

async function runNodeChecks() {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });

  // ---- F523: lab/cloud/fusion-addon.js ----
  {
    const src = read('lab/cloud/fusion-addon.js');
    const ctx = {
      OFFSET: [1507.82, 757.76],
      wgs84ToItm: () => ({ E: 166000, N: 634000 }),
      hfovDeg: (w, h) => 60,
      visible: () => [],
      fetch: async () => { throw new Error('offline'); },
      DecompressionStream: globalThis.DecompressionStream,
      Response: globalThis.Response,
      Map, Set, Array, Object, Math, Number, String, JSON, Date, parseInt, console,
    };
    vm.runInNewContext(src, ctx);

    // F523a: ashKeys handles non-array KV JSON & offline fetch error without throwing
    let ashOk = false;
    try {
      const s = await ctx.ashKeys({ KV: { async get() { return '12345'; }, async put() {} } });
      ashOk = s instanceof Set && s.size === 0;
    } catch (_) { ashOk = false; }
    check('F523a_fusion_ashkeys_nonarray_and_offline', ashOk, `ashOk=${ashOk}`);

    // F523b: fuse rejects non-string / Symbol / '..' o.id without throwing TypeError
    let fuseOk = false;
    try {
      const puts = [];
      const env = { KV: { async get() { return null; }, async put(k, v) { puts.push(k); } } };
      const sym = Symbol('id');
      const v = { buildings: [{ id: sym, dist_m: 10 }, { id: '../evil', dist_m: 10 }] };
      const n = await ctx.fuse(env, 'p1', v, { buildings: [{ id: sym, floors_counted: 3 }, { id: '../evil', floors_counted: 4 }] });
      fuseOk = n === 0 && puts.length === 0;
    } catch (_) { fuseOk = false; }
    check('F523b_fusion_fuse_symbol_and_traversal_id', fuseOk, `fuseOk=${fuseOk}`);

    // F523c: viewPrompt skips null entries and inView guards Symbol video dimensions
    let vpOk = false, ivOk = false;
    try {
      const txt = ctx.viewPrompt({ buildings: [null, undefined, { id: 'w1', from_pct: 10, to_pct: 20, dist_m: 30 }] });
      vpOk = typeof txt === 'string' && txt.includes('w1');
      const iv = await ctx.inView({ KV: { async get() { return '[]'; }, async put() {} } }, {
        pos: { lat: 31.8, lon: 34.65 }, heading: 90, video: { width: Symbol('w'), height: Symbol('h') },
      });
      ivOk = iv && iv.cam && Number.isFinite(iv.cam.hfov);
    } catch (_) { vpOk = false; ivOk = false; }
    check('F523c_fusion_viewprompt_null_and_inview_symbol', vpOk && ivOk, `vpOk=${vpOk} ivOk=${ivOk}`);
  }

  // ---- F524: lab/cloud/radar.js ----
  {
    const src = read('lab/cloud/radar.js');
    const mod = await import(pathToFileURL(path.join(ROOT, 'lab/cloud/radar.js')).href + '?t=' + Date.now());

    // F524a: HF_TAGS, GH_TOPICS, UA frozen
    const hasFreeze = /HF_TAGS\s*=\s*Object\.freeze\(/.test(src) && /GH_TOPICS\s*=\s*Object\.freeze\(/.test(src) && /UA\s*=\s*Object\.freeze\(/.test(src);
    check('F524a_radar_constants_frozen', hasFreeze, `hasFreeze=${hasFreeze}`);

    // F524b: radarSummary guards non-plain-object KV values & radar() catches KV errors cleanly
    let kvErrOk = false;
    try {
      const r = await mod.radar({ KV: { async get() { throw new Error('kv down'); }, async put() { throw new Error('kv down'); } } }, 'm1', true);
      kvErrOk = r === null;
    } catch (_) { kvErrOk = false; }
    const hasPlainObjGuard = /!rep\s*\|\|\s*typeof rep !== 'object'\s*\|\|\s*Array\.isArray\(rep\)/.test(src);
    check('F524b_radar_kv_err_and_plain_obj_guard', kvErrOk && hasPlainObjGuard, `kvErrOk=${kvErrOk} plainObj=${hasPlainObjGuard}`);

    // F524c: radarSummary handles NaN/negative rep.tries and Symbol model safely
    let triesOk = false;
    try {
      let saved = null;
      const kv = {
        async get(k) {
          if (k === 'status') return '{}';
          if (k === 'radar:latest') return JSON.stringify({ date: '2026-12-06', fresh: 1, tries: -5, items: [{ id: 'a' }] });
          return null;
        },
        async put(k, v) { if (k === 'radar:latest') saved = JSON.parse(v); },
      };
      await mod.radarSummary({ KV: kv, AI: { async run() { return { output_text: 'ok' }; } } }, Symbol('m'));
      triesOk = saved && saved.tries === 1;
    } catch (_) { triesOk = false; }
    check('F524c_radar_summary_negative_tries_and_symbol_model', triesOk, `triesOk=${triesOk}`);
  }

  // ---- F525: procgen/js/capture.js ----
  {
    const src = read('procgen/js/capture.js');

    // F525a: headless load without window.ESH_ITM / document does not throw
    let headlessOk = false;
    try {
      const win = { Math, Number, String, Object, Array, Date, console, setInterval: () => 1 };
      win.window = win;
      vm.runInNewContext(src, win);
      headlessOk = true;
    } catch (_) { headlessOk = false; }
    check('F525a_capture_headless_guard', headlessOk, `headlessOk=${headlessOk}`);

    // F525b: null-safe set() and drawCompass() when DOM nodes or 2D context are missing
    let nullDomOk = false;
    try {
      const win = {
        ESH_ITM: { DECL_DEFAULT: 5 },
        document: { getElementById: () => null },
        setInterval: () => 1,
        Math, Number, String, Object, Array, Date, console,
      };
      win.window = win;
      vm.runInNewContext(src, win);
      nullDomOk = true;
    } catch (_) { nullDomOk = false; }
    check('F525b_capture_missing_dom_nodes_guard', nullDomOk, `nullDomOk=${nullDomOk}`);

    // F525c: source guards missing canvas 2d ctx, missing crypto.subtle, and clears interval on pagehide
    const hasCtxGuard = /if\s*\(!c\)\s*return|const x = c && c\.getContext && c\.getContext\('2d'\);\s*if\s*\(!x\)\s*return/.test(src);
    const hasSubtleGuard = /crypto\s*&&\s*crypto\.subtle/.test(src);
    const hasPagehide = /pagehide/.test(src) && /clearInterval/.test(src);
    check('F525c_capture_ctx_subtle_pagehide_guards', hasCtxGuard && hasSubtleGuard && hasPagehide,
      `ctx=${hasCtxGuard} subtle=${hasSubtleGuard} pagehide=${hasPagehide}`);
  }

  // ---- F526: procgen/js/viewer.js ----
  {
    const src = read('procgen/js/viewer.js');

    // F526a: headless load without THREE / ESH_PROCGEN / canvas does not throw
    let headlessOk = false;
    try {
      const win = { document: { getElementById: () => null }, Math, Number, String, Object, Array, console };
      win.window = win;
      vm.runInNewContext(src, win);
      headlessOk = true;
    } catch (_) { headlessOk = false; }
    check('F526a_viewer_headless_guard', headlessOk, `headlessOk=${headlessOk}`);

    // F526b: perf.gaps array is bounded (<= 600) to prevent unbounded memory leak
    const hasGapsCap = /perf\.gaps\.length\s*>\s*600\)\s*perf\.gaps\.shift\(\)/.test(src);
    check('F526b_viewer_perf_gaps_bounded', hasGapsCap, `hasGapsCap=${hasGapsCap}`);

    // F526c: decode() guards non-array/non-finite inputs and DOM lookups in setNight/boot are null-safe
    const hasDecodeGuard = /if\s*\(!Array\.isArray\(r\)\)\s*return\s*\[\]/.test(src);
    const hasNullElGuard = /const\s+bn\s*=\s*\$\('bNight'\)/.test(src) && /const\s+stEl\s*=\s*\$\('status'\)/.test(src);
    check('F526c_viewer_decode_and_dom_null_guards', hasDecodeGuard && hasNullElGuard,
      `decode=${hasDecodeGuard} domNull=${hasNullElGuard}`);
  }

  return results;
}

async function runLiveCheck() {
  const { chromium } = findPW();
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
  const br = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
  await pg.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await pg.waitForTimeout(3500);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
  await pg.waitForTimeout(2500);
  const st = await pg.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0, mode: window.YZW && window.YZW.mode && window.YZW.mode() }));
  const shot = path.join(__dirname, 'shots', `dh122_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0, errs, st, shot };
}

(async () => {
  const checks = await runNodeChecks();
  if (MODE === 'after') {
    const live = await runLiveCheck();
    checks.push({ id: 'LIVE_world_clean', pass: live.pass, detail: JSON.stringify(live.st) + (live.errs.length ? ' errs=' + live.errs.join('|') : '') });
  }
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} [${c.id}] ${c.detail}`);
  console.log(`\nDEEP_HUNT_R122 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R122_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
