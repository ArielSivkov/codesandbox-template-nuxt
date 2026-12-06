/* Deep Hunt Round 109 (F471-F474):
 *   F471: twin/physics/src/drone.js (sync-copies) — deepFreeze PRESETS, boxCollider rot Symbol + createStepper(null)/DoS cap, step() throwing wind/collide & huge h clamp
 *   F472: twin/integration/world/adapters/61-beauty.js — throwing location.search & partial THREE, missing L.shadow/camera in shadows()/update(), safe env() & dispose()
 *   F473: twin/integration/world/adapters/62-beautyday.js — throwing location.search, obb NaN & atlas L/H guards, WIN.YZMAT.get & freeClub guards
 *   F474: twin/integration/world/adapters/63-livestreet.data.js — headless globalThis safety, deepFreeze YZ_LIVESTREET catalog, CJS + browser export
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { pathToFileURL } = require('url');

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const TWIN = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright'),
    'playwright',
  ]) { try { return require(p); } catch (_e) {} }
  throw new Error('playwright not found');
}

function serveDir(dir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.gz': 'application/octet-stream' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    let fp = path.join(dir, u === '/' ? 'index.html' : u);
    if (!fp.startsWith(dir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(fp).toLowerCase();
    const h = { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
    if (ext === '.gz') h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h);
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, port: srv.address().port })));
}

(async () => {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });
  const q = '?r109=' + Date.now();

  // ---------- F471: physics/src/drone.js ----------
  {
    const dr = await import(pathToFileURL(path.join(TWIN, 'physics', 'src', 'drone.js')).href + q);
    const fz = Object.isFrozen(dr.PRESETS) && Object.isFrozen(dr.PRESETS.phantom4pro) && Object.isFrozen(dr.PRESETS.phantom4pro.inertia);
    check('F471a_drone_freeze_presets', fz, { fz });

    let bOk = false;
    try {
      const col = dr.boxCollider([{ x: 0, z: 0, sx: 10, sz: 10, h: 20, rot: Symbol('r') }]);
      const hit = col({ x: 0, y: 5, z: 0 }, 0.3, { x: 0, y: 0, z: 0 });
      const stNull = dr.createStepper(null);
      const d = dr.createDrone();
      const stCap = dr.createStepper(d, { h: 1e-5, maxFrame: 100 });
      stCap.advance(100);
      bOk = !!hit && stNull === null && stCap.steps <= 2000;
    } catch (_e) { bOk = false; }
    check('F471b_drone_collider_symbol_stepper_cap', bOk, { bOk });

    let cOk = false;
    try {
      const d = dr.createDrone({ position: [0, 10, 0] });
      d.step(50, { throttle: 1 }, { at() { throw new Error('w-fail'); } }, () => { throw new Error('c-fail'); });
      cOk = Number.isFinite(d.s.p.x) && Number.isFinite(d.s.p.y) && Number.isFinite(d.s.v.y) && d.s.t <= 1;
    } catch (_e) { cOk = false; }
    check('F471c_drone_step_isolation_and_h_clamp', cOk, { cOk });
  }

  // ---------- F472: integration/world/adapters/61-beauty.js ----------
  {
    const src = fs.readFileSync(path.join(TWIN, 'integration', 'world', 'adapters', '61-beauty.js'), 'utf8');
    let aOk = false;
    try {
      let reg = null;
      const sb = {
        window: {}, globalThis: {}, console, URLSearchParams,
        location: { get search() { throw new Error('sec'); } },
        THREE: {},
        YZW: { register(p) { reg = p; } },
      };
      sb.window = sb; sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      reg.init({ renderer: {}, scene: {} }, { group: () => ({ add() {} }), on() {} });
      aOk = true;
    } catch (_e) { aOk = false; }
    check('F472a_beauty_loc_and_partial_three', aOk, { aOk });

    let bOk = false;
    try {
      let reg = null;
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} copy(){return this;} set(){return this;} setScalar(){return this;} }
      class V2 { constructor(x=0,y=0){this.x=x;this.y=y;} set(){return this;} }
      class Col { constructor(){this.r=1;this.g=1;this.b=1;} clone(){return new Col();} copy(){return this;} lerp(){return this;} multiply(){return this;} }
      const sb = {
        window: {}, globalThis: {}, console, URLSearchParams,
        location: { search: '' },
        THREE: {
          SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2, BackSide: 1,
          Vector3: V3, Vector2: V2, Color: Col,
          ShaderMaterial: class { constructor(o){this.uniforms=o.uniforms||{};} dispose(){} },
          SphereGeometry: class { dispose(){} },
          Mesh: class { constructor(g,m){this.geometry=g;this.material=m;this.position=new V3();} },
        },
        YZW: { register(p) { reg = p; } },
      };
      sb.window = sb; sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      const world = {
        renderer: { capabilities: {} },
        scene: {},
        camera: { position: new V3() },
        sunLight: { intensity: 1, color: new Col() }, // missing .shadow!
        player: { mode: 'walk' },
        quality: { tier: 'high' },
      };
      reg.init(world, { group: () => ({ add() {} }), on() {} });
      reg.update(0.016, world);
      reg.dispose(world);
      bOk = true;
    } catch (_e) { bOk = false; }
    check('F472b_beauty_missing_shadow_camera', bOk, { bOk });

    let cOk = false;
    try {
      let reg = null;
      const handlers = {};
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} copy(){return this;} set(){return this;} setScalar(){return this;} }
      class V2 { constructor(x=0,y=0){this.x=x;this.y=y;} set(){return this;} }
      class Col { constructor(){this.r=1;this.g=1;this.b=1;} clone(){return new Col();} copy(){return this;} lerp(){return this;} multiply(){return this;} }
      const sb = {
        window: {}, globalThis: {}, console, URLSearchParams,
        location: { search: '' },
        THREE: {
          SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2, BackSide: 1,
          Vector3: V3, Vector2: V2, Color: Col,
          ShaderMaterial: class { constructor(o){this.uniforms=o.uniforms||{};} dispose(){} },
          SphereGeometry: class { dispose(){} },
          Mesh: class { constructor(g,m){this.geometry=g;this.material=m;this.position=new V3();} },
        },
        YZW: { register(p) { reg = p; } },
      };
      sb.window = sb; sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      const world = {
        renderer: { capabilities: {} },
        scene: {},
        sky: { material: { uniforms: { top: { value: new Col() } } } }, // missing hor!
        sun: { elevation: 30 },
        camera: { position: new V3() },
      };
      reg.init(world, { group: () => ({ add() {} }), on(ev, fn) { handlers[ev] = fn; } });
      sb.YZBeauty.day = null;
      sb.YZBeauty.twilight = null;
      if (handlers.env) handlers.env();
      reg.dispose(world);
      cOk = true;
    } catch (_e) { cOk = false; }
    check('F472c_beauty_env_partial_config_and_sky', cOk, { cOk });
  }

  // ---------- F473: integration/world/adapters/62-beautyday.js ----------
  {
    const src = fs.readFileSync(path.join(TWIN, 'integration', 'world', 'adapters', '62-beautyday.js'), 'utf8');
    let aOk = false;
    try {
      let reg = null;
      const sb = {
        window: {}, console, URLSearchParams, setTimeout, clearTimeout,
        location: { get search() { throw new Error('sec'); } },
        YZW: { register(p) { reg = p; } },
      };
      sb.window = sb;
      vm.runInNewContext(src, sb);
      aOk = !!reg;
    } catch (_e) { aOk = false; }
    check('F473a_beautyday_throwing_loc_search', aOk, { aOk });

    let bOk = false;
    try {
      let reg = null;
      const sb = {
        window: { YZMAT: { notGet: true } }, console, URLSearchParams, setTimeout, clearTimeout,
        location: { search: '' },
        YZW: { register(p) { reg = p; } },
      };
      sb.window.window = sb.window;
      vm.runInNewContext(src, sb);
      const world = { providers: {}, sun: { elevation: -5 }, data: { buildingById: () => null } };
      reg.init(world, { group: () => ({ add() {}, remove() {} }), on() {}, eachTile() {} });
      reg.update(3, world);
      reg.dispose();
      bOk = true;
    } catch (_e) { bOk = false; }
    check('F473b_beautyday_yzmat_missing_get', bOk, { bOk });

    const cOk = /Number\.isFinite\(p\[i \* 2\]\)/.test(src) && /typeof WIN\.YZMAT\.get === 'function'/.test(src) &&
      /typeof S\.club\.traverse === 'function'/.test(src);
    check('F473c_beautyday_obb_and_freeclub_guards', cOk, { cOk });
  }

  // ---------- F474: integration/world/adapters/63-livestreet.data.js ----------
  {
    const src = fs.readFileSync(path.join(TWIN, 'integration', 'world', 'adapters', '63-livestreet.data.js'), 'utf8');
    let aOk = false;
    try {
      const sb = { globalThis: {} };
      sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      aOk = !!(sb.YZ_LIVESTREET && sb.YZ_LIVESTREET.version);
    } catch (_e) { aOk = false; }
    check('F474a_livestreet_data_headless', aOk, { aOk });

    let bOk = false;
    try {
      const sb = { window: {}, globalThis: {} };
      sb.window = sb; sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      const d = sb.YZ_LIVESTREET;
      bOk = !!d && Object.isFrozen(d) && Object.isFrozen(d.center) && Object.isFrozen(d.buildings) &&
        Object.isFrozen(d.buildings.w543568900) && Object.isFrozen(d.freeSpots) && Object.isFrozen(d.freeSpots[0]) &&
        Object.isFrozen(d.trees) && Object.isFrozen(d.trees[0]) && Object.isFrozen(d.typology);
    } catch (_e) { bOk = false; }
    check('F474b_livestreet_data_deep_freeze', bOk, { bOk });

    let cOk = false;
    try {
      const mod = { exports: {} };
      const sb = { module: mod, exports: mod.exports, globalThis: {} };
      sb.globalThis = sb;
      vm.runInNewContext(src, sb);
      cOk = mod.exports && mod.exports.version === '2026-11-24a' && Object.keys(mod.exports.buildings || {}).length === 4;
    } catch (_e) { cOk = false; }
    check('F474c_livestreet_data_cjs_export', cOk, { cOk });
  }

  // ---------- LIVE PLAYWRIGHT CHECK (after mode only) ----------
  let errs = [];
  if (MODE === 'after') {
    const { chromium } = findPW();
    const { srv, port } = await serveDir(TWIN);
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      page.on('pageerror', e => errs.push(String(e)));
      page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
      await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.data && YZW.world.data.W, null, { timeout: 35000 });
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent && x.textContent.includes('הדמות')); if (b) b.click(); });
      await page.waitForTimeout(3000);
      const liveOk = await page.evaluate(() => ({
        hasWorld: !!(window.YZW && YZW.world && YZW.world.player),
        hasBeauty: !!(window.YZBeauty && window.YZDay),
        lsFrozen: !!(window.YZ_LIVESTREET && Object.isFrozen(window.YZ_LIVESTREET)),
      }));
      await page.screenshot({ path: path.join(SHOTS, 'dh109_world_after.jpg'), type: 'jpeg', quality: 65 });
      check('LIVE_world_clean', liveOk.hasWorld && liveOk.hasBeauty && liveOk.lsFrozen && errs.length === 0, { ...liveOk, errs });
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const findings = results.length - passed;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R109_RESULTS.json'), JSON.stringify({ mode: MODE, passed, total: results.length, findings, errs, results }, null, 2));
  console.log(`DEEP_HUNT_R109 (${MODE}): PASS=${passed}/${results.length} FINDINGS=${findings} ERRS=${errs.length}`);
  if (findings > 0 && MODE === 'after') {
    for (const r of results.filter(x => !x.pass)) console.log('  FAIL:', r.id, JSON.stringify(r.detail));
    process.exit(1);
  }
})();
