'use strict';
/**
 * Deep Hunt Round 164 (l029):
 *  F691: mods/plugins/buildings/plugin.js (synced 2x) — throwing YZW.register & unbound spec.dispose() guard, isolated dispose() across cardObs/lblBox/tiles/YZMAT/mats, Symbol-safe hint fields in classifyB
 *  F692: npc/js/npc.js (synced 3x) — frozen window guard on _win.NPC, isolated npc.dispose() across ui.dispose() & crowd.dispose() & npc.sim=null, isolated NPC.makeUI().dispose() across close/css/dlg/tags/bubs
 *  F693: weather/weather.js (synced via sync-copies) — Symbol-safe checkLatLon / buildHistoricalUrl / parseTime error messages, Symbol-safe +hours in buildForecastUrl & +wdRaw/+ccRaw/+is_day in normalizeOpenMeteo, Symbol-safe reason in normalizeOpenMeteo
 *  F694: mods/plugins/_common/mathooks.js (synced 2x) — throwing G.YZMAT getter guard, no phantom slot leak in S when override() factory throws, no phantom slot leak when override(slot, null) or provide(slot, null) is called on empty slot
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R164_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh164_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  // ---- F691: mods/plugins/buildings/plugin.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'mods/plugins/buildings/plugin.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F691a: throwing YZW.register does not crash script load
    try {
      const win = {};
      const sb = {
        window: win, document: {},
        YZW: { register() { throw new Error('reg-boom'); } },
        Object, Array, Map, Set, Math, Number, String, console,
      };
      vm.runInNewContext(src, sb);
      aOk = true;
    } catch (_) {}

    // F691b: dispose() still runs YZMAT.withdraw, clears window.YZBuildings & resets S when cardObs.disconnect() throws
    try {
      let spec = null;
      const withdrawn = [];
      let obsDisconnected = false, matDisposed = false;
      const win = {
        YZBuildings: { dummy: true },
        YZMAT: {
          provide(s, m) { return m; },
          on() { return () => {}; },
          withdraw(s) { withdrawn.push(s); if (withdrawn.length === 1) throw new Error('withdraw-boom'); },
          slots() { return []; },
        },
        ESHBuildings: {
          typology: { T: { VILLA: 1, WALKUP: 2, RAKEVET: 3, BLOCK: 4, TOWER: 5, COMMERCIAL: 6, PUBLIC: 7, INDUSTRIAL: 8, ANNEX: 9, LANDMARK: 10 }, T_HE: {}, seedOf: () => 1, classify: () => ({ code: 2, he: 'w', basis: 's', why: '' }), facadeFlags: () => ({}), pack: () => 0, rnd: () => 0.5, nightFactor: () => 0, litFraction: () => 0 },
          landmarks: { STANDALONE: [], landmarkOf: () => null, targetHeight: () => null },
          facades: {
            kitGeometry: () => ({ dispose() {} }),
            standaloneGeometry: () => ({ P: [], N: [], C: [], parts: {} }),
            createFacadeMaterial: () => ({ material: new THREE.MeshLambertMaterial(), uniforms: { uNight: { value: 0 }, uLit: { value: 0 }, uDetail: { value: 1 } } }),
            roofTileTexture: () => null,
          },
        },
      };
      class Dummy { constructor() { this.defines = {}; this.userData = {}; } dispose() { matDisposed = true; } }
      const THREE = {
        Color: class { set() {} },
        Vector3: class { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } },
        Vector4: class { constructor(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; } },
        MeshLambertMaterial: class extends Dummy {},
        MeshBasicMaterial: class extends Dummy {},
        LineDashedMaterial: class extends Dummy {},
        InstancedMesh: class { constructor(g, m) { this.geometry = g; this.material = m; } dispose() {} },
        BufferGeometry: class { setAttribute() {} computeVertexNormals() {} computeBoundingSphere() {} dispose() {} },
        BufferAttribute: class {},
        Float32BufferAttribute: class {},
        BoxGeometry: class { translate() {} dispose() {} },
        CanvasTexture: class { dispose() {} },
        TextureLoader: class { load() { return { wrapS: 0, wrapT: 0, dispose() {} }; } },
        Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.userData = {}; } },
        RepeatWrapping: 1000, SRGBColorSpace: 'srgb', DoubleSide: 2,
      };
      win.ESHBuildings.facades.createFacadeMaterial = () => { const m = new THREE.MeshLambertMaterial(); m.userData = { uniforms: { uNight: { value: 0 }, uLit: { value: 0 }, uDetail: { value: 1 } } }; return m; };
      const mkEl = () => ({ id: '', style: {}, textContent: '', innerHTML: '', appendChild() {}, remove() { throw new Error('lbl-rem-boom'); }, getContext: () => ({ fillRect() {}, clearRect() {}, fillStyle: '' }) });
      const sb = {
        window: win,
        document: {
          currentScript: null,
          body: mkEl(),
          getElementById: () => ({ id: 'card', querySelector: () => null }),
          createElement: mkEl,
        },
        MutationObserver: class { observe() {} disconnect() { obsDisconnected = true; throw new Error('obs-boom'); } },
        fetch: async () => ({ json: async () => ({ floors: 29, h: 96, towers: [], sources: [] }) }),
        YZW: { register(s) { spec = s; } },
        ESHBuildings: win.ESHBuildings,
        YZMAT: win.YZMAT,
        Object, Array, Map, Set, Math, Number, String, JSON, Promise, Float32Array, console: { warn() {}, log() {} },
      };
      vm.runInNewContext(src, sb);
      const world = { THREE, scene: { getObjectByName: () => null }, providers: {}, data: { tiles: new Map(), W: null } };
      const api = { group: () => ({ add() {} }), on: () => () => {}, eachTile: () => {} };
      await spec.init(world, api);
      spec.dispose(world);
      bOk = obsDisconnected && withdrawn.length === 6 && matDisposed && !('YZBuildings' in win);
    } catch (_) {}

    // F691c: Symbol hint fields (ty, h, floors, gf, m, rs) do not crash classifyB / onTile
    try {
      const sb3 = { document: { createElementNS: () => ({}), createElement: () => ({}) }, performance: { now: () => 0 }, console };
      sb3.window = sb3; sb3.self = sb3; sb3.globalThis = sb3;
      vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'vendor/three.min.js'), 'utf8'), sb3);
      const THREE = Object.create(sb3.THREE);
      THREE.TextureLoader = class { load() { return { wrapS: 0, wrapT: 0, dispose() {} }; } };
      let spec = null;
      const win = {
        YZMAT: { provide(s, m) { return m; }, on() { return () => {}; }, withdraw() {}, slots() { return []; } },
        ESHBuildings: {
          typology: { T: { VILLA: 1, WALKUP: 2, RAKEVET: 3, BLOCK: 4, TOWER: 5, COMMERCIAL: 6, PUBLIC: 7, INDUSTRIAL: 8, ANNEX: 9, LANDMARK: 10 }, T_HE: { 2: 'w' }, seedOf: () => 1, classify: () => ({ code: 2, he: 'w', basis: 's', why: '' }), facadeFlags: () => ({}), pack: () => 0, rnd: () => 0.5, nightFactor: () => 0, litFraction: () => 0 },
          landmarks: { STANDALONE: [], landmarkOf: () => null, targetHeight: () => null },
          facades: {
            kitGeometry: () => new THREE.BoxGeometry(1, 1, 1),
            standaloneGeometry: () => ({ P: [], N: [], C: [], parts: {} }),
            createFacadeMaterial: () => { const m = new THREE.MeshLambertMaterial(); m.userData = { uniforms: { uNight: { value: 0 }, uLit: { value: 0 }, uDetail: { value: 1 } } }; return m; },
            roofTileTexture: () => null,
          },
        },
      };
      const mkEl = () => ({ id: '', style: {}, textContent: '', innerHTML: '', appendChild() {}, remove() {}, getContext: () => ({ fillRect() {}, clearRect() {}, fillStyle: '' }) });
      const sb = {
        window: win,
        document: { currentScript: null, body: mkEl(), getElementById: () => null, createElement: mkEl },
        fetch: async () => ({ json: async () => ({ floors: 29, h: 96, towers: [], sources: [] }) }),
        YZW: { register(s) { spec = s; } },
        ESHBuildings: win.ESHBuildings, YZMAT: win.YZMAT,
        Object, Array, Map, Set, Math, Number, String, JSON, Promise, Float32Array, Uint16Array, Int16Array, Uint8Array, performance: { now: () => 0 }, console: { warn() {}, log() {} },
      };
      vm.runInNewContext(src, sb);
      const b = { id: 'b1', tile: '0_0', type: 'res', name: '', area: 200, floors: 4, h: 12, base: 0, top: 12, cx: 5, cz: 5, n: 4, p: [0, 0, 10, 0, 10, 10, 0, 10] };
      const tile = { key: '0_0', blds: [b], roads: [], grp: new THREE.Group(), hi: { geometry: new THREE.BufferGeometry(), userData: {}, visible: true }, lo: null };
      const world = {
        THREE, scene: new THREE.Scene(),
        providers: { buildingHints: () => ({ ty: Symbol('t'), h: Symbol('h'), floors: Symbol('f'), gf: Symbol('g'), m: Symbol('m'), rs: Symbol('r') }) },
        data: { tiles: new Map([['0_0', tile]]), W: null, buildingById: () => b },
        quality: { tier: 'low' },
      };
      const api = { group: () => new THREE.Group(), on: () => () => {}, eachTile: (cb) => { cb(tile, 'add'); } };
      await spec.init(world, api);
      cOk = !!b._yz && typeof b._yz.code === 'number';
      spec.dispose(world);
    } catch (_) {}

    check('F691a_bld_plugin_register_throw', aOk, aOk ? 'throwing YZW.register guarded' : 'threw');
    check('F691b_bld_plugin_dispose_isolated', bOk, bOk ? 'dispose clears mats/YZMAT/YZBuildings despite obs/withdraw throws' : 'leaked');
    check('F691c_bld_plugin_symbol_hints', cOk, cOk ? 'Symbol hint fields guarded in classifyB' : 'threw on Symbol');
  }

  // ---- F692: npc/js/npc.js ----
  {
    const src = fs.readFileSync(path.join(TWIN, 'npc/js/npc.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F692a: frozen window does not throw at script load
    try {
      const frozen = Object.freeze({});
      vm.runInNewContext(src, { window: frozen, Object, Array, Map, Set, Math, Number, String, console });
      aOk = true;
    } catch (_) {}

    // F692b: npc.dispose() still calls crowd.dispose() & sets npc.sim=null when npc.ui.dispose() throws
    try {
      let crowdDisposed = false;
      const win = {
        THREE: { Vector3: class { set() { return this; } project() { return this; } } },
        NPCLife: { create: () => ({ named: [], agents: [], update() {} }) },
        NPCDialogue: { validate: () => ({ ok: true, errors: [] }), LLMHook: () => ({}) },
        NPCCrowd: { create: async () => ({ update() {}, dispose() { crowdDisposed = true; } }) },
      };
      const sb = { window: win, document: undefined, performance: { now: () => 0 }, Object, Array, Map, Set, Math, Number, String, Promise, console: { warn() {} } };
      vm.runInNewContext(src, sb);
      const W = { tiles: new Map(), OX: 0, OY: 0, H: () => 0, isSea: () => false, buildingAt: () => null, near: () => [] };
      const npc = await win.NPC.create({ scene: {}, camera: {}, renderer: {}, W, ui: false, dialogues: { trees: [] } });
      npc.ui = { dispose() { throw new Error('ui-disp-boom'); } };
      npc.dispose();
      bOk = crowdDisposed && npc.sim === null;
    } catch (_) {}

    // F692c: NPC.makeUI().dispose() still removes dlg & bubs when css.remove() throws
    try {
      let dlgRem = false, bubRem = false;
      const mkEl = (tag) => {
        const el = {
          tagName: tag.toUpperCase(), id: '', className: '', textContent: '', innerHTML: '',
          style: {}, children: [],
          appendChild(c) { this.children.push(c); return c; },
          remove() { if (this.id === 'npcUiCss') throw new Error('css-rem-boom'); if (this.id === 'npcDlg') dlgRem = true; if (this.className === 'npcBub') bubRem = true; },
        };
        return el;
      };
      const doc = { head: mkEl('head'), body: mkEl('body'), getElementById: () => null, createElement: mkEl };
      const win = { THREE: { Vector3: class {} } };
      const sb = { window: win, document: doc, performance: { now: () => 0 }, Object, Array, Map, Set, Math, Number, String, console };
      vm.runInNewContext(src, sb);
      const ui = win.NPC.makeUI({ endTalk() {} }, {});
      ui.bubble({ x: 0, y: 0, z: 0 }, 'hi');
      ui.dispose();
      cOk = dlgRem && bubRem;
    } catch (_) {}

    check('F692a_npc_frozen_window', aOk, aOk ? 'frozen window guarded' : 'threw on frozen window');
    check('F692b_npc_dispose_isolated', bOk, bOk ? 'crowd disposed & sim nulled despite ui.dispose throw' : 'leaked');
    check('F692c_npc_ui_dispose_isolated', cOk, cOk ? 'dlg & bubs removed despite css.remove throw' : 'leaked');
  }

  // ---- F693: weather/weather.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'weather/weather.js')).href + '?v=' + Date.now());
    let aOk = false, bOk = false, cOk = false;

    // F693a: Symbol lat/date produce clean validation TypeError (not Symbol-to-string error)
    try {
      let e1 = null, e2 = null;
      try { mod.buildForecastUrl({ lat: Symbol('lat'), lon: 34.6 }); } catch (e) { e1 = e; }
      try { mod.buildHistoricalUrl({ lat: 31.8, lon: 34.6, date: Symbol('d') }); } catch (e) { e2 = e; }
      aOk = !!(e1 && e1.name === 'TypeError' && /lat/.test(e1.message) && e2 && e2.name === 'TypeError' && /תאריך/.test(e2.message));
    } catch (_) {}

    // F693b: Symbol hours in buildForecastUrl & Symbol wind_direction/cloud_cover/is_day in normalizeOpenMeteo do not crash
    try {
      const url = mod.buildForecastUrl({ lat: 31.8, lon: 34.6, hours: Symbol('h') });
      const norm = mod.normalizeOpenMeteo({
        latitude: 31.8, longitude: 34.6, utc_offset_seconds: Symbol('off'),
        current: { time: 1700000000, temperature_2m: 22, wind_speed_10m: 5, wind_direction_10m: Symbol('wd'), cloud_cover: Symbol('cc'), is_day: Symbol('d') },
      });
      bOk = /forecast_hours=48/.test(url) && norm.current && norm.current.wind_dir_deg === null && norm.current.cloud_cover === null && norm.current.is_day === null;
    } catch (_) {}

    // F693c: normalizeOpenMeteo({ error: true, reason: Symbol('r') }) throws clean Error (not Symbol-to-string TypeError)
    try {
      let err = null;
      try { mod.normalizeOpenMeteo({ error: true, reason: Symbol('r') }); } catch (e) { err = e; }
      cOk = !!(err && err.name === 'Error' && /Open-Meteo/.test(err.message));
    } catch (_) {}

    check('F693a_weather_symbol_validation_errors', aOk, aOk ? 'Symbol lat/date throw clean validation TypeErrors' : 'threw Symbol concat TypeError');
    check('F693b_weather_symbol_numeric_fields', bOk, bOk ? 'Symbol hours/wd/cc/is_day/offset handled safely' : 'threw on Symbol');
    check('F693c_weather_symbol_reason', cOk, cOk ? 'Symbol error.reason throws clean Error' : 'threw Symbol concat TypeError');
  }

  // ---- F694: mods/plugins/_common/mathooks.js ----
  {
    const src = fs.readFileSync(path.join(WORLD, 'mods/plugins/_common/mathooks.js'), 'utf8');
    let aOk = false, bOk = false, cOk = false;

    // F694a: throwing G.YZMAT getter does not crash script load
    try {
      const win = {};
      Object.defineProperty(win, 'YZMAT', { get() { throw new Error('getter-boom'); } });
      vm.runInNewContext(src, { window: win, globalThis: win, Object, Map, Set, console });
      aOk = true;
    } catch (_) {}

    // F694b: override() factory throw on nonexistent slot does NOT leak phantom entry into slots()
    try {
      const win = {};
      vm.runInNewContext(src, { window: win, globalThis: win, Object, Map, Set, console: { warn() {} } });
      win.YZMAT.override('phantom_throw', () => { throw new Error('factory-boom'); });
      bOk = win.YZMAT.slots().length === 0;
    } catch (_) {}

    // F694c: override(slot, null) and provide(slot, null) on empty slot do NOT leak phantom entries into slots()
    try {
      const win = {};
      vm.runInNewContext(src, { window: win, globalThis: win, Object, Map, Set, console: { warn() {} } });
      win.YZMAT.override('phantom_null_ovr', null);
      win.YZMAT.provide('phantom_null_def', null);
      cOk = win.YZMAT.slots().length === 0;
    } catch (_) {}

    check('F694a_mathooks_getter_guard', aOk, aOk ? 'throwing G.YZMAT getter guarded' : 'threw');
    check('F694b_mathooks_no_leak_factory_throw', bOk, bOk ? 'no phantom slot leak when override factory throws' : 'leaked phantom slot');
    check('F694c_mathooks_no_leak_null_slot', cOk, cOk ? 'no phantom slot leak on null override/provide' : 'leaked phantom slot');
  }

  await runLive();

  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 164, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  console.log(`DEEP_HUNT_R164_${PHASE.toUpperCase()}: ${passed}/${checks.length} PASS (failed=${failed})`);
  if (PHASE === 'after' && failed > 0) process.exit(1);
})();
