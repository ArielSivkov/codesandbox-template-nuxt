'use strict';
// Deep Hunt Round 102 (F443-F446):
// F443: twin/aviation/src/atmo.js (3x via sync-copies)
// F444: twin/aviation/src/models.js (3x via sync-copies)
// F445: twin/aviation/src/ui.js (3x via sync-copies)
// F446: twin/integration/world/adapters/lab/{82-haerez-construction,83-sean-orbital-datacenter,93-iriya-scan-cloud}.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R102_RESULTS.json');
const AFTER = process.argv.includes('--after');

const checks = [];
const findings = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail: String(detail || '') });
  if (!ok) findings.push({ id: name, msg: name, detail: String(detail || '') });
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) { try { return require(p); } catch (e) {} }
  throw new Error('playwright not found');
}

function serveStatic(rootDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(rootDir, decodeURIComponent(u === '/' ? '/integration/world/index.html' : u));
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

function same3(rel) {
  const a = fs.readFileSync(path.join(ROOT, rel));
  for (const m of ['integration/world/mods', 'preview/world/mods']) {
    const b = fs.readFileSync(path.join(ROOT, m, rel));
    if (Buffer.compare(a, b) !== 0) return false;
  }
  return true;
}

function makeFakeThree() {
  const stats = { geoDisp: 0, matDisp: 0, texDisp: 0 };
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
  class Mat4 { makeTranslation() { return this; } }
  class Attr { constructor(a, n) { this.array = a; this.itemSize = n; this.count = a ? a.length / n : 0; } getZ() { return 5; } getY() { return 1; } setXY() {} }
  class Geo {
    constructor() { this.attributes = { position: new Attr(new Float32Array(24), 3), uv: new Attr(new Float32Array(16), 2) }; }
    setAttribute(k, a) { this.attributes[k] = a; }
    rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; }
    translate() { return this; } scale() { return this; }
    computeBoundingSphere() {}
    dispose() { stats.geoDisp++; }
  }
  class Shape { moveTo() {} lineTo() {} }
  class Mat { constructor(o = {}) { Object.assign(this, o); this.color = { setHex() {} }; } clone() { return new Mat(this); } dispose() { stats.matDisp++; } }
  class Tex { constructor() {} dispose() { stats.texDisp++; } }
  class Obj {
    constructor() { this.children = []; this.parent = null; this.position = new Vec3(); this.rotation = { x: 0, y: 0, z: 0, set() {} }; this.scale = new Vec3(1, 1, 1); this.userData = {}; this.matrix = new Mat4(); }
    add(...cs) { for (const c of cs) if (c) { c.parent = this; this.children.push(c); } }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
    traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); }
    updateMatrix() {}
  }
  class Mesh extends Obj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
  class InstMesh extends Mesh { constructor(g, m, c) { super(g, m); this.isInstancedMesh = true; this.count = c; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} dispose() {} }
  class Points extends Mesh {}
  class LineSegments extends Mesh {}
  return {
    stats, Vector2: Vec2, Vector3: Vec3, Matrix4: Mat4, Object3D: Obj, Group: Obj, Scene: Obj, Shape,
    BufferAttribute: Attr, BufferGeometry: Geo, LatheGeometry: Geo, SphereGeometry: Geo, ExtrudeGeometry: Geo,
    CylinderGeometry: Geo, BoxGeometry: Geo, ConeGeometry: Geo, CircleGeometry: Geo, PlaneGeometry: Geo,
    MeshLambertMaterial: Mat, MeshBasicMaterial: Mat, MeshStandardMaterial: Mat, LineBasicMaterial: Mat, PointsMaterial: Mat,
    CanvasTexture: Tex, Mesh, InstancedMesh: InstMesh, Points, LineSegments,
    AdditiveBlending: 2, DoubleSide: 2, SRGBColorSpace: 'srgb',
  };
}

function makeFakeDom() {
  const els = {};
  const makeEl = (tag) => {
    const cls = new Set();
    const listeners = {};
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: '', className: '', textContent: '', innerHTML: '', title: '', dir: '',
      width: 0, height: 0, clientHeight: 170, style: {}, children: [], parentNode: null,
      classList: {
        add: (...a) => a.forEach(x => cls.add(x)),
        remove: (...a) => a.forEach(x => cls.delete(x)),
        contains: x => cls.has(x),
        toggle: (x, f) => { const on = f !== undefined ? !!f : !cls.has(x); if (on) cls.add(x); else cls.delete(x); return on; },
      },
      appendChild(c) { c.parentNode = el; el.children.push(c); if (c.id) els[c.id] = c; return c; },
      remove() { if (el.parentNode) { const i = el.parentNode.children.indexOf(el); if (i >= 0) el.parentNode.children.splice(i, 1); el.parentNode = null; } },
      addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
      removeEventListener(ev, fn) { if (listeners[ev]) listeners[ev] = listeners[ev].filter(f => f !== fn); },
      setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 22 }),
      getContext: () => null,
      _listeners: listeners,
    };
    return el;
  };
  const head = makeEl('HEAD'), body = makeEl('BODY');
  return {
    head, body,
    getElementById: id => els[id] || null,
    createElement: tag => makeEl(tag),
    _els: els,
  };
}

