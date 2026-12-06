'use strict';
// Deep Hunt Round 94 (F411-F414):
// F411: twin/integration/world/js/itm.js (+ sync-copies to game/ & preview/)
// F412: twin/procgen/js/itm.js
// F413: twin/sky/plugin/15-sky.js (+ sync-copies 4x)
// F414: twin/integration/world/adapters/41-far.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R94_RESULTS.json');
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

function runStatic() {
  // === F411: integration/world/js/itm.js ===
  const pItm = path.join(ROOT, 'integration', 'world', 'js', 'itm.js');
  const sItm = fs.readFileSync(pItm, 'utf8');
  delete require.cache[require.resolve(pItm)];
  const ITM = require(pItm);

  // F411a: wgs84ToItm wraps huge longitude (34.6553 + 360*1000) accurately to Ashdod
  let f411a = false;
  try {
    const ref = ITM.wgs84ToItm(31.8044, 34.6553);
    const huge = ITM.wgs84ToItm(31.8044, 34.6553 + 360 * 1000);
    const huge2 = ITM.wgs84ToItm(31.8044, 1e20);
    f411a = Number.isFinite(huge.E) && Math.abs(huge.E - ref.E) < 1e-2 && Math.abs(huge.N - ref.N) < 1e-2 && Number.isFinite(huge2.E) && Number.isFinite(huge2.N) && /lon\s*-\s*180|% 360/.test(sItm);
  } catch (e) { f411a = false; }
  check('F411a_itm_longitude_wrap_precision', f411a, 'js/itm.js wraps longitude to [-180, 180] preventing precision loss');

  // F411b: sampleToItm/itmToSample guard extreme 1e308 coords & SAMPLE_OFFSET is frozen
  let f411b = false;
  try {
    const s1 = ITM.sampleToItm(1e308, -1e308);
    const s2 = ITM.itmToSample(1e308, -1e308);
    f411b = Object.isFrozen(ITM.SAMPLE_OFFSET) && Math.abs(s1.E) < 1e9 && Math.abs(s1.N) < 1e9 && Math.abs(s2.E) < 1e9 && Math.abs(s2.N) < 1e9;
  } catch (e) { f411b = false; }
  check('F411b_itm_extreme_sample_guard_and_freeze', f411b, 'js/itm.js freezes SAMPLE_OFFSET and guards extreme 1e308 coordinates');

  // F411c: safe headless IIFE when G is null/undefined & synced to game/ and preview/
  let f411c = false;
  try {
    const ctx = { Math, Number, Object, console, globalThis: null };
    vm.runInNewContext(sItm, ctx);
    const gCopy = fs.readFileSync(path.join(ROOT, 'game', 'js', 'itm.js'), 'utf8');
    const pCopy = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'js', 'itm.js'), 'utf8');
    f411c = gCopy === sItm && pCopy === sItm;
  } catch (e) { f411c = false; }
  check('F411c_itm_null_global_guard_and_sync', f411c, 'js/itm.js tolerates null global root and stays synced across 3 copies');

  // === F412: procgen/js/itm.js ===
  const pPItm = path.join(ROOT, 'procgen', 'js', 'itm.js');
  const sPItm = fs.readFileSync(pPItm, 'utf8');
  delete require.cache[require.resolve(pPItm)];
  const PITM = require(pPItm);

  // F412a: wgs84ToITM clamps extreme h (1e308 / -1e7) preventing ECEF overflow
  let f412a = false;
  try {
    const ref = PITM.wgs84ToITM(31.8044, 34.6553, 0);
    const hi = PITM.wgs84ToITM(31.8044, 34.6553, 1e308);
    const lo = PITM.wgs84ToITM(31.8044, 34.6553, -1e7);
    f412a = Number.isFinite(hi[0]) && Number.isFinite(hi[1]) && Math.abs(hi[0] - ref[0]) < 100 && Number.isFinite(lo[0]) && Math.abs(lo[0] - ref[0]) < 100;
  } catch (e) { f412a = false; }
  check('F412a_procgen_itm_altitude_clamp', f412a, 'procgen/js/itm.js clamps extreme altitude h [-10km, 1000km] in wgs84ToITM');

  // F412b: wraps extreme longitude before toECEF & wraps huge cameraPose angles before * D2R
  let f412b = false;
  try {
    const ref = PITM.wgs84ToITM(31.8044, 34.6553, 0);
    const wr = PITM.wgs84ToITM(31.8044, 34.6553 + 360 * 1000, 0);
    const p1 = PITM.cameraPose(90, 45, 0);
    const p2 = PITM.cameraPose(90 + 360 * 1e8, 45 + 360 * 1e8, 0);
    f412b = Math.abs(wr[0] - ref[0]) < 1e-2 && Math.abs(wr[1] - ref[1]) < 1e-2 && Math.abs(p1.heading - p2.heading) < 1e-4 && Math.abs(p1.pitch - p2.pitch) < 1e-4 && /wrapDeg/.test(sPItm);
  } catch (e) { f412b = false; }
  check('F412b_procgen_itm_lon_and_cameraPose_wrap', f412b, 'procgen/js/itm.js wraps longitude and cameraPose angles mod 360 before * D2R');

  // F412c: freezes ITM constants & tolerates undefined root in strict mode
  let f412c = false;
  try {
    const ctx = { Math, Number, Object, console };
    vm.runInNewContext(sPItm, ctx);
    f412c = Object.isFrozen(PITM.ITM);
  } catch (e) { f412c = false; }
  check('F412c_procgen_itm_freeze_and_root_guard', f412c, 'procgen/js/itm.js freezes ITM constants and guards undefined root');

  // === F413: sky/plugin/15-sky.js ===
  const p15 = path.join(ROOT, 'sky', 'plugin', '15-sky.js');
  const s15 = fs.readFileSync(p15, 'utf8');

  // F413a: guards YZW without register fn & partial THREE in init()
  let f413a = false;
  try {
    vm.runInNewContext(s15, { YZW: {}, console, Math, Number, Object, Array, Float32Array, Date });
    let reg = null;
    const ctx = {
      YZW: { register: p => { reg = p; } },
      window: { ESH27Sky: { itmConvergenceDeg: () => 0, createSkyState: () => ({ update() {}, stars: { n: 1, eq: [1, 0, 0], bv: [0], mag: [1] } }), milkyWay: () => [] }, THREE: { Matrix4: class {} } },
      console, Math, Number, Object, Array, Float32Array, Date,
    };
    vm.runInNewContext(s15, ctx);
    reg.init({ clock: { date: new Date() }, providers: {} }, { group: () => ({ add() {} }), on() {} });
    reg.dispose();
    f413a = true;
  } catch (e) { f413a = false; }
  check('F413a_sky15_register_and_partial_three_guard', f413a, '15-sky.js guards missing YZW.register and partial THREE constructors in init()');

  // F413b: update() guards missing moon.vec / sun.vec & NaN camera.position
  let f413b = false;
  try {
    let reg = null;
    const fakeT = {
      AdditiveBlending: 2,
      Matrix4: class { set() {} setPosition() {} copy() {} },
      Vector3: class { set() {} },
      ShaderMaterial: class { constructor(o) { this.uniforms = o.uniforms; } dispose() {} },
      BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} },
      BufferAttribute: class { constructor(a) { this.array = a; this.needsUpdate = false; } setX() {} setXYZ() {} },
      SphereGeometry: class { dispose() {} },
      Points: class { constructor(g, m) { this.geometry = g; this.material = m; this.matrix = { copy() {} }; } },
      Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { set() {} }; this.scale = { setScalar() {} }; } },
    };
    const stObj = {
      obs: { lat: 31.8, lon: 34.6 },
      stars: { n: 1, eq: [1, 0, 0], bv: [0], mag: [1] },
      update() { return { matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1], stars: this.stars, bodies: { Sun: { altApparent: 10 }, Moon: { altApparent: 10 } } }; },
    };
    const ctx = {
      YZW: { register: p => { reg = p; } },
      window: { ESH27Sky: { itmConvergenceDeg: () => 0, createSkyState: () => stObj, milkyWay: () => [] }, THREE: fakeT },
      console, Math, Number, Object, Array, Float32Array, Date,
    };
    vm.runInNewContext(s15, ctx);
    const w = { clock: { date: new Date() }, camera: { position: { x: 0, y: 0, z: 0 } }, providers: {} };
    reg.init(w, { group: () => ({ add() {} }), on() {} });
    reg.update(0.016, w); // missing moon.vec & sun.vec must not throw
    reg.dispose(w);
    f413b = true;
  } catch (e) { f413b = false; }
  check('F413b_sky15_update_missing_vec_guard', f413b, '15-sky.js update() guards missing moon.vec / sun.vec and non-finite camera pos');

  // F413c: hudPanels.render catches throwing zmanim / NaN offset & 4x mirrors synced
  let f413c = false;
  try {
    let reg = null;
    const fakeT = {
      AdditiveBlending: 2,
      Matrix4: class { set() {} setPosition() {} copy() {} },
      Vector3: class { set() {} },
      ShaderMaterial: class { constructor(o) { this.uniforms = o.uniforms; } dispose() {} },
      BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} },
      BufferAttribute: class { constructor(a) { this.array = a; this.needsUpdate = false; } setX() {} setXYZ() {} },
      SphereGeometry: class { dispose() {} },
      Points: class { constructor(g, m) { this.geometry = g; this.material = m; this.matrix = { copy() {} }; } },
      Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { set() {} }; this.scale = { setScalar() {} }; } },
    };
    const stObj = { obs: null, stars: { n: 1, eq: [1, 0, 0], bv: [0], mag: [1] }, bodies: { Moon: { altApparent: 10 } }, update() { return this; } };
    const ctx = {
      YZW: { register: p => { reg = p; } },
      window: { ESH27Sky: { itmConvergenceDeg: () => 0, createSkyState: () => stObj, milkyWay: () => [], zmanim: () => { throw new Error('zm boom'); } }, THREE: fakeT },
      console, Math, Number, Object, Array, Float32Array, Date, String,
    };
    vm.runInNewContext(s15, ctx);
    const w = { clock: { date: new Date() }, G27: { SIM: { israelOffsetMin: () => NaN } }, providers: {} };
    reg.init(w, { group: () => ({ add() {} }), on() {} });
    const el = { textContent: '', innerHTML: '' };
    reg.hudPanels[0].render(el, w);
    reg.dispose(w);
    const m1 = fs.readFileSync(path.join(ROOT, 'integration', 'world', 'adapters', '15-sky.js'), 'utf8');
    const m2 = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '15-sky.js'), 'utf8');
    const m3 = fs.readFileSync(path.join(ROOT, 'integration', 'adapters', '15-sky.js'), 'utf8');
    f413c = el.textContent === '—' && s15 === m1 && s15 === m2 && s15 === m3;
  } catch (e) { f413c = false; }
  check('F413c_sky15_hud_zmanim_guard_and_4x_sync', f413c, '15-sky.js hudPanels guards missing obs/throwing zmanim/NaN offset and syncs 4x');

  // === F414: integration/world/adapters/41-far.js ===
  const p41 = path.join(ROOT, 'integration', 'world', 'adapters', '41-far.js');
  const s41 = fs.readFileSync(p41, 'utf8');

  // F414a: argless dispose() restores world.sky.visible, world.scene.background, and flat tiles via F.world
  let f414a = false;
  try {
    let reg = null;
    const ctx = { window: {}, YZW: { register: p => { reg = p; } }, console, Math, Number, Object, Array, Float32Array, Uint8Array, Promise, performance: { now: () => 0 } };
    vm.runInNewContext(s41, ctx);
    const flatTile = { empty: true, grp: { visible: false } };
    const origBg = { isOrig: true };
    const world = { sky: { visible: false }, scene: { background: { isSpace: true } }, data: { W: { tiles: new Map([['f', flatTile]]) } } };
    reg.init(world, { group: () => ({ visible: true }), on() {} });
    ctx.window.YZFar.on = true;
    ctx.window.YZFar.bg = origBg;
    reg.dispose(); // argless!
    f414a = world.sky.visible === true && world.scene.background === origBg && flatTile.grp.visible === true;
  } catch (e) { f414a = false; }
  check('F414a_far41_argless_dispose_restores_world', f414a, '41-far.js argless dispose() restores world sky, background, and flat tiles');

  // F414b: update() handles missing W.root & missing THREE.TextureLoader in load() without throwing
  let f414b = false;
  try {
    let reg = null;
    const ctx = { window: {}, YZW: { register: p => { reg = p; } }, console, Math, Number, Object, Array, Float32Array, Uint8Array, Promise, performance: { now: () => 0 } };
    vm.runInNewContext(s41, ctx);
    const world = { player: { mode: 'dev' }, data: { W: { tiles: new Map(), radius: 1000, root: null } } };
    reg.init(world, { group: () => ({ visible: false }), on() {} });
    ctx.window.YZFar.view = { tx: 0, tz: 0, alt: 500 };
    reg.update(0.016, world); // load() without THREE must not throw
    reg.dispose(world);
    f414b = true;
  } catch (e) { f414b = false; }
  check('F414b_far41_missing_three_and_root_guard', f414b, '41-far.js guards missing THREE.TextureLoader in load() and missing W.root in update()');

  // F414c: fixSeaBorderSpikes bounds-checks truncated posAttr/colAttr arrays
  let f414c = false;
  try {
    delete require.cache[require.resolve(p41)];
    const farMod = require(p41);
    const hgt = new Float32Array(1681).fill(-2.5);
    hgt[0] = 1.0; // border spike next to sea
    const shortPos = new Float32Array(3); // too short!
    const t = { hgt, terrain: { geometry: { attributes: { position: { array: shortPos, needsUpdate: false }, color: { array: new Float32Array(3), needsUpdate: false } } } } };
    const nFixed = farMod.fixSeaBorderSpikes(t);
    f414c = nFixed === 1 && /posAttr\.array\.length/.test(s41);
  } catch (e) { f414c = false; }
  check('F414c_far41_fixSeaBorderSpikes_bounds_check', f414c, '41-far.js bounds-checks posAttr/colAttr array lengths in fixSeaBorderSpikes');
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
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, itm: !!window.ITM, far: !!window.YZFar }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh94_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.itm && diag.far, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 94, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R94 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
