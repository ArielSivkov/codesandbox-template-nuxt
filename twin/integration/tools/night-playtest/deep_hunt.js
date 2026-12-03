// Deep interactive UI & mode-transition bug hunt (lane l029, packet 029)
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

    // 1. Keyboard mode switching test (Digit5 = drone, Digit3 = heli, Digit4 = jetpack, Digit1 = walk)
    const kbTest = await page.evaluate(async () => {
      const waitFrames = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
      const snap = tag => ({
        tag,
        gameMode: G27.S.mode,
        yzwMode: YZW.mode(),
        bodyMode: document.body.dataset.yzMode,
        hAltU: document.getElementById('hAltU')?.textContent?.trim(),
        hAlt: document.getElementById('hAlt')?.textContent?.trim(),
      });
      const out = [snap('init_walk')];
      for (const [key, code, label] of [['5', 'Digit5', 'key5_drone'], ['3', 'Digit3', 'key3_heli'], ['4', 'Digit4', 'key4_jetpack'], ['1', 'Digit1', 'key1_walk']]) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key, code, bubbles: true }));
        await waitFrames(3);
        out.push(snap(label));
      }
      // Also test switching from plugin mode (spaceship) directly via Digit2 (car)
      YZW.setMode('spaceship', true);
      await waitFrames(3);
      out.push(snap('in_spaceship'));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { key: '2', code: 'Digit2', bubbles: true }));
      await waitFrames(3);
      out.push(snap('spaceship_to_key2_car'));
      YZW.setMode('walk', true);
      await waitFrames(2);
      return out;
    });
    report.kbTest = kbTest;
    for (const s of kbTest) {
      if (s.tag.startsWith('key') && ['drone', 'heli', 'jetpack'].includes(s.yzwMode)) {
        if (s.bodyMode !== s.yzwMode || !s.hAltU?.includes('מעל הקרקע')) {
          findings.push({ id: 'KB-DESYNC', detail: s });
        }
      }
      if (s.tag === 'spaceship_to_key2_car' && (s.yzwMode !== s.bodyMode || s.yzwMode !== 'car')) {
        findings.push({ id: 'KB-PLUGIN-EXIT-DESYNC', detail: s });
      }
    }

    // 2. Aviation cam.far / fog / hiRadius leak test
    const avTest = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const snap = tag => ({
        tag,
        mode: YZW.mode(),
        camFar: YZW.world.camera.far,
        fogNear: YZW.world.scene.fog?.near,
        fogFar: YZW.world.scene.fog?.far,
        hiRadius: YZW.world.data.W.hiRadius,
        posY: +G27.S.p.y.toFixed(1),
        playerVis: YZW.world.scene.getObjectByName('player')?.visible,
      });
      YZW.setMode('walk', true);
      await wait(300);
      const before = snap('before_av');
      YZW.setMode('spaceship', true);
      await wait(400);
      const during = snap('during_ship');
      YZW.setMode('walk', true);
      await wait(600);
      const after = snap('after_walk');
      return { before, during, after };
    });
    report.avTest = avTest;
    if (Math.abs(avTest.after.camFar - avTest.before.camFar) > 100 || Math.abs((avTest.after.fogFar || 0) - (avTest.before.fogFar || 0)) > 100) {
      findings.push({ id: 'AV-FOG-CAMFAR-LEAK', detail: avTest });
    }

    // 3. 2D Map (64-map.js) open, pick point inside Ashdod, teleport & eye mode
    const mapTest = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const p0 = { x: +G27.S.p.x.toFixed(1), z: +G27.S.p.z.toFixed(1) };
      document.getElementById('mm')?.click();
      await wait(300);
      const opened = document.getElementById('yzMap')?.classList.contains('open');
      // Pick a nearby Ashdod point (lat/lon +0.001)
      const me = YZMap.sceneToLL(G27.S.p.x, G27.S.p.z);
      YZMap.choose({ lat: me.lat + 0.0008, lon: me.lon + 0.0005 });
      await wait(200);
      const pkVis = document.querySelector('#yzMap .pk')?.style.display === 'block';
      const goDisabled = document.getElementById('yzMapGo')?.disabled;
      document.getElementById('yzMapGo')?.click();
      await wait(300);
      const closedAfterGo = !document.getElementById('yzMap')?.classList.contains('open');
      const p1 = { x: +G27.S.p.x.toFixed(1), z: +G27.S.p.z.toFixed(1) };
      const distMoved = +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1);
      // Test Eye button from map
      YZMap.openMap();
      await wait(200);
      YZMap.choose({ lat: me.lat, lon: me.lon });
      await wait(150);
      document.getElementById('yzMapEye')?.click();
      await wait(350);
      const eyeMode = YZW.mode();
      YZW.setMode('walk', true);
      await wait(250);
      return { opened, pkVis, goDisabled, closedAfterGo, distMoved, eyeMode };
    });
    report.mapTest = mapTest;
    if (!mapTest.opened || !mapTest.closedAfterGo || mapTest.distMoved < 20 || mapTest.eyeMode !== 'dev') {
      findings.push({ id: 'MAP-FLOW', detail: mapTest });
    }

    // 4. Account panel (60-account.js): double-open cam0 corruption, Escape key, close restore
    const acctTest = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const camStart = window.YZCam ? YZCam.view : null;
      const b = document.getElementById('yzAcct');
      b?.click();
      await wait(150);
      const open1 = !document.getElementById('yzAcctP')?.hidden;
      const camDuring1 = window.YZCam ? YZCam.view : null;
      const cam0After1 = window.YZAcct ? YZAcct.cam0 : null;
      // Double-click open while already open (must NOT overwrite cam0!)
      b?.click();
      await wait(150);
      const cam0AfterDouble = window.YZAcct ? YZAcct.cam0 : null;
      // Press Escape (must close AND restore cam0!)
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await wait(150);
      const closedOnEsc = !!document.getElementById('yzAcctP')?.hidden;
      const camAfterEsc = window.YZCam ? YZCam.view : null;
      // Re-open and close via X button
      b?.click();
      await wait(150);
      document.querySelector('#yzAcctP [data-a="close"]')?.click();
      await wait(150);
      const closedOnX = !!document.getElementById('yzAcctP')?.hidden;
      const camEnd = window.YZCam ? YZCam.view : null;
      if (window.YZCam && camStart != null) YZCam.view = camStart;
      return { camStart, open1, camDuring1, cam0After1, cam0AfterDouble, closedOnEsc, camAfterEsc, closedOnX, camEnd };
    });
    report.acctTest = acctTest;
    if (!acctTest.closedOnEsc || acctTest.camAfterEsc !== acctTest.camStart || acctTest.camEnd !== acctTest.camStart || acctTest.cam0AfterDouble !== acctTest.camStart) {
      findings.push({ id: 'ACCT-ESC-OR-CAM0', detail: acctTest });
    }

    // 5. Present overlay mode (70-present.js)
    const presentTest = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const hasPresent = YZW.modes().find(m => m.id === 'present');
      if (!hasPresent || !hasPresent.available) return { available: false, why: hasPresent?.why };
      YZW.setMode('present', true);
      await wait(1200);
      const ovl = document.getElementById('yzOverlay');
      const btn = document.getElementById('yzOvX');
      const pausedDuring = YZW.paused;
      const btnRect = btn ? btn.getBoundingClientRect().toJSON() : null;
      btn?.click();
      await wait(300);
      const ovlAfter = !!document.getElementById('yzOverlay');
      const modeAfter = YZW.mode();
      const pausedAfter = YZW.paused;
      return { available: true, hasOvl: !!ovl, pausedDuring, btnRect, ovlAfter, modeAfter, pausedAfter };
    });
    report.presentTest = presentTest;
    if (presentTest.available && (presentTest.ovlAfter || presentTest.pausedAfter || !presentTest.btnRect || presentTest.btnRect.width < 20)) {
      findings.push({ id: 'PRESENT-OVERLAY', detail: presentTest });
    }

    // 6. Sheet (#yzSheet) Escape key & all 4 tabs + #yzMore drawer clipping check on 360x800 and 844x390
    const uiChecks = [];
    for (const vp of [{ name: '360x800', w: 360, h: 800 }, { name: '412x915', w: 412, h: 915 }, { name: '844x390_land', w: 844, h: 390 }]) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.waitForTimeout(300);

      // Check #yzMore drawer open
      const moreRes = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const b = document.getElementById('yzMoreB');
        const m = document.getElementById('yzMore');
        if (!m.classList.contains('open')) b.click();
        await wait(200);
        const mr = m.getBoundingClientRect();
        const mmr = document.getElementById('mm')?.getBoundingClientRect();
        const overlapMm = !!(mmr && mr.left < mmr.right && mr.right > mmr.left && mr.top < mmr.bottom && mr.bottom > mmr.top);
        const overflowScreen = mr.left < 0 || mr.right > innerWidth || mr.bottom > innerHeight;
        const clippedBtns = [...m.querySelectorAll('button')].filter(x => x.scrollWidth > x.clientWidth + 4).map(x => ({ id: x.id, text: (x.textContent + ' ' + (x.dataset.name || '')).trim(), sw: x.scrollWidth, cw: x.clientWidth }));
        return { mr: { l: Math.round(mr.left), r: Math.round(mr.right), t: Math.round(mr.top), b: Math.round(mr.bottom), w: Math.round(mr.width), h: Math.round(mr.height) }, overlapMm, overflowScreen, clippedBtns };
      });
      if (vp.name === '360x800' || vp.name === '412x915' || vp.name === '844x390_land') {
        await page.screenshot({ path: path.join(SHOTS, `dh_more_after_${vp.name}.jpg`), type: 'jpeg', quality: 75 });
      }
      await page.evaluate(() => {
        const m = document.getElementById('yzMore');
        if (m && m.classList.contains('open')) document.getElementById('yzMoreB')?.click();
      });

      // Check #yzSheet Escape key
      const sheetRes = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        YZW.openSheet('modes');
        await wait(150);
        const open1 = document.getElementById('yzSheet')?.style.display === 'block';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await wait(150);
        const closedOnEsc = document.getElementById('yzSheet')?.style.display === 'none';
        YZW.closeSheet();
        return { open1, closedOnEsc };
      });

      // Check #yzDevBar in dev mode
      const devRes = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        YZW.setMode('dev', true);
        await wait(350);
        const bar = document.getElementById('yzDevBar');
        const br = bar ? bar.getBoundingClientRect() : null;
        const top = document.getElementById('top')?.getBoundingClientRect();
        const mm = document.getElementById('mm')?.getBoundingClientRect();
        const overlapTop = !!(br && top && br.left < top.right && br.right > top.left && br.top < top.bottom && br.bottom > top.top);
        const overlapMm = !!(br && mm && br.left < mm.right && br.right > mm.left && br.top < mm.bottom && br.bottom > mm.top);
        const outOfView = !!(br && (br.bottom > innerHeight + 2 || br.top < -2));
        return { hasBar: !!bar, br: br ? { l: Math.round(br.left), r: Math.round(br.right), t: Math.round(br.top), b: Math.round(br.bottom) } : null, overlapTop, overlapMm, outOfView };
      });
      if (vp.name === '844x390_land') {
        await page.screenshot({ path: path.join(SHOTS, `dh_dev_${vp.name}.jpg`), type: 'jpeg', quality: 75 });
      }
      await page.evaluate(() => YZW.setMode('walk', true));
      await page.waitForTimeout(200);

      uiChecks.push({ vp: vp.name, moreRes, sheetRes, devRes });
      if (moreRes.overlapMm || moreRes.overflowScreen || moreRes.clippedBtns.length) findings.push({ id: 'MORE-LAYOUT-' + vp.name, detail: moreRes });
      if (vp.name === '412x915' && !sheetRes.closedOnEsc) findings.push({ id: 'SHEET-NO-ESC', detail: sheetRes });
      if (devRes.overlapTop || devRes.overlapMm || devRes.outOfView) findings.push({ id: 'DEVBAR-' + vp.name, detail: devRes });
    }
    report.uiChecks = uiChecks;

    // 7. Check faults & console errors
    const faults = await page.evaluate(() => YZW.faults);
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    report.findings = findings;

    console.log(JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_RESULTS.json'), JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