async function runStatic() {
  const q = '?t=' + Date.now();
  const atmoMod = await import(pathToFileURL(path.join(ROOT, 'aviation/src/atmo.js')).href + q);
  const modelsMod = await import(pathToFileURL(path.join(ROOT, 'aviation/src/models.js')).href + q);
  const uiMod = await import(pathToFileURL(path.join(ROOT, 'aviation/src/ui.js')).href + q);

  // === F443: aviation/src/atmo.js ===
  // F443a: isa(+Infinity) returns vacuum (rho=0, p=0), isa(-Infinity) clamps to -2000m (rho>1.225)
  let f443a = false;
  try {
    const inf = atmoMod.isa(Infinity);
    const ninf = atmoMod.isa(-Infinity);
    f443a = inf.rho === 0 && inf.p === 0 && inf.sigma === 0 && Number.isFinite(inf.a) && ninf.rho > 1.25;
  } catch (e) { f443a = false; }
  check('F443a_atmo_infinity_vacuum_and_neg_infinity_clamp', f443a, 'atmo.js returns vacuum at +Infinity and clamps -Infinity to -2000m');

  // F443b: isa() handles frozen/non-extensible out object without TypeError
  let f443b = false;
  try {
    const res = atmoMod.isa(1000, Object.freeze({}));
    f443b = !!(res && Number.isFinite(res.rho) && res.rho > 0);
  } catch (e) { f443b = false; }
  check('F443b_atmo_frozen_out_guard', f443b, 'atmo.js isa() allocates a fresh output object when out is frozen/non-extensible');

  // F443c: isa()/density() Symbol-safe & synced 3x
  let f443c = false;
  try {
    const r = atmoMod.isa(Symbol('h'));
    const d = atmoMod.density(Symbol('h'));
    const dInf = atmoMod.density(Infinity);
    f443c = Number.isFinite(r.rho) && r.rho > 1.2 && Number.isFinite(d) && dInf === 0 && same3('aviation/src/atmo.js');
  } catch (e) { f443c = false; }
  check('F443c_atmo_symbol_safe_and_sync', f443c, 'atmo.js handles Symbol altitude safely and stays synced 3x');

  // === F444: aviation/src/models.js ===
  const T = makeFakeThree();

  // F444a: makeJet/makeRunway work in headless Node (no global document)
  let f444a = false;
  try {
    const jet = modelsMod.makeJet(T);
    const rwy = modelsMod.makeRunway(T, 2000, 45, '27');
    f444a = !!(jet && rwy);
    if (jet) jet.userData.dispose();
    if (rwy) rwy.userData.dispose();
  } catch (e) { f444a = false; }
  check('F444a_models_headless_without_document', f444a, 'models.js makeJet/makeRunway work without global document');

  // F444b: partial THREE guard + Symbol runway label & clamped dimensions
  let f444b = false;
  try {
    const pT = { Group: T.Group };
    const jNull = modelsMod.makeJet(pT);
    const sNull = modelsMod.makeShip(pT);
    const rNull = modelsMod.makeRunway(pT);
    const rSym = modelsMod.makeRunway(T, 1e9, 1e9, Symbol('27'));
    if (rSym) rSym.userData.dispose();
    f444b = jNull === null && sNull === null && rNull === null && !!rSym;
  } catch (e) { f444b = false; }
  check('F444b_models_partial_three_and_symbol_runway', f444b, 'models.js guards partial THREE and Symbol/extreme runway params');

  // F444c: disposeModel tolerates [null] material array & idempotent userData.dispose + 3x sync
  let f444c = false;
  try {
    const T2 = makeFakeThree();
    const fakeRoot = new T2.Group();
    fakeRoot.add(new T2.Mesh(new T2.BoxGeometry(), [null, new T2.MeshBasicMaterial()]));
    modelsMod.disposeModel(fakeRoot);
    const ship = modelsMod.makeShip(T2);
    ship.userData.dispose();
    const g1 = T2.stats.geoDisp, m1 = T2.stats.matDisp;
    ship.userData.dispose();
    f444c = T2.stats.geoDisp === g1 && T2.stats.matDisp === m1 && same3('aviation/src/models.js');
  } catch (e) { f444c = false; }
  check('F444c_models_null_material_idempotent_dispose_and_sync', f444c, 'models.js handles null entries in material array, idempotent dispose, and syncs 3x');

  // === F445: aviation/src/ui.js ===
  // F445a: createControls/createHUD return null cleanly in headless Node (no document)
  let f445a = false;
  try {
    const c0 = uiMod.createControls();
    const h0 = uiMod.createHUD();
    f445a = c0 === null && h0 === null;
  } catch (e) { f445a = false; }
  check('F445a_ui_headless_guard', f445a, 'aviation/src/ui.js guards missing document in createControls/createHUD');

  // F445b: createControls zero-size rect NaN guard + null events + XSS-safe warp sync
  let f445b = false;
  const origDoc = global.document, origAdd = global.addEventListener, origRem = global.removeEventListener;
  try {
    const doc = makeFakeDom();
    const winListeners = {};
    global.document = doc;
    global.addEventListener = (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); };
    global.removeEventListener = (ev, fn) => { if (winListeners[ev]) winListeners[ev] = winListeners[ev].filter(f => f !== fn); };
    const ctrl = uiMod.createControls(doc.body, {});
    ctrl.setMode('ship');
    ctrl.sync({ warp: '<img onerror=alert(1)>' });
    const noXss = !/<img/i.test(String(ctrl.buttons.warp.innerHTML)) && !/<img/i.test(String(ctrl.buttons.warp.textContent));
    // trigger pointerdown on zero-width stick & 22px thr
    const stick = ctrl.root.children[0], thr = ctrl.root.children[1];
    stick._listeners.pointerdown[0]({ pointerId: 1, clientX: 50, clientY: 50, preventDefault() {} });
    thr._listeners.pointerdown[0]({ pointerId: 2, clientX: 10, clientY: 10, preventDefault() {} });
    winListeners.keydown[0](null);
    winListeners.keyup[0](null);
    const polled = ctrl.poll(0.016);
    ctrl.destroy();
    f445b = noXss && Number.isFinite(polled.roll) && Number.isFinite(polled.pitch) && Number.isFinite(ctrl.throttle);
  } catch (e) { f445b = false; } finally {
    if (origDoc === undefined) delete global.document; else global.document = origDoc;
    if (origAdd === undefined) delete global.addEventListener; else global.addEventListener = origAdd;
    if (origRem === undefined) delete global.removeEventListener; else global.removeEventListener = origRem;
  }
  check('F445b_ui_controls_zero_rect_null_events_and_xss', f445b, 'aviation/src/ui.js guards zero-size rects, null events, and sanitizes warp display');

  // F445c: createHUD null 2D ctx guard + XSS-safe warp + missing innerWidth/devicePixelRatio + 3x sync
  let f445c = false;
  try {
    const doc = makeFakeDom();
    global.document = doc;
    const hud = uiMod.createHUD(doc.body);
    hud.update({ mode: 'ship', speed: 100, kmh: 360, alt: 500, vs: 1, heading: 90, warp: '<img src=x onerror=1>', view: 'cockpit', pitch: 5, bank: 2 });
    const bot = hud.root.children[5];
    const noXss = !/<img/i.test(String(bot.innerHTML));
    hud.destroy();
    hud.destroy();
    f445c = noXss && same3('aviation/src/ui.js');
  } catch (e) { f445c = false; } finally {
    if (origDoc === undefined) delete global.document; else global.document = origDoc;
  }
  check('F445c_ui_hud_null_ctx_xss_and_sync', f445c, 'aviation/src/ui.js HUD guards null 2D context, missing viewport globals, XSS in warp, and syncs 3x');

  // === F446: lab/{82-haerez-construction,83-sean-orbital-datacenter,93-iriya-scan-cloud}.js ===
  // F446a: 82-haerez-construction sets instanceMatrix.needsUpdate, marks __disposed, guards partial THREE
  let f446a = false;
  try {
    const s82 = fs.readFileSync(path.join(ROOT, 'integration/world/adapters/lab/82-haerez-construction.js'), 'utf8');
    let reg = null;
    const T82 = makeFakeThree();
    const sc = new T82.Scene();
    const placed = [];
    const sb = { THREE: T82, YZW: { register: r => { reg = r; } }, window: { YZW_placeITM: g => { placed.push(g); sc.add(g); } }, Math, Number, Set, Array };
    vm.runInNewContext(s82, sb);
    reg.init({ scene: sc });
    const sk = placed[0];
    const insts = sk.children.filter(c => c.isInstancedMesh);
    const updated = insts.length === 2 && insts.every(im => im.instanceMatrix.needsUpdate === true);
    reg.dispose();
    const marked = placed.every(g => g.__disposed === true);
    // partial THREE test
    let reg2 = null;
    vm.runInNewContext(s82, { THREE: {}, YZW: { register: r => { reg2 = r; } }, window: {}, Math, Number, Set, Array });
    reg2.init({ scene: new T82.Scene() });
    f446a = updated && marked;
  } catch (e) { f446a = false; }
  check('F446a_lab82_instanceMatrix_disposed_and_partial_three', f446a, '82-haerez-construction sets instanceMatrix.needsUpdate, marks __disposed, and guards partial THREE');

  // F446b: 83-sean-orbital-datacenter guards partial THREE & strict UMD root & Symbol params
  let f446b = false;
  try {
    const p83 = path.join(ROOT, 'integration/world/adapters/lab/83-sean-orbital-datacenter.js');
    const s83 = fs.readFileSync(p83, 'utf8');
    delete require.cache[require.resolve(p83)];
    const M83 = require(p83);
    const pLayer = M83.createOrbitalDataCenterLayer({ Group: T.Group }, null, {});
    const f1 = M83.computeFlatPillowVsSphere({ tempC: Symbol('t'), powerKw: Symbol('p') });
    const f2 = M83.computeAsteroidRendezvousTradeoff(Symbol('a'), Symbol('s'), Symbol('i'));
    f446b = pLayer === null && Number.isFinite(f1.m2PerKwPillow) && Number.isFinite(f2.leoDirectXeTonnes) && /if\s*\(root\)/.test(s83);
  } catch (e) { f446b = false; }
  check('F446b_lab83_partial_three_umd_and_symbol_guard', f446b, '83-sean-orbital-datacenter guards partial THREE, strict UMD root, and Symbol params');

  // F446c: 93-iriya-scan-cloud marks __disposed, guards partial THREE, and tolerates null/string fetch rejection
  let f446c = false;
  try {
    const s93 = fs.readFileSync(path.join(ROOT, 'integration/world/adapters/lab/93-iriya-scan-cloud.js'), 'utf8');
    let reg = null;
    const T93 = makeFakeThree();
    const sc = new T93.Scene();
    const placed = [];
    const sb = {
      THREE: T93, YZW: { register: r => { reg = r; } },
      window: { YZW_placeITM: g => { placed.push(g); sc.add(g); }, fetch: () => Promise.reject(null) },
      console: { warn() {} }, Promise, Error, Number, Math, Int16Array, Float32Array, Uint8Array,
    };
    vm.runInNewContext(s93, sb);
    let rejCaught = false;
    const onRej = () => { rejCaught = true; };
    process.once('unhandledRejection', onRej);
    reg.init({ scene: sc });
    await new Promise(r => setTimeout(r, 30));
    process.removeListener('unhandledRejection', onRej);
    reg.dispose();
    const marked = placed.length === 1 && placed[0].__disposed === true;
    // partial THREE
    let reg2 = null;
    vm.runInNewContext(s93, { THREE: {}, YZW: { register: r => { reg2 = r; } }, window: {}, console: { warn() {} } });
    reg2.init({ scene: sc });
    f446c = !rejCaught && marked && /typeof THREE\.Points\s*!==\s*'function'|typeof THREE\.Points\s*===\s*'function'/.test(s93);
  } catch (e) { f446c = false; }
  check('F446c_lab93_disposed_partial_three_and_null_reject', f446c, '93-iriya-scan-cloud marks __disposed, guards partial THREE, and tolerates null fetch rejection');
}

async function runBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await serveStatic(ROOT);
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('CONSOLE: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    // Switch into jet mode briefly to exercise aviation models/atmo/ui live
    await page.waitForFunction(() => (YZW.plugins().find(p => p.id === 'aviation') || {}).state === 'on', null, { timeout: 25000 }).catch(() => {});
    await page.evaluate(() => { YZW.setMode('jet', true); });
    await page.waitForFunction(() => YZW.mode() === 'jet', null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(800);
    const diag = await page.evaluate(() => ({
      faults: (YZW.faults || []).length,
      mode: YZW.mode(),
    }));
    await page.evaluate(() => { YZW.setMode('walk'); });
    await page.waitForTimeout(500);
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh102_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.mode === 'jet', JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  await runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 102, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R102 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
