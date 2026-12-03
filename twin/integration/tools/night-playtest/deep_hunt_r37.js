// Deep interactive bug hunt Round 37 (lane l029 — Continuous Base Packet 029)
// Targets core active runtime adapters & audio/capture test surfaces across r1-r36:
// 1. F183 (adapters/61-beauty.js + adapters/05-safety.js):
//    - 61-beauty.js: ?bd_exposure=bogus / ?bd_hemi=NaN / ?bd_sun=-5 / ?bd_clearCloud=abc poisons B.day & toneMappingExposure=NaN;
//      clamp(NaN) returns NaN; update(NaN/-5) poisons uTime; tier='toString' prototype lookup -> shadow frustum NaN;
//      double init() leaks glow/dome/mat GPU resources; getContext('2d')===null crash; dispose(null) crash.
//    - 05-safety.js: global isFinite(null)===true corrupts good snapshot; double init() leaks online listener + MutationObserver;
//      S.p=NaN on frame 0 copies NaN into world.camera.position; missing S.cam / null world / null tile payload / null S.heli crashes.
// 2. F184 (adapters/53-materials-hd.js):
//    - Double init() leaks S.tex/S.mat/S.pend/S.patched without restoreAll(); TIERS['toString'] prototype lookup poisons S.want/S.tier;
//      update(NaN/-10) poisons S.qT/S.lampT/S.scanT permanently halting lamp & ground updates; clamp(NaN) returns NaN;
//      lampWeights(null / negative d2) & poolSplit(null / NaN w) crashes/NaN pollution; S.errors unbounded growth.
// 3. F185 (adapters/57-ariel-car.js + adapters/19-ashdod-gis-layer13-heights.js):
//    - 57-ariel-car.js: dispose() never disposes the 5 cached GPU textures (plate/rim/env/shadow/beam); double init() leaks model/beam/unsub
//      and overwrites ST.wheelsOrig; init(null) crash; update(NaN/-5) poisons ST.roadT & sends ST.liftCur flying; wheel NaN rotation poisons prevRot.
//    - 19-ashdod-gis-layer13-heights.js: queryNearest(..., Infinity / 1e9) unbounded grid loop hangs browser; ingestCityRecords accepts NaN/null rows
//      poisoning spatialHash; computeWinterSolsticeInsolation crashes on null/malformed customRecords; init() missing traverse guard.
// 4. F186 (adapters/18-carmel-judea-terrain-skirts.js + audio/test/{offline.html,render.mjs} + live procgen/capture.html):
//    - 18-carmel-judea-terrain-skirts.js: buildFoundationSkirt({ options: null }) TypeError; densifyPerimeter(ring, 0/NaN/1e-9) infinite loop/OOM;
//      createTerrainSampler accepts null/NaN controlPoints or idwPower<=0; toTileLocalFloat32Positions(null, null) & generateBatch([null]) raw crashes.
//    - audio/test/render.mjs: Linux-only /tmp/pw, /usr/bin/google-chrome, python3 broken on Windows.
//    - audio/test/offline.html: runScenario('toString') prototype lookup, zcr/bandRms div-by-0 on t1<=t0, render(seconds<=0) crash & missing audio.dispose().
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');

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

