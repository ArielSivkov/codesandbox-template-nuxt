// Deep interactive bug hunt Round 43 (lane l029 — Continuous Base Packet 029)
// Targets core runtime modules not yet deeply hardened in r1-r42:
// 1. F207 (buildings/src/{typology,landmarks,facades}.js — synced 3x):
//    - typology.js: FACADE['toString'] prototype lookup crash in facadeFlags/facadeLayout,
//      classify({ typ: 123, floors: NaN }), footprintDims([null, [NaN,...]]), lodFor(NaN)/clutterOn(NaN);
//    - landmarks.js: landmarkOf({}) non-primitive guard;
//    - facades.js: createFacadeMaterial(THREE, null), decorateMesh(THREE, null) / opts=null / own OOB,
//      attach(THREE, null), setHour(NaN) jumping to night=1, setTime(Invalid Date), roofProps(null) & d===0,
//      dispose() restoring hemi.intensity & scene.background & active.clear() & double-dispose safety.
// 2. F208 (npc/js/{life,crowd,npc,bridge-game}.js — synced 3x):
//    - life.js: TAG['toString'] prototype lookup in classifyBuilding, classifyBuilding(null),
//      shabbat(null)/dayType(null)/density(null), sunTimes(NaN, NaN, 90, NaN),
//      nearestNode(null) & huge maxR DoS cap, buildGraph huge segment DoS cap, clockAt(NaN, NaN);
//    - crowd.js: clips['toString'] prototype lookup poisoning iAnim with NaN, push(null/{x:NaN}),
//      end(null), bake(null), create(null), double-dispose;
//    - npc.js: NPC.preLink(null, null) & NaN dims, talk('toString'), update(NaN) poisoning sim,
//      action({ type: 'pre' }, null), ui.frame() missing tree guard;
//    - bridge-game.js: S.car/S.heli/S.p null guards, pagehide RAF/timer cleanup.
// 3. F209 (aviation/src/{farfield,models}.js + maritime/src/{ocean,beach,port}.js — synced 3x):
//    - farfield.js: useExponentialFog(null), decodeTerrain(null / step=0 / truncated base64),
//      paintGlobe(null, 0) / paintRegion(null, null, 0), fog(null), surface(NaN, NaN), render(null), double-dispose;
//    - models.js: makeJet(null) / makeShip(null) / makeRunway(null);
//    - ocean.js: gridTexture(T, null/{nx:0}), createOcean(T, { grid: null, fadeNear: NaN }),
//      ringGeometry invalid/huge levels, detailNormalTexture size<=0;
//    - beach.js: createBeach(T, null / { grid: null }), update(t, null);
//    - port.js: createPort(T, null / { features: null }), KIND_COLORS['toString'] prototype lookup in buoys/lights.
// 4. F210 (sky/plugin/15-sky.js 4x + adapters/{50-life-lite,68-step-ecosystem-bridge}.js + present/js/{present,data}.js 3x + pipeline/client/yazam-tiles.js):
//    - 15-sky.js: bvColor(NaN/-1.85) NaN/Infinity guard, double-init GPU cleanup, init/update/dispose(null),
//      hudPanels render(Invalid Date / null r.local), moonScale clamp (>0);
//    - 50-life-lite.js: TIER['toString'] & VCLS['toString'] prototype guards, angD(0, 1e9) O(1) wrap (no hang!),
//      double-init GPU cleanup, getContext('2d')===null guard, update(dt, null);
//    - 68-step-ecosystem-bridge.js: double-init cleanup, S.beacons.dispose() on dispose();
//    - present.js: rebuildCity() r.eg BufferGeometry leak & spread stack-overflow fix,
//      windowView({ floor: NaN }) using raw o.floor instead of flr + O(1) angle wrap + div-by-0 guards,
//      setSun(null, NaN), animate(null / dur<=0), dispose() gltfCache & sun.shadow.map cleanup;
//    - data.js: fetchBuf byteLength<2 RangeError, loadWorld(null), truncated terrain buffer;
//    - yazam-tiles.js: createYazamTiles(null) / opts=null, quoteBasis({ c: 'toString' }) prototype lookup,
//      terrainMesh truncated buffer, loadTile() post-dispose GPU leak guard.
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
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.hdr': 'application/octet-stream',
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

