// Deep interactive bug hunt Round 6 (lane l029 — base packet 029 continuation)
// Targets untouched interaction & overlay boundaries:
// 1. game.js keyboard shortcuts (Digit1-5, KeyF, Tab, Enter, KeyE) leaking through fullscreen overlays (#yzMap, globe, compare, chess) and focused <button>
// 2. #yzMap + 68-map-layers.js: landscape 844x390 overlap (.yzT vs .pk/.yzP), stale panel/card on reopen, Escape order, pointer capture safety, yzMapGo while seated in chess, yzMapEye/yzLP3 from inside
// 3. host.js: #mode button toggle parity, goHome() while seated in chess or with #menu/#env/#mine/#card open, Escape inside building with overlay open
// 4. game.js: flyTo() from #mine while inside building or in plugin mode, yz-card-open body class sync
// 5. #yzSheet / #menu / #mine / #env / #card geometry & overflow on 360x800 & 844x390 landscape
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
  for (const p of [process.env.PW_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean)) {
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
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZMap && window.YZMapLayers, null, { timeout: 60000 });
    await page.waitForTimeout(1500);

    // =========================================================================
    // 1. Keyboard leak through #yzMap, globe, and focused <button>
    // =========================================================================
    const keyLeak = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('walk', true);
      await wait(150);
      YZMap.openMap();
      await wait(150);
      // Press Digit2 while 2D map is open -> should NOT switch game mode to car
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2', bubbles: true }));
      await wait(250);
      const modeAfterDigit2InMap = YZW.mode();
      const gModeAfterDigit2InMap = G27.S.mode;
      // Press KeyF while 2D map is open -> should NOT open #yzSheet behind/over map
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', bubbles: true }));
      await wait(150);
      const sheetOpenInMap = getComputedStyle(document.getElementById('yzSheet')).display !== 'none';
      if (sheetOpenInMap) YZW.closeSheet();
      YZMap.close();
      await wait(150);
      if (YZW.mode() !== 'walk') { YZW.setMode('walk', true); await wait(150); }

      // Test Digit2 while in globe mode -> should NOT kick user out of globe into car
      YZW.setMode('globe', true);
      await wait(300);
      const modeBeforeGlobeKey = YZW.mode();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2', bubbles: true }));
      await wait(300);
      const modeAfterDigit2InGlobe = YZW.mode();
      if (YZW.mode() !== 'walk') { YZW.setMode('walk', true); await wait(200); }

      // Test Enter on a focused <button> while near a building -> should NOT open building card via interact()
      G27.S.near = [...G27.W.tiles.values()].flatMap(t => t.blds || [])[0] || null;
      const bMenu = document.getElementById('bMenu');
      bMenu.focus();
      bMenu.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true }));
      await wait(120);
      const cardOpenedByButtonEnter = getComputedStyle(document.getElementById('card')).display !== 'none';
      if (cardOpenedByButtonEnter) document.getElementById('cClose')?.click();

      return { modeAfterDigit2InMap, gModeAfterDigit2InMap, sheetOpenInMap, modeBeforeGlobeKey, modeAfterDigit2InGlobe, cardOpenedByButtonEnter };
    });
    report.keyLeak = keyLeak;
    if (keyLeak.modeAfterDigit2InMap !== 'walk' || keyLeak.gModeAfterDigit2InMap !== 'foot') {
      findings.push({ id: 'KEY_DIGIT_LEAKS_IN_MAP', detail: keyLeak });
    }
    if (keyLeak.sheetOpenInMap) {
      findings.push({ id: 'KEY_F_OPENS_SHEET_IN_MAP', detail: keyLeak });
    }
    if (keyLeak.modeBeforeGlobeKey === 'globe' && keyLeak.modeAfterDigit2InGlobe !== 'globe') {
      findings.push({ id: 'KEY_DIGIT_KICKS_OUT_OF_GLOBE', detail: keyLeak });
    }
    if (keyLeak.cardOpenedByButtonEnter) {
      findings.push({ id: 'KEY_ENTER_ON_BUTTON_TRIGGERS_INTERACT', detail: keyLeak });
    }

    // =========================================================================
    // 2. 2D Map + Map Layers: landscape 844x390 overlap, stale card on reopen, Escape order, pointer capture, inside->eye
    // =========================================================================
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(250);
    const mapLand = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rect = el => { if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const r = el.getBoundingClientRect(); return (r.width > 0 && r.height > 0) ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) } : null; };
      const ov = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
      YZMap.openMap();
      await wait(180);
      // Open "mine" list panel in map layers (triggers .pk.yzP card at bottom-right)
      document.querySelector('#yzMap .yzT [data-t=mine]')?.click();
      await wait(150);
      const toolsR = rect(document.querySelector('#yzMap .yzT'));
      const cardEl = document.querySelector('#yzMap .pk.yzP');
      const cardR = rect(cardEl);
      const zmR = rect(document.querySelector('#yzMap .zm'));
      const overlapToolsCard = ov(toolsR, cardR);

      // Test Escape while card panel is open -> should close card first (or at minimum clean up panel on map close)
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      await wait(120);
      const mapStillOpenAfterEsc1 = YZMap.open;
      const cardVisAfterEsc1 = getComputedStyle(cardEl).display !== 'none';
      if (YZMap.open) YZMap.close();
      await wait(120);
      // Reopen map -> stale card from previous session should NOT still be visible!
      YZMap.openMap();
      await wait(120);
      const staleCardOnReopen = getComputedStyle(cardEl).display !== 'none';
      YZMap.close();
      await wait(100);

      // Synthetic pointerdown with bogus pointerId on map canvas (setPointerCapture guard check)
      let ptrCaptureErr = null;
      YZMap.openMap();
      await wait(100);
      const cv = document.querySelector('#yzMap canvas');
      const onErr = e => { ptrCaptureErr = String(e.message || e); };
      window.addEventListener('error', onErr);
      try {
        cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 99999, clientX: 200, clientY: 200, bubbles: true }));
      } catch (e) { ptrCaptureErr = String(e.message || e); }
      await wait(80);
      window.removeEventListener('error', onErr);
      YZMap.close();
      await wait(100);

      return { toolsR, cardR, zmR, overlapToolsCard, mapStillOpenAfterEsc1, cardVisAfterEsc1, staleCardOnReopen, ptrCaptureErr };
    });
    // Capture screenshot of landscape map with mine card open
    await page.evaluate(async () => {
      YZMap.openMap();
      await new Promise(r => setTimeout(r, 120));
      document.querySelector('#yzMap .yzT [data-t=mine]')?.click();
      await new Promise(r => setTimeout(r, 120));
    });
    await page.screenshot({ path: path.join(SHOTS, `dh6_map_land_${tag}.jpg`), type: 'jpeg', quality: 72 });
    await page.evaluate(() => YZMap.close());
    report.mapLand = mapLand;
    if (mapLand.overlapToolsCard) findings.push({ id: 'MAP_LAND_TOOLS_CARD_OVERLAP', detail: mapLand });
    if (mapLand.staleCardOnReopen) findings.push({ id: 'MAP_STALE_CARD_ON_REOPEN', detail: mapLand });
    if (mapLand.ptrCaptureErr) findings.push({ id: 'MAP_POINTER_CAPTURE_THROWS', detail: mapLand });

    // =========================================================================
    // 3. #mode toggle parity + goHome() while seated in chess / with overlays open + Escape in interior with overlay
    // =========================================================================
    await page.setViewportSize({ width: 412, height: 915 });
    await page.waitForTimeout(200);
    const hostFlow = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('walk', true);
      await wait(150);

      // (a) #mode double-click toggle
      document.getElementById('mode').click();
      await wait(100);
      const sheetOpen1 = getComputedStyle(document.getElementById('yzSheet')).display !== 'none';
      document.getElementById('mode').click();
      await wait(100);
      const sheetOpen2 = getComputedStyle(document.getElementById('yzSheet')).display !== 'none';
      if (sheetOpen2) YZW.closeSheet();

      // (b) goHome() while seated in chess + #menu open
      let chessSeatedAfterGoHome = null;
      if (window.YZChess && YZChess.sit) {
        YZChess.sit();
        await wait(250);
      }
      document.getElementById('menu').style.display = 'block';
      YZW.goHome();
      await wait(250);
      chessSeatedAfterGoHome = !!(window.YZChess && YZChess.seated);
      const menuOpenAfterGoHome = getComputedStyle(document.getElementById('menu')).display !== 'none';
      if (chessSeatedAfterGoHome && window.YZChess && YZChess.leave) YZChess.leave();
      document.getElementById('menu').style.display = 'none';
      if (YZW.intro) YZW.intro.on = false;

      // (c) Inside a building: open #yzSheet and press Escape -> should close #yzSheet WITHOUT exiting interior on the same keypress!
      const b = [...G27.W.tiles.values()].flatMap(t => t.blds || [])[0];
      G27.showCard(b);
      const cardClassOpen = document.body.classList.contains('yz-card-open');
      document.getElementById('cClose')?.click();
      const cardClassClosed = document.body.classList.contains('yz-card-open');

      G27.enterInterior('biz', b);
      await wait(200);
      const insideBefore = !!G27.S.inside;
      YZW.openSheet('settings');
      await wait(100);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      await wait(120);
      const sheetAfterEsc = getComputedStyle(document.getElementById('yzSheet')).display !== 'none';
      const insideAfterEsc1 = !!G27.S.inside;
      // Second Escape should exit interior
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      await wait(120);
      const insideAfterEsc2 = !!G27.S.inside;
      if (G27.S.inside) G27.exitInterior();

      return { sheetOpen1, sheetOpen2, chessSeatedAfterGoHome, menuOpenAfterGoHome, cardClassOpen, cardClassClosed, insideBefore, sheetAfterEsc, insideAfterEsc1, insideAfterEsc2 };
    });
    report.hostFlow = hostFlow;
    if (hostFlow.sheetOpen1 && hostFlow.sheetOpen2) findings.push({ id: 'MODE_BTN_NO_TOGGLE_CLOSE', detail: hostFlow });
    if (hostFlow.chessSeatedAfterGoHome) findings.push({ id: 'GOHOME_LEAVES_CHESS_SEATED', detail: hostFlow });
    if (hostFlow.menuOpenAfterGoHome) findings.push({ id: 'GOHOME_LEAVES_MENU_OPEN', detail: hostFlow });
    if (!hostFlow.cardClassOpen) findings.push({ id: 'CARD_BODY_CLASS_MISSING', detail: hostFlow });
    if (hostFlow.insideBefore && !hostFlow.insideAfterEsc1) findings.push({ id: 'ESC_EXITS_INTERIOR_WHEN_CLOSING_OVERLAY', detail: hostFlow });

    // =========================================================================
    // 4. flyTo() from #mine while inside building + YZMap yzMapEye from inside building
    // =========================================================================
    const insideTransitions = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const b = [...G27.W.tiles.values()].flatMap(t => t.blds || [])[0];
      if (!G27.mine.has(b.id)) G27.toggleMine(b);
      await wait(100);
      G27.enterInterior('own', b);
      await wait(150);
      // Click "טוס" inside #mine programmatically (or open #mine and click data-go)
      document.getElementById('bMine').click();
      await wait(100);
      const goBtn = document.querySelector('#mine [data-go]');
      if (goBtn) goBtn.click();
      await wait(200);
      const insideAfterFlyTo = !!G27.S.inside;
      const modeAfterFlyTo = YZW.mode();
      if (G27.S.inside) G27.exitInterior();
      YZW.setMode('walk', true);
      await wait(150);

      // Now enter interior -> open 2D map -> choose point in Ashdod -> click #yzMapEye
      G27.enterInterior('own', b);
      await wait(150);
      YZMap.openMap();
      await wait(120);
      const ll = YZMap.sceneToLL(b.cx, b.cz);
      YZMap.choose(ll);
      await wait(100);
      document.getElementById('yzMapEye')?.click();
      await wait(200);
      const insideAfterMapEye = !!G27.S.inside;
      const bodyInsideAfterMapEye = document.body.classList.contains('inside');
      const modeAfterMapEye = YZW.mode();
      if (G27.S.inside) G27.exitInterior();
      YZW.setMode('walk', true);
      await wait(120);
      if (G27.mine.has(b.id)) G27.toggleMine(b);

      return { insideAfterFlyTo, modeAfterFlyTo, insideAfterMapEye, bodyInsideAfterMapEye, modeAfterMapEye };
    });
    report.insideTransitions = insideTransitions;
    if (insideTransitions.insideAfterFlyTo || insideTransitions.modeAfterFlyTo !== 'heli') {
      findings.push({ id: 'MINE_FLYTO_TRAPPED_INSIDE', detail: insideTransitions });
    }
    if (insideTransitions.insideAfterMapEye || insideTransitions.bodyInsideAfterMapEye) {
      findings.push({ id: 'MAP_EYE_TRAPPED_INSIDE', detail: insideTransitions });
    }

    // =========================================================================
    // 5. #menu / #mine / #env / #card / #yzSheet geometry on 844x390 landscape
    // =========================================================================
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(200);
    const panelGeom = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rect = el => { if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const r = el.getBoundingClientRect(); return (r.width > 0 && r.height > 0) ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) } : null; };
      const out = {};
      document.getElementById('bMenu').click();
      await wait(100);
      out.menu = rect(document.getElementById('menu'));
      document.getElementById('menu').style.display = 'none';

      YZW.openSheet('modes');
      await wait(100);
      out.sheetModes = rect(document.getElementById('yzSheet'));
      YZW.closeSheet();

      const b = [...G27.W.tiles.values()].flatMap(t => t.blds || [])[0];
      G27.showCard(b);
      await wait(100);
      out.card = rect(document.getElementById('card'));
      document.getElementById('cClose')?.click();

      return out;
    });
    report.panelGeom = panelGeom;
    if (panelGeom.menu && panelGeom.menu.b > 390) findings.push({ id: 'MENU_CLIPPED_LANDSCAPE', detail: panelGeom.menu });
    if (panelGeom.card && panelGeom.card.b > 390) findings.push({ id: 'CARD_CLIPPED_LANDSCAPE', detail: panelGeom.card });

    // Check faults and console errors
    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.faults = faults;
    report.consoleErrs = consoleErrs.filter(e => !/favicon|ERR_NAME_NOT_RESOLVED|ERR_TUNNEL|Failed to load resource/i.test(e));
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R6_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ tag, findingCount: findings.length, ids: findings.map(f => f.id), faults: faults.length, consoleErrs: report.consoleErrs.length }, null, 2));
    if (findings.length) console.log(JSON.stringify(findings, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
