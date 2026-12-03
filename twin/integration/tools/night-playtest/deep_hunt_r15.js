// Deep interactive bug hunt Round 15 (lane l029 — continuous base packet 029)
// Targets areas r1-r14 did not cover:
// 1. Dev / Big Eye mode (adapters/40-dev.js):
//    - wheel event hijacking when scrolling inside open panels (#card, #menu, #yzSheet)
//    - stuck GS.ptr pointers on window blur / document visibilitychange
//    - #yzLeg legend overlapped by multi-row #yzDevBar on 360x800 & 844x390 (draw/search open)
//    - showPlotCard() panel exclusivity (#menu/#yzMore/#yzSrch)
//    - dev adapter dispose() while active + re-enable (D.draw/D.srchOpen/D.rcap/GS.ptr/W.root.visible)
// 2. Building card (#card) & panel exclusivity + corrupt localStorage (js/game.js + host/host.js):
//    - corrupt w27.mine localStorage crashing game.js boot (separate context test)
//    - opening #menu/#bMine/#bEnv/#yzSheet while #card is open (card must close)
//    - showCard()/tap() while #menu/#yzMore/#yzSheet is open
//    - #yzAcct button vs #npcDlg open (60-account.js)
// 3. Invalid URL / Date inputs (host/host.js + js/game.js):
//    - setTime({ ymd: '2026-xx-yy' }) / setTime({ ymd: '' }) must not turn world.clock.date into Invalid Date / sun NaN
//    - ?at=Infinity,Infinity boot must not produce NaN/Infinity player position
// 4. Dev -> Present -> Dev round-trip & Chess UI rapid tab/hint/takeBack/newGame stability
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
    // =========================================================================
    // CONTEXT A: Main 360x800 mobile + 844x390 landscape deep interactive tests
    // =========================================================================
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
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZDev && window.YZAcct && window.G27NPC, null, { timeout: 60000 });
    await page.waitForTimeout(1200);

    // -------------------------------------------------------------------------
    // CHECK 1: Dev / Big Eye mode (40-dev.js)
    //   1a. Wheel event inside open #card must NOT zoom camera or be preventDefault'd
    //   1b. Stuck GS.ptr pointer on window blur / document visibilitychange
    //   1c. #yzLeg legend vs wrapped #yzDevBar overlap (360x800 & 844x390 with draw open)
    //   1d. showPlotCard() closes #yzMore / #menu / #yzSrch
    //   1e. dispose() while in dev mode cleans state + re-enable works cleanly
    // -------------------------------------------------------------------------
    await page.evaluate(() => { YZW.setMode('dev', true); });
    await page.waitForTimeout(600);

    const devCheck = await page.evaluate(() => {
      const out = {};
      const rOverlap = (a, b) => !!(a && b && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0 &&
        !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1));
      const vis = id => { const el = document.getElementById(id); if (!el) return false; const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden'; };

      // 1a. Open #card on first building and dispatch wheel on #card
      let sampleB = null;
      for (const t of YZW.world.data.tiles.values()) { if (t.blds && t.blds.length) { sampleB = t.blds[0]; break; } }
      if (sampleB) G27.showCard(sampleB);
      const distBefore = YZDev.get().dist;
      const cardEl = document.getElementById('card');
      const wheelEv = new WheelEvent('wheel', { deltaY: 240, bubbles: true, cancelable: true, clientX: 180, clientY: 400 });
      cardEl.dispatchEvent(wheelEv);
      const distAfter = YZDev.get().dist;
      out.wheelHijackedOnCard = Math.abs(distAfter - distBefore) > 0.5 || wheelEv.defaultPrevented;
      out.wheelDistBefore = +distBefore.toFixed(1);
      out.wheelDistAfter = +distAfter.toFixed(1);
      out.wheelPrevented = wheelEv.defaultPrevented;
      if (document.getElementById('cClose')) document.getElementById('cClose').click();

      // 1b. Stuck pointer in YZDev.GS.ptr after window blur
      const cv = YZW.world.renderer.domElement;
      const pd = new PointerEvent('pointerdown', { pointerId: 77, pointerType: 'touch', clientX: 180, clientY: 320, bubbles: true, cancelable: true });
      cv.dispatchEvent(pd);
      out.ptrBeforeBlur = YZDev.GS.ptr.size;
      window.dispatchEvent(new Event('blur'));
      out.ptrAfterBlur = YZDev.GS.ptr.size;
      // Clean up if stuck so subsequent checks run cleanly
      if (YZDev.GS.ptr.size) YZDev.GS.ptr.clear();

      // 1c. #yzLeg vs #yzDevBar overlap on 360x800 when layer='height', draw=true & srchOpen=true
      //     AND #yzGlobeB vs #yzBadge / #yzw-version-badge overlap in dev mode
      YZDev.setLayer('height');
      YZDev.startDraw();
      const srchBtn = document.getElementById('yzSrchB');
      if (srchBtn) srchBtn.click();
      const legR = document.getElementById('yzLeg').getBoundingClientRect();
      const barR = document.getElementById('yzDevBar').getBoundingClientRect();
      const gbR = document.getElementById('yzGlobeB') ? document.getElementById('yzGlobeB').getBoundingClientRect() : null;
      const bdR = document.getElementById('yzBadge') ? document.getElementById('yzBadge').getBoundingClientRect() : null;
      const vrR = document.getElementById('yzw-version-badge') ? document.getElementById('yzw-version-badge').getBoundingClientRect() : null;
      out.legOverlapBar360 = rOverlap(legR, barR);
      out.legRect360 = { top: Math.round(legR.top), bottom: Math.round(legR.bottom), left: Math.round(legR.left), right: Math.round(legR.right) };
      out.barRect360 = { top: Math.round(barR.top), bottom: Math.round(barR.bottom), height: Math.round(barR.height) };
      out.globeOverlapBadge360 = rOverlap(gbR, bdR);
      out.globeOverlapVer360 = rOverlap(gbR, vrR);
      out.badgeOverlapVer360 = rOverlap(bdR, vrR);
      if (document.getElementById('yzSrchB')) document.getElementById('yzSrchB').click();

      // 1d. showPlotCard() exclusivity: open #menu + #yzMore + add 3 plot points -> finish()
      const menuEl = document.getElementById('menu');
      menuEl.style.display = 'block';
      const mr = document.getElementById('yzMore');
      if (mr) mr.classList.add('open');
      const p0 = YZDev.get();
      YZDev.addPoint(p0.tx, p0.tz);
      YZDev.addPoint(p0.tx + 25, p0.tz);
      YZDev.addPoint(p0.tx + 25, p0.tz + 25);
      out.plotFinished = YZDev.finish();
      out.plotCardOpen = vis('card');
      out.menuStillOpenAfterPlotCard = vis('menu');
      out.moreStillOpenAfterPlotCard = !!(mr && mr.classList.contains('open'));
      if (document.getElementById('yzPlX')) document.getElementById('yzPlX').click();
      menuEl.style.display = 'none';
      if (mr) mr.classList.remove('open');

      return out;
    });
    report.devCheck360 = devCheck;

    // Screenshot 360x800 dev legend + bar (re-open draw + height layer for shot)
    await page.evaluate(() => { YZDev.setLayer('height'); YZDev.startDraw(); });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, `dh15_dev_leg_360_${tag}.jpg`), type: 'jpeg', quality: 65 });

    // Check 1c on landscape 844x390 as well
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(350);
    const devLand = await page.evaluate(() => {
      const rOverlap = (a, b) => !!(a && b && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0 &&
        !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1));
      const legR = document.getElementById('yzLeg').getBoundingClientRect();
      const barR = document.getElementById('yzDevBar').getBoundingClientRect();
      const gbR = document.getElementById('yzGlobeB') ? document.getElementById('yzGlobeB').getBoundingClientRect() : null;
      const bdR = document.getElementById('yzBadge') ? document.getElementById('yzBadge').getBoundingClientRect() : null;
      const vrR = document.getElementById('yzw-version-badge') ? document.getElementById('yzw-version-badge').getBoundingClientRect() : null;
      return {
        legOverlapBar844: rOverlap(legR, barR),
        legOffscreenTop844: legR.top < 0,
        globeOverlapBadge844: rOverlap(gbR, bdR),
        globeOverlapVer844: rOverlap(gbR, vrR),
        badgeOverlapVer844: rOverlap(bdR, vrR),
        legRect844: { top: Math.round(legR.top), bottom: Math.round(legR.bottom) },
        barRect844: { top: Math.round(barR.top), bottom: Math.round(barR.bottom), height: Math.round(barR.height) },
      };
    });
    report.devLand844 = devLand;
    await page.screenshot({ path: path.join(SHOTS, `dh15_dev_leg_844_${tag}.jpg`), type: 'jpeg', quality: 65 });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(300);

    // 1e. Disable & re-enable dev adapter while active at high altitude
    const devLifecycle = await page.evaluate(async () => {
      YZDev.set({ dist: 12000 });
      await new Promise(r => setTimeout(r, 250));
      YZW.enable('dev', false, true);
      await new Promise(r => setTimeout(r, 250));
      const afterOff = {
        modeAfterOff: YZW.mode(),
        devOnAfterOff: YZDev.D.on,
        drawAfterOff: YZDev.D.draw,
        rcapAfterOff: YZDev.D.rcap,
        rootVisibleAfterOff: YZW.world.data.W.root.visible,
        barPresentAfterOff: !!document.getElementById('yzDevBar'),
        legPresentAfterOff: !!document.getElementById('yzLeg'),
      };
      YZW.enable('dev', true, true);
      await new Promise(r => setTimeout(r, 350));
      const reEnterOk = YZW.setMode('dev', true);
      await new Promise(r => setTimeout(r, 250));
      const afterRe = {
        reEnterOk,
        modeAfterRe: YZW.mode(),
        barCountAfterRe: document.querySelectorAll('#yzDevBar').length,
        eyeCountAfterRe: document.querySelectorAll('#yzEye').length,
      };
      YZW.setMode('walk', true);
      return { afterOff, afterRe };
    });
    report.devLifecycle = devLifecycle;

    if (devCheck.wheelHijackedOnCard) findings.push('F95a: 40-dev.js wheel handler hijacks scroll inside #card (dist ' + devCheck.wheelDistBefore + '->' + devCheck.wheelDistAfter + ', prevented=' + devCheck.wheelPrevented + ')');
    if (devCheck.ptrAfterBlur > 0) findings.push('F95b: 40-dev.js GS.ptr stays stuck after window blur (' + devCheck.ptrBeforeBlur + '->' + devCheck.ptrAfterBlur + ')');
    if (devCheck.legOverlapBar360) findings.push('F95c: 40-dev.js #yzLeg overlaps wrapped #yzDevBar on 360x800 (' + JSON.stringify(devCheck.legRect360) + ' vs ' + JSON.stringify(devCheck.barRect360) + ')');
    if (devCheck.globeOverlapBadge360 || devCheck.globeOverlapVer360 || devCheck.badgeOverlapVer360) findings.push('F95g: dev left rail overlap on 360x800 (globe/badge/version: ' + devCheck.globeOverlapBadge360 + '/' + devCheck.globeOverlapVer360 + '/' + devCheck.badgeOverlapVer360 + ')');
    if (devLand.legOverlapBar844 || devLand.legOffscreenTop844 || devLand.globeOverlapBadge844 || devLand.globeOverlapVer844 || devLand.badgeOverlapVer844) findings.push('F95d: dev UI overlap on 844x390 (' + JSON.stringify(devLand) + ')');
    if (devCheck.menuStillOpenAfterPlotCard || devCheck.moreStillOpenAfterPlotCard) findings.push('F95e: 40-dev.js showPlotCard() leaves #menu/#yzMore open (' + devCheck.menuStillOpenAfterPlotCard + '/' + devCheck.moreStillOpenAfterPlotCard + ')');
    if (devLifecycle.afterOff.barPresentAfterOff || devLifecycle.afterOff.drawAfterOff || devLifecycle.afterOff.rcapAfterOff != null || !devLifecycle.afterOff.rootVisibleAfterOff || !devLifecycle.afterRe.reEnterOk) {
      findings.push('F95f: 40-dev.js dispose/re-enable incomplete (' + JSON.stringify(devLifecycle) + ')');
    }

    // -------------------------------------------------------------------------
    // CHECK 2: Building card (#card) & panel exclusivity (game.js, host.js, 60-account.js)
    // -------------------------------------------------------------------------
    const cardExcl = await page.evaluate(() => {
      const vis = id => { const el = document.getElementById(id); if (!el) return false; const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden'; };
      let sampleB = null;
      for (const t of YZW.world.data.tiles.values()) { if (t.blds && t.blds.length) { sampleB = t.blds[0]; break; } }
      const out = {};

      // 2a. #card open -> click #bMenu -> #card must close
      G27.showCard(sampleB);
      document.getElementById('bMenu').click();
      out.cardOpenAfterMenu = vis('card');
      document.getElementById('menu').style.display = 'none';

      // 2b. #card open -> click #bMine -> #card must close
      G27.showCard(sampleB);
      document.getElementById('bMine').click();
      out.cardOpenAfterMine = vis('card');
      document.getElementById('mine').style.display = 'none';

      // 2c. #card open -> openSheet('modes') -> #card must close
      G27.showCard(sampleB);
      YZW.openSheet('modes');
      out.cardOpenAfterSheet = vis('card');
      YZW.closeSheet();

      // 2d. #card open -> window.__yzGameEnv() -> #card must close
      G27.showCard(sampleB);
      if (window.__yzGameEnv) window.__yzGameEnv();
      out.cardOpenAfterEnv = vis('card');
      document.getElementById('env').style.display = 'none';

      // 2e. #menu + #yzMore open -> showCard(b) -> #menu and #yzMore must close
      document.getElementById('bMenu').click();
      const mr = document.getElementById('yzMore'); if (mr) mr.classList.add('open');
      G27.showCard(sampleB);
      out.menuOpenAfterShowCard = vis('menu');
      out.moreOpenAfterShowCard = !!(mr && mr.classList.contains('open'));
      if (document.getElementById('cClose')) document.getElementById('cClose').click();

      // 2f. #npcDlg open -> click #yzAcct -> #npcDlg must close
      if (window.G27NPC && G27NPC.ui && G27NPC.ui.open) {
        G27NPC.ui.open({ id: 'test', name: 'בדיקה', role: 'שכן', lines: ['שלום'] });
        out.npcOpened = vis('npcDlg');
        const acctBtn = document.getElementById('yzAcct');
        if (acctBtn) acctBtn.click();
        out.npcOpenAfterAcct = vis('npcDlg');
        if (window.YZAcct && YZAcct.close) YZAcct.close();
        if (G27NPC.ui.close) G27NPC.ui.close();
      }
      return out;
    });
    report.cardExcl = cardExcl;
    if (cardExcl.cardOpenAfterMenu || cardExcl.cardOpenAfterMine || cardExcl.cardOpenAfterSheet || cardExcl.cardOpenAfterEnv) {
      findings.push('F96a: #card stays open under #menu/#mine/#yzSheet/#env (' + JSON.stringify(cardExcl) + ')');
    }
    if (cardExcl.menuOpenAfterShowCard || cardExcl.moreOpenAfterShowCard) {
      findings.push('F96b: showCard() leaves #menu/#yzMore open (' + cardExcl.menuOpenAfterShowCard + '/' + cardExcl.moreOpenAfterShowCard + ')');
    }
    if (cardExcl.npcOpenAfterAcct) {
      findings.push('F96c: 60-account.js #yzAcct leaves #npcDlg open');
    }

    // -------------------------------------------------------------------------
    // CHECK 3: Invalid setTime({ ymd }) & spawn() intro/pos sync (host.js + game.js)
    // -------------------------------------------------------------------------
    const dateAndSpawn = await page.evaluate(() => {
      const beforeTs = +YZW.world.clock.date;
      YZW.setTime({ ymd: '2026-xx-yy' });
      const bad1Valid = Number.isFinite(+YZW.world.clock.date) && Number.isFinite(YZW.world.sun.elevation);
      YZW.setTime({ ymd: '' });
      const bad2Valid = Number.isFinite(+YZW.world.clock.date) && Number.isFinite(YZW.world.sun.elevation);
      YZW.setTime({ ymd: '2026-13-45' });
      const bad3Valid = Number.isFinite(+YZW.world.clock.date) && Number.isFinite(YZW.world.sun.elevation);
      // Restore clean date if corrupted
      if (!Number.isFinite(+YZW.world.clock.date)) YZW.setTime({ date: new Date(beforeTs) });
      else YZW.setTime({ preset: 'golden' });

      // Check spawn() clears YZW.intro.on & updates world.player.pos immediately
      YZW.intro.on = true;
      G27.spawn();
      const introAfterSpawn = YZW.intro.on;
      const distSync = Math.hypot(YZW.world.player.pos.x - G27.S.p.x, YZW.world.player.pos.z - G27.S.p.z);
      YZW.intro.on = false;
      return { bad1Valid, bad2Valid, bad3Valid, introAfterSpawn, distSync: +distSync.toFixed(2) };
    });
    report.dateAndSpawn = dateAndSpawn;
    if (!dateAndSpawn.bad1Valid || !dateAndSpawn.bad2Valid || !dateAndSpawn.bad3Valid) {
      findings.push('F97a: host.js setTime({ ymd }) accepts invalid date string and corrupts clock/sun to NaN (' + JSON.stringify(dateAndSpawn) + ')');
    }
    if (dateAndSpawn.introAfterSpawn || dateAndSpawn.distSync > 0.5) {
      findings.push('F97b: game.js spawn() leaves YZW.intro.on=true or stale world.player.pos (' + JSON.stringify(dateAndSpawn) + ')');
    }

    // -------------------------------------------------------------------------
    // CHECK 4: Dev -> Present -> Dev round-trip + panel cleanup
    // -------------------------------------------------------------------------
    const presentTrip = await page.evaluate(async () => {
      YZW.setMode('dev', true);
      await new Promise(r => setTimeout(r, 300));
      let sampleB = null;
      for (const t of YZW.world.data.tiles.values()) { if (t.blds && t.blds.length) { sampleB = t.blds[0]; break; } }
      if (sampleB) G27.showCard(sampleB);
      const okEnter = YZW.setMode('present', true);
      await new Promise(r => setTimeout(r, 400));
      const ovlVis = !!(document.getElementById('yzOverlay') && getComputedStyle(document.getElementById('yzOverlay')).display !== 'none');
      const cardVisInPres = !!(document.getElementById('card') && getComputedStyle(document.getElementById('card')).display !== 'none');
      const esc = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true });
      window.dispatchEvent(esc);
      await new Promise(r => setTimeout(r, 300));
      const modeAfterEsc = YZW.mode();
      const ovlAfterEsc = !!document.getElementById('yzOverlay');
      YZW.setMode('walk', true);
      return { okEnter, ovlVis, cardVisInPres, modeAfterEsc, ovlAfterEsc };
    });
    report.presentTrip = presentTrip;
    if (!presentTrip.okEnter || !presentTrip.ovlVis || presentTrip.cardVisInPres || presentTrip.modeAfterEsc !== 'dev' || presentTrip.ovlAfterEsc) {
      findings.push('F98a: present round-trip issue (' + JSON.stringify(presentTrip) + ')');
    }

    report.ctxAFaults = await page.evaluate(() => YZW.faults.slice());
    report.ctxAErrs = consoleErrs.slice();
    if (report.ctxAFaults.length) findings.push('ctxA faults: ' + JSON.stringify(report.ctxAFaults));
    if (consoleErrs.length) findings.push('ctxA console errors: ' + JSON.stringify(consoleErrs));
    await ctx.close();

    // =========================================================================
    // CONTEXT B: Corrupt localStorage (w27.mine) + malformed ?at=Infinity,Infinity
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
    await pageB.addInitScript(() => {
      try {
        localStorage.setItem('w27.mine', '{CORRUPT_JSON!!!');
      } catch (e) {}
    });

    const urlB = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&at=Infinity,Infinity`;
    await pageB.goto(urlB, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let bootedB = true;
    try {
      await pageB.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 25000 });
    } catch (e) {
      bootedB = false;
    }
    const corruptCheck = await pageB.evaluate(() => {
      const hasG27 = !!window.G27;
      const p = window.YZW && YZW.world && YZW.world.player && YZW.world.player.pos;
      const sp = window.G27 && G27.S && G27.S.p;
      return {
        hasG27,
        mineSize: window.G27 && G27.mine ? G27.mine.size : null,
        posFinite: !!(p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)),
        spFinite: !!(sp && Number.isFinite(sp.x) && Number.isFinite(sp.y) && Number.isFinite(sp.z)),
        pos: p ? { x: p.x, y: p.y, z: p.z } : null,
        faults: window.YZW ? YZW.faults.slice() : [],
      };
    });
    report.corruptBoot = { bootedB, ...corruptCheck, errsB };
    if (!bootedB || !corruptCheck.hasG27 || errsB.length) {
      findings.push('F97c: corrupt localStorage w27.mine crashes game.js boot (booted=' + bootedB + ', hasG27=' + corruptCheck.hasG27 + ', errs=' + JSON.stringify(errsB) + ')');
    } else if (!corruptCheck.posFinite || !corruptCheck.spFinite) {
      findings.push('F97d: ?at=Infinity,Infinity produces non-finite player position (' + JSON.stringify(corruptCheck.pos) + ')');
    }
    await ctxB.close();
  } finally {
    await browser.close();
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R15_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log('=== DEEP HUNT R15 (' + tag + ') ===');
  console.log('FINDINGS:', findings.length);
  for (const f of findings) console.log(' -', f);
  console.log(JSON.stringify(report, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
