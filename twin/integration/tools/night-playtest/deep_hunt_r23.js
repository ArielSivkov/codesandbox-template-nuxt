// Deep interactive bug hunt Round 23 (lane l029 — Continuous Base Packet 029)
// Targets 10 plugins/modules r1-r22 did not cover:
// 1. F127 (js/flora.js, synced to preview/world/js/flora.js):
//    - F.cfg.shadowR.low === 0 is falsy -> F.cfg.shadowR[tier] || 45 gives low-tier phones 45m shadows instead of 0!
//    - ?flora_tex=bogus / 0 / -5 / 99999 crashes F.init() instead of clamping/falling back safely.
//    - Nested F.bakeDay(true) overwrites saved night/lamp state with 0, permanently killing night lighting on bakeDay(false).
//    - Non-finite world.sun.elevation or disposed YZAtmoLite.lamps breaks F.update().
// 2. F128 (adapters/71-starlink-leo-shell.js, 72-rf-link-budget.js, 73-gnss-leo-ekf.js, 75-gfold-precision-landing.js):
//    - 75-gfold: updateLandingStep(t, -1/NaN) makes cycleSec negative/NaN -> trajGfold[idx] undefined -> live TypeError crash;
//      solveGfoldConvexGuidance(N<=0 / tfSec<=0 / NaN) & evaluatePadState(NaN) produce NaN/Infinity.
//    - 73-ekf: josephScalarUpdate15() accepts NaN innovation/R (NaN > nisThreshold is false!) poisoning 15x15 covariance P permanently;
//      predictImu(NaN) poisons state & P; updateVisuals() with negative/NaN covDiagPos produces NaN ellipsoid scale.
//    - 71-leo: solveKeplerRad(NaN, e>=1), setObserver(NaN,...), propagate(NaN) poison all 1,584 satellites.
//    - 72-rf: computeFsplDb(NaN,-1), computeAtmosphericLossDb(NaN,NaN), evaluateSatelliteLink(null,null) crash/NaN; domeMesh missing frustumCulled=false.
// 3. F129 (mods/npc/js/dialogue.js, mods/npc/js/life.js, mods/present/js/geo.js):
//    - dialogue.js: validate(null) throws TypeError; Runner crashes on bad o.next or ctx.rand=1/NaN ("undefined").
//    - life.js: israelParts(new Date(NaN)) poisons _offKey=NaN; astar OOB; buildGraph(null) throws; findSpots/findBeach step<=0 infinite loop; sim.update(NaN) poisons sim.t.
//    - present/js/geo.js: decodeScenario('#site=%E0%A4%A') throws uncaught URIError; centroid([]) returns [NaN,NaN]; projectToPlane sv[2]=0 -> Infinity; surfaceSamples levelStep<=0 infinite loop.
// 4. F130 (mods/vehicles/vehicles.js):
//    - Vehicle.dispose() leaks every rig-part BufferGeometry created by mergeNode().
//    - Vehicle.drive(NaN) poisons spin; setSpeedo(-100/NaN) corrupts needle; Fleet.dispose() omits blobs.dispose() & leaves dangling stateTex on shared mat; tick(NaN)/setNight(NaN) poison S.time/S.night.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const { chromium } = (() => {
  for (const m of [process.env.PW_MODULE, 'playwright', 'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'C:/27Devs/_work/pw/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(m); } catch (e) {}
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  for (const p of [process.env.PW_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/msedge.exe'].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

(async () => {
  const rootDir = path.resolve(__dirname, '../..');
  const { server, port } = await startStaticServer(rootDir);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const findings = [];
  const report = { tag };

  try {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const consoleErrs = [];
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
        consoleErrs.push(m.text().slice(0, 220));
      }
    });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('internetdisconnected');
    });

    // Boot with ?tier=low&flora_tex=bogus to test F127 live on real world boot!
    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=low&flora_tex=bogus&nat=0&nointro&t=22:30&p=r23test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForTimeout(1500);

    // =========================================================================
    // 1. F127: js/flora.js low-tier shadowR=0 falsy bug, ?flora_tex=bogus, nested bakeDay, NaN sun
    // =========================================================================
    report.flora = await page.evaluate(async () => {
      const F = window.ESHFlora;
      if (!F) return { missing: true };
      const texOk = !!(F.tex && Number.isFinite(F.tex.size) && F.tex.size >= 256 && F.tex.size <= 2048);
      // Force an update frame at tier=low
      const W = YZW.world;
      const fakeW = {
        camera: W.camera,
        renderer: { info: { render: { frame: (W.renderer ? W.renderer.info.render.frame : 0) + 99991 } } },
        sun: { elevation: -20 },
        quality: { tier: 'low' },
        weather: W.weather,
        providers: W.providers,
      };
      F.update(fakeW);
      const lowShadowR = F.uniforms.uFloraShadowC.value.w;

      // Test nested bakeDay(true) preserving night value
      const origNight = F.uniforms.uFloraNight.value;
      const origLamp = F.uniforms.uFloraLampOn.value;
      F.uniforms.uFloraNight.value = 0.15;
      F.uniforms.uFloraLampOn.value = 1;
      F.bakeDay(true);
      F.bakeDay(true); // nested call!
      F.bakeDay(false);
      const afterNestedNight = F.uniforms.uFloraNight.value;
      const afterNestedLamp = F.uniforms.uFloraLampOn.value;
      F.uniforms.uFloraNight.value = origNight;
      F.uniforms.uFloraLampOn.value = origLamp;

      // Test NaN sun elevation & broken YZAtmoLite.lamps
      const savedLamps = window.YZAtmoLite && window.YZAtmoLite.lamps;
      let updateThrew = false;
      let nightAfterNanSun = 0;
      try {
        if (window.YZAtmoLite) window.YZAtmoLite.lamps = { geometry: null };
        fakeW.renderer.info.render.frame += 1;
        fakeW.sun = { elevation: NaN };
        fakeW.providers = {};
        F.update(fakeW);
        nightAfterNanSun = F.uniforms.uFloraNight.value;
      } catch (e) { updateThrew = e.message; }
      finally { if (window.YZAtmoLite) window.YZAtmoLite.lamps = savedLamps; }

      return {
        texOk,
        texSize: F.tex ? F.tex.size : null,
        lowShadowR,
        afterNestedNight,
        afterNestedLamp,
        updateThrew,
        nightAfterNanSunFinite: Number.isFinite(nightAfterNanSun),
      };
    });

    if (report.flora.missing) findings.push('R23-A0: ESHFlora missing');
    if (!report.flora.texOk) findings.push(`R23-A1: flora ?flora_tex=bogus produced bad texSize=${report.flora.texSize}`);
    if (report.flora.lowShadowR !== 0) findings.push(`R23-A2: flora tier=low shadowR=${report.flora.lowShadowR} (expected 0, falsy || 45 bug)`);
    if (report.flora.afterNestedNight !== 0.15 || report.flora.afterNestedLamp !== 1) {
      findings.push(`R23-A3: flora nested bakeDay wiped night/lamp (${report.flora.afterNestedNight}, ${report.flora.afterNestedLamp})`);
    }
    if (report.flora.updateThrew || !report.flora.nightAfterNanSunFinite) {
      findings.push(`R23-A4: flora update failed on NaN sun / null lamps: threw=${report.flora.updateThrew}, finite=${report.flora.nightAfterNanSunFinite}`);
    }

    // =========================================================================
    // 2. F128: adapters/71, 72, 73, 75 (SpaceX/Starlink core engines + 3D layers)
    // =========================================================================
    report.spacexEngines = await page.evaluate(async () => {
      const loadScript = src => new Promise((ok, no) => {
        const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load ' + src)); document.head.appendChild(s);
      });
      if (!window.TwinStarlinkLeoShell) await loadScript('adapters/71-starlink-leo-shell.js');
      if (!window.TwinRfLinkBudget) await loadScript('adapters/72-rf-link-budget.js');
      if (!window.TwinGnssLeoEkf) await loadScript('adapters/73-gnss-leo-ekf.js');
      if (!window.TwinGfoldPrecisionLanding) await loadScript('adapters/75-gfold-precision-landing.js');

      const T = window.THREE;
      const tmpScene = new T.Scene();

      // --- 71: LEO Shell
      const LEO = window.TwinStarlinkLeoShell;
      const keplerNan = LEO.solveKeplerRad(NaN, 0.001);
      const keplerEcc = LEO.solveKeplerRad(1.0, 1.5);
      const eng = LEO.createConstellationEngine({ planes: 4, satsPerPlane: 4 });
      eng.setObserver(NaN, NaN, NaN);
      const propOk = eng.propagate(Date.UTC(2026, 10, 25, 4, 0, 0));
      const propNan = eng.propagate(NaN);
      const leo71 = {
        keplerFinite: Number.isFinite(keplerNan) && Number.isFinite(keplerEcc),
        obsGuarded: Number.isFinite(propOk.solarElevationDeg) && propOk.totalSats === 16,
        propNanFinite: Number.isFinite(propNan.solarElevationDeg) && Number.isFinite(eng.buffers.slantRangeM[0]),
      };

      // --- 72: RF Link Budget
      const RF = window.TwinRfLinkBudget;
      const fsplBad = RF.computeFsplDb(NaN, -5);
      const atmoBad = RF.computeAtmosphericLossDb(NaN, NaN);
      let evalNullThrew = false, evalNullRes = null;
      try { evalNullRes = RF.evaluateSatelliteLink(null, null); } catch (e) { evalNullThrew = e.message; }
      const dome = RF.createThreeObstructionDome(T, tmpScene, { azBins: 8, elBins: 4 });
      const domeFcFalse = dome.domeMesh.frustumCulled === false;
      dome.dispose();
      const skyZero = RF.analyzeAshdodSkyAndSelectBeam(eng, { x: 0, y: 2, z: 0 }, { azBins: 0, elBins: 0 });
      const rf72 = {
        fsplFinite: Number.isFinite(fsplBad),
        atmoFinite: Number.isFinite(atmoBad.totalAtmoLossDb),
        evalNullThrew,
        domeFcFalse,
        skyZeroFinite: Number.isFinite(skyZero.skyClearancePct),
      };

      // --- 73: GNSS-LEO ES-EKF
      const EKF = window.TwinGnssLeoEkf;
      const P = EKF.createIdentity15(1.0);
      const dx = new Float64Array(15);
      const H = new Float64Array(15); H[0] = 1;
      const nanUpd = EKF.josephScalarUpdate15(P, dx, H, NaN, 1.0, EKF.EKF_CONSTANTS.CHI2_1DOF_99PCT);
      const negRUpd = EKF.josephScalarUpdate15(P, dx, H, 1.0, -5.0, EKF.EKF_CONSTANTS.CHI2_1DOF_99PCT);
      const pStillFinite = Array.from(P).every(Number.isFinite) && Array.from(dx).every(Number.isFinite);
      const nav = EKF.createNavigationEkfEngine({ seed: 42 });
      const stepNan = nav.stepNavigation(1.0, NaN, eng, RF);
      const navFiniteAfterNan = Number.isFinite(stepNan.ekfPosErrorM) && Number.isFinite(nav.nominal.pos.x) && Array.from(nav.P).every(Number.isFinite);
      const ekfLayer = EKF.createThreeEkfLayer(T, tmpScene, { historyPoints: 10 });
      ekfLayer.updateVisuals({
        truthPos: { x: 0, y: 5, z: 0 }, naiveGpsPos: { x: 1, y: 5, z: 0 }, ekfPos: { x: 0, y: 5, z: 0 },
        covDiagPos: { x: -4, y: NaN, z: 1 },
      });
      const ellipScaleFinite = Number.isFinite(ekfLayer.ellipsoidMesh.scale.x) && Number.isFinite(ekfLayer.ellipsoidMesh.scale.y);
      ekfLayer.dispose();
      const ekf73 = {
        nanRejected: nanUpd.accepted === false,
        negRRejected: negRUpd.accepted === false,
        pStillFinite,
        navFiniteAfterNan,
        ellipScaleFinite,
      };

      // --- 75: G-FOLD Precision Landing
      const GF = window.TwinGfoldPrecisionLanding;
      const padNan = GF.evaluatePadState('ashdod_port_barge', NaN);
      const gfoldZero = GF.solveGfoldConvexGuidance([0, 0, 50], [0, 0, -2], [0, 0, 6], [0, 0, 0], 0, { N: 0 });
      const gLayer = GF.createThreeGfoldLayer(T, tmpScene, {});
      let negDtThrew = false, nanDtThrew = false, posAfterBadFinite = false;
      try {
        gLayer.updateLandingStep(1.0, -2.5, 14);
      } catch (e) { negDtThrew = e.message; }
      try {
        const st = gLayer.updateLandingStep(NaN, NaN, NaN);
        posAfterBadFinite = !!(st && st.vehicleScenePos && Number.isFinite(st.vehicleScenePos.x) && Number.isFinite(st.vehicleScenePos.y));
      } catch (e) { nanDtThrew = e.message; }
      gLayer.dispose();
      const gfold75 = {
        padNanFinite: Number.isFinite(padNan.pPadEnu[2]),
        gfoldZeroFinite: Number.isFinite(gfoldZero.touchdownErrM) && Number.isFinite(gfoldZero.minConeMarginM),
        negDtThrew,
        nanDtThrew,
        posAfterBadFinite,
      };

      return { leo71, rf72, ekf73, gfold75, tmpSceneChildren: tmpScene.children.length };
    });

    const sx = report.spacexEngines;
    if (!sx.leo71.keplerFinite || !sx.leo71.obsGuarded || !sx.leo71.propNanFinite) findings.push(`R23-B1: 71-starlink-leo-shell NaN guard failed: ${JSON.stringify(sx.leo71)}`);
    if (!sx.rf72.fsplFinite || !sx.rf72.atmoFinite || sx.rf72.evalNullThrew || !sx.rf72.domeFcFalse || !sx.rf72.skyZeroFinite) findings.push(`R23-B2: 72-rf-link-budget failed: ${JSON.stringify(sx.rf72)}`);
    if (!sx.ekf73.nanRejected || !sx.ekf73.negRRejected || !sx.ekf73.pStillFinite || !sx.ekf73.navFiniteAfterNan || !sx.ekf73.ellipScaleFinite) findings.push(`R23-B3: 73-gnss-leo-ekf NaN poisoning: ${JSON.stringify(sx.ekf73)}`);
    if (!sx.gfold75.padNanFinite || !sx.gfold75.gfoldZeroFinite || sx.gfold75.negDtThrew || sx.gfold75.nanDtThrew || !sx.gfold75.posAfterBadFinite) findings.push(`R23-B4: 75-gfold crash/NaN: ${JSON.stringify(sx.gfold75)}`);

    // =========================================================================
    // 3. F129: mods/npc/js/dialogue.js, mods/npc/js/life.js, mods/present/js/geo.js
    // =========================================================================
    report.npcAndGeo = await page.evaluate(async () => {
      const loadScript = src => new Promise((ok, no) => {
        const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load ' + src)); document.head.appendChild(s);
      });
      if (!window.NPCDialogue) await loadScript('mods/npc/js/dialogue.js');
      if (!window.NPCLife) await loadScript('mods/npc/js/life.js');
      if (!window.PGEO) await loadScript('mods/present/js/geo.js');

      // --- dialogue.js
      const D = window.NPCDialogue;
      let valNullThrew = false, valNullOk = true;
      try { const r = D.validate(null); valNullOk = r.ok; } catch (e) { valNullThrew = e.message; }
      const tree = { id: 't1', start: 'a', nodes: { a: { text: ['שלום', 'היי'], options: [{ text: 'הבא', next: 'missing_node' }] } } };
      const runner = D.Runner(tree, { rand: 1.0 });
      const n0 = runner.node();
      const randTextOk = n0.text === 'שלום' || n0.text === 'היי';
      let runnerBadNextThrew = false;
      try {
        runner.choose(0);
        runner.node();
      } catch (e) { runnerBadNextThrew = e.message; }
      const greetNan = D.greeting({ min: NaN });

      // --- life.js
      const L = window.NPCLife;
      const partsBad = L.israelParts(new Date(NaN));
      const partsBadFinite = Number.isFinite(partsBad.y) && Number.isFinite(partsBad.min);
      let buildNullThrew = false;
      try { L.buildGraph(null); } catch (e) { buildNullThrew = e.message; }
      const g = L.buildGraph([{ p: new Float32Array([0, 0, 10, 0]), w: 6 }]);
      let astarOobRes = null, astarOobThrew = false;
      try { astarOobRes = L.astar(g, 999, 0); } catch (e) { astarOobThrew = e.message; }
      const sim = L.createSim({ buildings: [], roads: [], isSea: () => false });
      sim.update(NaN);
      const simTFinite = Number.isFinite(sim.t);

      // --- present/js/geo.js
      const G = window.PGEO;
      let decodeMalformedThrew = false;
      try { G.decodeScenario('#site=%E0%A4%A&fl=5'); } catch (e) { decodeMalformedThrew = e.message; }
      const emptyC = G.centroid([]);
      const emptyCFinite = Array.isArray(emptyC) && Number.isFinite(emptyC[0]) && Number.isFinite(emptyC[1]);
      const projZero = G.projectToPlane(10, 20, 5, 0, [0, 0, 0]);
      const projZeroFinite = Number.isFinite(projZero[0]) && Number.isFinite(projZero[1]);

      return {
        dialogue: { valNullThrew, valNullOk, randTextOk, n0Text: n0.text, runnerBadNextThrew, greetNan },
        life: { partsBadFinite, buildNullThrew, astarOobRes, astarOobThrew, simTFinite },
        geo: { decodeMalformedThrew, emptyCFinite, projZeroFinite },
      };
    });

    const ng = report.npcAndGeo;
    if (ng.dialogue.valNullThrew || ng.dialogue.valNullOk || !ng.dialogue.randTextOk || ng.dialogue.runnerBadNextThrew) {
      findings.push(`R23-C1: dialogue.js crash/edge fail: ${JSON.stringify(ng.dialogue)}`);
    }
    if (!ng.life.partsBadFinite || ng.life.buildNullThrew || ng.life.astarOobThrew || ng.life.astarOobRes !== null || !ng.life.simTFinite) {
      findings.push(`R23-C2: life.js NaN/OOB/null fail: ${JSON.stringify(ng.life)}`);
    }
    if (ng.geo.decodeMalformedThrew || !ng.geo.emptyCFinite || !ng.geo.projZeroFinite) {
      findings.push(`R23-C3: present/js/geo.js crash/NaN: ${JSON.stringify(ng.geo)}`);
    }

    // =========================================================================
    // 4. F130: mods/vehicles/vehicles.js (Vehicle rig geometry leak, Fleet dispose, NaN tick/drive)
    // =========================================================================
    report.vehicles = await page.evaluate(async () => {
      const loadScript = src => new Promise((ok, no) => {
        const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load ' + src)); document.head.appendChild(s);
      });
      if (!window.ESH_VEHICLES) await loadScript('mods/vehicles/vehicles.js');
      const V = window.ESH_VEHICLES;
      const T = window.THREE;

      // Build a synthetic kit with a LOD0 geometry + a rig part ('steer') to measure Vehicle.dispose() geometry cleanup
      const bodyGeo = new T.BoxGeometry(1.8, 1.2, 4.2);
      bodyGeo.setAttribute('color', new T.BufferAttribute(new Uint8Array(bodyGeo.attributes.position.count * 3).fill(255), 3, true));
      bodyGeo.setAttribute('aMat', new T.BufferAttribute(new Uint8Array(bodyGeo.attributes.position.count * 4), 4, true));
      bodyGeo.setAttribute('aWheel', new T.Float32BufferAttribute(new Float32Array(bodyGeo.attributes.position.count * 4), 4));

      const lodNode = new T.Group(); lodNode.name = 'LOD0';
      const steerGrp = new T.Group(); steerGrp.name = 'steer';
      const steerMesh = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 0.05), new T.MeshBasicMaterial());
      steerGrp.add(steerMesh);
      lodNode.add(steerGrp);

      const kit = {
        type: 'test_car',
        meta: { wr: 0.32, rig: { steer: { pivot: [0.3, 0.8, 0.4] } } },
        lods: [{ geo: bodyGeo, rig: { parts: { steer: steerGrp } }, node: lodNode, tris: 12 }],
      };

      const veh = new V.Vehicle(kit, { lod: 0, tier: 'low' });
      const partGeos = [];
      for (const k in veh.parts) {
        veh.parts[k].traverse(o => {
          if (o.isMesh && o.geometry) {
            let disposed = false;
            const orig = o.geometry.dispose.bind(o.geometry);
            o.geometry.dispose = () => { disposed = true; orig(); };
            partGeos.push(() => disposed);
          }
        });
      }
      // Test NaN drive / setSpeedo
      veh.drive(NaN, NaN, NaN);
      const spinFiniteAfterNan = Number.isFinite(veh.spin) && Number.isFinite(veh.steer);
      veh.setSpeedo(NaN);
      const needleFiniteAfterNan = veh.parts.steer ? Number.isFinite(veh.parts.steer.quaternion.x) : true;
      veh.dispose();
      const rigGeosTotal = partGeos.length;
      const rigGeosDisposed = partGeos.filter(fn => fn()).length;

      // Test Fleet.dispose() blobs InstancedMesh dispose & shared mat uVehState cleanup
      const fl = new V.Fleet({ max: 8, maxVerts: 1000, maxIdx: 3000, blobs: true, glow: true });
      let blobsInstDisposed = false;
      if (fl.blobs && typeof fl.blobs.dispose === 'function') {
        const origB = fl.blobs.dispose.bind(fl.blobs);
        fl.blobs.dispose = () => { blobsInstDisposed = true; origB(); };
      }
      const stateTexRef = fl.stateTex;
      fl.dispose();
      const stateTexDangling = fl.mat.userData.u.uVehState.value === stateTexRef;

      // Test tick(NaN, NaN) / setNight(NaN)
      const prevTime = V._S.time, prevNight = V._S.night;
      V.tick(NaN, NaN);
      const timeNightFinite = Number.isFinite(V._S.time) && Number.isFinite(V._S.night);
      V._S.time = prevTime; V._S.night = prevNight;

      bodyGeo.dispose();
      steerMesh.geometry.dispose();
      steerMesh.material.dispose();

      return {
        rigGeosTotal,
        rigGeosDisposed,
        spinFiniteAfterNan,
        needleFiniteAfterNan,
        blobsInstDisposed,
        stateTexDangling,
        timeNightFinite,
      };
    });

    const vh = report.vehicles;
    if (vh.rigGeosTotal > 0 && vh.rigGeosDisposed < vh.rigGeosTotal) findings.push(`R23-D1: Vehicle.dispose() leaked rig part geometries (${vh.rigGeosDisposed}/${vh.rigGeosTotal})`);
    if (!vh.spinFiniteAfterNan || !vh.needleFiniteAfterNan) findings.push(`R23-D2: Vehicle drive/setSpeedo NaN poison: ${JSON.stringify(vh)}`);
    if (!vh.blobsInstDisposed || vh.stateTexDangling) findings.push(`R23-D3: Fleet.dispose() blobsInstDisposed=${vh.blobsInstDisposed}, stateTexDangling=${vh.stateTexDangling}`);
    if (!vh.timeNightFinite) findings.push(`R23-D4: ESH_VEHICLES.tick(NaN, NaN) poisoned S.time/S.night`);

    // Visual verification screenshot on ?tier=low&t=22:30
    await page.screenshot({ path: path.join(SHOTS, `dh23_low_night_${tag}.jpg`), type: 'jpeg', quality: 78 });

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    if (faults.length) findings.push('YZW.faults: ' + JSON.stringify(faults));
    if (consoleErrs.length) findings.push('consoleErrs: ' + JSON.stringify(consoleErrs));
    report.findings = findings;

    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R23_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R23 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f).join('\n'));
  console.log(JSON.stringify(report, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
