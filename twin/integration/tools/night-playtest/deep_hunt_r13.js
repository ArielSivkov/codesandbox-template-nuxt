// Deep interactive bug hunt Round 13 (lane l029 — Block 10)
// Targets areas r1-r12 did not cover:
// 1. Tab hidden/visible resume & blur input cleanup (js/game.js, 67-globe.js, 64-map.js):
//    stuck keyboard/joystick/action buttons/drags on visibilitychange or blur
// 2. Long session after 30-min idle (host/host.js, 62-telemetry.js):
//    stale real-time clock on tab resume, fps/autoQuality spike on large dt gap, telemetry sampling while hidden
// 3. Device rotation (360x800 <-> 844x390) mid-mode-switch & overlays (67-globe.js, 69-compare.js, 64-map.js, game.js):
//    canvas & camera.aspect sync, #yzGlobeZ vs #yzGlobeInfo overlap in 844x390 landscape, #yzCmpSet overlap after rotate
// 4. Offline & slow-network load / mid-session 503 resilience (20-weather.js, 64-map.js, game.js, host.js):
//    slow tile load, aborted external weather/OSM requests, offline event -> 0 faults & 0 unhandled errors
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

function startStaticServer(rootDir, opts = {}) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      const send = () => {
        fs.stat(full, (err, st) => {
          if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
          const ext = path.extname(full).toLowerCase();
          res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
          fs.createReadStream(full).pipe(res);
        });
      };
      if (opts.tileDelayMs && rel.includes('tiles/')) setTimeout(send, opts.tileDelayMs);
      else send();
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
  const { server: slowServer, port: slowPort } = await startStaticServer(rootDir, { tileDelayMs: 180 });
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const findings = [];
  const report = { tag };

  try {
    // =========================================================================
    // CONTEXT A: Tab hidden/visible, 30-min idle simulation, Device rotation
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

    const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&p=r13test&tel=http://127.0.0.1:${port}/noop-tel`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZGlobe && window.YZCompare && window.YZMap, null, { timeout: 60000 });
    await page.waitForTimeout(1200);

    // -------------------------------------------------------------------------
    // 1. Tab hidden/visible resume & blur input cleanup (game.js, globe, map)
    // -------------------------------------------------------------------------
    const visInputRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const setHidden = (val) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => val });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (val ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      const restoreHidden = () => {
        delete document.hidden;
        delete document.visibilityState;
        document.dispatchEvent(new Event('visibilitychange'));
      };

      // Simulate held keyboard + touch joystick + action button #bA
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true }));
      const joy = document.getElementById('joy');
      const jr = joy.getBoundingClientRect();
      joy.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 11, clientX: jr.left + jr.width / 2, clientY: jr.top + jr.height / 2, bubbles: true }));
      joy.dispatchEvent(new PointerEvent('pointermove', { pointerId: 11, clientX: jr.left + jr.width / 2, clientY: jr.top + 4, bubbles: true }));
      const bA = document.getElementById('bA');
      bA.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 12, bubbles: true }));
      await wait(120);

      const beforeHide = {
        keys: G27.input.keys.size,
        joy: !!G27.input.joy,
        y: +G27.input.y.toFixed(2),
        up: !!G27.input.up,
        bAHold: bA.classList.contains('hold'),
      };

      // Tab becomes hidden (no keyup / pointerup arrives — typical mobile lock/tab switch!)
      setHidden(true);
      await wait(120);
      const afterHide = {
        keys: G27.input.keys.size,
        joy: !!G27.input.joy,
        x: +G27.input.x.toFixed(2),
        y: +G27.input.y.toFixed(2),
        up: !!G27.input.up,
        down: !!G27.input.down,
        bAHold: bA.classList.contains('hold'),
      };

      // Also test blur while holding joystick + #bB
      restoreHidden();
      await wait(80);
      joy.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 13, clientX: jr.left + jr.width / 2, clientY: jr.top + jr.height / 2, bubbles: true }));
      joy.dispatchEvent(new PointerEvent('pointermove', { pointerId: 13, clientX: jr.left + jr.width - 2, clientY: jr.top + jr.height / 2, bubbles: true }));
      const bB = document.getElementById('bB');
      bB.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 14, bubbles: true }));
      await wait(80);
      window.dispatchEvent(new Event('blur'));
      await wait(80);
      const afterBlur = {
        keys: G27.input.keys.size,
        joy: !!G27.input.joy,
        x: +G27.input.x.toFixed(2),
        down: !!G27.input.down,
        bBHold: bB.classList.contains('hold'),
      };

      // Clean up if still stuck so later tests aren't polluted
      joy.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 11, bubbles: true }));
      joy.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 13, bubbles: true }));
      bA.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 12, bubbles: true }));
      bB.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 14, bubbles: true }));
      G27.input.keys.clear();

      return { beforeHide, afterHide, afterBlur };
    });
    report.visInputRes = visInputRes;
    if (visInputRes.afterHide.keys > 0 || visInputRes.afterHide.joy || visInputRes.afterHide.y !== 0 || visInputRes.afterHide.up || visInputRes.afterHide.bAHold) {
      findings.push(`F88: controls remain stuck after visibilitychange hidden (${JSON.stringify(visInputRes.afterHide)})`);
    }
    if (visInputRes.afterBlur.joy || visInputRes.afterBlur.x !== 0 || visInputRes.afterBlur.down || visInputRes.afterBlur.bBHold) {
      findings.push(`F88: touch joystick/action button remain stuck after window blur (${JSON.stringify(visInputRes.afterBlur)})`);
    }

    // -------------------------------------------------------------------------
    // 2. Long session / 30-min idle resume (real clock resync + telemetry hidden pause)
    // -------------------------------------------------------------------------
    const idle30mRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const setHidden = (val) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => val });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (val ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      const restoreHidden = () => {
        delete document.hidden;
        delete document.visibilityState;
        document.dispatchEvent(new Event('visibilitychange'));
      };

      // Put world clock into real-time mode, then simulate 30 min stale date while tab was hidden
      YZW.setTime({ preset: 'now' });
      await wait(100);
      setHidden(true);
      const staleMs = Date.now() - 30 * 60 * 1000;
      YZW.world.clock.date = new Date(staleMs);

      // Check telemetry (62-telemetry.js) does not push sample events while hidden
      const tel = window.__w27tel;
      const sampleCountAtHide = tel ? tel.ev.filter(e => e.k === 's').length : -1;
      await wait(2400);
      const sampleCountAfterHiddenWait = tel ? tel.ev.filter(e => e.k === 's').length : -1;

      // Resume tab after 30 min idle
      restoreHidden();
      await wait(250);
      const driftSecAfterResume = Math.abs(Date.now() - (+YZW.world.clock.date)) / 1000;
      const fpsAfterResume = YZW.world.stats.fps;
      const pos = YZW.world.player.pos;
      const posFinite = Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z);

      return {
        clockReal: YZW.world.clock.real,
        driftSecAfterResume: +driftSecAfterResume.toFixed(1),
        fpsFinite: Number.isFinite(fpsAfterResume) && fpsAfterResume > 0,
        fpsAfterResume: +fpsAfterResume.toFixed(1),
        posFinite,
        telPresent: !!tel,
        telSamplesAddedWhileHidden: tel ? (sampleCountAfterHiddenWait - sampleCountAtHide) : 0,
      };
    });
    report.idle30mRes = idle30mRes;
    if (idle30mRes.clockReal && idle30mRes.driftSecAfterResume > 5) {
      findings.push(`F89: real-time clock stayed stale by ${idle30mRes.driftSecAfterResume}s after 30-min idle tab resume`);
    }
    if (idle30mRes.telPresent && idle30mRes.telSamplesAddedWhileHidden > 0) {
      findings.push(`F89: 62-telemetry.js kept sampling while tab hidden (+${idle30mRes.telSamplesAddedWhileHidden} idle samples)`);
    }
    if (!idle30mRes.fpsFinite || !idle30mRes.posFinite) {
      findings.push(`F89: non-finite fps/pos after idle resume (${JSON.stringify(idle30mRes)})`);
    }

    // -------------------------------------------------------------------------
    // 3. Device rotation (360x800 <-> 844x390) mid-mode-switch & overlays
    // -------------------------------------------------------------------------
    // 3a. Rotate mid walk->car->drone
    await page.evaluate(() => YZW.setMode('car', true));
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(350);
    await page.evaluate(() => YZW.setMode('drone', true));
    await page.setViewportSize({ width: 360, height: 800 });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(350);
    const midSwitchRot = await page.evaluate(() => {
      const sz = YZW.world.renderer.getSize(new THREE.Vector2());
      const p = YZW.world.player.pos;
      return {
        mode: YZW.mode(),
        w: innerWidth, h: innerHeight,
        rw: Math.round(sz.x), rh: Math.round(sz.y),
        aspectDiff: +Math.abs(YZW.world.camera.aspect - (innerWidth / innerHeight)).toFixed(3),
        posFinite: Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z),
      };
    });
    await page.evaluate(() => YZW.setMode('walk', true));
    await page.waitForTimeout(200);

    // 3b. Globe mode rotated to 844x390 landscape (check #yzGlobeZ vs #yzGlobeInfo overlap + canvas/aspect + stuck pointers)
    await page.evaluate(() => YZW.setMode('globe', true));
    await page.waitForFunction(() => window.YZGlobe && YZGlobe.stats().on, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(500);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOTS, `dh13_globe_844_${tag}.jpg`), type: 'jpeg', quality: 75 });
    const globeRotRes = await page.evaluate(async () => {
      const ov = (a, b) => a && b && a.width > 1 && b.width > 1 && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
      const rB = document.getElementById('yzGlobeB')?.getBoundingClientRect();
      const rZ = document.getElementById('yzGlobeZ')?.getBoundingClientRect();
      const rI = document.getElementById('yzGlobeInfo')?.getBoundingClientRect();
      const rC = document.getElementById('yzGlobeCv')?.getBoundingClientRect();
      // Test stuck pointer on globe during blur/visibilitychange
      const cv = document.getElementById('yzGlobeCv');
      if (cv) cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 31, clientX: 200, clientY: 180, bubbles: true }));
      const ptrBeforeBlur = YZGlobe.S.ptr ? YZGlobe.S.ptr.size : 0;
      window.dispatchEvent(new Event('blur'));
      await new Promise(r => setTimeout(r, 80));
      const ptrAfterBlur = YZGlobe.S.ptr ? YZGlobe.S.ptr.size : 0;
      if (YZGlobe.S.ptr) YZGlobe.S.ptr.clear();
      return {
        on: YZGlobe.stats().on,
        cvW: rC ? Math.round(rC.width) : 0, cvH: rC ? Math.round(rC.height) : 0,
        aspectDiff: YZGlobe.S.cam ? +Math.abs(YZGlobe.S.cam.aspect - (innerWidth / innerHeight)).toFixed(3) : 99,
        zBottom: rZ ? Math.round(rZ.bottom) : 0,
        infoTop: rI ? Math.round(rI.top) : 0,
        zOverlapsInfo: ov(rZ, rI),
        bOverlapsInfo: ov(rB, rI),
        zClipsViewport: rZ ? (rZ.bottom > innerHeight) : false,
        ptrBeforeBlur,
        ptrAfterBlur,
      };
    });
    await page.evaluate(() => YZW.setMode('walk', true));
    await page.waitForTimeout(300);

    // 3c. Compare mode open settings, rotate 844x390 -> 360x800 -> 844x390, exit compare
    await page.setViewportSize({ width: 360, height: 800 });
    await page.evaluate(() => YZW.setMode('compare', true));
    await page.waitForTimeout(450);
    await page.evaluate(() => { const b = document.getElementById('yzCmpSetB'); if (b) b.click(); });
    await page.waitForTimeout(200);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, `dh13_cmp_844_${tag}.jpg`), type: 'jpeg', quality: 75 });
    const cmpRotRes = await page.evaluate(() => {
      const rTop = document.getElementById('yzCmpTop')?.getBoundingClientRect();
      const rSet = document.getElementById('yzCmpSet')?.getBoundingClientRect();
      const rBot = document.getElementById('yzCmpBot')?.getBoundingClientRect();
      const sz = YZW.world.renderer.getSize(new THREE.Vector2());
      return {
        topBottom: rTop ? Math.round(rTop.bottom) : 0,
        setTop: rSet ? Math.round(rSet.top) : 0,
        setBottom: rSet ? Math.round(rSet.bottom) : 0,
        botTop: rBot ? Math.round(rBot.top) : 0,
        setOverlapsTop: !!(rTop && rSet && rSet.top < rTop.bottom),
        setClipsViewport: !!(rSet && rSet.bottom > innerHeight + 1),
        rw: Math.round(sz.x), rh: Math.round(sz.y),
        aspectDiff: +Math.abs(YZW.world.camera.aspect - (sz.x / Math.max(1, sz.y))).toFixed(3),
      };
    });
    await page.evaluate(() => YZW.setMode('walk', true));
    await page.waitForTimeout(300);
    const afterCmpExit = await page.evaluate(() => {
      const sz = YZW.world.renderer.getSize(new THREE.Vector2());
      return { w: innerWidth, h: innerHeight, rw: Math.round(sz.x), rh: Math.round(sz.y), mode: YZW.mode() };
    });

    // 3d. 2D map stuck pointers on blur/visibilitychange + resize
    const mapBlurRes = await page.evaluate(async () => {
      YZMap.openMap();
      await new Promise(r => setTimeout(r, 150));
      const cv = document.querySelector('#yzMap canvas');
      if (cv) cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 41, clientX: 150, clientY: 150, bubbles: true }));
      const ptrBefore = YZMap.ptrs ? YZMap.ptrs.size : 0;
      window.dispatchEvent(new Event('blur'));
      await new Promise(r => setTimeout(r, 80));
      const ptrAfter = YZMap.ptrs ? YZMap.ptrs.size : 0;
      YZMap.close();
      return { ptrBefore, ptrAfter };
    });

    report.rotRes = { midSwitchRot, globeRotRes, cmpRotRes, afterCmpExit, mapBlurRes };
    if (!midSwitchRot.posFinite || midSwitchRot.rw !== midSwitchRot.w || midSwitchRot.rh !== midSwitchRot.h || midSwitchRot.aspectDiff > 0.05) {
      findings.push(`F90: renderer/camera mismatch after mid-mode-switch rotation (${JSON.stringify(midSwitchRot)})`);
    }
    if (globeRotRes.on && (globeRotRes.zOverlapsInfo || globeRotRes.bOverlapsInfo || globeRotRes.zClipsViewport || globeRotRes.aspectDiff > 0.05)) {
      findings.push(`F90: globe landscape 844x390 layout/aspect issue (zOverlapsInfo=${globeRotRes.zOverlapsInfo}, bOverlapsInfo=${globeRotRes.bOverlapsInfo}, zClips=${globeRotRes.zClipsViewport}, zBot=${globeRotRes.zBottom}, infoTop=${globeRotRes.infoTop}, aspectDiff=${globeRotRes.aspectDiff})`);
    }
    if (globeRotRes.ptrBeforeBlur > 0 && globeRotRes.ptrAfterBlur > 0) {
      findings.push(`F90: YZGlobe pointers remain stuck after blur (${globeRotRes.ptrBeforeBlur}->${globeRotRes.ptrAfterBlur})`);
    }
    if (cmpRotRes.setOverlapsTop || cmpRotRes.setClipsViewport || cmpRotRes.aspectDiff > 0.05) {
      findings.push(`F90: compare landscape 844x390 layout/aspect issue (${JSON.stringify(cmpRotRes)})`);
    }
    if (afterCmpExit.rw !== afterCmpExit.w || afterCmpExit.rh !== afterCmpExit.h) {
      findings.push(`F90: renderer size not restored to rotated viewport after compare exit (${JSON.stringify(afterCmpExit)})`);
    }
    if (mapBlurRes.ptrBefore > 0 && mapBlurRes.ptrAfter > 0) {
      findings.push(`F90: YZMap pointers remain stuck after blur (${mapBlurRes.ptrBefore}->${mapBlurRes.ptrAfter})`);
    }

    report.ctxAFaults = await page.evaluate(() => (YZW.faults || []).map(f => `${f.id}/${f.phase}:${f.msg}`));
    await ctx.close();

    // =========================================================================
    // CONTEXT B: Slow-network (180ms tile delay) + Offline / 503 external APIs
    // =========================================================================
    const ctxB = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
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
      if (u.startsWith(`http://127.0.0.1:${slowPort}/`) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('internetdisconnected');
    });

    const t0 = Date.now();
    await pageB.goto(`http://127.0.0.1:${slowPort}/world/index.html?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await pageB.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    const slowLoadMs = Date.now() - t0;
    await pageB.waitForTimeout(1000);

    const offlineRes = await pageB.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      window.dispatchEvent(new Event('offline'));
      // Trigger live weather while offline (must fall back cleanly to preset, 0 faults)
      YZW.world.weather.mode = 'live';
      YZW.bus.emit('weather-mode', 'live');
      await wait(1200);
      const wxStatus = YZW.world.weather.liveStatus || YZW.world.weather.status;
      // Open 2D map while OSM tiles are offline (must not fault or crash)
      if (window.YZMap) {
        YZMap.openMap();
        await wait(400);
        YZMap.close();
      }
      const p = YZW.world.player.pos;
      return {
        posFinite: Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z),
        wxStatus,
        faults: (YZW.faults || []).map(f => `${f.id}/${f.phase}:${f.msg}`),
      };
    });
    await ctxB.close();

    report.offlineRes = { slowLoadMs, ...offlineRes, errsB };
    if (!offlineRes.posFinite || offlineRes.faults.length > 0 || errsB.length > 0) {
      findings.push(`F91: offline/slow-network error (posFinite=${offlineRes.posFinite}, faults=${offlineRes.faults.length}, errs=${errsB.length})`);
    }
    if (report.ctxAFaults.length > 0 || consoleErrs.length > 0) {
      findings.push(`Console/faults in Context A: faults=${report.ctxAFaults.length}, consoleErrs=${consoleErrs.length}`);
    }

    report.consoleErrs = consoleErrs;
    report.findings = findings;
    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R13_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
    slowServer.close();
  }
})();