function makeThreeMock() {
  const stats = { texCreated: 0, texDisposed: 0, geoDisposed: 0, matDisposed: 0 };
  class Vector2 {
    constructor(x = 0, y = 0) { this.x = x; this.y = y; }
    set(x, y) { this.x = x; this.y = y; return this; }
  }
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    setScalar(s) { this.x = this.y = this.z = s; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
    clone() { return new Vector3(this.x, this.y, this.z); }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    crossVectors(a, b) {
      this.x = a.y * b.z - a.z * b.y;
      this.y = a.z * b.x - a.x * b.z;
      this.z = a.x * b.y - a.y * b.x;
      return this;
    }
    length() { return Math.hypot(this.x, this.y, this.z); }
  }
  class Color {
    constructor(r = 1, g, b) {
      if (typeof r === 'number' && g === undefined) {
        this.r = ((r >> 16) & 255) / 255; this.g = ((r >> 8) & 255) / 255; this.b = (r & 255) / 255;
      } else { this.r = r; this.g = g ?? r; this.b = b ?? r; }
    }
    setHex(h) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; return this; }
    setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
    setScalar(s) { this.r = this.g = this.b = s; return this; }
    copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
    clone() { return new Color(this.r, this.g, this.b); }
    lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
    multiply(c) { this.r *= c.r; this.g *= c.g; this.b *= c.b; return this; }
  }
  class Texture {
    constructor(img) { this.image = img; this.userData = {}; this.disposed = false; stats.texCreated++; }
    dispose() { if (!this.disposed) { this.disposed = true; stats.texDisposed++; } }
  }
  class CanvasTexture extends Texture {}
  class DataTexture extends Texture { constructor(d, w, h) { super({ data: d, width: w, height: h }); } }
  class BufferAttribute {
    constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = Math.floor(arr.length / itemSize); }
    getX(i) { return this.array[i * this.itemSize]; }
    getY(i) { return this.array[i * this.itemSize + 1]; }
    getZ(i) { return this.array[i * this.itemSize + 2]; }
  }
  class Float32BufferAttribute extends BufferAttribute { constructor(a, n) { super(a instanceof Float32Array ? a : new Float32Array(a), n); } }
  class BufferGeometry {
    constructor() { this.attributes = {}; this.index = null; this.disposed = false; }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    getAttribute(k) { return this.attributes[k]; }
    deleteAttribute(k) { delete this.attributes[k]; return this; }
    setIndex(v) { this.index = Array.isArray(v) ? { array: v, count: v.length } : v; return this; }
    rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; }
    translate() { return this; } scale() { return this; }
    computeVertexNormals() {
      if (this.attributes.position && !this.attributes.normal) {
        this.attributes.normal = new BufferAttribute(new Float32Array(this.attributes.position.array.length), 3);
      }
      return this;
    }
    computeBoundingSphere() { return this; }
    applyMatrix4() { return this; }
    clone() {
      const g = new BufferGeometry();
      for (const k of Object.keys(this.attributes)) g.attributes[k] = this.attributes[k];
      g.index = this.index;
      return g;
    }
    dispose() { if (!this.disposed) { this.disposed = true; stats.geoDisposed++; } }
  }
  class Matrix4 { compose() { return this; } determinant() { return 1; } }
  class Quaternion { setFromEuler() { return this; } setFromUnitVectors() { return this; } }
  class Euler { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } }
  class PrimGeo extends BufferGeometry {
    constructor() {
      super();
      this.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
      this.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    }
    toNonIndexed() { return this; }
  }
  class SphereGeometry extends PrimGeo {}
  class PlaneGeometry extends PrimGeo {}
  class BoxGeometry extends PrimGeo {}
  class CylinderGeometry extends PrimGeo {}
  class TorusGeometry extends PrimGeo {}
  class CircleGeometry extends PrimGeo {}
  class RingGeometry extends PrimGeo {}
  class CapsuleGeometry extends PrimGeo {}
  class LatheGeometry extends PrimGeo {}
  class ExtrudeGeometry extends PrimGeo {}
  class Shape { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} absarc() {} closePath() {} }
  class Material {
    constructor(o = {}) { Object.assign(this, o); this.userData = {}; this.disposed = false; }
    dispose() { if (!this.disposed) { this.disposed = true; stats.matDisposed++; } }
  }
  class ShaderMaterial extends Material {}
  class SpriteMaterial extends Material {}
  class MeshBasicMaterial extends Material {}
  class MeshStandardMaterial extends Material {}
  class MeshPhysicalMaterial extends Material {}
  class MeshLambertMaterial extends Material { constructor(o) { super(o); this.isMeshLambertMaterial = true; } }
  class Object3D {
    constructor() {
      this.children = []; this.visible = true; this.parent = null; this.name = '';
      this.userData = {}; this.position = new Vector3(); this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.scale = new Vector3(1, 1, 1); this.quaternion = { x: 0, y: 0, z: 0, w: 1, set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; } };
      this.matrix = {};
    }
    add(c) { if (!c) return this; c.parent = this; this.children.push(c); return this; }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } return this; }
    traverse(fn) { fn(this); for (const c of this.children.slice()) if (c && c.traverse) c.traverse(fn); else if (c) fn(c); }
    getObjectByName(nm) { let o = null; this.traverse(n => { if (!o && n.name === nm) o = n; }); return o; }
    updateMatrix() {}
    updateMatrixWorld() {}
    getWorldDirection(v) { return v.set(0, 0, -1); }
  }
  class Group extends Object3D { constructor() { super(); this.isGroup = true; } }
  class Mesh extends Object3D { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
  class Sprite extends Object3D { constructor(m) { super(); this.isSprite = true; this.material = m; } }
  class InstancedMesh extends Mesh {
    constructor(g, m, n) { super(g, m); this.isInstancedMesh = true; this.count = n; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.disposed = false; }
    setMatrixAt() {} setColorAt() {}
    dispose() { this.disposed = true; }
  }
  return {
    stats,
    THREE: {
      Vector2, Vector3, Color, Texture, CanvasTexture, DataTexture, Matrix4, Quaternion, Euler,
      BufferAttribute, Float32BufferAttribute, BufferGeometry,
      SphereGeometry, PlaneGeometry, BoxGeometry, CylinderGeometry, TorusGeometry, CircleGeometry, RingGeometry, CapsuleGeometry, LatheGeometry, ExtrudeGeometry, Shape,
      ShaderMaterial, SpriteMaterial, MeshBasicMaterial, MeshStandardMaterial, MeshPhysicalMaterial, MeshLambertMaterial,
      Object3D, Group, Mesh, Sprite, InstancedMesh,
      SRGBColorSpace: 'srgb', NoColorSpace: '', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2,
      BackSide: 1, DoubleSide: 2, AdditiveBlending: 2, EquirectangularReflectionMapping: 303,
      RepeatWrapping: 1000, ClampToEdgeWrapping: 1001, LinearMipmapLinearFilter: 1008, LinearFilter: 1006,
      ShaderLib: {
        lambert: {
          vertexShader: '#include <common>\n#include <begin_vertex>',
          fragmentShader: '#include <common>\n#include <map_fragment>\n#include <alphamap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>',
        },
      },
      ImageLoader: class { load(_u, ok) { setTimeout(() => ok({ width: 64, height: 64 }), 0); } },
    },
  };
}

