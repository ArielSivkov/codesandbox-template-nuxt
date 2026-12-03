// Deep interactive bug hunt Round 24 (lane l029 — Continuous Base Packet 029)
// Targets 18 plugins/modules r1-r23 did not cover:
// 1. F131 (mods/maritime/maritime.js, src/geom.js, src/waves.js, src/seastate.js, src/boat.js, src/ais.js, src/traffic.js, adapters/45-maritime.js):
//    - geom.js instanced() leaves frustumCulled=true on all ships/yachts/cranes/umbrellas/swimmers InstancedMeshes.
//    - maritime.js lacks dispose() -> 45-maritime.js leaks ocean DataTextures/geom/mat, traffic/port/beach meshes, boatGeo & AIS timer.
//    - waves.js / seastate.js / boat.js / ais.js / traffic.js NaN/null/zero-div/OOB/timer-leak bugs.
// 2. F132 (aviation/src/atmo.js, aviation/src/jet.js, aviation/src/spaceship.js — synced 48/48):
//    - isa(NaN) returns all NaN; JetSim/ShipSim update(NaN) & clamp(NaN) poison acc/pos/vel/q permanently;
//      ShipSim.orbit() at exact parabolic escape yields NaN peri; liftSlope/thrustAvail NaN/neg-rho poison.
// 3. F133 (physics/src/drone.js, wind.js, sun.js, shadow.js + mods/physics/esh27-physics.js):
//    - createStepper().advance(-5/NaN) rewinds/NaNs simTime; drone.step(NaN) poisons state;
//      wind.step(-1/NaN) takes sqrt(neg)=NaN poisoning gusts; seaUstar(5,0) & ashraeR(-5,10) NaN;
//      refractionNOAA(..., -273) div-by-0; tzOffsetMinutes(InvalidDate) / sunTimes(..., NaN) throws RangeError;
//      shadowFromSun(10, null / elev=90) & shadowPolygon(null) / pointInPolygon(null) throw or return Infinity.
// 4. F134 (mods/plugins/buildings/dept/typology.js, landmarks.js, facades.js, mods/npc/js/crowd.js, mods/present/js/story.js):
//    - typology.classify(null) / footprintDims(null) / pack(..., null) throw; nightFactor(NaN) / roofKit(..., NaN) NaN.
//    - landmarks.toSample(null) throws; targetHeight({floors:-3}) negative.
//    - facades.js dispose() omits inst[kd].dispose() & texture dispose; applyNight(NaN, NaN) poisons uNight.
//    - crowd.js cr.end(cam, -5/Infinity) & cr.setLight(NaN) poison uTime/uLight; cr.dispose() omits base b.geo.dispose().
//    - story.js nearestStreet(null, null) throws; window/top shots throw TypeError when site/windowView is null; hhmm(12.999) -> "12:60".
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

    await page.goto(`http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro&p=r24test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
    await page.waitForFunction(() => {
      const ps = YZW.plugins();
      const ma = ps.find(x => x.id === 'maritime');
      const av = ps.find(x => x.id === 'aviation');
      const ph = ps.find(x => x.id === 'physics');
      const bl = ps.find(x => x.id === 'buildings');
      return (!ma || ma.state === 'on') && (!av || av.state === 'on') && (!ph || ph.state === 'on') && (!bl || bl.state === 'on');
    }, null, { timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(800);

    // =========================================================================
    // 1. F131 — Maritime core + 45-maritime
    // =========================================================================
    report.maritime = await page.evaluate(async () => {
      const T = window.THREE;
      // Check live maritime InstancedMeshes frustumCulled
      let liveInstTotal = 0, liveInstCulledTrue = 0;
      const culledNames = [];
      const marGrp = YZW.world.scene.getObjectByName('yz:maritime');
      if (marGrp) {
        marGrp.traverse(o => {
          if (o.isInstancedMesh) {
            liveInstTotal++;
            if (o.frustumCulled !== false) { liveInstCulledTrue++; culledNames.push(o.name || 'unnamed'); }
          }
        });
      }

      const marMod = await import(new URL('mods/maritime/maritime.js', location.href).href);
      const wavesMod = await import(new URL('mods/maritime/src/waves.js', location.href).href);
      const seaMod = await import(new URL('mods/maritime/src/seastate.js', location.href).href);
      const boatMod = await import(new URL('mods/maritime/src/boat.js', location.href).href);
      const aisMod = await import(new URL('mods/maritime/src/ais.js', location.href).href);
      const trafficMod = await import(new URL('mods/maritime/src/traffic.js', location.href).href);
      const oceanMod = await import(new URL('mods/maritime/src/ocean.js', location.href).href);

      // waves.js guards
      const wOmegaBad = wavesMod.omegaFromK(0) + wavesMod.omegaFromK(-1) + wavesMod.omegaFromK(NaN);
      const wKBad = wavesMod.kFromOmega(0, 10) + wavesMod.kFromOmega(-1, 10) + wavesMod.kFromOmega(NaN, 10) + wavesMod.kFromOmega(1, 0);
      const wCgBad = wavesMod.groupSpeed(0, 10) + wavesMod.groupSpeed(0.1, 0);
      const wSet = wavesMod.buildWaveSet({ wind: { Hs: 1, Tp: 6, dirX: 1, dirZ: 0 } });
      const surf = wavesMod.createSurface(wSet);
      const surfNanH = surf.height(0, 0, NaN);
      const surfZeroE = surf.normal(0, 0, 1, 0);
      const wavesFinite = Number.isFinite(wOmegaBad) && Number.isFinite(wKBad) && Number.isFinite(wCgBad)
        && Number.isFinite(surfNanH) && Number.isFinite(surfZeroE.x) && Number.isFinite(surfZeroE.y);

      // seastate.js guards
      const fvNeg = seaMod.frictionVelocity(-50);
      const flNan = seaMod.fetchLimited(5, NaN);
      let seaNullThrew = false, seaNanFinite = false;
      try {
        const s0 = seaMod.seaStateFromWind(null);
        const s1 = seaMod.seaStateFromWind({ x: NaN, z: NaN });
        seaNanFinite = Number.isFinite(s0.HsTotal) && Number.isFinite(s1.HsTotal) && Number.isFinite(s1.whitecaps);
      } catch (e) { seaNullThrew = true; }
      const seaFinite = Number.isFinite(fvNeg.ustar) && Number.isFinite(flNan.Hs) && !seaNullThrew && seaNanFinite;

      // boat.js guards
      const bt = boatMod.createBoat({ heightAt: () => 0, x: 0, z: 0, h: 0, t: 0 });
      bt.step(NaN, { throttle: NaN, steer: NaN });
      bt.step(0.016, { throttle: 0.5, steer: 0.1 });
      const boatAfterNanFinite = Number.isFinite(bt.state.time) && Number.isFinite(bt.state.x) && Number.isFinite(bt.state.u) && Number.isFinite(bt.state.h);
      bt.place(NaN, NaN, NaN, NaN);
      const boatPlaceFinite = Number.isFinite(bt.state.x) && Number.isFinite(bt.state.z) && Number.isFinite(bt.state.h) && Number.isFinite(bt.state.time);

      // ais.js guards
      let aisNullThrew = false, aisPoleFinite = false;
      try {
        const dr0 = aisMod.deadReckon(null, NaN);
        const dr1 = aisMod.deadReckon({ lat: 90, lon: 34, sog: 10, cog: 90, ts: 0 }, 1000);
        const dr2 = aisMod.deadReckon({ lat: 31.8, lon: 34.6, sog: 10, cog: 90, ts: 0 }, NaN);
        aisPoleFinite = !!dr0 && Number.isFinite(dr1.lat) && Number.isFinite(dr1.lon) && Number.isFinite(dr2.lat);
      } catch (e) { aisNullThrew = true; }
      // ServerProxyAIS double start() timer leak check
      let wsCreated = 0, wsClosed = 0;
      class FakeWS { constructor() { wsCreated++; } close() { wsClosed++; } }
      const proxy = new aisMod.ServerProxyAIS('ws://127.0.0.1:1/test', { WebSocketImpl: FakeWS });
      proxy.start();
      const t1 = proxy.timer;
      proxy.start();
      const wsPrevClosed = wsClosed >= 1;
      proxy.stop();
      const proxyCleaned = !proxy.ws && !proxy.timer;

      // traffic.js OOB & setAIS(null) check
      const dummyGrid = { x0: 0, z0: 0, nx: 4, nz: 4, cs: 25, depth: new Float32Array(16).fill(10), shelter: new Float32Array(16).fill(1) };
      const tmpOcean = oceanMod.createOcean(T, { grid: dummyGrid });
      const tr = trafficMod.createTraffic(T, { features: [], seaHeight: () => 0, oceanUniforms: tmpOcean.uniforms, llToScene: (la, lo) => ({ x: la, z: lo }) });
      let trafficNullThrew = false, trafficOobThrew = false;
      try { tr.setAIS(null, 'offline'); } catch (e) { trafficNullThrew = true; }
      try {
        const many = Array.from({ length: 65 }, (_, i) => ({ mmsi: i + 1, type: i % 2 ? 'tanker' : 'cargo', lat: 31.8, lon: 34.6, sog: 12, cog: 90, ts: Date.now() }));
        tr.setAIS(many, 'fixture');
        tr.update(1, { x: 4, z: 0 }, []);
      } catch (e) { trafficOobThrew = true; }
      const trafficCountsClamped = tr.group.children.every(m => !m.isInstancedMesh || m.count <= m.instanceMatrix.count);

      // maritime.js dispose() + NaN update/setWind/setSun check
      const tmpScene = new T.Scene();
      const tf = { toITM: (x, z) => ({ E: 165000 + x, N: 634000 - z }), toScene: (E, N) => ({ x: E - 165000, z: -(N - 634000) }) };
      const M = marMod.createMaritime(T, {
        scene: tmpScene,
        toScene: tf.toScene,
        tileFrame: tf,
        bboxITM: [164800, 633800, 165200, 634200],
        cs: 100, seaPadM: 200, padNS: 200,
        classify: (x) => ({ land: x > 0, h: x > 0 ? 5 : 0 }),
      });
      const hasDispose = typeof M.dispose === 'function';
      let marNanThrew = false;
      try {
        M.setWind(null);
        M.setSun(null);
        M.update(NaN, new T.PerspectiveCamera(), { boats: [] });
      } catch (e) { marNanThrew = true; }
      const marTimeFinite = Number.isFinite(M.time);
      let gridTexDisposed = false, normTexDisposed = false;
      const origG = M.ocean.uniforms.uGrid.value.dispose.bind(M.ocean.uniforms.uGrid.value);
      M.ocean.uniforms.uGrid.value.dispose = () => { gridTexDisposed = true; origG(); };
      const origN = M.ocean.uniforms.uNorm.value.dispose.bind(M.ocean.uniforms.uNorm.value);
      M.ocean.uniforms.uNorm.value.dispose = () => { normTexDisposed = true; origN(); };
      if (hasDispose) M.dispose();
      const tmpSceneChildrenAfterDispose = tmpScene.children.length;

      // Clean temp ocean/traffic
      tmpOcean.uniforms.uGrid.value.dispose(); tmpOcean.uniforms.uNorm.value.dispose();
      tmpOcean.mesh.geometry.dispose(); tmpOcean.mesh.material.dispose();
      if (typeof tr.dispose === 'function') tr.dispose();

      return {
        liveInstTotal, liveInstCulledTrue, culledNames,
        wavesFinite, seaFinite, boatAfterNanFinite, boatPlaceFinite,
        aisNullThrew, aisPoleFinite, wsPrevClosed, proxyCleaned,
        trafficNullThrew, trafficOobThrew, trafficCountsClamped,
        hasDispose, marNanThrew, marTimeFinite, gridTexDisposed, normTexDisposed, tmpSceneChildrenAfterDispose,
      };
    });

    const ma = report.maritime;
    if (ma.liveInstCulledTrue > 0) findings.push(`R24-A1: ${ma.liveInstCulledTrue}/${ma.liveInstTotal} maritime InstancedMeshes have frustumCulled=true: ${ma.culledNames.join(',')}`);
    if (!ma.wavesFinite) findings.push(`R24-A2: waves.js non-finite on 0/neg/NaN inputs`);
    if (!ma.seaFinite) findings.push(`R24-A3: seastate.js non-finite or threw on null/neg/NaN wind`);
    if (!ma.boatAfterNanFinite || !ma.boatPlaceFinite) findings.push(`R24-A4: boat.js step/place NaN poison: after=${ma.boatAfterNanFinite}, place=${ma.boatPlaceFinite}`);
    if (ma.aisNullThrew || !ma.aisPoleFinite || !ma.wsPrevClosed || !ma.proxyCleaned) findings.push(`R24-A5: ais.js guard/leak failure: ${JSON.stringify({ aisNullThrew: ma.aisNullThrew, aisPoleFinite: ma.aisPoleFinite, wsPrevClosed: ma.wsPrevClosed, proxyCleaned: ma.proxyCleaned })}`);
    if (ma.trafficNullThrew || ma.trafficOobThrew || !ma.trafficCountsClamped) findings.push(`R24-A6: traffic.js null/OOB failure: ${JSON.stringify({ trafficNullThrew: ma.trafficNullThrew, trafficOobThrew: ma.trafficOobThrew, trafficCountsClamped: ma.trafficCountsClamped })}`);
    if (!ma.hasDispose || ma.marNanThrew || !ma.marTimeFinite || !ma.gridTexDisposed || !ma.normTexDisposed || ma.tmpSceneChildrenAfterDispose > 0) {
      findings.push(`R24-A7: maritime.js dispose/NaN failure: hasDispose=${ma.hasDispose}, marNanThrew=${ma.marNanThrew}, timeFinite=${ma.marTimeFinite}, texDisposed=${ma.gridTexDisposed}/${ma.normTexDisposed}, sceneLeft=${ma.tmpSceneChildrenAfterDispose}`);
    }

    // =========================================================================
    // 2. F132 — Aviation core (atmo.js, jet.js, spaceship.js)
    // =========================================================================
    report.aviation = await page.evaluate(async () => {
      const atmoMod = await import(new URL('mods/aviation/src/atmo.js', location.href).href);
      const jetMod = await import(new URL('mods/aviation/src/jet.js', location.href).href);
      const shipMod = await import(new URL('mods/aviation/src/spaceship.js', location.href).href);

      const aNan = atmoMod.isa(NaN);
      const atmoFinite = Number.isFinite(aNan.T) && Number.isFinite(aNan.rho) && Number.isFinite(aNan.a) && Number.isFinite(aNan.p);

      const jAeroFinite = Number.isFinite(jetMod.liftSlope(jetMod.FIGHTER, NaN))
        && Number.isFinite(jetMod.liftCoef(jetMod.FIGHTER, NaN, NaN))
        && Number.isFinite(jetMod.thrustAvail(jetMod.FIGHTER, NaN, NaN, -1, NaN));

      const jet = new jetMod.JetSim();
      jet.reset({ y: 500, speed: 180 });
      let jetThrew = false;
      try {
        jet.update(NaN, null);
        jet.update(0.05, { pitch: NaN, roll: NaN, yaw: NaN, throttle: NaN });
        jet.update(0.05, { pitch: 0, roll: 0, yaw: 0, throttle: 0.7 });
      } catch (e) { jetThrew = true; }
      const jetFinite = !jetThrew && Number.isFinite(jet.acc) && Number.isFinite(jet.thr) && Number.isFinite(jet.pos.x) && Number.isFinite(jet.pos.y) && Number.isFinite(jet.vel.x) && Number.isFinite(jet.q.w);

      const shipWorld = { center: { x: 0, y: -6371000, z: 0 }, R: 6371000, surface: () => ({ y: 0, type: 'ground' }) };
      const ship = new shipMod.ShipSim(shipMod.SHIP, shipWorld);
      ship.reset({ y: 200000, vx: 7800, newtonian: true });
      let shipThrew = false;
      try {
        ship.update(NaN, null);
        ship.update(0.05, { pitch: NaN, yaw: NaN, roll: NaN, thrust: NaN, strafeX: NaN, strafeY: NaN });
        ship.update(0.05, {});
      } catch (e) { shipThrew = true; }
      const shipFinite = !shipThrew && Number.isFinite(ship.acc) && Number.isFinite(ship.pos.x) && Number.isFinite(ship.vel.x) && Number.isFinite(ship.q.w);

      // Parabolic escape orbit(): 2/r - V2/mu === 0 => a = Infinity => a*(1-e) must NOT be NaN
      const r0 = ship.r();
      const vEsc = Math.sqrt(2 * ship.mu / r0);
      ship.vel = { x: vEsc, y: 0, z: 0 };
      const orb = ship.orbit();
      const orbitPeriFinite = Number.isFinite(orb.peri) && Number.isFinite(orb.e);

      return { atmoFinite, jAeroFinite, jetFinite, shipFinite, orbitPeriFinite, orbPeri: orb.peri };
    });

    const av = report.aviation;
    if (!av.atmoFinite) findings.push(`R24-B1: aviation/atmo.js isa(NaN) returned non-finite`);
    if (!av.jAeroFinite) findings.push(`R24-B2: aviation/jet.js aero helpers non-finite on NaN/neg-rho`);
    if (!av.jetFinite) findings.push(`R24-B3: aviation/jet.js JetSim poisoned/threw on NaN dt/inputs`);
    if (!av.shipFinite) findings.push(`R24-B4: aviation/spaceship.js ShipSim poisoned/threw on NaN dt/inputs`);
    if (!av.orbitPeriFinite) findings.push(`R24-B5: aviation/spaceship.js orbit() parabolic escape peri=${av.orbPeri}`);

    // =========================================================================
    // 3. F133 — Physics core (ESH27Physics bundle + physics/src ESM modules)
    // =========================================================================
    report.physics = await page.evaluate(async () => {
      const PH = window.ESH27Physics;
      const droneMod = await import(new URL('mods/physics/src/drone.js', location.href).href);
      const windMod = await import(new URL('mods/physics/src/wind.js', location.href).href);
      const sunMod = await import(new URL('mods/physics/src/sun.js', location.href).href);
      const shMod = await import(new URL('mods/physics/src/shadow.js', location.href).href);

      function checkSuite(P) {
        const dr = P.createDrone({ position: [0, 10, 0] });
        const stp = P.createStepper(dr);
        stp.advance(-5, {});
        stp.advance(NaN, null);
        stp.advance(0.05, { throttle: NaN, pitch: NaN, roll: NaN, yaw: NaN });
        const droneOk = stp.steps > 0 && Number.isFinite(stp.time) && stp.time > 0 && Number.isFinite(dr.s.p.y) && Number.isFinite(dr.s.q.w);

        const w = P.createWind({ speed10: 6, gusts: true });
        w.step(-1, 10);
        w.step(NaN, 10);
        w.step(0.05, 10);
        const gs = w.gustState();
        const atBad = w.at(NaN, NaN, NaN);
        const windOk = Number.isFinite(gs.u) && Number.isFinite(gs.v) && Number.isFinite(gs.w)
          && Number.isFinite(P.seaUstar(5, 0)) && Number.isFinite(P.ashraeR(-5, 10))
          && Number.isFinite(atBad.speed);

        let sunThrew = false;
        let refrFinite = false, tzOk = false, timesOk = false;
        try {
          const rBad = P.refractionNOAA(10, 1010, -273);
          const rNan = P.refractionNOAA(NaN);
          refrFinite = Number.isFinite(rBad) && Number.isFinite(rNan);
          const off = P.tzOffsetMinutes(new Date(NaN));
          tzOk = Number.isFinite(off);
          const tm = P.sunTimes(2026, 6, 21, 31.8, NaN);
          timesOk = !!tm && Number.isFinite(tm.utcOffsetMin);
        } catch (e) { sunThrew = true; }

        let shadowThrew = false, shadowOk = false;
        try {
          const s0 = P.shadowFromSun(10, null);
          const s90 = P.shadowFromSun(10, { elevation: 90, azimuth: 180 });
          const sp0 = P.shadowPolygon(null, 10, { x: 0, y: 1, z: 0 });
          const pip0 = P.pointInPolygon(0, 0, null);
          shadowOk = s0 === null && (s90 === null || (Number.isFinite(s90.length) && Number.isFinite(s90.penumbra))) && sp0 === null && pip0 === false;
        } catch (e) { shadowThrew = true; }

        return { droneOk, windOk, sunOk: !sunThrew && refrFinite && tzOk && timesOk, shadowOk: !shadowThrew && shadowOk };
      }

      const bundleRes = checkSuite(PH);
      const esmRes = checkSuite({ ...droneMod, ...windMod, ...sunMod, ...shMod });
      return { bundle: bundleRes, esm: esmRes };
    });

    for (const [k, r] of [['bundle', report.physics.bundle], ['esm', report.physics.esm]]) {
      if (!r.droneOk) findings.push(`R24-C1(${k}): physics drone/stepper poisoned on neg/NaN dt or input`);
      if (!r.windOk) findings.push(`R24-C2(${k}): physics wind poisoned on neg/NaN dt or seaUstar/ashraeR`);
      if (!r.sunOk) findings.push(`R24-C3(${k}): physics sun threw/non-finite on tempC=-273 / InvalidDate / NaN lon`);
      if (!r.shadowOk) findings.push(`R24-C4(${k}): physics shadow threw/non-finite on null / elev=90`);
    }

    // =========================================================================
    // 4. F134 — Buildings dept (typology/landmarks/facades) + NPCCrowd + ESHStory
    // =========================================================================
    report.misc = await page.evaluate(async () => {
      const loadScript = (src) => new Promise((ok, no) => {
        const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s);
      });
      if (!window.ESHBuildings || !window.ESHBuildings.typology) await loadScript('mods/plugins/buildings/dept/typology.js');
      if (!window.ESHBuildings || !window.ESHBuildings.landmarks) await loadScript('mods/plugins/buildings/dept/landmarks.js');
      if (!window.ESHBuildings || !window.ESHBuildings.facades) await loadScript('mods/plugins/buildings/dept/facades.js');
      if (!window.NPCCrowd) await loadScript('mods/npc/js/crowd.js');
      if (!window.PGEO) await loadScript('mods/present/js/geo.js');
      if (!window.ESHStory) await loadScript('mods/present/js/story.js');

      const TY = window.ESHBuildings.typology;
      const LM = window.ESHBuildings.landmarks;
      const FC = window.ESHBuildings.facades;
      const T = window.THREE;

      // typology & landmarks
      let typThrew = false, typOk = false;
      try {
        const c0 = TY.classify(null);
        const nf = TY.nightFactor(NaN);
        const rk = TY.roofKit(4, NaN, NaN, NaN, 1);
        const fd = TY.footprintDims(null);
        const pk = TY.pack(4, 5, null);
        const ts = LM.toSample(null);
        const th1 = LM.targetHeight({ h: NaN });
        const th2 = LM.targetHeight({ floors: -3 });
        typOk = !!c0 && Number.isFinite(nf) && Number.isFinite(rk.solar) && Number.isFinite(rk.ac)
          && !!fd && Number.isFinite(pk) && Array.isArray(ts) && th1 === null && th2 === null;
      } catch (e) { typThrew = true; }

      // facades.attach dispose() InstancedMesh + texture cleanup + applyNight(NaN)
      const tmpScene = new T.Scene();
      const tmpCam = new T.PerspectiveCamera();
      const fakeYZ = {
        MAN: { tile_m: 1000 },
        engine: {
          scene: tmpScene, camera: tmpCam, VO: { x: 0, n: 0 },
          setMaterials() {}, requestRender() {}, groundHeight() { return 0; },
          toScene(e, n, y) { return new T.Vector3(e, y, -n); },
          setTime() { return { altitude: 20 }; },
          info() { return { calls: 0, tris: 0, heap: 0, gpuVerts: 0 }; },
        },
      };
      const attached = FC.attach(T, fakeYZ, { clutter: false, standalone: false });
      attached.applyNight(NaN, NaN);
      const facadeNightFinite = Number.isFinite(attached.uniforms.uNight.value) && Number.isFinite(attached.uniforms.uLit.value);
      let instDisposed = 0;
      const instKeys = Object.keys(attached.instances);
      for (const kd of instKeys) {
        const im = attached.instances[kd];
        const origD = im.dispose.bind(im);
        im.dispose = () => { instDisposed++; origD(); };
      }
      const fakeTex = new T.DataTexture(new Uint8Array(4), 1, 1);
      let texDisposed = false;
      const origTD = fakeTex.dispose.bind(fakeTex);
      fakeTex.dispose = () => { texDisposed = true; origTD(); };
      attached.uniforms.uTexP.value = fakeTex;
      attached.dispose();
      const facadesDisposeOk = instDisposed === instKeys.length && texDisposed;

      // NPCCrowd live guards: check if live G27NPC.crowd exists, or test crowd.js source behavior via synthetic check
      const liveCrowd = window.G27NPC && window.G27NPC.crowd;
      let crowdOk = true;
      if (liveCrowd) {
        const tBefore = liveCrowd.time;
        liveCrowd.setLight(NaN);
        const uLightFinite = Number.isFinite(liveCrowd.far.material.uniforms.uLight.value);
        liveCrowd.end(YZW.world.camera, -5);
        liveCrowd.end(YZW.world.camera, Infinity);
        const timeFinite = Number.isFinite(liveCrowd.time) && liveCrowd.time >= tBefore;
        crowdOk = uLightFinite && timeFinite;
        // restore light
        liveCrowd.setLight(1);
      }
      // Check crowd.js dispose disposes b.geo (check via function source on live or prototype)
      const crowdSrcHasBaseGeoDispose = liveCrowd
        ? /b\.geo\.dispose\(\)/.test(liveCrowd.dispose.toString())
        : /b\.geo\.dispose\(\)/.test(window.NPCCrowd.create.toString());

      // ESHStory guards
      let storyThrew = false, storyNullWinOk = false, storyHhmmOk = false;
      try {
        const ns0 = window.ESHStory.nearestStreet(null, null);
        const wp0 = window.ESHStory.walkPath(null, null);
        let capturedShadowText = '';
        const fakeP = {
          state: {
            site: 'missing_id', date: '2026-12-21', hour: 12,
            proposal: { center: [0, 0], baseZ: 0, height: 30, floors: 10 },
          },
          camera: { aspect: 1.5, position: new T.Vector3(), lookAt() {} },
          ctl: { target: new T.Vector3() },
          world: { roads: [], byId: new Map(), near: () => [], ground: () => 0 },
          lastAnalysis: { date: '2026-12-21', h0: 12.999, h1: 15, affected1h: 0, roofAffected: 0, per: [] },
          S: (x, y, z) => new T.Vector3(x, z, -y),
          metrics: () => ({
            existing: { floors: 4, floorsRange: [3, 5], height: 12, sigma: 2, footprintArea: 300 },
            proposal: { floors: 10, height: 30, grossArea: 3000 },
            neighbors: { medianH: 15, maxH: 25, count: 5, radius: 100, sigmaTypical: 3 },
          }),
          windowView: () => null,
          analyzeShadows() {},
          animate: () => Promise.resolve(true),
          stopAnim() {}, setFan() {}, setHeat() {}, setFov() {}, setSun() {}, setView() {}, select() {},
        };
        const st = window.ESHStory.createStory(fakeP, {
          onShot(i, sh, text) { if (sh.id === 'shadow') capturedShadowText = text; },
        });
        await st.go(5); // shadow shot (tests hhmm(12.999) !== '12:60')
        await st.go(6); // window shot (tests site=null & windowView()=null)
        await st.go(7); // top shot (tests windowView()=null)
        storyNullWinOk = ns0 === null && wp0 === null;
        storyHhmmOk = !capturedShadowText.includes(':60') && capturedShadowText.includes('13:00');
      } catch (e) { storyThrew = true; }

      return {
        typThrew, typOk,
        facadeNightFinite, facadesDisposeOk, instDisposed, instTotal: instKeys.length, texDisposed,
        crowdOk, crowdSrcHasBaseGeoDispose,
        storyThrew, storyNullWinOk, storyHhmmOk,
      };
    });

    const mi = report.misc;
    if (mi.typThrew || !mi.typOk) findings.push(`R24-D1: buildings typology/landmarks threw or NaN: ${JSON.stringify({ typThrew: mi.typThrew, typOk: mi.typOk })}`);
    if (!mi.facadeNightFinite || !mi.facadesDisposeOk) findings.push(`R24-D2: buildings facades.js applyNight/dispose failure: nightFinite=${mi.facadeNightFinite}, instDisposed=${mi.instDisposed}/${mi.instTotal}, texDisposed=${mi.texDisposed}`);
    if (!mi.crowdOk || !mi.crowdSrcHasBaseGeoDispose) findings.push(`R24-D3: crowd.js time/light/dispose failure: crowdOk=${mi.crowdOk}, baseGeoDispose=${mi.crowdSrcHasBaseGeoDispose}`);
    if (mi.storyThrew || !mi.storyNullWinOk || !mi.storyHhmmOk) findings.push(`R24-D4: present/story.js null/hhmm failure: threw=${mi.storyThrew}, nullWinOk=${mi.storyNullWinOk}, hhmmOk=${mi.storyHhmmOk}`);

    // Visual verification screenshot in boat mode near Ashdod marina/coast
    await page.evaluate(() => { YZW.setMode('boat'); });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SHOTS, `dh24_maritime_boat_${tag}.jpg`), type: 'jpeg', quality: 78 });

    const faults = await page.evaluate(() => (window.YZW && YZW.faults) ? YZW.faults.slice() : []);
    report.faults = faults;
    report.consoleErrs = consoleErrs;
    if (faults.length) findings.push('YZW.faults: ' + JSON.stringify(faults));
    if (consoleErrs.length) findings.push('consoleErrs: ' + JSON.stringify(consoleErrs));
    report.findings = findings;

    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R24_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R24 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f).join('\n'));
  console.log(JSON.stringify(report, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
