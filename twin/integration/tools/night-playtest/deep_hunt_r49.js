#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt Round 49 (--before / --after):
 *   F231: integration/world/js/game.js (angDiff O(1), clamp NaN, playAnim/TYPE_HE/SRC_HE prototype lookup, sCsv revokeObjectURL, flyTo NaN, ctx2d null, sun.shadow.mapSize.x=0)
 *   F232: adapters/30-atmo-lite.js & 61-beauty.js (double-init GPU leak, dispose detach, lampFade NaN, ctx2d null, grade/env/update/hudPanels null)
 *   F233: adapters/64-map.js & 65-multiplayer.js (synced 2x) (?maptiles= URL scheme, sceneToLL/llToSample/draw NaN, init/update/mine/hudPanels null, dispose cleanup)
 *   F234: adapters/66-wanted.js & 69-gates.js (offense NaN/<=0 ghost entries, YZW.bus guard, double-init timer leak, sample/notice null guards)
 *   Live browser check on /integration/world/index.html
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '../../..'); // twin/
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R49_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

const results = { mode: MODE, ts: new Date().toISOString(), groups: {}, findings: [], browser: null };
function rec(group, name, ok, detail) {
  if (!results.groups[group]) results.groups[group] = { pass: 0, fail: 0, checks: [] };
  const g = results.groups[group];
  if (ok) g.pass++; else { g.fail++; results.findings.push({ group, name, detail }); }
  g.checks.push({ name, ok, detail: detail || '' });
}

function makeThreeMock() {
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
  class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } setScalar(s) { this.x = this.y = this.z = s; return this; } }
  class Quat { setFromAxisAngle() { return this; } }
  class Mat4 { compose() { return this; } }
  class Color { constructor(r = 1, g = 1, b = 1) { this.r = typeof r === 'number' ? r : 0.5; this.g = g; this.b = b; } clone() { return new Color(this.r, this.g, this.b); } copy() { return this; } set() { return this; } setHex() { return this; } setScalar(s) { this.r = this.g = this.b = s; return this; } lerp() { return this; } multiply() { return this; } multiplyScalar() { return this; } }
  class Attr { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; this.needsUpdate = false; } setXYZ() {} }
  class Geo { constructor() { this.attributes = {}; this.disposed = false; } setAttribute(k, v) { this.attributes[k] = v; } setDrawRange() {} computeBoundingSphere() {} dispose() { this.disposed = true; } }
  class Mat { constructor(o) { Object.assign(this, o || {}); this.disposed = false; } dispose() { this.disposed = true; } }
  class Tex { constructor(c) { this.image = c; this.disposed = false; this.needsUpdate = false; } dispose() { this.disposed = true; } }
  class Obj {
    constructor() { this.children = []; this.position = new Vec3(); this.rotation = new Vec3(); this.scale = new Vec3(1,1,1); this.userData = {}; this.visible = true; this.parent = null; }
    add(...a) { for (const c of a) if (c) { c.parent = this; this.children.push(c); } }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
    getObjectByName(n) { return this.children.find(c => c.name === n) || null; }
    traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse && c.traverse(fn); }
  }
  class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); } }
  class Points extends Obj { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); } }
  class Sprite extends Obj { constructor(m) { super(); this.material = m || new Mat(); } }
  class InstancedMesh extends Mesh {
    constructor(g, m, c) { super(g, m); this.count = c || 0; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.disposed = false; }
    setMatrixAt() {} setColorAt() {} computeBoundingSphere() {} dispose() { this.disposed = true; }
  }
  return {
    Vector2: Vec2, Vector3: Vec3, Quaternion: Quat, Matrix4: Mat4, Color,
    BufferGeometry: Geo, PlaneGeometry: Geo, SphereGeometry: Geo, CylinderGeometry: Geo, BoxGeometry: Geo, OctahedronGeometry: Geo,
    BufferAttribute: Attr, MeshBasicMaterial: Mat, MeshLambertMaterial: Mat, PointsMaterial: Mat, ShaderMaterial: Mat, SpriteMaterial: Mat,
    CanvasTexture: Tex, Group: Obj, Mesh, Points, Sprite, InstancedMesh,
    SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2, BackSide: 1, AdditiveBlending: 2,
  };
}

