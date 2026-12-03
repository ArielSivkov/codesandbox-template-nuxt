// Deep interactive bug hunt Round 34 (lane l029 — Continuous Base Packet 029)
// Targets untouched runtime modules & interactive department apps across r1-r33:
// 1. F171 (audio-core.js synced 3 copies + plugins/_common/mathooks.js synced 2 copies + procgen/js/itm.js):
//    - audio-core.js: prototype lookup bypasses in normMode('toString'), surfaceOf('toString'),
//      and busAllowed('toString', true) (Shabbat audio gate bypass!); NaN/null/div-by-0 bugs in
//      dbToGain, gainToDb, lerp, carRpm, firingHz4/2, bladePassHz, distanceGain, airAbsorptionCutoff,
//      occlusionCutoff/Gain, weatherToAudio, windParams, areaMix, allocateVoices, countOccluders, smoothNoise.
//    - mathooks.js: crashes when window is undefined (Node/worker), uncaught throw from override factory,
//      broken restore() when factory returns undefined, non-function accepted in on().
//    - procgen/js/itm.js: NaN/pole/overflow on wgs84ToITM(NaN/90/far-lon), fromECEF(0,0,0),
//      magToTrue(NaN), cameraPose(NaN), and negative angle wrap in iosAlpha(400) -> -40.
// 2. F172 (scan/scan_esh27_v3.html — untouched v3 mobile field scanner app):
//    - Live boot crash on ?p=toString / ?p=constructor (prototype lookup in ROOM_PROFILES/MOVE_MODES
//      causes setScanMode to throw TypeError on md.icon).
//    - computeCurrentMeasurement trig singularities (topPitch=90, dYaw=180, NaN), roomStart timer leak,
//      itemSession/dataUrlToUint8Array/shrinkQueuedItem/takePhotoInto null/0x0 guards, dLon pole guard,
//      and pagehide cleanup of intervals/RAF (preserving PROFILE-SANITIZER byte-for-byte).
// 3. F173 (audio/demo.html synced 3 copies, sky/twin-sky-demo.html, vegetation/demo.html):
//    - audio/demo.html: r.width/height=0 div-by-0, missing pointercancel, presetWeather unknown guard, pagehide dispose.
//    - sky/twin-sky-demo.html: live crashes on ?utc=bogus & ?preset=99, XSS in cOut.innerHTML,
//      NaN on ?mag/?yaw/?pitch/?fov, ObjectURL leak in wireCal, missing pointercancel & pagehide cleanup.
//    - vegetation/demo.html: live crash on ?view=bogus/?view=toString, ?month=99/bogus, ?wind=bogus,
//      innerHeight=0 div-by-0, missing pointercancel/blur/pagehide cleanup.
// 4. F174 (buildings/demo.html, npc/demo.html, aviation/demo.html, maritime/demo.html):
//    - CRITICAL LIVE DOM XSS via document.write(<script src=...>) on ?g= (npc), ?cityBase= (aviation), ?twin= (maritime).
//    - buildings/demo.html: arbitrary iframe ?engine= injection, ?view=bogus/?view=toString crash,
//      XSS in error insertAdjacentHTML & label innerHTML, ?dpr/?rooms NaN, missing pagehide cleanup.
//    - npc/demo.html: ?preset=bogus/?preset=toString crash, innerHeight=0 & jc.R=0 div-by-0, missing pointercancel/blur/pagehide.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
  '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.ktx2': 'application/octet-stream',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let rel;
      try { rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, ''); }
      catch (_) { res.writeHead(400); res.end('Bad URL'); return; }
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
  const twinDir = path.resolve(__dirname, '../../..'); // twin/
  const findings = [];
  const report = { tag };

  // =========================================================================
  // 1. F171 — audio-core.js + mathooks.js + procgen/js/itm.js
  // =========================================================================
  {
    const acIntPath = path.join(twinDir, 'integration/world/mods/audio/audio-core.js');
    const acRootPath = path.join(twinDir, 'audio/audio-core.js');
    const acPrevPath = path.join(twinDir, 'preview/world/mods/audio/audio-core.js');
    const ac = await import(pathToFileURL(acIntPath).href + '?v=' + Date.now());

    const acFails = [];
    if (ac.normMode('toString') !== 'tostring') acFails.push('normMode_proto:' + typeof ac.normMode('toString'));
    if (ac.surfaceOf('toString') !== 'asphalt') acFails.push('surfaceOf_proto:' + ac.surfaceOf('toString'));
    if (ac.busAllowed('toString', true) !== false) acFails.push('busAllowed_shabbat_proto');
    if (!Number.isFinite(ac.dbToGain(NaN))) acFails.push('dbToGain_NaN');
    if (!Number.isFinite(ac.gainToDb(NaN))) acFails.push('gainToDb_NaN');
    if (!Number.isFinite(ac.lerp(0, 10, NaN))) acFails.push('lerp_NaN');
    if (!Number.isFinite(ac.firingHz4(NaN))) acFails.push('firingHz4_NaN');
    if (!Number.isFinite(ac.firingHz2(NaN))) acFails.push('firingHz2_NaN');
    if (!Number.isFinite(ac.bladePassHz(NaN))) acFails.push('bladePassHz_NaN');
    try {
      const r = ac.carRpm(10, 0.5, 1, null);
      if (!r || !Number.isFinite(r.rpm)) acFails.push('carRpm_nullCfg');
    } catch (_) { acFails.push('carRpm_nullCfg_throw'); }
    try {
      const dg = ac.distanceGain(10, null);
      if (!Number.isFinite(dg)) acFails.push('distanceGain_null');
    } catch (_) { acFails.push('distanceGain_null_throw'); }
    if (!Number.isFinite(ac.distanceGain(10, { model: 'linear', ref: 10, max: 5, rolloff: NaN }))) acFails.push('distanceGain_badLinear');
    if (ac.airAbsorptionCutoff(NaN) !== 20000) acFails.push('airAbs_NaN:' + ac.airAbsorptionCutoff(NaN));
    if (ac.occlusionCutoff(NaN) !== 20000) acFails.push('occCut_NaN:' + ac.occlusionCutoff(NaN));
    if (ac.occlusionGain(NaN) !== 1) acFails.push('occGain_NaN:' + ac.occlusionGain(NaN));
    try {
      const wa = ac.weatherToAudio(null);
      if (!wa || !Number.isFinite(wa.wind)) acFails.push('weatherToAudio_null');
    } catch (_) { acFails.push('weatherToAudio_null_throw'); }
    const waNan = ac.weatherToAudio({ wind_10m_ms: NaN, precip_mm: NaN });
    if (!Number.isFinite(waNan.wind) || !Number.isFinite(waNan.gust) || !Number.isFinite(waNan.rain)) acFails.push('weatherToAudio_NaN');
    const wpNan = ac.windParams(NaN, NaN, NaN);
    if (!Number.isFinite(wpNan.gain) || !Number.isFinite(wpNan.cutoff) || !Number.isFinite(wpNan.v)) acFails.push('windParams_NaN');
    try {
      const am = ac.areaMix(null);
      if (!am || !Number.isFinite(am.traffic)) acFails.push('areaMix_null');
    } catch (_) { acFails.push('areaMix_null_throw'); }
    try {
      const av = ac.allocateVoices([null, { id: 'a', score: NaN }, { id: 'b', score: 1 }], null);
      if (!av || !av.active.has('b')) acFails.push('allocateVoices_null');
    } catch (_) { acFails.push('allocateVoices_null_throw'); }
    try {
      const co = ac.countOccluders(null, { x: 1, y: 0, z: 0 }, [null]);
      if (co !== 0) acFails.push('countOccluders_null');
      const coNan = ac.countOccluders({ x: NaN, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, [{ minx: 0, maxx: 5, minz: 0, maxz: 5, top: 20 }]);
      if (coNan !== 0) acFails.push('countOccluders_NaN_falsePos');
    } catch (_) { acFails.push('countOccluders_throw'); }
    const sn = ac.smoothNoise(7);
    if (!Number.isFinite(sn(NaN))) acFails.push('smoothNoise_NaN');

    const acSynced = Buffer.compare(fs.readFileSync(acIntPath), fs.readFileSync(acRootPath)) === 0
      && Buffer.compare(fs.readFileSync(acIntPath), fs.readFileSync(acPrevPath)) === 0;
    if (!acSynced) acFails.push('audio_core_copies_out_of_sync');

    // mathooks.js
    const mhIntPath = path.join(twinDir, 'integration/world/mods/plugins/_common/mathooks.js');
    const mhPrevPath = path.join(twinDir, 'preview/world/mods/plugins/_common/mathooks.js');
    const mhCode = fs.readFileSync(mhIntPath, 'utf8');
    const mhFails = [];
    // Test in sandbox without window (globalThis only)
    try {
      const sbNoWin = { console: { warn() {} } };
      sbNoWin.globalThis = sbNoWin;
      vm.runInNewContext(mhCode, sbNoWin);
      if (!sbNoWin.YZMAT) mhFails.push('mathooks_noGlobalThis');
    } catch (e) { mhFails.push('mathooks_noWindow_throw:' + e.message); }
    // Test with window: throwing factory, undefined factory restore, non-fn on()
    {
      const sb = { window: {}, console: { warn() {} } };
      sb.globalThis = sb;
      vm.runInNewContext(mhCode, sb);
      const M = sb.window.YZMAT;
      M.provide('slotA', { id: 'def' }, { owner: 't' });
      try {
        M.override('slotA', () => { throw new Error('boom'); });
      } catch (_) { mhFails.push('mathooks_factory_throw'); }
      // undefined return restore
      const restoreUndef = M.override('slotA', () => undefined);
      M.override('slotA', { id: 'ovr2' });
      // calling restoreUndef should NOT clear ovr2, and calling restore on normal override should restore def
      restoreUndef();
      if (!M.get('slotA') || M.get('slotA').id !== 'ovr2') mhFails.push('mathooks_restore_clobber');
      let badSubCalled = false;
      const unsubBad = M.on('slotA', null);
      if (typeof unsubBad !== 'function') mhFails.push('mathooks_on_null_ret');
      // ensure null wasn't added to subs (check via warn spy)
      let warns = 0;
      sb.console.warn = () => { warns++; };
      M.override('slotA', { id: 'ovr3' });
      if (warns > 0) mhFails.push('mathooks_on_null_added_sub');
      void badSubCalled;
    }
    const mhSynced = Buffer.compare(fs.readFileSync(mhIntPath), fs.readFileSync(mhPrevPath)) === 0;
    if (!mhSynced) mhFails.push('mathooks_copies_out_of_sync');

    // procgen/js/itm.js
    const itmPath = path.join(twinDir, 'procgen/js/itm.js');
    delete require.cache[require.resolve(itmPath)];
    const ITM = require(itmPath);
    const itmFails = [];
    const rNan = ITM.wgs84ToITM(NaN, 35);
    if (!Array.isArray(rNan) || !Number.isFinite(rNan[0]) || !Number.isFinite(rNan[1])) itmFails.push('itm_NaN');
    const rPole = ITM.wgs84ToITM(90, 35);
    if (!Number.isFinite(rPole[0]) || !Number.isFinite(rPole[1])) itmFails.push('itm_pole');
    const rFar = ITM.wgs84ToITM(32, 170);
    if (!Number.isFinite(rFar[0]) || !Number.isFinite(rFar[1])) itmFails.push('itm_farLon');
    if (!Number.isFinite(ITM.magToTrue(NaN))) itmFails.push('magToTrue_NaN');
    const cp = ITM.cameraPose(NaN, 0, 0);
    if (!Number.isFinite(cp.heading) || !Number.isFinite(cp.pitch) || !Number.isFinite(cp.roll)) itmFails.push('cameraPose_NaN');
    const ia400 = ITM.iosAlpha(400);
    if (!Number.isFinite(ia400) || ia400 < 0 || ia400 >= 360) itmFails.push('iosAlpha_wrap:' + ia400);
    if (!Number.isFinite(ITM.iosAlpha(NaN))) itmFails.push('iosAlpha_NaN');

    report.f171 = { acFails, mhFails, itmFails };
    if (acFails.length) findings.push('F171(audio-core): ' + acFails.join(','));
    if (mhFails.length) findings.push('F171(mathooks): ' + mhFails.join(','));
    if (itmFails.length) findings.push('F171(procgen-itm): ' + itmFails.join(','));
  }

  // =========================================================================
  // Browser tests for F172, F173, F174 + live world sanity shot
  // =========================================================================
  const { server, port } = await startStaticServer(twinDir);
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  try {
    // -----------------------------------------------------------------------
    // 2. F172 — scan/scan_esh27_v3.html
    // -----------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(`http://127.0.0.1:${port}/scan/scan_esh27_v3.html?p=toString`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(800);
      const chipText = await page.evaluate(() => {
        const el = document.getElementById('modeChip');
        return el ? el.textContent : '';
      });
      await ctx.close();

      const src = fs.readFileSync(path.join(twinDir, 'scan/scan_esh27_v3.html'), 'utf8');
      const staticFails = [];
      if (!/Object\.prototype\.hasOwnProperty\.call\s*\(\s*ROOM_PROFILES/.test(src)) staticFails.push('no_hasOwn_ROOM_PROFILES');
      if (!/if\s*\(\s*roomTimer\s*\)\s*\{\s*clearInterval\(roomTimer\)/.test(src)) staticFails.push('roomStart_timer_leak');
      if (!/Math\.max\s*\(\s*1e-6\s*,\s*Math\.cos/.test(src)) staticFails.push('dLon_pole_div0');
      if (!/if\s*\(\s*!item\s*\|\|\s*typeof item/.test(src)) staticFails.push('itemSession_null_guard');
      if (!/profileIv/.test(src)) staticFails.push('no_pagehide_timer_cleanup');
      if (!/Math\.min\s*\(\s*85/.test(src)) staticFails.push('meas_trig_clamp');

      report.f172 = { errs, chipText, staticFails };
      if (errs.length) findings.push('F172(scan_v3 live ?p=toString): ' + errs.join(' | '));
      if (staticFails.length) findings.push('F172(scan_v3 static): ' + staticFails.join(','));
    }

    // -----------------------------------------------------------------------
    // 3. F173 — audio/demo.html, sky/twin-sky-demo.html, vegetation/demo.html
    // -----------------------------------------------------------------------
    {
      // 3a. audio/demo.html
      const ctxA = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const pA = await ctxA.newPage();
      const errsA = [];
      pA.on('pageerror', e => errsA.push(e.message));
      await pA.goto(`http://127.0.0.1:${port}/audio/demo.html`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await pA.waitForTimeout(500);
      const readyA = await pA.evaluate(() => !!window.demoReady);
      await ctxA.close();
      const aSrc = fs.readFileSync(path.join(twinDir, 'audio/demo.html'), 'utf8');
      const aFails = [];
      if (!readyA) aFails.push('audio_demo_not_ready');
      if (errsA.length) aFails.push('audio_errs:' + errsA.join('|'));
      if (!/r\.width\s*<=\s*0|r\.width\s*>\s*0/.test(aSrc)) aFails.push('audio_move_div0');
      if (!/pointercancel/.test(aSrc)) aFails.push('audio_no_pointercancel');
      if (!/pagehide/.test(aSrc)) aFails.push('audio_no_pagehide');
      const aSynced = Buffer.compare(fs.readFileSync(path.join(twinDir, 'audio/demo.html')), fs.readFileSync(path.join(twinDir, 'integration/world/mods/audio/demo.html'))) === 0
        && Buffer.compare(fs.readFileSync(path.join(twinDir, 'audio/demo.html')), fs.readFileSync(path.join(twinDir, 'preview/world/mods/audio/demo.html'))) === 0;
      if (!aSynced) aFails.push('audio_demo_out_of_sync');

      // 3b. sky/twin-sky-demo.html with bad params (?utc=bogus&preset=99&mag=bogus&yaw=bogus&fov=bogus)
      const ctxS = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const pS = await ctxS.newPage();
      const errsS = [];
      pS.on('pageerror', e => errsS.push(e.message));
      await pS.goto(`http://127.0.0.1:${port}/sky/twin-sky-demo.html?utc=bogus&preset=99&mag=bogus&yaw=bogus&pitch=bogus&fov=bogus&tab=bogus`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await pS.waitForTimeout(700);
      const skyProbe = await pS.evaluate(() => ({
        ready: !!window.__ready,
        state: window.__state || null,
      }));
      await ctxS.close();
      const sSrc = fs.readFileSync(path.join(twinDir, 'sky/twin-sky-demo.html'), 'utf8');
      const sFails = [];
      if (errsS.length) sFails.push('sky_errs:' + errsS.join('|'));
      if (!skyProbe.ready) sFails.push('sky_not_ready');
      if (/cOut['"]\)\.innerHTML\s*=\s*`<span class="warn">\$\{e\.message\}/.test(sSrc)) sFails.push('sky_cOut_xss');
      if (!/revokeObjectURL/.test(sSrc)) sFails.push('sky_blob_leak');
      if (!/pagehide/.test(sSrc)) sFails.push('sky_no_pagehide');
      if (!/pointercancel/.test(sSrc)) sFails.push('sky_no_pointercancel');

      // 3c. vegetation/demo.html with ?view=toString&month=99&wind=bogus&yaw=bogus
      const ctxV = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const pV = await ctxV.newPage();
      const errsV = [];
      pV.on('pageerror', e => errsV.push(e.message));
      await pV.goto(`http://127.0.0.1:${port}/vegetation/demo.html?view=toString&month=99&wind=bogus&yaw=bogus&pitch=bogus`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await pV.waitForTimeout(1200);
      await ctxV.close();
      const vSrc = fs.readFileSync(path.join(twinDir, 'vegetation/demo.html'), 'utf8');
      const vFails = [];
      // filter out expected 404 fetch if data/cities missing in vegetation/, keep TypeError/ReferenceError/etc
      const vCodeErrs = errsV.filter(m => !/404|Failed to fetch/.test(m));
      if (vCodeErrs.length) vFails.push('veg_errs:' + vCodeErrs.join('|'));
      if (!/Object\.prototype\.hasOwnProperty\.call\s*\(\s*VIEWS/.test(vSrc)) vFails.push('veg_view_proto');
      if (!/pagehide/.test(vSrc)) vFails.push('veg_no_pagehide');
      if (!/pointercancel/.test(vSrc)) vFails.push('veg_no_pointercancel');
      if (!/Math\.max\s*\(\s*1\s*,\s*innerHeight/.test(vSrc)) vFails.push('veg_resize_div0');

      report.f173 = { aFails, sFails, vFails, skyProbe };
      if (aFails.length) findings.push('F173(audio-demo): ' + aFails.join(','));
      if (sFails.length) findings.push('F173(sky-demo): ' + sFails.join(','));
      if (vFails.length) findings.push('F173(veg-demo): ' + vFails.join(','));
    }

    // -----------------------------------------------------------------------
    // 4. F174 — XSS & crash probes on npc/aviation/maritime/buildings demo.html
    // -----------------------------------------------------------------------
    {
      const xssPayload = encodeURIComponent('"><script>window.__xss=1</script><x="');
      const checks = [
        { name: 'npc', url: `http://127.0.0.1:${port}/npc/demo.html?g=${xssPayload}&preset=toString` },
        { name: 'aviation', url: `http://127.0.0.1:${port}/aviation/demo.html?cityBase=${xssPayload}` },
        { name: 'maritime', url: `http://127.0.0.1:${port}/maritime/demo.html?twin=${xssPayload}` },
        { name: 'buildings', url: `http://127.0.0.1:${port}/buildings/demo.html?engine=javascript:parent.__xss=1&view=toString` },
      ];
      const f174Res = {};
      for (const ch of checks) {
        const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
        const page = await ctx.newPage();
        const errs = [];
        page.on('pageerror', e => errs.push(e.message));
        await page.goto(ch.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.waitForTimeout(700);
        const probe = await page.evaluate(() => ({
          xss: !!window.__xss,
          frSrc: (document.getElementById('fr') && document.getElementById('fr').getAttribute('src')) || '',
        }));
        await ctx.close();
        f174Res[ch.name] = { xss: probe.xss, frSrc: probe.frSrc, errs };
        if (probe.xss) findings.push(`F174(${ch.name}): LIVE DOM XSS EXECUTED!`);
        if (ch.name === 'buildings' && /^javascript:/i.test(probe.frSrc)) findings.push('F174(buildings): arbitrary javascript: iframe src accepted');
      }
      // Static guards on buildings/demo.html & npc/demo.html
      const bSrc = fs.readFileSync(path.join(twinDir, 'buildings/demo.html'), 'utf8');
      const nSrc = fs.readFileSync(path.join(twinDir, 'npc/demo.html'), 'utf8');
      const avSrc = fs.readFileSync(path.join(twinDir, 'aviation/demo.html'), 'utf8');
      const mSrc = fs.readFileSync(path.join(twinDir, 'maritime/demo.html'), 'utf8');
      const staticF174 = [];
      if (/insertAdjacentHTML/.test(bSrc)) staticF174.push('buildings_err_xss');
      if (!/Object\.prototype\.hasOwnProperty\.call\s*\(\s*VIEWS/.test(bSrc)) staticF174.push('buildings_view_proto');
      if (!/pagehide/.test(bSrc)) staticF174.push('buildings_no_pagehide');
      if (!/Object\.prototype\.hasOwnProperty\.call\s*\(\s*PRESET/.test(nSrc)) staticF174.push('npc_preset_proto');
      if (!/pagehide/.test(nSrc)) staticF174.push('npc_no_pagehide');
      if (/document\.write/.test(nSrc)) staticF174.push('npc_doc_write');
      if (/document\.write/.test(avSrc)) staticF174.push('aviation_doc_write');
      if (/document\.write/.test(mSrc)) staticF174.push('maritime_doc_write');
      report.f174 = { live: f174Res, staticF174 };
      if (staticF174.length) findings.push('F174(static): ' + staticF174.join(','));
    }

    // -----------------------------------------------------------------------
    // 5. Live main world sanity + screenshot (verify 0 faults/errors)
    // -----------------------------------------------------------------------
    {
      const ctxW = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const pW = await ctxW.newPage();
      const consoleErrs = [];
      pW.on('pageerror', e => consoleErrs.push(e.message));
      await pW.goto(`http://127.0.0.1:${port}/integration/world/index.html?tier=medium&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await pW.waitForFunction(() => window.YZW && window.YZW.diag && window.YZW.world && window.YZW.world.scene, null, { timeout: 25000 });
      await pW.waitForTimeout(1200);
      const wDiag = await pW.evaluate(() => ({
        faults: (window.YZW && window.YZW.faults) ? window.YZW.faults.length : -1,
        hasYzMat: !!window.YZMAT,
        yzMatSlots: window.YZMAT ? window.YZMAT.slots().length : 0,
      }));
      if (tag === 'after') {
        await pW.screenshot({ path: path.join(SHOTS, 'dh34_world_after.jpg'), type: 'jpeg', quality: 75 });
      }
      await ctxW.close();
      report.world = { ...wDiag, consoleErrs };
      if (wDiag.faults > 0 || consoleErrs.length) findings.push(`world_sanity: faults=${wDiag.faults} errs=${consoleErrs.length}`);
    }
  } finally {
    await browser.close();
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R34_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R34 (${tag}) ===`);
  console.log('FINDINGS:', findings.length);
  console.log(JSON.stringify(report, null, 2));
  process.exit(tag === 'after' && findings.length > 0 ? 1 : 0);
})();
