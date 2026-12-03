// Deep interactive bug hunt Round 26 (lane l029 — Continuous Base Packet 029)
// Targets 9 untouched core runtime modules across r1-r25:
// 1. F139 (vegetation/vegetation.js -> mods/vegetation/vegetation.js synced 48/48):
//    - monthly(arr, InvalidDate) & phenology(sp, InvalidDate) yield NaN; setDate(InvalidDate) poisons uniforms/groundU with NaN.
//    - decodeGreenTile(null/{}) crashes; corrupt base64 in g.lc throws unhandled InvalidCharacterError.
//    - pickWeighted({}, 0.5) / zero-weight palette divides by 0 -> NaN.
//    - update(cam, NaN/-5) poisons time.value & since; setWind({x:NaN,z:Inf}) poisons wind.value (collapses all foliage vertices to NaN); setLight(NaN) poisons farUni.uLight.
//    - coverAt(x, z) lacks >=0 lower clamp on row/col (out-of-range index on tile north/west edge or NaN coords).
//    - applyGroundCover(mesh, key) patches even when T.splat === null and leaks previous cloned material on double call.
// 2. F140 (weather/weather.js -> mods/weather/weather.js synced 48/48):
//    - vectorToWind(null | {x:NaN, z:0}) throws or returns NaN; windAtHeight(10, NaN/Inf, NaN) returns NaN.
//    - sampleAt(hourly, NaN) returns all-NaN record; duplicate timestamps a.time===b.time divide by 0.
//    - rec() accepts NaN/non-numeric wind_direction_10m or cloud_cover -> NaN fields/wind_vec.
//    - weatherToVisual(null) throws; weatherToVisual({cloud_cover:-20 | NaN, precip_mm:NaN, visibility_m:NaN}) returns NaN (Math.pow(-0.2, 1.5)=NaN!).
//    - presetWeather('calm-clear', { now: NaN, hours: -5 }) produces NaN timestamps.
// 3. F141 (sky/src/sky.js -> dist/esh27-sky.js rebuilt & synced 48/48 + maritime/src/ocean.js synced):
//    - sky.js: refraction(NaN) / tempC=-273 (div-by-0 Infinity) / pressure=NaN; time({jdUT:NaN}) poisons module-level NUTC & earthCache;
//      vsopLBR('Unknown', jd) throws unhandled TypeError; starField(NaN) poisons STAR_CACHE.eq with NaN; moonPhaseNameHe(NaN) returns undefined;
//      observer(NaN, NaN) / riseSet('Sun', NaN, ...) / nextMoonPhase(NaN) produce NaN.
//    - maritime/src/ocean.js: missing dispose() leaking BufferGeometry + ShaderMaterial + uGrid + uNorm DataTextures; setWaves(set, NaN) & setGrid(null) unguarded.
// 4. F142 (mods/audio/audio.js + mods/npc/js/npc.js + mods/procgen/js/procgen.js + aviation/src/ui.js synced 48/48):
//    - audio.js: missing dispose() & leaked visibilitychange listener; setPos()/ctx.listener/setBusGain()/setVolume() lack finite guards (WebAudio TypeError on NaN/Inf);
//      setListenerFromCamera(null | NaN dt) throws or poisons velocity; _oneShot(rate<=0|NaN) throws/Inf; normState({speed:NaN, x:Infinity}) passes non-finite.
//    - npc.js: pick()/tap()/ctx()/ambientLine() throw when npc.sim === null; warmup(5, 0/-1) infinite loop; action({type:'link', url:'javascript:...'}) allows unsafe URLs;
//      dispose() doesn't clear npc.sim / npc.talking / npc._job.
//    - procgen.js: generateTile(null/{}) crashes; lamp_spacing_m<=0 or tree_spacing_m<=0 infinite loop; pick(rng, {}) -> buf[undefined].push crash; digest(null) crashes.
//    - aviation/src/ui.js: createControls().destroy() leaks 4 pointer listeners on opts.canvas; poll(NaN) permanently poisons ks.p/ks.r with NaN;
//      onOri({beta:NaN}) poisons tilt0/tiltV; createHUD().update(null | {heading:NaN}) crashes or renders NaN.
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
  '.webp': 'image/webp',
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

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&p=r26test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForFunction(() => window.ESH27Sky && window.THREE, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. F139 — Live vegetation/vegetation.js
    // =========================================================================
    report.vegetation = await page.evaluate(async () => {
      const T = window.THREE;
      const V = await import('./mods/vegetation/vegetation.js');
      const mBad = V.monthly([1,1,1,1,1,1,1,1,1,1,1,1], new Date('invalid'));
      const monthlyFinite = Number.isFinite(mBad);

      let decNullThrew = false, decB64Threw = false;
      try { const r = V.decodeGreenTile(null); if (!r || r.n !== 0) decNullThrew = true; } catch (e) { decNullThrew = true; }
      try { const r = V.decodeGreenTile({ k: '0_0', o: [0, 0], t: [], lc: '!!!NOT_BASE64!!!' }); if (!r) decB64Threw = true; } catch (e) { decB64Threw = true; }

      const pwZero = V.pickWeighted({ a: 0, b: 0 }, 0.5);
      const pwEmpty = V.pickWeighted({}, 0.5);
      const pickOk = pwZero === 'a' || pwZero === 'b' ? (pwEmpty === null || pwEmpty === undefined) : false;

      const tmpScene = new T.Scene();
      const veg = V.createVegetation(T, { scene: tmpScene, origin: { OX: 0, OY: 0 }, budget: 'phone' });
      const prevDate = veg.date.getTime();
      veg.setDate(new Date('invalid'));
      const setDateSafe = Number.isFinite(veg.date.getTime()) && veg.date.getTime() === prevDate;

      veg.setWind({ x: NaN, z: Infinity });
      veg.setLight(NaN);
      const cam = new T.PerspectiveCamera(60, 1, 0.1, 1000);
      veg.update(cam, NaN);
      veg.update(cam, -5);
      // Verify via a tile + coverAt edge & NaN
      veg.addTile('0_0', { k: '0_0', o: [0, 0], t: [], sp: [], lc: null });
      const dummyMat = new T.MeshLambertMaterial();
      const dummyMesh = new T.Mesh(new T.PlaneGeometry(10, 10), dummyMat);
      const appliedNullSplat = veg.applyGroundCover(dummyMesh, '0_0');

      const lcTile = { k: '1_1', o: [1000, 1000], t: [], sp: [], lc: btoa(String.fromCharCode(...new Uint8Array(10000).fill(1))) };
      veg.addTile('1_1', lcTile);
      const covNorthEdge = veg.coverAt(1000, -2000); // E=1000, N=2000 -> r=(2000-2000)/10=0 (in-tile) vs N=2000.001 -> r=-1!
      const covNan = veg.coverAt(NaN, NaN);
      const coverSafe = covNan === null && (covNorthEdge === null || Number.isInteger(covNorthEdge.cls));

      // Check internal wind/time/light guards by source + runtime probe
      const vegSrc = await fetch('./mods/vegetation/vegetation.js').then(r => r.text());
      const guardsWindTime = /function setWind[\s\S]{0,200}Number\.isFinite/.test(vegSrc)
        && /function setLight[\s\S]{0,160}Number\.isFinite/.test(vegSrc)
        && /function update\([\s\S]{0,200}Number\.isFinite/.test(vegSrc);
      const clampsCoverAt = /Math\.max\(0,\s*Math\.min\(99/.test(vegSrc);

      dummyMesh.geometry.dispose(); dummyMat.dispose();
      veg.dispose();
      return { monthlyFinite, decNullThrew, decB64Threw, pickOk, setDateSafe, appliedNullSplat, coverSafe, guardsWindTime, clampsCoverAt, tmpSceneLeft: tmpScene.children.length };
    });

    if (!report.vegetation.monthlyFinite || !report.vegetation.setDateSafe) {
      findings.push('F139: vegetation.js monthly()/setDate() yields/poisons NaN on InvalidDate');
    }
    if (report.vegetation.decNullThrew || report.vegetation.decB64Threw) {
      findings.push('F139: vegetation.js decodeGreenTile() throws on null or corrupt base64 lc');
    }
    if (!report.vegetation.guardsWindTime || !report.vegetation.clampsCoverAt || report.vegetation.appliedNullSplat) {
      findings.push('F139: vegetation.js unguarded setWind/setLight/update(NaN), coverAt lower clamp, or applyGroundCover with null splat');
    }

    // =========================================================================
    // 2. F140 — Live weather/weather.js
    // =========================================================================
    report.weather = await page.evaluate(async () => {
      const WX = await import('./mods/weather/weather.js');
      let v2wNullThrew = false;
      try { WX.vectorToWind(null); } catch (e) { v2wNullThrew = true; }
      const v2wNan = WX.vectorToWind({ x: NaN, z: 0 });
      const v2wOk = !v2wNullThrew && Number.isFinite(v2wNan.speed_ms) && Number.isFinite(v2wNan.from_deg);

      const wahNan = WX.windAtHeight(10, NaN, NaN);
      const wahOk = Number.isFinite(wahNan) && wahNan >= 0;

      const p = WX.presetWeather('calm-clear', { now: 1700000000000, hours: 3 });
      const sNan = WX.sampleAt(p.hourly, NaN);
      const dup = [p.hourly[0], { ...p.hourly[0] }, p.hourly[2]];
      const sDup = WX.sampleAt(dup, p.hourly[0].time + 1);
      const sampleOk = (sNan === null || Number.isFinite(sNan.temp_c)) && sDup && Number.isFinite(sDup.temp_c);

      let visNullThrew = false;
      try { WX.weatherToVisual(null); } catch (e) { visNullThrew = true; }
      const vNeg = WX.weatherToVisual({ cloud_cover: -20, precip_mm: NaN, visibility_m: NaN, wind_10m_ms: NaN });
      const vOver = WX.weatherToVisual({ cloud_cover: 150, precip_mm: -5, visibility_m: 0 });
      const visOk = !visNullThrew && Number.isFinite(vNeg.sun) && Number.isFinite(vNeg.shadow) && Number.isFinite(vNeg.fogDensity) && Number.isFinite(vNeg.rain)
        && Number.isFinite(vOver.sun) && vOver.cloud <= 1 && vNeg.cloud >= 0;

      const pBad = WX.presetWeather('calm-clear', { now: NaN, hours: -5 });
      const presetOk = Number.isFinite(pBad.current.time) && Array.isArray(pBad.hourly) && pBad.hourly.length >= 1;

      const normBad = WX.normalizeOpenMeteo({
        latitude: 31.8, longitude: 34.65,
        current: { time: 1700000000, temperature_2m: 20, wind_speed_10m: 5, wind_direction_10m: 'bad', cloud_cover: 'bad' },
      });
      const normOk = normBad.current.wind_dir_deg === null && normBad.current.cloud_cover === null;

      return { v2wNullThrew, v2wOk, wahOk, sampleOk, visNullThrew, visOk, presetOk, normOk };
    });

    if (!report.weather.v2wOk || !report.weather.wahOk) {
      findings.push('F140: weather.js vectorToWind(null/NaN) or windAtHeight(NaN) throws or returns NaN');
    }
    if (!report.weather.sampleOk || !report.weather.visOk || !report.weather.presetOk || !report.weather.normOk) {
      findings.push('F140: weather.js sampleAt(NaN/dup), weatherToVisual(null/neg cloud_cover/NaN), presetWeather(NaN), or rec() NaN');
    }

    // =========================================================================
    // 3. F141 — Live sky/src/sky.js (window.ESH27Sky) + maritime/src/ocean.js
    // =========================================================================
    report.skyOcean = await page.evaluate(async () => {
      const S = window.ESH27Sky;
      const rNan = S.refraction(NaN);
      const rAbsZero = S.refraction(10, 1010, -273);
      const rPresNan = S.refraction(10, NaN, 10);
      const refrOk = Number.isFinite(rNan) && Number.isFinite(rAbsZero) && Number.isFinite(rPresNan);

      let vsopThrew = false;
      try { S.vsopLBR('Unknown', 2451545); } catch (e) { vsopThrew = true; }
      const phaseNan = S.moonPhaseNameHe(NaN);
      const phaseOk = typeof phaseNan === 'string' && phaseNan.length > 0;

      // Test NaN time does NOT poison caches (nutation, earthCache, STAR_CACHE)
      const cBad = S.time({ jdUT: NaN });
      const cGood = S.time(new Date('2026-12-03T12:00:00Z'));
      const obs = S.observer(31.8, 34.65);
      const obsBad = S.observer(NaN, NaN);
      const sunGood = S.body('Sun', cGood, obs);
      const sfBad = S.starField(NaN);
      const sfGood = S.starField(cGood);
      const cachesOk = Number.isFinite(cBad.jdUT) && Number.isFinite(cGood.dpsi) && Number.isFinite(sunGood.alt)
        && Number.isFinite(obsBad.lat) && Number.isFinite(sfBad.eq[0]) && Number.isFinite(sfGood.eq[0]);

      const rsBad = S.riseSet('Sun', NaN, 31.8, 34.65);
      const nmBad = S.nextMoonPhase(NaN);
      const eventsOk = rsBad && rsBad.rise === null && nmBad === null;

      // Maritime ocean.js
      const T = window.THREE;
      const O = await import('./mods/maritime/src/ocean.js');
      const grid = { x0: 0, z0: 0, cs: 10, nx: 4, nz: 4, depth: new Float32Array(16).fill(10), shelter: new Float32Array(16).fill(1) };
      const oc = O.createOcean(T, { grid });
      let setGridNullThrew = false, setWavesBadThrew = false;
      try { oc.setGrid(null); } catch (e) { setGridNullThrew = true; }
      try { oc.setWaves(null, NaN); oc.setWaves({ waves: [{ dx: 1, dz: 0, k: 0.1, A: 0.5, w: 1, phi: 0, Q: 0.2 }] }, NaN); } catch (e) { setWavesBadThrew = true; }
      const wavesFinite = !setWavesBadThrew && Number.isFinite(oc.uniforms.uWB.value[0].y);
      const oceanHasDispose = typeof oc.dispose === 'function';
      let oceanDisposedOk = false;
      if (oceanHasDispose) {
        let gD = false, mD = false, t1D = false, t2D = false;
        const og = oc.mesh.geometry.dispose.bind(oc.mesh.geometry); oc.mesh.geometry.dispose = () => { gD = true; og(); };
        const om = oc.mesh.material.dispose.bind(oc.mesh.material); oc.mesh.material.dispose = () => { mD = true; om(); };
        const ot1 = oc.uniforms.uGrid.value.dispose.bind(oc.uniforms.uGrid.value); oc.uniforms.uGrid.value.dispose = () => { t1D = true; ot1(); };
        const ot2 = oc.uniforms.uNorm.value.dispose.bind(oc.uniforms.uNorm.value); oc.uniforms.uNorm.value.dispose = () => { t2D = true; ot2(); };
        oc.dispose();
        oceanDisposedOk = gD && mD && t1D && t2D;
      }
      return { refrOk, vsopThrew, phaseOk, cachesOk, eventsOk, setGridNullThrew, setWavesBadThrew, wavesFinite, oceanHasDispose, oceanDisposedOk };
    });

    if (!report.skyOcean.refrOk || !report.skyOcean.phaseOk || !report.skyOcean.cachesOk || !report.skyOcean.eventsOk) {
      findings.push('F141: sky/src/sky.js refraction(-273/NaN), time({jdUT:NaN}) cache poison, starField(NaN), moonPhaseNameHe(NaN), or riseSet/nextMoonPhase(NaN)');
    }
    if (report.skyOcean.setGridNullThrew || !report.skyOcean.wavesFinite || !report.skyOcean.oceanHasDispose || !report.skyOcean.oceanDisposedOk) {
      findings.push('F141: maritime/src/ocean.js missing dispose() or unguarded setGrid(null)/setWaves(null|NaN)');
    }

    // =========================================================================
    // 4. F142 — audio.js + npc.js + procgen.js + aviation/src/ui.js
    // =========================================================================
    report.coreMods = await page.evaluate(async () => {
      // --- audio.js
      const AU = await import('./mods/audio/audio.js');
      const a = AU.createAudio({ autoVisibility: true, prewarm: false });
      const audioHasDispose = typeof a.dispose === 'function';
      let camNullThrew = false;
      try { a.setListenerFromCamera(null, NaN); } catch (e) { camNullThrew = true; }
      a.setVolume(NaN);
      const audioSrc = await fetch('./mods/audio/audio.js').then(r => r.text());
      const audioSafePos = /function setPos[\s\S]{0,180}Number\.isFinite/.test(audioSrc)
        && /setBusGain[\s\S]{0,140}Number\.isFinite/.test(audioSrc)
        && /removeEventListener\(\s*'visibilitychange'/.test(audioSrc);
      if (audioHasDispose) a.dispose();

      // --- npc.js (source + live checks)
      const npcSrc = await fetch('./mods/npc/js/npc.js').then(r => r.text());
      const npcGuardsSim = /npc\.pick\s*=\s*function[\s\S]{0,160}!npc\.sim/.test(npcSrc)
        && /npc\.ctx\s*=\s*function[\s\S]{0,260}npc\.sim\s*&&\s*npc\.sim\.weather/.test(npcSrc)
        && /npc\.warmup\s*=\s*function[\s\S]{0,200}if\s*\(\s*!sim/.test(npcSrc)
        && /Math\.max\(0\.1/.test(npcSrc)
        && /\^https\?:/.test(npcSrc);

      // --- procgen.js
      const pgSrc = await fetch('./mods/procgen/js/procgen.js').then(r => r.text());
      const pgMod = { exports: {} };
      new Function('module', 'exports', pgSrc)(pgMod, pgMod.exports);
      const PG = pgMod.exports;
      let pgNullThrew = false, pgDigNullThrew = false, pgZeroSpcOk = false;
      try { const r = PG.generateTile(null, null); if (!r || !r.kinds) pgNullThrew = true; } catch (e) { pgNullThrew = true; }
      try { const d = PG.digest(null); if (typeof d !== 'string') pgDigNullThrew = true; } catch (e) { pgDigNullThrew = true; }
      // Check infinite-loop guard when lamp_spacing_m <= 0 or tree_spacing_m <= 0
      const pgSafeLoop = /Math\.max\(\s*1\s*,\s*.*lamp_spacing_m/.test(pgSrc) && /Math\.max\(\s*1\s*,\s*.*tree_spacing_m/.test(pgSrc);
      const pgSafePush = /if\s*\(\s*!k\s*\|\|\s*!buf\[k\]\s*\)/.test(pgSrc);
      pgZeroSpcOk = pgSafeLoop && pgSafePush;

      // --- aviation/src/ui.js
      const AVUI = await import('./mods/aviation/src/ui.js');
      const tmpHost = document.createElement('div');
      const tmpCv = document.createElement('canvas');
      let cvAdded = 0, cvRemoved = 0;
      const origAdd = tmpCv.addEventListener.bind(tmpCv), origRem = tmpCv.removeEventListener.bind(tmpCv);
      tmpCv.addEventListener = (...args) => { cvAdded++; return origAdd(...args); };
      tmpCv.removeEventListener = (...args) => { cvRemoved++; return origRem(...args); };
      const ctl = AVUI.createControls(tmpHost, { canvas: tmpCv });
      const pNan = ctl.poll(NaN);
      const pAfter = ctl.poll(0.016);
      const ctlPollOk = Number.isFinite(pNan.pitch) && Number.isFinite(pNan.roll) && Number.isFinite(pAfter.pitch) && Number.isFinite(pAfter.roll);
      ctl.destroy();
      const ctlCvClean = cvAdded > 0 && cvAdded === cvRemoved;

      const hud = AVUI.createHUD(tmpHost);
      let hudNullThrew = false;
      try { hud.update(null); hud.update({ mode: 'jet', kt: NaN, kmh: NaN, alt: NaN, altFt: NaN, g: NaN, aoa: NaN, mach: NaN, vs: NaN, heading: NaN, throttle: NaN, fuelFrac: NaN, fuel: NaN }); } catch (e) { hudNullThrew = true; }
      hud.destroy();

      return { audioHasDispose, camNullThrew, audioSafePos, npcGuardsSim, pgNullThrew, pgDigNullThrew, pgZeroSpcOk, ctlPollOk, ctlCvClean, hudNullThrew };
    });

    if (!report.coreMods.audioHasDispose || report.coreMods.camNullThrew || !report.coreMods.audioSafePos) {
      findings.push('F142: mods/audio/audio.js missing dispose()/visibilitychange cleanup, setListenerFromCamera(null), or setPos/setBusGain finite guards');
    }
    if (!report.coreMods.npcGuardsSim) {
      findings.push('F142: mods/npc/js/npc.js unguarded pick/ctx/warmup(step<=0) or unsafe link URL');
    }
    if (report.coreMods.pgNullThrew || report.coreMods.pgDigNullThrew || !report.coreMods.pgZeroSpcOk) {
      findings.push('F142: mods/procgen/js/procgen.js generateTile(null)/digest(null)/spacing<=0 infinite loop/empty pick crash');
    }
    if (!report.coreMods.ctlPollOk || !report.coreMods.ctlCvClean || report.coreMods.hudNullThrew) {
      findings.push('F142: aviation/src/ui.js createControls() leaks canvas listeners / poll(NaN) poison / createHUD().update(null) throw');
    }

    // Visual verification screenshot in walk mode
    await page.evaluate(() => {
      try { YZW.setMode('walk'); } catch (_e) {}
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, `dh26_world_${tag}.jpg`), type: 'jpeg', quality: 75 });

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    if (faults.length) findings.push('YZW.faults: ' + JSON.stringify(faults));
    if (consoleErrs.length) findings.push('consoleErrs: ' + JSON.stringify(consoleErrs));
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R26_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(`=== DEEP HUNT R26 (${tag}) ===`);
    console.log('FINDINGS:', findings.length);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(findings.length ? 1 : 0);
})();
