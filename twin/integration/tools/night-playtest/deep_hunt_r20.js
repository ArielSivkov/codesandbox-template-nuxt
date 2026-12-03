// Deep interactive bug hunt Round 20 (lane l029 — continuous base packet 029)
// Targets untouched adapters r1-r19 did not cover:
// 1. F115 (69-compare.js + 70-present.js):
//    - 69-compare.js corrupt localStorage fov ("Infinity"/"-500") / offset ("Infinity") produces NaN heading/camera rotation
//    - 69-compare.js blur/visibilitychange mid-drag leaves drag stuck; dispose() doesn't clear pending ?compare=1 boot timer
//    - 70-present.js enter() throws RangeError if world.clock.date is invalid; dispose() leaves world.presentFrom stale
// 2. F116 (53-materials-hd.js + 61-beauty.js + sky/plugin/15-sky.js):
//    - 53-materials-hd.js restoreAll()/dispose() leaves S.world/S.api/S.started/S.orig stale, allows YZHd.reload() after dispose, doesn't restore POOLT, loadTier('bogus') throws
//    - 61-beauty.js dispose() leaks Z.dome geometry & Z.mat shader material, leaves Z.dome/Z.mat/Z.road0/Z.walk0 stale, update() lacks null guard
//    - 15-sky.js dispose() drops K.stars/K.mw/K.moon/K.planets without disposing their geometries & materials
// 3. F117 (57-ariel-car.js + 05-safety.js):
//    - 57-ariel-car.js dispose() removes ST.model without disposing any of its ~25 geometries/materials or ST.paintStd (GPU leak per toggle)
//    - 05-safety.js dispose() leaves good.{p,car,heli} and _on/_mo stale; update() misses NaN in S.drone.vx/vy/vz/yaw
// 4. F118 (68-step-ecosystem-bridge.js + 65-bina-bonah-assets.js + lab/59-agents.js + lab/60-kav.js + lab/69-place-itm.js):
//    - 68-step-ecosystem-bridge.js leaks 7 orphaned empty anchor Groups into world.scene on EVERY init() via YZW_placeITM, AND omits inst.frustumCulled = false
//    - 65-bina-bonah-assets.js dispose() leaks window.ESHBinaBonah; spawnInScene accepts Infinity coords
//    - lab/59-agents.js & lab/60-kav.js async init() lack generation guards against disable-during-fetch; lab/69-place-itm.js dispose() leaves scene/Q/G uncleared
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

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&t=12:30&p=r20test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const ps = YZW.plugins();
      const need = ['compare', 'present', 'hd', 'beauty', 'sky', 'ariel-car', 'safety', 'bina-bonah-assets', 'step-ecosystem-bridge', 'lab-agents'];
      return need.every(id => { const p = ps.find(x => x.id === id); return p && (p.state === 'on' || p.state === 'error'); });
    }, null, { timeout: 25000 });
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. F115: 69-compare.js corrupt storage (fov/offset) + blur mid-drag + 70-present.js invalid date/dispose
    // =========================================================================
    report.compareAndPresent = await page.evaluate(async () => {
      const prevFov = localStorage.getItem('yzw.s.compare.fov');
      const prevOff = localStorage.getItem('yzw.s.compare.offset');
      localStorage.setItem('yzw.s.compare.fov', JSON.stringify(-500));
      localStorage.setItem('yzw.s.compare.offset', JSON.stringify(9999));
      YZW.setMode('compare', true);
      await new Promise(r => setTimeout(r, 200));
      const st = window.YZCompare && YZCompare.state ? YZCompare.state() : {};
      const camFov = YZW.world.camera.fov;
      const camRotFinite = Number.isFinite(YZW.world.camera.rotation.x) && Number.isFinite(YZW.world.camera.rotation.y) && Number.isFinite(YZW.world.camera.rotation.z);
      const headingFinite = Number.isFinite(st.worldHeading);
      const fovClamped = Number.isFinite(camFov) && camFov >= 15 && camFov <= 120;
      const offClamped = Number.isFinite(st.offset) && st.offset >= -45 && st.offset <= 45;

      // Test mid-drag blur clearing drag state
      const cmpEl = document.getElementById('yzCmp');
      const hBeforeBlur = YZCompare.state().heading;
      if (cmpEl) {
        cmpEl.dispatchEvent(new PointerEvent('pointerdown', { clientX: 100, clientY: 300, bubbles: true }));
        window.dispatchEvent(new Event('blur'));
        cmpEl.dispatchEvent(new PointerEvent('pointermove', { clientX: 260, clientY: 300, bubbles: true }));
      }
      const hAfterBlurMove = YZCompare.state().heading;
      const dragStuckAfterBlur = Math.abs((hAfterBlurMove || 0) - (hBeforeBlur || 0)) > 0.5;

      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 150));
      if (prevFov == null) localStorage.removeItem('yzw.s.compare.fov'); else localStorage.setItem('yzw.s.compare.fov', prevFov);
      if (prevOff == null) localStorage.removeItem('yzw.s.compare.offset'); else localStorage.setItem('yzw.s.compare.offset', prevOff);

      // 70-present.js: enter with invalid clock date + dispose cleans presentFrom
      const savedDate = YZW.world.clock.date;
      YZW.world.clock.date = new Date('invalid');
      let presInvalidDateErr = null;
      try {
        YZW.setMode('present', true);
        await new Promise(r => setTimeout(r, 150));
      } catch (e) { presInvalidDateErr = String(e && e.message || e); }
      const presModeEntered = YZW.mode() === 'present';
      YZW.world.clock.date = savedDate;
      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 150));
      await YZW.enable('present', false);
      const presentFromAfterOff = YZW.world.presentFrom;
      await YZW.enable('present', true);

      return {
        headingFinite, camRotFinite, fovClamped, offClamped, camFov,
        stOffset: st.offset, stHeading: st.worldHeading,
        dragStuckAfterBlur, presInvalidDateErr, presModeEntered,
        presentFromAfterOff: presentFromAfterOff == null ? null : String(presentFromAfterOff),
      };
    });
    if (!report.compareAndPresent.headingFinite || !report.compareAndPresent.camRotFinite || !report.compareAndPresent.fovClamped || !report.compareAndPresent.offClamped) {
      findings.push(`F115a: 69-compare.js corrupt storage broke camera/heading (heading=${report.compareAndPresent.stHeading}, camRotFinite=${report.compareAndPresent.camRotFinite}, fov=${report.compareAndPresent.camFov}, off=${report.compareAndPresent.stOffset})`);
    }
    if (report.compareAndPresent.dragStuckAfterBlur) {
      findings.push('F115b: 69-compare.js pointer drag remained stuck after window blur');
    }
    if (report.compareAndPresent.presInvalidDateErr || !report.compareAndPresent.presModeEntered || report.compareAndPresent.presentFromAfterOff !== null) {
      findings.push(`F115c: 70-present.js invalid-date/dispose (err=${report.compareAndPresent.presInvalidDateErr}, entered=${report.compareAndPresent.presModeEntered}, presentFromAfterOff=${report.compareAndPresent.presentFromAfterOff})`);
    }

    // =========================================================================
    // 2. F116: 53-materials-hd.js + 61-beauty.js + 15-sky.js GPU dispose & reload guard
    // =========================================================================
    report.hdBeautySky = await page.evaluate(async () => {
      // Wait briefly for hd to settle or trigger reload
      await new Promise(r => setTimeout(r, 1400));
      const hdBefore = window.YZHd && YZHd.stats ? YZHd.stats() : null;
      await YZW.enable('hd', false);
      let reloadWhileOffStarted = false;
      if (window.YZHd && YZHd.reload) {
        YZHd.reload();
        await new Promise(r => setTimeout(r, 150));
        reloadWhileOffStarted = !!(YZHd.stats && YZHd.stats().started);
      }
      await YZW.enable('hd', true);

      // Measure Three.js renderer.info.memory.geometries across disable/enable cycles of sky + beauty
      const info = YZW.world.renderer.info.memory;
      const g0 = info.geometries;
      for (let i = 0; i < 3; i++) {
        await YZW.enable('sky', false);
        await YZW.enable('sky', true);
      }
      const gAfterSky = info.geometries;
      const skyGeomLeak = gAfterSky - g0;

      const gb0 = info.geometries;
      for (let i = 0; i < 3; i++) {
        await YZW.enable('beauty', false);
        await YZW.enable('beauty', true);
      }
      const gbAfter = info.geometries;
      const beautyGeomLeak = gbAfter - gb0;

      return { hdStartedBefore: !!(hdBefore && hdBefore.started), reloadWhileOffStarted, skyGeomLeak, beautyGeomLeak };
    });
    if (report.hdBeautySky.reloadWhileOffStarted) {
      findings.push('F116a: 53-materials-hd.js YZHd.reload() restarted loading while plugin was disabled');
    }
    if (report.hdBeautySky.skyGeomLeak > 0) {
      findings.push(`F116b: 15-sky.js leaked ${report.hdBeautySky.skyGeomLeak} geometries across 3 disable/enable cycles`);
    }
    if (report.hdBeautySky.beautyGeomLeak > 0) {
      findings.push(`F116c: 61-beauty.js leaked ${report.hdBeautySky.beautyGeomLeak} geometries across 3 disable/enable cycles`);
    }

    // =========================================================================
    // 3. F117: 57-ariel-car.js GPU geometry leak on dispose + 05-safety.js drone velocity NaN & dispose
    // =========================================================================
    report.carAndSafety = await page.evaluate(async () => {
      const info = YZW.world.renderer.info.memory;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const g0 = info.geometries;
      for (let i = 0; i < 2; i++) {
        YZW.enable('ariel-car', false);
        YZW.enable('ariel-car', true);
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      const carGeomLeak = info.geometries - g0;

      // 05-safety.js: NaN in S.drone.vx / vy / vz / yaw should be cleaned on update
      const S = YZW.world.G27.S;
      const prevDrone = { ...S.drone };
      S.drone.vx = NaN;
      S.drone.vy = Infinity;
      S.drone.vz = NaN;
      S.drone.yaw = NaN;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      const droneFixed = Number.isFinite(S.drone.vx) && Number.isFinite(S.drone.vy) && Number.isFinite(S.drone.vz) && Number.isFinite(S.drone.yaw);
      Object.assign(S.drone, prevDrone);

      return { carGeomLeak, droneFixed };
    });
    if (report.carAndSafety.carGeomLeak > 0) {
      findings.push(`F117a: 57-ariel-car.js leaked ${report.carAndSafety.carGeomLeak} geometries across 2 disable/enable cycles`);
    }
    if (!report.carAndSafety.droneFixed) {
      findings.push('F117b: 05-safety.js update() did not sanitize NaN/Infinity in S.drone.vx/vy/vz/yaw');
    }

    // =========================================================================
    // 4. F118: 68-step-ecosystem-bridge.js scene anchor leak + frustumCulled + 65-bina-bonah + 59-agents
    // =========================================================================
    report.ecosystemAndLab = await page.evaluate(async () => {
      const scene = YZW.world.scene;
      // Check frustumCulled on ecosystem-pins-instanced
      const pins = scene.getObjectByName('ecosystem-pins-instanced');
      const pinsFrustumCulled = pins ? pins.frustumCulled : null;

      // Check scene child count growth across 2 disable/enable cycles of step-ecosystem-bridge
      const c0 = scene.children.length;
      for (let i = 0; i < 2; i++) {
        await YZW.enable('step-ecosystem-bridge', false);
        await YZW.enable('step-ecosystem-bridge', true);
      }
      const ecosystemSceneLeak = scene.children.length - c0;

      // 65-bina-bonah-assets.js: spawnInScene with Infinity + dispose clears window.ESHBinaBonah
      let binaPosFinite = true;
      if (window.ESHBinaBonah && ESHBinaBonah.spawnInScene) {
        const m = ESHBinaBonah.spawnInScene('BL-01', Infinity, NaN, -Infinity);
        binaPosFinite = !!(m && m.position && Number.isFinite(m.position.x) && Number.isFinite(m.position.y) && Number.isFinite(m.position.z));
      }
      await YZW.enable('bina-bonah-assets', false);
      const binaGlobalAfterOff = !!window.ESHBinaBonah;
      await YZW.enable('bina-bonah-assets', true);
      const binaGlobalBack = !!window.ESHBinaBonah;

      // lab-agents: disable, verify clean, re-enable & wait for async init, then test disable-during-fetch race
      YZW.enable('lab-agents', false);
      const agentsAfterOff = !!window.YZW_AGENTS;
      YZW.enable('lab-agents', true);
      const tA = performance.now();
      while (!window.YZW_AGENTS && performance.now() - tA < 4000) await new Promise(r => setTimeout(r, 50));
      const agentsBack = !!window.YZW_AGENTS;
      // Race test: disable, start enable (async fetch), immediately disable before fetch resolves
      YZW.enable('lab-agents', false);
      YZW.enable('lab-agents', true);
      YZW.enable('lab-agents', false);
      await new Promise(r => setTimeout(r, 250));
      const agentsRaceLeaked = !!window.YZW_AGENTS;
      YZW.enable('lab-agents', true);
      const tA2 = performance.now();
      while (!window.YZW_AGENTS && performance.now() - tA2 < 4000) await new Promise(r => setTimeout(r, 50));

      return {
        pinsExists: !!pins, pinsFrustumCulled, ecosystemSceneLeak,
        binaPosFinite, binaGlobalAfterOff, binaGlobalBack,
        agentsAfterOff, agentsBack, agentsRaceLeaked,
      };
    });
    if (report.ecosystemAndLab.pinsExists && report.ecosystemAndLab.pinsFrustumCulled !== false) {
      findings.push(`F118a: 68-step-ecosystem-bridge.js InstancedMesh has frustumCulled=${report.ecosystemAndLab.pinsFrustumCulled} (beacons culled when origin off-screen)`);
    }
    if (report.ecosystemAndLab.ecosystemSceneLeak > 0) {
      findings.push(`F118b: 68-step-ecosystem-bridge.js leaked ${report.ecosystemAndLab.ecosystemSceneLeak} orphaned anchor Groups into world.scene across 2 cycles`);
    }
    if (!report.ecosystemAndLab.binaPosFinite || report.ecosystemAndLab.binaGlobalAfterOff || !report.ecosystemAndLab.binaGlobalBack) {
      findings.push(`F118c: 65-bina-bonah-assets.js (posFinite=${report.ecosystemAndLab.binaPosFinite}, globalAfterOff=${report.ecosystemAndLab.binaGlobalAfterOff}, back=${report.ecosystemAndLab.binaGlobalBack})`);
    }
    if (report.ecosystemAndLab.agentsAfterOff || !report.ecosystemAndLab.agentsBack || report.ecosystemAndLab.agentsRaceLeaked) {
      findings.push(`F118d: lab/59-agents.js dispose/race (afterOff=${report.ecosystemAndLab.agentsAfterOff}, back=${report.ecosystemAndLab.agentsBack}, raceLeaked=${report.ecosystemAndLab.agentsRaceLeaked})`);
    }

    // Visual check screenshot of clean scene after all toggles
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `dh20_world_${tag}.jpg`), type: 'jpeg', quality: 65 });

    const faults = await page.evaluate(() => (YZW.faults || []).map(f => `${f.id}:${f.where}:${f.msg}`));
    if (faults.length) findings.push(`FAULTS: ${faults.join(' | ')}`);
    if (consoleErrs.length) findings.push(`CONSOLE_ERRS: ${consoleErrs.join(' | ')}`);
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R20_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(`=== DEEP HUNT R20 (${tag}) ===`);
    console.log(`FINDINGS: ${findings.length}`);
    console.log(JSON.stringify(report, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(0);
})();
