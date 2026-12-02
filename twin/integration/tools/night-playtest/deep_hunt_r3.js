// Deep interactive UI, HUD, camera & overlay bug hunt Round 3 (lane l029, packet 029)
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

    // 1. Big Eye (40-dev.js): search stuck on exit, Escape on search/draw, cam.near/far restore
    const devCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('dev', true);
      await wait(300);
      YZDev.set({ dist: 5000 });
      await wait(250);
      const nearHigh = YZW.world.camera.near;
      // Open search in dev
      document.getElementById('yzSrchB')?.click();
      await wait(120);
      const srchOpen1 = document.getElementById('yzSrch')?.style.display === 'block';
      // Try closing search via Escape
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(120);
      const srchClosedOnEsc = document.getElementById('yzSrch')?.style.display !== 'block';
      // Re-open search, then exit dev and re-enter dev
      if (srchClosedOnEsc) { document.getElementById('yzSrchB')?.click(); await wait(100); }
      YZW.setMode('walk', true);
      // Immediately check camera.near right after dev exit (before game frame overwrites)
      const nearRightAfterExit = YZW.world.camera.near;
      await wait(250);
      YZW.setMode('dev', true);
      await wait(250);
      const srchStuckAfterReenter = document.getElementById('yzSrch')?.style.display === 'block';
      if (srchStuckAfterReenter) document.getElementById('yzSrchB')?.click();
      // Start draw mode and test Escape
      document.getElementById('yzDraw')?.click();
      await wait(100);
      const drawStarted = !!YZDev.D.draw;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(100);
      const drawClosedOnEsc = !YZDev.D.draw;
      if (YZDev.D.draw) document.getElementById('yzDrawX')?.click();
      YZW.setMode('walk', true);
      await wait(200);
      return { nearHigh, nearRightAfterExit, srchOpen1, srchClosedOnEsc, srchStuckAfterReenter, drawStarted, drawClosedOnEsc };
    });
    report.devCheck = devCheck;
    if (!devCheck.srchClosedOnEsc || devCheck.srchStuckAfterReenter || !devCheck.drawClosedOnEsc || devCheck.nearRightAfterExit > 5) {
      findings.push({ id: 'F30-DEV-EXIT-ESC-CAM', detail: devCheck });
    }

    // 2. #env panel Escape key + game.js TEXTAREA keyboard guard
    const envEscCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const bEnv = document.getElementById('bEnv');
      const env = document.getElementById('env');
      bEnv?.click();
      await wait(150);
      const envOpened = env && getComputedStyle(env).display !== 'none';
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(150);
      const envClosedOnEsc = env && getComputedStyle(env).display === 'none';
      if (!envClosedOnEsc && env) env.style.display = 'none';

      // Test typing Digit2 inside a TEXTAREA doesn't switch mode
      YZW.setMode('walk', true);
      await wait(150);
      const ta = document.createElement('textarea');
      document.body.appendChild(ta);
      ta.focus();
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', bubbles: true }));
      await wait(150);
      const modeAfterTextareaDigit2 = YZW.mode();
      ta.remove();
      if (modeAfterTextareaDigit2 !== 'walk') YZW.setMode('walk', true);
      return { envOpened, envClosedOnEsc, modeAfterTextareaDigit2 };
    });
    report.envEscCheck = envEscCheck;
    if (!envEscCheck.envClosedOnEsc || envEscCheck.modeAfterTextareaDigit2 !== 'walk') {
      findings.push({ id: 'F31A-ENV-ESC-AND-TEXTAREA', detail: envEscCheck });
    }

    // 3. Presentation overlay (70-present.js + host.css): Escape close + lab badges hidden during yz-ovl
    const presOverlayCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };
      YZW.setMode('present', true);
      await wait(350);
      const ovlVis = vis('yzOverlay');
      const verVisibleInOvl = vis('yzw-version-badge');
      const spxVisibleInOvl = vis('yzw-spacex-a27-pill');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(250);
      const modeAfterEsc = YZW.mode();
      const closedOnEsc = !vis('yzOverlay') && modeAfterEsc !== 'present';
      if (!closedOnEsc) YZW.setMode('walk', true);
      await wait(200);
      return { ovlVis, verVisibleInOvl, spxVisibleInOvl, modeAfterEsc, closedOnEsc };
    });
    report.presOverlayCheck = presOverlayCheck;
    if (presOverlayCheck.verVisibleInOvl || presOverlayCheck.spxVisibleInOvl || !presOverlayCheck.closedOnEsc) {
      findings.push({ id: 'F31B-PRESENT-OVL-BADGES-ESC', detail: presOverlayCheck });
    }

    // 4. Globe mode (67-globe.js): bus.on('mode') checks e.id (not e.to) + lab badges hidden in globe
    await page.evaluate(() => { YZW.setMode('dev', true); });
    await page.waitForTimeout(250);
    const busyAt50 = await page.evaluate(async () => {
      YZGlobe.enter();
      await new Promise(r => setTimeout(r, 50));
      return YZGlobe.S.busy;
    });
    await page.waitForFunction(() => window.YZGlobe && YZGlobe.stats().on, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(200);
    const globeCheck = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const vis = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };
      const globeOn = YZGlobe.stats().on;
      const verVisibleInGlobe = vis('yzw-version-badge');
      const spxVisibleInGlobe = vis('yzw-spacex-a27-pill');
      YZW.setMode('walk', true);
      await wait(300);
      return { globeOn, verVisibleInGlobe, spxVisibleInGlobe };
    });
    globeCheck.busyAt50 = busyAt50;
    report.globeCheck = globeCheck;
    if (!globeCheck.globeOn || globeCheck.verVisibleInGlobe || globeCheck.spxVisibleInGlobe) {
      findings.push({ id: 'F29-GLOBE-OVL-BADGES', detail: globeCheck });
    }

    // 5. Camera (35-camera.js): cam.near restored when leaving 1st-person (view 0 -> view 1/2) & V key ignored in dev/TEXTAREA
    const camCheck = await page.evaluate(async () => {
      const waitFrames = n => new Promise(r => { const step = k => k <= 0 ? r() : requestAnimationFrame(() => step(k - 1)); step(n); });
      YZW.setMode('walk', true);
      await waitFrames(3);
      YZCam.view = 0; // first person sets cam.near = 0.08
      await waitFrames(3);
      const nearV0 = YZW.world.camera.near;
      YZCam.view = 2; // front view
      await waitFrames(3);
      const nearV2 = YZW.world.camera.near;
      // Switch to dev and press KeyV — should NOT cycle view while in dev
      YZW.setMode('dev', true);
      await waitFrames(2);
      const viewBeforeDevV = YZCam.view;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', code: 'KeyV', bubbles: true }));
      await waitFrames(2);
      const viewAfterDevV = YZCam.view;
      YZCam.view = 0;
      YZW.setMode('walk', true);
      await waitFrames(2);
      return { nearV0, nearV2, viewBeforeDevV, viewAfterDevV };
    });
    report.camCheck = camCheck;
    if (camCheck.nearV2 < 0.2 || camCheck.viewAfterDevV !== camCheck.viewBeforeDevV) {
      findings.push({ id: 'F33-CAMERA-NEAR-AND-DEV-KEYV', detail: camCheck });
    }

    report.faults = await page.evaluate(() => YZW.faults);
    report.consoleErrs = consoleErrs.filter(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED/.test(e));
    await page.close();

    // 6. Multiplayer (?mp=testroom) dialog overflow on landscape 844x390 + Escape close
    const mpPage = await ctx.newPage();
    const mpErrs = [];
    mpPage.on('console', m => { if (m.type() === 'error') mpErrs.push(m.text()); });
    mpPage.on('pageerror', e => mpErrs.push('PAGEERROR: ' + e.message));
    await mpPage.setViewportSize({ width: 844, height: 390 });
    await mpPage.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&mp=testroom&mpsrv=ws://127.0.0.1:1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await mpPage.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && document.getElementById('yzMp'), null, { timeout: 60000 });
    await mpPage.waitForTimeout(800);
    const mpCheck = await mpPage.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const chip = document.getElementById('yzMp');
      const joy = document.getElementById('joy');
      const ov = (a, b) => { if (!a || !b) return false; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.width > 0 && rb.width > 0 && ra.left < rb.right - 1 && ra.right > rb.left + 1 && ra.top < rb.bottom - 1 && ra.bottom > rb.top + 1; };
      const chipHitsJoy = ov(chip, joy);
      chip.click();
      await wait(150);
      const pn = document.getElementById('yzMpP');
      const r = pn.getBoundingClientRect();
      const panelRect = { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), vh: innerHeight };
      const overflowsBottom = r.bottom > innerHeight + 1;
      const chipRect = chip.getBoundingClientRect();
      return { chipRect: { t: Math.round(chipRect.top), b: Math.round(chipRect.bottom) }, chipHitsJoy, panelRect, overflowsBottom };
    });
    await mpPage.screenshot({ path: path.join(SHOTS, `dh3_mp_land_${tag}.jpg`), type: 'jpeg', quality: 75, animations: 'disabled', timeout: 30000 });
    const mpEsc = await mpPage.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const inp = document.getElementById('yzMpN');
      inp?.focus();
      (inp || window).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(150);
      const pn = document.getElementById('yzMpP');
      return { closedOnEsc: !!(pn && pn.hidden) };
    });
    mpCheck.closedOnEsc = mpEsc.closedOnEsc;
    report.mpCheck = mpCheck;
    if (mpCheck.overflowsBottom || mpCheck.chipHitsJoy || !mpCheck.closedOnEsc) {
      findings.push({ id: 'F32-MP-PANEL-OVERFLOW-ESC', detail: mpCheck });
    }
    await mpPage.close();

    report.findings = findings;

    console.log(JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R3_RESULTS.json'), JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
