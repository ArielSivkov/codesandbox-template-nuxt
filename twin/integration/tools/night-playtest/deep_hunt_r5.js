// Deep interactive bug hunt Round 5 (lane l029 — base packet 029 continuation)
// Targets untouched subsystems: Compare mode (69-compare), Chess station UI/HUD/keys (93-chess-station + mods/chess/ui),
// #yzMore landscape & overlay sync (63-hud-clean), #menu/#mine/#yzSheet collisions (game.js/host.js),
// City Gates (69-gates), Weather visibility fog (20-weather), and Audio toggle (60-audio).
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
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForTimeout(1500);

    // =========================================================================
    // 1. Compare mode (69-compare.js): Escape key, #yzCmpSet overflow/overlap on 360x800 & 844x390, orientationchange
    // =========================================================================
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(250);
    const cmp360 = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rect = el => { if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const r = el.getBoundingClientRect(); return (r.width > 0 && r.height > 0) ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) } : null; };
      const ov = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
      YZW.setMode('compare', true);
      await wait(300);
      // dismiss note if present
      document.getElementById('yzCmpNoteX')?.click();
      await wait(80);
      document.getElementById('yzCmpSetB')?.click();
      await wait(120);
      const topR = rect(document.getElementById('yzCmpTop'));
      const setR = rect(document.getElementById('yzCmpSet'));
      const setXR = rect(document.getElementById('yzCmpSetX'));
      const overlapTopSet = ov(topR, setR);

      // Press Escape once -> should close #yzCmpSet first
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      await wait(120);
      const setOpenAfterEsc1 = getComputedStyle(document.getElementById('yzCmpSet')).display !== 'none';
      const stillCompareAfterEsc1 = YZW.mode() === 'compare';

      // Press Escape again -> should exit compare mode
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      await wait(160);
      const modeAfterEsc2 = YZW.mode();
      return { topR, setR, setXR, overlapTopSet, setOpenAfterEsc1, stillCompareAfterEsc1, modeAfterEsc2 };
    });
    if (cmp360.overlapTopSet) findings.push({ id: 'CMP_SET_OVERLAP_360', detail: cmp360 });
    if (cmp360.setOpenAfterEsc1) findings.push({ id: 'CMP_SET_ESC_IGNORED', detail: cmp360 });
    if (cmp360.modeAfterEsc2 === 'compare') findings.push({ id: 'CMP_ESC_NO_EXIT', detail: cmp360 });

    // Compare mode on landscape 844x390
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(250);
    await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      if (YZW.mode() !== 'compare') YZW.setMode('compare', true);
      await wait(250);
      document.getElementById('yzCmpNoteX')?.click();
      const s = document.getElementById('yzCmpSet');
      if (s && getComputedStyle(s).display === 'none') document.getElementById('yzCmpSetB')?.click();
      await wait(120);
    });
    await page.screenshot({ path: path.join(SHOTS, `dh5_cmp_set_land_${tag}.jpg`), type: 'jpeg', quality: 75 });
    const cmpLand = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rect = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
      const setEl = document.getElementById('yzCmpSet');
      const setR = rect(setEl);
      const setXR = rect(document.getElementById('yzCmpSetX'));
      const overflowY = setEl ? getComputedStyle(setEl).overflowY : null;
      const setOffscreen = setR ? (setR.b > innerHeight) : false;
      const setXOffscreen = setXR ? (setXR.b > innerHeight) : false;
      YZW.setMode('walk', true);
      await wait(250);
      const pl = YZW.world.scene.getObjectByName('player');
      return { vw: innerWidth, vh: innerHeight, setR, setXR, overflowY, setOffscreen, setXOffscreen, playerVisAfterExit: pl ? pl.visible : null, modeAfter: YZW.mode() };
    });
    if (cmpLand.setOffscreen || cmpLand.setXOffscreen) findings.push({ id: 'CMP_SET_LANDSCAPE_CUTOFF', detail: cmpLand });
    report.compare = { cmp360, cmpLand };

    // =========================================================================
    // 2. #yzMore drawer (63-hud-clean.js) on 844x390 landscape + overlay/sheet interaction
    // =========================================================================
    const moreLand = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rect = el => { if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none') return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
      document.getElementById('yzMoreB')?.click();
      await wait(120);
      const more = document.getElementById('yzMore');
      const moreR = rect(more);
      const cs = more ? getComputedStyle(more) : null;
      const offscreen = moreR ? (moreR.b > innerHeight) : false;
      const scrollOver = more ? (more.scrollHeight > more.clientHeight + 2 && cs.overflowY === 'visible') : false;
      // Now open yzSheet while #yzMore is open -> does #yzMore close or stay open?
      YZW.openSheet('modes');
      await wait(120);
      const moreStillOpenWithSheet = more ? more.classList.contains('open') : false;
      YZW.closeSheet();
      // Now open 2D map while #yzMore is open
      if (more && !more.classList.contains('open')) document.getElementById('yzMoreB')?.click();
      await wait(80);
      window.YZMap && YZMap.openMap();
      await wait(120);
      const moreVisWithMap = more ? (getComputedStyle(more).display !== 'none') : false;
      window.YZMap && YZMap.close();
      if (more && more.classList.contains('open')) document.getElementById('yzMoreB')?.click();
      return { vw: innerWidth, vh: innerHeight, moreR, overflowY: cs && cs.overflowY, maxHeight: cs && cs.maxHeight, offscreen, scrollOver, moreStillOpenWithSheet, moreVisWithMap };
    });
    if (moreLand.offscreen || moreLand.moreStillOpenWithSheet) findings.push({ id: 'MORE_LANDSCAPE_OR_SHEET', detail: moreLand });
    report.moreLand = moreLand;

    // =========================================================================
    // 3. Chess Station (lab/93-chess-station.js + mods/chess/ui.js):
    //    (a) #yzChessSit prompt & KeyG while map/menu/sheet is open
    //    (b) #yzChess board size on 844x390 landscape (does whole board fit?)
    // =========================================================================
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(200);
    const chessPrep = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const W = YZW.world, G = W.G27;
      if (!window.YZChess) return { skipped: true };
      // Move player right next to chess table
      const sc = W.coords.fromRealITM(YZChess.E, YZChess.N);
      const it = W.coords.toITM(sc.x + 1.2, sc.z);
      YZW.placeAt(it.E, it.N, 0);
      await wait(350);
      const promptEl = document.getElementById('yzChessSit');
      const promptVisNear = promptEl ? getComputedStyle(promptEl).display !== 'none' : false;
      const promptR = promptEl ? promptEl.getBoundingClientRect() : null;

      // Open 2D Map while standing next to chess -> prompt should hide & KeyG must NOT seat player!
      window.YZMap && YZMap.openMap();
      await wait(250);
      const promptVisInMap = promptEl ? getComputedStyle(promptEl).display !== 'none' : false;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true }));
      await wait(450);
      const seatedWhileMapOpen = YZChess.seated;
      if (YZChess.seated) YZChess.leave();
      window.YZMap && YZMap.close();
      await wait(200);

      // Open #menu while standing next to chess -> prompt & KeyG
      document.getElementById('bMenu')?.click();
      await wait(250);
      const menuEl = document.getElementById('menu');
      const menuOpen = menuEl && getComputedStyle(menuEl).display !== 'none';
      const promptVisInMenu = promptEl ? getComputedStyle(promptEl).display !== 'none' : false;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true }));
      await wait(450);
      const seatedWhileMenuOpen = YZChess.seated;
      if (YZChess.seated) YZChess.leave();
      if (menuEl) menuEl.style.display = 'none';
      await wait(200);

      // Now actually sit at chess on 844x390 landscape and inspect board geometry!
      await YZChess.sit();
      await wait(350);
      const ov = document.getElementById('yzChess');
      const bd = ov ? ov.querySelector('.bd') : null;
      const ovR = ov ? ov.getBoundingClientRect() : null;
      const bdR = bd ? bd.getBoundingClientRect() : null;
      const boardFitsViewport = bdR ? (bdR.height <= innerHeight - 60 && bdR.bottom <= innerHeight) : null;
      return {
        promptVisNear,
        promptTop: promptR ? Math.round(promptR.top) : null,
        promptBottom: promptR ? Math.round(promptR.bottom) : null,
        promptVisInMap, seatedWhileMapOpen,
        menuOpen, promptVisInMenu, seatedWhileMenuOpen,
        vw: innerWidth, vh: innerHeight,
        ovH: ovR ? Math.round(ovR.height) : null,
        bdW: bdR ? Math.round(bdR.width) : null,
        bdH: bdR ? Math.round(bdR.height) : null,
        bdBottom: bdR ? Math.round(bdR.bottom) : null,
        boardFitsViewport,
      };
    });
    await page.screenshot({ path: path.join(SHOTS, `dh5_chess_land_${tag}.jpg`), type: 'jpeg', quality: 75 });
    await page.evaluate(() => { if (window.YZChess && YZChess.seated) YZChess.leave(); });
    if (chessPrep.seatedWhileMapOpen || chessPrep.seatedWhileMenuOpen) findings.push({ id: 'CHESS_KEYG_THROUGH_OVERLAY', detail: chessPrep });
    if (chessPrep.promptVisInMap || chessPrep.promptVisInMenu) findings.push({ id: 'CHESS_PROMPT_OVER_OVERLAY', detail: chessPrep });
    if (chessPrep.boardFitsViewport === false) findings.push({ id: 'CHESS_BOARD_LANDSCAPE_OVERSIZE', detail: chessPrep });
    report.chess = chessPrep;

    // =========================================================================
    // 4. #menu & #mine (game.js): Escape key + mutual exclusion with #yzSheet + landscape fit
    // =========================================================================
    await page.setViewportSize({ width: 412, height: 915 });
    await page.waitForTimeout(200);
    const modalCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const isVis = id => { const e = document.getElementById(id); return !!(e && getComputedStyle(e).display !== 'none'); };

      // 4a. #menu Escape close
      document.getElementById('bMenu')?.click();
      await wait(120);
      const menuOpened = isVis('menu');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      await wait(120);
      const menuClosedByEsc = !isVis('menu');
      if (isVis('menu')) document.getElementById('menu').style.display = 'none';

      // 4b. #mine Escape close
      document.getElementById('bMine')?.click();
      await wait(120);
      const mineOpened = isVis('mine');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      await wait(120);
      const mineClosedByEsc = !isVis('mine');
      if (isVis('mine')) document.getElementById('mine').style.display = 'none';

      // 4c. Open #yzSheet, then click #bMenu -> #yzSheet should close so both don't stack!
      YZW.openSheet('modes');
      await wait(100);
      document.getElementById('bMenu')?.click();
      await wait(120);
      const sheetStillOpenUnderMenu = isVis('yzSheet');
      const menuOpenNow = isVis('menu');
      if (isVis('menu')) document.getElementById('menu').style.display = 'none';
      YZW.closeSheet();

      // 4d. #card Escape close
      const b = YZW.world.data.near(YZW.world.player.pos.x, YZW.world.player.pos.z, 250)[0];
      let cardOpened = false, cardClosedByEsc = true;
      if (b) {
        YZW.world.G27.showCard(b);
        await wait(100);
        cardOpened = isVis('card');
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
        await wait(120);
        cardClosedByEsc = !isVis('card');
        if (isVis('card')) document.getElementById('cClose')?.click();
      }
      return { menuOpened, menuClosedByEsc, mineOpened, mineClosedByEsc, sheetStillOpenUnderMenu, menuOpenNow, cardOpened, cardClosedByEsc };
    });
    if (modalCheck.menuOpened && !modalCheck.menuClosedByEsc) findings.push({ id: 'MENU_NO_ESC', detail: modalCheck });
    if (modalCheck.mineOpened && !modalCheck.mineClosedByEsc) findings.push({ id: 'MINE_NO_ESC', detail: modalCheck });
    if (modalCheck.sheetStillOpenUnderMenu) findings.push({ id: 'SHEET_STACKS_WITH_MENU', detail: modalCheck });
    if (modalCheck.cardOpened && !modalCheck.cardClosedByEsc) findings.push({ id: 'CARD_NO_ESC', detail: modalCheck });
    report.modals = modalCheck;

    // =========================================================================
    // 5. Weather visibility fog restoration (20-weather.js) & Audio cycle (60-audio.js)
    // =========================================================================
    const wxAudio = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const W = YZW.world;
      const fog0 = W.scene.fog ? { near: Math.round(W.scene.fog.near), far: Math.round(W.scene.fog.far) } : null;
      YZW.setWeather({ visibility: 300 });
      await wait(300);
      const fogLow = W.scene.fog ? { near: Math.round(W.scene.fog.near), far: Math.round(W.scene.fog.far) } : null;
      YZW.setWeather({ visibility: 20000 });
      await wait(300);
      const fogRestored = W.scene.fog ? { near: Math.round(W.scene.fog.near), far: Math.round(W.scene.fog.far) } : null;

      // Audio toggle cycle
      const snd = document.getElementById('yzSnd');
      const states = [];
      if (snd) {
        states.push(snd.textContent);
        for (let i = 0; i < 3; i++) { snd.click(); await wait(50); states.push(snd.textContent); }
      }
      return { fog0, fogLow, fogRestored, fogStuckLow: !!(fog0 && fogRestored && fogRestored.far < Math.min(fog0.far, 1000)), audioStates: states };
    });
    if (wxAudio.fogStuckLow) findings.push({ id: 'WEATHER_FOG_STUCK_LOW', detail: wxAudio });
    report.wxAudio = wxAudio;

    // =========================================================================
    // 6. 2D Map (#yzMap) while in globe / compare / dev + Escape priority + gates
    // =========================================================================
    const mapGateCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      // Open map while in dev mode, check Escape closes map (and stays in dev)
      YZW.setMode('dev', true);
      await wait(250);
      window.YZMap && YZMap.openMap();
      await wait(200);
      const mapOpen = !!(window.YZMap && YZMap.open);
      // Now call goHome while map is open -> map should close so user actually sees home!
      YZW.goHome();
      await wait(250);
      const mapStillOpenAfterGoHome = !!(window.YZMap && YZMap.open);
      if (window.YZMap && YZMap.open) YZMap.close();
      return { mapOpen, mapStillOpenAfterGoHome, modeAfterGoHome: YZW.mode() };
    });
    if (mapGateCheck.mapStillOpenAfterGoHome) findings.push({ id: 'GOHOME_LEAVES_MAP_OPEN', detail: mapGateCheck });
    report.mapGateCheck = mapGateCheck;

    const faults = await page.evaluate(() => YZW.faults.slice());
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R5_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