function testF183() {
  const fails = [];
  // --- Part A: 61-beauty.js ---
  const bPath = path.join(TWIN, 'integration/world/adapters/61-beauty.js');
  const bSrc = fs.readFileSync(bPath, 'utf8');
  const { THREE, stats } = makeThreeMock();
  let reg = null;
  let ctxNull = false;
  const ctx1 = {
    THREE, URLSearchParams,
    location: { search: '?bd_exposure=bogus&bd_hemi=NaN&bd_sun=-5&bd_clearCloud=abc' },
    document: {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => ctxNull ? null : {
          createRadialGradient: () => ({ addColorStop() {} }),
          fillRect() {},
        },
      }),
    },
    YZW: { register(d) { reg = d; } },
    console,
  };
  ctx1.window = ctx1;
  vm.runInNewContext(bSrc, ctx1, { filename: '61-beauty.js' });
  const B = ctx1.window.YZBeauty;
  if (!Number.isFinite(B.day.exposure) || B.day.exposure <= 0) fails.push('beauty: ?bd_exposure=bogus poisoned B.day.exposure=' + B.day.exposure);
  if (!Number.isFinite(B.day.hemi) || B.day.hemi <= 0) fails.push('beauty: ?bd_hemi=NaN poisoned B.day.hemi=' + B.day.hemi);
  if (!Number.isFinite(B.day.sun) || B.day.sun <= 0) fails.push('beauty: ?bd_sun=-5 poisoned B.day.sun=' + B.day.sun);
  if (!Number.isFinite(B.day.clearCloud) || B.day.clearCloud <= 0) fails.push('beauty: ?bd_clearCloud=abc poisoned B.day.clearCloud=' + B.day.clearCloud);

  const mkWorld = () => ({
    renderer: { outputColorSpace: '', toneMapping: 0, toneMappingExposure: 1, shadowMap: { type: 0, needsUpdate: false }, capabilities: { getMaxAnisotropy: () => 8 } },
    providers: {},
    quality: { tier: 'medium' },
    sun: { elevation: 30, dir: new THREE.Vector3(0.3, 0.7, 0.4) },
    weather: { cloud: 0.2, wind: { x: 1, z: 0 } },
    sky: { material: { uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, cloud: { value: 0.2 } } } },
    scene: { fog: { color: new THREE.Color() }, background: new THREE.Color() },
    sunLight: { intensity: 1, color: new THREE.Color(), shadow: { mapSize: { x: 512, set(a, b) { this.x = a; } }, map: null, camera: { left: -85, right: 85, top: 85, bottom: -85, updateProjectionMatrix() {} } } },
    hemi: { intensity: 1 },
    data: { MAT: { road: { color: new THREE.Color(0.5, 0.5, 0.5) }, walk: { color: new THREE.Color(0.6, 0.6, 0.6) } } },
    camera: { position: new THREE.Vector3(0, 10, 0) },
    player: { mode: 'walk' },
    G27: {},
  });
  const grp = new THREE.Group();
  const evs = {};
  const api = { group: () => grp, on: (k, f) => { (evs[k] = evs[k] || []).push(f); } };
  const w1 = mkWorld();

  // Null 2d context check
  ctxNull = true;
  try {
    reg.init(w1, api);
  } catch (e) {
    fails.push('beauty: getContext(2d)===null threw ' + e.message);
  }
  ctxNull = false;

  // Double init GPU leak check
  try { reg.dispose(w1); } catch (_) {}
  const beforeTex = stats.texDisposed, beforeGeo = stats.geoDisposed, beforeMat = stats.matDisposed;
  reg.init(w1, api);
  reg.init(w1, api);
  if (stats.texDisposed <= beforeTex || stats.geoDisposed <= beforeGeo || stats.matDisposed <= beforeMat) {
    fails.push(`beauty: double init leaked GPU (texD=${stats.texDisposed - beforeTex}, geoD=${stats.geoDisposed - beforeGeo}, matD=${stats.matDisposed - beforeMat})`);
  }

  // NaN sun/cloud env check
  w1.sun.elevation = NaN; w1.weather.cloud = NaN;
  try {
    evs.env[evs.env.length - 1]();
    if (!Number.isFinite(w1.renderer.toneMappingExposure)) fails.push('beauty: NaN sun/cloud poisoned toneMappingExposure');
  } catch (e) { fails.push('beauty: NaN sun/cloud threw ' + e.message); }

  // Prototype tier lookup check
  w1.sun.elevation = 30; w1.weather.cloud = 0.2;
  w1.quality.tier = 'toString';
  try {
    evs.quality[evs.quality.length - 1]();
    reg.update(0.016, w1);
    if (!Number.isFinite(w1.sunLight.shadow.camera.left)) fails.push('beauty: tier=toString poisoned shadow.camera.left=' + w1.sunLight.shadow.camera.left);
  } catch (e) { fails.push('beauty: tier=toString threw ' + e.message); }

  // NaN / negative dt check
  w1.quality.tier = 'medium';
  reg.update(NaN, w1);
  reg.update(-5, w1);
  const dome = grp.children.find(c => c && c.material && c.material.uniforms && c.material.uniforms.uTime);
  if (dome && (!Number.isFinite(dome.material.uniforms.uTime.value) || dome.material.uniforms.uTime.value < 0)) {
    fails.push('beauty: update(NaN/-5) poisoned uTime=' + dome.material.uniforms.uTime.value);
  }

  // dispose(null) check
  try { reg.dispose(null); } catch (e) { fails.push('beauty: dispose(null) threw ' + e.message); }

  // --- Part B: 05-safety.js ---
  const sPath = path.join(TWIN, 'integration/world/adapters/05-safety.js');
  const sSrc = fs.readFileSync(sPath, 'utf8');
  let sReg = null;
  let onlineAdds = 0, onlineRemoves = 0, moAlive = 0;
  const sEvs = {};
  const sCtx = {
    addEventListener(ev) { if (ev === 'online') onlineAdds++; },
    removeEventListener(ev) { if (ev === 'online') onlineRemoves++; },
    MutationObserver: class {
      constructor() { this.on = false; }
      observe() { this.on = true; moAlive++; }
      disconnect() { if (this.on) { this.on = false; moAlive--; } }
    },
    document: { getElementById: () => ({ querySelector: () => null }) },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    YZW: { register(d) { sReg = d; }, notice() {} },
    console,
  };
  sCtx.window = sCtx;
  vm.runInNewContext(sSrc, sCtx, { filename: '05-safety.js' });
  const sApi = { on(k, f) { (sEvs[k] = sEvs[k] || []).push(f); } };
  const sw = {
    G27: {
      S: {
        p: { x: 10, y: 2, z: 20 }, car: { x: 1, y: 0, z: 1, h: 0, v: 0 }, heli: { x: 0, y: 5, z: 0, h: 0, v: 0, vy: 0 },
        cam: { yaw: 0, pitch: 0.25, dist: 6 }, vy: 0, heading: 0, speed: 0,
      },
      mine: new Map(),
    },
    data: { tiles: new Map(), floorAt: () => 0, H: () => 0, W: { toITM: () => ({ E: 0, N: 0 }), toScene: () => ({ x: 0, z: 0 }) }, buildingById: () => null },
    stats: {},
    player: {},
    camera: { position: new THREE.Vector3(0, 3, 0), quaternion: { set() {} }, updateMatrixWorld() {} },
  };
  sReg.init(sw, sApi);
  sReg.init(sw, sApi);
  if (onlineAdds - onlineRemoves !== 1 || moAlive !== 1) {
    fails.push(`safety: double init leaked listeners/MO (onlineNet=${onlineAdds - onlineRemoves}, moAlive=${moAlive})`);
  }
  // isFinite(null) trap: capture valid good, then poison p with null
  sReg.update(0.016, sw);
  sw.G27.S.p.x = null; sw.G27.S.p.y = null; sw.G27.S.p.z = null;
  sReg.update(0.016, sw);
  if (typeof sw.G27.S.p.x !== 'number' || sw.G27.S.p.x !== 10) {
    fails.push('safety: isFinite(null) trap failed to recover S.p=' + JSON.stringify(sw.G27.S.p));
  }
  // Frame-0 NaN S.p + NaN camera
  sReg.dispose();
  sReg.init(sw, sApi);
  sw.G27.S.p.x = NaN; sw.G27.S.p.y = NaN; sw.G27.S.p.z = NaN;
  sw.camera.position.set(NaN, NaN, NaN);
  sReg.update(0.016, sw);
  if (!Number.isFinite(sw.camera.position.x) || !Number.isFinite(sw.G27.S.p.x)) {
    fails.push('safety: frame-0 NaN S.p left camera/S.p NaN');
  }
  // Null world / missing cam / null tile payload
  try {
    sReg.update(0.016, null);
    const sw2 = { G27: { S: { p: { x: 0, y: 0, z: 0 }, car: { x: 0, y: 0, z: 0, h: 0, v: 0 }, heli: { x: 0, y: 0, z: 0, h: 0, v: 0, vy: 0 } } }, stats: {} };
    sReg.update(0.016, sw2);
    sEvs.tile[sEvs.tile.length - 1](null);
    sw.G27.S.heli = null;
    sEvs.tile[sEvs.tile.length - 1]({ tile: { blds: [] }, kind: 'add' });
  } catch (e) {
    fails.push('safety: null world/cam/tile/heli threw ' + e.message);
  }
  return { fails };
}

