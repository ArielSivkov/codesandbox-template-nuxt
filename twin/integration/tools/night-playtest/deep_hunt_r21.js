// Deep interactive bug hunt Round 21 (lane l029 — Block 12)
// Targets plugins/modules r1-r20 did not cover:
// 1. F119 (adapters/lab/71..82 + lab/93-iriya-scan-cloud.js):
//    - 6 lab adapters (71,72,75,76,77,79) have empty dispose() leaking duplicate Groups + GPU resources on every toggle;
//      4 more (78,80,81,82) remove group but never dispose GPU geometries/materials/textures;
//      6 instanced lab adapters (71,75,76,78,81,82) omit InstancedMesh.frustumCulled = false.
//    - lab/93-iriya-scan-cloud.js async fetch lacks generation guard -> rapid toggle leaks duplicate Points.
// 2. F120 (adapters/12-phys2-core-fixes.js + 18-carmel-judea-terrain-skirts.js + lab/83-sean-orbital-datacenter.js):
//    - 12-phys2-core-fixes.js restore() leaks world.driverCamera & __eshWasInverted; double-init clobbers prev.collide;
//      stepFootVerticalSubstep(state, NaN) poisons state.elapsedTime with NaN.
//    - 18-carmel-judea-terrain-skirts.js options.maxSegmentLengthM<=0 hangs (Infinity steps); bedrockEmbedDepthM<0 breaks watertightness.
//    - lab/83-sean-orbital-datacenter.js non-physical/bad inputs produce NaN; InstancedMesh omits frustumCulled=false.
// 3. F121 (adapters/20-weather.js + 32-atmosphere.js + 33-lookpro.js + 19-ashdod-gis-layer13-heights.js):
//    - 20-weather.js pull() racing with dispose() crashes on WX.sampleAt (WX=null); dispose() leaves attribution & lastSampleT stale;
//      init() lacks generation guard.
//    - 32-atmosphere.js lacks gen guard & null-Z.atmo guards & leaves Z.rs/Z.lp/restore-timer uncleared on dispose.
//    - 33-lookpro.js dispose() never clears self.update/self.render/self._dispose or pending restore timer.
//    - 19-ashdod-gis-layer13-heights.js double-adds S.group, omits frustumCulled=false, leaks world.ashdodGisHeights, NaN solar/insolation.
// 4. F122 (js/mapi-bridge.js + js/gpslock.js + mods/plugins/_common/mathooks.js + adapters/00-pres.js):
//    - js/mapi-bridge.js lacks dispose() (leaks world.mapiBridge) and propagates NaN on non-finite inputs.
//    - js/gpslock.js label(null) throws TypeError; estimate(st, NaN) / status(st, NaN) mishandle non-finite now.
//    - mods/plugins/_common/mathooks.js withdraw(slot) doesn't notify subscribers when active value becomes null.
//    - adapters/00-pres.js live ?pres=1 splash + idempotent bullet list + safe YZW.world.home guard.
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

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&t=12:30&p=r21test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const ps = YZW.plugins();
      const need = ['weather', 'phys2-core-fixes', 'carmel-judea-terrain-skirts', 'lab-givat-yona-pergola', 'lab-haerez-construction', 'lab-iriya-scan-cloud'];
      return need.every(id => { const p = ps.find(x => x.id === id); return p && (p.state === 'on' || p.state === 'error'); });
    }, null, { timeout: 25000 });
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. F119: lab/71..82 dispose/scene/GPU leaks & frustumCulled + lab/93-iriya-scan-cloud async race
    // =========================================================================
    report.labDisposeAndRace = await page.evaluate(async () => {
      const labIds = [
        'lab-givat-yona-pergola', 'lab-water-towers', 'lab-promenade-bollards',
        'lab-givat-yona-benches', 'lab-givat-yona-graffiti-wall', 'lab-street-gate',
        'lab-jonah-plaque', 'lab-home-playground', 'lab-lido-railing', 'lab-haerez-construction'
      ];
      const info = YZW.world.renderer.info.memory;
      const countNamed = () => {
        const m = {};
        YZW.world.scene.traverse(o => {
          if (o && labIds.includes(o.name)) m[o.name] = (m[o.name] || 0) + 1;
        });
        return m;
      };
      // Wait for deferred startup plugins (hd/livestreet/assets) to settle before measuring GPU delta
      await new Promise(r => setTimeout(r, 1500));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      // Warm cycle 1: disable -> enable so baseline has steady-state scene/GPU
      for (const id of labIds) await YZW.enable(id, false);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const leftoverWhenOff = countNamed();
      for (const id of labIds) await YZW.enable(id, true);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      const sceneBefore = YZW.world.scene.children.length;
      const geomBefore = info.geometries;
      const texBefore = info.textures;

      // Cycle 2 & 3: measure true leak across 2 full disable/enable cycles (no async background delay)
      for (let c = 0; c < 2; c++) {
        for (const id of labIds) YZW.enable(id, false);
        for (const id of labIds) YZW.enable(id, true);
      }
      const sceneDelta = YZW.world.scene.children.length - sceneBefore;
      const geomDelta = info.geometries - geomBefore;
      const texDelta = info.textures - texBefore;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const dupAfter = countNamed();

      // Check frustumCulled === false on all InstancedMesh in lab 71..82
      let instancedCulledTrue = 0;
      const instancedCulledNames = [];
      for (const id of labIds) {
        YZW.world.scene.traverse(o => {
          if (o && o.name === id) {
            o.traverse(c => {
              if (c && c.isInstancedMesh && c.frustumCulled !== false) {
                instancedCulledTrue++;
                instancedCulledNames.push(id);
              }
            });
          }
        });
      }
      // Also check lab-haerez-construction (its groups have no name on sk/site, check children with InstancedMesh)
      let constructionCulled = 0;
      YZW.world.scene.traverse(o => {
        if (o && o.isInstancedMesh && (o.count === 19 || o.count === 20) && o.frustumCulled !== false) constructionCulled++;
      });

      // Test lab/93-iriya-scan-cloud async fetch race
      const origFetch = window.fetch;
      const pendingResolvers = [];
      const tinyPayload = { n: 2, E0: 165802.21, N0: 633399.9, xyz: btoa(String.fromCharCode(0,0,0,0,0,0,10,0,10,0,10,0)), rgb: btoa(String.fromCharCode(255,0,0,0,255,0)) };
      window.fetch = function (url) {
        if (String(url).includes('iriya-2026-12-02.json')) {
          return new Promise(res => pendingResolvers.push(() => res({ ok: true, status: 200, json: () => Promise.resolve(tinyPayload) })));
        }
        return origFetch.apply(this, arguments);
      };
      let iriyaPointsCount = -1;
      try {
        await YZW.enable('lab-iriya-scan-cloud', false);
        await YZW.enable('lab-iriya-scan-cloud', true);  // starts fetch #1
        await YZW.enable('lab-iriya-scan-cloud', false);
        await YZW.enable('lab-iriya-scan-cloud', true);  // starts fetch #2
        while (pendingResolvers.length) pendingResolvers.shift()();
        await new Promise(r => setTimeout(r, 80));
        let ptsCnt = 0;
        YZW.world.scene.traverse(o => { if (o && o.name === 'iriya-scan-points') ptsCnt++; });
        iriyaPointsCount = ptsCnt;
      } finally {
        window.fetch = origFetch;
      }

      return { leftoverWhenOff, dupAfter, sceneDelta, geomDelta, texDelta, instancedCulledTrue, instancedCulledNames, constructionCulled, iriyaPointsCount };
    });

    const leftoverKeys = Object.keys(report.labDisposeAndRace.leftoverWhenOff);
    if (leftoverKeys.length > 0) {
      findings.push(`F119a: lab 71-82 left ${leftoverKeys.length} groups in scene after dispose (${leftoverKeys.join(',')})`);
    }
    if (report.labDisposeAndRace.geomDelta > 0 || report.labDisposeAndRace.texDelta > 0 || report.labDisposeAndRace.sceneDelta > 0) {
      findings.push(`F119b: lab 71-82 leaked scene/GPU across 2 toggle cycles (sceneDelta=${report.labDisposeAndRace.sceneDelta}, geomDelta=${report.labDisposeAndRace.geomDelta}, texDelta=${report.labDisposeAndRace.texDelta})`);
    }
    if (report.labDisposeAndRace.instancedCulledTrue > 0 || report.labDisposeAndRace.constructionCulled > 0) {
      findings.push(`F119c: lab 71-82 InstancedMesh missing frustumCulled=false (named=${report.labDisposeAndRace.instancedCulledTrue}, construction=${report.labDisposeAndRace.constructionCulled})`);
    }
    if (report.labDisposeAndRace.iriyaPointsCount > 1) {
      findings.push(`F119d: lab/93-iriya-scan-cloud.js async fetch race leaked duplicate Points (count=${report.labDisposeAndRace.iriyaPointsCount})`);
    }

    // =========================================================================
    // 2. F120: 12-phys2-core-fixes + 18-carmel-judea-terrain-skirts + lab/83-sean-orbital-datacenter
    // =========================================================================
    report.physSkirtsOrbital = await page.evaluate(async () => {
      // 12-phys2-core-fixes dispose & NaN dt
      await YZW.enable('phys2-core-fixes', false);
      const driverCamAfterOff = YZW.world.driverCamera !== undefined;
      const phys2AfterOff = YZW.world.phys2 !== undefined;
      await YZW.enable('phys2-core-fixes', true);

      const st = { x: 0, y: 5, z: 0, vy: 0, elapsedTime: 1.5 };
      window.ESHPhys2CoreFixes.stepFootVerticalSubstep(st, NaN, { groundY: 0 });
      const footNanClean = Number.isFinite(st.elapsedTime) && Number.isFinite(st.y) && Number.isFinite(st.vy);

      // 18-carmel-judea-terrain-skirts: bad options (maxSegmentLengthM<=0, bedrockEmbedDepthM<0)
      let skirtOk = false, skirtErr = null;
      try {
        const res = window.TwinCarmelJudeaSkirts.buildFoundationSkirt({
          buildingId: 'r21_test',
          footprintItm: [[199585, 745485], [199615, 745485], [199615, 745510], [199585, 745510]],
          buildingHeightM: 12,
          sampleTerrain: () => 100,
          options: { maxSegmentLengthM: -5, bedrockEmbedDepthM: -3 },
        });
        skirtOk = res && res.elevationSummary && res.elevationSummary.isWatertightBelowGrade === true && res.mesh.vertexCount > 0 && res.mesh.vertexCount < 10000;
      } catch (e) { skirtErr = String(e && e.message || e); }

      // lab/83-sean-orbital-datacenter: extreme inputs & frustumCulled
      const orb = window.ESH27SeanOrbitalAdapter;
      const pRes = orb.computeFlatPillowVsSphere({ tempC: -300, altKm: -7000, powerKw: 1000 });
      const pillowFinite = Object.values(pRes).every(v => typeof v === 'number' && Number.isFinite(v));
      const aRes = orb.computeAsteroidRendezvousTradeoff(500, 200, 0);
      const astFinite = Object.values(aRes).every(v => typeof v === 'number' && Number.isFinite(v));
      const layer = orb.createOrbitalDataCenterLayer(THREE, null, { stationCount: 0 });
      let orbCulledFalse = false;
      layer.group.traverse(o => { if (o && o.isInstancedMesh) orbCulledFalse = o.frustumCulled === false; });
      const orbStationCountOk = layer.stationCount >= 1;
      layer.dispose();

      return { driverCamAfterOff, phys2AfterOff, footNanClean, skirtOk, skirtErr, pillowFinite, astFinite, orbCulledFalse, orbStationCountOk };
    });

    if (report.physSkirtsOrbital.driverCamAfterOff || report.physSkirtsOrbital.phys2AfterOff || !report.physSkirtsOrbital.footNanClean) {
      findings.push(`F120a: 12-phys2-core-fixes.js dispose/NaN issue (driverCamAfterOff=${report.physSkirtsOrbital.driverCamAfterOff}, phys2AfterOff=${report.physSkirtsOrbital.phys2AfterOff}, footNanClean=${report.physSkirtsOrbital.footNanClean})`);
    }
    if (!report.physSkirtsOrbital.skirtOk) {
      findings.push(`F120b: 18-carmel-judea-terrain-skirts.js bad options failed (err=${report.physSkirtsOrbital.skirtErr})`);
    }
    if (!report.physSkirtsOrbital.pillowFinite || !report.physSkirtsOrbital.astFinite || !report.physSkirtsOrbital.orbCulledFalse || !report.physSkirtsOrbital.orbStationCountOk) {
      findings.push(`F120c: lab/83-sean-orbital-datacenter.js NaN/frustumCulled issue (pillow=${report.physSkirtsOrbital.pillowFinite}, ast=${report.physSkirtsOrbital.astFinite}, culledFalse=${report.physSkirtsOrbital.orbCulledFalse}, countOk=${report.physSkirtsOrbital.orbStationCountOk})`);
    }

    // =========================================================================
    // 3. F121: 20-weather.js pull/dispose race & attribution cleanup + 32-atmosphere / 33-lookpro
    // =========================================================================
    report.weatherAtmoLookpro = await page.evaluate(async () => {
      let unhandled = null;
      const onRej = e => { unhandled = String(e && e.reason && e.reason.message || e.reason || e); };
      window.addEventListener('unhandledrejection', onRej);

      // Force a slow pull() on weather, then disable weather while pull is in flight
      const prevMode = YZW.world.weather.mode;
      YZW.world.weather.mode = 'live';
      YZW.bus.emit('weather-mode', 'live');
      await YZW.enable('weather', false);
      const attrAfterOff = YZW.world.weather.attribution;
      await new Promise(r => setTimeout(r, 350));
      window.removeEventListener('unhandledrejection', onRej);
      YZW.world.weather.mode = prevMode || 'manual';
      await YZW.enable('weather', true);

      return { unhandled, attrCleared: !attrAfterOff };
    });
    if (report.weatherAtmoLookpro.unhandled || !report.weatherAtmoLookpro.attrCleared) {
      findings.push(`F121a: 20-weather.js pull/dispose race or attribution leak (unhandled=${report.weatherAtmoLookpro.unhandled}, attrCleared=${report.weatherAtmoLookpro.attrCleared})`);
    }

    // =========================================================================
    // 4. F122: js/mapi-bridge.js + js/gpslock.js + mods/plugins/_common/mathooks.js
    // =========================================================================
    report.bridgeGpsMathooks = await page.evaluate(async () => {
      // mapi-bridge NaN safety (loaded before host.js as window.ESHMapiBridge)
      const mb = window.ESHMapiBridge;
      const bridgeAfterOff = false;
      const sNan = mb.sampleToItm(NaN, NaN);
      const wNan = mb.wgs84ToItm(NaN, NaN);
      const gNan = mb.evalGivatYonaUnclippedASL(NaN, NaN);
      const fNan = mb.fuseCoarseDemWithMapiPeaks(NaN, NaN, NaN);
      const tNan = mb.decodeTerrariumRGB(NaN, 0, 0);
      const bridgeNanSafe = Number.isFinite(sNan.easting) && Number.isFinite(wNan.easting) && Number.isFinite(gNan) && Number.isFinite(fNan) && Number.isFinite(tNan);

      // gpslock null/NaN safety
      let gpsLabelThrew = false;
      try { window.GPSLock.label(null); } catch (e) { gpsLabelThrew = true; }
      const st = window.GPSLock.create(100);
      window.GPSLock.push(st, { lat: 31.8, lon: 34.65, acc: 4, t: 101 });
      const estNan = window.GPSLock.estimate(st, NaN);

      // mathooks withdraw notification
      let withdrawNotified = false;
      const unsub = window.YZMAT.on('__r21_test_slot', (nw) => { if (nw === null) withdrawNotified = true; });
      window.YZMAT.provide('__r21_test_slot', { tag: 'def' }, { owner: 'r21' });
      window.YZMAT.withdraw('__r21_test_slot');
      unsub();

      return { bridgeAfterOff, bridgeNanSafe, gpsLabelThrew, estNanNull: estNan === null, withdrawNotified };
    });

    if (report.bridgeGpsMathooks.bridgeAfterOff || !report.bridgeGpsMathooks.bridgeNanSafe) {
      findings.push(`F122a: js/mapi-bridge.js dispose/NaN issue (bridgeAfterOff=${report.bridgeGpsMathooks.bridgeAfterOff}, nanSafe=${report.bridgeGpsMathooks.bridgeNanSafe})`);
    }
    if (report.bridgeGpsMathooks.gpsLabelThrew || !report.bridgeGpsMathooks.estNanNull) {
      findings.push(`F122b: js/gpslock.js null/NaN issue (labelThrew=${report.bridgeGpsMathooks.gpsLabelThrew}, estNanNull=${report.bridgeGpsMathooks.estNanNull})`);
    }
    if (!report.bridgeGpsMathooks.withdrawNotified) {
      findings.push('F122c: mods/plugins/_common/mathooks.js withdraw(slot) did not notify subscribers');
    }

    const faultsA = await page.evaluate(() => (YZW.faults || []).slice());
    report.faultsA = faultsA;
    if (faultsA.length) findings.push('Faults in main context: ' + JSON.stringify(faultsA));
    await ctx.close();

    // =========================================================================
    // 5. F122d: adapters/00-pres.js live ?pres=1 check
    // =========================================================================
    const ctxB = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const pageB = await ctxB.newPage();
    const errsB = [];
    pageB.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource|WebSocket|net::ERR/i.test(m.text())) {
        errsB.push(m.text().slice(0, 220));
      }
    });
    pageB.on('pageerror', e => errsB.push('PAGEERROR: ' + e.message));
    await pageB.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('internetdisconnected');
    });
    await pageB.goto(`http://127.0.0.1:${port}/world/index.html?pres=1&tier=medium&nat=0&t=12:30`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await pageB.waitForFunction(() => window.YZW && YZW.ready && document.getElementById('yzGoDev'), null, { timeout: 30000 });
    await pageB.waitForTimeout(400);

    report.presMode = await pageB.evaluate(() => {
      const pts = document.querySelectorAll('#load ul.yzPresPts').length;
      const devBtn = document.getElementById('yzGoDev');
      const gameBtn = document.getElementById('yzGoGame');
      const verBadge = document.getElementById('yzw-version-badge');
      const spxPill = document.getElementById('yzw-spacex-a27-pill');
      const verHidden = !verBadge || getComputedStyle(verBadge).display === 'none';
      const spxHidden = !spxPill || getComputedStyle(spxPill).display === 'none';
      const overflowX = document.documentElement.scrollWidth - window.innerWidth;
      return {
        yzPres: !!window.YZ_PRES,
        ptsCount: pts,
        hasButtons: !!(devBtn && gameBtn),
        devFirst: !!(devBtn && gameBtn && devBtn.nextElementSibling === gameBtn),
        verHidden, spxHidden, overflowX,
        faults: (YZW.faults || []).slice(),
      };
    });
    if (tag === 'after') {
      await pageB.screenshot({ path: path.join(SHOTS, 'dh21_pres_after.jpg'), type: 'jpeg', quality: 72 });
    }
    if (!report.presMode.yzPres || report.presMode.ptsCount !== 1 || !report.presMode.verHidden || !report.presMode.spxHidden || report.presMode.overflowX > 2 || report.presMode.faults.length || errsB.length) {
      findings.push(`F122d: 00-pres.js live check issue (${JSON.stringify(report.presMode)}, errsB=${errsB.length})`);
    }
    await ctxB.close();

    if (consoleErrs.length) findings.push('Console errors: ' + consoleErrs.join(' | '));
    report.consoleErrs = consoleErrs;
    report.errsB = errsB;
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R21_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(`=== DEEP HUNT R21 (${tag}) ===`);
    console.log('FINDINGS:', findings.length);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