const TWIN = path.resolve(__dirname, '../../..');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

function checkSync3(relCanonical, relWorld, relPreview, fails, label) {
  const a = fs.readFileSync(path.join(TWIN, relCanonical));
  for (const rel of [relWorld, relPreview]) {
    const p = path.join(TWIN, rel);
    if (!fs.existsSync(p) || Buffer.compare(fs.readFileSync(p), a) !== 0) {
      fails.push(label + ':sync drift ' + rel);
    }
  }
}

function testF207() {
  const fails = [];
  const typPath = path.join(TWIN, 'buildings/src/typology.js');
  const lmPath = path.join(TWIN, 'buildings/src/landmarks.js');
  const facPath = path.join(TWIN, 'buildings/src/facades.js');
  delete require.cache[require.resolve(typPath)];
  delete require.cache[require.resolve(lmPath)];
  const TY = require(typPath);
  const LM = require(lmPath);

  // typology.js
  try {
    const fl = TY.facadeFlags('toString', 42);
    if (!fl || typeof fl.mat !== 'number') fails.push('typology:facadeFlags(toString) invalid');
  } catch (e) { fails.push('typology:facadeFlags(toString) throws: ' + e.message); }
  try {
    const ly = TY.facadeLayout(12, 4, 'toString');
    if (!ly || !Number.isFinite(ly.bays) || ly.bays <= 0) fails.push('typology:facadeLayout(toString) returned bad bays=' + (ly && ly.bays));
  } catch (e) { fails.push('typology:facadeLayout(toString) throws: ' + e.message); }
  try {
    const c = TY.classify({ typ: 123, name: 456, floors: NaN, area: NaN, len: NaN, wid: -5 });
    if (!c || typeof c.code !== 'number') fails.push('typology:classify(non-string typ) invalid');
  } catch (e) { fails.push('typology:classify(non-string typ) throws: ' + e.message); }
  try {
    const d = TY.footprintDims([null, [NaN, NaN, NaN, NaN], [0, 0, 10, 0]]);
    if (!d || !Number.isFinite(d.len) || !Number.isFinite(d.perim)) fails.push('typology:footprintDims(null/NaN) produced NaN');
  } catch (e) { fails.push('typology:footprintDims(null/NaN) throws: ' + e.message); }
  if (TY.lodFor(NaN, 2) !== 0) fails.push('typology:lodFor(NaN,2)=' + TY.lodFor(NaN, 2));
  if (TY.clutterOn(NaN, true) !== false) fails.push('typology:clutterOn(NaN,true)=' + TY.clutterOn(NaN, true));

  // landmarks.js
  try {
    const bad = LM.landmarkOf({ toString() { throw new Error('boom'); } });
    if (bad !== null) fails.push('landmarks:landmarkOf(obj) non-null');
  } catch (e) { fails.push('landmarks:landmarkOf(obj) throws: ' + e.message); }

  // facades.js
  const facSrc = fs.readFileSync(facPath, 'utf8');
  const ctx = vm.createContext({
    self: {}, console, Math, Number, String, Object, Array, Map, Set, Int16Array, Float32Array, Date, Intl, JSON, isFinite,
  });
  ctx.self = ctx;
  ctx.ESHBuildings = { typology: TY, landmarks: LM };
  vm.runInContext(facSrc, ctx);
  const FAC = ctx.ESHBuildings.facades;
  const mockTHREE = {
    MeshLambertMaterial: class { constructor(o) { Object.assign(this, o || {}); this.userData = {}; this.defines = {}; } dispose() { this._disposed = true; } },
    Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } clone() { return Object.assign(new mockTHREE.Color(), this); } copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; } lerp() { return this; } },
    SRGBColorSpace: 'srgb',
    BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} },
    Float32BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; } },
    Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } subVectors() { return this; } cross() { return this; } normalize() { return this; } },
    Group: class { constructor() { this.children = []; } add(c) { this.children.push(c); } },
    InstancedMesh: class { constructor(g, m, n) { this.geometry = g; this.material = m; this.count = n; } dispose() {} },
  };
  try {
    const m = FAC.createFacadeMaterial(mockTHREE, null);
    if (!m || !m.userData) fails.push('facades:createFacadeMaterial(null opts) invalid');
  } catch (e) { fails.push('facades:createFacadeMaterial(null opts) throws: ' + e.message); }
  try {
    if (FAC.decorateMesh(mockTHREE, null) !== null) fails.push('facades:decorateMesh(null) non-null');
  } catch (e) { fails.push('facades:decorateMesh(null) throws: ' + e.message); }
  try {
    if (FAC.roofProps(null, 0, {}) !== null) fails.push('facades:roofProps(null) non-null');
  } catch (e) { fails.push('facades:roofProps(null) throws: ' + e.message); }
  try {
    if (FAC.attach(mockTHREE, null) !== null) fails.push('facades:attach(null) non-null');
  } catch (e) { fails.push('facades:attach(null) throws: ' + e.message); }
  try {
    const hemi = { isHemisphereLight: true, intensity: 1.2 };
    const bg = new mockTHREE.Color();
    const scene = { children: [], background: bg, add(c) { this.children.push(c); }, remove(c) { this.children = this.children.filter(x => x !== c); }, traverse(fn) { fn(hemi); } };
    const E = { scene, camera: { position: new mockTHREE.Vector3() }, VO: { x: 0, n: 0 }, setMaterials() {}, requestRender() {}, groundHeight: () => 0, toScene: () => new mockTHREE.Vector3(), setTime: () => ({ altitude: 30 }), info: () => ({}) };
    const api = FAC.attach(mockTHREE, { engine: E }, null);
    api.setHour(NaN);
    if (api.uniforms.uNight.value !== 0) fails.push('facades:setHour(NaN) jumped to night=' + api.uniforms.uNight.value);
    api.setHour(22);
    api.dispose();
    api.dispose();
    if (Math.abs(hemi.intensity - 1.2) > 1e-6) fails.push('facades:dispose() did not restore hemi.intensity (got ' + hemi.intensity + ')');
  } catch (e) { fails.push('facades:attach/setHour/dispose err: ' + e.message); }

  for (const f of ['typology.js', 'landmarks.js', 'facades.js']) {
    checkSync3('buildings/src/' + f, 'integration/world/mods/buildings/src/' + f, 'preview/world/mods/buildings/src/' + f, fails, 'buildings');
  }
  return { fails };
}