function makeDomMock(search = '') {
  const listeners = [];
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.id = ''; this.children = []; this.style = {}; this.dataset = {}; this.hidden = false;
      this.classList = { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } };
      this._attrs = {}; this._inner = ''; this.textContent = ''; this.parentNode = null; this.isConnected = false;
      this.clientWidth = 400; this.clientHeight = 300; this.width = 400; this.height = 300;
    }
    set innerHTML(v) { this._inner = String(v); }
    get innerHTML() { return this._inner; }
    setAttribute(k, v) { this._attrs[k] = String(v); }
    getAttribute(k) { return this._attrs[k] || null; }
    appendChild(c) { c.parentNode = this; c.isConnected = true; this.children.push(c); return c; }
    insertBefore(c, ref) { c.parentNode = this; c.isConnected = true; this.children.push(c); return c; }
    remove() { if (this.parentNode) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); this.parentNode = null; } this.isConnected = false; }
    addEventListener(t, fn) { listeners.push([this, t, fn]); }
    removeEventListener(t, fn) { const i = listeners.findIndex(x => x[0] === this && x[1] === t && x[2] === fn); if (i >= 0) listeners.splice(i, 1); }
    querySelector(sel) {
      if (sel === 'canvas') return new El('canvas');
      return new El('div');
    }
    getContext() { return null; }
    get offsetWidth() { return 100; }
  }
  const head = new El('head'), body = new El('body');
  const findById = (root, id) => { if (root.id === id) return root; for (const c of root.children) { const r = findById(c, id); if (r) return r; } return null; };
  const doc = {
    head, body, hidden: false,
    createElement: tag => new El(tag),
    getElementById: id => findById(head, id) || findById(body, id),
    addEventListener(t, fn) { listeners.push([doc, t, fn]); },
    removeEventListener(t, fn) { const i = listeners.findIndex(x => x[0] === doc && x[1] === t && x[2] === fn); if (i >= 0) listeners.splice(i, 1); },
  };
  const win = {
    document: doc, location: { search, href: 'http://localhost/' + search },
    devicePixelRatio: 1, performance: { now: () => Date.now() },
    URLSearchParams, URL, Math, Object, Number, Array, Float32Array, Uint8Array, Map, Set, WeakMap, Date, Promise, Error, console,
    setTimeout: (fn) => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, requestAnimationFrame: () => 1,
    addEventListener(t, fn) { listeners.push([win, t, fn]); },
    removeEventListener(t, fn) { const i = listeners.findIndex(x => x[0] === win && x[1] === t && x[2] === fn); if (i >= 0) listeners.splice(i, 1); },
  };
  win.window = win;
  return { win, doc, head, body, listeners };
}

