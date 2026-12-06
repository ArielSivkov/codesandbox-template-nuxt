/* Deep Hunt Round 106 (F459-F462):
 *   F459: twin/buildings/src/typology.js (x3) — deepFreeze constants, Symbol-safe classify/seedOf/rnd/unpack/roofKit, strict UMD root
 *   F460: twin/buildings/src/landmarks.js (x3) — deepFreeze GEOREF/ON_TILE/STANDALONE, non-finite numeric landmarkOf, targetHeight typeof guard
 *   F461: twin/buildings/src/facades.js (x3) — partial THREE guards in createFacadeMaterial/kitGeometry/standaloneGeometry/attach, onBeforeCompile(null), texBase Symbol, post-dispose no-op
 *   F462: twin/maritime/src/ais.js (x3) — freeze AIS_STATUS_HE, Symbol-safe shipClass/label/FixtureAIS, throwing listener isolation, vessels cap, ServerProxyAIS null ev / ws(s) scheme
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');
const http = require('http');

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright'),
    'playwright',
  ]) { try { return require(p); } catch (_e) {} }
  throw new Error('playwright not found');
}

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const TWIN = path.resolve(__dirname, '..', '..', '..');
const WORLD_DIR = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

function runCode(rel, sandbox) {
  const code = fs.readFileSync(path.join(TWIN, rel), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: rel });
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

  // ---------- F459: buildings/src/typology.js ----------
  {
    const ty = require(path.join(TWIN, 'buildings', 'src', 'typology.js'));
    const fz = Object.isFrozen(ty.T) && Object.isFrozen(ty.T_HE) && Object.isFrozen(ty.MAT) &&
      Object.isFrozen(ty.FACADE) && Object.isFrozen(ty.FACADE[ty.T.WALKUP]) && Object.isFrozen(ty.FACADE[ty.T.WALKUP].mat) &&
      Object.isFrozen(ty.LOD) && Object.isFrozen(ty.QUARTERS);
    check('F459a_typology_freeze', fz, { T: Object.isFrozen(ty.T), FACADE: Object.isFrozen(ty.FACADE), mat: Object.isFrozen(ty.FACADE[ty.T.WALKUP].mat) });

    let symOk = false;
    try {
      const c = ty.classify({ area: Symbol('a'), floors: Symbol('f'), h: Symbol('h'), len: Symbol('l'), wid: Symbol('w'), typ: Symbol('t'), name: Symbol('n') });
      const s = ty.seedOf(Symbol('id'));
      const r = ty.rnd(Symbol('s'), Symbol('k'));
      const u = ty.unpack(Symbol('p'));
      const rk = ty.roofKit(ty.T.VILLA, 2, 120, 6, Symbol('sd'));
      symOk = !!c && Number.isFinite(c.code) && Number.isFinite(s) && Number.isFinite(r) && u && Number.isFinite(u.code) && rk && Number.isFinite(rk.tank);
    } catch (e) { symOk = false; }
    check('F459b_typology_symbol', symOk, { symOk });

    let umdOk = false;
    try {
      const code = fs.readFileSync(path.join(TWIN, 'buildings', 'src', 'typology.js'), 'utf8');
      new Function("'use strict';\n" + code).call(undefined);
      umdOk = true;
    } catch (e) { umdOk = false; }
    check('F459c_typology_umd', umdOk, { umdOk });
  }

  // ---------- F460: buildings/src/landmarks.js ----------
  {
    const lm = require(path.join(TWIN, 'buildings', 'src', 'landmarks.js'));
    const fz = Object.isFrozen(lm.GEOREF) && Object.isFrozen(lm.ON_TILE) && Object.isFrozen(lm.ON_TILE[0]) &&
      Object.isFrozen(lm.ON_TILE[0].src) && Object.isFrozen(lm.STANDALONE) && Object.isFrozen(lm.STANDALONE[0]) &&
      Object.isFrozen(lm.STANDALONE[0].itm) && Object.isFrozen(lm.STANDALONE[0].itm_real);
    check('F460a_landmarks_freeze', fz, { georef: Object.isFrozen(lm.GEOREF), onTile0: Object.isFrozen(lm.ON_TILE[0]), st0: Object.isFrozen(lm.STANDALONE[0].itm) });

    let mutSafe = false;
    try {
      const sbLm = { module: { exports: {} }, exports: {} };
      vm.runInNewContext(fs.readFileSync(path.join(TWIN, 'buildings', 'src', 'landmarks.js'), 'utf8'), sbLm);
      const api = sbLm.module.exports || {};
      try { api.GEOREF.dx = 0; } catch (_e) {}
      try { api.landmarkOf('w358974561').h = -999; } catch (_e) {}
      const s = api.toSample([166617, 635816.8]);
      const k1 = api.landmarkOf('w358974561');
      mutSafe = Math.abs(s[0] - (166617 - 1507.82)) < 1e-6 && k1 && k1.h === 142 && api.landmarkOf(NaN) === null && api.landmarkOf(Symbol('x')) === null;
    } catch (_e) { mutSafe = false; }
    check('F460b_landmarks_immutability_and_guards', mutSafe, { mutSafe });

    const lmSrc = fs.readFileSync(path.join(TWIN, 'buildings', 'src', 'landmarks.js'), 'utf8');
    const modSrc = fs.readFileSync(path.join(WORLD_DIR, 'mods', 'buildings', 'src', 'landmarks.js'), 'utf8');
    const prevSrc = fs.readFileSync(path.join(TWIN, 'preview', 'world', 'mods', 'buildings', 'src', 'landmarks.js'), 'utf8');
    const syncOk = lmSrc === modSrc && lmSrc === prevSrc && /Number\.isFinite\(id\)/.test(lmSrc);
    check('F460c_landmarks_guard_sync', syncOk, { syncOk });
  }

  // ---------- F461: buildings/src/facades.js ----------
  {
    const ty = require(path.join(TWIN, 'buildings', 'src', 'typology.js'));
    const lm = require(path.join(TWIN, 'buildings', 'src', 'landmarks.js'));
    const sb = { self: null, console };
    sb.self = sb;
    sb.ESHBuildings = { typology: ty, landmarks: lm };
    runCode('buildings/src/facades.js', sb);
    const FAC = sb.ESHBuildings.facades;

    let matOk = false;
    try {
      const m0 = FAC.createFacadeMaterial({}, {});
      class MockMat { constructor() { this.userData = {}; this.defines = {}; } dispose() {} }
      const m1 = FAC.createFacadeMaterial({ MeshLambertMaterial: MockMat }, { texBase: Symbol('tb') });
      m1.onBeforeCompile(null);
      matOk = m0 === null && !!m1;
    } catch (_e) { matOk = false; }
    check('F461a_facades_material_guard', matOk, { matOk });

    let geoOk = false;
    try {
      const k0 = FAC.kitGeometry(null, 'solar');
      const k1 = FAC.kitGeometry({}, 'solar');
      const s0 = FAC.standaloneGeometry(null);
      const s1 = FAC.standaloneGeometry({});
      const a0 = FAC.attach({}, { engine: { scene: {} } });
      geoOk = k0 === null && k1 === null && s0 === null && s1 === null && a0 === null;
    } catch (_e) { geoOk = false; }
    check('F461b_facades_partial_three', geoOk, { geoOk });

    const facSrc = fs.readFileSync(path.join(TWIN, 'buildings', 'src', 'facades.js'), 'utf8');
    const postDispOk = /function\s+sync\s*\(\)\s*\{\s*if\s*\(\s*disposed\s*\)\s*return;/.test(facSrc) &&
      /function\s+applyNight\s*\([\s\S]{0,60}if\s*\(\s*disposed\s*\)\s*return;/.test(facSrc) &&
      /function\s+hideBuilding\s*\([\s\S]{0,60}if\s*\(\s*disposed\s*\)\s*return;/.test(facSrc);
    check('F461c_facades_post_dispose', postDispOk, { postDispOk });
  }

  // ---------- F462: maritime/src/ais.js ----------
  {
    const ais = await import(pathToFileURL(path.join(TWIN, 'maritime', 'src', 'ais.js')).href + '?r106=' + Date.now());
    let aOk = false;
    try {
      const fz = Object.isFrozen(ais.AIS_STATUS_HE);
      const sc = ais.shipClass(Symbol('c'));
      const dr = ais.deadReckon({ lat: Symbol('lat'), lon: 34.6 }, Symbol('t'));
      aOk = fz && sc === 'other' && dr.lat === 0 && dr.lon === 0;
    } catch (_e) { aOk = false; }
    check('F462a_ais_freeze_symbol', aOk, { aOk });

    let bOk = false;
    try {
      const ad = new ais.AISAdapter();
      let secondRan = false;
      ad.on(() => { throw new Error('boom'); });
      ad.on(() => { secondRan = true; });
      ad._emit([{ mmsi: 1 }], Symbol('st'));
      const lbl = ad.label;
      // Flood cap test
      const flood = Array.from({ length: 2500 }, (_, i) => ({ mmsi: i + 10 }));
      ad._emit(flood, 'live');
      bOk = secondRan && typeof lbl === 'string' && ad.vessels.size <= 2000;
    } catch (_e) { bOk = false; }
    check('F462b_ais_adapter_isolation_cap', bOk, { bOk });

    let cOk = false;
    try {
      const fx = new ais.FixtureAIS({ t0: Symbol('t0'), vessels: [{ mmsi: 1, ts: Symbol('ts') }] }, { now: () => Symbol('now') });
      fx.start();
      const v0 = [...fx.vessels.values()][0];
      // ServerProxyAIS scheme guard & null ev guard
      let wsInst = null;
      class FakeWS { constructor(u) { this.u = u; wsInst = this; } close() {} }
      const badProxy = new ais.ServerProxyAIS('http://evil.example/ais', { WebSocketImpl: FakeWS });
      badProxy.start();
      const rejectedHttp = badProxy.status === 'offline' && wsInst === null;
      const goodProxy = new ais.ServerProxyAIS('wss://relay.esh27.com/ais', { WebSocketImpl: FakeWS });
      goodProxy.start();
      wsInst.onmessage(null);
      goodProxy.stop();
      cOk = v0 && Number.isFinite(v0.ts) && rejectedHttp;
    } catch (_e) { cOk = false; }
    check('F462c_ais_fixture_proxy_guards', cOk, { cOk });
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
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.data && YZW.world.data.W && YZW.world.scene && YZW.world.scene.children.length > 3, null, { timeout: 35000 });
      await page.waitForTimeout(2500);
      const liveOk = await page.evaluate(() => {
        const b = window.ESHBuildings;
        const okTyp = !b || !b.typology || (Object.isFrozen(b.typology.T) && Number.isFinite(b.typology.seedOf(Symbol('x'))));
        return { okTyp, hasWorld: !!(window.YZW && YZW.world && YZW.world.player) };
      });
      await page.screenshot({ path: path.join(SHOTS, 'dh106_world_after.jpg'), type: 'jpeg', quality: 65 });
      check('LIVE_world_clean', liveOk.okTyp && liveOk.hasWorld && errs.length === 0, { ...liveOk, errs });
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const findings = results.length - passed;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R106_RESULTS.json'), JSON.stringify({ mode: MODE, passed, total: results.length, findings, errs, results }, null, 2));
  console.log(`DEEP_HUNT_R106 (${MODE}): PASS=${passed}/${results.length} FINDINGS=${findings} ERRS=${errs.length}`);
  if (findings > 0 && MODE === 'after') {
    for (const r of results.filter(x => !x.pass)) console.log('  FAIL:', r.id, JSON.stringify(r.detail));
    process.exit(1);
  }
})();