function testF184() {
  const fails = [];
  const p = path.join(TWIN, 'integration/world/adapters/53-materials-hd.js');
  const src = fs.readFileSync(p, 'utf8');
  const { THREE } = makeThreeMock();
  let reg = null;
  let nowT = 1000;
  const ctx = {
    THREE,
    performance: { now: () => nowT },
    YZW: { register(d) { reg = d; }, plugins: () => [] },
    setTimeout, clearTimeout, console,
  };
  ctx.window = ctx;
  vm.runInNewContext(src, ctx, { filename: '53-materials-hd.js' });
  const H = ctx.window.YZHd;

  // lampWeights null / negative d2
  try {
    const o1 = H.lampWeights(null, 3, 100, []);
    const o2 = H.lampWeights([-4, NaN, 25], 3, 100, [0, 0, 0]);
    if (!Array.isArray(o1) || !o2.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) {
      fails.push('hd: lampWeights returned non-finite/bad values ' + JSON.stringify(o2));
    }
  } catch (e) { fails.push('hd: lampWeights(null/neg) threw ' + e.message); }

  // poolSplit null / NaN w
  try {
    let badScalar = false;
    const mockA = {
      cnt: 2,
      pools: { setColorAt: (_j, c) => { if (!Number.isFinite(c.r)) badScalar = true; }, instanceColor: { needsUpdate: false } },
      lamps: { geometry: { attributes: { color: { array: [1, 1, 1, 1, 1, 1] } } } },
    };
    H.poolSplit(mockA, null, null, 2, null);
    const touched = [];
    H.poolSplit(mockA, [0], [NaN], 1, touched);
    if (badScalar) fails.push('hd: poolSplit passed NaN weight to setColorAt');
  } catch (e) { fails.push('hd: poolSplit(null/NaN) threw ' + e.message); }

  // Prototype tier lookup ('toString') + NaN dt + double init
  const mkW = (tier) => ({
    quality: { tier },
    stats: { startMs: 100 },
    sun: { elevation: -10 },
    camera: { position: new THREE.Vector3(0, 10, 0), getWorldDirection: v => v.set(0, 0, -1) },
    providers: { lamps: [{ x: 10, y: 0, z: -10 }] },
    renderer: { initTexture() {}, capabilities: { getMaxAnisotropy: () => 4 } },
    data: { H: () => 0, W: { tiles: new Map(), MAT: { road: new THREE.MeshLambertMaterial(), walk: new THREE.MeshLambertMaterial(), terrain: new THREE.MeshLambertMaterial() } } },
  });
  const api = { eachTile() {}, on() {}, emit() {} };
  const wProto = mkW('toString');
  reg.init(wProto, api);
  try {
    H.reload();
    if (H.stats().want === 'toString') fails.push('hd: prototype lookup TIERS["toString"] accepted as S.want');
  } catch (e) { fails.push('hd: reload with tier=toString threw ' + e.message); }

  // Double init check: verify init() calls restoreAll() (gen increments & old state cleared)
  if (!/init\s*\([^)]*\)\s*\{[\s\S]{0,160}restoreAll\s*\(\)/.test(src)) {
    fails.push('hd: init() does not call restoreAll() on double init');
  }
  // NaN / negative dt guard in update()
  if (!/Number\.isFinite\s*\(\s*dt\s*\)/.test(src)) {
    fails.push('hd: update() has no finite/non-negative dt guard (NaN poisons lampT/scanT/qT)');
  }
  try { reg.dispose(); } catch (e) { fails.push('hd: dispose threw ' + e.message); }
  return { fails };
}