// =========================================================================
// GROUP 1 (F231): integration/world/js/game.js
// =========================================================================
(function testGameJs() {
  const G = 'F231_game_js';
  const src = fs.readFileSync(path.join(WORLD, 'js/game.js'), 'utf8');
  rec(G, 'angDiff is O(1) without while-loop hang', !/const\s+angDiff\s*=.*while\s*\(/.test(src) && /const\s+angDiff\s*=.*Number\.isFinite/.test(src), 'while-loop in angDiff');
  rec(G, 'clamp guards NaN', /const\s+clamp\s*=\s*\(x,\s*a,\s*b\)\s*=>\s*!Number\.isFinite\(x\)/.test(src), 'clamp(NaN) returns NaN');
  rec(G, 'playAnim/TYPE_HE/SRC_HE use hasOwnProperty guard', /hasOwnProperty\.call\(AN\.acts|hasOwn\(AN\.acts/.test(src) && /hasOwnProperty\.call\(TYPE_HE|hasOwn\(TYPE_HE/.test(src) && /hasOwnProperty\.call\(SRC_HE|hasOwn\(SRC_HE/.test(src), 'prototype lookup in playAnim/TYPE_HE/SRC_HE');
  rec(G, 'showCard/flyTo guard null/NaN & sCsv revokes ObjectURL', /function\s+showCard\s*\(b\)\s*\{\s*if\s*\(!b\)/.test(src) && /function\s+flyTo\s*\(x,\s*z,\s*top\)\s*\{\s*if\s*\(!Number\.isFinite\(x\)/.test(src) && /revokeObjectURL/.test(src), 'missing showCard/flyTo/revokeObjectURL guards');
  rec(G, 'signTex/buildInterior/screenTex/mmTile/drawMinimap guard null ctx2d & shadow mapSize=0', /if\s*\(\s*x\s*\)\s*\{\s*x\.fillStyle\s*=\s*bg/.test(src) && /if\s*\(\s*!mx2\s*\)\s*return/.test(src) && /sun\.shadow\.mapSize\.x\s*>\s*0/.test(src), 'unguarded ctx2d or mapSize.x===0 div0');
})();

// =========================================================================
// GROUP 2 (F232): adapters/30-atmo-lite.js & 61-beauty.js
// =========================================================================
(function testAtmoAndBeauty() {
  const G = 'F232_atmo_beauty';
  const T3 = makeThreeMock();

  // 1) 30-atmo-lite.js: double-init leak, dispose detach, lampFade(NaN), ctx2d=null, grade/hudPanels null
  try {
    const dom = makeDomMock();
    let reg = null;
    dom.win.THREE = T3;
    dom.win.YZW = { register: r => { reg = r; } };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/30-atmo-lite.js'), 'utf8'), dom.win);
    const grp = new T3.Group();
    const api = { group: () => grp, on() {} };
    const w = {
      sun: { elevation: NaN }, weather: { cloud: 0.2, aqi: 20, visibility: 20000 },
      renderer: { toneMappingExposure: 1.05 }, scene: { fog: { color: new T3.Color(), near: 300, far: 1150 }, background: new T3.Color() },
      camera: { position: new T3.Vector3(0, 10, 0) }, player: { pos: { x: 0, z: 0 }, mode: 'walk' },
      data: { MAT: {}, tiles: new Map(), H: () => 0 }, providers: {}, quality: { tier: 'low' },
    };
    reg.init(w, api);
    const c1 = grp.children.length;
    reg.init(w, api); // double-init must not duplicate meshes in grp!
    const c2 = grp.children.length;
    const lf = dom.win.YZAtmoLite.lampFade(NaN, 520);
    const nightOk = Number.isFinite(dom.win.YZAtmoLite.night) && Number.isFinite(w.renderer.toneMappingExposure);
    reg.hudPanels[0].render({ textContent: '' }, null);
    reg.dispose(w);
    const afterDisp = grp.children.length;
    rec(G, '30-atmo-lite double-init/dispose/ctx2d/lampFade(NaN)/grade(NaN)/hudPanel(null)', c1 === 3 && c2 === 3 && afterDisp === 0 && Number.isFinite(lf) && nightOk, `c1=${c1} c2=${c2} after=${afterDisp} lf=${lf} nightOk=${nightOk}`);
  } catch (e) { rec(G, '30-atmo-lite double-init/dispose/ctx2d/lampFade(NaN)/grade(NaN)/hudPanel(null)', false, String(e)); }

  // 2) 61-beauty.js: env/update with sparse world (missing providers/sun/data/camera)
  try {
    const dom = makeDomMock();
    let reg = null;
    dom.win.THREE = T3;
    dom.win.YZW = { register: r => { reg = r; } };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/61-beauty.js'), 'utf8'), dom.win);
    const grp = new T3.Group();
    const sparseW = { renderer: { shadowMap: { type: 0 }, capabilities: {} }, scene: {} };
    reg.init(sparseW, { group: () => grp, on() {} });
    reg.update(0.016, sparseW);
    reg.dispose(sparseW);
    rec(G, '61-beauty handles sparse world in init/env/update/dispose', grp.children.length === 0, `grp=${grp.children.length}`);
  } catch (e) { rec(G, '61-beauty handles sparse world in init/env/update/dispose', false, String(e)); }
})();

// =========================================================================
// GROUP 3 (F233): adapters/64-map.js & 65-multiplayer.js (2x synced)
// =========================================================================
(function testMapAndMp() {
  const G = 'F233_map_mp';
  const T3 = makeThreeMock();

  // 1) 64-map.js: ?maptiles=javascript:... rejected, sceneToLL/llToSample NaN/null, zoomAt with NaN M.z
  try {
    const dom = makeDomMock('?maptiles=javascript:alert(1)');
    let reg = null;
    dom.win.YZW = { register: r => { reg = r; }, notice() {}, mode: () => 'walk' };
    const mapSrc = fs.readFileSync(path.join(WORLD, 'adapters/64-map.js'), 'utf8');
    vm.runInNewContext(mapSrc, dom.win);
    const M = dom.win.YZMap;
    reg.init({ coords: { toITM: () => null, itmToWgs84: () => ({ lat: 31.8, lon: 34.6 }), wgs84ToItm: () => null } });
    const s1 = M.sceneToLL(NaN, NaN);
    const s2 = M.llToSample(NaN, NaN);
    M.z = NaN; M.lat = NaN; M.lon = NaN;
    M.zoomAt(15, 200, 150);
    const zOk = Number.isFinite(M.z) && Number.isFinite(M.lat) && Number.isFinite(M.lon);
    const safeSrc = /\^https\?:\\\/\\\//.test(mapSrc);
    reg.dispose();
    rec(G, '64-map rejects javascript: maptiles & guards NaN/null coords & zoom', s1 === null && s2 === null && zOk && safeSrc, `s1=${s1} s2=${s2} zOk=${zOk} safeSrc=${safeSrc}`);
  } catch (e) { rec(G, '64-map rejects javascript: maptiles & guards NaN/null coords & zoom', false, String(e)); }

  // 2) 65-multiplayer.js: init(null,null), update(dt,null), mine(missing S.car), hudPanels(null), dispose clears MP.vis/W/grp, 2x sync
  try {
    const mpPath = path.join(WORLD, 'adapters/65-multiplayer.js');
    const mpPrev = path.join(ROOT, 'preview/world/adapters/65-multiplayer.js');
    const dom = makeDomMock('?mp=testroom');
    let reg = null;
    dom.win.THREE = T3;
    dom.win.YZW = { register: r => { reg = r; } };
    vm.runInNewContext(fs.readFileSync(mpPath, 'utf8'), dom.win);
    const MP = dom.win.YZMP;
    reg.init(null, null);
    reg.update(0.016, null);
    const grp = new T3.Group();
    const w = { coords: { toRealITM: () => ({ E: 165000, N: 634000 }) }, player: { pos: { x: 0, y: 0, z: 0 }, mode: 'car', speed: 0 }, G27: { S: { car: null, heli: null, heading: 0 } }, data: { H: () => 0 } };
    reg.init(w, { group: () => grp, on() {} });
    MP.status = 'open'; MP.id = 'me';
    reg.update(0.016, w); // mode=car with S.car=null must not crash!
    reg.hudPanels[0].render(null);
    reg.dispose();
    const cleanDisp = MP.W === null && MP.grp === null && MP.vis === null;
    const synced = Buffer.compare(fs.readFileSync(mpPath), fs.readFileSync(mpPrev)) === 0;
    rec(G, '65-multiplayer guards null world/S.car/hudPanel, cleans dispose & 2x synced', cleanDisp && synced, `cleanDisp=${cleanDisp} synced=${synced}`);
  } catch (e) { rec(G, '65-multiplayer guards null world/S.car/hudPanel, cleans dispose & 2x synced', false, String(e)); }
})();

// =========================================================================
// GROUP 4 (F234): adapters/66-wanted.js & 69-gates.js
// =========================================================================
(function testWantedAndGates() {
  const G = 'F234_wanted_gates';

  // 1) 66-wanted.js: WD.add(NaN|-50|0) must NOT push ghost offense; YZW.bus missing safe; hudPanels(null) safe
  try {
    const dom = makeDomMock();
    let reg = null;
    dom.win.YZW = { register: r => { reg = r; }, notice() {} }; // intentionally no YZW.bus!
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/66-wanted.js'), 'utf8'), dom.win);
    reg.init({}, { on() {} });
    const WD = dom.win.YZWanted;
    WD.add(NaN, 'nan');
    WD.add(-50, 'neg');
    WD.add(0, 'zero');
    const ghostCount = WD.offenses.length;
    WD.add(80, 'real');
    const realCount = WD.offenses.length;
    reg.hudPanels[0].render(null);
    reg.dispose();
    rec(G, '66-wanted ignores NaN/<=0 offenses, guards missing YZW.bus & hudPanel(null)', ghostCount === 0 && realCount === 1, `ghost=${ghostCount} real=${realCount}`);
  } catch (e) { rec(G, '66-wanted ignores NaN/<=0 offenses, guards missing YZW.bus & hudPanel(null)', false, String(e)); }

  // 2) 69-gates.js: double-init clears timers (no leak), sample(null world/null wgs84ToItm), go without YZW.notice
  try {
    const dom = makeDomMock();
    let reg = null, ivCreated = 0, ivCleared = 0;
    dom.win.setInterval = () => ++ivCreated;
    dom.win.clearInterval = () => ++ivCleared;
    dom.win.YZW = { register: r => { reg = r; } }; // no notice!
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/69-gates.js'), 'utf8'), dom.win);
    reg.init(null, null);
    reg.init({ stats: { startMs: 1 }, G27: { W: { toScene: () => ({ x: 0, z: 0 }) } }, coords: { wgs84ToItm: () => null } }, null);
    const leaked = ivCreated - ivCleared;
    reg.dispose();
    const afterDisp = ivCreated - ivCleared;
    const gateSrc = fs.readFileSync(path.join(WORLD, 'adapters/69-gates.js'), 'utf8');
    const hasGuards = /clearTimers\(\)/.test(gateSrc.slice(gateSrc.indexOf('init(world'))) && /!W\s*\|\|\s*!W\.coords/.test(gateSrc);
    rec(G, '69-gates clears timers on double-init & guards null W/coords/notice', leaked <= 1 && afterDisp === 0 && hasGuards, `created=${ivCreated} cleared=${ivCleared} hasGuards=${hasGuards}`);
  } catch (e) { rec(G, '69-gates clears timers on double-init & guards null W/coords/notice', false, String(e)); }
})();

// =========================================================================
// LIVE BROWSER VERIFICATION
// =========================================================================
function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'C:/27Devs/_work/pw/node_modules/playwright', 'playwright']) {
    try { return require(p); } catch (e) { /* */ }
  }
  return null;
}
function startServer(rootDir) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream', '.bin': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.normalize(path.join(rootDir, clean === '/' ? 'integration/world/index.html' : clean));
    if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ srv, port: srv.address().port })));
}

(async function runBrowser() {
  const pw = findPW();
  if (!pw) { rec('BROWSER_live', 'Playwright available', false, 'playwright not found'); finish(); return; }
  const { srv, port } = await startServer(ROOT);
  let browser;
  try {
    browser = await pw.chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const txt = m.text(); if (!/ERR_FAILED|Failed to load resource/i.test(txt)) errs.push(txt); } });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith(`http://127.0.0.1:${port}`) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
      return r.abort();
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => !!(window.W27 && window.W27.ready && window.YZAtmoLite && window.YZWanted && window.YZMap && window.YZW), { timeout: 30000 });
    await page.waitForTimeout(1200);

    const probe = await page.evaluate(() => {
      const out = {};
      try {
        out.atmoLampFadeNan = Number.isFinite(YZAtmoLite.lampFade(NaN, 520));
      } catch (e) { out.atmoLampFadeNan = false; out.atmoErr = String(e); }

      try {
        const before = YZWanted.offenses.length;
        YZWanted.add(NaN, 'test');
        YZWanted.add(-10, 'test');
        out.wantedNoGhost = YZWanted.offenses.length === before;
      } catch (e) { out.wantedNoGhost = false; out.wantedErr = String(e); }

      try {
        const s = YZMap.sceneToLL(NaN, NaN);
        out.mapNanSafe = s === null;
      } catch (e) { out.mapNanSafe = false; out.mapErr = String(e); }

      try {
        if (window.G27 && typeof G27.showCard === 'function') G27.showCard(null);
        out.showCardNullSafe = true;
      } catch (e) { out.showCardNullSafe = false; out.cardErr = String(e); }

      out.faults = window.YZW && YZW.faults ? YZW.faults.length : 0;
      return out;
    });

    await page.screenshot({ path: path.join(SHOTS, `dh49_world_${MODE}.jpg`), type: 'jpeg', quality: 80 });
    results.browser = { probe, errs };
    rec('BROWSER_live', 'live YZAtmoLite.lampFade(NaN) finite', !!probe.atmoLampFadeNan, probe.atmoErr || '');
    rec('BROWSER_live', 'live YZWanted.add(NaN/-10) no ghost offense', !!probe.wantedNoGhost, probe.wantedErr || '');
    rec('BROWSER_live', 'live YZMap.sceneToLL(NaN,NaN) returns null', !!probe.mapNanSafe, probe.mapErr || '');
    rec('BROWSER_live', 'live G27.showCard(null) safe', !!probe.showCardNullSafe, probe.cardErr || '');
    rec('BROWSER_live', 'zero faults & zero page errors', probe.faults === 0 && errs.length === 0, `faults=${probe.faults} errs=${JSON.stringify(errs)}`);
  } catch (e) {
    rec('BROWSER_live', 'live browser run', false, String(e));
  } finally {
    if (browser) await browser.close();
    srv.close();
    finish();
  }
})();

function finish() {
  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  let tp = 0, tf = 0;
  for (const [k, g] of Object.entries(results.groups)) {
    tp += g.pass; tf += g.fail;
    console.log(`  ${k}: ${g.pass}/${g.pass + g.fail}`);
  }
  console.log(`DEEP_HUNT_R49 [${MODE}] PASS=${tp} FINDINGS=${tf}`);
  if (results.findings.length) {
    for (const f of results.findings) console.log(`  FAIL [${f.group}] ${f.name}: ${f.detail}`);
  }
  process.exit(MODE === 'after' && tf > 0 ? 1 : 0);
}
