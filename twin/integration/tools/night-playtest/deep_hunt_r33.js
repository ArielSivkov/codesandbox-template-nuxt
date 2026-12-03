// Deep interactive bug hunt Round 33 (lane l029 — Continuous Base Packet 029)
// Targets untouched runtime modules & apps across r1-r32:
// 1. F167 (integration/world/mods/atmosphere/esh27-atmosphere.mjs + preview sync):
//    - GPU leaks in createAtmosphere().dispose() & AtmoPost.dispose(): sky geometry,
//      stars geometry+material, 3 sprite systems geometry+material, sunL.shadow.map,
//      AtmoPost.quad.geometry, and host lights hidden by removeLights never restored.
//    - Prototype lookups: lampTypeForStreet('toString'), setAirQuality('toString'),
//      getAirQuality({preset:'constructor'}), setQualityTier('toString'), setLamps([{type:'bogus'}]).
//    - NaN / div-by-0 / null crashes: refractionNOAA(10,1010,-273), Invalid Date in sun/moon/skyState/setTime,
//      moonPhaseNameHe(null/{ageDays:NaN}), kelvinToRgb(0/-100/NaN), buildLUT(1)/buildCube(1),
//      hexToRgb(null)/rgbToHex(null)/grade(null)/aqToAtmosphere(null)/eaqiLevel(null)/aqiChip(null),
//      normalizeOpenMeteoAQ/normalizeSviva null entries, setLamps([]) Infinity box & color:[0,0,0] NaN,
//      setVehicles(null)/setBeacons(null)/setFocus(null)/setWeather(null)/setPaint(null)/update(NaN)/setSize(0,0).
// 2. F168 (scan/index.html — untouched mobile field scanner + embedded measure module):
//    - Measure module: apply(H,p) w=0 Infinity, stats([5])/stats([]) NaN, draw() hidden clientWidth=0 Infinity,
//      load(file) never calls M.img.close() (ImageBitmap GPU leak), corrupted localStorage esh27cal ("null"/{})
//      crashes cal[M.mode].push, evPt/loupe div-by-0 when clientWidth=0, corr() div-by-0 when c.b=-1.
//    - Scanner module: EXIF parseTiff uncapped n/count DoS, quality() 0x0 / <3px NaN, handle() leaks ObjectURL
//      on img.onerror, shrink() leaks ObjectURL & has no img.onerror (permanently locks state.busy=true),
//      window.claude.use('mcp') missing .catch(), sunset(Invalid Date) NaN.
// 3. F169 (assets/viewer.html + assets/tools/make_manifest.mjs):
//    - assets/viewer.html: live XSS in st.innerHTML via V.errors (?sky=<img ...>), prototype crash ?view=toString,
//      unvalidated ?sky= path traversal, missing pmrem.dispose() & V.dispose(), innerHeight=0 div-by-0 on resize.
//    - assets/tools/make_manifest.mjs: missing/nonexistent PACK arg throws uncaught TypeError/ENOENT.
// 4. F170 (webgpu-lab/{bench.html, run.html, lab.html}):
//    - bench.html: XSS in $('dev').innerHTML & $('res').innerHTML, $('stop').onclick orphans runOne() Promise
//      hanging UI up to 120s-700s, bad ?dpr=bogus produces NaN, postMessage accepts arbitrary e.source,
//      render() div-by-0 on a.stats.mean=0 / allRatio=0 and crash on missing s.cpu50.
//    - run.html: bad ?warm/?secs/?soak/?dpr/?walkers produce NaN/negative values, missing pagehide lab.stop().
//    - lab.html: bad ?dpr/?walkers/?trees/?rain produce NaN, uncleaned setInterval on pagehide, missing finite guards.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawnSync } = require('child_process');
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

