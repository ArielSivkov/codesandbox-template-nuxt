// Deep interactive bug hunt Round 25 (lane l029 — Continuous Base Packet 029)
// Targets 14 untouched core runtime modules across r1-r24:
// 1. F135 (sky/src/{time,hebrew,zmanim,calib,state}.js -> dist/esh27-sky.js synced 48/48):
//    - hebrew.js: gematria(0/-5/NaN/10000) yields "undefined"/"׳", hebrewFromRd(NaN)/hebrewDate(NaN)/molad(NaN) yield NaN/"undefined", monthName(0) undefined.
//    - zmanim.js: fmtLocal(NaN) yields "NaN:NaN:NaN", shaahZmanitOf(null) throws & nightLen<=0 yields Infinity/NaN, sunrise==null && sunset!=null corrupts shaahZmanitGRA.
//    - time.js: jdFromDate(null) throws, jdFromDate(InvalidDate)/deltaT(NaN)/calendarFromJd(NaN) yield NaN.
//    - calib.js: focalPx(W,0/180/NaN) Infinity/neg/NaN, project(z=0) Infinity/NaN, solveOne(f=0/Rr=0) NaN, solveCamera([])/calibrateFromPhoto(null) throw.
//    - state.js: S.update(InvalidDate/NaN) permanently poisons Sun/Moon/planets cache with NaN; asin(>1) / div-by-0 phase guards.
// 2. F136 (mods/maritime/src/{grid,beach,port}.js + maritime/src/ synced):
//    - grid.js: sampleGrid(g, NaN, NaN) skips bounds check and returns {depth:NaN, shelter:NaN}; profileDepth(NaN)=250; smoothstep(a===b)=NaN;
//      resample([],step)/step<=0 infinite-loop/undefined; smoothLine([])=[undefined,undefined]; pointInPoly(null) throws; decodeTerrainBin(short) throws RangeError.
//    - beach.js: update(NaN, {swash:NaN, lit:NaN}) poisons wet-sand uniforms & swimmer matrices; missing dispose().
//    - port.js: centroid([])=NaN; empty pier pts crashes kit.merge([]); empty buoy/light pts crashes; update(NaN) poisons buoys; missing dispose().
// 3. F137 (aviation/src/{farfield,models,camera,geo,sun,modes}.js synced 48/48):
//    - geo.js: LocalFrame.up(0,-R,0) returns NaN; subsolarPoint(NaN)/ecefToLla(NaN)/wgsToItm(NaN) return NaN.
//    - sun.js: sunLocal(InvalidDate) returns NaN dir/elev/az.
//    - farfield.js: decodeTerrain.at(NaN,NaN)=NaN & isWater(NaN,NaN)=false; setTime(InvalidDate)/update(NaN|center)/fog(NaN) poison uniforms/camera; dispose() leaks _nearSea & can double-dispose shared textures.
//    - camera.js: CameraRig.update(NaN) poisons _sq/q; vertical dive (bu || z) yields zero cross-product & invalid basis.
//    - modes.js: createJetMode/createShipMode update(NaN) permanently poisons rig.look.yaw/pitch; missing dispose().
// 4. F138 (mods/buildings/src/interiors.js, mods/npc/js/bridge-game.js, mods/present/js/app.js + department sources synced):
//    - interiors.js: planApartment(NaN/99) sets best.n=NaN/99; buildProperty({floor:NaN|-3|999, entranceWidth:10|-1}) creates NaN/underground/18k-stair-hang/inverted walls; missing dispose().
//    - bridge-game.js: boot() reads W.ready before checking !W; negative dt unclamped; pointerup never clears down & fires during yz-chess.
//    - present/js/app.js: hhmm(12.999)->"12:60" & NaN->"NaN:NaN"; siteInfo() crashes if site missing; swipe drag misses pointercancel/blur; bar() div-by-0 when h<=0/mx<=0.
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

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&p=r25test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForFunction(() => window.ESH27Sky && window.THREE, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. F135 — Live window.ESH27Sky (time, hebrew, zmanim, calib, state)
    // =========================================================================
    report.sky = await page.evaluate(() => {
      const S = window.ESH27Sky;
      if (!S) return { missing: true };
      const H = S.hebrew;
      const g0 = H.gematria(0), gNeg = H.gematria(-5), gNan = H.gematria(NaN), gBig = H.gematria(10000, true);
      const gemOk = g0 === '' && gNeg === '' && gNan === '' && !/undefined/.test(gBig) && H.gematria(15) === 'ט״ו' && H.gematria(5786, true) === 'ה׳תשפ״ו';

      let hebThrew = false, hebOk = false;
      try {
        const fr = H.hebrewFromRd(NaN);
        const hd = H.hebrewDate(NaN);
        const mo = H.molad(NaN, 7);
        const mn = H.monthName(0, 5786);
        hebOk = Number.isFinite(fr.y) && Number.isFinite(fr.d) && !/undefined|NaN/.test(hd.text) && Number.isFinite(mo.jdUT) && !/undefined|NaN/.test(mo.text) && typeof mn === 'string';
      } catch (e) { hebThrew = true; }

      let zmThrew = false, zmOk = false;
      try {
        const flNan = S.fmtLocal(NaN, 'Asia/Jerusalem', 34.65);
        const szNull = S.shaahZmanitOf(2461000, null);
        const szBadNight = S.shaahZmanitOf(2461001.4, { times: { sunrise: 2461000.2, sunset: 2461001.3 } });
        const tzNan = S.tzOffsetHours(NaN, NaN, NaN);
        zmOk = flNan === '—' && szNull === null && (szBadNight === null || Number.isFinite(szBadNight.hour)) && Number.isFinite(tzNan);
      } catch (e) { zmThrew = true; }

      let tmThrew = false, tmOk = false;
      try {
        const jdN = S.jdFromDate(null);
        const jdBad = S.jdFromDate(new Date('bad'));
        const dtN = S.deltaT(NaN);
        const calN = S.calendarFromJd(NaN);
        tmOk = Number.isFinite(jdN) && Number.isFinite(jdBad) && Number.isFinite(dtN) && Number.isFinite(calN.y) && Number.isFinite(calN.h);
      } catch (e) { tmThrew = true; }

      let calThrew = false, calOk = false;
      try {
        const f0 = S.focalPx(1920, 0), f180 = S.focalPx(1920, 180), fNan = S.focalPx(1920, NaN);
        const pr90 = S.project(0, 0, { yaw: 90, pitch: 0, roll: 0, W: 1000, H: 800, f: 500 });
        const s1 = S.solveOne(0, 0, 500, 400, 1000, 800, 0);
        const scEmpty = S.solveCamera([], { W: 1000, H: 800 });
        const cfNull = S.calibrateFromPhoto(null);
        calOk = Number.isFinite(f0) && f0 > 0 && Number.isFinite(f180) && f180 > 0 && Number.isFinite(fNan) &&
          Number.isFinite(pr90.u) && Number.isFinite(pr90.v) && pr90.front === false &&
          Number.isFinite(s1.yaw) && Number.isFinite(s1.pitch) &&
          scEmpty === null && cfNull === null;
      } catch (e) { calThrew = true; }

      let stateThrew = false, stateOk = false;
      try {
        const st = S.createSkyState({ lat: 31.8, lon: 34.65 });
        st.update(new Date('2026-12-03T10:00:00Z'));
        st.update(new Date('bad'));
        st.update(NaN);
        stateOk = Number.isFinite(st.bodies.Sun.az) && Number.isFinite(st.bodies.Sun.alt) &&
          Number.isFinite(st.bodies.Moon.phase) && Number.isFinite(st.bodies.Moon.semidiameter);
      } catch (e) { stateThrew = true; }

      return { gemOk, g0, gNeg, gNan, gBig, hebThrew, hebOk, zmThrew, zmOk, tmThrew, tmOk, calThrew, calOk, stateThrew, stateOk };
    });

    if (report.sky.missing) findings.push('F135: window.ESH27Sky missing');
    else {
      if (!report.sky.gemOk) findings.push('F135: sky/hebrew.js gematria(0/-5/NaN/10000) returns invalid string');
      if (report.sky.hebThrew || !report.sky.hebOk) findings.push('F135: sky/hebrew.js NaN/OOB month returns NaN or "undefined"');
      if (report.sky.zmThrew || !report.sky.zmOk) findings.push('F135: sky/zmanim.js fmtLocal(NaN)/shaahZmanitOf(null|badNight)/tzOffsetHours(NaN) fails');
      if (report.sky.tmThrew || !report.sky.tmOk) findings.push('F135: sky/time.js jdFromDate(null|bad)/deltaT(NaN)/calendarFromJd(NaN) throws or NaN');
      if (report.sky.calThrew || !report.sky.calOk) findings.push('F135: sky/calib.js focalPx/project(z=0)/solveOne(f=0)/solveCamera([])/calibrateFromPhoto(null) fails');
      if (report.sky.stateThrew || !report.sky.stateOk) findings.push('F135: sky/state.js update(InvalidDate/NaN) poisons Sun/Moon cache with NaN');
    }

    // =========================================================================
    // 2. F136 — Maritime Sub-Modules (grid.js, beach.js, port.js)
    // =========================================================================
    report.maritimeSub = await page.evaluate(async () => {
      const T = window.THREE;
      const Grid = await import('./mods/maritime/src/grid.js');
      const Beach = await import('./mods/maritime/src/beach.js');
      const Port = await import('./mods/maritime/src/port.js');

      const g = Grid.buildGrid({
        x0: -200, z0: -200, nx: 17, nz: 17, cs: 25,
        classify: (x, _z) => ({ land: x >= 0, h: x >= 0 ? 2 : 0 }),
      });
      const pdNan = Grid.profileDepth(NaN);
      const sgNan = Grid.sampleGrid(g, NaN, NaN);
      const ssEq = Grid.smoothstep(5, 5, 5);
      let pipThrew = false;
      try { Grid.pointInPoly(null, 0, 0); } catch (e) { pipThrew = true; }
      let slEmptyOk = false, rsEmptyOk = false;
      try { const slEmpty = Grid.smoothLine([], 2); slEmptyOk = Array.isArray(slEmpty) && slEmpty.length === 0; } catch (e) {}
      try { const rsEmpty = Grid.resample([], 5); rsEmptyOk = Array.isArray(rsEmpty) && rsEmpty.length === 0; } catch (e) {}
      // Avoid hanging before fix: only invoke resample(line, 0) if guarded in source
      const gridSrc = await fetch('./mods/maritime/src/grid.js').then(r => r.text());
      const hasResampleGuard = /step\s*<=\s*0|!Number\.isFinite\(step\)/.test(gridSrc);
      const rsZeroOk = hasResampleGuard ? (Grid.resample([[0, 0], [10, 0]], 0).length === 2) : false;
      let decErrKind = 'none';
      try { Grid.decodeTerrainBin(new Uint8Array(4)); } catch (e) { decErrKind = e.name + ':' + e.message; }
      const decOk = /YZT1|short|invalid/i.test(decErrKind) && !/^RangeError/.test(decErrKind);

      // Beach NaN & dispose
      const b = Beach.createBeach(T, {
        grid: g,
        seaHeight: () => 0.2,
        maxTowers: 2,
      });
      b.update(NaN, { swash: NaN, lit: NaN });
      const beachUniformsFinite = !b.shore || (
        Number.isFinite(b.shore.material.uniforms.uTime.value) &&
        Number.isFinite(b.shore.material.uniforms.uSwash.value) &&
        Number.isFinite(b.shore.material.uniforms.uLit.value)
      );
      const beachHasDispose = typeof b.dispose === 'function';
      if (beachHasDispose) b.dispose();

      // Port edge cases: pier with <2 pts, light/buoy with empty pts, update(NaN), dispose()
      let portThrew = false, portHasDispose = false, portBuoyFinite = true;
      try {
        const p = Port.createPort(T, {
          features: [
            { kind: 'pier', pts: [[10, 10]], width: 3 },
            { kind: 'light', pts: [] },
            { kind: 'buoy', pts: [] },
            { kind: 'buoy', pts: [[-50, 0]] },
            { kind: 'river', pts: [[10, 10]] },
          ],
          grid: g,
          seaHeight: (_x, _z, t) => Math.sin(t),
        });
        p.update(NaN);
        const bm = p.group.getObjectByName('buoys');
        if (bm && bm.instanceMatrix && bm.instanceMatrix.array) {
          portBuoyFinite = Array.from(bm.instanceMatrix.array).every(Number.isFinite);
        }
        portHasDispose = typeof p.dispose === 'function';
        if (portHasDispose) p.dispose();
      } catch (e) { portThrew = true; }

      return {
        pdNanFiniteZero: Number.isFinite(pdNan) && pdNan === 0,
        sgNanOk: Number.isFinite(sgNan.depth) && sgNan.depth === 250 && Number.isFinite(sgNan.shelter),
        ssEqFinite: Number.isFinite(ssEq),
        pipThrew,
        slEmptyOk,
        rsEmptyOk,
        rsZeroOk,
        decOk,
        beachUniformsFinite,
        beachHasDispose,
        portThrew,
        portBuoyFinite,
        portHasDispose,
      };
    });

    if (!report.maritimeSub.pdNanFiniteZero) findings.push('F136: grid.js profileDepth(NaN) returns 250 instead of 0');
    if (!report.maritimeSub.sgNanOk) findings.push('F136: grid.js sampleGrid(g, NaN, NaN) returns NaN instead of open-sea fallback');
    if (!report.maritimeSub.ssEqFinite) findings.push('F136: grid.js smoothstep(a===b) returns NaN');
    if (report.maritimeSub.pipThrew) findings.push('F136: grid.js pointInPoly(null) throws TypeError');
    if (!report.maritimeSub.slEmptyOk || !report.maritimeSub.rsEmptyOk || !report.maritimeSub.rsZeroOk) findings.push('F136: grid.js smoothLine([])/resample([],step<=0) fails or risks infinite loop');
    if (!report.maritimeSub.decOk) findings.push('F136: grid.js decodeTerrainBin(short) throws raw RangeError');
    if (!report.maritimeSub.beachUniformsFinite || !report.maritimeSub.beachHasDispose) findings.push('F136: beach.js poisons uniforms on NaN or lacks dispose()');
    if (report.maritimeSub.portThrew || !report.maritimeSub.portBuoyFinite || !report.maritimeSub.portHasDispose) findings.push('F136: port.js crashes on degenerate features, poisons buoy on NaN, or lacks dispose()');

    // =========================================================================
    // 3. F137 — Aviation Sub-Modules (geo, sun, farfield, camera, modes, models)
    // =========================================================================
    report.aviationSub = await page.evaluate(async () => {
      const T = window.THREE;
      const Geo = await import('./mods/aviation/src/geo.js');
      const Sun = await import('./mods/aviation/src/sun.js');
      const FF = await import('./mods/aviation/src/farfield.js');
      const Cam = await import('./mods/aviation/src/camera.js');
      const Modes = await import('./mods/aviation/src/modes.js');

      const frame = new Geo.LocalFrame();
      const upCtr = frame.up(frame.center.x, frame.center.y, frame.center.z, {});
      const ssNan = Geo.subsolarPoint(NaN, 0, 0);
      const llaNan = Geo.ecefToLla(NaN, NaN, NaN);
      const itmNan = Geo.wgsToItm(NaN, NaN);
      const geoOk = Number.isFinite(upCtr.x) && Number.isFinite(upCtr.y) && Number.isFinite(upCtr.z) &&
        Number.isFinite(ssNan.lon) && Number.isFinite(llaNan.lat) && Number.isFinite(itmNan.E);

      const slBad = Sun.sunLocal(new Date('bad'), frame);
      const sunOk = Number.isFinite(slBad.dir.x) && Number.isFinite(slBad.dir.y) && Number.isFinite(slBad.dir.z) && Number.isFinite(slBad.elevation);

      // decodeTerrain NaN checks
      const rawBuf = new Int16Array([10, 20, 30, 40]);
      const b64 = btoa(String.fromCharCode(...new Uint8Array(rawBuf.buffer)));
      const tr = FF.decodeTerrain({ nx: 2, ny: 2, bbox: [34, 31, 35, 32], step: 1, data: b64 });
      const trAtNan = tr.at(NaN, NaN);
      const trWaterNan = tr.isWater(NaN, NaN);
      const trOk = Number.isFinite(trAtNan) && trAtNan === 0 && trWaterNan === true;

      // FarField NaN/center update + setTime(bad) + fog(NaN) + _nearSea dispose
      const tex1 = new T.DataTexture(new Uint8Array([10, 20, 30, 255]), 1, 1, T.RGBAFormat);
      const tex2 = new T.DataTexture(new Uint8Array([10, 20, 30, 255]), 1, 1, T.RGBAFormat);
      const ff = new FF.FarField(T, {
        frame,
        region: { bbox: [34, 31, 35, 32], land: [], lakes: [] },
        world: { land: [] },
        terrain: tr,
        quality: 0,
        textures: { region: tex1, globe: tex2 },
      });
      const dummyCam = new T.PerspectiveCamera(60, 1, 1, 1000);
      ff.setTime(new Date('bad'));
      ff.update({ x: NaN, y: NaN, z: NaN }, dummyCam);
      ff.update(frame.center, dummyCam);
      const fogOut = ff.fog({}, NaN, NaN);
      const ffFinite = Number.isFinite(ff.sun.x) && Number.isFinite(ff.alt) &&
        Number.isFinite(ff.cam.near) && Number.isFinite(ff.cam.far) &&
        Number.isFinite(ff.globe.position.x) && Number.isFinite(fogOut.density) && Number.isFinite(fogOut.r);
      const nearSea = ff.makeSeaMaterial();
      let nearSeaDisposed = false;
      const origDisp = nearSea.dispose.bind(nearSea);
      nearSea.dispose = () => { nearSeaDisposed = true; origDisp(); };
      ff.dispose();

      // CameraRig NaN dt + vertical dive collinearity
      const rig = new Cam.CameraRig(T);
      const pose = { pos: { x: 0, y: 500, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } };
      rig.update(0.016, pose, { x: 0, y: 1, z: 0 }, { dist: 20, height: 5 });
      rig.update(NaN, pose, { x: 0, y: 1, z: 0 }, { dist: 20, height: 5 });
      const rigNanOk = Number.isFinite(rig.pos.x) && Number.isFinite(rig.q.w);
      // Vertical dive: pitch +90 deg so back=(0,1,0) collinear with up=(0,1,0)
      const qVert = new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, 0, 0));
      rig.ok = false;
      rig.update(0.016, { pos: { x: 0, y: 500, z: 0 }, q: qVert }, { x: 0, y: 1, z: 0 }, { dist: 20, height: 0, ahead: 10 });
      const qLen = Math.hypot(rig.q.x, rig.q.y, rig.q.z, rig.q.w);
      const rigVertOk = Number.isFinite(rig.q.x) && Math.abs(qLen - 1) < 1e-3 && Number.isFinite(rig.pos.y);

      // Modes update(NaN) + dispose()
      const tmpScene = new T.Scene();
      const mw = Modes.makeWorld({ frame, far: null, city: null, runway: null });
      const jm = Modes.createJetMode({ THREE: T, scene: tmpScene, world: mw, frame });
      jm.enter({ x: 0, y: 300, z: 0, speed: 120 });
      jm.update(NaN, {});
      const jetLookFinite = Number.isFinite(jm.rig.look.yaw) && Number.isFinite(jm.rig.look.pitch);
      const jetHasDispose = typeof jm.dispose === 'function';
      if (jetHasDispose) jm.dispose();

      const sm = Modes.createShipMode({ THREE: T, scene: tmpScene, world: mw, frame });
      sm.enter({ x: 0, y: 1000, z: 0, speed: 200 });
      sm.update(NaN, {});
      const shipLookFinite = Number.isFinite(sm.rig.look.yaw) && Number.isFinite(sm.rig.look.pitch);
      const shipHasDispose = typeof sm.dispose === 'function';
      if (shipHasDispose) sm.dispose();

      return { geoOk, sunOk, trOk, ffFinite, nearSeaDisposed, rigNanOk, rigVertOk, jetLookFinite, jetHasDispose, shipLookFinite, shipHasDispose, tmpSceneLeft: tmpScene.children.length };
    });

    if (!report.aviationSub.geoOk) findings.push('F137: aviation/geo.js up(center)/subsolarPoint(NaN)/ecefToLla(NaN)/wgsToItm(NaN) yields NaN');
    if (!report.aviationSub.sunOk) findings.push('F137: aviation/sun.js sunLocal(InvalidDate) yields NaN');
    if (!report.aviationSub.trOk) findings.push('F137: aviation/farfield.js decodeTerrain.at/isWater fails on NaN');
    if (!report.aviationSub.ffFinite || !report.aviationSub.nearSeaDisposed) findings.push('F137: aviation/farfield.js poisons state on NaN/InvalidDate/center or leaks _nearSea in dispose()');
    if (!report.aviationSub.rigNanOk || !report.aviationSub.rigVertOk) findings.push('F137: aviation/camera.js poisons quaternion on NaN dt or vertical dive collinearity');
    if (!report.aviationSub.jetLookFinite || !report.aviationSub.jetHasDispose || !report.aviationSub.shipLookFinite || !report.aviationSub.shipHasDispose) {
      findings.push('F137: aviation/modes.js permanently poisons rig.look on NaN dt or lacks dispose()');
    }

    // =========================================================================
    // 4. F138 — Interiors + NPC bridge-game.js + Present app.js
    // =========================================================================
    report.misc = await page.evaluate(async () => {
      const T = window.THREE;
      // Load interiors.js via script text evaluation into clean sandboxed scope
      const intSrc = await fetch('./mods/buildings/src/interiors.js').then(r => r.text());
      const mod = { exports: {} };
      new Function('module', 'exports', intSrc)(mod, mod.exports);
      const INT = mod.exports;

      const pNan = INT.planApartment(NaN), p99 = INT.planApartment(99);
      const planNOk = pNan.n === 4 && p99.n === 4;

      const propBad = INT.buildProperty(T, { rooms: 4, floor: NaN, entranceWidth: 10 });
      const posArr = propBad.group.children[0].geometry.attributes.position.array;
      const propNanFinite = Array.from(posArr).every(Number.isFinite);
      const propHuge = INT.buildProperty(T, { rooms: 4, floor: 500, entranceWidth: -2 });
      const propHugeClamped = propHuge.tris < 60000;
      const propHasDispose = typeof propBad.dispose === 'function';
      if (propHasDispose) { propBad.dispose(); propHuge.dispose(); }

      const bgSrc = await fetch('./mods/npc/js/bridge-game.js').then(r => r.text());
      const bgGuardsW = /!G\s*\|\|\s*!G\.S\s*\|\|\s*!G\.S\.started\s*\|\|\s*!W\s*\|\|\s*!W\.ready/.test(bgSrc);
      const bgGuardsTap = /down\s*=\s*null/.test(bgSrc) && /yz-chess/.test(bgSrc) && /Math\.max\(0/.test(bgSrc);

      const appSrc = await fetch('./mods/present/js/app.js').then(r => r.text());
      const appHhmmFixed = /Math\.round\(.*60\)/.test(appSrc) && /totalMin|min\s*>=\s*60|>= 60/.test(appSrc);
      const appSiteGuard = /if\s*\(\s*!b\s*\)\s*return/.test(appSrc);
      const appSwipeCancel = /pointercancel/.test(appSrc);
      const appBarGuard = /mx\s*>\s*0|Math\.max\(.+mx/.test(appSrc) && /h\s*>\s*0/.test(appSrc);

      return { planNOk, propNanFinite, propHugeClamped, propHasDispose, bgGuardsW, bgGuardsTap, appHhmmFixed, appSiteGuard, appSwipeCancel, appBarGuard };
    });

    if (!report.misc.planNOk || !report.misc.propNanFinite || !report.misc.propHugeClamped || !report.misc.propHasDispose) {
      findings.push('F138: buildings/interiors.js planApartment(NaN/99), buildProperty(floor:NaN/500, entranceWidth:10/-2), or missing dispose()');
    }
    if (!report.misc.bgGuardsW || !report.misc.bgGuardsTap) {
      findings.push('F138: npc/bridge-game.js misses !W guard in boot(), down reset / yz-chess guard, or dt>=0 clamp');
    }
    if (!report.misc.appHhmmFixed || !report.misc.appSiteGuard || !report.misc.appSwipeCancel || !report.misc.appBarGuard) {
      findings.push('F138: present/app.js hhmm "12:60"/NaN, siteInfo null guard, swipe pointercancel, or bar() div-by-0');
    }

    // Visual verification shot of Ashdod sky + coastline
    await page.evaluate(() => {
      try { YZW.setMode('walk'); } catch (_e) {}
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, `dh25_sky_coast_${tag}.jpg`), type: 'jpeg', quality: 75 });

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    if (faults.length) findings.push('YZW.faults: ' + JSON.stringify(faults));
    if (consoleErrs.length) findings.push('consoleErrs: ' + JSON.stringify(consoleErrs));
    report.findings = findings;

    fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R25_RESULTS.json'), JSON.stringify(report, null, 2));
    console.log(`=== DEEP HUNT R25 (${tag}) ===`);
    console.log('FINDINGS:', findings.length);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(findings.length ? 1 : 0);
})();
