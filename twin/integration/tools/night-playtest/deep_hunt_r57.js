/**
 * deep_hunt_r57.js — Round 57 Deep Hunt (F263–F266)
 * Covers 4 clusters across 5 live adapters + live Playwright browser verification:
 *   F263: adapters/80-spacex-a27-world-orchestrator.js <-> adapters/79-starlink-mesh-resilience.js
 *         (LIVE bug: scenario key mismatch, nonexistent hqE2eLatencyMs, nonexistent meshLayer.setScenario, Fiedler DoS cap)
 *   F264: adapters/63-livestreet.js (InstancedMesh GPU leak, S.root parent detach, headless & null guards)
 *   F265: adapters/74-uav-6dof-aerospace.js (wind/altitude/airspeed 1e308 overflow -> Infinity)
 *   F266: adapters/75-gfold-precision-landing.js (tfSec 1e308 -> dt*dt=Infinity -> NaN, windScale Inf, scene.add/dispose)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const TWIN = path.resolve(__dirname, '../../..');
const WORLD = path.join(TWIN, 'integration', 'world');
const AD = path.join(WORLD, 'adapters');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R57_RESULTS.json');
const MODE = process.argv.includes('--after') ? 'after' : 'before';

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) {
    try { return require(p); } catch (e) { /* try next */ }
  }
  throw new Error('playwright not found');
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gz': 'application/gzip',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2',
};