function makeMockThree() {
  const counts = { geoDisposed: 0, matDisposed: 0, texDisposed: 0, rtDisposed: 0 };
  class Vec2 { constructor(x=0,y=0){this.x=x;this.y=y;} set(x,y){this.x=x;this.y=y;return this;} }
  class Vec3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} setScalar(s){this.x=this.y=this.z=s;return this;} }
  class Vec4 { constructor(x=0,y=0,z=0,w=0){this.x=x;this.y=y;this.z=z;this.w=w;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;this.w=v.w;return this;} }
  class Mat3 { constructor(){this.elements=new Array(9).fill(0);} set(...a){this.elements=a;return this;} }
  class Color { constructor(r=0,g=0,b=0){this.r=r;this.g=g;this.b=b;this.isColor=true;} set(r,g,b){return this.setRGB(r,g,b);} setRGB(r,g,b){this.r=r;this.g=g;this.b=b;return this;} }
  class Geo { constructor(){this.disposed=false;} setAttribute(){} setDrawRange(){} computeBoundingSphere(){} dispose(){if(!this.disposed){this.disposed=true;counts.geoDisposed++;}} }
  class Mat { constructor(o={}){Object.assign(this,o);this.disposed=false;} dispose(){if(!this.disposed){this.disposed=true;counts.matDisposed++;}} }
  class Tex { constructor(){this.disposed=false;} dispose(){if(!this.disposed){this.disposed=true;counts.texDisposed++;}} }
  class RT { constructor(w,h,o={}){this.width=w;this.height=h;this.texture=new Tex();this.depthTexture=o.depthTexture||null;this.disposed=false;} dispose(){if(!this.disposed){this.disposed=true;counts.rtDisposed++;}} }
  class Obj { constructor(){this.children=[];this.position=new Vec3();this.scale=new Vec3(1,1,1);this.userData={};this.visible=true;} add(...a){this.children.push(...a);} remove(o){const i=this.children.indexOf(o);if(i>=0)this.children.splice(i,1);} traverse(fn){fn(this);this.children.forEach(c=>c.traverse&&c.traverse(fn));} updateMatrixWorld(){} }
  class Mesh extends Obj { constructor(g,m){super();this.geometry=g;this.material=m;} }
  class Points extends Obj { constructor(g,m){super();this.geometry=g;this.material=m;} }
  class Light extends Obj { constructor(c,i){super();this.isLight=true;this.color=new Color();this.groundColor=new Color();this.intensity=i||1;this.target=new Obj();this.shadow={mapSize:new Vec2(),camera:{updateProjectionMatrix(){}},map:new RT(16,16)};} }
  class FogExp2 { constructor(c,d){this.color=new Color();this.density=d;this.isFogExp2=true;} }
  const THREE = {
    Vector2: Vec2, Vector3: Vec3, Vector4: Vec4, Matrix3: Mat3, Color,
    BufferGeometry: Geo, SphereGeometry: Geo, PlaneGeometry: Geo, BufferAttribute: class {},
    ShaderMaterial: Mat, Data3DTexture: Tex, DepthTexture: Tex, WebGLRenderTarget: RT,
    Group: Obj, Scene: Obj, Mesh, Points, DirectionalLight: Light, HemisphereLight: Light,
    OrthographicCamera: class { constructor(){this.near=1;this.far=100;} }, FogExp2,
    BackSide: 1, AdditiveBlending: 2, SRGBColorSpace: 'srgb', RGBAFormat: 1, UnsignedByteType: 1,
    LinearFilter: 1, ClampToEdgeWrapping: 1, HalfFloatType: 2, PCFSoftShadowMap: 2,
    NoToneMapping: 0, ACESFilmicToneMapping: 1, AgXToneMapping: 2, NeutralToneMapping: 3,
  };
  const renderer = {
    toneMapping: 1, toneMappingExposure: 1, autoClear: true,
    shadowMap: { enabled: false, type: 0 },
    getPixelRatio() { return 1; },
    getSize(v) { return v.set(412, 915); },
    getRenderTarget() { return null; },
    setRenderTarget() {},
    getClearColor() {},
    getClearAlpha() { return 1; },
    setClearColor() {},
    clear() {},
    render() {},
  };
  return { THREE, renderer, counts };
}