function testF208() {
  const fails = [];
  const lifePath = path.join(TWIN, 'npc/js/life.js');
  delete require.cache[require.resolve(lifePath)];
  const L = require(lifePath);

  try {
    const cb = L.classifyBuilding({ type: 'toString', area: 200 });
    if (typeof cb.kind !== 'string') fails.push('life:classifyBuilding(toString) returned prototype function: ' + typeof cb.kind);
  } catch (e) { fails.push('life:classifyBuilding(toString) throws: ' + e.message); }
  try {
    const cb0 = L.classifyBuilding(null);
    if (!cb0 || cb0.kind !== 'none') fails.push('life:classifyBuilding(null) invalid');
  } catch (e) { fails.push('life:classifyBuilding(null) throws: ' + e.message); }
  try {
    const sh = L.shabbat(null);
    const dt = L.dayType(null);
    const dn = L.density(null);
    if (!sh || !dt || !dn || !Number.isFinite(dn.cars)) fails.push('life:shabbat/dayType/density(null) invalid');
  } catch (e) { fails.push('life:shabbat/dayType/density(null) throws: ' + e.message); }
  try {
    const st = L.sunTimes(NaN, NaN, 90, NaN);
    if (!Number.isFinite(st.sunrise) || !Number.isFinite(st.sunset)) fails.push('life:sunTimes(NaN,90) returned NaN');
  } catch (e) { fails.push('life:sunTimes(NaN,90) throws: ' + e.message); }
  try {
    if (L.nearestNode(null, 0, 0) !== -1) fails.push('life:nearestNode(null) != -1');
    const g = L.buildGraph([{ p: [0, 0, 10, 0], w: 6 }]);
    const t0 = Date.now();
    const nn = L.nearestNode(g, 0, 0, 1e9);
    if (Date.now() - t0 > 500 || nn < 0) fails.push('life:nearestNode huge maxR slow/failed');
  } catch (e) { fails.push('life:nearestNode err: ' + e.message); }
  try {
    const gHuge = L.buildGraph([{ p: [0, 0, 1e8, 0], w: 6 }]);
    if (gHuge.n > 1000) fails.push('life:buildGraph uncapped huge segment created ' + gHuge.n + ' nodes');
  } catch (e) { fails.push('life:buildGraph huge segment throws: ' + e.message); }

  // crowd.js checks
  const crowdSrc = fs.readFileSync(path.join(TWIN, 'npc/js/crowd.js'), 'utf8');
  if (/bodies\[k\]\.clips\[it\.anim\]/.test(crowdSrc) && !/hasOwnProperty\.call\s*\(\s*bodies\[k\]\.clips/.test(crowdSrc)) {
    fails.push('crowd:bodies[k].clips[it.anim] missing hasOwnProperty prototype guard (poisons iAnim with NaN)');
  }
  if (/cr\.push\s*=\s*it\s*=>\s*\{\s*cr\.list\.push\(it\);\s*\}/.test(crowdSrc)) {
    fails.push('crowd:cr.push() accepts null/NaN items without guard');
  }
  if (!/if\s*\(\s*!camera/.test(crowdSrc)) fails.push('crowd:cr.end(null) missing camera guard');
  if (!/if\s*\(\s*!body/.test(crowdSrc)) fails.push('crowd:C.bake(null) missing body guard');

  // npc.js checks
  const npcSrc = fs.readFileSync(path.join(TWIN, 'npc/js/npc.js'), 'utf8');
  const npcCtx = vm.createContext({ window: {}, navigator: { userAgent: '' }, console, Math, Number, String, Object, Array, Map, Set, Date, JSON, encodeURIComponent, isFinite });
  npcCtx.window = npcCtx;
  npcCtx.NPCLife = L;
  npcCtx.NPCDialogue = {};
  vm.runInContext(npcSrc, npcCtx);
  try {
    const u0 = npcCtx.NPC.preLink(null, null, 'test');
    if (u0 !== '') fails.push('npc:preLink(null,null) expected empty string');
    const u1 = npcCtx.NPC.preLink({}, { id: 'w1', per: NaN, h: NaN, area: NaN, floors: 3, cx: 0, cz: 0 }, 'test');
    if (/NaN/.test(u1)) fails.push('npc:preLink(NaN dims) emitted NaN into quote URL');
  } catch (e) { fails.push('npc:preLink throws: ' + e.message); }
  if (!/Number\.isFinite\s*\(\s*dt\s*\)/.test(npcSrc)) fails.push('npc:update(NaN) missing finite dt guard');
  if (!/hasOwnProperty\.call\s*\(\s*npc\.named/.test(npcSrc)) fails.push('npc:talk() missing hasOwnProperty guard on npc.named');
  if (/if\s*\(act\.type\s*===\s*'pre'\)\s*\{\s*const b\s*=\s*n\.building/.test(npcSrc)) fails.push('npc:action(pre, null) crashes reading n.building');

  // bridge-game.js checks
  const bgSrc = fs.readFileSync(path.join(TWIN, 'npc/js/bridge-game.js'), 'utf8');
  if (!/pagehide/.test(bgSrc)) fails.push('bridge-game:missing pagehide cleanup for RAF & boot timer');
  if (/S\.mode\s*===\s*'car'\s*\?\s*\{\s*x:\s*S\.car\.x/.test(bgSrc)) fails.push('bridge-game:posOf() crashes when S.car/S.heli/S.p is null');

  for (const f of ['life.js', 'crowd.js', 'npc.js', 'bridge-game.js']) {
    checkSync3('npc/js/' + f, 'integration/world/mods/npc/js/' + f, 'preview/world/mods/npc/js/' + f, fails, 'npc');
  }
  return { fails };
}

async function testF209() {
  const fails = [];
  // aviation/src/farfield.js
  const ff = await import(pathToFileURL(path.join(TWIN, 'aviation/src/farfield.js')).href + '?r43=' + Date.now());
  try { ff.useExponentialFog(null); } catch (e) { fails.push('farfield:useExponentialFog(null) throws: ' + e.message); }
  try {
    const dt0 = ff.decodeTerrain(null);
    if (dt0.at(31.8, 34.6) !== 0 || dt0.isWater(31.8, 34.6) !== true) fails.push('farfield:decodeTerrain(null) bad fallback');
    const dt1 = ff.decodeTerrain({ data: 'AAAA', nx: 100, ny: 100, bbox: [30, 27, 39, 36], step: 0 });
    if (dt1.at(31.8, 34.6) !== 0) fails.push('farfield:decodeTerrain(truncated/step=0) bad fallback');
  } catch (e) { fails.push('farfield:decodeTerrain(bad) throws: ' + e.message); }
  const ffSrc = fs.readFileSync(path.join(TWIN, 'aviation/src/farfield.js'), 'utf8');
  if (/surface\s*\(x,\s*z\)\s*\{\s*const F/.test(ffSrc)) fails.push('farfield:surface(NaN,NaN) missing finite guard');
  if (/render\s*\(renderer\)\s*\{\s*const ac/.test(ffSrc)) fails.push('farfield:render(null) missing guard');
  if (/fog\s*\(out,\s*distM/.test(ffSrc) && !/out\s*=\s*out\s*\|\|\s*\{\}/.test(ffSrc)) fails.push('farfield:fog(null) crashes on null out');

  // aviation/src/models.js
  const md = await import(pathToFileURL(path.join(TWIN, 'aviation/src/models.js')).href + '?r43=' + Date.now());
  try {
    if (md.makeJet(null) !== null || md.makeShip(null) !== null || md.makeRunway(null) !== null) {
      fails.push('models:make*(null) non-null');
    }
  } catch (e) { fails.push('models:make*(null) throws: ' + e.message); }

  // maritime/src/ocean.js
  const oc = await import(pathToFileURL(path.join(TWIN, 'maritime/src/ocean.js')).href + '?r43=' + Date.now());
  try {
    if (oc.gridTexture(null, null) !== null) fails.push('ocean:gridTexture(null,null) non-null');
  } catch (e) { fails.push('ocean:gridTexture(null,null) throws: ' + e.message); }
  try {
    if (oc.createOcean(null, null) !== null) fails.push('ocean:createOcean(null,null) non-null');
  } catch (e) { fails.push('ocean:createOcean(null,null) throws: ' + e.message); }
  const ocSrc = fs.readFileSync(path.join(TWIN, 'maritime/src/ocean.js'), 'utf8');
  if (!/Number\.isFinite\s*\(\s*fadeNear/.test(ocSrc)) fails.push('ocean:createOcean missing fadeNear/fadeFar finite guard');

  // maritime/src/beach.js & port.js
  const bch = await import(pathToFileURL(path.join(TWIN, 'maritime/src/beach.js')).href + '?r43=' + Date.now());
  try {
    if (bch.createBeach(null, null) !== null) fails.push('beach:createBeach(null,null) non-null');
  } catch (e) { fails.push('beach:createBeach(null,null) throws: ' + e.message); }
  const bchSrc = fs.readFileSync(path.join(TWIN, 'maritime/src/beach.js'), 'utf8');
  if (/function update\s*\(t,\s*\{\s*swash/.test(bchSrc)) fails.push('beach:update(t, null) crashes destructuring null');

  const prt = await import(pathToFileURL(path.join(TWIN, 'maritime/src/port.js')).href + '?r43=' + Date.now());
  try {
    if (prt.createPort(null, null) !== null) fails.push('port:createPort(null,null) non-null');
  } catch (e) { fails.push('port:createPort(null,null) throws: ' + e.message); }
  const prtSrc = fs.readFileSync(path.join(TWIN, 'maritime/src/port.js'), 'utf8');
  if (!/hasOwnProperty\.call\s*\(\s*KIND_COLORS/.test(prtSrc)) fails.push('port:KIND_COLORS missing hasOwnProperty prototype guard');

  for (const f of ['farfield.js', 'models.js']) {
    checkSync3('aviation/src/' + f, 'integration/world/mods/aviation/src/' + f, 'preview/world/mods/aviation/src/' + f, fails, 'aviation');
  }
  for (const f of ['ocean.js', 'beach.js', 'port.js']) {
    checkSync3('maritime/src/' + f, 'integration/world/mods/maritime/src/' + f, 'preview/world/mods/maritime/src/' + f, fails, 'maritime');
  }
  return { fails };
}

async function testF210() {
  const fails = [];
  // 15-sky.js (4x synced via sync-copies)
  const skySrc = fs.readFileSync(path.join(TWIN, 'sky/plugin/15-sky.js'), 'utf8');
  if (!/Number\.isFinite\s*\(\s*bv\s*\)/.test(skySrc)) fails.push('15-sky:bvColor(NaN/-1.85) missing finite/clamp guard');
  if (/init\s*\(world,\s*api\)\s*\{\s*const S = K\.S/.test(skySrc)) fails.push('15-sky:double-init leaks GPU meshes and crashes on null world');
  if (/dispose\s*\(world\)\s*\{[\s\S]*?world\.providers\[k\]\s*=\s*null/.test(skySrc) && !/world\s*&&\s*world\.providers/.test(skySrc)) {
    fails.push('15-sky:dispose(null) crashes accessing world.providers');
  }
  if (/set:\s*v\s*=>\s*\{\s*K\.opts\.moonScale\s*=\s*\+v\s*\|\|\s*1/.test(skySrc)) {
    fails.push('15-sky:moonScale setting allows negative/Infinity scale');
  }
  const sky0 = fs.readFileSync(path.join(TWIN, 'sky/plugin/15-sky.js'));
  for (const rel of ['integration/world/adapters/15-sky.js', 'preview/world/adapters/15-sky.js', 'integration/adapters/15-sky.js']) {
    if (Buffer.compare(fs.readFileSync(path.join(TWIN, rel)), sky0) !== 0) fails.push('15-sky:sync drift ' + rel);
  }

  // 50-life-lite.js
  const l50Src = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/50-life-lite.js'), 'utf8');
  if (!/hasOwnProperty\.call\s*\(\s*TIER/.test(l50Src)) fails.push('50-life-lite:TIER lookup missing hasOwnProperty prototype guard');
  if (!/hasOwnProperty\.call\s*\(\s*VCLS/.test(l50Src)) fails.push('50-life-lite:VCLS lookup missing hasOwnProperty prototype guard');
  if (/while\s*\(\s*d\s*>\s*Math\.PI\s*\)\s*d\s*-=/.test(l50Src)) fails.push('50-life-lite:angD() uses O(N) while loop (hangs on large/Infinity angle)');
  if (/init\s*\(world,\s*api\)\s*\{\s*const g = api\.group\(\)/.test(l50Src)) fails.push('50-life-lite:double-init leaks GPU meshes/textures');

  // 68-step-ecosystem-bridge.js
  const e68Src = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/68-step-ecosystem-bridge.js'), 'utf8');
  if (!/S\.beacons\.dispose/.test(e68Src)) fails.push('68-step-ecosystem-bridge:dispose() never calls S.beacons.dispose()');
  if (!/if\s*\(\s*S\.group\s*\)/.test(e68Src.split('dispose:')[0])) fails.push('68-step-ecosystem-bridge:double-init leaks previous S.group/InstancedMesh');

  // present/js/present.js & data.js (3x synced)
  const presSrc = fs.readFileSync(path.join(TWIN, 'present/js/present.js'), 'utf8');
  if (/if\s*\(\s*r\.eg\s*\)\s*epos\.push\(\.\.\.r\.eg\.attributes\.position\.array\)/.test(presSrc)) {
    fails.push('present.js:rebuildCity() leaks r.eg BufferGeometry and spreads large Float32Array');
  }
  if (/base\s*\+\s*\(\s*o\.floor\s*-\s*1\s*\)\s*\*\s*fh/.test(presSrc)) {
    fails.push('present.js:windowView() uses raw o.floor instead of validated flr (produces NaN)');
  }
  if (/while\s*\(\s*d\s*>\s*Math\.PI\s*\)\s*d\s*-=\s*2\s*\*\s*Math\.PI/.test(presSrc)) {
    fails.push('present.js:windowView() uses O(N) while loop for angle wrap');
  }
  if (/P\.state\.hour\s*=\s*hour\s*\?\?\s*P\.state\.hour/.test(presSrc)) {
    fails.push('present.js:setSun(null, NaN) poisons P.state.hour with NaN');
  }
  if (/const dur\s*=\s*\(\s*spec\.dur\s*\|\|\s*2\s*\)\s*\*\s*1000/.test(presSrc)) {
    fails.push('present.js:animate(null/dur<=0) crashes or divides by zero');
  }
  const dataSrc = fs.readFileSync(path.join(TWIN, 'present/js/data.js'), 'utf8');
  if (!/buf\.byteLength\s*>=\s*2/.test(dataSrc)) {
    fails.push('present/data.js:fetchBuf() throws RangeError when buf.byteLength < 2');
  }
  if (/async function loadWorld\s*\(\s*opts\s*\)\s*\{\s*const G/.test(dataSrc)) {
    fails.push('present/data.js:loadWorld(null) crashes accessing opts.base');
  }
  for (const f of ['present.js', 'data.js']) {
    checkSync3('present/js/' + f, 'integration/world/mods/present/js/' + f, 'preview/world/mods/present/js/' + f, fails, 'present');
  }

  // pipeline/client/yazam-tiles.js
  const ytMod = await import(pathToFileURL(path.join(TWIN, 'pipeline/client/yazam-tiles.js')).href + '?r43=' + Date.now());
  try {
    if (ytMod.createYazamTiles(null, null, null, null) !== null) fails.push('yazam-tiles:createYazamTiles(null) non-null');
  } catch (e) { fails.push('yazam-tiles:createYazamTiles(null) throws: ' + e.message); }
  const ytSrc = fs.readFileSync(path.join(TWIN, 'pipeline/client/yazam-tiles.js'), 'utf8');
  if (/conf\s*=\s*\['מאומת'[^\]]+\]\[b\.c\]/.test(ytSrc)) {
    fails.push('yazam-tiles:quoteBasis() vulnerable to prototype lookup on b.c="toString"');
  }
  if (!/state\.disposed/.test(ytSrc)) {
    fails.push('yazam-tiles:loadTile() missing post-dispose guard (leaks GPU tile after dispose())');
  }

  return { fails };
}

async function runLiveBrowser() {
  const { server, port } = await startStaticServer(TWIN);
  const browser = await chromium.launch({
    headless: true, executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const live = { world: {}, present: {} };
  try {
    // 1. Live main world probes (15-sky, 50-life-lite, 68-step-ecosystem-bridge, NPC)
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        errs.push(m.text().slice(0, 180));
      }
    });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForTimeout(1000);
    const probe = await page.evaluate(async () => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : 0, skyToggleOk: false, lifeLiteToggleOk: false, ecoToggleOk: false, npcProtoOk: false };
      // Sky toggle + moonScale guard
      try {
        YZW.enable('sky', false, true);
        await new Promise(r => setTimeout(r, 80));
        await YZW.enable('sky', true, true);
        await new Promise(r => setTimeout(r, 100));
        out.skyToggleOk = !!(YZW.world.providers && YZW.world.providers.sky);
      } catch (_) { out.skyToggleOk = false; }
      // Life-lite toggle + tier='toString' resilience
      try {
        const prevTier = YZW.world.quality.tier;
        YZW.world.quality.tier = 'toString';
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        YZW.world.quality.tier = prevTier;
        YZW.enable('life-lite', false, true);
        await new Promise(r => setTimeout(r, 80));
        await YZW.enable('life-lite', true, true);
        await new Promise(r => setTimeout(r, 100));
        out.lifeLiteToggleOk = !!(window.YZTraffic && YZTraffic.carMesh);
      } catch (_) { out.lifeLiteToggleOk = false; }
      // Ecosystem bridge toggle
      try {
        YZW.enable('step-ecosystem-bridge', false, true);
        await new Promise(r => setTimeout(r, 60));
        await YZW.enable('step-ecosystem-bridge', true, true);
        await new Promise(r => setTimeout(r, 80));
        out.ecoToggleOk = Array.isArray(YZW.world.ecosystemRegistry) && YZW.world.ecosystemRegistry.length > 0;
      } catch (_) { out.ecoToggleOk = false; }
      // NPC live proto guard if loaded
      try {
        if (window.NPCLife) {
          const cb = window.NPCLife.classifyBuilding({ type: 'toString', area: 120 });
          out.npcProtoOk = typeof cb.kind === 'string';
        } else {
          out.npcProtoOk = true;
        }
      } catch (_) { out.npcProtoOk = false; }
      return out;
    });
    if (tag === 'after') {
      await page.screenshot({ path: path.join(SHOTS, 'dh43_world_after.jpg'), type: 'jpeg', quality: 60 });
    }
    live.world = { ...probe, errs };
    await ctx.close();

    // 2. Live present/index.html probe (windowView NaN floor + setSun NaN)
    const pCtx = await browser.newContext({ viewport: { width: 412, height: 915 } });
    const pPage = await pCtx.newPage();
    const pErrs = [];
    pPage.on('pageerror', e => pErrs.push('pageerror: ' + e.message));
    await pPage.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });
    await pPage.goto(`http://127.0.0.1:${port}/present/index.html`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await pPage.waitForFunction(() => window.P && window.P.state && window.P.state.site, null, { timeout: 20000 });
    await pPage.waitForTimeout(400);
    const pProbe = await pPage.evaluate(() => {
      const wv = window.P.windowView({ building: 'proposal', floor: NaN });
      const sBefore = window.P.state.hour;
      window.P.setSun(null, NaN);
      const sAfter = window.P.state.hour;
      return {
        wvFinite: !!(wv && wv.eye && wv.eye.every(Number.isFinite) && wv.target && wv.target.every(Number.isFinite)),
        sunHourFinite: Number.isFinite(sAfter) && sAfter === sBefore,
      };
    });
    if (tag === 'after') {
      await pPage.screenshot({ path: path.join(SHOTS, 'dh43_present_after.jpg'), type: 'jpeg', quality: 60 });
    }
    live.present = { ...pProbe, errs: pErrs };
    await pCtx.close();
  } finally {
    await browser.close();
    server.close();
  }
  return live;
}

(async () => {
  const f207 = testF207();
  const f208 = testF208();
  const f209 = await testF209();
  const f210 = await testF210();
  const live = await runLiveBrowser();
  const findings = [
    ...f207.fails.map(x => 'F207: ' + x),
    ...f208.fails.map(x => 'F208: ' + x),
    ...f209.fails.map(x => 'F209: ' + x),
    ...f210.fails.map(x => 'F210: ' + x),
  ];
  if (live.world.faults > 0) findings.push('LIVE: world faults=' + live.world.faults);
  if (live.world.errs && live.world.errs.length) findings.push('LIVE: world errs=' + live.world.errs.join(' | '));
  if (!live.world.skyToggleOk) findings.push('F210-LIVE: 15-sky toggle failed');
  if (!live.world.lifeLiteToggleOk) findings.push('F210-LIVE: 50-life-lite toggle/tier failed');
  if (!live.world.ecoToggleOk) findings.push('F210-LIVE: 68-step-ecosystem-bridge toggle failed');
  if (!live.world.npcProtoOk) findings.push('F208-LIVE: NPCLife proto check failed');
  if (live.present.errs && live.present.errs.length) findings.push('LIVE-PRESENT: errs=' + live.present.errs.join(' | '));
  if (!live.present.wvFinite) findings.push('F210-LIVE: present windowView(floor=NaN) produced NaN');
  if (!live.present.sunHourFinite) findings.push('F210-LIVE: present setSun(null,NaN) poisoned hour');

  const out = { tag, f207, f208, f209, f210, live, findings };
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R43_RESULTS.json'), JSON.stringify(out, null, 2));
  console.log(`=== DEEP HUNT R43 (${tag}) ===`);
  console.log('FINDINGS:', findings.length);
  console.log(JSON.stringify(out, null, 2));
  process.exit(tag === 'after' && findings.length > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
