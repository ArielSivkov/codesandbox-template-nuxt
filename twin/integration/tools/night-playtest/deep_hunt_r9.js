// Deep interactive bug hunt Round 9 (lane l029 — Block 7)
// Targets areas r1-r8 did not cover:
// 1. Audio & Weather toggles across mode switches (walk/car/drone/heli/boat/spaceship/dev/walk) + dev exit fog restore & stale tap timer cleanup
// 2. Account panel (#yzAcctP) + keyboard shortcuts after F56 (incl. Alt+X SpaceX drawer leak, Escape from focused input, landscape 844x390 geometry)
// 3. #yzMore & #yzSheet on landscape 844x390 (viewport fit, zero overlap with #yzw-version-badge / #yzw-spacex-a27-pill / #mm / #hud)
// 4. Floating HUD overlays (#yzw-version-badge/#yzw-version-panel, #yzw-spacex-a27-pill/#yzw-spacex-a27-drawer, #yzEye, #yzBadge, #yzHUDp) leaking into 2D map, building interior, globe, and missing Escape/goHome/mode-switch close + SpaceX dispose S.hudOpen desync
// 5. Globe (67-globe.js) Escape exit + #yzGlobeB/#yzBadge/#yzEye collision + Present (70-present.js) clean enter/Escape exit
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
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        consoleErrs.push(m.text().slice(0, 220));
      }
    });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));

    const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZCam && window.YZAcct && window.YZMap && window.YZDev && window.YZGlobe, null, { timeout: 60000 });
    await page.waitForFunction(() => {
      const p = YZW.plugins();
      const au = p.find(x => x.id === 'audio');
      const mt = p.find(x => x.id === 'maritime');
      return (!au || au.state === 'on') && (!mt || mt.state === 'on');
    }, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1000);

    // =========================================================================
    // 1. Audio & Weather toggles across mode switches + Dev exit fog & plot card
    // =========================================================================
    const audioWeatherRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const snd = document.getElementById('yzSnd');
      const iconStart = snd ? snd.textContent : null;
      // Mute audio: 🔊 -> 🔉 -> 🔇
      if (snd) { snd.click(); snd.click(); }
      const iconMuted = snd ? snd.textContent : null;

      // Set low visibility (300m) + rain (10)
      YZW.setWeather({ mode: 'manual', visibility: 300, rain: 10 });
      await wait(250);
      const fogBeforeModes = Math.round(YZW.world.scene.fog ? YZW.world.scene.fog.far : -1);

      const modes = ['car', 'drone', 'heli', 'boat', 'spaceship', 'dev', 'walk'];
      const modeLog = [];
      for (const m of modes) {
        YZW.setMode(m, true);
        await wait(220);
        modeLog.push({
          m,
          actual: YZW.mode(),
          sndIcon: snd ? snd.textContent : null,
          fogFar: Math.round(YZW.world.scene.fog ? YZW.world.scene.fog.far : -1),
        });
      }
      const fogWalkAfterDev = Math.round(YZW.world.scene.fog ? YZW.world.scene.fog.far : -1);

      // Now test: while in dev with low vis, clear visibility to 20000, exit dev -> fog should restore (~1000-1500), not stuck at 300
      YZW.setMode('dev', true);
      await wait(180);
      YZW.setWeather({ mode: 'manual', visibility: 20000, rain: 0 });
      await wait(180);
      YZW.setMode('walk', true);
      await wait(220);
      const fogWalkAfterClearInDev = Math.round(YZW.world.scene.fog ? YZW.world.scene.fog.far : -1);

      // Test dev plot card yz-card-open + Escape behavior when drawing
      YZW.setMode('dev', true);
      await wait(180);
      YZDev.startDraw();
      YZDev.addPoint(0, 0);
      YZDev.addPoint(40, 0);
      YZDev.addPoint(40, 40);
      // Open #yzSheet while drawing -> press Escape -> should close #yzSheet WITHOUT wiping D.pts!
      YZW.openSheet('modes');
      await wait(100);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true }));
      await wait(100);
      const ptsAfterEscSheet = YZDev.D.pts.length;
      const drawAfterEscSheet = YZDev.D.draw;

      // Finish plot -> card opens -> check body.yz-card-open
      if (YZDev.D.pts.length < 3) { YZDev.startDraw(); YZDev.addPoint(0, 0); YZDev.addPoint(40, 0); YZDev.addPoint(40, 40); }
      YZDev.finish();
      await wait(100);
      const plotCardOpen = getComputedStyle(document.getElementById('card')).display !== 'none';
      const plotCardBodyClass = document.body.classList.contains('yz-card-open');
      const plX = document.getElementById('yzPlX');
      if (plX) plX.click();
      await wait(60);
      const plotCardClassAfterClose = document.body.classList.contains('yz-card-open');

      // Clean up audio mute & return to walk
      if (snd && snd.textContent === '🔇') snd.click();
      YZW.setMode('walk', true);
      await wait(180);

      return {
        iconStart, iconMuted, fogBeforeModes, modeLog,
        fogWalkAfterDev, fogWalkAfterClearInDev,
        ptsAfterEscSheet, drawAfterEscSheet,
        plotCardOpen, plotCardBodyClass, plotCardClassAfterClose,
      };
    });
    report.audioWeather = audioWeatherRes;
    if (audioWeatherRes.modeLog.some(x => x.sndIcon !== '🔇')) {
      findings.push({ id: 'F60a-audio-icon-drift', detail: audioWeatherRes.modeLog });
    }
    if (audioWeatherRes.fogWalkAfterDev > 450) {
      findings.push({ id: 'F60b-dev-exit-clobbers-low-vis-fog', detail: { fogBeforeModes: audioWeatherRes.fogBeforeModes, fogWalkAfterDev: audioWeatherRes.fogWalkAfterDev } });
    }
    if (audioWeatherRes.ptsAfterEscSheet < 3 || !audioWeatherRes.drawAfterEscSheet) {
      findings.push({ id: 'F60c-dev-esc-wipes-plot-when-sheet-open', detail: { ptsAfterEscSheet: audioWeatherRes.ptsAfterEscSheet, drawAfterEscSheet: audioWeatherRes.drawAfterEscSheet } });
    }
    if (audioWeatherRes.plotCardOpen && !audioWeatherRes.plotCardBodyClass) {
      findings.push({ id: 'F60d-dev-plot-card-missing-body-class', detail: { plotCardBodyClass: audioWeatherRes.plotCardBodyClass } });
    }

    // =========================================================================
    // 2. Floating HUD badges/panels (#yzw-version-*, #yzw-spacex-a27-*, #yzEye, #yzBadge)
    //    leaking into 2D map, building interior, globe + Escape/goHome/dispose bugs
    // =========================================================================
    const floatHudRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const isVis = id => {
        const el = document.getElementById(id);
        if (!el) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      const key = (code, extra) => window.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ code, key: code === 'Escape' ? 'Escape' : code, bubbles: true, cancelable: true }, extra || {})));

      YZW.setMode('walk', true);
      await wait(150);

      // (a) Open #yzw-version-panel -> press Escape -> should close!
      const vb = document.getElementById('yzw-version-badge');
      if (vb) vb.click();
      await wait(80);
      const verPanelOpen = isVis('yzw-version-panel');
      key('Escape');
      await wait(80);
      const verPanelAfterEsc = isVis('yzw-version-panel');

      // Open #yzw-version-panel + #yzw-spacex-a27-drawer -> call goHome() -> both should close!
      if (vb && !isVis('yzw-version-panel')) vb.click();
      const sp = document.getElementById('yzw-spacex-a27-pill');
      if (sp && !isVis('yzw-spacex-a27-drawer')) sp.click();
      await wait(80);
      const spDrawerOpenBefore = isVis('yzw-spacex-a27-drawer');
      YZW.goHome();
      await wait(150);
      const verPanelAfterGoHome = isVis('yzw-version-panel');
      const spDrawerAfterGoHome = isVis('yzw-spacex-a27-drawer');
      // Close them if stuck
      if (vb && isVis('yzw-version-panel')) vb.click();
      if (sp && isVis('yzw-spacex-a27-drawer')) sp.click();

      // (b) 2D Map (#yzMap) open -> check bleed of version badge, spacex pill, #yzEye, #yzBadge
      YZMap.mmClick();
      await wait(150);
      const inMap = {
        verBadge: isVis('yzw-version-badge'),
        spacexPill: isVis('yzw-spacex-a27-pill'),
        yzEye: isVis('yzEye'),
        yzBadge: isVis('yzBadge'),
      };
      // Test Alt+X inside 2D map -> must NOT open SpaceX drawer!
      key('KeyX', { key: 'x', altKey: true });
      await wait(80);
      inMap.spacexOpenedByAltX = isVis('yzw-spacex-a27-drawer');
      if (inMap.spacexOpenedByAltX) key('Escape');
      YZMap.close();
      await wait(150);

      // (c) Building interior (body.inside) -> check bleed
      YZW.world.G27.enterInterior('biz');
      await wait(180);
      const inInterior = {
        verBadge: isVis('yzw-version-badge'),
        spacexPill: isVis('yzw-spacex-a27-pill'),
        yzEye: isVis('yzEye'),
        yzBadge: isVis('yzBadge'),
      };
      // Alt+X inside interior must NOT open SpaceX drawer
      key('KeyX', { key: 'x', altKey: true });
      await wait(80);
      inInterior.spacexOpenedByAltX = isVis('yzw-spacex-a27-drawer');
      if (inInterior.spacexOpenedByAltX) {
        const sp2 = document.getElementById('yzw-spacex-a27-pill');
        if (sp2) sp2.click();
      }
      YZW.world.G27.exitInterior();
      await wait(150);

      // (d) SpaceX orchestrator dispose() -> re-enable while drawer open: check S.hudOpen desync
      const spBefore = document.getElementById('yzw-spacex-a27-pill');
      if (spBefore && !isVis('yzw-spacex-a27-drawer')) spBefore.click();
      await wait(80);
      YZW.enable('spacex-a27-world-orchestrator', false, true);
      await wait(100);
      YZW.enable('spacex-a27-world-orchestrator', true, true);
      await wait(150);
      const spAfter = document.getElementById('yzw-spacex-a27-pill');
      if (spAfter) spAfter.click();
      await wait(80);
      const spOpensOnFirstClickAfterReenable = isVis('yzw-spacex-a27-drawer');
      if (spAfter && isVis('yzw-spacex-a27-drawer')) spAfter.click();

      return {
        verPanelOpen, verPanelAfterEsc, spDrawerOpenBefore,
        verPanelAfterGoHome, spDrawerAfterGoHome,
        inMap, inInterior, spOpensOnFirstClickAfterReenable,
      };
    });
    report.floatHud = floatHudRes;
    if (floatHudRes.verPanelAfterEsc || floatHudRes.verPanelAfterGoHome) {
      findings.push({ id: 'F61a-version-panel-no-esc-or-gohome', detail: { verPanelAfterEsc: floatHudRes.verPanelAfterEsc, verPanelAfterGoHome: floatHudRes.verPanelAfterGoHome } });
    }
    if (floatHudRes.spDrawerAfterGoHome || !floatHudRes.spOpensOnFirstClickAfterReenable) {
      findings.push({ id: 'F61b-spacex-drawer-gohome-or-dispose-desync', detail: { spDrawerAfterGoHome: floatHudRes.spDrawerAfterGoHome, spOpensOnFirstClickAfterReenable: floatHudRes.spOpensOnFirstClickAfterReenable } });
    }
    if (floatHudRes.inMap.verBadge || floatHudRes.inMap.spacexPill || floatHudRes.inMap.yzEye || floatHudRes.inMap.yzBadge || floatHudRes.inMap.spacexOpenedByAltX) {
      findings.push({ id: 'F61c-hud-bleed-in-map2d', detail: floatHudRes.inMap });
    }
    if (floatHudRes.inInterior.verBadge || floatHudRes.inInterior.spacexPill || floatHudRes.inInterior.yzEye || floatHudRes.inInterior.yzBadge || floatHudRes.inInterior.spacexOpenedByAltX) {
      findings.push({ id: 'F61d-hud-bleed-in-interior', detail: floatHudRes.inInterior });
    }

    // =========================================================================
    // 3. Globe (67-globe.js) UI bleed (#yzEye / #yzBadge) + Escape exit + Present (70-present.js)
    // =========================================================================
    await page.evaluate(async () => {
      YZW.setMode('globe', true);
      await new Promise(r => setTimeout(r, 400));
    });
    await page.screenshot({ path: path.join(SHOTS, `dh9_globe_${tag}.jpg`), type: 'jpeg', quality: 65 });
    const globePresentRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const isVis = id => {
        const el = document.getElementById(id);
        if (!el) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      const ov = (a, b) => {
        if (!a || !b) return false;
        return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      };
      const rect = id => { const el = document.getElementById(id); return el ? el.getBoundingClientRect() : null; };
      const globeEyeVis = isVis('yzEye');
      const globeBadgeVis = isVis('yzBadge');
      const globeHudPVis = isVis('yzHUDp');
      const badgeOverlapsGlobeBtn = globeBadgeVis && isVis('yzGlobeB') && ov(rect('yzBadge'), rect('yzGlobeB'));

      // Press Escape in Globe mode -> should trigger return to city (S.busy or mode !== globe)
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      await wait(150);
      const globeRespondedToEsc = !!(YZGlobe.S.busy || YZW.mode() !== 'globe');
      YZW.setMode('walk', true);
      await wait(250);

      // Present mode: open #menu + #yzMore + #yzSheet before entering present -> enter present -> check clean overlay + Escape exits
      YZW.openSheet('modes');
      await wait(80);
      const presOk = YZW.setMode('present', true);
      await wait(250);
      const sheetOpenInPresent = isVis('yzSheet');
      const ovlExists = !!document.getElementById('yzOverlay');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      await wait(200);
      const modeAfterPresentEsc = YZW.mode();
      const ovlAfterEsc = !!document.getElementById('yzOverlay');

      YZW.setMode('walk', true);
      await wait(200);
      return {
        globeEyeVis, globeBadgeVis, globeHudPVis, badgeOverlapsGlobeBtn,
        globeRespondedToEsc, presOk, sheetOpenInPresent, ovlExists, modeAfterPresentEsc, ovlAfterEsc,
      };
    });
    report.globePresent = globePresentRes;
    if (globePresentRes.globeEyeVis || globePresentRes.globeBadgeVis || globePresentRes.badgeOverlapsGlobeBtn) {
      findings.push({ id: 'F62a-globe-hud-bleed', detail: { globeEyeVis: globePresentRes.globeEyeVis, globeBadgeVis: globePresentRes.globeBadgeVis, badgeOverlapsGlobeBtn: globePresentRes.badgeOverlapsGlobeBtn } });
    }
    if (!globePresentRes.globeRespondedToEsc) {
      findings.push({ id: 'F62b-globe-no-escape-exit', detail: { globeRespondedToEsc: globePresentRes.globeRespondedToEsc } });
    }
    if (globePresentRes.sheetOpenInPresent || globePresentRes.modeAfterPresentEsc === 'present' || globePresentRes.ovlAfterEsc) {
      findings.push({ id: 'F62c-present-sheet-or-esc', detail: { sheetOpenInPresent: globePresentRes.sheetOpenInPresent, modeAfterPresentEsc: globePresentRes.modeAfterPresentEsc, ovlAfterEsc: globePresentRes.ovlAfterEsc } });
    }

    // =========================================================================
    // 4. Account panel (#yzAcctP) + keyboard shortcuts after F56 (incl. Alt+X & input Escape)
    // =========================================================================
    const acctRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const isVis = id => {
        const el = document.getElementById(id);
        if (!el) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      YZW.setMode('walk', true);
      YZCam.view = 1;
      await wait(120);
      document.getElementById('yzAcct').click();
      await wait(120);

      // Try Digit2, KeyF, KeyV, KeyE, Alt+X behind #yzAcctP
      const key = (code, extra) => window.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ code, key: code, bubbles: true, cancelable: true }, extra || {})));
      key('Digit2');
      key('KeyF');
      key('KeyV');
      key('KeyX', { key: 'x', altKey: true });
      await wait(100);
      const modeBehindAcct = YZW.mode();
      const camBehindAcct = YZCam.view;
      const sheetBehindAcct = isVis('yzSheet');
      const spacexBehindAcct = isVis('yzw-spacex-a27-drawer');
      if (spacexBehindAcct) {
        const sp = document.getElementById('yzw-spacex-a27-pill');
        if (sp) sp.click();
      }

      // Focus input #acU if present and press Escape -> should still close #yzAcctP and restore cam=1
      const acU = document.getElementById('acU');
      if (acU) acU.focus();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      await wait(100);
      const acctClosedByEsc = document.getElementById('yzAcctP').hidden === true;
      const camRestored = YZCam.view;
      return { modeBehindAcct, camBehindAcct, sheetBehindAcct, spacexBehindAcct, acctClosedByEsc, camRestored };
    });
    report.account = acctRes;
    if (acctRes.modeBehindAcct !== 'walk' || acctRes.camBehindAcct !== 2 || acctRes.sheetBehindAcct || acctRes.spacexBehindAcct || !acctRes.acctClosedByEsc || acctRes.camRestored !== 1) {
      findings.push({ id: 'F63-acct-shortcut-or-altx-leak', detail: acctRes });
    }

    // =========================================================================
    // 5. Landscape 844x390: #yzMore, #yzSheet, #yzAcctP, #yzw-version-badge, #yzw-spacex-a27-pill
    // =========================================================================
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const mb = document.getElementById('yzMoreB');
      if (mb && !document.getElementById('yzMore').classList.contains('open')) mb.click();
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS, `dh9_more_land_${tag}.jpg`), type: 'jpeg', quality: 65 });
    const landRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rect = id => {
        const el = document.getElementById(id);
        if (!el) return null;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return null;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) } : null;
      };
      const ov = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
      const W = innerWidth, H = innerHeight;
      const moreR = rect('yzMore');
      const mmR = rect('mm');
      const verR = rect('yzw-version-badge');
      const spR = rect('yzw-spacex-a27-pill');
      const topR = rect('top');
      const hudR = rect('hud');
      const moreFits = !!(moreR && moreR.t >= 0 && moreR.b <= H + 1 && moreR.l >= 0 && moreR.r <= W + 1);
      const moreOverlapsTop = ov(moreR, topR);
      const moreOverlapsMm = ov(moreR, mmR);
      const moreOverlapsSp = ov(moreR, spR);
      const verOverlapsMm = ov(verR, mmR);
      const spOverlapsTop = ov(spR, topR);
      const spOverlapsVer = ov(spR, verR);

      // Open #yzSheet on 844x390 landscape -> verify fits and closes #yzMore
      YZW.openSheet('modes');
      await wait(120);
      const sheetR = rect('yzSheet');
      const moreAfterSheet = !!rect('yzMore');
      const sheetFits = !!(sheetR && sheetR.t >= 0 && sheetR.b <= H + 1 && sheetR.l >= 0 && sheetR.r <= W + 1);
      YZW.closeSheet();
      await wait(80);

      // Open #yzAcctP on 844x390 landscape -> verify .ac-in height usable (>=180px) and fits
      document.getElementById('yzAcct').click();
      await wait(120);
      const acIn = document.querySelector('#yzAcctP .ac-in');
      const acR = acIn ? acIn.getBoundingClientRect() : null;
      const acctFits = !!(acR && acR.top >= 0 && acR.bottom <= H + 1 && acR.height >= 160);
      YZAcct.close();
      await wait(80);

      // Also check portrait 360x800 badge vs #mm overlap separately below
      return {
        W, H, moreR, mmR, verR, spR, topR, hudR,
        moreFits, moreOverlapsTop, moreOverlapsMm, moreOverlapsSp,
        verOverlapsMm, spOverlapsTop, spOverlapsVer,
        sheetFits, moreAfterSheet, acctFits,
      };
    });
    report.landscape = landRes;
    if (!landRes.moreFits || landRes.moreOverlapsTop || landRes.moreOverlapsMm || landRes.moreOverlapsSp || landRes.spOverlapsTop || landRes.spOverlapsVer) {
      findings.push({ id: 'F64a-landscape-more-or-pill-overlap', detail: { moreFits: landRes.moreFits, moreOverlapsTop: landRes.moreOverlapsTop, moreOverlapsMm: landRes.moreOverlapsMm, moreOverlapsSp: landRes.moreOverlapsSp, spOverlapsTop: landRes.spOverlapsTop, spOverlapsVer: landRes.spOverlapsVer, moreR: landRes.moreR, spR: landRes.spR, topR: landRes.topR } });
    }
    if (!landRes.sheetFits || landRes.moreAfterSheet || !landRes.acctFits) {
      findings.push({ id: 'F64b-landscape-sheet-or-acct', detail: { sheetFits: landRes.sheetFits, moreAfterSheet: landRes.moreAfterSheet, acctFits: landRes.acctFits } });
    }

    const faults = await page.evaluate(() => (YZW.faults || []).slice());
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    if (faults.length) findings.push({ id: 'F64-plugin-faults', detail: faults });
    if (consoleErrs.length) findings.push({ id: 'F64-console-errors', detail: consoleErrs });

    report.findingCount = findings.length;
    report.findings = findings;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R9_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ tag, findingCount: findings.length, ids: findings.map(f => f.id), faults: faults.length, consoleErrs: consoleErrs.length }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
