// Deep interactive bug hunt Round 14 (lane l029 — continuous base packet 029)
// Targets areas r1-r13 did not cover:
// 1. Chess station (lab/93-chess-station.js): #yzChessSit prompt & KeyG vs open overlays (card/npcDlg/acct/more/version/spacex),
//    sit() panel cleanup, #yzChessSit landscape 844x390 placement, camera near/fov restore after sit->leave
// 2. Camera adapter (35-camera.js): KeyV/F5 vs card/version/spacex panels, dispose() fov/state cleanup & re-enable
// 3. SpaceX/A27 HUD (80-spacex-a27-world-orchestrator.js) & HUD Clean (63-hud-clean.js):
//    pill visibility in clean/map/globe/compare/inside/chess, tablet 768x1024 & landscape 844x390 overlaps,
//    #yzMore Escape _yzHandled & card/npcDlg exclusivity, orchestrator dispose/re-enable
// 4. Adapter lifecycles (60-audio.js, 20-weather.js, jlm/01-kotel.js, 50-life-lite.js):
//    world.audio.env() after dispose, weather dispose/re-enable, kotel S.tried reset on far/dispose, life-lite re-enable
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

    const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZChess && window.YZCam && window.ESH27UnifiedSuite && window.YZKotel, null, { timeout: 60000 });
    await page.waitForTimeout(1200);

    // =========================================================================
    // CHECK 1: Chess station (#yzChessSit + KeyG + sit()) vs overlays & landscape
    // =========================================================================
    await page.evaluate(() => {
      const gp = YZChess.group.position;
      const it = YZW.world.G27.W.toITM(gp.x + 1.2, gp.z + 1.2);
      YZW.placeAt(it.E, it.N, 0);
    });
    await page.waitForTimeout(500);

    const chessOverlays = await page.evaluate(() => {
      const vis = id => {
        const el = document.getElementById(id);
        if (!el) return false;
        const st = getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden' && parseFloat(st.opacity || '1') > 0.05;
      };
      const out = { nearAtTable: YZChess.near, promptShownWhenClear: vis('yzChessSit') };

      // 1a. Open Account panel (#yzAcct button -> #yzAcctP / yz-acct-open) -> prompt must hide
      const acctBtn = document.getElementById('yzAcct');
      if (acctBtn) acctBtn.click();
      return new Promise(res => setTimeout(() => {
        out.acctActuallyOpened = document.body.classList.contains('yz-acct-open');
        out.promptWithAcct = vis('yzChessSit');
        if (window.YZAcct && YZAcct.close) YZAcct.close();

        // 1b. Open #yzMore drawer -> prompt must hide
        const mb = document.getElementById('yzMoreB');
        if (mb) mb.click();
        setTimeout(() => {
          out.promptWithMore = vis('yzChessSit');
          if (mb) mb.click();

          // 1c. Open SpaceX drawer -> prompt must hide
          const sp = document.getElementById('yzw-spacex-a27-pill');
          if (sp) sp.click();
          setTimeout(() => {
            out.promptWithSpacex = vis('yzChessSit');
            if (window.ESH27UnifiedSuite && ESH27UnifiedSuite.closeHud) ESH27UnifiedSuite.closeHud();

            // 1d. Open building card (#card + yz-card-open) -> prompt must hide
            const card = document.getElementById('card');
            if (card) { card.style.display = 'block'; document.body.classList.add('yz-card-open'); }
            setTimeout(() => {
              out.promptWithCard = vis('yzChessSit');
              // Press KeyG while card is open -> must NOT sit!
              window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true, cancelable: true }));
              setTimeout(() => {
                out.seatedOnKeyGWhileCard = YZChess.seated;
                if (YZChess.seated) YZChess.leave();
                if (card) { card.style.display = 'none'; document.body.classList.remove('yz-card-open'); }
                res(out);
              }, 250);
            }, 250);
          }, 250);
        }, 250);
      }, 250));
    });
    report.chessOverlays = chessOverlays;
    if (chessOverlays.promptWithAcct) findings.push('F-chess-acct: #yzChessSit prompt stays visible when #yzAcct is open');
    if (chessOverlays.promptWithMore) findings.push('F-chess-more: #yzChessSit prompt stays visible when #yzMore drawer is open');
    if (chessOverlays.promptWithSpacex) findings.push('F-chess-spacex: #yzChessSit prompt stays visible when #yzw-spacex-a27-drawer is open');
    if (chessOverlays.promptWithCard) findings.push('F-chess-card: #yzChessSit prompt stays visible when #card is open');
    if (chessOverlays.seatedOnKeyGWhileCard) findings.push('F-chess-keyg-card: pressing KeyG while #card is open enters chess');

    // 1e. Calling YZChess.sit() while panels are open should close them
    const chessSitCleanup = await page.evaluate(async () => {
      const sp = document.getElementById('yzw-spacex-a27-pill');
      if (sp) sp.click();
      const card = document.getElementById('card');
      if (card) { card.style.display = 'block'; document.body.classList.add('yz-card-open'); }
      const ok = await YZChess.sit();
      await new Promise(r => setTimeout(r, 250));
      const vis = id => { const e = document.getElementById(id); return !!(e && getComputedStyle(e).display !== 'none'); };
      const res = {
        ok,
        seated: YZChess.seated,
        spacexOpenDuringChess: vis('yzw-spacex-a27-drawer'),
        cardOpenDuringChess: vis('card'),
        spacexPillVisDuringChess: vis('yzw-spacex-a27-pill'),
      };
      YZChess.leave();
      if (window.ESH27UnifiedSuite && ESH27UnifiedSuite.closeHud) ESH27UnifiedSuite.closeHud();
      if (card) { card.style.display = 'none'; document.body.classList.remove('yz-card-open'); }
      return res;
    });
    report.chessSitCleanup = chessSitCleanup;
    if (chessSitCleanup.spacexOpenDuringChess) findings.push('F-chess-sit-spacex: YZChess.sit() leaves #yzw-spacex-a27-drawer open');
    if (chessSitCleanup.cardOpenDuringChess) findings.push('F-chess-sit-card: YZChess.sit() leaves #card open');
    if (chessSitCleanup.spacexPillVisDuringChess) findings.push('F-spacex-pill-chess: #yzw-spacex-a27-pill stays visible while seated in chess');

    // 1f. #yzChessSit placement on landscape 844x390
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(450);
    const chessLandscape = await page.evaluate(() => {
      const el = document.getElementById('yzChessSit');
      const r = el ? el.getBoundingClientRect() : null;
      const topBar = document.getElementById('top');
      const tr = topBar ? topBar.getBoundingClientRect() : null;
      const sp = document.getElementById('yzw-spacex-a27-pill');
      const sr = sp ? sp.getBoundingClientRect() : null;
      const ver = document.getElementById('yzw-version-badge');
      const vr = ver ? ver.getBoundingClientRect() : null;
      const toast = document.getElementById('toast');
      const hudp = document.getElementById('yzHUDp');
      if (window.YZW && YZW.notice) YZW.notice('בדיקת חפיפת הודעה ופסי מידע', { ms: 4000 });
      const toastVis = !!(toast && getComputedStyle(toast).display !== 'none' && parseFloat(getComputedStyle(toast).opacity || '1') > 0.1);
      const hudpVis = !!(hudp && getComputedStyle(hudp).display !== 'none' && parseFloat(getComputedStyle(hudp).opacity || '1') > 0.1);
      const trToast = toastVis ? toast.getBoundingClientRect() : null;
      const hrHudp = hudpVis ? hudp.getBoundingClientRect() : null;
      const overlap = (a, b) => !!(a && b && a.width > 0 && b.width > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
      return {
        chessRect: r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) } : null,
        topRect: tr ? { top: Math.round(tr.top), bottom: Math.round(tr.bottom), left: Math.round(tr.left), right: Math.round(tr.right) } : null,
        spacexPillRect: sr ? { top: Math.round(sr.top), bottom: Math.round(sr.bottom), left: Math.round(sr.left), right: Math.round(sr.right) } : null,
        verRect: vr ? { top: Math.round(vr.top), bottom: Math.round(vr.bottom), left: Math.round(vr.left), right: Math.round(vr.right) } : null,
        chessTooHigh: !!(r && r.height > 0 && r.top < 200),
        spacexOverlapsTop: overlap(sr, tr),
        spacexOverlapsVer: overlap(sr, vr),
        spacexOffscreen: !!(sr && (sr.right > window.innerWidth || sr.left < 0 || sr.bottom > window.innerHeight)),
        toastOverlapsHudp: overlap(trToast, hrHudp),
      };
    });
    report.chessLandscape = chessLandscape;
    await page.screenshot({ path: path.join(SHOTS, `dh14_land_844_${tag}.jpg`), type: 'jpeg', quality: 65 });
    if (chessLandscape.chessTooHigh) findings.push(`F-chess-land-pos: #yzChessSit too high on 844x390 landscape (top=${chessLandscape.chessRect.top}px)`);
    if (chessLandscape.spacexOverlapsTop) findings.push(`F-spacex-land-top: #yzw-spacex-a27-pill overlaps #top on 844x390`);
    if (chessLandscape.toastOverlapsHudp) findings.push('F-toast-hudp-land: #toast overlaps #yzHUDp on 844x390 landscape');

    // =========================================================================
    // CHECK 2: Tablet 768x1024 SpaceX pill & HUD layout + pill hiding in overlays
    // =========================================================================
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(450);
    const tabletSpacex = await page.evaluate(() => {
      const sp = document.getElementById('yzw-spacex-a27-pill');
      const sr = sp ? sp.getBoundingClientRect() : null;
      const topBar = document.getElementById('top');
      const tr = topBar ? topBar.getBoundingClientRect() : null;
      const mm = document.getElementById('mm');
      const mr = mm ? mm.getBoundingClientRect() : null;
      const badge = document.getElementById('yzBadge');
      const br = badge ? badge.getBoundingClientRect() : null;
      const overlap = (a, b) => !!(a && b && a.width > 0 && b.width > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
      const vis = () => !!(sp && getComputedStyle(sp).display !== 'none' && getComputedStyle(sp).visibility !== 'hidden');

      // Test hiding in overlays: yz-clean, yz-map-open, yz-cmp, yz-ovl, inside
      const visIn = {};
      for (const cls of ['yz-clean', 'yz-map-open', 'yz-cmp', 'yz-ovl', 'inside']) {
        document.body.classList.add(cls);
        visIn[cls] = vis();
        document.body.classList.remove(cls);
      }
      const toast = document.getElementById('toast');
      const hudp = document.getElementById('yzHUDp');
      const notices = document.getElementById('yzNotices');
      if (window.YZW && YZW.notice) YZW.notice('בדיקת חפיפת הודעה בטאבלט', { ms: 4000 });
      const toastVis = !!(toast && getComputedStyle(toast).display !== 'none' && parseFloat(getComputedStyle(toast).opacity || '1') > 0.1);
      const hudpVis = !!(hudp && getComputedStyle(hudp).display !== 'none' && parseFloat(getComputedStyle(hudp).opacity || '1') > 0.1);
      const noticesVis = !!(notices && notices.children.length > 0 && getComputedStyle(notices).display !== 'none');
      return {
        spacexPillRect: sr ? { top: Math.round(sr.top), bottom: Math.round(sr.bottom), left: Math.round(sr.left), right: Math.round(sr.right) } : null,
        topRect: tr ? { top: Math.round(tr.top), bottom: Math.round(tr.bottom), left: Math.round(tr.left), right: Math.round(tr.right) } : null,
        badgeRect: br ? { top: Math.round(br.top), bottom: Math.round(br.bottom), left: Math.round(br.left), right: Math.round(br.right) } : null,
        overlapsTop: overlap(sr, tr),
        overlapsMm: overlap(sr, mr),
        overlapsBadge: overlap(sr, br),
        toastOverlapsHudp: overlap(toastVis ? toast.getBoundingClientRect() : null, hudpVis ? hudp.getBoundingClientRect() : null),
        toastOverlapsNotices: overlap(toastVis ? toast.getBoundingClientRect() : null, noticesVis ? notices.getBoundingClientRect() : null),
        visIn,
      };
    });
    report.tabletSpacex = tabletSpacex;
    await page.screenshot({ path: path.join(SHOTS, `dh14_tab_768_${tag}.jpg`), type: 'jpeg', quality: 65 });
    if (tabletSpacex.overlapsTop) findings.push('F-spacex-tab-top: #yzw-spacex-a27-pill overlaps #top on 768x1024');
    if (tabletSpacex.overlapsBadge) findings.push('F-spacex-tab-badge: #yzw-spacex-a27-pill overlaps #yzBadge on 768x1024');
    if (tabletSpacex.toastOverlapsHudp) findings.push('F-toast-hudp-tab: #toast overlaps #yzHUDp on 768x1024 tablet');
    if (tabletSpacex.toastOverlapsNotices) findings.push('F-toast-notices-tab: #toast overlaps #yzNotices on 768x1024 tablet');
    for (const [cls, v] of Object.entries(tabletSpacex.visIn)) {
      if (v) findings.push(`F-spacex-pill-${cls}: #yzw-spacex-a27-pill stays visible during body.${cls}`);
    }

    // Back to 360x800 portrait for remaining checks
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(350);

    // =========================================================================
    // CHECK 3: 35-camera.js KeyV/F5 overlay blocking & dispose() FOV restore
    // =========================================================================
    const camCheck = await page.evaluate(async () => {
      YZCam.view = 0; // first-person (sets near=0.08, fov=68)
      await new Promise(r => setTimeout(r, 200));
      const fovFP = YZW.world.camera.fov;
      const nearFP = YZW.world.camera.near;

      // Press KeyV while #card is open -> should NOT cycle camera
      const card = document.getElementById('card');
      if (card) { card.style.display = 'block'; document.body.classList.add('yz-card-open'); }
      const vBeforeCard = YZCam.view;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', key: 'v', bubbles: true, cancelable: true }));
      const vAfterCard = YZCam.view;
      if (card) { card.style.display = 'none'; document.body.classList.remove('yz-card-open'); }

      // Press KeyV while SpaceX drawer is open -> should NOT cycle camera
      const sp = document.getElementById('yzw-spacex-a27-pill');
      if (sp) sp.click();
      const vBeforeSp = YZCam.view;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', key: 'v', bubbles: true, cancelable: true }));
      const vAfterSp = YZCam.view;
      if (window.ESH27UnifiedSuite && ESH27UnifiedSuite.closeHud) ESH27UnifiedSuite.closeHud();

      // Disable camera plugin from first-person -> fov should restore to 72 (portrait) and near to 0.3
      YZCam.view = 0;
      await new Promise(r => setTimeout(r, 150));
      YZW.enable('camera', false);
      const fovAfterDispose = YZW.world.camera.fov;
      const nearAfterDispose = YZW.world.camera.near;
      await YZW.enable('camera', true);
      await new Promise(r => setTimeout(r, 200));
      const camBtns = document.querySelectorAll('#yzCam').length;

      return {
        fovFP, nearFP,
        cycledWithCard: vAfterCard !== vBeforeCard,
        cycledWithSpacex: vAfterSp !== vBeforeSp,
        fovAfterDispose, nearAfterDispose, camBtns,
      };
    });
    report.camCheck = camCheck;
    if (camCheck.cycledWithCard) findings.push('F-cam-card: KeyV cycles camera while #card is open');
    if (camCheck.cycledWithSpacex) findings.push('F-cam-spacex: KeyV cycles camera while #yzw-spacex-a27-drawer is open');
    if (Math.abs(camCheck.fovAfterDispose - 72) > 0.5) findings.push(`F-cam-dispose-fov: disabling camera from FP leaves fov=${camCheck.fovAfterDispose} instead of 72`);
    if (camCheck.camBtns !== 1) findings.push(`F-cam-reenable-btn: expected 1 #yzCam button after re-enable, got ${camCheck.camBtns}`);

    // =========================================================================
    // CHECK 4: 63-hud-clean.js (#yzMore Escape _yzHandled + card exclusivity)
    // =========================================================================
    const moreCheck = await page.evaluate(() => {
      const card = document.getElementById('card');
      if (card) { card.style.display = 'block'; document.body.classList.add('yz-card-open'); }
      const mb = document.getElementById('yzMoreB');
      if (mb) mb.click();
      const cardStillOpen = !!(card && getComputedStyle(card).display !== 'none');
      // Press Escape -> should close #yzMore AND set _yzHandled=true
      const ev = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true });
      window.dispatchEvent(ev);
      const moreOpenAfterEsc = document.getElementById('yzMore').classList.contains('open');
      const escHandled = !!ev._yzHandled;
      if (card) { card.style.display = 'none'; document.body.classList.remove('yz-card-open'); }
      return { cardStillOpen, moreOpenAfterEsc, escHandled };
    });
    report.moreCheck = moreCheck;
    if (moreCheck.cardStillOpen) findings.push('F-more-card: opening #yzMore leaves #card open');
    if (moreCheck.moreOpenAfterEsc) findings.push('F-more-esc: Escape did not close #yzMore');
    if (!moreCheck.escHandled) findings.push('F-more-esc-handled: #yzMore Escape handler did not set e._yzHandled=true');

    // =========================================================================
    // CHECK 5: Adapter lifecycles (60-audio, 20-weather, jlm/01-kotel, 50-life-lite, 80-spacex)
    // =========================================================================
    const lifecycleCheck = await page.evaluate(async () => {
      const out = {};

      // 5a. 60-audio.js: disable -> world.audio.env() should NOT throw
      YZW.enable('audio', false);
      let audioEnvErr = null;
      try {
        if (YZW.world.audio && typeof YZW.world.audio.env === 'function') YZW.world.audio.env();
      } catch (e) { audioEnvErr = String(e && e.message || e); }
      await YZW.enable('audio', true);
      await new Promise(r => setTimeout(r, 200));
      out.audioEnvErrAfterDispose = audioEnvErr;
      out.audioSndBtns = document.querySelectorAll('#yzSnd').length;

      // 5b. jlm/01-kotel.js: simulate S.tried=400 then disable -> re-enable -> S.tried must reset to 0
      YZKotel.state.tried = 400;
      YZW.enable('jlm-kotel', false);
      const triedAfterDispose = YZKotel.state.tried;
      await YZW.enable('jlm-kotel', true);
      out.kotelTriedAfterDispose = triedAfterDispose;

      // 5c. 50-life-lite.js: disable -> re-enable -> check cars/peds rebuild cleanly without faults
      const faultsBefore = YZW.faults.length;
      YZW.enable('life-lite', false);
      await YZW.enable('life-lite', true);
      await new Promise(r => setTimeout(r, 300));
      out.lifeLiteFaults = YZW.faults.length - faultsBefore;
      out.lifeLiteCars = window.YZTraffic ? window.YZTraffic.cars.length : -1;

      // 5d. 80-spacex-a27-world-orchestrator.js: disable -> re-enable -> check pill/drawer/style counts
      YZW.enable('spacex-a27-world-orchestrator', false);
      const pillAfterDisable = document.querySelectorAll('#yzw-spacex-a27-pill').length;
      const styleAfterDisable = document.querySelectorAll('#yzw-spacex-a27-narrow').length;
      await YZW.enable('spacex-a27-world-orchestrator', true);
      await new Promise(r => setTimeout(r, 200));
      out.spacexPillAfterDisable = pillAfterDisable;
      out.spacexStyleAfterDisable = styleAfterDisable;
      out.spacexPillAfterReenable = document.querySelectorAll('#yzw-spacex-a27-pill').length;
      out.spacexStyleAfterReenable = document.querySelectorAll('#yzw-spacex-a27-narrow').length;

      // 5e. 20-weather.js: disable -> re-enable -> 0 faults
      const wfBefore = YZW.faults.length;
      YZW.enable('weather', false);
      await YZW.enable('weather', true);
      await new Promise(r => setTimeout(r, 200));
      out.weatherFaults = YZW.faults.length - wfBefore;

      return out;
    });
    report.lifecycleCheck = lifecycleCheck;
    if (lifecycleCheck.audioEnvErrAfterDispose) findings.push(`F-audio-dispose-env: world.audio.env() threw after audio dispose: ${lifecycleCheck.audioEnvErrAfterDispose}`);
    if (lifecycleCheck.audioSndBtns !== 1) findings.push(`F-audio-reenable-btn: expected 1 #yzSnd, got ${lifecycleCheck.audioSndBtns}`);
    if (lifecycleCheck.kotelTriedAfterDispose !== 0) findings.push(`F-kotel-tried-reset: jlm-kotel dispose() left S.tried=${lifecycleCheck.kotelTriedAfterDispose} (should reset to 0)`);
    if (lifecycleCheck.lifeLiteFaults > 0) findings.push(`F-lifelite-reenable: life-lite re-enable produced ${lifecycleCheck.lifeLiteFaults} faults`);
    if (lifecycleCheck.spacexPillAfterDisable !== 0 || lifecycleCheck.spacexStyleAfterDisable !== 0) findings.push('F-spacex-dispose-dom: spacex dispose left pill or style in DOM');
    if (lifecycleCheck.spacexPillAfterReenable !== 1 || lifecycleCheck.spacexStyleAfterReenable !== 1) findings.push('F-spacex-reenable-dom: spacex re-enable duplicated pill or style');
    if (lifecycleCheck.weatherFaults > 0) findings.push(`F-weather-reenable: weather re-enable produced ${lifecycleCheck.weatherFaults} faults`);

    const totalFaults = await page.evaluate(() => YZW.faults.slice());
    report.faults = totalFaults;
    report.consoleErrs = consoleErrs;
    if (totalFaults.length) findings.push(`F-faults: ${totalFaults.length} plugin faults: ${JSON.stringify(totalFaults).slice(0, 180)}`);
    if (consoleErrs.length) findings.push(`F-console: ${consoleErrs.length} console errors: ${consoleErrs[0]}`);

    report.findings = findings;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R14_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ tag, findingsCount: findings.length, findings, faults: totalFaults.length, consoleErrs: consoleErrs.length }, null, 2));
    process.exitCode = findings.length ? 1 : 0;
  } finally {
    await browser.close();
    server.close();
  }
})();
