// Deep interactive bug hunt Round 22 (lane l029 — Continuous Base Packet 029)
// Targets plugins/modules r1-r21 did not cover:
// 1. F123 (adapters/lab/70-lighthouse.js + adapters/lab/84..98 Ha'Erez props — 14 files):
//    - lab/70-lighthouse.js dispose() never disposes CanvasTexture (paint.map) or its 4 materials -> texture & material leak on every toggle; no double-init guard.
//    - lab/84..98 (13 Ha'Erez plugins, 29 InstancedMesh instances) all omit frustumCulled = false (causing props stretched along the street to vanish when local origin exits frustum),
//      dispose shared materials multiple times without deduplication, and lack double-init guard.
// 2. F124 (adapters/74-uav-6dof-aerospace.js, 76-mission-control-hud.js, 77-floating-origin-lod.js, 78-eoir-lidar-gimbal.js, 79-starlink-mesh-resilience.js):
//    - 74, 77, 78, 79 dispose() never removes `group` from `parentGroup` -> dead disposed meshes stay leaked in parentGroup.
//    - 74 (windLines), 77 (instMesh), 78 (pointCloudInst + frustumLines), 79 (nodeInst + linkLines) omit frustumCulled = false on dynamic/instanced geometry.
//    - 76-mission-control-hud.js evaluateTelemetryInvariants / readFrameByNormalizedScrub / setReplayState poison output with NaN on non-finite inputs.
// 3. F125 (js/comparepose.js, js/comparecov.js, adapters/81-lido-railing-itm-fix.js):
//    - js/comparepose.js fromEvent() accepts NaN beta/gamma (returns NaN heading/pitch/roll); smoothAngle/smoothLin poison state on NaN; cropRect/paneFov divide by zero on <=0 dims or invalid fovLong.
//    - js/comparecov.js ringMissingText([]) returns "all directions captured" instead of empty message; ring/visible throw TypeError on null/non-array inputs or RangeError on binDeg<=0.
//    - adapters/81-lido-railing-itm-fix.js empty dispose() never restores mutated world.lidoRailing / world.seaLodGovernor; init() only checks nonexistent world.placeITM instead of YZW_placeITM.
// 4. F126 (js/sim.js synced 48/48 + mods/audio/audio-core.js):
//    - js/sim.js refraction(h, P, -273) divides by 0 (-> Infinity) & refraction(NaN)/cloudFactor(NaN)/sunPosition(invalid Date) propagate NaN.
//    - mods/audio/audio-core.js clamp(NaN) returns NaN, poisoning carRpm/jetSpool/distanceGain/dopplerFactor (Web Audio AudioParam throws RangeError on non-finite values).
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

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&t=12:30&p=r22test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const ps = YZW.plugins();
      const need = ['lab-lighthouse', 'lab-haerez-bins', 'lab-haerez-water-meters', '81-lido-railing-itm-fix'];
      return need.every(id => { const p = ps.find(x => x.id === id); return p && (p.state === 'on' || p.state === 'error'); });
    }, null, { timeout: 25000 });
    await page.waitForTimeout(1500);

    // =========================================================================
    // 1. F123: lab/70-lighthouse CanvasTexture/material leak + lab/84..98 frustumCulled & toggle leaks
    // =========================================================================
    report.labHaerezAndLighthouse = await page.evaluate(async () => {
      const labIds = [
        'lab-lighthouse',
        'lab-haerez-bins', 'lab-haerez-bollards', 'lab-haerez-blue-gate',
        'lab-haerez-white-fence', 'lab-haerez-pergola-led', 'lab-haerez-planters',
        'lab-haerez-gate-pillars', 'lab-haerez-electric-cabinet', 'lab-haerez-mailboxes',
        'lab-haerez-curb-paint', 'lab-haerez-bike-rack', 'lab-haerez-tree-guards',
        'lab-haerez-water-meters',
      ];
      const info = YZW.world.renderer.info.memory;
      const countNamed = () => {
        const m = {};
        YZW.world.scene.traverse(o => {
          if (o && labIds.includes(o.name)) m[o.name] = (m[o.name] || 0) + 1;
        });
        return m;
      };
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      // Warm cycle: disable -> check leftovers -> enable
      for (const id of labIds) await YZW.enable(id, false);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const leftoverWhenOff = countNamed();
      for (const id of labIds) await YZW.enable(id, true);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      // Check lighthouse texture disposal explicitly by rendering & toggling lighthouse 3x
      const lhTexBefore = info.textures;
      for (let c = 0; c < 3; c++) {
        YZW.enable('lab-lighthouse', false);
        YZW.enable('lab-lighthouse', true);
        await new Promise(r => requestAnimationFrame(r));
      }
      const lhTexDelta = info.textures - lhTexBefore;

      // Measure lighthouse material disposal directly on its group
      let lhMats = [];
      YZW.world.scene.traverse(o => {
        if (o && o.name === 'lab-lighthouse') {
          o.traverse(c => {
            if (c.isMesh && c.material) {
              const ms = Array.isArray(c.material) ? c.material : [c.material];
              for (const mm of ms) if (!lhMats.includes(mm)) lhMats.push(mm);
            }
          });
        }
      });
      let matDisposedCount = 0;
      let texDisposedCount = 0;
      for (const mm of lhMats) {
        const origD = mm.dispose.bind(mm);
        mm.dispose = () => { matDisposedCount++; origD(); };
        if (mm.map) {
          const origTD = mm.map.dispose.bind(mm.map);
          mm.map.dispose = () => { texDisposedCount++; origTD(); };
        }
      }
      YZW.enable('lab-lighthouse', false);
      YZW.enable('lab-lighthouse', true);

      // Measure 2 toggle cycles across all 14 plugins
      const sceneBefore = YZW.world.scene.children.length;
      const geomBefore = info.geometries;
      const texBefore = info.textures;
      for (let c = 0; c < 2; c++) {
        for (const id of labIds) YZW.enable(id, false);
        for (const id of labIds) YZW.enable(id, true);
      }
      const sceneDelta = YZW.world.scene.children.length - sceneBefore;
      const geomDelta = info.geometries - geomBefore;
      const texDelta = info.textures - texBefore;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const dupAfter = countNamed();

      // Check frustumCulled === false on every InstancedMesh in lab/84..98
      let instancedCulledTrue = 0;
      const instancedCulledNames = [];
      for (const id of labIds) {
        YZW.world.scene.traverse(o => {
          if (o && o.name === id) {
            o.traverse(c => {
              if (c.isInstancedMesh && c.frustumCulled !== false) {
                instancedCulledTrue++;
                if (!instancedCulledNames.includes(id)) instancedCulledNames.push(id);
              }
            });
          }
        });
      }

      return {
        leftoverWhenOff, dupAfter, sceneDelta, geomDelta, texDelta,
        lhTexDelta, lhMatTotal: lhMats.length, lhMatDisposed: matDisposedCount, lhTexDisposed: texDisposedCount,
        instancedCulledTrue, instancedCulledNames,
      };
    });

    const lh = report.labHaerezAndLighthouse;
    if (Object.keys(lh.leftoverWhenOff).length > 0) findings.push(`R22-A1 lab70/84..98 groups still in scene when disabled: ${JSON.stringify(lh.leftoverWhenOff)}`);
    if (lh.sceneDelta > 0) findings.push(`R22-A2 lab70/84..98 scene child leak across 2 toggles: +${lh.sceneDelta}`);
    if (lh.lhMatDisposed < lh.lhMatTotal || lh.lhTexDisposed < 1) findings.push(`R22-A3 lab/70-lighthouse dispose leaked materials/CanvasTexture (mats=${lh.lhMatDisposed}/${lh.lhMatTotal}, tex=${lh.lhTexDisposed}/1, lhTexDelta=${lh.lhTexDelta})`);
    if (lh.instancedCulledTrue > 0) findings.push(`R22-A4 lab/84..98 InstancedMesh frustumCulled!=false count=${lh.instancedCulledTrue} (${lh.instancedCulledNames.join(',')})`);

    // =========================================================================
    // 2. F124: SpaceX/Starlink 3D layers (74, 77, 78, 79) dispose parentGroup leak & frustumCulled + 76 HUD NaN guards
    // =========================================================================
    report.spacexLayersAndHud = await page.evaluate(() => {
      const parent = new THREE.Group();
      const res = { layers: {}, hud: {} };

      // 74 UAV
      if (window.TwinUav6DofAerospace && typeof window.TwinUav6DofAerospace.createThreeUav6DofLayer === 'function') {
        const l74 = window.TwinUav6DofAerospace.createThreeUav6DofLayer(THREE, {});
        parent.add(l74.group);
        const windFcFalse = l74.windLines.frustumCulled === false;
        l74.dispose();
        res.layers.uav74 = { windFcFalse, parentLeftover: parent.children.length };
        parent.clear();
      }
      // 77 Floating origin micro-layer
      if (window.TwinFloatingOriginLod && typeof window.TwinFloatingOriginLod.createThreeCurbstoneMicroLayer === 'function') {
        const l77 = window.TwinFloatingOriginLod.createThreeCurbstoneMicroLayer(THREE, parent);
        const instFcFalse = l77.instMesh.frustumCulled === false;
        l77.dispose();
        res.layers.lod77 = { instFcFalse, parentLeftover: parent.children.length };
        parent.clear();
      }
      // 78 EO/IR LiDAR gimbal
      if (window.TwinEoirLidarGimbal && typeof window.TwinEoirLidarGimbal.createThreeEoirLidarLayer === 'function') {
        const l78 = window.TwinEoirLidarGimbal.createThreeEoirLidarLayer(THREE, parent);
        const instFcFalse = l78.pointCloudInst.frustumCulled === false;
        const linesFcFalse = l78.frustumLines.frustumCulled === false;
        l78.dispose();
        res.layers.eoir78 = { instFcFalse, linesFcFalse, parentLeftover: parent.children.length };
        parent.clear();
      }
      // 79 Mesh resilience
      if (window.TwinStarlinkMeshResilience && typeof window.TwinStarlinkMeshResilience.createThreeMeshResilienceLayer === 'function') {
        const l79 = window.TwinStarlinkMeshResilience.createThreeMeshResilienceLayer(THREE, parent);
        const instFcFalse = l79.nodeInst.frustumCulled === false;
        const linesFcFalse = l79.linkLines.frustumCulled === false;
        l79.dispose();
        res.layers.mesh79 = { instFcFalse, linesFcFalse, parentLeftover: parent.children.length };
        parent.clear();
      }

      // 76 Mission Control HUD NaN guards
      const hud = window.TwinMissionControlHud;
      if (hud) {
        const inv = hud.evaluateTelemetryInvariants([0, 0, 0], [1, 0, 0], NaN, NaN);
        const fdr = hud.createBlackBoxFdrRecorder(16);
        fdr.recordFrame({ tSec: 1, p: [1, 2, 3], v: [0, 0, 0], q: [1, 0, 0, 0], properGLoad: 1.0, snrDb: 18 });
        fdr.setReplayState(true, NaN);
        const scrubNorm = fdr.getScrubNormalized();
        const frame = fdr.readFrameByNormalizedScrub(NaN);
        res.hud = {
          invFinite: Number.isFinite(inv.properGLoad) && Number.isFinite(inv.shannonEfficiencyBpsHz) && Number.isFinite(inv.shannonCapacityMbps),
          scrubFinite: Number.isFinite(scrubNorm),
          frameValid: Boolean(frame && Number.isFinite(frame.frameIndex) && frame.crcValid === true),
        };
      }
      return res;
    });

    const sp = report.spacexLayersAndHud;
    for (const [k, v] of Object.entries(sp.layers)) {
      if (v.parentLeftover > 0) findings.push(`R22-B1 ${k} dispose() leaked group in parentGroup (children=${v.parentLeftover})`);
      if (v.instFcFalse === false || v.linesFcFalse === false || v.windFcFalse === false) {
        findings.push(`R22-B2 ${k} omits frustumCulled=false (${JSON.stringify(v)})`);
      }
    }
    if (!sp.hud.invFinite || !sp.hud.scrubFinite || !sp.hud.frameValid) {
      findings.push(`R22-B3 76-mission-control-hud NaN poisoning (${JSON.stringify(sp.hud)})`);
    }

    // =========================================================================
    // 3. F125: js/comparepose.js + js/comparecov.js + adapters/81-lido-railing-itm-fix.js
    // =========================================================================
    report.compareAndLidoFix = await page.evaluate(() => {
      const CP = window.ComparePose;
      const CC = window.CompareCov;
      const LF = window.YZW_LidoFix;

      // ComparePose checks
      const evNan = CP ? CP.fromEvent({ beta: NaN, gamma: 0, alpha: 0, absolute: true }) : null;
      const smAng = CP ? CP.smoothAngle(45, NaN, 0.1) : 45;
      const smLin = CP ? CP.smoothLin(10, 20, NaN) : 10;
      const crZero = CP ? CP.cropRect(100, 100, 0, 0) : { w: 1, h: 1 };
      const fovZero = CP ? CP.paneFov(100, 100, NaN, 100, 100) : { v: 1, h: 1 };

      // CompareCov checks
      const emptyTxt = CC ? CC.ringMissingText([]) : '';
      let covNullThrew = false;
      try {
        if (CC) {
          CC.ring(null, null);
          CC.ring([], { x: 0, z: 0 }, { binDeg: 0 });
          CC.visible(null, null);
        }
      } catch (_e) { covNullThrew = true; }

      // 81-lido-railing-itm-fix restore check on mock world
      let lidoRestored = true;
      if (LF && LF.ADAPTER_SPEC) {
        const mockW = {
          lidoRailing: { itmE: 100, itmN: 200, elevationM: 1.5 },
          seaLodGovernor: { SCENE_DRAW_CALL_BUDGET: 98 },
          scene: { traverse() {} },
        };
        LF.ADAPTER_SPEC.init(mockW);
        LF.ADAPTER_SPEC.dispose(mockW);
        lidoRestored = mockW.lidoRailing.itmE === 100 && mockW.seaLodGovernor.SCENE_DRAW_CALL_BUDGET === 98;
      }

      return {
        poseNanNull: evNan === null,
        smoothFinite: Number.isFinite(smAng) && Number.isFinite(smLin),
        cropFovFinite: Number.isFinite(crZero.w) && Number.isFinite(crZero.h) && Number.isFinite(fovZero.v) && Number.isFinite(fovZero.h),
        emptyRingTextOk: emptyTxt === 'עוד לא צולם כלום מכאן',
        emptyRingText: emptyTxt,
        covNullThrew,
        lidoRestored,
      };
    });

    const cl = report.compareAndLidoFix;
    if (!cl.poseNanNull) findings.push('R22-C1 ComparePose.fromEvent accepts NaN beta/gamma instead of returning null');
    if (!cl.smoothFinite) findings.push('R22-C2 ComparePose.smoothAngle/smoothLin poison state with NaN');
    if (!cl.cropFovFinite) findings.push('R22-C3 ComparePose.cropRect/paneFov divide by zero -> NaN/Infinity');
    if (!cl.emptyRingTextOk) findings.push(`R22-C4 CompareCov.ringMissingText([]) returned "${cl.emptyRingText}" instead of empty message`);
    if (cl.covNullThrew) findings.push('R22-C5 CompareCov.ring/visible threw on null or invalid binDeg<=0');
    if (!cl.lidoRestored) findings.push('R22-C6 81-lido-railing-itm-fix dispose() never restored mutated world.lidoRailing / seaLodGovernor');

    // =========================================================================
    // 4. F126: js/sim.js + mods/audio/audio-core.js NaN/zero-division guards
    // =========================================================================
    report.simAndAudio = await page.evaluate(async () => {
      const S = window.SIM;
      const refrAbsZero = S ? S.refraction(10, 1010, -273) : 0;
      const refrNan = S ? S.refraction(NaN) : 0;
      const cloudNan = S ? S.cloudFactor(NaN) : 1;
      const sunInvalid = S ? S.sunPosition(new Date(NaN), 31.8, 34.65) : { azimuth: 0, elevation: 0 };

      const AC = await import('./mods/audio/audio-core.js');
      const rpmNan = AC.carRpm(NaN, NaN, NaN);
      const spoolNan = AC.jetSpool(0.5, 0.5, NaN);
      const distNan = AC.distanceGain(NaN);
      const dopZero = AC.dopplerFactor({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0);

      return {
        simRefrFinite: Number.isFinite(refrAbsZero) && Number.isFinite(refrNan),
        simCloudFinite: Number.isFinite(cloudNan),
        simSunFinite: Number.isFinite(sunInvalid.azimuth) && Number.isFinite(sunInvalid.elevation),
        audioRpmFinite: Number.isFinite(rpmNan.rpm) && Number.isFinite(rpmNan.gear),
        audioSpoolFinite: Number.isFinite(spoolNan),
        audioDistFinite: Number.isFinite(distNan),
        audioDopFinite: Number.isFinite(dopZero),
      };
    });

    const sa = report.simAndAudio;
    if (!sa.simRefrFinite || !sa.simCloudFinite || !sa.simSunFinite) {
      findings.push(`R22-D1 js/sim.js NaN/Infinity on bad inputs (${JSON.stringify(sa)})`);
    }
    if (!sa.audioRpmFinite || !sa.audioSpoolFinite || !sa.audioDistFinite || !sa.audioDopFinite) {
      findings.push(`R22-D2 mods/audio/audio-core.js NaN/Infinity on bad inputs (${JSON.stringify(sa)})`);
    }

    // Visual verification screenshot near Ha'Erez in --after mode
    if (tag === 'after') {
      await page.evaluate(() => {
        if (YZW && typeof YZW.placeAt === 'function') YZW.placeAt(168140, 632708, 0);
      });
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(SHOTS, 'dh22_haerez_after.jpg'), type: 'jpeg', quality: 78 });
    }

    report.faults = await page.evaluate(() => (YZW.faults || []).slice());
    if (report.faults.length) findings.push(`R22-FAULT: ${JSON.stringify(report.faults)}`);
    report.consoleErrs = consoleErrs;
    if (consoleErrs.length) findings.push(`R22-CONSOLE: ${JSON.stringify(consoleErrs)}`);

    report.findings = findings;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R22_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(`=== DEEP HUNT R22 (${tag}) ===`);
    console.log('FINDINGS:', findings.length);
    console.log(JSON.stringify(report, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(findings.length && tag === 'after' ? 1 : 0);
})();
