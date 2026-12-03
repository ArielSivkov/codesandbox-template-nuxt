// Deep interactive bug hunt Round 19 (lane l029 — continuous base packet 029)
// Targets untouched adapters r1-r18 did not cover:
// 1. F111 (80-spacex-a27-world-orchestrator.js + 70-present.js + host/host.css):
//    - SpaceX drawer Escape uses bubble phase (fires AFTER 40-dev.js plot Escape, wiping plot points!)
//    - SpaceX Alt+X opens drawer even during body.yz-clean; dispose() leaks window.ESH27UnifiedSuite & S.world
//    - 70-present.js enter() does not close open panels (#menu, #card, #npcDlg, #yzMore, SpaceX drawer)
//    - host/host.css does not hide #w27tel telemetry pill during body.yz-chess (bleeds over chess UI at z-index 9999)
// 2. F112 (34-negev-desert-biome.js):
//    - update() checks nonexistent root.YZW_worldToITM instead of world.coords.toRealITM/toITM -> NEVER activates in Be'er Sheva!
//    - dispose() leaves stale world.negevBiome
// 3. F113 (62-beautyday.js + 63-livestreet.js):
//    - 62-beautyday.js dispose() leaves S.world/S.root/S.api stale, doesn't guard pending setTimeout(tryClub) or dispose club geometries, and keeps returning CLUB_HINT while disabled
//    - 63-livestreet.js dispose() leaves S.world/S.api/S.tryBuild/S.cars stale and lacks generation guard for async cars()/setTimeout(tryBuild)
// 4. F114 (02-security-and-unhang-fixes.js + 05-mapi-itm-and-dem-bridge-v2.js + 30-atmo-lite.js):
//    - 02-security-and-unhang-fixes.js clearSplash() misses #load (real index.html splash id), init passes number 8000 instead of { timeoutMs: 8000 }, dispose leaves __yzwSanitizedParams
//    - 05-mapi-itm-and-dem-bridge-v2.js sampleAshdodBareEarthDtm(NaN, NaN) returns NaN
//    - 30-atmo-lite.js dispose() leaves stale pools/lamps/stars/lp/haze, does not dispose glowTex maps, and rebuild() crashes while disabled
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

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&t=12:30&p=r19test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const ps = YZW.plugins();
      const need = ['spacex-a27-world-orchestrator', 'present', 'dev', 'negev-desert-biome', 'beautyday', 'livestreet', 'atmo-lite', 'lab-chess-station', '02-security-and-unhang-fixes', '05-mapi-itm-and-dem-bridge-v2'];
      return need.every(id => { const p = ps.find(x => x.id === id); return p && (p.state === 'on' || p.state === 'error'); });
    }, null, { timeout: 25000 });
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. F111: SpaceX Escape leak + Alt+X in yz-clean + dispose + Present excl + #w27tel chess bleed
    // =========================================================================
    report.spacexAndPresent = await page.evaluate(async () => {
      // 1a. Escape leak in dev mode while drawing a plot
      YZW.setMode('dev', true);
      await new Promise(r => setTimeout(r, 200));
      if (window.YZDev && YZDev.startDraw) {
        YZDev.startDraw();
        YZDev.addPoint(0, 0);
        YZDev.addPoint(40, 0);
        YZDev.addPoint(20, 40);
        await new Promise(r => setTimeout(r, 60));
      }
      const pill = document.getElementById('yzw-spacex-a27-pill');
      const drawer = document.getElementById('yzw-spacex-a27-drawer');
      if (pill) pill.click();
      await new Promise(r => setTimeout(r, 80));
      const sxOpenBefore = !!(drawer && getComputedStyle(drawer).display !== 'none');
      const ptsBefore = window.YZDev && YZDev.D ? YZDev.D.pts.length : -1;
      let bubbleFired = false;
      const onBubble = ev => { if (ev.code === 'Escape') bubbleFired = true; };
      window.addEventListener('keydown', onBubble, false);
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      window.removeEventListener('keydown', onBubble, false);
      await new Promise(r => setTimeout(r, 80));
      const sxOpenAfter = !!(drawer && getComputedStyle(drawer).display !== 'none');
      const ptsAfter = window.YZDev && YZDev.D ? YZDev.D.pts.length : -1;
      if (window.YZDev && YZDev.cancelDraw) YZDev.cancelDraw();
      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 150));

      // 1b. Alt+X in body.yz-clean
      document.body.classList.add('yz-clean');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', code: 'KeyX', altKey: true, bubbles: true, cancelable: true }));
      const sxStyleInClean = drawer ? drawer.style.display : 'missing';
      document.body.classList.remove('yz-clean');
      if (window.ESH27UnifiedSuite && ESH27UnifiedSuite.closeHud) ESH27UnifiedSuite.closeHud();

      // 1c. SpaceX dispose clears ESH27UnifiedSuite
      await YZW.enable('spacex-a27-world-orchestrator', false);
      const suiteAfterOff = !!window.ESH27UnifiedSuite;
      await YZW.enable('spacex-a27-world-orchestrator', true);
      const suiteBack = !!window.ESH27UnifiedSuite;

      // 1d. 70-present.js enter() closes open panels
      const menu = document.getElementById('menu');
      const card = document.getElementById('card');
      const more = document.getElementById('yzMore');
      const sxPill2 = document.getElementById('yzw-spacex-a27-pill');
      const sxDrw2 = document.getElementById('yzw-spacex-a27-drawer');
      if (sxPill2) sxPill2.click();
      if (menu) menu.style.display = 'block';
      if (card) { card.style.display = 'block'; document.body.classList.add('yz-card-open'); }
      if (more) more.classList.add('open');
      YZW.setMode('present', true);
      await new Promise(r => setTimeout(r, 180));
      const menuInPres = !!(menu && menu.style.display !== 'none');
      const cardInPres = !!(card && card.style.display !== 'none');
      const cardClsInPres = document.body.classList.contains('yz-card-open');
      const moreInPres = !!(more && more.classList.contains('open'));
      const sxInPres = !!(sxDrw2 && sxDrw2.style.display !== 'none');
      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 180));

      return {
        sxOpenBefore, sxOpenAfter, ptsBefore, ptsAfter, bubbleFired,
        sxStyleInClean, suiteAfterOff, suiteBack,
        menuInPres, cardInPres, cardClsInPres, moreInPres, sxInPres,
      };
    });

    if (!report.spacexAndPresent.sxOpenBefore || report.spacexAndPresent.sxOpenAfter || report.spacexAndPresent.ptsAfter !== 3 || report.spacexAndPresent.bubbleFired) {
      findings.push(`F111a: SpaceX Escape leaked to dev plot (pts=${report.spacexAndPresent.ptsBefore}->${report.spacexAndPresent.ptsAfter}, open=${report.spacexAndPresent.sxOpenBefore}->${report.spacexAndPresent.sxOpenAfter}, bubble=${report.spacexAndPresent.bubbleFired})`);
    }
    if (report.spacexAndPresent.sxStyleInClean === 'block') {
      findings.push('F111b: SpaceX Alt+X opened drawer while body.yz-clean is active');
    }
    if (report.spacexAndPresent.suiteAfterOff || !report.spacexAndPresent.suiteBack) {
      findings.push(`F111c: SpaceX dispose/re-enable ESH27UnifiedSuite (afterOff=${report.spacexAndPresent.suiteAfterOff}, back=${report.spacexAndPresent.suiteBack})`);
    }
    if (report.spacexAndPresent.menuInPres || report.spacexAndPresent.cardInPres || report.spacexAndPresent.cardClsInPres || report.spacexAndPresent.moreInPres || report.spacexAndPresent.sxInPres) {
      findings.push(`F111d: 70-present.js enter() left panels open (menu=${report.spacexAndPresent.menuInPres}, card=${report.spacexAndPresent.cardInPres}, cardCls=${report.spacexAndPresent.cardClsInPres}, more=${report.spacexAndPresent.moreInPres}, sx=${report.spacexAndPresent.sxInPres})`);
    }

    // 1e. #w27tel bleed in body.yz-chess
    report.telChess = await page.evaluate(async () => {
      if (window.YZChess) await YZChess.sit();
      const t0 = performance.now();
      while (!document.body.classList.contains('yz-chess') && performance.now() - t0 < 4000) {
        await new Promise(r => setTimeout(r, 60));
      }
      await new Promise(r => setTimeout(r, 150));
      const el = document.getElementById('w27tel');
      return { exists: !!el, disp: el ? getComputedStyle(el).display : 'missing' };
    });
    await page.screenshot({ path: path.join(SHOTS, `dh19_chess_tel_${tag}.jpg`), type: 'jpeg', quality: 65 });
    await page.evaluate(() => { if (window.YZChess) YZChess.leave(); });
    await page.waitForTimeout(200);
    if (report.telChess.exists && report.telChess.disp !== 'none') {
      findings.push(`F111e: #w27tel telemetry badge bleeds over chess overlay (display=${report.telChess.disp})`);
    }

    // =========================================================================
    // 2. F112: 34-negev-desert-biome.js live activation in Be'er Sheva + dispose
    // =========================================================================
    report.negevBiome = await page.evaluate(async () => {
      const waitFrames = (n = 3) => new Promise(res => { let k = n; const step = () => (--k <= 0 ? res() : requestAnimationFrame(step)); requestAnimationFrame(step); });
      const W = YZW.world;
      const beforeActive = !!W._negevBiomeActive;
      const home = W.home || { E: 164758, N: 634181, yaw: 0 };
      const origBounds = W.data && W.data.W ? W.data.W.bounds : null;
      if (W.data && W.data.W) W.data.W.bounds = null;
      // Move player & camera to Be'er Sheva (ITM E=180000, N=572000 < 605000)
      YZW.placeAt(180000, 572000, 0, true);
      await waitFrames(3);
      const itmInNegev = W.coords && W.coords.toRealITM ? W.coords.toRealITM(W.camera.position.x, W.camera.position.z) : null;
      const inNegevActive = !!W._negevBiomeActive;
      const inNegevId = W.biome ? W.biome.active : null;
      const tempFinite = !!(W.biome && W.biome.state && Number.isFinite(W.biome.state.ambientTempC));
      // Restore player & camera back to Ashdod
      YZW.placeAt(home.E, home.N, home.yaw || 0, true);
      if (W.data && W.data.W) W.data.W.bounds = origBounds;
      await waitFrames(3);
      const backActive = !!W._negevBiomeActive;
      const backId = W.biome ? W.biome.active : null;

      await YZW.enable('negev-desert-biome', false);
      const refAfterOff = !!W.negevBiome;
      await YZW.enable('negev-desert-biome', true);
      const refBack = !!W.negevBiome;

      return { beforeActive, itmInNegev, inNegevActive, inNegevId, tempFinite, backActive, backId, refAfterOff, refBack };
    });
    if (!report.negevBiome.inNegevActive || report.negevBiome.inNegevId !== 'negev_desert_v1' || !report.negevBiome.tempFinite) {
      findings.push(`F112a: 34-negev-desert-biome never activated south of N=605000 (active=${report.negevBiome.inNegevActive}, id=${report.negevBiome.inNegevId}, tempFinite=${report.negevBiome.tempFinite})`);
    }
    if (report.negevBiome.backActive || (report.negevBiome.inNegevActive && report.negevBiome.backId !== 'coastal_ashdod')) {
      findings.push(`F112b: 34-negev-desert-biome did not restore coastal biome north of N=605000 (backActive=${report.negevBiome.backActive}, backId=${report.negevBiome.backId})`);
    }
    if (report.negevBiome.refAfterOff || !report.negevBiome.refBack) {
      findings.push(`F112c: 34-negev-desert-biome dispose left world.negevBiome stale (afterOff=${report.negevBiome.refAfterOff}, back=${report.negevBiome.refBack})`);
    }

    // =========================================================================
    // 3. F113: 62-beautyday.js + 63-livestreet.js dispose & re-enable lifecycle
    // =========================================================================
    report.beautyAndLive = await page.evaluate(async () => {
      const W = YZW.world;
      await YZW.enable('beautyday', false);
      const bdWorldOff = !!window.YZBeautyDay.world;
      const bdRootOff = !!window.YZBeautyDay.root;
      const bdHintOff = W.providers.buildingHints ? W.providers.buildingHints('w543568895', null, null) : null;
      const bdHintLeaks = !!(bdHintOff && String(bdHintOff.src || '').includes('beautyday'));
      await YZW.enable('beautyday', true);
      await new Promise(r => setTimeout(r, 120));
      const bdWorldBack = !!window.YZBeautyDay.world;

      await YZW.enable('livestreet', false);
      const lsWorldOff = !!window.YZLiveStreet.world;
      const lsApiOff = !!window.YZLiveStreet.api;
      const lsTryOff = !!window.YZLiveStreet.tryBuild;
      const lsCarsOff = !!window.YZLiveStreet.cars;
      // Rapid enable -> immediate disable -> re-enable to test timer/async race
      await YZW.enable('livestreet', true);
      await YZW.enable('livestreet', false);
      await new Promise(r => setTimeout(r, 80));
      const lsAfterRaceRoot = !!window.YZLiveStreet.root;
      await YZW.enable('livestreet', true);
      await new Promise(r => setTimeout(r, 120));
      const lsWorldBack = !!window.YZLiveStreet.world;

      return { bdWorldOff, bdRootOff, bdHintLeaks, bdWorldBack, lsWorldOff, lsApiOff, lsTryOff, lsCarsOff, lsAfterRaceRoot, lsWorldBack };
    });
    if (report.beautyAndLive.bdWorldOff || report.beautyAndLive.bdRootOff || report.beautyAndLive.bdHintLeaks || !report.beautyAndLive.bdWorldBack) {
      findings.push(`F113a: 62-beautyday.js dispose leaked state/hint (worldOff=${report.beautyAndLive.bdWorldOff}, rootOff=${report.beautyAndLive.bdRootOff}, hintLeaks=${report.beautyAndLive.bdHintLeaks}, back=${report.beautyAndLive.bdWorldBack})`);
    }
    if (report.beautyAndLive.lsWorldOff || report.beautyAndLive.lsApiOff || report.beautyAndLive.lsTryOff || report.beautyAndLive.lsCarsOff || report.beautyAndLive.lsAfterRaceRoot || !report.beautyAndLive.lsWorldBack) {
      findings.push(`F113b: 63-livestreet.js dispose leaked refs/race (worldOff=${report.beautyAndLive.lsWorldOff}, apiOff=${report.beautyAndLive.lsApiOff}, tryOff=${report.beautyAndLive.lsTryOff}, carsOff=${report.beautyAndLive.lsCarsOff}, raceRoot=${report.beautyAndLive.lsAfterRaceRoot}, back=${report.beautyAndLive.lsWorldBack})`);
    }

    // =========================================================================
    // 4. F114: 02-security-and-unhang + 05-mapi-dtm-v2 + 30-atmo-lite
    // =========================================================================
    report.secDtmAtmo = await page.evaluate(async () => {
      // 4a. 02-security-and-unhang-fixes
      const fakeLoad = { style: { opacity: '1', pointerEvents: 'auto', display: 'flex' } };
      const fakeDoc = { getElementById: id => (id === 'load' ? fakeLoad : null) };
      const wdNum = window.YZW_SecUnhang.installLoadingWatchdog(fakeDoc, 8000);
      wdNum.clearSplash('test');
      const clearedRealLoadId = fakeLoad.style.display === 'none';
      const acceptedNumTimeout = wdNum.timeoutMs === 8000;
      await YZW.enable('02-security-and-unhang-fixes', false);
      const sanitizedAfterOff = !!window.__yzwSanitizedParams;
      await YZW.enable('02-security-and-unhang-fixes', true);
      const sanitizedBack = !!window.__yzwSanitizedParams;

      // 4b. 05-mapi-itm-and-dem-bridge-v2 NaN guards
      const dtmNaN = window.YZW_MapiDtmV2.sampleAshdodBareEarthDtm(NaN, NaN);
      const shoreNaN = window.YZW_MapiDtmV2.getOsmShorelineEastItm(NaN);
      const dtmFinite = Number.isFinite(dtmNaN);
      const shoreFinite = Number.isFinite(shoreNaN);

      // 4c. 30-atmo-lite dispose + rebuild safety while disabled
      await YZW.enable('atmo-lite', false);
      const atmoPoolsOff = !!window.YZAtmoLite.pools;
      const atmoLampsOff = !!window.YZAtmoLite.lamps;
      const atmoStarsOff = !!window.YZAtmoLite.stars;
      const atmoLpOff = !!window.YZAtmoLite.lp;
      let rebuildErr = null;
      try { window.YZAtmoLite.rebuild(YZW.world); } catch (e) { rebuildErr = String(e.message || e); }
      await YZW.enable('atmo-lite', true);
      await new Promise(r => setTimeout(r, 120));
      const atmoPoolsBack = !!window.YZAtmoLite.pools;

      return {
        clearedRealLoadId, acceptedNumTimeout, sanitizedAfterOff, sanitizedBack,
        dtmFinite, shoreFinite,
        atmoPoolsOff, atmoLampsOff, atmoStarsOff, atmoLpOff, rebuildErr, atmoPoolsBack,
      };
    });
    if (!report.secDtmAtmo.clearedRealLoadId || !report.secDtmAtmo.acceptedNumTimeout || report.secDtmAtmo.sanitizedAfterOff || !report.secDtmAtmo.sanitizedBack) {
      findings.push(`F114a: 02-security-and-unhang-fixes bugs (clearedLoad=${report.secDtmAtmo.clearedRealLoadId}, numTimeout=${report.secDtmAtmo.acceptedNumTimeout}, sanitizedAfterOff=${report.secDtmAtmo.sanitizedAfterOff}, back=${report.secDtmAtmo.sanitizedBack})`);
    }
    if (!report.secDtmAtmo.dtmFinite || !report.secDtmAtmo.shoreFinite) {
      findings.push(`F114b: 05-mapi-itm-and-dem-bridge-v2 NaN propagation (dtmFinite=${report.secDtmAtmo.dtmFinite}, shoreFinite=${report.secDtmAtmo.shoreFinite})`);
    }
    if (report.secDtmAtmo.atmoPoolsOff || report.secDtmAtmo.atmoLampsOff || report.secDtmAtmo.atmoStarsOff || report.secDtmAtmo.atmoLpOff || report.secDtmAtmo.rebuildErr || !report.secDtmAtmo.atmoPoolsBack) {
      findings.push(`F114c: 30-atmo-lite dispose/rebuild bugs (poolsOff=${report.secDtmAtmo.atmoPoolsOff}, lampsOff=${report.secDtmAtmo.atmoLampsOff}, starsOff=${report.secDtmAtmo.atmoStarsOff}, lpOff=${report.secDtmAtmo.atmoLpOff}, rebuildErr=${report.secDtmAtmo.rebuildErr}, back=${report.secDtmAtmo.atmoPoolsBack})`);
    }

    const faults = await page.evaluate(() => (YZW.faults || []).map(f => `${f.id}:${f.where}:${f.msg}`));
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    report.findings = findings;
    if (faults.length) findings.push(`FAULTS: ${faults.join('; ')}`);
    if (consoleErrs.length) findings.push(`CONSOLE_ERRS: ${consoleErrs.join('; ')}`);

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R19_RESULTS.json'), JSON.stringify(report, null, 2), 'utf8');
    console.log(`=== DEEP HUNT R19 (${tag}) ===`);
    console.log(`FINDINGS: ${findings.length}`);
    console.log(JSON.stringify(report, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(tag === 'after' && findings.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
