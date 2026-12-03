// Deep interactive bug hunt Round 18 (lane l029 — continuous base packet 029)
// Targets untouched adapters r1-r17 did not cover:
// 1. 65-multiplayer.js + 66-wanted.js (F107):
//    - #yzMp / #yzMpP / #yzWanted bleed over chess table (body.yz-chess)
//    - Escape on open #yzMpP leaks through bubble phase to 40-dev.js plot drawing
//    - Clicking #yzMp to open #yzMpP does not close open #card or #npcDlg
//    - 66-wanted.js core.tick(w, NaN / -5) corrupts w.t / w.since
// 2. 01-version-hud.js + host.css (F108):
//    - #yzw-version-badge / #yzw-version-panel bleed over chess table (body.yz-chess)
//    - Escape on open #yzw-version-panel leaks through bubble phase to 40-dev.js plot drawing
//    - Opening #yzw-version-panel does not close open #card or #npcDlg
//    - studio-version-hud dispose() leaves stale window.YZW_VersionHUD
// 3. 64-map.js + 68-map-layers.js (F109):
//    - Escape inside 2D map when search (#yzMap .yzS) or card (#yzMap .yzP) is open closes entire 2D map instead of sub-panel, and leaks through to 40-dev.js plot drawing
//    - Disabling dev plugin while 2D map is open causes renderDraw/tapDraw/setPts null-dev crash
// 4. 58-npc.js + 60-missions-and-avatar-style.js (F110):
//    - 58-npc.js canTap() does not block canvas taps while body.yz-chess or #yzMore/#menu/#yzSheet/#yzw-version-panel is open
//    - 60-missions-and-avatar-style.js beacons InstancedMesh has frustumCulled=true (culls remote M02-M10 beacons), null telemetry/params crash, and dispose() leaves stale window.ESH27_MissionB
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

    // Launch with ?mp=r18test so multiplayer chip/panel is active alongside wanted, version-hud, map-layers, npc, missions
    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&t=12:30&mp=r18test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const ps = YZW.plugins();
      const need = ['studio-version-hud', 'dev', 'map', 'map-layers', 'multiplayer', 'wanted', 'npc', 'missions-and-avatar-style', 'lab-chess-station'];
      return need.every(id => { const p = ps.find(x => x.id === id); return p && (p.state === 'on' || p.state === 'error'); });
    }, null, { timeout: 25000 });
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. Chess overlay bleed: #yzMp, #yzMpP, #yzWanted, #yzw-version-badge
    // =========================================================================
    report.chessBleed = await page.evaluate(async () => {
      if (window.YZWanted && YZWanted.add) YZWanted.add(120, 'test');
      await new Promise(r => setTimeout(r, 80));
      if (window.YZChess) await YZChess.sit();
      const t0 = performance.now();
      while (!document.body.classList.contains('yz-chess') && performance.now() - t0 < 4000) {
        await new Promise(r => setTimeout(r, 60));
      }
      await new Promise(r => setTimeout(r, 150));
      const disp = id => { const el = document.getElementById(id); return el ? getComputedStyle(el).display : 'missing'; };
      const res = {
        wanted: disp('yzWanted'),
        mp: disp('yzMp'),
        verBadge: disp('yzw-version-badge'),
      };
      return res;
    });
    await page.screenshot({ path: path.join(SHOTS, `dh18_chess_bleed_${tag}.jpg`), type: 'jpeg', quality: 65 });
    await page.evaluate(() => { if (window.YZChess) YZChess.leave(); });
    await page.waitForTimeout(150);

    if (report.chessBleed.wanted !== 'none') findings.push('R18-A1: #yzWanted bleeds over chess table (display=' + report.chessBleed.wanted + ')');
    if (report.chessBleed.mp !== 'none') findings.push('R18-A2: #yzMp bleeds over chess table (display=' + report.chessBleed.mp + ')');
    if (report.chessBleed.verBadge !== 'none') findings.push('R18-B1: #yzw-version-badge bleeds over chess table (display=' + report.chessBleed.verBadge + ')');

    // =========================================================================
    // 2. Escape capture leak on #yzMpP and #yzw-version-panel in dev draw mode
    // =========================================================================
    report.escLeaks = await page.evaluate(async () => {
      YZW.setMode('dev', true);
      await new Promise(r => setTimeout(r, 200));
      const setupPlot = async () => {
        YZDev.startDraw();
        YZDev.addPoint(0, 0);
        YZDev.addPoint(40, 0);
        YZDev.addPoint(20, 40);
        await new Promise(r => setTimeout(r, 60));
      };

      // Test A: #yzMpP Escape capture + plot preservation
      await setupPlot();
      const mpPtsBefore = YZDev.D.pts.length;
      const mpBtn = document.getElementById('yzMp');
      if (mpBtn) mpBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const mpOpenBefore = !document.getElementById('yzMpP').hidden;
      // Add a probe listener in capture phase AFTER multiplayer or check immediate propagation on a capture listener?
      // Better: check e._yzHandled AND whether a capture-phase Escape listener on window (registered before multiplayer — i.e., 40-dev.js is order 40 < 65!) fires!
      // Wait: 40-dev.js checks vis('yzMpP') via !$('yzMpP').hidden, so we also test whether a second listener on window gets stopped and whether e._yzHandled is set during capture!
      let mpCapSeenHandled = false;
      const mpProbe = e => { if (e.code === 'Escape') mpCapSeenHandled = !!e._yzHandled; };
      window.addEventListener('keydown', mpProbe, false);
      const ev1 = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true });
      document.body.dispatchEvent(ev1);
      window.removeEventListener('keydown', mpProbe, false);
      await new Promise(r => setTimeout(r, 80));
      const mpOpenAfter = !document.getElementById('yzMpP').hidden;
      const mpPtsAfter = YZDev.D.pts.length;

      // Test B: #yzw-version-panel Escape capture + plot preservation
      await setupPlot();
      const verPtsBefore = YZDev.D.pts.length;
      const verBtn = document.getElementById('yzw-version-badge');
      if (verBtn) verBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const verOpenBefore = getComputedStyle(document.getElementById('yzw-version-panel')).display !== 'none';
      // Check if bubble listener sees the event (if capture + stopImmediatePropagation works, bubble listener won't even run!)
      let verBubbleFired = false;
      const verProbe = e => { if (e.code === 'Escape') verBubbleFired = true; };
      window.addEventListener('keydown', verProbe, false);
      const ev2 = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true });
      document.body.dispatchEvent(ev2);
      window.removeEventListener('keydown', verProbe, false);
      await new Promise(r => setTimeout(r, 80));
      const verOpenAfter = getComputedStyle(document.getElementById('yzw-version-panel')).display !== 'none';
      const verPtsAfter = YZDev.D.pts.length;

      // Also check whether mpBubbleFired when mpP is open
      await setupPlot();
      if (mpBtn) mpBtn.click();
      await new Promise(r => setTimeout(r, 60));
      let mpBubbleFired = false;
      const mpProbe2 = e => { if (e.code === 'Escape') mpBubbleFired = true; };
      window.addEventListener('keydown', mpProbe2, false);
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      window.removeEventListener('keydown', mpProbe2, false);
      await new Promise(r => setTimeout(r, 60));

      YZDev.D.draw = false; YZDev.D.pts = [];
      YZW.setMode('walk', true);
      await new Promise(r => setTimeout(r, 150));
      return {
        mpOpenBefore, mpOpenAfter, mpPtsBefore, mpPtsAfter, mpBubbleFired,
        verOpenBefore, verOpenAfter, verPtsBefore, verPtsAfter, verBubbleFired,
      };
    });
    if (report.escLeaks.mpOpenAfter || report.escLeaks.mpBubbleFired) {
      findings.push('R18-A3: #yzMpP Escape did not stop propagation in capture phase (' + JSON.stringify(report.escLeaks) + ')');
    }
    if (report.escLeaks.verOpenAfter || report.escLeaks.verBubbleFired) {
      findings.push('R18-B2: #yzw-version-panel Escape did not stop propagation in capture phase (' + JSON.stringify(report.escLeaks) + ')');
    }

    // =========================================================================
    // 3. Panel exclusivity: opening #yzMpP or #yzw-version-panel closes #card & #npcDlg
    // =========================================================================
    report.panelExcl = await page.evaluate(async () => {
      const openCardAndNpc = () => {
        const G = YZW.world.G27, W = YZW.world.data.W, p = YZW.world.player.pos;
        const near = W.near ? W.near(p.x, p.z, 300) : [];
        if (near.length && G.showCard) G.showCard(near[0]);
        if (window.G27NPC && G27NPC.named) {
          const k = Object.keys(G27NPC.named)[0];
          if (k) { G27NPC.named[k].present = true; G27NPC.talk(k); }
        }
      };
      const isVis = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };

      // A. Open #card & #npcDlg, then open #yzMpP
      openCardAndNpc();
      await new Promise(r => setTimeout(r, 80));
      document.getElementById('yzMp').click();
      await new Promise(r => setTimeout(r, 80));
      const afterMp = { cardVis: isVis('card'), npcVis: isVis('npcDlg'), cardCls: document.body.classList.contains('yz-card-open') };
      if (window.YZMP && YZMP.close) YZMP.close();

      // B. Open #card & #npcDlg, then open #yzw-version-panel
      openCardAndNpc();
      await new Promise(r => setTimeout(r, 80));
      document.getElementById('yzw-version-badge').click();
      await new Promise(r => setTimeout(r, 80));
      const afterVer = { cardVis: isVis('card'), npcVis: isVis('npcDlg'), cardCls: document.body.classList.contains('yz-card-open') };
      if (window.YZW_VersionHUD && YZW_VersionHUD.closePanel) YZW_VersionHUD.closePanel();

      // Clean up
      const c = document.getElementById('card'); if (c) c.style.display = 'none';
      document.body.classList.remove('yz-card-open');
      if (window.G27NPC && G27NPC.ui) G27NPC.ui.close();
      return { afterMp, afterVer };
    });
    if (report.panelExcl.afterMp.cardVis || report.panelExcl.afterMp.npcVis || report.panelExcl.afterMp.cardCls) {
      findings.push('R18-A4: opening #yzMpP left #card or #npcDlg open (' + JSON.stringify(report.panelExcl.afterMp) + ')');
    }
    if (report.panelExcl.afterVer.cardVis || report.panelExcl.afterVer.npcVis || report.panelExcl.afterVer.cardCls) {
      findings.push('R18-B3: opening #yzw-version-panel left #card or #npcDlg open (' + JSON.stringify(report.panelExcl.afterVer) + ')');
    }

    // =========================================================================
    // 4. 64-map.js + 68-map-layers.js: Escape closes search/card first, then map (capture phase)
    // =========================================================================
    report.mapEsc = await page.evaluate(async () => {
      YZMap.openMap();
      await new Promise(r => setTimeout(r, 150));
      // Open search box, blur input so focus is on body (not input)
      const srchBtn = document.querySelector('#yzMap .yzT [data-t="srch"]');
      if (srchBtn) srchBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const inp = document.querySelector('#yzMap .yzS input');
      if (inp) inp.blur();
      const srchOpenBefore = getComputedStyle(document.querySelector('#yzMap .yzS')).display !== 'none';

      // Press Escape on document.body: should close search, KEEP map open!
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 80));
      const srchOpenAfter1 = getComputedStyle(document.querySelector('#yzMap .yzS')).display !== 'none';
      const mapOpenAfter1 = YZMap.open;

      // Open mine list card, press Escape: should close card, KEEP map open!
      if (!YZMap.open) YZMap.openMap();
      await new Promise(r => setTimeout(r, 60));
      const mineBtn = document.querySelector('#yzMap .yzT [data-t="mine"]');
      if (mineBtn) mineBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const cardOpenBefore = YZMapLayers.S.panel === 'card';
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 80));
      const cardOpenAfter2 = YZMapLayers.S.panel === 'card';
      const mapOpenAfter2 = YZMap.open;

      // Press Escape again with no sub-panel: should close map in capture phase (bubble probe shouldn't fire)
      let mapBubbleFired = false;
      const mapProbe = e => { if (e.code === 'Escape') mapBubbleFired = true; };
      window.addEventListener('keydown', mapProbe, false);
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      window.removeEventListener('keydown', mapProbe, false);
      await new Promise(r => setTimeout(r, 80));
      const mapOpenAfter3 = YZMap.open;
      return { srchOpenBefore, srchOpenAfter1, mapOpenAfter1, cardOpenBefore, cardOpenAfter2, mapOpenAfter2, mapOpenAfter3, mapBubbleFired };
    });
    if (report.mapEsc.srchOpenAfter1 || !report.mapEsc.mapOpenAfter1) {
      findings.push('R18-C1: Escape in 2D map with unfocused search closed entire map instead of search (' + JSON.stringify(report.mapEsc) + ')');
    }
    if (report.mapEsc.cardOpenAfter2 || !report.mapEsc.mapOpenAfter2) {
      findings.push('R18-C2: Escape in 2D map with open card closed entire map instead of card (' + JSON.stringify(report.mapEsc) + ')');
    }
    if (report.mapEsc.mapOpenAfter3 || report.mapEsc.mapBubbleFired) {
      findings.push('R18-C3: Escape closing 2D map did not stop propagation in capture phase (' + JSON.stringify(report.mapEsc) + ')');
    }

    // =========================================================================
    // 5. 58-npc.js canTap() blocked while #yzMore or chess is open
    // =========================================================================
    report.npcTapGuard = await page.evaluate(async () => {
      let tapCalls = 0;
      const origTap = G27NPC.tap.bind(G27NPC);
      G27NPC.tap = (...a) => { tapCalls++; return origTap(...a); };
      const cv = YZW.world.renderer.domElement;
      const fireTap = () => {
        cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: 180, clientY: 400, pointerId: 7, bubbles: true }));
        cv.dispatchEvent(new PointerEvent('pointerup', { clientX: 180, clientY: 400, pointerId: 7, bubbles: true }));
      };
      // Open #yzMore, tap canvas behind it -> G27NPC.tap must NOT be invoked
      const more = document.getElementById('yzMore');
      if (more) more.classList.add('open');
      fireTap();
      const callsWithMore = tapCalls;
      if (more) more.classList.remove('open');

      // Open chess (body.yz-chess), tap canvas -> G27NPC.tap must NOT be invoked
      document.body.classList.add('yz-chess');
      fireTap();
      const callsWithChess = tapCalls;
      document.body.classList.remove('yz-chess');

      G27NPC.tap = origTap;
      return { callsWithMore, callsWithChess };
    });
    if (report.npcTapGuard.callsWithMore > 0 || report.npcTapGuard.callsWithChess > 0) {
      findings.push('R18-D1: 58-npc.js canTap() allowed canvas tap while #yzMore or chess was open (' + JSON.stringify(report.npcTapGuard) + ')');
    }

    // =========================================================================
    // 6. 60-missions-and-avatar-style.js beacons frustumCulled + null safety + dispose()
    //    + 01-version-hud.js dispose() + 66-wanted.js NaN dt guard
    // =========================================================================
    report.missionsAndLifecycles = await page.evaluate(async () => {
      // Check beacons InstancedMesh frustumCulled
      const hub = YZW.world.scene.getObjectByName('esh27-mission-b-hub');
      let beaconFrustumCulled = null;
      if (hub) {
        hub.traverse(n => { if (n.isInstancedMesh) beaconFrustumCulled = n.frustumCulled; });
      }
      // Null safety on MissionB helpers
      let evalNullErr = null, estNullErr = null;
      try { ESH27_MissionB.evaluateMissionStep('M01', null); } catch (e) { evalNullErr = e.message; }
      try { ESH27_MissionB.estimateHeightFromReference(null); } catch (e) { estNullErr = e.message; }

      // 66-wanted.js NaN/negative dt safety
      const wTest = YZWanted.core.create();
      YZWanted.core.add(wTest, 120, 't');
      YZWanted.core.tick(wTest, NaN, false);
      YZWanted.core.tick(wTest, -5, false);
      const wantedFinite = Number.isFinite(wTest.t) && Number.isFinite(wTest.since) && Number.isFinite(wTest.heat);

      // Disable missions-and-avatar-style & studio-version-hud -> verify globals cleared, then re-enable
      YZW.enable('missions-and-avatar-style', false);
      YZW.enable('studio-version-hud', false);
      await new Promise(r => setTimeout(r, 120));
      const missionApiAfterOff = !!window.ESH27_MissionB;
      const verApiAfterOff = !!window.YZW_VersionHUD;

      YZW.enable('missions-and-avatar-style', true);
      YZW.enable('studio-version-hud', true);
      await new Promise(r => setTimeout(r, 300));
      const missionApiBack = !!window.ESH27_MissionB;
      const verApiBack = !!window.YZW_VersionHUD;

      return { beaconFrustumCulled, evalNullErr, estNullErr, wantedFinite, missionApiAfterOff, verApiAfterOff, missionApiBack, verApiBack };
    });
    if (report.missionsAndLifecycles.beaconFrustumCulled !== false) {
      findings.push('R18-D2: missions beacons InstancedMesh has frustumCulled=' + report.missionsAndLifecycles.beaconFrustumCulled + ' (culls M02-M10)');
    }
    if (report.missionsAndLifecycles.evalNullErr || report.missionsAndLifecycles.estNullErr) {
      findings.push('R18-D3: missions helpers crash on null input (' + JSON.stringify(report.missionsAndLifecycles) + ')');
    }
    if (!report.missionsAndLifecycles.wantedFinite) {
      findings.push('R18-A5: 66-wanted.js core.tick() poisoned by NaN/negative dt');
    }
    if (report.missionsAndLifecycles.missionApiAfterOff) {
      findings.push('R18-D4: missions-and-avatar-style dispose() left stale window.ESH27_MissionB');
    }
    if (report.missionsAndLifecycles.verApiAfterOff) {
      findings.push('R18-B4: studio-version-hud dispose() left stale window.YZW_VersionHUD');
    }

    report.faults = await page.evaluate(() => YZW.faults.slice());
    report.consoleErrs = consoleErrs;
    if (report.faults.length) findings.push('faults: ' + JSON.stringify(report.faults));
    if (consoleErrs.length) findings.push('console errors: ' + JSON.stringify(consoleErrs));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R18_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log('=== DEEP HUNT R18 (' + tag + ') ===');
  console.log('FINDINGS:', findings.length);
  for (const f of findings) console.log(' -', f);
  console.log(JSON.stringify(report, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
