/* deep_hunt_r113.js — סבב 113 (F487-F490)
 * מטרות:
 *   F487: twin/aviation/src/jet.js (sync-copies) — freeze FIGHTER/FLAT_WORLD, safe levelTrimSpeed/stallSpeed, renderPose null/frozen + hud(Symbol) + throwing world.surface/wind/collide isolation
 *   F488: twin/aviation/src/spaceship.js (sync-copies) — freeze SHIP, up()/renderPose() null/frozen-out guards, zero-denominator param clamping (mass/accBoost/noseR/tauRate) & throwing/null world.surface isolation
 *   F489: twin/aviation/src/farfield.js (sync-copies) — FarField(null/{}) guard, post-dispose no-op & frozen fog(out) guard, paintGlobe/paintRegion null ring/lakes guards
 *   F490: twin/aviation/src/modes.js (sync-copies) — createJetMode/createShipMode(null/{}) guards, makeWorld throwing city/far isolation, post-dispose no-op & throwing onEvent/controls/hud isolation
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD_DIR = path.join(ROOT, 'integration/world');
const SHOTS_DIR = path.join(__dirname, 'shots');
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R113_RESULTS.json');
const MODE = process.argv.includes('--before') ? 'before' : 'after';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

const results = { round: 113, mode: MODE, ts: new Date().toISOString(), checks: [], findings: [], errors: [] };
function check(id, pass, detail) {
  results.checks.push({ id, pass: !!pass, detail: String(detail || '') });
  if (!pass) results.findings.push({ id, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + id + '  ' + (detail || ''));
}

async function run() {
  const qs = '?r113=' + Date.now();
  const JET = await import(pathToFileURL(path.join(ROOT, 'aviation/src/jet.js')).href + qs);
  const SHIPM = await import(pathToFileURL(path.join(ROOT, 'aviation/src/spaceship.js')).href + qs);
  const FF = await import(pathToFileURL(path.join(ROOT, 'aviation/src/farfield.js')).href + qs);
  const MODES = await import(pathToFileURL(path.join(ROOT, 'aviation/src/modes.js')).href + qs);

  // === F487: aviation/src/jet.js ===
  {
    const aOk = Object.isFrozen(JET.FIGHTER) && Object.isFrozen(JET.FLAT_WORLD);
    check('F487a_jet_frozen_constants', aOk, aOk ? 'FIGHTER & FLAT_WORLD frozen' : 'mutable FIGHTER/FLAT_WORLD');

    let bOk = false, bDet = '';
    try {
      const t1 = JET.levelTrimSpeed(null, 10000, 0, 5);
      const t2 = JET.levelTrimSpeed(JET.FIGHTER, -100, 0, 5);
      const t3 = JET.levelTrimSpeed(JET.FIGHTER, 10000, 0, 0);
      const s1 = JET.stallSpeed(null, 10000, 0);
      const s2 = JET.stallSpeed(JET.FIGHTER, -50, 0);
      bOk = Number.isFinite(t1) && t1 > 0 && t2 === 0 && t3 === 0 && Number.isFinite(s1) && s1 > 0 && s2 === 0;
      bDet = bOk ? 'safe levelTrimSpeed/stallSpeed ok' : JSON.stringify({ t1, t2, t3, s1, s2 });
    } catch (e) { bDet = 'levelTrimSpeed/stallSpeed threw: ' + e.message; }
    check('F487b_jet_trim_stall_safe', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const badWorld = {
        center: null, R: 6371000,
        surface() { throw new Error('surface boom'); },
        wind() { throw new Error('wind boom'); },
        collide() { throw new Error('collide boom'); }
      };
      const sim = new JET.JetSim(JET.FIGHTER, badWorld);
      sim.reset({ y: 500, speed: 150 });
      sim.step(1 / 120, { throttle: 0.8 });
      const rp1 = sim.renderPose(null);
      const rp2 = sim.renderPose(Object.freeze({ pos: Object.freeze({}), q: Object.freeze({}) }));
      const h = sim.hud(Symbol('g'));
      cOk = rp1 && Number.isFinite(rp1.pos.y) && rp2 && Number.isFinite(rp2.pos.y) && h && Number.isFinite(h.heading);
      cDet = cOk ? 'renderPose null/frozen + hud(Symbol) + throwing world isolated' : 'non-finite output';
    } catch (e) { cDet = 'JetSim threw: ' + e.message; }
    check('F487c_jet_pose_hud_world_isolation', cOk, cDet);
  }

  // === F488: aviation/src/spaceship.js ===
  {
    const aOk = Object.isFrozen(SHIPM.SHIP);
    check('F488a_ship_frozen_constant', aOk, aOk ? 'SHIP frozen' : 'mutable SHIP');

    let bOk = false, bDet = '';
    try {
      const sim = new SHIPM.ShipSim();
      const u1 = sim.up(null);
      const u2 = sim.up(sim.pos, Object.freeze({}));
      const rp = sim.renderPose(Object.freeze({ pos: Object.freeze({}), q: Object.freeze({}) }));
      bOk = u1 && Number.isFinite(u1.y) && u2 && Number.isFinite(u2.y) && rp && Number.isFinite(rp.pos.x);
      bDet = bOk ? 'up(null/frozen) & renderPose(frozen) safe' : 'unexpected result';
    } catch (e) { bDet = 'ShipSim up/renderPose threw: ' + e.message; }
    check('F488b_ship_up_pose_frozen', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const sim = new SHIPM.ShipSim(
        { mass: 0, accBoost: 0, noseR: 0, tauRate: 0 },
        { center: { x: 0, y: -6371000, z: 0 }, R: 6371000, surface() { throw new Error('boom'); } }
      );
      sim.reset({ y: 1000, newtonian: true });
      sim.step(1 / 120, { thrust: 1, pitch: 0.5 });
      cOk = Number.isFinite(sim.pos.x) && Number.isFinite(sim.pos.y) && Number.isFinite(sim.vel.z) && Number.isFinite(sim.heat) && Number.isFinite(sim.thrustOn);
      cDet = cOk ? 'zero-denom params clamped & throwing surface isolated' : JSON.stringify({ pos: sim.pos, heat: sim.heat, thrustOn: sim.thrustOn });
    } catch (e) { cDet = 'ShipSim zero-denom/surface threw: ' + e.message; }
    check('F488c_ship_params_surface_safe', cOk, cDet);
  }

  // === F489: aviation/src/farfield.js ===
  {
    let aOk = false, aDet = '';
    try {
      const f1 = new FF.FarField(null, null);
      const f2 = new FF.FarField({}, {});
      f1.update({ x: 0, y: 100, z: 0 }, {});
      f1.setTime(new Date());
      f1.render({});
      f1.dispose();
      aOk = f1.valid === false && f2.valid === false;
      aDet = aOk ? 'FarField(null/{}) safe no-op' : 'valid=' + f1.valid;
    } catch (e) { aDet = 'FarField(null/{}) threw: ' + e.message; }
    check('F489a_farfield_invalid_ctor', aOk, aDet);

    let bOk = false, bDet = '';
    try {
      const f = new FF.FarField(null, null);
      const fg = f.fog(Object.freeze({}), 3000, 0);
      const src = fs.readFileSync(path.join(ROOT, 'aviation/src/farfield.js'), 'utf8');
      bOk = fg && Number.isFinite(fg.density) && /if\s*\(this\._disposed\s*\|\|\s*!this\.valid\)\s*return/.test(src);
      bDet = bOk ? 'frozen fog(out) & post-dispose guard ok' : 'missing post-dispose guard or bad fog';
    } catch (e) { bDet = 'farfield fog/dispose threw: ' + e.message; }
    check('F489b_farfield_fog_dispose_guard', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const fakeCtx = {
        fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {},
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
      };
      const origDoc = global.document;
      global.document = { createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx }) };
      try {
        const g = FF.paintGlobe({ land: [null, [null, [10, 20]]] }, 8);
        const r = FF.paintRegion({ bbox: [30, 28, 38, 36], land: [null, [null, [34, 31]]], lakes: null }, null, 8);
        cOk = g && g.W === 8 && r && r.W === 8;
        cDet = cOk ? 'paintGlobe/paintRegion null rings & lakes safe' : 'unexpected dimensions';
      } finally { global.document = origDoc; }
    } catch (e) { cDet = 'paintGlobe/paintRegion threw: ' + e.message; }
    check('F489c_farfield_paint_null_rings', cOk, cDet);
  }

  // === F490: aviation/src/modes.js ===
  {
    let aOk = false, aDet = '';
    try {
      const j = MODES.createJetMode(null);
      const s = MODES.createShipMode(null);
      aOk = j === null && s === null;
      aDet = aOk ? 'createJetMode/createShipMode(null) return null' : 'j=' + j + ' s=' + s;
    } catch (e) { aDet = 'create*Mode(null) threw: ' + e.message; }
    check('F490a_modes_null_opts', aOk, aDet);

    let bOk = false, bDet = '';
    try {
      const w = MODES.makeWorld({
        city: { ready: true, bounds: { minx: -10, maxx: 10, minz: -10, maxz: 10 }, H() { throw new Error('H boom'); }, collide() { throw new Error('C boom'); } },
        far: { surface() { throw new Error('far boom'); } }
      });
      const sf = w.surface(0, 0);
      const cl = w.collide(0, 10, 0);
      bOk = sf && sf.y === 0 && sf.type === 'water' && cl === false;
      bDet = bOk ? 'makeWorld isolates throwing city.H/collide/far.surface' : JSON.stringify({ sf, cl });
    } catch (e) { bDet = 'makeWorld threw: ' + e.message; }
    check('F490b_modes_world_throw_isolation', bOk, bDet);

    const src = fs.readFileSync(path.join(ROOT, 'aviation/src/modes.js'), 'utf8');
    const cOk = /if\s*\(disposed\)\s*return/.test(src) && /try\s*\{\s*onEvent\(ev,\s*api\)/.test(src);
    check('F490c_modes_dispose_event_isolation', cOk, cOk ? 'post-dispose no-op & onEvent try/catch present' : 'missing post-dispose / onEvent guard in modes.js');
  }

  // === LIVE_world_clean (--after only) ===
  if (MODE === 'after') {
    const { chromium } = findPW();
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.bin': 'application/octet-stream' };
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(WORLD_DIR, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
      if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const errs = [];
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));
      page.on('console', m => {
        if (m.type() === 'error') {
          const t = m.text();
          if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push('console: ' + t);
        }
      });
      await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button')];
        const b = btns.find(x => (x.textContent || '').includes('הדמות'));
        if (b) b.click();
      });
      await page.waitForTimeout(2500);
      // Switch briefly to spaceship mode to exercise modes.js + spaceship.js + farfield.js live
      await page.evaluate(() => { if (window.YZW && window.YZW.setMode) window.YZW.setMode('spaceship'); });
      await page.waitForTimeout(1800);
      fs.mkdirSync(SHOTS_DIR, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS_DIR, 'dh113_world_after.jpg'), type: 'jpeg', quality: 82 });
      const liveOk = await page.evaluate(() => ({
        mode: (window.YZW && window.YZW.world && window.YZW.world.state && window.YZW.world.state.mode) || (typeof window.YZW === 'object' ? 'ok' : ''),
        faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0
      }));
      check('LIVE_world_clean', errs.length === 0 && liveOk.faults === 0 && !!liveOk.mode, JSON.stringify({ errs, liveOk }));
    } finally {
      await browser.close();
      server.close();
    }
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  const passed = results.checks.filter(c => c.pass).length;
  console.log(`\nSUMMARY R113 [${MODE}]: ${passed}/${results.checks.length} PASS, ${results.findings.length} findings`);
  process.exit(results.findings.length === 0 ? 0 : 1);
}

run().catch(e => { console.error(e); process.exit(2); });
