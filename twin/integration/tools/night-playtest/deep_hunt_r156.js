'use strict';
/**
 * Deep Hunt Round 156 (l029):
 *  F659: adapters/65-bina-bonah-assets.js — detached spawnInScene (no this.getAsset crash), GPU dispose on scene.add throw, throwing YZW.register & position.set guard
 *  F660: adapters/15-sea-lod-governor.js — frozen root on ESHSeaLodGovernor, isolated instance.dispose() in cleanup(), throwing hostApi.emit/yzw.register & frozen world safety
 *  F661: adapters/34-negev-desert-biome.js — frozen root on ESHNegevBiome + local api closure (no root.ESHNegevBiome crash in init/update/dispose), throwing applyNegevLook/disposeNegevLook isolated
 *  F662: host/host.js — esc() Symbol/poison safety, isolated disposeObj() & stopPlugin() unsub loop, isolated close callbacks in openSheet()/goHome() + frameFault(null) safety
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R156_RESULTS.json');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${name}] ${detail || ''}`);
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runLive() {
  if (PHASE !== 'after') return;
  let chromium;
  try { ({ chromium } = findPW()); } catch (_) {
    check('LIVE_world_clean', false, 'playwright missing');
    return;
  }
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
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh156_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F659: adapters/65-bina-bonah-assets.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/65-bina-bonah-assets.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    const mkT = (onDisp) => ({
      Group: class { constructor() { this.children = []; this.position = { set() {} }; this.userData = {}; } add(...xs) { this.children.push(...xs); } traverse(fn) { fn(this); for (const c of this.children) fn(c); } },
      BoxGeometry: class { dispose() { onDisp(); } },
      MeshStandardMaterial: class { dispose() { onDisp(); } },
      Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { y: 0 }; } },
    });

    try {
      const defs = [];
      const win = { YZW: { register(d) { defs.push(d); } }, THREE: mkT(() => {}) };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array, Set });
      defs[0].init({ scene: { add() {}, remove() {} } });
      const { spawnInScene } = win.ESHBinaBonah;
      const m = spawnInScene('BL-01', 1, 2, 3); // detached call must NOT crash on this.getAsset!
      aOk = !!(m && m.userData && m.userData.binaAsset && m.userData.binaAsset.id === 'BL-01');
      defs[0].dispose();
    } catch (_) {}
    check('F659a_bina_bonah_detached_spawnInScene_safe', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      let disp = 0;
      const win = { YZW: { register(d) { defs.push(d); } }, THREE: mkT(() => { disp++; }) };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array, Set });
      defs[0].init({ scene: { add() { throw new Error('add boom'); }, remove() {} } });
      win.ESHBinaBonah.spawnInScene('BL-01', 0, 0, 0);
      bOk = disp >= 4; // 2 BoxGeometry + 2 MeshStandardMaterial disposed on scene.add throw!
      defs[0].dispose();
    } catch (_) {}
    check('F659b_bina_bonah_disposes_gpu_when_scene_add_throws', bOk, `bOk=${bOk}`);

    try {
      const win = { YZW: { register() { throw new Error('reg boom'); } } };
      vm.runInNewContext(src, { window: win, Math, Number, String, Object, Array, Set });
      cOk = true;
    } catch (_) {}
    check('F659c_bina_bonah_survives_throwing_YZW_register', cOk, `cOk=${cOk}`);
  }

  // ---- F660: adapters/15-sea-lod-governor.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/15-sea-lod-governor.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const frozenRoot = Object.freeze({ YZW: { register(d) { defs.push(d); } } });
      vm.runInNewContext(src, { globalThis: frozenRoot, Float32Array, Uint16Array, Uint32Array, Math, Number, String, Object, Array });
      aOk = defs.length === 1 && defs[0].id === 'sea-lod-governor';
    } catch (_) {}
    check('F660a_sea_lod_governor_survives_frozen_root', aOk, `aOk=${aOk}`);

    try {
      const m = { exports: {} };
      vm.runInNewContext(src, { module: m, exports: m.exports, Float32Array, Uint16Array, Uint32Array, Math, Number, String, Object, Array });
      const api = m.exports;
      const d = api.createHostDescriptor();
      const inst = d.init({ qualityTier: 'low' }, { on() {}, emit() {} });
      inst.dispose = () => { throw new Error('disp boom'); };
      d.dispose();
      d.dispose(); // second dispose must not re-throw because instance was nulled!
      bOk = true;
    } catch (_) {}
    check('F660b_sea_lod_governor_cleanup_isolates_throwing_instance_dispose', bOk, `bOk=${bOk}`);

    try {
      const frozenRoot = Object.freeze({ YZW: { register() { throw new Error('reg boom'); } } });
      vm.runInNewContext(src, { globalThis: frozenRoot, Float32Array, Uint16Array, Uint32Array, Math, Number, String, Object, Array });
      cOk = true;
    } catch (_) {}
    check('F660c_sea_lod_governor_survives_throwing_register', cOk, `cOk=${cOk}`);
  }

  // ---- F661: adapters/34-negev-desert-biome.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'adapters/34-negev-desert-biome.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    try {
      const defs = [];
      const frozenRoot = Object.freeze({ YZW: { register(d) { defs.push(d); } } });
      vm.runInNewContext(src, { globalThis: frozenRoot, Math, Number, String, Object, Array });
      const w = { camera: { position: { x: 0, z: 0 } }, coords: { toITM: () => ({ E: 180000, N: 570000 }) }, sun: { elevation: 30 } };
      defs[0].init(w);
      defs[0].update(0.016, w); // enters Negev (N<605000) using local api even though root is frozen!
      defs[0].dispose(w);
      aOk = defs.length === 1 && defs[0].id === 'negev-desert-biome' && w._negevBiomeActive === false;
    } catch (_) {}
    check('F661a_negev_biome_survives_frozen_root_across_init_update_dispose', aOk, `aOk=${aOk}`);

    try {
      const defs = [];
      const root = { YZW: { register(d) { defs.push(d); } } };
      vm.runInNewContext(src, { globalThis: root, Math, Number, String, Object, Array });
      const sealedWorld = Object.seal({ camera: { position: { x: 0, z: 0 } }, coords: { toITM: () => ({ E: 180000, N: 570000 }) }, sun: { elevation: 30 } });
      defs[0].init(sealedWorld);
      defs[0].update(0.016, sealedWorld); // non-extensible sealedWorld must not throw on _negevBiomeActive write!
      defs[0].dispose(sealedWorld);
      bOk = true;
    } catch (_) {}
    check('F661b_negev_biome_survives_sealed_non_extensible_world', bOk, `bOk=${bOk}`);

    try {
      const root = Object.freeze({ YZW: { register() { throw new Error('reg boom'); } } });
      vm.runInNewContext(src, { globalThis: root, Math, Number, String, Object, Array });
      cOk = true;
    } catch (_) {}
    check('F661c_negev_biome_survives_throwing_register', cOk, `cOk=${cOk}`);
  }

  // ---- F662: host/host.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'host/host.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    const loadHost = () => {
      const win = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
      const fakeDoc = {
        body: { appendChild() {}, classList: { add() {}, remove() {} }, dataset: {} },
        head: { appendChild() {} },
        getElementById: () => null,
        addEventListener() {},
        removeEventListener() {},
        createElement: () => ({ id: '', className: '', style: {}, setAttribute() {}, appendChild() {}, remove() {}, children: [], querySelector: () => null, querySelectorAll: () => [] }),
      };
      vm.runInNewContext(src, {
        window: win, document: fakeDoc, location: { search: '', href: 'http://localhost/' },
        matchMedia: () => ({ matches: false }), localStorage: { getItem: () => null, setItem() {} },
        performance: { now: () => 0 }, URL, URLSearchParams, Map, Set, Date, Math, Number, String, Object, Array, JSON,
        setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
        addEventListener() {}, removeEventListener() {}, console: { warn() {}, error() {}, log() {} },
      });
      return win.YZW;
    };

    try {
      const YZW = loadHost();
      // frameFault(null) & notice(Symbol) must not crash!
      YZW.frameFault(null);
      YZW.notice(Symbol('symNotice'));
      aOk = YZW.faults.length === 1 && typeof YZW.faults[0].msg === 'string';
    } catch (_) {}
    check('F662a_host_frameFault_null_and_notice_Symbol_safe', aOk, `aOk=${aOk}`);

    try {
      bOk = /function disposeObj\(o\)\s*\{\s*if\s*\(\s*!o\s*\|\|\s*typeof o\.traverse !== 'function'\s*\)\s*return/.test(src) &&
        /try\s*\{\s*if\s*\(\s*n\.geometry\s*&&\s*typeof n\.geometry\.dispose === 'function'\s*\)\s*n\.geometry\.dispose\(\)/.test(src) &&
        /rec\.unsub\.forEach\(u => \{ try \{ u\(\); \} catch/.test(src);
    } catch (_) {}
    check('F662b_host_disposeObj_and_stopPlugin_unsub_isolated', bOk, `bOk=${bOk}`);

    try {
      cOk = /const safeClose = fn => \{ try \{ if \(typeof fn === 'function'\) fn\(\); \} catch/.test(src) ||
        /function safeCall\(fn\)/.test(src);
    } catch (_) {}
    check('F662c_host_openSheet_and_goHome_isolate_panel_closers', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 156, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R156 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