function startServer(rootDir) {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(u).replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const fp = path.join(rootDir, rel);
      if (!fp.startsWith(rootDir)) { res.statusCode = 403; return res.end('forbidden'); }
      fs.stat(fp, (err, st) => {
        if (err || !st.isFile()) { res.statusCode = 404; return res.end('not found'); }
        const ext = path.extname(fp).toLowerCase();
        res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
        fs.createReadStream(fp).pipe(res);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

const results = [];
function check(group, name, ok, detail) {
  results.push({ group, name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'PASS' : 'FINDING') + ` [${group}/${name}] ${detail || ''}`);
}

async function main() {
  const mesh = require(path.join(AD, '79-starlink-mesh-resilience.js'));
  const orch = require(path.join(AD, '80-spacex-a27-world-orchestrator.js'));
  const uav = require(path.join(AD, '74-uav-6dof-aerospace.js'));
  const gfold = require(path.join(AD, '75-gfold-precision-landing.js'));
  const lsSrc = fs.readFileSync(path.join(AD, '63-livestreet.js'), 'utf8');
  const meshSrc = fs.readFileSync(path.join(AD, '79-starlink-mesh-resilience.js'), 'utf8');
  const orchSrc = fs.readFileSync(path.join(AD, '80-spacex-a27-world-orchestrator.js'), 'utf8');

  // --- F263: 79-starlink-mesh-resilience.js <-> 80-spacex-a27-world-orchestrator.js ---
  const nomRes = mesh.evaluateEmergencyMeshScenario('nominal');
  const catRes = mesh.evaluateEmergencyMeshScenario('multi_site_catastrophe');
  const aliasOk = nomRes.scenarioId === 'NOMINAL_FIBER_AND_STARLINK'
    && catRes.scenarioId === 'EXTREME_BLACKOUT_KTOWERS_AND_BRAVO_LOST'
    && catRes.fiedlerLambda2 < nomRes.fiedlerLambda2
    && nomRes.haerez4LatencyMs < 15;
  check('F263', '79-starlink scenario alias resolution & distinct latency/lambda2', aliasOk,
    `nom=${nomRes.scenarioId}(lat=${nomRes.haerez4LatencyMs.toFixed(2)},l2=${nomRes.fiedlerLambda2.toFixed(3)}) cat=${catRes.scenarioId}(l2=${catRes.fiedlerLambda2.toFixed(3)})`);

  // Check Fiedler huge matrix DoS cap (m > 256)
  const bigMat = new Array(300).fill(null);
  const t0 = Date.now();
  const lBig = mesh.computeLaplacianFiedlerLambda2(bigMat);
  const fiedlerCapOk = Number.isFinite(lBig) && /m\s*>\s*256|Math\.min\(256/.test(meshSrc);
  check('F263', '79-starlink Fiedler huge-matrix DoS cap (m<=256)', fiedlerCapOk, `lBig=${lBig} dt=${Date.now() - t0}ms`);

  // Check 80-spacex reads haerez4LatencyMs & calls applyScenario/setScenario
  const orchWiringOk = /meshRes\.haerez4LatencyMs/.test(orchSrc)
    && (/S\.meshLayer\.applyScenario/.test(orchSrc) || /setScenario:\s*applyScenario/.test(meshSrc));
  check('F263', '80-spacex live haerez4LatencyMs & meshLayer.applyScenario wiring', orchWiringOk, `orchWiringOk=${orchWiringOk}`);

  // --- F264: 63-livestreet.js ---
  const lsDisp = lsSrc.slice(lsSrc.lastIndexOf('dispose() {'));
  const lsGpuOk = /S\.insts/.test(lsSrc)
    && /S\.insts/.test(lsDisp)
    && /S\.root\.parent\.remove\(S\.root\)/.test(lsDisp);
  check('F264', '63-livestreet InstancedMesh dispose & S.root parent detach', lsGpuOk, `lsGpuOk=${lsGpuOk}`);

  const lsGuardOk = /typeof location !== 'undefined'/.test(lsSrc)
    && /typeof window !== 'undefined'/.test(lsSrc)
    && /typeof YZW !== 'undefined'/.test(lsSrc)
    && /typeof document === 'undefined'/.test(lsSrc)
    && /if\s*\(!b \|\| !b\.p/.test(lsSrc);
  check('F264', '63-livestreet headless & null guards (location/window/YZW/document/obb)', lsGuardOk, `lsGuardOk=${lsGuardOk}`);

  // --- F265: 74-uav-6dof-aerospace.js ---
  let uavOk = false;
  try {
    const wInf = uav.evaluateAshdodWindField([0, 0, 1e308], 0, 1e308);
    const pInf = uav.evaluateDa38ccHybridPowerplant(1e308, 1e308, 0.8, 0.05);
    const stInf = uav.stepUav6DofRk4({ p: [0, 38, 42], v: [0, 0, 0], q: [1, 0, 0, 0], omega: [0, 0, 0] }, 0.05, 0, { baseWindMps: 1e308 });
    uavOk = Number.isFinite(wInf.windSpeedMps)
      && Number.isFinite(pInf.reqElectricalPowerW) && Number.isFinite(pInf.zoneACuSleeveC)
      && Number.isFinite(stInf.posErrM) && stInf.p.every(Number.isFinite);
  } catch (e) { uavOk = false; }
  check('F265', '74-uav-6dof-aerospace 1e308 wind/alt/airspeed overflow caps', uavOk, `uavOk=${uavOk}`);

  // --- F266: 75-gfold-precision-landing.js ---
  let gfOk = false;
  try {
    const sInf = gfold.solveGfoldConvexGuidance([-34, 28, 78], [3, -2, -4], [0, 0, 6], [0, 0, 0], 1e308, { N: 10, turbAmp: 1e308 });
    const bInf = gfold.runAshdodGfoldLandingBenchmark({ tfSec: 1e308, N: 10 });
    let sceneGuardOk = false;
    try {
      const dummyTHREE = {
        Group: function () { this.children = []; this.add = c => this.children.push(c); this.remove = () => {}; },
        ConeGeometry: function () { this.rotateX = () => {}; this.translate = () => {}; this.dispose = () => {}; },
        RingGeometry: function () { this.rotateX = () => {}; this.dispose = () => {}; },
        MeshBasicMaterial: function () { this.dispose = () => {}; },
        LineBasicMaterial: function () { this.dispose = () => {}; },
        BufferGeometry: function () { this.attrs = {}; this.setAttribute = (k, v) => { this.attrs[k] = v; }; this.getAttribute = k => this.attrs[k]; this.dispose = () => {}; },
        BufferAttribute: function (a) { this.array = a; this.setXYZ = () => {}; },
        Mesh: function () { this.position = { set() {} }; },
        Line: function () {},
        DoubleSide: 2,
      };
      const lay = gfold.createThreeGfoldLayer(dummyTHREE, {}, { windSpeedMps: 1e308 });
      if (lay) {
        const b2 = lay.rebuildTrajectories('ktowers_helipad', 1e308);
        lay.dispose();
        sceneGuardOk = Number.isFinite(b2.gfoldTouchdownErrCm);
      }
    } catch (e) { sceneGuardOk = false; }
    gfOk = Number.isFinite(sInf.touchdownErrM) && Number.isFinite(sInf.totalDeltaVMps)
      && Number.isFinite(bInf.gfoldTouchdownErrCm) && Number.isFinite(bInf.uncompMissM)
      && sceneGuardOk;
  } catch (e) { gfOk = false; }
  check('F266', '75-gfold-precision-landing tfSec/turbAmp/wind 1e308 caps & scene.add/dispose', gfOk, `gfOk=${gfOk}`);

  // --- LIVE BROWSER CHECKS ---
  const { srv, port } = await startServer(WORLD);
  const { chromium } = findPW();
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'] });
  const errs = [];
  try {
    const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });

    await page.goto(`http://127.0.0.1:${port}/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && window.YZW.ready && window.YZW.world && window.ESH27UnifiedSuite && window.TwinStarlinkMeshResilience, { timeout: 30000 });
    await page.waitForTimeout(800);

    const live = await page.evaluate(() => {
      const suite = window.ESH27UnifiedSuite;
      const sNom = suite.setScenario('nominal');
      const sBlk = suite.setScenario('urban_blackout');
      const sCat = suite.setScenario('multi_site_catastrophe');
      // Restore default scenario
      suite.setScenario('urban_blackout');

      const uavMod = window.TwinUav6DofAerospace;
      const uavW = uavMod ? uavMod.evaluateAshdodWindField([0, 0, 1e308], 0, 1e308) : null;
      const gfMod = window.TwinGfoldPrecisionLanding;
      const gfR = gfMod ? gfMod.solveGfoldConvexGuidance([-34, 28, 78], [3, -2, -4], [0, 0, 6], [0, 0, 0], 1e308, { N: 8 }) : null;

      return {
        nomLat: sNom.meshLatencyMs,
        blkLat: sBlk.meshLatencyMs,
        catLat: sCat.meshLatencyMs,
        nomL2: sNom.meshLambda2,
        catL2: sCat.meshLambda2,
        uavFinite: !!(uavW && Number.isFinite(uavW.windSpeedMps)),
        gfFinite: !!(gfR && Number.isFinite(gfR.touchdownErrM)),
        faults: (window.YZW && window.YZW.faults) ? window.YZW.faults.length : -1,
      };
    });

    const liveMeshOk = live.nomLat < 15 && live.blkLat > 20 && live.catL2 < live.nomL2;
    check('BROWSER', 'live 80-spacex scenario switch updates real latency & lambda2', liveMeshOk,
      `nomLat=${live.nomLat} blkLat=${live.blkLat} nomL2=${live.nomL2} catL2=${live.catL2}`);
    check('BROWSER', 'live 74-uav & 75-gfold 1e308 finite in browser', live.uavFinite && live.gfFinite,
      `uavFinite=${live.uavFinite} gfFinite=${live.gfFinite}`);
    check('BROWSER', 'live world 0 faults & 0 console/page errors', live.faults === 0 && errs.length === 0,
      `faults=${live.faults} errs=${errs.length}`);

    if (MODE === 'after') {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh57_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
  } finally {
    await browser.close();
    srv.close();
  }

  const passed = results.filter(r => r.ok).length;
  const findings = results.filter(r => !r.ok).length;
  fs.writeFileSync(OUT, JSON.stringify({ mode: MODE, passed, findings, errs, results }, null, 2));
  console.log(`\nSUMMARY [${MODE}]: PASS=${passed}/${results.length}, FINDINGS=${findings}, ERRS=${errs.length}`);
  if (MODE === 'after' && (findings > 0 || errs.length > 0)) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
