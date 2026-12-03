// Deep interactive UI, HUD, lifecycle & presentation bug hunt Round 2 (lane l029, packet 029)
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

(async () => {
  const rootDir = path.resolve(__dirname, '../..');
  const { server, port } = await startStaticServer(rootDir);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const findings = [];
  const report = {};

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

    // 1. Avatar style GPU geometry leak check (60-missions-and-avatar-style.js)
    const avatarLeak = await page.evaluate(() => {
      if (!window.ESH27_MissionB || !YZW.world || !YZW.world.renderer) return { skipped: true };
      const r = YZW.world.renderer;
      // render one frame first
      r.render(YZW.world.scene, YZW.world.camera);
      const before = r.info.memory.geometries;
      for (let i = 0; i < 8; i++) {
        ESH27_MissionB.setCharacterStyle(i % 2 === 0 ? 'stylized' : 'realistic');
        r.render(YZW.world.scene, YZW.world.camera);
      }
      const after = r.info.memory.geometries;
      return { before, after, delta: after - before };
    });
    report.avatarLeak = avatarLeak;
    if (!avatarLeak.skipped && avatarLeak.delta > 2) {
      findings.push({ id: 'AVATAR-STYLE-GPU-LEAK', detail: avatarLeak });
    }

    // 2. 2D Map + Map Layers check across viewports
    const mapLayerChecks = [];
    for (const vp of [{ name: '360x800', w: 360, h: 800 }, { name: '412x915', w: 412, h: 915 }, { name: '844x390_land', w: 844, h: 390 }]) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.waitForTimeout(200);
      const res = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const ov = (a, b) => !!(a && b && a.width > 0 && b.width > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
        const rr = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
        YZMap.openMap();
        await wait(200);
        // Open search
        const srchBtn = document.querySelector('#yzMap [data-t="srch"]');
        srchBtn?.click();
        await wait(150);
        const srchEl = document.querySelector('#yzMap .yzS');
        const zmEl = document.querySelector('#yzMap .zm');
        const toolsEl = document.querySelector('#yzMap .yzT');
        const srchRect = rr(srchEl);
        const zmRect = rr(zmEl);
        const toolsRect = rr(toolsEl);
        const overlapZoom = ov(srchEl?.getBoundingClientRect(), zmEl?.getBoundingClientRect());
        const overlapTools = ov(srchEl?.getBoundingClientRect(), toolsEl?.getBoundingClientRect());
        // Close map while search is open, then reopen
        YZMap.close();
        await wait(150);
        YZMap.openMap();
        await wait(150);
        const searchStuckAfterReopen = document.querySelector('#yzMap .yzS')?.style.display === 'block';
        // Clean close search if stuck
        if (searchStuckAfterReopen) srchBtn?.click();
        YZMap.close();
        await wait(100);
        return { srchRect, zmRect, toolsRect, overlapZoom, overlapTools, searchStuckAfterReopen };
      });
      mapLayerChecks.push({ vp: vp.name, ...res });
      if (res.overlapZoom || res.overlapTools || res.searchStuckAfterReopen) {
        findings.push({ id: 'MAP-LAYERS-' + vp.name, detail: res });
      }
    }
    report.mapLayerChecks = mapLayerChecks;

    // Always take verification screenshot of map search on 360x800 + verify lab badges hidden
    await page.setViewportSize({ width: 360, height: 800 });
    const mapBadgesHidden = await page.evaluate(async () => {
      YZMap.openMap();
      await new Promise(r => setTimeout(r, 150));
      document.querySelector('#yzMap [data-t="srch"]')?.click();
      await new Promise(r => setTimeout(r, 100));
      const vis = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };
      return { verHidden: !vis('yzw-version-badge'), spxHidden: !vis('yzw-spacex-a27-pill') };
    });
    report.mapBadgesHidden = mapBadgesHidden;
    if (!mapBadgesHidden.verHidden || !mapBadgesHidden.spxHidden) {
      findings.push({ id: 'MAP-LAB-BADGES-BLEED', detail: mapBadgesHidden });
    }
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOTS, 'dh2_map_srch_after_360.jpg'), type: 'jpeg', quality: 75 });
    await page.evaluate(() => { YZMap.close(); });

    // 3. SpaceX Pill + Drawer & Wanted Badge & Globe UI overlap across viewports
    const hudChecks = [];
    for (const vp of [{ name: '360x800', w: 360, h: 800 }, { name: '412x915', w: 412, h: 915 }, { name: '844x390_land', w: 844, h: 390 }, { name: '768x1024', w: 768, h: 1024 }]) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.waitForTimeout(250);
      const res = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const vis = el => { if (!el) return false; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
        const ov = (a, b) => { if (!vis(a) || !vis(b)) return false; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.left < rb.right - 1 && ra.right > rb.left + 1 && ra.top < rb.bottom - 1 && ra.bottom > rb.top + 1; };
        const rr = el => { if (!vis(el)) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };

        YZW.setMode('walk', true);
        await wait(200);
        if (window.YZWanted) YZWanted.add(120, 'בדיקה');
        await wait(150);

        const pill = document.getElementById('yzw-spacex-a27-pill');
        const drawer = document.getElementById('yzw-spacex-a27-drawer');
        const topEl = document.getElementById('top');
        const mm = document.getElementById('mm');
        const joy = document.getElementById('joy');
        const hudp = document.getElementById('yzHUDp');
        const wanted = document.getElementById('yzWanted');
        const topBtns = [...document.querySelectorAll('#top button, #top .btn, #yzMode, #yzMoreB')].filter(vis);

        const pillHitsTopBtn = topBtns.some(b => ov(pill, b));
        const pillHitsMm = ov(pill, mm);
        const pillHitsJoy = ov(pill, joy);
        const wantedHitsMm = ov(wanted, mm);
        const wantedHitsJoy = ov(wanted, joy);
        const wantedHitsHudp = ov(wanted, hudp);
        const wantedHitsPill = ov(wanted, pill);

        // Open SpaceX drawer
        pill?.click();
        await wait(150);
        const drawerRect = rr(drawer);
        const drawerOutOfView = !!(drawerRect && (drawerRect.l < 0 || drawerRect.r > innerWidth || drawerRect.t < 0 || drawerRect.b > innerHeight));
        // Press Escape to test if drawer closes
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await wait(150);
        const drawerClosedOnEsc = !vis(drawer);
        if (vis(drawer)) pill?.click();
        await wait(100);

        // Check dev mode: wanted vs globeB
        YZW.setMode('dev', true);
        await wait(250);
        const globeB = document.getElementById('yzGlobeB');
        const wantedHitsGlobeB = ov(wanted, globeB);
        const pillHitsGlobeB = ov(pill, globeB);

        // Check globe mode: globeZ vs globeInfo vs pill
        YZW.setMode('globe', true);
        await wait(350);
        const globeZ = document.getElementById('yzGlobeZ');
        const globeInfo = document.getElementById('yzGlobeInfo');
        const globeZHitsInfo = ov(globeZ, globeInfo);
        const globeZHitsPill = ov(globeZ, pill);
        const globeBHitsWanted = ov(globeB, wanted);
        YZW.setMode('walk', true);
        await wait(200);

        // Reset wanted heat
        if (window.YZWanted) { YZWanted.st.heat = 0; YZWanted.st.level = 0; if (YZWanted.el) YZWanted.el.hidden = true; }

        return {
          pillRect: rr(pill),
          wantedRect: rr(wanted),
          drawerRect,
          pillHitsTopBtn, pillHitsMm, pillHitsJoy,
          wantedHitsMm, wantedHitsJoy, wantedHitsHudp, wantedHitsPill,
          wantedHitsGlobeB, pillHitsGlobeB,
          drawerOutOfView, drawerClosedOnEsc,
          globeZHitsInfo, globeZHitsPill, globeBHitsWanted,
        };
      });
      hudChecks.push({ vp: vp.name, ...res });
      const badKeys = ['pillHitsTopBtn', 'pillHitsMm', 'pillHitsJoy', 'wantedHitsMm', 'wantedHitsJoy', 'wantedHitsHudp', 'wantedHitsPill', 'wantedHitsGlobeB', 'pillHitsGlobeB', 'drawerOutOfView', 'globeZHitsInfo', 'globeZHitsPill', 'globeBHitsWanted'].filter(k => res[k]);
      if (badKeys.length || !res.drawerClosedOnEsc) {
        findings.push({ id: 'HUD-R2-' + vp.name, badKeys, drawerClosedOnEsc: res.drawerClosedOnEsc, detail: res });
      }
    }
    report.hudChecks = hudChecks;

    // 4. Globe fade stuck test when exiting globe mid-fade
    const globeFadeTest = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('dev', true);
      await wait(250);
      YZGlobe.enter();
      await wait(120); // mid-fade!
      // Force exit to walk while fading
      YZW.setMode('walk', true);
      await wait(500);
      const fade = document.getElementById('yzGlobeFade');
      const fadeOp = fade ? parseFloat(fade.style.opacity || '0') : 0;
      const fadeDisp = fade ? fade.style.display : 'none';
      const modeAfter = YZW.mode();
      // Reset fade if stuck so subsequent checks aren't blacked out
      const stuck = fadeDisp !== 'none' && fadeOp > 0.05;
      if (fade && stuck) { fade.style.opacity = '0'; fade.style.display = 'none'; }
      return { modeAfter, fadeOp, fadeDisp, stuck };
    });
    report.globeFadeTest = globeFadeTest;
    if (globeFadeTest.stuck || globeFadeTest.modeAfter !== 'walk') {
      findings.push({ id: 'GLOBE-FADE-STUCK', detail: globeFadeTest });
    }

    // 5. #menu Escape key check
    const menuEscTest = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const mBtn = document.getElementById('menuBtn') || document.querySelector('[aria-label*="תפריט"]');
      const m = document.getElementById('menu');
      if (!m || !mBtn) return { skipped: true };
      mBtn.click();
      await wait(150);
      const opened = getComputedStyle(m).display !== 'none';
      const hasGatesRow = !!m.querySelector('#yzGatesRow');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(150);
      const closedOnEsc = getComputedStyle(m).display === 'none';
      if (!closedOnEsc) m.style.display = 'none';
      return { opened, hasGatesRow, closedOnEsc };
    });
    report.menuEscTest = menuEscTest;
    if (!menuEscTest.skipped && menuEscTest.opened && !menuEscTest.closedOnEsc) {
      findings.push({ id: 'MENU-NO-ESC', detail: menuEscTest });
    }

    // 6. Presentation mode (?pres=1) smoke test
    const presPage = await ctx.newPage();
    const presErrs = [];
    presPage.on('console', m => { if (m.type() === 'error') presErrs.push(m.text()); });
    presPage.on('pageerror', e => presErrs.push('PAGEERROR: ' + e.message));
    await presPage.setViewportSize({ width: 412, height: 915 });
    await presPage.goto(`http://127.0.0.1:${port}/world/index.html?pres=1&tier=medium&nat=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await presPage.waitForFunction(() => !!document.getElementById('yzGoDev'), null, { timeout: 60000 });
    await presPage.waitForTimeout(300);
    const presBefore = await presPage.evaluate(() => {
      const vis = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };
      return {
        yzPres: !!window.YZ_PRES,
        goDevText: document.getElementById('yzGoDev')?.textContent?.trim(),
        pillHidden: !vis('yzw-spacex-a27-pill'),
        verHidden: !vis('yzw-version-badge'),
      };
    });
    await presPage.click('#yzGoDev');
    await presPage.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await presPage.waitForTimeout(1000);
    const presAfter = await presPage.evaluate(() => ({
      mode: YZW.mode(),
      faults: YZW.faults.length,
    }));
    const realPresErrs = presErrs.filter(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/.test(e));
    report.presTest = { presBefore, presAfter, realPresErrs, offlineNetErrs: presErrs.length - realPresErrs.length };
    if (realPresErrs.length || presAfter.faults > 0 || !presBefore.pillHidden || !presBefore.verHidden) {
      findings.push({ id: 'PRES-MODE', detail: report.presTest });
    }
    await presPage.close();

    const faults = await page.evaluate(() => YZW.faults);
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    report.findings = findings;

    console.log(JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R2_RESULTS.json'), JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