function testF185() {
  const fails = [];
  // --- Part A: 57-ariel-car.js ---
  const cPath = path.join(TWIN, 'integration/world/adapters/57-ariel-car.js');
  const cSrc = fs.readFileSync(cPath, 'utf8');
  const { THREE, stats } = makeThreeMock();
  let reg = null;
  let unsubs = 0;
  const cCtx = {
    THREE, URLSearchParams,
    location: { search: '' },
    document: {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => ({
          fillRect() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {},
          moveTo() {}, lineTo() {}, closePath() {}, save() {}, restore() {}, translate() {},
          rotate() {}, scale() {}, fillText() {}, ellipse() {}, rect() {},
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} }),
        }),
      }),
    },
    YZW: { register(d) { reg = d; } },
    module: { exports: {} },
    console,
  };
  cCtx.window = cCtx;
  vm.runInNewContext(cSrc, cCtx, { filename: '57-ariel-car.js' });
  const origWheels = [new THREE.Object3D()];
  const mkCarWorld = () => {
    const car = new THREE.Group();
    car.userData.wheels = origWheels;
    const origChild = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    car.add(origChild);
    const scene = new THREE.Group();
    scene.add(car);
    return {
      car, scene,
      quality: { tier: 'medium' },
      player: { mode: 'car' },
      sun: { elevation: 30 },
      G27: { S: { car: { x: 0, z: 0 } } },
      data: { onRoad: () => ({ c: 1 }) },
    };
  };
  // init(null)
  try { reg.init(null); } catch (e) { fails.push('ariel-car: init(null) threw ' + e.message); }
  // GPU texture dispose check
  const cw = mkCarWorld();
  const cApi = { on: () => () => { unsubs++; } };
  reg.init(cw, cApi);
  const createdBeforeDisp = stats.texCreated;
  reg.dispose();
  if (stats.texDisposed < createdBeforeDisp || stats.texDisposed < 4) {
    fails.push(`ariel-car: dispose leaked GPU textures (created=${createdBeforeDisp}, disposed=${stats.texDisposed})`);
  }
  // Double init check: wheelsOrig preserved & first unsub called
  unsubs = 0;
  reg.init(cw, cApi);
  reg.init(cw, cApi);
  reg.dispose();
  if (cw.car.userData.wheels !== origWheels || unsubs < 2) {
    fails.push(`ariel-car: double init corrupted wheelsOrig or leaked unsub (sameWheels=${cw.car.userData.wheels === origWheels}, unsubs=${unsubs})`);
  }
  // NaN / negative dt check in update()
  reg.init(cw, cApi);
  reg.update(NaN, cw);
  reg.update(-5, cw);
  const model = cw.car.children.find(c => c && c.userData && c.userData.ownWheels);
  if (model && (!Number.isFinite(model.position.y) || model.position.y < -0.1 || model.position.y > 0.5)) {
    fails.push('ariel-car: update(NaN/-5) sent model.position.y=' + model.position.y);
  }
  if (model && model.userData.ownWheels[0]) {
    model.userData.ownWheels[0].rotation.x = NaN;
    reg.update(0.016, cw);
    if (!Number.isFinite(model.userData.ownWheels[0].userData.prevRot)) {
      fails.push('ariel-car: NaN wheel rotation poisoned prevRot');
    }
  }
  reg.dispose();

  // --- Part B: 19-ashdod-gis-layer13-heights.js ---
  const gPath = path.join(TWIN, 'integration/world/adapters/19-ashdod-gis-layer13-heights.js');
  const gSrc = fs.readFileSync(gPath, 'utf8');
  const gCtx = { console, Math, Number, Array, Object };
  gCtx.window = gCtx;
  vm.runInNewContext(gSrc, gCtx, { filename: '19-ashdod-gis-layer13-heights.js' });
  const G = gCtx.window.TwinAshdodGisHeights;
  // Unbounded radius DoS check (check source clamp before calling with 1e9/Infinity!)
  const hasRadiusClamp = /Math\.min\s*\(\s*\d+\s*,\s*maxRadiusM|radius\s*=\s*Math\.min/.test(gSrc);
  if (!hasRadiusClamp) {
    fails.push('gis-layer13: queryNearest() has no upper bound on maxRadiusM (Infinity/1e9 hangs loop)');
  } else {
    const t0 = Date.now();
    G.queryNearest(166200, 634800, Infinity);
    G.queryNearest(166200, 634800, 1e9);
    if (Date.now() - t0 > 500) fails.push('gis-layer13: queryNearest(1e9) still slow');
  }
  // ingestCityRecords NaN / invalid row rejection
  const cntBefore = G.getStats().indexedCount;
  G.ingestCityRecords([[NaN, NaN, NaN, 1, 100, 99999991, 1, 0.5], [166200, 634800, -5, 1, 100, null, 1, 0.5]]);
  if (G.getStats().indexedCount !== cntBefore) {
    fails.push('gis-layer13: ingestCityRecords accepted NaN/invalid rows');
  }
  // computeWinterSolsticeInsolation null/malformed customRecords
  try {
    const sol = G.computeWinterSolsticeInsolation(166200, 634800, 2, [null, [NaN, NaN, NaN, 1, 100, 1, 1, 0.5]]);
    if (!sol || !Number.isFinite(sol.sunHoursDec21)) fails.push('gis-layer13: insolation returned non-finite');
  } catch (e) {
    fails.push('gis-layer13: computeWinterSolsticeInsolation(null row) threw ' + e.message);
  }
  return { fails };
}

