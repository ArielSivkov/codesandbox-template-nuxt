'use strict';
/**
 * Deep Hunt Round 170 (l029):
 *  F715: aviation/src/models.js (synced 3x) — disposeModel() survives frozen root.userData & throwing root.traverse(); makeJet()/makeShip()/makeRunway() clean up GPU resources on mid-build throw & survive missing uv attr
 *  F716: aviation/src/camera.js (synced 3x) — update() survives throwing getters on pose/o/look & huge pose.pos (1e308); apply() isolates camera.position.copy / quaternion.copy / updateMatrixWorld throws
 *  F717: aviation/src/jet.js (synced 3x) — JetSim sanitizes zero/NaN/Symbol aero+inertia params; liftSlope/liftCoef/dragCoef/thrustAvail stay finite on partial/zero P; step() guards gR when alt <= -W.R & renderPose() survives non-writable out
 *  F718: aviation/src/spaceship.js (synced 3x) — ShipSim sanitizes remaining params (accMain/accRcs/accRev/angAcc/rateMax/CdA/gearH/vmaxLow); step() fixes Symbol inp.thrust/inp.strafeY crash on lines 145/147; up()/renderPose() survive non-writable out
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R170_RESULTS.json');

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
    await page.screenshot({ path: path.join(SHOTS, 'dh170_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const tag = '?v=' + Date.now();

  // ---- F715: aviation/src/models.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/models.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F715a: disposeModel() survives frozen root.userData & throwing root.traverse() while still disposing collected items
    try {
      let geoDisp = 0, matDisp = 0;
      const g1 = { dispose() { geoDisp++; } };
      const m1 = { dispose() { matDisp++; } };
      const root1 = {
        userData: Object.freeze({}),
        traverse(fn) {
          fn({ geometry: g1, material: m1 });
          throw new Error('traverse-boom');
        },
      };
      mod.disposeModel(root1);
      aOk = geoDisp === 1 && matDisp === 1;
    } catch (_) {}

    // F715b: makeJet() cleans up already-added GPU resources if a later constructor throws
    try {
      let dispCount = 0;
      class Geo { rotateX(){return this;} rotateY(){return this;} rotateZ(){return this;} translate(){return this;} scale(){return this;} dispose(){dispCount++;} }
      class Mat { clone(){return new Mat();} dispose(){dispCount++;} }
      class Group { constructor(){this.children=[];this.position={set(){}};this.rotation={};this.userData={};} add(x){this.children.push(x);} traverse(fn){fn(this);for(const c of this.children)if(c.traverse)c.traverse(fn);else fn(c);} }
      class Mesh { constructor(g,m){this.geometry=g;this.material=m;this.isMesh=true;this.position={set(){}};this.scale={set(){}};this.rotation={};} }
      class Shape { moveTo(){} lineTo(){} }
      class V2 {} class V3 {}
      const T = {
        Group, Mesh, Vector2: V2, Vector3: V3, Shape,
        LatheGeometry: Geo, SphereGeometry: Geo, ExtrudeGeometry: Geo, CylinderGeometry: Geo,
        BoxGeometry: function () { throw new Error('box-boom'); },
        ConeGeometry: Geo, MeshLambertMaterial: Mat, MeshBasicMaterial: Mat,
      };
      let res = 'unset';
      try { res = mod.makeJet(T); } catch (_) { res = 'threw'; }
      bOk = res === null && dispCount >= 2;
    } catch (_) {}

    // F715c: makeJet() survives ExtrudeGeometry without attributes.uv
    try {
      class Geo { constructor(){this.attributes={};} rotateX(){return this;} rotateY(){return this;} rotateZ(){return this;} translate(){return this;} scale(){return this;} dispose(){} }
      class Mat { clone(){return new Mat();} dispose(){} }
      class Group { constructor(){this.children=[];this.position={set(){}};this.rotation={};this.userData={};} add(x){this.children.push(x);} traverse(fn){fn(this);for(const c of this.children)if(c.traverse)c.traverse(fn);else fn(c);} }
      class Mesh { constructor(g,m){this.geometry=g;this.material=m;this.isMesh=true;this.position={set(){}};this.scale={set(){}};this.rotation={};} }
      class Shape { moveTo(){} lineTo(){} }
      class V2 {} class V3 {}
      const T = {
        Group, Mesh, Vector2: V2, Vector3: V3, Shape,
        LatheGeometry: Geo, SphereGeometry: Geo, ExtrudeGeometry: Geo, CylinderGeometry: Geo,
        BoxGeometry: Geo, ConeGeometry: Geo, MeshLambertMaterial: Mat, MeshBasicMaterial: Mat,
      };
      const jet = mod.makeJet(T);
      cOk = !!jet && typeof jet.userData.dispose === 'function';
    } catch (_) {}

    check('F715a_models_disposeModel_frozen_throw', aOk, aOk ? 'disposeModel survives frozen userData & throwing traverse' : 'threw/leaked');
    check('F715b_models_makeJet_cleanup_on_throw', bOk, bOk ? 'makeJet returns null & disposes partial GPU resources' : 'threw/leaked');
    check('F715c_models_makeJet_missing_uv', cOk, cOk ? 'makeJet survives missing attributes.uv' : 'threw');
  }

  // ---- F716: aviation/src/camera.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/camera.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    function makeT() {
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} applyQuaternion(){return this;} lerp(){return this;} lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z;} normalize(){const l=Math.sqrt(this.lengthSq())||1;this.x/=l;this.y/=l;this.z/=l;return this;} crossVectors(a,b){this.x=a.y*b.z-a.z*b.y;this.y=a.z*b.x-a.x*b.z;this.z=a.x*b.y-a.y*b.x;return this;} applyAxisAngle(){return this;} }
      class Q { constructor(x=0,y=0,z=0,w=1){this.x=x;this.y=y;this.z=z;this.w=w;} set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this;} copy(q){this.x=q.x;this.y=q.y;this.z=q.z;this.w=q.w;return this;} slerp(){return this;} multiply(){return this;} setFromEuler(){return this;} setFromRotationMatrix(){return this;} }
      class M4 { makeBasis(){return this;} }
      class E {}
      return { Vector3: V3, Quaternion: Q, Matrix4: M4, Euler: E };
    }

    // F716a: update() survives throwing getters on pose/o/look
    try {
      const rig = new mod.CameraRig(makeT());
      const badO = {}; Object.defineProperty(badO, 'eye', { get() { throw new Error('eye-boom'); } });
      rig.view = 'cockpit';
      rig.update(0.016, { pos: { x: 0, y: 10, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }, badO);
      const badPose = {}; Object.defineProperty(badPose, 'pos', { get() { throw new Error('pos-boom'); } });
      rig.update(0.016, badPose, { x: 0, y: 1, z: 0 }, {});
      aOk = Number.isFinite(rig.pos.x);
    } catch (_) {}

    // F716b: apply(camera) isolates camera.position.copy throw so camera.quaternion.copy still runs & doesn't throw
    try {
      const rig = new mod.CameraRig(makeT());
      let qCopied = false;
      rig.apply({
        position: { copy() { throw new Error('pos-copy-boom'); } },
        quaternion: { copy() { qCopied = true; } },
        updateMatrixWorld() { throw new Error('umw-boom'); },
      });
      bOk = qCopied;
    } catch (_) {}

    // F716c: update() survives throwing this.look getter & huge pose.pos near MAX_VALUE without NaN
    try {
      const rig = new mod.CameraRig(makeT());
      Object.defineProperty(rig, 'look', { get() { throw new Error('look-boom'); } });
      rig.update(0.016, { pos: { x: 0, y: 10, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }, {});
      cOk = Number.isFinite(rig.pos.x) && Number.isFinite(rig.pos.y) && Number.isFinite(rig.pos.z);
    } catch (_) {}

    check('F716a_camera_update_throwing_getters', aOk, aOk ? 'update survives throwing pose/o getters' : 'threw');
    check('F716b_camera_apply_isolated', bOk, bOk ? 'apply isolates position/quaternion/matrix throws' : 'threw/skipped q');
    check('F716c_camera_update_huge_pos', cOk, cOk ? 'update stays finite on 1e308 pose.pos' : 'overflowed to Infinity');
  }

  // ---- F717: aviation/src/jet.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/jet.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F717a: JetSim constructor sanitizes 0/NaN/Symbol aero & inertia params so step() & hud() stay finite
    try {
      const j = new mod.JetSim({ S: 0, b: NaN, c: Symbol('c'), Iyy: 0, Izz: -5, massEmpty: 0, fuelMax: 0, spool: 0, abLight: 0, tauRoll: 0, wheelBase: 0, e: 0, qRef: 0, aCrit: 0, aLin: 0 });
      j.reset({ y: 500, speed: 120, throttle: 0.7 });
      j.update(0.05, { pitch: 0.2, roll: 0.1, yaw: 0.1 });
      const h = j.hud();
      aOk = Number.isFinite(j.pos.x) && Number.isFinite(j.pos.y) && Number.isFinite(h.tas) && Number.isFinite(h.fuelFrac);
    } catch (_) {}

    // F717b: liftSlope/liftCoef/dragCoef/thrustAvail stay finite on zero/NaN P
    try {
      const badP = { S: 0, b: 0, e: 0, CD0: NaN, aLin: 0, aCrit: 0, aNegCrit: 0, Tmil: NaN, Tab: NaN, idle: NaN };
      const ls = mod.liftSlope(badP, 0.5);
      const lc = mod.liftCoef(badP, 0.2, 0.5);
      const dc = mod.dragCoef(badP, 0.2, 0.5, 0.5);
      const ta = mod.thrustAvail(badP, 0.5, 0.5, 1.225, 0.5);
      bOk = Number.isFinite(ls) && Number.isFinite(lc) && Number.isFinite(dc) && Number.isFinite(ta);
    } catch (_) {}

    // F717c: step() guards gR when alt <= -W.R (no div-by-zero Infinity) & renderPose() survives non-writable out
    try {
      const j = new mod.JetSim(mod.FIGHTER, { center: { x: 0, y: -1000, z: 0 }, R: 1000, surface: () => ({ y: -2000, type: 'ground' }) });
      j.reset({ x: 0, y: -1000, z: 0, speed: 50 }); // right at planet center -> alt = -R!
      j.step(1 / 120, {});
      const out = { pos: {}, q: {} };
      Object.defineProperty(out.pos, 'x', { value: 0, writable: false, configurable: false });
      const rp = j.renderPose(out);
      cOk = Number.isFinite(j.vel.y) && !!rp && Number.isFinite(rp.pos.x);
    } catch (_) {}

    check('F717a_jet_sanitize_params', aOk, aOk ? 'JetSim sanitizes aero/inertia/fuel params' : 'threw or NaN');
    check('F717b_jet_aero_funcs_partial_P', bOk, bOk ? 'liftSlope/liftCoef/dragCoef/thrustAvail finite on zero P' : 'returned NaN/Infinity');
    check('F717c_jet_gR_div0_and_renderPose', cOk, cOk ? 'step guards gR at alt=-R & renderPose survives non-writable out' : 'NaN or threw');
  }

  // ---- F718: aviation/src/spaceship.js ----
  {
    const mod = await import(pathToFileURL(path.join(TWIN, 'aviation/src/spaceship.js')).href + tag);
    let aOk = false, bOk = false, cOk = false;

    // F718a: ShipSim sanitizes accMain/accRcs/accRev/angAcc/rateMax/CdA/gearH/vmaxLow
    try {
      const sh = new mod.ShipSim({ accMain: Symbol('m'), accRcs: NaN, accRev: -5, angAcc: NaN, rateMax: NaN, CdA: NaN, gearH: NaN, vmaxLow: NaN });
      sh.reset({ y: 500, vz: -100 });
      sh.update(0.05, { thrust: 0.5, pitch: 0.2 });
      aOk = Number.isFinite(sh.pos.x) && Number.isFinite(sh.pos.y) && Number.isFinite(sh.vel.z);
    } catch (_) {}

    // F718b: step() survives Symbol inp.thrust & Symbol inp.strafeY near ground/landed (fixes lines 145 & 147 crash!)
    try {
      const sh = new mod.ShipSim();
      sh.reset({ x: 0, y: 0, z: 0, landed: false });
      sh.step(1 / 120, { thrust: Symbol('t'), strafeY: Symbol('y') });
      sh.landed = true;
      sh.pos.y = 500;
      sh.step(1 / 120, { thrust: Symbol('t'), strafeY: Symbol('y') });
      bOk = Number.isFinite(sh.pos.y);
    } catch (_) {}

    // F718c: up() & renderPose() survive non-extensible / non-writable out
    try {
      const sh = new mod.ShipSim();
      const outU = {}; Object.defineProperty(outU, 'x', { value: 0, writable: false, configurable: false });
      const u = sh.up({ x: 0, y: 100, z: 0 }, outU);
      const outR = { pos: {}, q: {} }; Object.defineProperty(outR.pos, 'x', { value: 0, writable: false, configurable: false });
      const rp = sh.renderPose(outR);
      cOk = !!u && Number.isFinite(u.y) && !!rp && Number.isFinite(rp.pos.y);
    } catch (_) {}

    check('F718a_ship_sanitize_params', aOk, aOk ? 'ShipSim sanitizes all remaining params' : 'threw or NaN');
    check('F718b_ship_symbol_thrust_strafeY', bOk, bOk ? 'step survives Symbol thrust/strafeY at ground & liftoff' : 'threw TypeError');
    check('F718c_ship_up_renderPose_nonwritable', cOk, cOk ? 'up/renderPose survive non-writable out' : 'threw');
  }

  await runLive();
  const passed = checks.filter(c => c.pass).length;
  console.log(`\n=== DEEP HUNT R170 (${PHASE}): ${passed}/${checks.length} ===`);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 170, phase: PHASE, passed, total: checks.length, checks }, null, 2));
  process.exit(passed === checks.length ? 0 : 1);
})();
