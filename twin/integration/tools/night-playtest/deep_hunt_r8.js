// Deep interactive bug hunt Round 8 (lane l029 — base packet 029 continuation)
// Targets untouched interaction boundaries:
// 1. Camera (35-camera.js / YZCam): KeyV/F5 over overlays/chess/interior, FP cam.near=0.08 leak into interior/intro/globe/chess, #yzCam button icon desync on YZCam.view / settings change
// 2. Account / Avatar modal (60-account.js / #yzAcctP): keyboard shortcut leak (Digit2/KeyF/KeyV) behind modal, stacking over #yzSheet/#menu, surviving setMode()/goHome()/YZMap/YZGates without restoring A.cam0, dispose() style/listener/cam0 cleanup
// 3. City Gates (69-gates.js / YZGates): calling YZGates.go() while already in walk with INTRO.on & open overlays (#env/#mine/#card/#yzMore/#npcDlg/#yzAcctP), mid-load mode switch abort, dispose() MutationObserver/#yzGatesRow cleanup
// 4. Clean HUD (63-hud-clean.js) + Wanted (66-wanted.js): clicking #yzMoreB while #yzSheet/#menu/#env/#mine open (stacking), #yzWanted badge bleeding over #yzMap/compare/inside/yz-ovl/yz-clean
// 5. Modules enable/disable lifecycle (YZW.enable false->true) + Settings/Perf tabs: toggling camera/weather/account/audio/wanted/gates/compare/multiplayer with 0 faults/duplicate DOM & synced audio icon; Settings weather slider syncing wmode button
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
    page.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });
    page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));

    const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZCam && window.YZAcct && window.YZGates && window.YZWanted && window.YZMap && window.YZChess && window.YZCompare, null, { timeout: 60000 });
    await page.waitForFunction(() => {
      const p = YZW.plugins();
      const au = p.find(x => x.id === 'audio');
      return !au || au.state === 'on';
    }, null, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1000);

    // =========================================================================
    // 1. Camera (35-camera.js / YZCam)
    // =========================================================================
    const cameraRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const key = code => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
      YZW.setMode('walk', true);
      YZCam.view = 0; // First-person
      await wait(250);
      const nearInFP = +YZW.world.camera.near.toFixed(3);

      // (a) Icon sync when setting YZCam.view programmatically (and via settings)
      YZCam.view = 1;
      await wait(120);
      const iconAfterSet1 = (document.getElementById('yzCam') || {}).textContent;
      YZCam.view = 2;
      await wait(120);
      const iconAfterSet2 = (document.getElementById('yzCam') || {}).textContent;
      YZCam.view = 0;
      await wait(150);

      // (b) KeyV behind overlays (#yzMap, #yzSheet, #menu, YZChess.seated, S.inside)
      YZMap.mmClick();
      await wait(150);
      const vBeforeMap = YZCam.view;
      key('KeyV');
      await wait(80);
      const vAfterMap = YZCam.view;
      YZMap.close();
      await wait(120);

      YZW.openSheet('settings');
      await wait(120);
      const vBeforeSheet = YZCam.view;
      key('KeyV');
      await wait(80);
      const vAfterSheet = YZCam.view;
      YZW.closeSheet();
      await wait(120);

      // (c) FP cam.near=0.08 leak into goHome() INTRO, S.inside, and YZChess.seated
      YZCam.view = 0;
      await wait(200);
      YZW.goHome();
      await wait(250);
      const nearDuringIntro = +YZW.world.camera.near.toFixed(3);
      if (YZW.intro) { YZW.intro.on = false; YZW.intro.arc = null; }
      await wait(200);

      // Enter interior from FP
      const blds = [...G27.W.tiles.values()].flatMap(t => t.blds || []);
      const b0 = blds.find(b => b.id) || blds[0];
      G27.enterInterior('own', b0);
      await wait(250);
      const nearInInterior = +YZW.world.camera.near.toFixed(3);
      const vBeforeInside = YZCam.view;
      key('KeyV');
      await wait(80);
      const vAfterInside = YZCam.view;
      G27.exitInterior();
      await wait(200);

      // Enter chess from FP
      YZCam.view = 0;
      await wait(200);
      await YZChess.sit();
      await wait(250);
      const nearInChess = +YZW.world.camera.near.toFixed(3);
      YZChess.leave();
      await wait(150);

      return {
        nearInFP,
        iconAfterSet1, iconAfterSet2,
        keyVLeakedInMap: vAfterMap !== vBeforeMap,
        keyVLeakedInSheet: vAfterSheet !== vBeforeSheet,
        keyVLeakedInInterior: vAfterInside !== vBeforeInside,
        nearDuringIntro, nearInInterior, nearInChess,
      };
    });
    report.camera = cameraRes;
    if (cameraRes.iconAfterSet1 !== '🎥' || cameraRes.iconAfterSet2 !== '🤳') {
      findings.push({ id: 'CAMERA_ICON_DESYNC_ON_SET', detail: cameraRes });
    }
    if (cameraRes.keyVLeakedInMap || cameraRes.keyVLeakedInSheet || cameraRes.keyVLeakedInInterior) {
      findings.push({ id: 'CAMERA_KEYV_LEAKS_THROUGH_OVERLAY', detail: cameraRes });
    }
    if (cameraRes.nearDuringIntro < 0.25 || cameraRes.nearInInterior < 0.25 || cameraRes.nearInChess < 0.25) {
      findings.push({ id: 'CAMERA_FP_NEAR_LEAKS_TO_INTRO_INTERIOR_CHESS', detail: cameraRes });
    }

    // =========================================================================
    // 2. Account / Avatar modal (60-account.js / #yzAcctP)
    // =========================================================================
    const accountRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const key = code => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
      YZW.setMode('walk', true);
      YZCam.view = 1;
      await wait(150);

      // (a) Open #yzSheet, then open #yzAcct -> #yzSheet must close (no stacking)
      YZW.openSheet('modes');
      await wait(100);
      document.getElementById('yzAcct').click();
      await wait(150);
      const acctOpen = !document.getElementById('yzAcctP').hidden;
      const sheetStillOpenWithAcct = getComputedStyle(document.getElementById('yzSheet')).display !== 'none';
      const camWhileAcct = YZCam.view;

      // (b) Press Digit2 (car) and KeyV while #yzAcctP is open -> must NOT switch mode or cycle camera!
      const modeBeforeKey = YZW.mode();
      key('Digit2');
      await wait(120);
      const modeAfterDigit2 = YZW.mode();
      const camBeforeV = YZCam.view;
      key('KeyV');
      await wait(80);
      const camAfterV = YZCam.view;

      // (c) Call setMode('car') while #yzAcctP is open -> #yzAcctP must close and restore A.cam0!
      YZW.setMode('car', true);
      await wait(150);
      const acctStillOpenAfterSetMode = !document.getElementById('yzAcctP').hidden;
      const camAfterSetModeClose = YZCam.view;
      const cam0AfterSetMode = YZAcct.cam0;

      // Cleanup & test goHome() while #yzAcctP is open
      YZW.setMode('walk', true);
      YZCam.view = 1;
      await wait(100);
      document.getElementById('yzAcct').click();
      await wait(120);
      YZW.goHome();
      await wait(150);
      const acctStillOpenAfterGoHome = !document.getElementById('yzAcctP').hidden;
      if (YZW.intro) { YZW.intro.on = false; YZW.intro.arc = null; }
      if (!document.getElementById('yzAcctP').hidden) {
        const x = document.querySelector('#yzAcctP [data-a="close"]');
        if (x) x.click();
      }
      await wait(120);

      return {
        acctOpen, sheetStillOpenWithAcct, camWhileAcct,
        modeBeforeKey, modeAfterDigit2,
        camKeyVLeakedInAcct: camAfterV !== camBeforeV,
        acctStillOpenAfterSetMode, camAfterSetModeClose, cam0AfterSetMode,
        acctStillOpenAfterGoHome,
      };
    });
    report.account = accountRes;
    if (accountRes.sheetStillOpenWithAcct) {
      findings.push({ id: 'ACCOUNT_STACKS_OVER_SHEET', detail: accountRes });
    }
    if (accountRes.modeAfterDigit2 !== accountRes.modeBeforeKey || accountRes.camKeyVLeakedInAcct) {
      findings.push({ id: 'ACCOUNT_MODAL_LEAKS_HOTKEYS', detail: accountRes });
    }
    if (accountRes.acctStillOpenAfterSetMode || accountRes.acctStillOpenAfterGoHome || accountRes.cam0AfterSetMode != null) {
      findings.push({ id: 'ACCOUNT_SURVIVES_MODE_OR_GOHOME', detail: accountRes });
    }

    // =========================================================================
    // 3. Clean HUD (63-hud-clean.js) + Wanted (66-wanted.js)
    // =========================================================================
    const hudWantedRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('walk', true);
      await wait(120);

      // (a) Open #yzSheet, then click #yzMoreB -> #yzSheet must close (no stacking)
      YZW.openSheet('modes');
      await wait(100);
      document.getElementById('yzMoreB').click();
      await wait(120);
      const moreOpen = document.getElementById('yzMore').classList.contains('open');
      const sheetOpenWithMore = getComputedStyle(document.getElementById('yzSheet')).display !== 'none';
      // Close more
      if (moreOpen) document.getElementById('yzMoreB').click();
      YZW.closeSheet();
      await wait(100);

      // (b) Trigger wanted stars, check visibility in #yzMap, compare, and interior
      YZWanted.add(150, 'בדיקה');
      await wait(100);
      const wantedEl = document.getElementById('yzWanted');
      const wantedVisInWalk = wantedEl && getComputedStyle(wantedEl).display !== 'none';

      YZMap.mmClick();
      await wait(150);
      const wantedVisInMap = wantedEl && getComputedStyle(wantedEl).display !== 'none';
      return { moreOpen, sheetOpenWithMore, wantedVisInWalk, wantedVisInMap };
    });
    await page.screenshot({ path: path.join(SHOTS, `dh8_wanted_map_${tag}.jpg`), type: 'jpeg', quality: 72 });
    const hudWantedRes2 = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZMap.close();
      await wait(120);
      const wantedEl = document.getElementById('yzWanted');
      YZW.setMode('compare', true);
      await wait(250);
      const wantedVisInCompare = wantedEl && getComputedStyle(wantedEl).display !== 'none';
      YZCompare.leave();
      await wait(150);

      const blds = [...G27.W.tiles.values()].flatMap(t => t.blds || []);
      G27.enterInterior('own', blds[0]);
      await wait(150);
      const wantedVisInInterior = wantedEl && getComputedStyle(wantedEl).display !== 'none';
      G27.exitInterior();
      await wait(120);
      // Reset wanted heat
      YZWanted.st.heat = 0; YZWanted.st.level = 0;
      if (wantedEl) wantedEl.hidden = true;
      return { wantedVisInCompare, wantedVisInInterior };
    });
    report.hudWanted = Object.assign({}, hudWantedRes, hudWantedRes2);
    if (hudWantedRes.sheetOpenWithMore) {
      findings.push({ id: 'HUD_MORE_STACKS_OVER_SHEET', detail: report.hudWanted });
    }
    if (hudWantedRes.wantedVisInMap || hudWantedRes2.wantedVisInCompare || hudWantedRes2.wantedVisInInterior) {
      findings.push({ id: 'WANTED_BLEEDS_OVER_FULLSCREEN_OVERLAYS', detail: report.hudWanted });
    }

    // =========================================================================
    // 4. City Gates (69-gates.js / YZGates)
    // =========================================================================
    const gatesRes = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('walk', true);
      await wait(150);

      // (a) While ALREADY in walk with INTRO.on and open overlays (#menu, #env, #yzAcctP), call YZGates.go() with local Ashdod ll
      YZW.goHome();
      await wait(80);
      document.getElementById('menu').style.display = 'block';
      document.getElementById('env').style.display = 'block';
      document.getElementById('yzAcct').click();
      await wait(80);
      // Use a valid Ashdod WGS84 ll within loaded bounds so YZGates.go() runs full flow fast
      const pGate = YZGates.go({ id: 'test-ll', city: '', name: 'בדיקה', lat: 31.8014, lon: 34.6435, face: 90, near: '' });
      await wait(150);
      const introStillOnDuringGate = !!(YZW.intro && YZW.intro.on);
      const menuOpenDuringGate = getComputedStyle(document.getElementById('menu')).display !== 'none';
      const envOpenDuringGate = getComputedStyle(document.getElementById('env')).display !== 'none';
      const acctOpenDuringGate = !document.getElementById('yzAcctP').hidden;
      const res1 = await pGate;

      // Cleanup if needed
      if (YZW.intro) { YZW.intro.on = false; YZW.intro.arc = null; }
      document.getElementById('menu').style.display = 'none';
      document.getElementById('env').style.display = 'none';
      if (!document.getElementById('yzAcctP').hidden) { const x = document.querySelector('#yzAcctP [data-a="close"]'); if (x) x.click(); }
      await wait(120);

      // (b) Mid-load mode switch abort: start YZGates.go() and immediately switch to 'car' before 600ms
      const pAbort = YZGates.go({ id: 'test-abort', city: '', name: 'ביטול', lat: 31.8025, lon: 34.6445, face: 0, near: '' });
      await wait(120);
      YZW.setMode('car', true);
      const resAbort = await pAbort;
      const modeAfterAbort = YZW.mode();
      YZW.setMode('walk', true);
      await wait(150);

      return {
        introStillOnDuringGate, menuOpenDuringGate, envOpenDuringGate, acctOpenDuringGate,
        res1Ok: !!(res1 && res1.ok),
        resAbortWhy: resAbort && resAbort.why,
        resAbortOk: !!(resAbort && resAbort.ok),
        modeAfterAbort,
      };
    });
    report.gates = gatesRes;
    if (gatesRes.introStillOnDuringGate || gatesRes.menuOpenDuringGate || gatesRes.envOpenDuringGate || gatesRes.acctOpenDuringGate) {
      findings.push({ id: 'GATES_GO_LEAVES_INTRO_OR_OVERLAYS', detail: gatesRes });
    }
    if (gatesRes.resAbortOk || gatesRes.resAbortWhy !== 'aborted') {
      findings.push({ id: 'GATES_GO_DOES_NOT_ABORT_ON_MODE_SWITCH', detail: gatesRes });
    }

    // =========================================================================
    // 5. Modules enable/disable lifecycle + Settings/Perf tabs
    // =========================================================================
    const modLifecycle = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('walk', true);
      await wait(120);

      // (a) Toggle 'audio' muted, then disable & re-enable 'audio' -> icon must match muted/vol state (reset or synced)
      const sndBefore = document.getElementById('yzSnd');
      if (sndBefore) { sndBefore.click(); sndBefore.click(); } // vol=2 -> 🔇
      const iconMutedBefore = (document.getElementById('yzSnd') || {}).textContent;
      YZW.enable('audio', false);
      await wait(120);
      const sndWhileOff = !!document.getElementById('yzSnd');
      YZW.enable('audio', true);
      await wait(350);
      const sndAfterOn = document.getElementById('yzSnd');
      const sndIconAfterOn = sndAfterOn ? sndAfterOn.textContent : null;
      // Click once: if A.vol was stale=2 while icon showed 🔊, clicking once turns it back to 🔊 instead of 🔉!
      if (sndAfterOn) sndAfterOn.click();
      const sndIconAfter1Click = sndAfterOn ? sndAfterOn.textContent : null;
      // Reset to normal
      if (sndAfterOn) { while (sndAfterOn.textContent !== '🔊') sndAfterOn.click(); }

      // (b) Toggle 'account' while open -> must close panel, restore A.cam0, remove style/listener, no duplicate styles on re-enable
      const stylesBeforeAcct = document.querySelectorAll('style').length;
      YZCam.view = 1;
      document.getElementById('yzAcct').click();
      await wait(100);
      YZW.enable('account', false);
      await wait(120);
      const acctElWhileOff = !!document.getElementById('yzAcctP');
      const camRestoredOnAcctDispose = YZCam.view === 1 && YZAcct.cam0 == null;
      YZW.enable('account', true);
      await wait(200);
      const stylesAfterAcctReenable = document.querySelectorAll('style').length;

      // (c) Toggle 'gates' off -> #yzGatesRow must be removed from #menu and go() refused while off
      document.getElementById('bMenu').click();
      await wait(100);
      const gatesRowBeforeOff = !!document.getElementById('yzGatesRow');
      YZW.enable('gates', false);
      await wait(120);
      const gatesRowAfterOff = !!document.getElementById('yzGatesRow');
      const goWhileOff = await YZGates.go({ id: 'test-off', city: '', name: 'כבוי', lat: 31.8014, lon: 34.6435, face: 0, near: '' });
      YZW.enable('gates', true);
      await wait(200);
      document.getElementById('menu').style.display = 'none';

      // (d) Settings tab: switch weather mode to 'live', then drag wind slider -> wmode seg UI must update to 'manual'
      YZW.openSheet('settings');
      await wait(120);
      const liveBtn = document.querySelector('#yzSheet [data-seg="wmode"] button[data-v="live"]');
      if (liveBtn) liveBtn.click();
      await wait(150);
      const windSlider = document.querySelector('#yzSheet input[data-w="windSpeed"]');
      if (windSlider) { windSlider.value = '9'; windSlider.dispatchEvent(new Event('input', { bubbles: true })); }
      await wait(100);
      const manualBtnActiveAfterSlider = !!document.querySelector('#yzSheet [data-seg="wmode"] button[data-v="manual"].on');
      const liveBtnActiveAfterSlider = !!document.querySelector('#yzSheet [data-seg="wmode"] button[data-v="live"].on');

      // (e) Toggle camera/weather/wanted/compare/multiplayer off & on -> verify 0 faults
      YZW.closeSheet();
      for (const id of ['camera', 'weather', 'wanted', 'compare', 'multiplayer']) {
        YZW.enable(id, false);
        await wait(80);
        YZW.enable(id, true);
        await wait(180);
      }
      // Perf tab triangle count + FPS toggle
      YZW.openSheet('perf');
      await wait(100);
      const cntBtn = document.getElementById('yzCount');
      if (cntBtn) cntBtn.click();
      await wait(80);
      const cntText = (document.getElementById('yzCnt') || {}).textContent || '';
      YZW.closeSheet();

      return {
        iconMutedBefore, sndWhileOff, sndIconAfterOn, sndIconAfter1Click,
        acctElWhileOff, camRestoredOnAcctDispose,
        styleLeakOnAcctReenable: stylesAfterAcctReenable > stylesBeforeAcct,
        gatesRowBeforeOff, gatesRowAfterOff,
        goWhileOffOk: !!(goWhileOff && goWhileOff.ok),
        goWhileOffWhy: goWhileOff && goWhileOff.why,
        manualBtnActiveAfterSlider, liveBtnActiveAfterSlider,
        perfCountNonEmpty: cntText.length > 5,
      };
    });
    report.modLifecycle = modLifecycle;
    if (modLifecycle.sndIconAfter1Click !== '🔉') {
      findings.push({ id: 'AUDIO_REENABLE_STALE_VOL_STATE', detail: modLifecycle });
    }
    if (!modLifecycle.camRestoredOnAcctDispose || modLifecycle.styleLeakOnAcctReenable) {
      findings.push({ id: 'ACCOUNT_DISPOSE_LEAKS_STYLE_OR_CAM0', detail: modLifecycle });
    }
    if (modLifecycle.gatesRowAfterOff || modLifecycle.goWhileOffOk || modLifecycle.goWhileOffWhy !== 'disabled') {
      findings.push({ id: 'GATES_DISABLE_DOES_NOT_CLEANUP', detail: modLifecycle });
    }
    if (!modLifecycle.manualBtnActiveAfterSlider || modLifecycle.liveBtnActiveAfterSlider) {
      findings.push({ id: 'SETTINGS_WEATHER_SLIDER_STALE_WMODE_UI', detail: modLifecycle });
    }

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.faults = faults;
    report.consoleErrs = consoleErrs.filter(e => !/favicon|ERR_NAME_NOT_RESOLVED|ERR_TUNNEL|Failed to load resource/i.test(e));
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R8_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ tag, findingCount: findings.length, ids: findings.map(f => f.id), faults: faults.length, consoleErrs: report.consoleErrs.length }, null, 2));
    if (findings.length) console.log(JSON.stringify(findings, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