function testF186() {
  const fails = [];
  // --- Part A: 18-carmel-judea-terrain-skirts.js ---
  const skPath = path.join(TWIN, 'integration/world/adapters/18-carmel-judea-terrain-skirts.js');
  const skSrc = fs.readFileSync(skPath, 'utf8');
  delete require.cache[require.resolve(skPath)];
  const SK = require(skPath);
  const sq = [[199585, 745485], [199615, 745485], [199615, 745510], [199585, 745510]];

  // options: null
  try {
    const r = SK.buildFoundationSkirt({ buildingId: 't', footprintItm: sq, buildingHeightM: 10, sampleTerrain: () => 50, options: null });
    if (!r || !r.mesh) fails.push('skirts: options:null returned bad result');
  } catch (e) {
    fails.push('skirts: buildFoundationSkirt({ options: null }) threw ' + e.message);
  }
  // densifyPerimeter(sq, 0 / NaN / 1e-9) — check guard first to avoid OOM/infinite loop
  const hasDensGuard = /function densifyPerimeter[\s\S]{0,400}(isFinite|maxSegmentLengthM\s*<=|Math\.max\s*\(\s*0\.25|MAX_STEPS)/.test(skSrc);
  if (!hasDensGuard) {
    fails.push('skirts: densifyPerimeter has no guard for maxSegmentLengthM<=0/NaN/tiny (infinite loop/OOM)');
  } else {
    const d0 = SK.densifyPerimeter(sq, 0);
    const dN = SK.densifyPerimeter(sq, NaN);
    const dTiny = SK.densifyPerimeter(sq, 1e-9);
    if (!d0.length || !dN.length || dTiny.length > 5000) {
      fails.push(`skirts: densifyPerimeter bad lengths (${d0.length}, ${dN.length}, ${dTiny.length})`);
    }
  }
  // createTerrainSampler invalid controlPoints / idwPower<=0
  try {
    const s = SK.createTerrainSampler({ controlPoints: [null, { e: NaN, n: 0, z: 10 }], idwPower: -1 });
    s(100, 100);
    fails.push('skirts: createTerrainSampler accepted null/NaN controlPoints & idwPower=-1');
  } catch (e) {
    if (/Cannot read properties of null/.test(e.message)) {
      fails.push('skirts: createTerrainSampler raw null deref instead of validation error');
    }
  }
  // toTileLocalFloat32Positions(null, null) & generateBatch([null])
  try {
    SK.toTileLocalFloat32Positions(null, null);
    fails.push('skirts: toTileLocalFloat32Positions(null, null) did not validate');
  } catch (e) {
    if (!/positionsItm64|tileOriginItm|array/i.test(e.message)) {
      fails.push('skirts: toTileLocalFloat32Positions(null, null) raw error: ' + e.message);
    }
  }
  try {
    SK.generateBatchFoundationSkirts([null], () => 50);
    fails.push('skirts: generateBatchFoundationSkirts([null]) did not validate');
  } catch (e) {
    if (/Cannot read properties of null/.test(e.message)) {
      fails.push('skirts: generateBatchFoundationSkirts([null]) raw null deref');
    }
  }

  // --- Part B: audio/test/render.mjs + audio/test/offline.html ---
  const rPath = path.join(TWIN, 'audio/test/render.mjs');
  const rSrc = fs.readFileSync(rPath, 'utf8');
  if (/require\(['"]\/tmp\/pw\/node_modules\/playwright['"]\)/.test(rSrc)) {
    fails.push('audio/render.mjs: hardcoded Linux /tmp/pw/node_modules/playwright');
  }
  if (/executablePath:\s*['"]\/usr\/bin\/google-chrome['"]/.test(rSrc)) {
    fails.push('audio/render.mjs: hardcoded Linux /usr/bin/google-chrome');
  }
  if (/spawn\(['"]python3['"]/.test(rSrc)) {
    fails.push('audio/render.mjs: hardcoded python3 http.server (fails on Windows)');
  }
  const offPath = path.join(TWIN, 'audio/test/offline.html');
  const offSrc = fs.readFileSync(offPath, 'utf8');
  if (!/hasOwnProperty\.call\s*\(\s*S\s*,/.test(offSrc)) {
    fails.push('audio/offline.html: runScenario missing hasOwnProperty guard (prototype lookup)');
  }
  if (!/audio\.dispose/.test(offSrc)) {
    fails.push('audio/offline.html: render() never calls audio.dispose()');
  }
  if (!/t1\s*<=\s*t0|b\s*<=\s*a/.test(offSrc)) {
    fails.push('audio/offline.html: zcr()/bandRms() missing div-by-0 guard for t1<=t0');
  }
  return { fails };
}

(async () => {
  const report = { tag, f183: testF183(), f184: testF184(), f185: testF185(), f186: testF186(), live: {}, findings: [] };

  const { server, port } = await startStaticServer(TWIN);
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: findChrome(),
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
    });
    // 1. Live main world with malicious beauty params (?bd_exposure=bogus&bd_hemi=NaN)
    const p1 = await browser.newPage({ viewport: { width: 412, height: 915 } });
    const wErrs = [];
    p1.on('pageerror', e => wErrs.push('pageerror: ' + e.message));
    p1.on('console', m => { if (m.type() === 'error' && !/GL Driver|SwiftShader|ERR_FAILED|ERR_BLOCKED/.test(m.text())) wErrs.push('console: ' + m.text()); });
    await p1.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });
    await p1.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&nointro&tier=medium&nat=0&bd_exposure=bogus&bd_hemi=NaN&bd_sun=-5`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await p1.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 45000 });
    await p1.waitForTimeout(1500);
    const wProbe = await p1.evaluate(() => {
      const d = YZW.diag();
      const exp = YZW.world.renderer.toneMappingExposure;
      const bd = window.YZBeauty && window.YZBeauty.day;
      return {
        faults: d.faults,
        exposure: exp,
        exposureFinite: Number.isFinite(exp) && exp > 0,
        bdExposure: bd ? bd.exposure : null,
        hasGis: !!window.TwinAshdodGisHeights,
        hasSkirts: !!window.TwinCarmelJudeaSkirts,
      };
    });
    await p1.screenshot({ path: path.join(SHOTS, `dh37_world_${tag}.jpg`), type: 'jpeg', quality: 75 });
    report.live.world = { ...wProbe, errs: wErrs };
    if (wErrs.length) report.f183.fails.push('live world console/page errors: ' + wErrs.join('; '));
    if (!wProbe.exposureFinite) report.f183.fails.push('live world: ?bd_exposure=bogus poisoned toneMappingExposure=' + wProbe.exposure);
    if (wProbe.faults > 0) report.f183.fails.push('live world faults=' + wProbe.faults);
    await p1.close();

    // 2. Live audio/test/offline.html
    const p2 = await browser.newPage({ viewport: { width: 412, height: 600 } });
    const aErrs = [];
    p2.on('pageerror', e => aErrs.push('pageerror: ' + e.message));
    await p2.goto(`http://127.0.0.1:${port}/audio/test/offline.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await p2.waitForFunction(() => window.ready === true, null, { timeout: 15000 });
    const aProbe = await p2.evaluate(async () => {
      let protoBlocked = false;
      try {
        await window.runScenario('toString');
      } catch (e) {
        if (/unknown scenario/i.test(String(e && e.message))) protoBlocked = true;
      }
      const car = await window.runScenario('v_car');
      return { protoBlocked, carNan: car.nan, carPeakOk: car.peak < 0.999, carRmsFinite: Number.isFinite(car.rmsDb) };
    });
    report.live.audioOffline = { ...aProbe, errs: aErrs };
    if (!aProbe.protoBlocked) report.f186.fails.push('live audio/offline.html: runScenario("toString") not cleanly rejected');
    if (aErrs.length || aProbe.carNan !== 0 || !aProbe.carPeakOk) report.f186.fails.push('live audio/offline.html failed: ' + JSON.stringify(aProbe));
    await p2.close();

    // 3. Live procgen/capture.html (360x800 phone RTL check)
    const p3 = await browser.newPage({ viewport: { width: 360, height: 800 } });
    const cErrs = [];
    p3.on('pageerror', e => cErrs.push('pageerror: ' + e.message));
    p3.on('console', m => { if (m.type() === 'error') cErrs.push('console: ' + m.text()); });
    await p3.goto(`http://127.0.0.1:${port}/procgen/capture.html`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await p3.waitForTimeout(600);
    const cProbe = await p3.evaluate(() => ({
      dir: document.documentElement.dir,
      hasShutter: !!document.getElementById('shutter'),
      hasPerm: !!document.getElementById('perm'),
      hasCompass: !!document.getElementById('compass'),
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    }));
    await p3.screenshot({ path: path.join(SHOTS, `dh37_capture_${tag}.jpg`), type: 'jpeg', quality: 75 });
    report.live.capture = { ...cProbe, errs: cErrs };
    if (cErrs.length || cProbe.dir !== 'rtl' || !cProbe.hasShutter || cProbe.overflowX) {
      report.f186.fails.push('live procgen/capture.html issue: ' + JSON.stringify({ cProbe, cErrs }));
    }
    await p3.close();
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  for (const k of ['f183', 'f184', 'f185', 'f186']) {
    for (const f of report[k].fails) report.findings.push(`${k}: ${f}`);
  }
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R37_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R37 (${tag}) ===`);
  console.log(`FINDINGS: ${report.findings.length}`);
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.findings.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
