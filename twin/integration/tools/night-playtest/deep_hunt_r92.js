'use strict';
// Deep Hunt Round 92 (F403-F406):
// F403: twin/integration/world/adapters/70-present.js (+ preview/ mirror)
// F404: twin/integration/world/adapters/63-livestreet.js
// F405: twin/integration/world/adapters/65-bina-bonah-assets.js
// F406: twin/integration/world/adapters/68-step-ecosystem-bridge.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R92_RESULTS.json');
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
  // === F403: 70-present.js ===
  const f403Path = path.join(ROOT, 'integration', 'world', 'adapters', '70-present.js');
  const f403Src = fs.readFileSync(f403Path, 'utf8');

  // F403a: guards YZW without register fn, throwing Intl.DateTimeFormat, and null Escape event
  let f403a = false;
  try {
    vm.runInNewContext(f403Src, { YZW: {}, console });
    let reg = null, keyHandler = null;
    const bodyChildren = [];
    const mkEl = tag => ({ tag, style: {}, children: [], setAttribute() {}, appendChild(c) { this.children.push(c); }, remove() {} });
    const ctx = {
      YZW: { register: p => { reg = p; }, setMode: () => {}, world: {} },
      window: {},
      document: { body: { appendChild: c => bodyChildren.push(c) }, getElementById: () => null, createElement: mkEl },
      addEventListener: (ev, fn) => { if (ev === 'keydown') keyHandler = fn; },
      removeEventListener: () => {},
      Intl: { DateTimeFormat: function () { throw new Error('icu fail'); } },
      Date, Number, String, encodeURIComponent, console,
    };
    ctx.window = ctx;
    vm.runInNewContext(f403Src, ctx);
    reg.modes[0].enter(ctx.YZW.world, 'walk', { x: 0, z: 0 });
    if (keyHandler) keyHandler(null);
    reg.dispose();
    f403a = bodyChildren.length === 1 && !!keyHandler;
  } catch (e) { f403a = false; }
  check('F403a_present_register_intl_and_null_key', f403a, '70-present guards YZW.register, throwing Intl.DateTimeFormat, and null keydown event');

  // F403b: argless dispose() cleans world.presentFrom & restores coords added by init()
  let f403b = false;
  try {
    let reg = null;
    const pgeo = { itmToWgs84: () => {}, wgs84ToItm: () => {} };
    const world = { coords: {} };
    const ctx = {
      YZW: { register: p => { reg = p; }, world },
      PGEO: pgeo,
      window: {},
      Date, Number, String, console,
    };
    ctx.window = ctx;
    vm.runInNewContext(f403Src, ctx);
    reg.init(world);
    world.presentFrom = 'walk';
    reg.dispose(); // argless
    f403b = !('presentFrom' in world) && !world.coords.itmToWgs84;
  } catch (e) { f403b = false; }
  check('F403b_present_argless_dispose_restores_world', f403b, '70-present argless dispose() cleans presentFrom and restores added coords');

  // F403c: back() is idempotent (double Escape/click calls setMode once) & synced with preview/
  let f403c = false;
  try {
    let reg = null, setModeCalls = 0, btnRef = null;
    const mkEl = tag => { const el = { tag, style: {}, children: [], setAttribute() {}, appendChild(c) { this.children.push(c); if (c.tag === 'button') btnRef = c; }, remove() {} }; return el; };
    const ctx = {
      YZW: { register: p => { reg = p; }, setMode: () => { setModeCalls++; }, world: {} },
      window: {},
      document: { body: { appendChild() {} }, getElementById: () => null, createElement: mkEl },
      addEventListener: () => {}, removeEventListener: () => {},
      Intl, Date, Number, String, encodeURIComponent, console,
    };
    ctx.window = ctx;
    vm.runInNewContext(f403Src, ctx);
    reg.modes[0].enter(ctx.YZW.world, 'walk', { x: 0, z: 0 });
    btnRef.onclick();
    btnRef.onclick();
    const prevSrc = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '70-present.js'), 'utf8');
    f403c = setModeCalls === 1 && prevSrc === f403Src;
  } catch (e) { f403c = false; }
  check('F403c_present_idempotent_back_and_sync', f403c, '70-present back() is idempotent and stays synced with preview/');

  // === F404: 63-livestreet.js ===
  const f404Path = path.join(ROOT, 'integration', 'world', 'adapters', '63-livestreet.js');
  const f404Src = fs.readFileSync(f404Path, 'utf8');

  // F404a: survives corrupt YZ_BOVR (string/array), null DATA.buildings, and throwing URLSearchParams
  let f404a = false;
  try {
    const win = {
      YZ_BOVR: 'corrupt-string',
      YZ_LIVESTREET: { buildings: null, trees: null, center: { E: 164750, N: 634161, r: 125 } },
    };
    const ctx = {
      window: win,
      location: { search: '?ls_bovr=1' },
      URLSearchParams: function () { throw new Error('no usp'); },
      console, Math, Number, Object, Array, Map, Set, String,
    };
    vm.runInNewContext(f404Src, ctx);
    f404a = !!(win.YZLiveStreet && typeof win.YZ_BOVR === 'object' && !Array.isArray(win.YZ_BOVR));
  } catch (e) { f404a = false; }
  check('F404a_livestreet_corrupt_bovr_and_usp_guard', f404a, '63-livestreet handles corrupt YZ_BOVR, null DATA.buildings, and throwing URLSearchParams');

  // F404b: hedges & bins InstancedMeshes set instanceMatrix.needsUpdate / instanceColor.needsUpdate
  let f404b = false;
  try {
    const hedgeBlock = f404Src.slice(f404Src.indexOf("'livestreet:hedges'"), f404Src.indexOf("if (bins.length)"));
    const binBlock = f404Src.slice(f404Src.indexOf("'livestreet:bins'"), f404Src.indexOf("emit(SN.walk"));
    f404b = /im\.instanceMatrix\.needsUpdate\s*=\s*true/.test(hedgeBlock) &&
            /im\.instanceColor\.needsUpdate\s*=\s*true/.test(hedgeBlock) &&
            /im\.instanceMatrix\.needsUpdate\s*=\s*true/.test(binBlock);
  } catch (e) { f404b = false; }
  check('F404b_livestreet_instanced_needsUpdate', f404b, '63-livestreet marks instanceMatrix/instanceColor needsUpdate on hedges and bins');

  // F404c: cancels pending build timers on dispose() & guards headless plantTrees
  let f404c = false;
  try {
    let reg = null, cleared = 0, tid = 1;
    const ctx = {
      YZW: { register: p => { reg = p; } },
      URLSearchParams,
      performance: { now: () => 10000 },
      setTimeout: () => tid++,
      clearTimeout: () => { cleared++; },
      console, Math, Number, Object, Array, Map, Set, String,
    };
    vm.runInNewContext(f404Src, ctx);
    let tileCb = null;
    const api = { group: () => ({ add() {}, parent: null }), emit() {}, eachTile: cb => { tileCb = cb; } };
    const world = { providers: {}, sun: { elevation: 30 }, data: { W: null } };
    reg.init(world, api);
    if (tileCb) tileCb({}, 'add');
    reg.dispose();
    // also update() with built=true, trees=true headless (no window) must not throw
    reg.update(2, world);
    f404c = cleared >= 1;
  } catch (e) { f404c = false; }
  check('F404c_livestreet_timer_cleanup_and_headless_plantTrees', f404c, '63-livestreet clears pending tile build timers on dispose() and guards headless plantTrees');

  // === F405: 65-bina-bonah-assets.js ===
  const f405Path = path.join(ROOT, 'integration', 'world', 'adapters', '65-bina-bonah-assets.js');
  const f405Src = fs.readFileSync(f405Path, 'utf8');

  // F405a: partial THREE guard + extreme coords clamped <= 1e7 in spawnInScene
  let f405a = false;
  try {
    let reg = null;
    const added = [];
    const ctx = {
      window: {
        THREE: {}, // partial THREE missing Group/BoxGeometry/MeshStandardMaterial
        YZW: { register: p => { reg = p; } },
      },
      console, Math, Number, Object, Array, Set,
    };
    vm.runInNewContext(f405Src, ctx);
    const world = { scene: { add: o => added.push(o), remove() {} } };
    reg.init(world);
    const rPartial = ctx.window.ESHBinaBonah.spawnInScene('BL-01', 1, 2, 3);
    // Now provide full THREE and pass huge 1e308 coords
    class Group { constructor() { this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; this.children = []; this.userData = {}; } add(c) { this.children.push(c); } }
    class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.position = { y: 0 }; } }
    ctx.window.THREE = { Group, Mesh, BoxGeometry: class { dispose() {} }, MeshStandardMaterial: class { dispose() {} } };
    const m = ctx.window.ESHBinaBonah.spawnInScene('BL-01', 1e308, -1e308, 1e200);
    f405a = rPartial && rPartial.id === 'BL-01' && added.length === 1 && Math.abs(m.position.x) <= 1e7 && Math.abs(m.position.y) <= 1e7 && Math.abs(m.position.z) <= 1e7;
    reg.dispose(world);
  } catch (e) { f405a = false; }
  check('F405a_binabonah_partial_three_and_coord_clamp', f405a, '65-bina-bonah guards partial THREE and clamps extreme coordinates in spawnInScene');

  // F405b: clearSpawned tolerates null nodes inside m.children
  let f405b = false;
  try {
    let reg = null;
    class Group { constructor() { this.position = { set() {} }; this.children = [null]; this.userData = {}; } add(c) { this.children.push(c); } }
    class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.position = { y: 0 }; } }
    const ctx = {
      window: {
        THREE: { Group, Mesh, BoxGeometry: class { dispose() {} }, MeshStandardMaterial: class { dispose() {} } },
        YZW: { register: p => { reg = p; } },
      },
      console, Math, Number, Object, Array, Set,
    };
    vm.runInNewContext(f405Src, ctx);
    const world = { scene: { add() {}, remove() {} } };
    reg.init(world);
    ctx.window.ESHBinaBonah.spawnInScene('BL-01', 0, 0, 0);
    reg.dispose(world);
    f405b = true;
  } catch (e) { f405b = false; }
  check('F405b_binabonah_clearSpawned_null_child_guard', f405b, '65-bina-bonah clearSpawned tolerates null children');

  // F405c: getAsset returns defensive copy so catalog cannot be mutated externally
  let f405c = false;
  try {
    let reg = null;
    const ctx = {
      window: { YZW: { register: p => { reg = p; } } },
      console, Math, Number, Object, Array, Set,
    };
    vm.runInNewContext(f405Src, ctx);
    reg.init({});
    const a1 = ctx.window.ESHBinaBonah.getAsset('BL-01');
    a1.id = 'MUTATED';
    const a2 = ctx.window.ESHBinaBonah.getAsset('BL-01');
    f405c = !!(a2 && a2.id === 'BL-01');
    reg.dispose();
  } catch (e) { f405c = false; }
  check('F405c_binabonah_getAsset_defensive_copy', f405c, '65-bina-bonah getAsset returns defensive copy preventing catalog mutation');

  // === F406: 68-step-ecosystem-bridge.js ===
  const f406Path = path.join(ROOT, 'integration', 'world', 'adapters', '68-step-ecosystem-bridge.js');
  const f406Src = fs.readFileSync(f406Path, 'utf8');

  // F406a: partial THREE guard in init()
  let f406a = false;
  try {
    let reg = null;
    const ctx = {
      window: { THREE: { Group: class {} }, YZW: { register: p => { reg = p; } } },
      console, Math, Number, Object, Array,
    };
    vm.runInNewContext(f406Src, ctx);
    reg.init({ scene: { add() {}, remove() {} } });
    reg.dispose();
    f406a = true;
  } catch (e) { f406a = false; }
  check('F406a_ecosystem_partial_three_guard', f406a, '68-step-ecosystem-bridge guards partial THREE constructors in init()');

  // F406b: throwing W.toScene / ITM.itmToSample does not abort init()
  let f406b = false;
  try {
    let reg = null;
    const added = [];
    const T = {
      Group: class { constructor() { this.children = []; this.userData = {}; } add(o) { this.children.push(o); } },
      CylinderGeometry: class { translate() {} dispose() {} },
      MeshStandardMaterial: class { dispose() {} },
      InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.position = { y: 0 }; } setMatrixAt() {} setColorAt() {} dispose() {} },
      Object3D: class { constructor() { this.position = { set() {} }; this.matrix = {}; } updateMatrix() {} },
      Color: class { setHex() { return this; } },
    };
    const ctx = {
      window: {
        THREE: T,
        ITM: { itmToSample: () => { throw new Error('proj boom'); } },
        YZW: { register: p => { reg = p; } },
      },
      console, Math, Number, Object, Array,
    };
    vm.runInNewContext(f406Src, ctx);
    const world = { scene: { add: o => added.push(o), remove() {} }, data: { W: { toScene: () => { throw new Error('scene boom'); } } } };
    reg.init(world);
    f406b = added.length === 1 && Array.isArray(world.ecosystemRegistry) && world.ecosystemRegistry.length === 7;
    reg.dispose(world);
  } catch (e) { f406b = false; }
  check('F406b_ecosystem_throwing_coords_guard', f406b, '68-step-ecosystem-bridge catches throwing toScene/itmToSample during init()');

  // F406c: world.ecosystemRegistry is defensive copy & dispose() sets __disposed and respects overwritten registry
  let f406c = false;
  try {
    let reg = null;
    let grpRef = null;
    const T = {
      Group: class { constructor() { this.children = []; this.userData = {}; grpRef = this; } add(o) { this.children.push(o); } },
      CylinderGeometry: class { translate() {} dispose() {} },
      MeshStandardMaterial: class { dispose() {} },
      InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.position = { y: 0 }; } setMatrixAt() {} setColorAt() {} dispose() {} },
      Object3D: class { constructor() { this.position = { set() {} }; this.matrix = {}; } updateMatrix() {} },
      Color: class { setHex() { return this; } },
    };
    const ctx = { window: { THREE: T, YZW: { register: p => { reg = p; } } }, console, Math, Number, Object, Array };
    vm.runInNewContext(f406Src, ctx);
    const world = { scene: { add() {}, remove() {} } };
    reg.init(world);
    world.ecosystemRegistry[0].id = 'MUTATED';
    reg.dispose(world);
    const dispMarked = !!(grpRef && grpRef.userData && grpRef.userData.__disposed === true);
    reg.init(world);
    const cleanAfterReinit = world.ecosystemRegistry[0].id === 'HR-109';
    const customReg = [{ id: 'CUSTOM' }];
    world.ecosystemRegistry = customReg;
    reg.dispose(world);
    f406c = dispMarked && cleanAfterReinit && world.ecosystemRegistry === customReg;
  } catch (e) { f406c = false; }
  check('F406c_ecosystem_defensive_registry_and_disposed', f406c, '68-step-ecosystem-bridge exposes defensive registry copy, marks __disposed, and preserves overwritten registry');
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
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, bb: !!window.ESHBinaBonah, eco: !!(YZW.world && YZW.world.ecosystemRegistry), ls: !!window.YZLiveStreet }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh92_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.bb && diag.eco && diag.ls, JSON.stringify({ errs, diag }));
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
  const res = { round: 92, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R92 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
