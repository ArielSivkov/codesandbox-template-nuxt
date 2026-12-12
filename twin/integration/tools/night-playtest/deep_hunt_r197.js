#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R197 (F823-F826):
 *  - F823: twin/sky/plugin/15-sky.js (synced x4) — throwing YZW.register guard, mid-build GPU throw disposes stars/mw/moon/planets (0 leaks), throwing world getters / frozen el isolated in update()/dispose()/hudPanels
 *  - F824: twin/integration/world/adapters/33-lookpro.js (synced x2) — throwing window.YZW getter at load, throwing def.settings after def.init disposes def + restores atmosphere, re-entrant dispose + throwing setTimeout isolated
 *  - F825: twin/integration/world/adapters/40-dev.js (synced x2) — throwing YZW.register guard, throwing world.data in dispose() still cleans overlays/plot/UI, throwing world getters isolated in modes[0].update()/exit()/render()
 *  - F826: twin/integration/world/adapters/53-materials-hd.js (synced x2) — throwing YZW.register guard, throwing world.stats/quality/camera isolated in update()/H.reload(), missing tex.userData in H.stats() & missing global window in nightK() isolated
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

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

async function runTests() {
  const s15Src = fs.readFileSync(path.join(TWIN, 'sky/plugin/15-sky.js'), 'utf8');
  const s15Int = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/15-sky.js'), 'utf8');
  const s15Prev = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/15-sky.js'), 'utf8');
  const s15Adp = fs.readFileSync(path.join(TWIN, 'integration/adapters/15-sky.js'), 'utf8');

  const s33 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/33-lookpro.js'), 'utf8');
  const s33P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/33-lookpro.js'), 'utf8');

  const s40 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/40-dev.js'), 'utf8');
  const s40P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/40-dev.js'), 'utf8');

  const s53 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/53-materials-hd.js'), 'utf8');
  const s53P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/53-materials-hd.js'), 'utf8');

  // --- F823: 15-sky.js (x4) ---
  try {
    new Function('YZW', 'window', s15Src)({ register() { throw new Error('boom:reg15'); } }, {});
    record('F823a_sky15_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F823a_sky15_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, ptsN = 0;
    const created = [], disposed = [];
    const mk = (tag) => { const o = { tag, dispose() { disposed.push(tag); } }; created.push(o); return o; };
    const THREE = {
      AdditiveBlending: 2,
      Matrix4: function () { return { set() {}, setPosition() {} }; },
      Vector3: function () { return { set() {} }; },
      ShaderMaterial: function () { return mk('smat'); },
      BufferGeometry: function () { const o = mk('bg'); o.setAttribute = () => {}; return o; },
      BufferAttribute: function (a) { return { array: a }; },
      SphereGeometry: function () { return mk('sph'); },
      Points: function (g, m) { if (++ptsN === 2) throw new Error('boom:mw15'); return { geometry: g, material: m }; },
      Mesh: function (g, m) { return { geometry: g, material: m }; },
    };
    const fakeSky = {
      itmConvergenceDeg: () => -0.29,
      createSkyState: () => ({
        stars: { n: 2, eq: new Float32Array([1, 0, 0, 0, 1, 0]), bv: [0.5, 0.5], mag: [1, 2] },
        update() {},
        bodies: { Moon: { phase: 0.5, altApparent: 10 }, Sun: { altApparent: -20 } },
      }),
      milkyWay: () => [{ v: [1, 0, 0], w: 1 }],
    };
    const win = { THREE, ESH27Sky: fakeSky };
    new Function('YZW', 'window', s15Src)({ register(d) { def = d; } }, win);
    try { def.init({ clock: { date: new Date() }, providers: {} }, { group: () => ({ add() {} }), on() {} }); } catch (_) {}
    const leaked = created.length - disposed.length;
    record('F823b_sky15_midbuild_throw_no_gpu_leak', created.length >= 4 && leaked === 0, `created=${created.length} disposed=${disposed.length} leaked=${leaked}`);
  } catch (e) {
    record('F823b_sky15_midbuild_throw_no_gpu_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s15Src.replace('const K = {', 'const K = globalThis.__K15 = {');
    new Function('YZW', 'window', inst)({ register(d) { def = d; } }, {});
    globalThis.__K15.st = { bodies: { Moon: { phase: 0.5, altApparent: 10 } } };
    globalThis.__K15.S = {};
    globalThis.__K15.m4 = {};
    globalThis.__K15.stars = {};
    globalThis.__K15.mw = {};
    globalThis.__K15.moon = {};
    globalThis.__K15.planets = {};
    def.update(0.016, { get clock() { throw new Error('boom:clk15'); } });
    def.hudPanels[0].render(Object.freeze({ textContent: '', innerHTML: '' }), { get clock() { throw new Error('boom:clk15h'); } });
    def.dispose({ get providers() { throw new Error('boom:prov15'); } });
    delete globalThis.__K15;
    const synced4 = s15Src === s15Int && s15Src === s15Prev && s15Src === s15Adp;
    record('F823c_sky15_throwing_world_frozen_el_and_synced4', synced4, `synced4=${synced4}`);
  } catch (e) {
    delete globalThis.__K15;
    record('F823c_sky15_throwing_world_frozen_el_and_synced4', false, 'threw: ' + e.message);
  }

  // --- F824: 33-lookpro.js (x2) ---
  try {
    const win = {};
    Object.defineProperty(win, 'YZW', { get() { throw new Error('boom:yzw33'); } });
    new Function('window', s33)(win);
    record('F824a_lookpro33_throwing_window_yzw_getter', true, 'survived throwing window.YZW getter');
  } catch (e) {
    record('F824a_lookpro33_throwing_window_yzw_getter', false, 'threw: ' + e.message);
  }
  try {
    let def = null, lpDisposed = 0, atmoState = true;
    const yzw = {
      register(d) { def = d; },
      plugins() { return [{ id: 'atmosphere', state: atmoState ? 'on' : 'off' }]; },
      enable(id, on) { if (id === 'atmosphere') atmoState = !!on; },
    };
    const fakeLP = {
      plugin() {
        return {
          async init() {},
          update() {},
          render() {},
          get settings() { throw new Error('boom:settings33'); },
          dispose() { lpDisposed++; },
        };
      },
    };
    const win = { YZW: yzw, LookPro: fakeLP };
    new Function('window', s33)(win);
    try { await def.init({}, {}); } catch (_) {}
    record('F824b_lookpro33_init_throwing_def_settings_disposes', lpDisposed === 1 && atmoState === true, `lpDisposed=${lpDisposed} atmoState=${atmoState}`);
  } catch (e) {
    record('F824b_lookpro33_init_throwing_def_settings_disposes', false, 'threw: ' + e.message);
  }
  try {
    let def = null, dispCalls = 0;
    const yzw = {
      register(d) { def = d; },
      plugins() { return [{ id: 'atmosphere', state: 'on' }]; },
      enable() {},
    };
    const fakeLP = {
      plugin() {
        return {
          async init() {},
          dispose() { dispCalls++; if (dispCalls < 5) def.dispose({}); },
        };
      },
    };
    const win = { YZW: yzw, LookPro: fakeLP };
    new Function('window', 'setTimeout', s33)(win, () => { throw new Error('boom:st33'); });
    await def.init({}, {});
    def.dispose({});
    record('F824c_lookpro33_dispose_reentrant_throwing_st_and_synced', dispCalls === 1 && s33 === s33P, `dispCalls=${dispCalls} synced=${s33 === s33P}`);
  } catch (e) {
    record('F824c_lookpro33_dispose_reentrant_throwing_st_and_synced', false, 'threw: ' + e.message);
  }

  // --- F825: 40-dev.js (x2) ---
  try {
    new Function('YZW', 'window', 'document', s40)({ register() { throw new Error('boom:reg40'); } }, {}, { getElementById: () => null });
    record('F825a_dev40_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F825a_dev40_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null, uiRemoved = 0, ovDisposed = 0;
    const inst = s40.replace('const D = {', 'const D = globalThis.__D40 = {');
    new Function('YZW', 'window', 'document', inst)({ register(d) { def = d; } }, {}, { getElementById: () => null });
    globalThis.__D40.on = true;
    globalThis.__D40.ui = { remove() { uiRemoved++; } };
    globalThis.__D40.ov.set('k1', { geometry: { dispose() { ovDisposed++; } }, material: { dispose() {} } });
    def.dispose({ get data() { throw new Error('boom:data40'); } });
    const clean = uiRemoved === 1 && ovDisposed === 1 && globalThis.__D40.on === false && globalThis.__D40.ov.size === 0;
    delete globalThis.__D40;
    record('F825b_dev40_dispose_throwing_world_data_still_cleans', clean, `uiRemoved=${uiRemoved} ovDisposed=${ovDisposed}`);
  } catch (e) {
    delete globalThis.__D40;
    record('F825b_dev40_dispose_throwing_world_data_still_cleans', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    new Function('YZW', 'window', 'document', s40)({ register(d) { def = d; } }, {}, { getElementById: () => null });
    const uRes = def.modes[0].update(0.016, { get G27() { throw new Error('boom:g27_40'); } }, {});
    def.modes[0].exit({ get sunLight() { throw new Error('boom:sun40'); }, get data() { throw new Error('boom:d40e'); } });
    record('F825c_dev40_update_exit_throwing_world_and_synced', uRes === null && s40 === s40P, `uRes=${uRes} synced=${s40 === s40P}`);
  } catch (e) {
    record('F825c_dev40_update_exit_throwing_world_and_synced', false, 'threw: ' + e.message);
  }

  // --- F826: 53-materials-hd.js (x2) ---
  const fakeTHREE53 = {
    Vector2: function () { return { set() {} }; },
    Vector3: function () { return { set() {}, lengthSq() { return 1; }, normalize() {} }; },
    Color: function () { return { setRGB() {}, setScalar() { return this; } }; },
  };
  try {
    new Function('THREE', 'YZW', 'window', s53)(fakeTHREE53, { register() { throw new Error('boom:reg53'); } }, {});
    record('F826a_matshd53_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F826a_matshd53_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = {};
    const inst = s53.replace('const S = {', 'const S = globalThis.__S53 = {');
    new Function('THREE', 'YZW', 'window', inst)(fakeTHREE53, { register(d) { def = d; } }, win);
    def.update(0.016, { get stats() { throw new Error('boom:stats53'); } });
    globalThis.__S53.started = true;
    def.update(0.016, { get camera() { throw new Error('boom:cam53'); } });
    globalThis.__S53.world = { get quality() { throw new Error('boom:qual53'); } };
    win.YZHd.reload();
    delete globalThis.__S53;
    record('F826b_matshd53_update_reload_throwing_world', true, 'survived throwing stats/camera/quality');
  } catch (e) {
    delete globalThis.__S53;
    record('F826b_matshd53_update_reload_throwing_world', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = {};
    const inst = s53.replace('const S = {', 'const S = globalThis.__S53 = {');
    new Function('THREE', 'YZW', 'window', inst)(fakeTHREE53, { register(d) { def = d; } }, win);
    globalThis.__S53.tex = { bad: {} };
    const st = win.YZHd.stats();
    delete globalThis.__S53;
    record('F826c_matshd53_stats_missing_userdata_and_synced', st && st.gpuMB === 0 && s53 === s53P, `gpuMB=${st && st.gpuMB} synced=${s53 === s53P}`);
  } catch (e) {
    delete globalThis.__S53;
    record('F826c_matshd53_stats_missing_userdata_and_synced', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh197_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R197 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R197_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