(async () => {
  const twinDir = path.resolve(__dirname, '../../..'); // twin/
  const findings = [];
  const report = { tag };

  // =========================================================================
  // 1. F167 — integration/world/mods/atmosphere/esh27-atmosphere.mjs
  // =========================================================================
  {
    const atmoPath = path.join(twinDir, 'integration/world/mods/atmosphere/esh27-atmosphere.mjs');
    const prevAtmoPath = path.join(twinDir, 'preview/world/mods/atmosphere/esh27-atmosphere.mjs');
    const atmo = await import(pathToFileURL(atmoPath).href + '?v=' + Date.now());

    // 1a. GPU leaks & host light restoration in createAtmosphere().dispose()
    const { THREE, renderer, counts } = makeMockThree();
    const scene = new THREE.Scene();
    const hostLight = new THREE.DirectionalLight(0xffffff, 1);
    scene.add(hostLight);
    const camera = { near: 0.5, far: 2000, position: new THREE.Vector3() };
    const rig = atmo.createAtmosphere({ THREE, renderer, scene, camera, tier: 'mid' });
    const hostHiddenOnInit = hostLight.visible === false;
    rig.sun.shadow.map = new THREE.WebGLRenderTarget(16, 16);
    rig.dispose();
    const skyGeoDisposed = rig.sky.mesh.geometry.disposed;
    const starsGeoDisposed = rig.stars.points.geometry.disposed;
    const starsMatDisposed = rig.stars.points.material.disposed;
    const quadGeoDisposed = rig.post.quad.geometry.disposed;
    const shadowMapDisposed = rig.sun.shadow.map === null || rig.sun.shadow.map.disposed;
    const hostRestored = hostLight.visible === true;
    const spritesOk = rig.group.children.filter(c => c.name && c.name.startsWith('esh27-') && c.geometry && c.material && c !== rig.sky.mesh && c !== rig.stars.points)
      .every(c => c.geometry.disposed && c.material.disposed);
    if (!skyGeoDisposed || !starsGeoDisposed || !starsMatDisposed || !quadGeoDisposed || !spritesOk || !shadowMapDisposed || !hostRestored) {
      findings.push(`F167: createAtmosphere.dispose leaks/no-restore (skyGeo=${skyGeoDisposed} starsGeo=${starsGeoDisposed} starsMat=${starsMatDisposed} quadGeo=${quadGeoDisposed} sprites=${spritesOk} shadowMap=${shadowMapDisposed} hostRestored=${hostRestored})`);
    }

    // 1b. Prototype lookups
    const lampProto = atmo.lampTypeForStreet('toString');
    const protoOk = (lampProto === 'led' || lampProto === 'sodium');
    if (!protoOk) findings.push(`F167: lampTypeForStreet('toString') returned ${typeof lampProto}`);

    let tierProtoOk = false;
    try {
      const m2 = makeMockThree();
      const s2 = new m2.THREE.Scene();
      const r2 = atmo.createAtmosphere({ THREE: m2.THREE, renderer: m2.renderer, scene: s2, camera });
      r2.setQualityTier('toString');
      r2.setAirQuality('constructor');
      r2.nightLights.setLamps([{ x: 0, z: 0, type: 'bogus', color: [0, 0, 0] }]);
      const emptyLamps = r2.nightLights.setLamps([]);
      tierProtoOk = r2.tier === 'mid' && Number.isFinite(r2.update(NaN).exposure) && Number.isFinite(emptyLamps.box.x0) && Number.isFinite(emptyLamps.box.w);
      r2.dispose();
    } catch (e) { tierProtoOk = false; }
    if (!tierProtoOk) findings.push('F167: createAtmosphere prototype lookup / invalid lamp type / empty lamps / update(NaN) failed');

    // 1c. NaN / div-by-0 / null crash vectors
    let mathSafe = true;
    const mathFails = [];
    try {
      if (!Number.isFinite(atmo.sunPosition(Date.now(), 31.8, 34.6, { temperature: -273 }).elevation)) mathFails.push('sunPosition(temp=-273)');
      if (!Number.isFinite(atmo.sunPosition(new Date('invalid'), 31.8, 34.6).elevation)) mathFails.push('sunPosition(InvalidDate)');
      if (!Number.isFinite(atmo.moonPosition(new Date('invalid'), 31.8, 34.6).elevation)) mathFails.push('moonPosition(InvalidDate)');
      if (typeof atmo.moonPhaseNameHe(null) !== 'string' || typeof atmo.moonPhaseNameHe({ ageDays: NaN }) !== 'string') mathFails.push('moonPhaseNameHe');
      if (!atmo.kelvinToRgb(0).every(Number.isFinite) || !atmo.kelvinToRgb(NaN).every(Number.isFinite)) mathFails.push('kelvinToRgb');
      if (atmo.buildLUT(1).length < 32 || atmo.buildCube(1).includes('NaN')) mathFails.push('buildLUT/Cube(1)');
      if (!atmo.hexToRgb(null).every(Number.isFinite) || typeof atmo.rgbToHex(null) !== 'string') mathFails.push('hex/rgb(null)');
      if (!atmo.grade(null).every(Number.isFinite)) mathFails.push('grade(null)');
      if (!Number.isFinite(atmo.aqToAtmosphere(null).visibility_m)) mathFails.push('aqToAtmosphere(null)');
      if (atmo.eaqiLevel(null).level !== 0) mathFails.push('eaqiLevel(null)');
      if (typeof atmo.aqiChip(null).text !== 'string') mathFails.push('aqiChip(null)');
      const sv = atmo.normalizeSviva({ data: [null, { datetime: '2026-12-03T12:00:00Z', channels: [null, { name: 'PM10', value: 25 }] }] });
      if (sv.length !== 1) mathFails.push('normalizeSviva(nullRow)');
      const aqRes = await atmo.getAirQuality({ preset: 'toString', fetchImpl: null });
      if (!Number.isFinite(aqRes.aq.pm10)) mathFails.push('getAirQuality(preset:toString)');
      const om = atmo.normalizeOpenMeteoAQ({ hourly: { time: [null, '2026-12-03T12:00'], pm10: [10, 20] } });
      if (om.length !== 1) mathFails.push('normalizeOpenMeteoAQ(nullTime)');
      const m3 = makeMockThree();
      const s3 = new m3.THREE.Scene();
      const r3 = atmo.createAtmosphere({ THREE: m3.THREE, renderer: m3.renderer, scene: s3, camera });
      r3.setTime(new Date('invalid')).setWeather(null).setAirQuality(null).setPaint(null).setFocus(null).setSize(0, NaN);
      r3.nightLights.setVehicles(null); r3.nightLights.setBeacons(null);
      const lk = r3.update(0.016);
      if (!lk || !Number.isFinite(lk.exposure)) mathFails.push('rig.nullGuards');
      r3.dispose();
    } catch (e) { mathSafe = false; mathFails.push('THROW:' + e.message); }
    if (!mathSafe || mathFails.length) findings.push(`F167: atmosphere math/null guards failed: ${mathFails.join(', ')}`);

    const previewSynced = fs.existsSync(prevAtmoPath) && Buffer.compare(fs.readFileSync(atmoPath), fs.readFileSync(prevAtmoPath)) === 0;
    if (!previewSynced) findings.push('F167: preview/world/mods/atmosphere/esh27-atmosphere.mjs out of sync');

    report.atmosphere = { skyGeoDisposed, starsGeoDisposed, starsMatDisposed, quadGeoDisposed, spritesOk, shadowMapDisposed, hostHiddenOnInit, hostRestored, protoOk, tierProtoOk, mathFails, previewSynced };
  }

  // =========================================================================
  // 2. F169b — assets/tools/make_manifest.mjs CLI guard
  // =========================================================================
  {
    const mmPath = path.join(twinDir, 'assets/tools/make_manifest.mjs');
    const rMissing = spawnSync(process.execPath, [mmPath], { encoding: 'utf8' });
    const rBad = spawnSync(process.execPath, [mmPath, path.join(twinDir, 'assets/__nonexistent__')], { encoding: 'utf8' });
    const missingClean = rMissing.status !== 0 && !/TypeError/.test(rMissing.stderr || '');
    const badClean = rBad.status !== 0 && !/ENOENT.*at walk/s.test(rBad.stderr || '') && !/Error: ENOENT/.test(rBad.stderr || '');
    if (!missingClean) findings.push('F169: make_manifest.mjs throws TypeError when PACK arg is missing');
    if (!badClean) findings.push('F169: make_manifest.mjs throws uncaught ENOENT stack when PACK dir does not exist');
    report.makeManifest = { missingClean, badClean };
  }

  // =========================================================================
  // 3. Browser tests: F168 (scan/index.html), F169 (assets/viewer.html),
  //    F170 (webgpu-lab/{bench,run,lab}.html), + live Twin World verification
  // =========================================================================
  const { server, port } = await startStaticServer(twinDir);
  const baseUrl = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  try {
    // --- F168: scan/index.html ---
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(String(e.message || e)));
      // Seed corrupted localStorage BEFORE page loads!
      await page.addInitScript(() => {
        try { localStorage.setItem('esh27cal', 'null'); } catch (_) {}
      });
      await page.goto(`${baseUrl}/scan/index.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(300);

      const scanProbe = await page.evaluate(() => {
        const m = window.__esh27measure;
        if (!m) return { missing: true };
        const H = [1, 0, 0, 0, 1, 0, 1, 0, 1];
        const infApply = m.apply(H, [-1, 0]); // w = 0!
        const applySafe = infApply === null || (Array.isArray(infApply) && Number.isFinite(infApply[0]) && Number.isFinite(infApply[1]));
        // Test hidden draw() when #mWrap is hidden (clientWidth === 0)
        let drawHiddenOk = true;
        try {
          const fakeImg = document.createElement('canvas');
          fakeImg.width = 100; fakeImg.height = 100;
          m.M.img = fakeImg;
          m.M.iw = 100; m.M.ih = 100;
          m.M.pts = [[10, 10], [50, 10], [50, 50], [10, 50]];
          window.dispatchEvent(new Event('resize'));
          const cv = document.getElementById('mCv');
          if (cv.clientWidth === 0 && cv.style.height && cv.style.height.includes('NaN')) drawHiddenOk = false;
          if (cv.clientWidth === 0 && cv.style.height !== '') drawHiddenOk = false;
        } catch (e) { drawHiddenOk = false; }
        // Test corrupted cal ('null') when clicking undo/calc
        let calCorruptOk = true;
        try {
          document.getElementById('tMeas').click();
          document.getElementById('mUndo').click();
        } catch (e) { calCorruptOk = false; }
        return { applySafe, drawHiddenOk, calCorruptOk };
      });
      const scanSrc = fs.readFileSync(path.join(twinDir, 'scan/index.html'), 'utf8');
      const hasCloseBitmap = /M\.img\.close\s*\(/.test(scanSrc);
      const hasShrinkOnerror = /function shrink[\s\S]{0,600}onerror/.test(scanSrc);
      const hasShrinkRevoke = /function shrink[\s\S]{0,600}revokeObjectURL/.test(scanSrc);
      const hasMcpCatch = /claude\.use\(['"]mcp['"]\)[\s\S]{0,300}\.catch\s*\(/.test(scanSrc);
      const hasStatsN1Guard = /function stats\([^)]*\)\{[\s\S]{0,220}n\s*<\s*2/.test(scanSrc);
      const hasExifCap = /en\.count\s*>\s*\d+|Math\.min\([^)]*en\.count/.test(scanSrc);
      const hasQualityZeroGuard = /function quality\([^)]*\)\{[\s\S]{0,180}img\.width/.test(scanSrc) && /n\s*>\s*0\s*\?|n\s*<\s*1|!n|n\s*<=\s*0/.test(scanSrc.slice(scanSrc.indexOf('function quality'), scanSrc.indexOf('function quality') + 950));

      if (!scanProbe.applySafe) findings.push('F168: scan/index.html apply(H,p) produces Infinity/NaN on w=0');
      if (!scanProbe.drawHiddenOk) findings.push('F168: scan/index.html draw() fails when #mWrap is hidden');
      if (!scanProbe.calCorruptOk || errs.length) findings.push(`F168: scan/index.html pageerror/corrupt-cal: ${errs.join('; ')}`);
      if (!hasCloseBitmap) findings.push('F168: scan/index.html leaks previous M.img ImageBitmap (missing .close())');
      if (!hasShrinkOnerror || !hasShrinkRevoke) findings.push(`F168: scan/index.html shrink() missing onerror (${hasShrinkOnerror}) or revokeObjectURL (${hasShrinkRevoke})`);
      if (!hasMcpCatch) findings.push('F168: scan/index.html window.claude.use("mcp") missing .catch()');
      if (!hasStatsN1Guard) findings.push('F168: scan/index.html stats([x]) divides by 0 when n<2');
      if (!hasExifCap) findings.push('F168: scan/index.html parseTiff lacks count cap');
      if (!hasQualityZeroGuard) findings.push('F168: scan/index.html quality() lacks 0x0/<3px guard');

      report.scanIndex = { scanProbe, errs, hasCloseBitmap, hasShrinkOnerror, hasShrinkRevoke, hasMcpCatch, hasStatsN1Guard, hasExifCap, hasQualityZeroGuard };
      await ctx.close();
    }

    // --- F169a: assets/viewer.html ---
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(String(e.message || e)));
      // Inject XSS payload in ?sky= AND prototype lookup in ?view=toString!
      const xssUrl = `${baseUrl}/assets/viewer.html?tex=webp&view=toString&sky=%3Cimg%20src=x%20onerror=window.__xss=1%3E`;
      await page.goto(xssUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForTimeout(2500);
      const viewerProbe = await page.evaluate(() => ({
        xss: !!window.__xss,
        hasImgInSt: !!document.querySelector('#st img'),
        errors: (window.__VIEWER && window.__VIEWER.errors) || [],
        ready: !!(window.__VIEWER && window.__VIEWER.ready),
        hasDispose: !!(window.__VIEWER && typeof window.__VIEWER.dispose === 'function'),
      }));
      const viewerSrc = fs.readFileSync(path.join(twinDir, 'assets/viewer.html'), 'utf8');
      const hasPmremDispose = /pmrem\.dispose\s*\(/.test(viewerSrc);
      const hasRawStInnerHtml = /st\.innerHTML\s*=/.test(viewerSrc);
      if (viewerProbe.xss || viewerProbe.hasImgInSt || hasRawStInnerHtml) {
        findings.push(`F169: assets/viewer.html XSS / raw st.innerHTML (xss=${viewerProbe.xss} imgInSt=${viewerProbe.hasImgInSt} rawInnerHTML=${hasRawStInnerHtml})`);
      }
      if (errs.length || viewerProbe.errors.some(e => /not iterable|fatal/i.test(e))) {
        findings.push(`F169: assets/viewer.html crashed on ?view=toString / bad ?sky=: ${errs.concat(viewerProbe.errors).join('; ')}`);
      }
      if (!hasPmremDispose || !viewerProbe.hasDispose) {
        findings.push(`F169: assets/viewer.html missing pmrem.dispose() (${hasPmremDispose}) or __VIEWER.dispose() (${viewerProbe.hasDispose})`);
      }
      report.assetsViewer = { viewerProbe, errs, hasPmremDispose, hasRawStInnerHtml };
      await ctx.close();
    }

    // --- F170: webgpu-lab/{bench.html, run.html, lab.html} ---
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(String(e.message || e)));
      await page.goto(`${baseUrl}/webgpu-lab/bench.html?dpr=bogus`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(400);
      const benchProbe = await page.evaluate(() => {
        const txt = document.getElementById('dev').textContent || '';
        return {
          dprNanInDev: /\(בבדיקה:\s*NaN\)/.test(txt),
          devText: txt.slice(0, 140),
        };
      });
      // Test stop button responsiveness when quick run is started!
      await page.click('#quick');
      await page.waitForTimeout(600);
      const tStop0 = Date.now();
      await page.click('#stop');
      let stoppedQuickly = false;
      for (let i = 0; i < 20; i++) {
        await page.waitForTimeout(150);
        const reEnabled = await page.evaluate(() => !document.getElementById('quick').disabled);
        if (reEnabled) { stoppedQuickly = true; break; }
      }
      const stopMs = Date.now() - tStop0;

      const benchSrc = fs.readFileSync(path.join(twinDir, 'webgpu-lab/bench.html'), 'utf8');
      const runSrc = fs.readFileSync(path.join(twinDir, 'webgpu-lab/run.html'), 'utf8');
      const labSrc = fs.readFileSync(path.join(twinDir, 'webgpu-lab/lab.html'), 'utf8');

      const benchEscapesDev = /esc\(DEV\.model|esc\(DEV\.glRenderer/.test(benchSrc) || !/\$\('dev'\)\.innerHTML\s*=/.test(benchSrc);
      const benchChecksSource = /e\.source\s*!==\s*f\.contentWindow|e\.source\s*===\s*f\.contentWindow/.test(benchSrc);
      const benchZeroMeanGuard = /a\.stats\.mean\s*>\s*0/.test(benchSrc);
      const runGuardsParams = /Number\.isFinite|posNum|clampNum/.test(runSrc);
      const runPagehide = /pagehide/.test(runSrc);
      const labGuardsParams = /Number\.isFinite|posNum|clampNum/.test(labSrc);
      const labPagehide = /pagehide/.test(labSrc);

      if (benchProbe.dprNanInDev) findings.push('F170: webgpu-lab/bench.html ?dpr=bogus produces NaN');
      if (!stoppedQuickly) findings.push(`F170: webgpu-lab/bench.html #stop button hangs runSuite() (still disabled after ${stopMs}ms)`);
      if (!benchEscapesDev) findings.push('F170: webgpu-lab/bench.html unescaped DEV fields in #dev innerHTML');
      if (!benchChecksSource) findings.push('F170: webgpu-lab/bench.html message listener missing e.source check');
      if (!benchZeroMeanGuard) findings.push('F170: webgpu-lab/bench.html render() lacks a.stats.mean > 0 div-by-0 guard');
      if (!runGuardsParams || !runPagehide) findings.push(`F170: webgpu-lab/run.html missing param guards (${runGuardsParams}) or pagehide cleanup (${runPagehide})`);
      if (!labGuardsParams || !labPagehide) findings.push(`F170: webgpu-lab/lab.html missing param guards (${labGuardsParams}) or pagehide cleanup (${labPagehide})`);
      if (errs.length) findings.push(`F170: webgpu-lab/bench.html pageerrors: ${errs.join('; ')}`);

      report.webgpuLab = { benchProbe, stoppedQuickly, stopMs, benchEscapesDev, benchChecksSource, benchZeroMeanGuard, runGuardsParams, runPagehide, labGuardsParams, labPagehide, errs };
      await ctx.close();
    }

    // --- Live Twin World sanity & visual verification ---
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      const consoleErrs = [];
      page.on('pageerror', e => consoleErrs.push(String(e.message || e)));
      await page.goto(`${baseUrl}/integration/world/index.html?tier=medium&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => window.YZW && window.YZW.diag && window.YZW.world && window.YZW.world.scene, null, { timeout: 25000 });
      await page.waitForTimeout(1200);
      const wDiag = await page.evaluate(() => ({
        faults: (window.YZW.faults || []).length,
        hasAtmo: !!(window.YZW.world && window.YZW.world.scene && window.YZW.world.scene.getObjectByName('esh27-atmosphere')),
      }));
      if (wDiag.faults > 0 || consoleErrs.length) findings.push(`F167: live world faults=${wDiag.faults} errs=${consoleErrs.join('; ')}`);
      if (tag === 'after') {
        await page.screenshot({ path: path.join(SHOTS, 'dh33_world_after.jpg'), type: 'jpeg', quality: 80 });
      }
      report.world = { ...wDiag, consoleErrs };
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  report.findings = findings;
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R33_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R33 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  if (findings.length) console.log(findings.join('\n'));
  console.log(JSON.stringify(report, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
