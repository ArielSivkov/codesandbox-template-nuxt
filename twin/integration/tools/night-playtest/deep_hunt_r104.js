'use strict';
// Deep Hunt Round 104 (F451-F454):
// F451: twin/vegetation/vegetation.js (3x via sync-copies)
// F452: twin/audio/audio.js (3x: audio/, integration/world/mods/audio/, preview/world/mods/audio/)
// F453: twin/integration/world/js/sim.js (3x via sync-copies)
// F454: twin/integration/world/adapters/74-uav-6dof-aerospace.js
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R104_RESULTS.json');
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

function sameCopies(srcRel, dstRels) {
  const a = fs.readFileSync(path.join(ROOT, srcRel));
  return dstRels.every(d => Buffer.compare(a, fs.readFileSync(path.join(ROOT, d))) === 0);
}

async function runStatic() {
  const q = '?t=' + Date.now();
  const vegMod = await import(pathToFileURL(path.join(ROOT, 'vegetation/vegetation.js')).href + q);
  const audMod = await import(pathToFileURL(path.join(ROOT, 'audio/audio.js')).href + q);
  const simPath = path.join(ROOT, 'integration/world/js/sim.js');
  delete require.cache[require.resolve(simPath)];
  const SIM = require(simPath);
  const uavPath = path.join(ROOT, 'integration/world/adapters/74-uav-6dof-aerospace.js');
  delete require.cache[require.resolve(uavPath)];
  const UAV = require(uavPath);

  // === F451: vegetation/vegetation.js ===
  // F451a: LC/SRC_HE/BUDGETS/FLORA_BUDGETS frozen + monthly() short-array & Symbol date guard
  let f451a = false;
  try {
    const fr = Object.isFrozen(vegMod.LC) && Object.isFrozen(vegMod.SRC_HE)
      && Object.isFrozen(vegMod.BUDGETS) && Object.isFrozen(vegMod.BUDGETS.phone)
      && Object.isFrozen(vegMod.FLORA_BUDGETS) && Object.isFrozen(vegMod.FLORA_BUDGETS.phone);
    const mShort = vegMod.monthly([0.5], new Date(Date.UTC(2026, 6, 15)));
    const mSym = vegMod.monthly([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], Symbol('d'));
    f451a = fr && Number.isFinite(mShort) && mShort === 0.5 && Number.isFinite(mSym);
  } catch (e) { f451a = false; }
  check('F451a_veg_frozen_and_monthly_guards', f451a, 'vegetation.js freezes constants and guards short arrays & Symbol dates in monthly()');

  // F451b: hash32(Symbol), pickWeighted({a: Symbol}), decodeGreenTile(NaN origin)
  let f451b = false;
  try {
    const h = vegMod.hash32(Symbol('k'));
    const pw = vegMod.pickWeighted({ a: Symbol('w'), b: 1 }, 0.5);
    const gt = vegMod.decodeGreenTile({ k: '0_0', o: [NaN, NaN], t: [10, 20, 1, 50, 0] });
    f451b = typeof h === 'number' && Number.isFinite(h) && pw === 'b' && gt && Number.isFinite(gt.ox) && Number.isFinite(gt.oy);
  } catch (e) { f451b = false; }
  check('F451b_veg_symbol_hash_pickWeighted_and_nan_origin', f451b, 'vegetation.js guards Symbol in hash32/pickWeighted and NaN origin in decodeGreenTile');

  // F451c: buildSpeciesGeometry guards partial THREE & Symbol dims + 3x sync
  let f451c = false;
  try {
    const gPart = vegMod.buildSpeciesGeometry({}, { code: 'x', arch: 'palm_fan', h: [Symbol('h'), 6], crown: [2, 3] });
    f451c = gPart === null && sameCopies('vegetation/vegetation.js', ['integration/world/mods/vegetation/vegetation.js', 'preview/world/mods/vegetation/vegetation.js']);
  } catch (e) { f451c = false; }
  check('F451c_veg_partial_three_and_sync', f451c, 'vegetation.js guards partial THREE in buildSpeciesGeometry and syncs 3x');

  // === F452: audio/audio.js ===
  // F452a: synthFootstep/synthDust/synthNoise Symbol-safe
  let f452a = false;
  try {
    const fsBuf = audMod.synthFootstep('asphalt', Symbol('v'), 24000, Symbol('s'));
    const dBuf = audMod.synthDust(0.1, 24000, Symbol('d'), Symbol('s'));
    const nBuf = audMod.synthNoise('white', Symbol('t'), 24000, Symbol('s'));
    f452a = fsBuf instanceof Float32Array && fsBuf.length > 0 && dBuf instanceof Float32Array && nBuf instanceof Float32Array;
  } catch (e) { f452a = false; }
  check('F452a_audio_synth_symbol_safe', f452a, 'audio.js synthNoise/synthDust/synthFootstep guard Symbol numeric arguments');

  // F452b: setListener(Symbol), attachToVehicle(Symbol), playUI(Symbol)
  let f452b = false;
  try {
    const a = audMod.createAudio({ shabbat: false });
    a.setListener({ x: Symbol('x'), y: 1, z: 2 });
    const uiRes = a.playUI(Symbol('c'));
    let symErrMsg = '';
    try { a.attachToVehicle(Symbol('bad'), () => ({})); } catch (err) { symErrMsg = String(err && err.message || ''); }
    a.dispose();
    f452b = uiRes === false && /unknown mode/.test(symErrMsg);
  } catch (e) { f452b = false; }
  check('F452b_audio_api_symbol_guards', f452b, 'audio.js guards Symbol in setListener, playUI, and attachToVehicle error formatting');

  // F452c: installUnlock guards non-EventTarget, dispose blocks post-dispose installUnlock/unlock + 3x sync
  let f452c = false;
  try {
    const a = audMod.createAudio({ shabbat: false });
    const badOff = a.installUnlock({});
    a.dispose();
    a.dispose();
    const uAfter = await a.unlock();
    f452c = badOff === undefined && uAfter === false
      && sameCopies('audio/audio.js', ['integration/world/mods/audio/audio.js', 'preview/world/mods/audio/audio.js']);
  } catch (e) { f452c = false; }
  check('F452c_audio_installUnlock_post_dispose_and_sync', f452c, 'audio.js guards non-EventTarget in installUnlock, blocks unlock after dispose, and syncs 3x');

  // === F453: integration/world/js/sim.js ===
  // F453a: fromOpenMeteo sanitizes NaN/missing/Symbol fields & israelOffsetMin guards Invalid Date/null
  let f453a = false;
  try {
    const w = SIM.fromOpenMeteo({ current: { wind_speed_10m: Symbol('w'), wind_direction_10m: NaN, cloud_cover: undefined, precipitation: null } });
    const off1 = SIM.israelOffsetMin(null);
    const off2 = SIM.israelOffsetMin(new Date(NaN));
    f453a = Number.isFinite(w.windSpeed) && Number.isFinite(w.windFrom) && Number.isFinite(w.gust)
      && Number.isFinite(w.cloud) && Number.isFinite(w.rain) && off1 === 120 && off2 === 120;
  } catch (e) { f453a = false; }
  check('F453a_sim_fromOpenMeteo_and_israelOffsetMin_guards', f453a, 'sim.js sanitizes Open-Meteo NaN/Symbol fields and returns finite fallback from israelOffsetMin');

  // F453b: W20 guards NaN/Infinity/<=0 & gustAt guards NaN coords
  let f453b = false;
  try {
    const w1 = SIM.W20(NaN), w2 = SIM.W20(Infinity), w3 = SIM.W20(-5);
    const g = SIM.gustAt(NaN, NaN, NaN, NaN, NaN, 10, 1);
    f453b = w1 === 0 && w2 === 0 && w3 === 0 && Number.isFinite(g.u) && Number.isFinite(g.v) && Number.isFinite(g.w);
  } catch (e) { f453b = false; }
  check('F453b_sim_W20_and_gustAt_nan_guards', f453b, 'sim.js guards non-finite/negative u10 in W20 and NaN coords in gustAt');

  // F453c: newDrone/stepDrone guard NaN inputs & 3x sync
  let f453c = false;
  try {
    const d = SIM.newDrone(NaN, NaN, NaN, NaN);
    SIM.stepDrone(d, { x: NaN, y: NaN, yawIn: NaN, up: true }, 0.05, 0, null);
    f453c = Number.isFinite(d.x) && Number.isFinite(d.y) && Number.isFinite(d.z) && Number.isFinite(d.yaw)
      && sameCopies('integration/world/js/sim.js', ['game/js/sim.js', 'preview/world/js/sim.js']);
  } catch (e) { f453c = false; }
  check('F453c_sim_drone_nan_guard_and_sync', f453c, 'sim.js guards NaN in newDrone/stepDrone inputs and syncs 3x');

  // === F454: adapters/74-uav-6dof-aerospace.js ===
  // F454a: deeply frozen ASHDOD_TOWERS_ENU entries + Symbol-safe safeNum/safeQuat
  let f454a = false;
  try {
    const fr = Object.isFrozen(UAV.HR04_6DOF_CONSTANTS.ASHDOD_TOWERS_ENU[0]);
    const q = UAV.quatNormalize([Symbol('w'), 0, 0, 0]);
    const wf = UAV.evaluateAshdodWindField([Symbol('x'), 0, 10], Symbol('t'), Symbol('w'));
    const pw = UAV.evaluateDa38ccHybridPowerplant(Symbol('t'), Symbol('v'), Symbol('s'), Symbol('d'));
    f454a = fr && q[0] === 1 && Number.isFinite(wf.windSpeedMps) && Number.isFinite(pw.soc);
  } catch (e) { f454a = false; }
  check('F454a_uav74_deep_freeze_and_symbol_guards', f454a, '74-uav-6dof-aerospace deeply freezes tower constants and handles Symbol inputs safely');

  // F454b: createThreeUav6DofLayer guards partial THREE & idempotent dispose
  let f454b = false;
  try {
    const pNull = UAV.createThreeUav6DofLayer({});
    const disp = { g: 0, m: 0 };
    class G { constructor() { this.attrs = {}; } rotateX() {} setAttribute(k, a) { this.attrs[k] = a; } getAttribute(k) { return this.attrs[k]; } dispose() { disp.g++; } }
    class A { constructor(a) { this.array = a; this.needsUpdate = false; } setXYZ() {} }
    class M { dispose() { disp.m++; } }
    class O { constructor() { this.children = []; this.parent = null; this.position = { set() {} }; this.quaternion = { set() { return this; }, normalize() { return this; } }; } add(c) { c.parent = this; this.children.push(c); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } } }
    const fakeT = { Group: O, ConeGeometry: G, MeshStandardMaterial: M, Mesh: O, BufferGeometry: G, BufferAttribute: A, LineBasicMaterial: M, LineSegments: O };
    const layer = UAV.createThreeUav6DofLayer(fakeT, {});
    layer.dispose();
    const g1 = disp.g, m1 = disp.m;
    layer.dispose();
    f454b = pNull === null && disp.g === g1 && disp.m === m1;
  } catch (e) { f454b = false; }
  check('F454b_uav74_partial_three_and_idempotent_dispose', f454b, '74-uav-6dof-aerospace guards partial THREE and makes dispose() idempotent');

  // F454c: post-dispose updateWindVectors/updateUavPose are no-ops & strict UMD root guard
  let f454c = false;
  try {
    let touches = 0;
    class G { constructor() { this.attrs = {}; } rotateX() {} setAttribute(k, a) { this.attrs[k] = a; } getAttribute(k) { return this.attrs[k]; } dispose() {} }
    class A { constructor(a) { this.array = a; this.needsUpdate = false; } setXYZ() { touches++; } }
    class M { dispose() {} }
    class O { constructor() { this.children = []; this.parent = null; this.position = { set() { touches++; } }; this.quaternion = { set() { return this; }, normalize() { return this; } }; } add(c) { c.parent = this; this.children.push(c); } remove(c) { c.parent = null; } }
    const fakeT = { Group: O, ConeGeometry: G, MeshStandardMaterial: M, Mesh: O, BufferGeometry: G, BufferAttribute: A, LineBasicMaterial: M, LineSegments: O };
    const layer = UAV.createThreeUav6DofLayer(fakeT, {});
    layer.dispose();
    const t0 = touches;
    layer.updateWindVectors(1, 15);
    layer.updateUavPose({ p: [1, 2, 3], q: [1, 0, 0, 0] });
    const src = fs.readFileSync(uavPath, 'utf8');
    f454c = touches === t0 && /else if\s*\(root\)/.test(src);
  } catch (e) { f454c = false; }
  check('F454c_uav74_post_dispose_noop_and_umd_guard', f454c, '74-uav-6dof-aerospace skips updates after dispose() and guards strict UMD root');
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
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && window.SIM), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({
      faults: (YZW.faults || []).length,
      simOk: !!(window.SIM && SIM.W20(NaN) === 0 && SIM.israelOffsetMin(null) === 120),
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh104_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.simOk, JSON.stringify({ errs, diag }));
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
  const res = { round: 104, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R104 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
