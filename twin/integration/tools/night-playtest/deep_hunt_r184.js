#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R184 (F771-F774):
 *  - F771: twin/integration/world/js/game.js (synced 2x) — Symbol-safe fmt/esc, resize() guards 0 height + frame() catch handles non-Error throws, spawnAtLatLon rejects non-finite/Symbol & eDate validates y/mo/d
 *  - F772: twin/webgpu-lab/js/lab.js — summarize() isolates throwing inf getters, stop() isolates every GPU/listener disposal, startLab() isolates throwing opt getters + clamps dpr/counts + loadAshdod terminates W in finally + hotspot guards NaN
 *  - F773: twin/engine/map/js/app.js — Symbol-safe esc + clamped DPR/GPU_BUDGET, isolated disposeMesh/dropTile, null-safe W.onmessage & W.onerror rejects pending promises
 *  - F774: twin/integration/world/host/host.js (synced 2x) — notice() isolates throwing opts & Symbol kind, register() isolates throwing/Symbol id, bus.emit(Symbol) safe in fault reporting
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

async function runTests() {
  const bust = '?t=' + Date.now();
  const gameSrc = fs.readFileSync(path.join(TWIN, 'integration/world/js/game.js'), 'utf8');
  const labMod = await import(pathToFileURL(path.join(TWIN, 'webgpu-lab/js/lab.js')).href + bust);
  const labSrc = fs.readFileSync(path.join(TWIN, 'webgpu-lab/js/lab.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(TWIN, 'engine/map/js/app.js'), 'utf8');
  const hostSrc = fs.readFileSync(path.join(TWIN, 'integration/world/host/host.js'), 'utf8');

  // --- F771: integration/world/js/game.js ---
  // F771a: fmt() and esc() are Symbol-safe & esc(null)===''
  try {
    const fmtLine = gameSrc.match(/^const fmt = .*$/m);
    const escLine = gameSrc.match(/^const esc = .*$/m);
    const fn = new Function((fmtLine ? fmtLine[0] : '') + '\n' + (escLine ? escLine[0] : '') + '\nreturn { fmt, esc };')();
    const fSym = fn.fmt(Symbol('n'), 1);
    const eSym = fn.esc(Symbol('s'));
    const eNull = fn.esc(null);
    const ok = fSym === '—' && eSym === '' && eNull === '' && fn.esc('<a>') === '&lt;a&gt;';
    record('F771a_game_fmt_esc_symbol_safe', ok, `fSym=${fSym} eSym=${JSON.stringify(eSym)} eNull=${JSON.stringify(eNull)}`);
  } catch (e) {
    record('F771a_game_fmt_esc_symbol_safe', false, 'threw: ' + e.message);
  }

  // F771b: resize() clamps h>=1 & frame() catch handles non-Error throws (throw null)
  try {
    const resizeSafe = /function\s+resize\s*\(\)[^}]*Math\.max\(\s*1\s*,\s*h\s*\)/.test(gameSrc);
    const catchSafe = /catch\s*\(e\)\s*\{\s*const\s+\w+\s*=\s*e\s*&&\s*typeof\s+e\.message/.test(gameSrc);
    record('F771b_game_resize_and_frame_catch', resizeSafe && catchSafe, `resizeSafe=${resizeSafe} catchSafe=${catchSafe}`);
  } catch (e) {
    record('F771b_game_resize_and_frame_catch', false, 'threw: ' + e.message);
  }

  // F771c: spawnAtLatLon guards non-finite/Symbol lat/lon & eDate validates y/mo/d
  try {
    const spawnGuard = /async\s+function\s+spawnAtLatLon\s*\(lat,\s*lon[^)]*\)\s*\{\s*if\s*\(\s*!Number\.isFinite\(lat\)\s*\|\|\s*!Number\.isFinite\(lon\)\s*\)\s*return\s+false;/.test(gameSrc);
    const dateGuard = /\$\('eDate'\)\.onchange\s*=[\s\S]{0,240}Number\.isFinite\(y\)\s*&&\s*Number\.isFinite\(mo\)\s*&&\s*Number\.isFinite\(d\)/.test(gameSrc);
    record('F771c_game_spawn_and_edate_guards', spawnGuard && dateGuard, `spawnGuard=${spawnGuard} dateGuard=${dateGuard}`);
  } catch (e) {
    record('F771c_game_spawn_and_edate_guards', false, 'threw: ' + e.message);
  }

  // --- F772: webgpu-lab/js/lab.js ---
  // F772a: summarize() isolates throwing inf getters
  try {
    const r = labMod.summarize([16, 17, 16], [2, 3, 2], 3, throwingObj(['calls', 'tris']));
    const ok = r && r.n === 3 && Number.isFinite(r.fps) && r.calls === 0 && r.tris === 0;
    record('F772a_lab_summarize_throwing_inf', ok, `r=${JSON.stringify(r)}`);
  } catch (e) {
    record('F772a_lab_summarize_throwing_inf', false, 'threw: ' + e.message);
  }

  // F772b: stop() isolates removeEventListener, offControls, geometry/material/instancedMesh dispose
  try {
    const stopBlock = (labSrc.match(/stop\(\)\s*\{[\s\S]{0,900}\n\s*\},/) || [''])[0];
    const hasRemTry = /try\s*\{\s*removeEventListener/.test(stopBlock);
    const hasOffTry = /try\s*\{\s*if\s*\(offControls\)/.test(stopBlock);
    const hasGeoTry = /try\s*\{\s*if\s*\(obj\.geometry/.test(stopBlock);
    const hasMatTry = /try\s*\{\s*if\s*\(mt\s*&&\s*mt\.dispose\)/.test(stopBlock);
    record('F772b_lab_stop_isolated_disposal', hasRemTry && hasOffTry && hasGeoTry && hasMatTry,
      `rem=${hasRemTry} off=${hasOffTry} geo=${hasGeoTry} mat=${hasMatTry}`);
  } catch (e) {
    record('F772b_lab_stop_isolated_disposal', false, 'threw: ' + e.message);
  }

  // F772c: startLab isolates throwing opt getters (throws clean canvas required, not boom:mode) + loadAshdod finally W.terminate + hotspot NaN guard
  try {
    let errMsg = '';
    try { await labMod.startLab(throwingObj(['canvas', 'mode', 'counts', 'dpr', 'onStatus'])); } catch (e) { errMsg = e.message; }
    const hasFinallyW = /finally\s*\{\s*if\s*\(W\)\s*try\s*\{\s*W\.terminate\(\)/.test(labSrc);
    const hasHotspotGuard = /function\s+hotspot\(s\)[\s\S]{0,500}!best/.test(labSrc);
    const ok = /canvas is required/.test(errMsg) && hasFinallyW && hasHotspotGuard;
    record('F772c_lab_startLab_finally_and_hotspot', ok, `errMsg=${errMsg} finallyW=${hasFinallyW} hotspot=${hasHotspotGuard}`);
  } catch (e) {
    record('F772c_lab_startLab_finally_and_hotspot', false, 'threw: ' + e.message);
  }

  // --- F773: engine/map/js/app.js ---
  // F773a: esc() is Symbol-safe & DPR / GPU_BUDGET clamp negative/non-finite query params
  try {
    const escLine = appSrc.match(/^const esc = .*$/m);
    const fn = new Function((escLine ? escLine[0] : '') + '\nreturn esc;')();
    const eSym = fn(Symbol('x'));
    const dprGuard = /const\s+DPR\s*=[\s\S]{0,160}Math\.max\(\s*0\.25/.test(appSrc);
    const budGuard = /const\s+GPU_BUDGET\s*=[\s\S]{0,160}Math\.max\(\s*10000/.test(appSrc);
    const ok = eSym === '' && fn('<b>') === '&lt;b&gt;' && dprGuard && budGuard;
    record('F773a_app_esc_dpr_budget_guards', ok, `eSym=${JSON.stringify(eSym)} dpr=${dprGuard} bud=${budGuard}`);
  } catch (e) {
    record('F773a_app_esc_dpr_budget_guards', false, 'threw: ' + e.message);
  }

  // F773b: disposeMesh() and dropTile() isolate every remove/dispose (behavioral test)
  try {
    const dmMatch = (appSrc.match(/function\s+disposeMesh[\s\S]{0,400}\n\}/) || [''])[0];
    const dtMatch = (appSrc.match(/function\s+dropTile[\s\S]{0,500}\n\}/) || [''])[0];
    const harness = new Function('let gpuVerts = 123;\n' + dmMatch + '\n' + dtMatch + '\nreturn { dropTile, getGpu: () => gpuVerts };')();
    let texDisposed = false, geoDisposed = false;
    const t = {
      verts: 123, lod: 2,
      mesh: { b: { parent: { remove() { throw new Error('rem'); } }, geometry: { dispose() { geoDisposed = true; } } } },
      heatMat: { dispose() { throw new Error('hm'); } },
      heatTex: { dispose() { texDisposed = true; } }
    };
    harness.dropTile(t);
    const ok = geoDisposed && texDisposed && t.mesh.b === null && t.heatMat === null && t.heatTex === null && t.lod === -1 && harness.getGpu() === 0;
    record('F773b_app_disposeMesh_dropTile_isolated', ok, `geo=${geoDisposed} tex=${texDisposed} lod=${t.lod} gpu=${harness.getGpu()}`);
  } catch (e) {
    record('F773b_app_disposeMesh_dropTile_isolated', false, 'threw: ' + e.message);
  }

  // F773c: W.onmessage guards null e.data & W.onerror rejects pending promises
  try {
    const onmsgGuard = /W\.onmessage\s*=\s*e\s*=>\s*\{\s*const\s+d\s*=\s*e\s*&&\s*e\.data;\s*if\s*\(!d\s*\|\|\s*typeof\s+d\s*!==\s*'object'\)\s*return;/.test(appSrc);
    const onerrRejects = /W\.onerror\s*=\s*\(\)\s*=>\s*\{[\s\S]{0,250}pending\.clear\(\)/.test(appSrc);
    record('F773c_app_worker_onmessage_onerror', onmsgGuard && onerrRejects, `onmsg=${onmsgGuard} onerr=${onerrRejects}`);
  } catch (e) {
    record('F773c_app_worker_onmessage_onerror', false, 'threw: ' + e.message);
  }

  // --- F774: integration/world/host/host.js ---
  function loadHostStub() {
    const bodyChildren = [];
    const makeEl = (tag) => {
      const ch = [];
      const cls = new Set();
      return {
        tagName: tag, id: '', className: '', innerHTML: '', textContent: '', style: {}, children: ch,
        classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: c => cls.has(c) ? cls.delete(c) : cls.add(c) },
        setAttribute() {}, getAttribute() { return ''; },
        appendChild(c) { ch.push(c); return c; },
        remove() { const i = ch.indexOf(this); if (i >= 0) ch.splice(i, 1); },
        get firstChild() { return ch[0] || null; },
        querySelector() { return null; }, querySelectorAll() { return []; },
        addEventListener() {}, removeEventListener() {}
      };
    };
    const body = makeEl('body');
    const doc = {
      body, head: makeEl('head'), readyState: 'loading',
      createElement: makeEl, getElementById: id => body.children.find(c => c.id === id) || null,
      querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, removeEventListener() {}
    };
    const W = { devicePixelRatio: 1, matchMedia: () => ({ matches: false }), localStorage: { getItem: () => null, setItem() {} } };
    new Function('window', 'document', 'location', 'matchMedia', 'localStorage', 'performance', 'addEventListener', 'removeEventListener', 'setTimeout', 'clearTimeout', 'requestAnimationFrame', hostSrc)(
      W, doc, { search: '', href: 'http://127.0.0.1/', pathname: '/' }, W.matchMedia, W.localStorage, { now: () => 0 }, () => {}, () => {}, () => 1, () => {}, () => 1
    );
    return { W, doc };
  }

  // F774a: notice() isolates throwing opts getters & Symbol kind
  try {
    const { W } = loadHostStub();
    W.YZW.notice('hello', throwingObj(['kind', 'ms', 'action']));
    W.YZW.notice('hello2', { kind: Symbol('k'), ms: 100 });
    record('F774a_host_notice_throwing_and_symbol', true, 'notice survived throwing opts & Symbol kind');
  } catch (e) {
    record('F774a_host_notice_throwing_and_symbol', false, 'threw: ' + e.message);
  }

  // F774b: register() isolates throwing def.id getter & rejects Symbol/empty id
  try {
    const { W } = loadHostStub();
    const r1 = W.YZW.register(throwingObj(['id', 'name']));
    const r2 = W.YZW.register({ id: Symbol('symPlugin'), name: 'bad' });
    const r3 = W.YZW.register({ id: '   ', name: 'blank' });
    const ok = r1 === undefined && r2 === undefined && r3 === undefined;
    record('F774b_host_register_throwing_and_symbol_id', ok, `r1=${r1} r2=${r2} r3=${r3}`);
  } catch (e) {
    record('F774b_host_register_throwing_and_symbol_id', false, 'threw: ' + e.message);
  }

  // F774c: bus.emit(Symbol('ev')) with throwing owned subscriber does not crash on string concat
  try {
    const { W } = loadHostStub();
    const rec = W.YZW.register({ id: 'test-sym-bus', name: 'sym', init() {} });
    W.YZW.bus.on(Symbol.for('test.ev'), () => { throw new Error('sub-boom'); }, rec);
    W.YZW.bus.emit(Symbol.for('test.ev'), 123);
    record('F774c_host_bus_emit_symbol_safe', true, 'bus.emit(Symbol) contained subscriber fault cleanly');
  } catch (e) {
    record('F774c_host_bus_emit_symbol_safe', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh184_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R184 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R184_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
