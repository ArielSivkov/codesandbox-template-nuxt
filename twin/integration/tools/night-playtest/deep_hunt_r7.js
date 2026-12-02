// Deep interactive bug hunt Round 7 (lane l029 — Block 6)
// Targets untouched interaction boundaries:
// 1. chess <-> compare (and chess <-> plugin mode) transitions: setMode('compare') while seated, YZChess.sit() while in compare/dev, round-trip canvas/camera/body cleanup
// 2. weather/fog toggles during mode switch: low visibility -> spaceship -> clear visibility -> walk; visibility 300 -> 800 update; spaceship -> low visibility -> walk -> clear visibility; dev + low visibility
// 3. rapid goHome() / flyTo() repeats: mid-flight goHome() camera altitude accumulation, goHome() -> flyTo()/setMode() INTRO camera hijack, flyTo() stale vy/overlays/world.player.pos, goHome() from compare/globe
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
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const consoleErrs = [];
    page.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));

    const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZChess && window.YZCompare && window.YZGlobe, null, { timeout: 60000 });
    await page.waitForFunction(() => {
      const p = YZW.plugins();
      const av = p.find(x => x.id === 'aviation');
      return !av || av.state === 'on';
    }, null, { timeout: 35000 }).catch(() => {});
    await page.waitForTimeout(1200);

    // =========================================================================
    // 1. chess <-> compare (and chess <-> plugin mode) transitions
    // =========================================================================
    const chessCompare = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('walk', true);
      await wait(150);

      // (a) Sit in chess, then switch directly to compare
      const sat1 = await YZChess.sit();
      await wait(250);
      const seatedBeforeCmp = YZChess.seated;
      YZW.setMode('compare', true);
      await wait(350);
      const seatedDuringCmp = YZChess.seated;
      const bodyChessDuringCmp = document.body.classList.contains('yz-chess');
      const cmpOnAfterChess = YZCompare.on;
      const cmpState = YZCompare.state();
      const camPosDuringCmp = { x: +YZW.world.camera.position.x.toFixed(2), y: +YZW.world.camera.position.y.toFixed(2), z: +YZW.world.camera.position.z.toFixed(2) };
      const eyeDuringCmp = cmpState.eye ? { x: +cmpState.eye.x.toFixed(2), y: +cmpState.eye.y.toFixed(2), z: +cmpState.eye.z.toFixed(2) } : null;
      const camDeltaFromCompareEye = eyeDuringCmp ? +Math.hypot(camPosDuringCmp.x - eyeDuringCmp.x, camPosDuringCmp.y - eyeDuringCmp.y, camPosDuringCmp.z - eyeDuringCmp.z).toFixed(2) : -1;

      // Cleanup if chess was left seated
      if (YZChess.seated) YZChess.leave();
      await wait(150);

      // (b) While in compare mode, try YZChess.sit() -> must be refused (return false)!
      if (!YZCompare.on) { YZW.setMode('compare', true); await wait(250); }
      const satWhileInCmp = await YZChess.sit();
      await wait(200);
      const seatedAfterSitInCmp = YZChess.seated;
      if (YZChess.seated) YZChess.leave();
      await wait(120);

      // (c) Exit compare -> verify clean canvas & camera, then sit in chess and leave cleanly
      YZCompare.leave();
      await wait(250);
      const cmpOnAfterLeave = YZCompare.on;
      const modeAfterCmpLeave = YZW.mode();
      const cvRect = YZW.world.renderer.domElement.getBoundingClientRect();
      const cvFullAfterCmp = Math.abs(cvRect.width - innerWidth) <= 2 && Math.abs(cvRect.height - innerHeight) <= 2;

      const satAfterCmp = await YZChess.sit();
      await wait(200);
      const seatedAfterCmp = YZChess.seated;
      // Switch from chess to dev -> must also unseat chess cleanly
      YZW.setMode('dev', true);
      await wait(250);
      const seatedDuringDev = YZChess.seated;
      if (YZChess.seated) YZChess.leave();
      const satWhileInDev = await YZChess.sit();
      await wait(150);
      const seatedAfterSitInDev = YZChess.seated;
      if (YZChess.seated) YZChess.leave();
      YZW.setMode('walk', true);
      await wait(200);

      return {
        sat1, seatedBeforeCmp, seatedDuringCmp, bodyChessDuringCmp, cmpOnAfterChess,
        camDeltaFromCompareEye, satWhileInCmp, seatedAfterSitInCmp,
        cmpOnAfterLeave, modeAfterCmpLeave, cvFullAfterCmp,
        satAfterCmp, seatedAfterCmp, seatedDuringDev, satWhileInDev, seatedAfterSitInDev,
      };
    });
    report.chessCompare = chessCompare;
    if (chessCompare.seatedDuringCmp || chessCompare.bodyChessDuringCmp || chessCompare.camDeltaFromCompareEye > 0.5) {
      findings.push({ id: 'CHESS_SURVIVES_COMPARE_TRANSITION', detail: chessCompare });
    }
    if (chessCompare.satWhileInCmp || chessCompare.seatedAfterSitInCmp || chessCompare.satWhileInDev || chessCompare.seatedAfterSitInDev) {
      findings.push({ id: 'CHESS_SIT_ALLOWED_IN_PLUGIN_MODE', detail: chessCompare });
    }
    if (chessCompare.seatedDuringDev) {
      findings.push({ id: 'CHESS_SURVIVES_DEV_TRANSITION', detail: chessCompare });
    }
    if (chessCompare.cmpOnAfterLeave || !chessCompare.cvFullAfterCmp) {
      findings.push({ id: 'COMPARE_LEAVE_DIRTY_CANVAS', detail: chessCompare });
    }

    // Screenshot of compare after chess clean transition
    await page.evaluate(async () => {
      await YZChess.sit();
      await new Promise(r => setTimeout(r, 150));
      YZW.setMode('compare', true);
      await new Promise(r => setTimeout(r, 250));
    });
    await page.screenshot({ path: path.join(SHOTS, `dh7_chess_to_compare_${tag}.jpg`), type: 'jpeg', quality: 72 });
    await page.evaluate(() => { if (YZChess.seated) YZChess.leave(); if (YZCompare.on) YZCompare.leave(); YZW.setMode('walk', true); });
    await page.waitForTimeout(200);

    // =========================================================================
    // 2. Weather / fog toggles during mode switches
    // =========================================================================
    const weatherFog = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const f = YZW.world.scene.fog;
      YZW.setMode('walk', true);
      YZW.setWeather({ visibility: 20000, rain: 0, mode: 'manual' });
      await wait(300);
      const baseFogFar = +f.far.toFixed(1);

      // (a) Visibility step-up 300 -> 800 while in walk: fog.far must update from ~300 to ~800
      YZW.setWeather({ visibility: 300, mode: 'manual' });
      await wait(250);
      const fogAt300 = +f.far.toFixed(1);
      YZW.setWeather({ visibility: 800, mode: 'manual' });
      await wait(250);
      const fogAt800 = +f.far.toFixed(1);

      // (b) Low visibility (300) -> enter spaceship -> clear visibility (20000) while in spaceship -> exit to walk
      // Bug: aviation saveEnv captured 300, so exiting spaceship clobbers walk fog back to 300!
      YZW.setWeather({ visibility: 300, mode: 'manual' });
      await wait(250);
      YZW.setMode('spaceship', true);
      await wait(350);
      const fogShipLowVis = +f.far.toFixed(1);
      YZW.setWeather({ visibility: 20000, mode: 'manual' });
      await wait(250);
      YZW.setMode('walk', true);
      await wait(350);
      const fogWalkAfterClearInShip = +f.far.toFixed(1);

      // (c) Normal visibility -> enter spaceship -> toggle low visibility (300) in spaceship -> exit to walk -> clear visibility (20000)
      // Bug: weather saved spaceship's fog (far=6000) as savedFog and injects 6000 into walk!
      YZW.setWeather({ visibility: 20000, mode: 'manual' });
      await wait(250);
      YZW.setMode('spaceship', true);
      await wait(350);
      YZW.setWeather({ visibility: 300, mode: 'manual' });
      await wait(300);
      YZW.setMode('walk', true);
      await wait(300);
      const fogWalkLowAfterShip = +f.far.toFixed(1);
      YZW.setWeather({ visibility: 20000, mode: 'manual' });
      await wait(300);
      const fogWalkRestoredAfterShip = +f.far.toFixed(1);

      // (d) Low visibility (300) -> dev mode -> exit to walk (still low visibility 300) -> restore 20000
      YZW.setWeather({ visibility: 300, mode: 'manual' });
      await wait(200);
      YZW.setMode('dev', true);
      await wait(300);
      YZW.setMode('walk', true);
      await wait(300);
      const fogWalkStillLowAfterDev = +f.far.toFixed(1);
      YZW.setWeather({ visibility: 20000, mode: 'manual' });
      await wait(250);
      const fogWalkFinal = +f.far.toFixed(1);

      return {
        baseFogFar, fogAt300, fogAt800,
        fogShipLowVis, fogWalkAfterClearInShip,
        fogWalkLowAfterShip, fogWalkRestoredAfterShip,
        fogWalkStillLowAfterDev, fogWalkFinal,
      };
    });
    report.weatherFog = weatherFog;
    if (weatherFog.fogAt800 < 600) {
      findings.push({ id: 'WEATHER_FOG_VISIBILITY_INCREASE_STUCK', detail: weatherFog });
    }
    if (weatherFog.fogWalkAfterClearInShip < 700) {
      findings.push({ id: 'AVIATION_EXIT_CLOBBERS_CLEARED_WEATHER_FOG', detail: weatherFog });
    }
    if (weatherFog.fogWalkRestoredAfterShip > 3000) {
      findings.push({ id: 'WEATHER_RESTORE_INJECTS_SPACESHIP_FOG', detail: weatherFog });
    }
    if (weatherFog.fogWalkStillLowAfterDev > 500) {
      findings.push({ id: 'DEV_EXIT_OVERRIDES_ACTIVE_LOW_VIS_FOG', detail: weatherFog });
    }

    // =========================================================================
    // 3. Rapid goHome() / flyTo() repeats & mode-switch interruption
    // =========================================================================
    const rapidHomeFly = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('walk', true);
      await wait(150);

      // (a) Rapid goHome() 5x mid-flight: check whether INTRO.a.y / cam.y rockets sky-high
      let maxStartY = 0, maxCamY = 0;
      for (let i = 0; i < 5; i++) {
        YZW.goHome();
        if (YZW.intro && YZW.intro.a) maxStartY = Math.max(maxStartY, +YZW.intro.a.y.toFixed(1));
        await wait(350);
        maxCamY = Math.max(maxCamY, +YZW.world.camera.position.y.toFixed(1));
      }
      const introArcAfterRapid = YZW.intro ? YZW.intro.arc : null;
      if (YZW.intro) YZW.intro.on = false;
      await wait(100);

      // (b) goHome() immediately followed by setMode('car') -> INTRO must cancel so it doesn't hijack car camera!
      YZW.goHome();
      await wait(100);
      YZW.setMode('car', true);
      await wait(200);
      const introStillOnAfterSetMode = !!(YZW.intro && YZW.intro.on);
      if (YZW.intro) YZW.intro.on = false;
      YZW.setMode('walk', true);
      await wait(150);

      // (c) goHome() immediately followed by flyTo() -> INTRO must cancel, S.heli.vy reset, world.player.pos synced, overlays closed
      const blds = [...G27.W.tiles.values()].flatMap(t => t.blds || []);
      const b1 = blds[0], b2 = blds[Math.min(5, blds.length - 1)];
      YZW.goHome();
      await wait(80);
      G27.S.heli.vy = -25; // simulate fast descent residual velocity
      document.getElementById('menu').style.display = 'block';
      G27.flyTo(b1.cx, b1.cz, b1.top);
      const introOnAfterFlyTo = !!(YZW.intro && YZW.intro.on);
      const heliVyAfterFlyTo = +G27.S.heli.vy.toFixed(2);
      const menuOpenAfterFlyTo = getComputedStyle(document.getElementById('menu')).display !== 'none';
      const playerPosDistToHeli = +Math.hypot(YZW.world.player.pos.x - G27.S.heli.x, YZW.world.player.pos.z - G27.S.heli.z).toFixed(1);
      // Rapid flyTo repeats (4x across buildings)
      for (let i = 0; i < 4; i++) {
        const b = i % 2 === 0 ? b2 : b1;
        G27.flyTo(b.cx, b.cz, b.top);
        await wait(60);
      }
      await wait(150);
      const heliFinite = Number.isFinite(G27.S.heli.x) && Number.isFinite(G27.S.heli.y) && Number.isFinite(G27.S.heli.z);
      const modeAfterRapidFly = YZW.mode();
      if (YZW.intro) YZW.intro.on = false;
      document.getElementById('menu').style.display = 'none';

      // (d) goHome() from compare and from globe (twice rapidly)
      YZW.setMode('compare', true);
      await wait(200);
      YZW.goHome();
      await wait(120);
      YZW.goHome();
      await wait(200);
      const cmpOnAfterGoHome = YZCompare.on;
      const bodyCmpAfterGoHome = document.body.classList.contains('yz-cmp');
      const modeAfterCmpGoHome = YZW.mode();

      YZW.setMode('globe', true);
      await wait(350);
      YZW.goHome();
      await wait(150);
      YZW.goHome();
      await wait(250);
      const globeOnAfterGoHome = !!(YZGlobe.stats && YZGlobe.stats().on);
      const pausedAfterGlobeGoHome = !!YZW.paused;
      const modeAfterGlobeGoHome = YZW.mode();
      if (YZW.intro) YZW.intro.on = false;

      return {
        maxStartY, maxCamY, introArcAfterRapid,
        introStillOnAfterSetMode, introOnAfterFlyTo, heliVyAfterFlyTo, menuOpenAfterFlyTo,
        playerPosDistToHeli, heliFinite, modeAfterRapidFly,
        cmpOnAfterGoHome, bodyCmpAfterGoHome, modeAfterCmpGoHome,
        globeOnAfterGoHome, pausedAfterGlobeGoHome, modeAfterGlobeGoHome,
      };
    });
    report.rapidHomeFly = rapidHomeFly;
    if (rapidHomeFly.maxStartY > 110 || rapidHomeFly.maxCamY > 155) {
      findings.push({ id: 'RAPID_GOHOME_CAMERA_ALT_ACCUMULATES', detail: rapidHomeFly });
    }
    if (rapidHomeFly.introStillOnAfterSetMode) {
      findings.push({ id: 'GOHOME_INTRO_HIJACKS_SETMODE', detail: rapidHomeFly });
    }
    if (rapidHomeFly.introOnAfterFlyTo) {
      findings.push({ id: 'GOHOME_INTRO_HIJACKS_FLYTO', detail: rapidHomeFly });
    }
    if (Math.abs(rapidHomeFly.heliVyAfterFlyTo) > 0.01 || rapidHomeFly.menuOpenAfterFlyTo || rapidHomeFly.playerPosDistToHeli > 1) {
      findings.push({ id: 'FLYTO_STALE_VY_OVERLAY_OR_POS', detail: rapidHomeFly });
    }
    if (rapidHomeFly.cmpOnAfterGoHome || rapidHomeFly.bodyCmpAfterGoHome || rapidHomeFly.globeOnAfterGoHome || rapidHomeFly.pausedAfterGlobeGoHome) {
      findings.push({ id: 'GOHOME_FROM_COMPARE_OR_GLOBE_DIRTY', detail: rapidHomeFly });
    }

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.faults = faults;
    report.consoleErrs = consoleErrs.filter(e => !/favicon|ERR_NAME_NOT_RESOLVED|ERR_TUNNEL|Failed to load resource/i.test(e));
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R7_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ tag, findingCount: findings.length, ids: findings.map(f => f.id), faults: faults.length, consoleErrs: report.consoleErrs.length }, null, 2));
    if (findings.length) console.log(JSON.stringify(findings, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
