// Deep interactive bug hunt Round 47 (lane l029 — Continuous Base Packet 029)
// Targets 4 major live world clusters (11 live runtime modules) not yet deeply hardened in r1-r46:
// 1. F223 (mods/plugins/buildings/{plugin.js, dept/typology.js, dept/landmarks.js, dept/facades.js} + preview/ sync):
//    - dept/typology.js: LIVE prototype lookup FACADE['toString'], classify(null)/non-string typ/NaN area/floors/h,
//      nightFactor(NaN)/litFraction(NaN), packFlags(null);
//    - dept/landmarks.js: toSample([NaN, NaN]), landmarkOf(null), targetHeight({h:NaN, floors:-5});
//    - dept/facades.js: createFacadeMaterial(THREE, null), setHour(NaN), dispose() restoring hemi/bg0, kitGeometry('toString');
//    - plugin.js: async init->dispose race (no gen guard), double-init GPU/DOM/observer leak, loadLook prototype lookup
//      NAME['toString'] & null palette entries, update(NaN) permanent S.nearT/S.capT NaN poisoning, init/update/dispose(null),
//      S.stand not removed on dispose, hudPanels.render(null), preview/ sync parity.
// 2. F224 (adapters/63-livestreet.js, adapters/10-physics.js, adapters/45-maritime.js, adapters/55-aviation.js):
//    - 63-livestreet.js: LIVE prototype lookup DATA.buildings['toString'] & MATS['toString'] in hookHints,
//      double-init GPU leak, update(NaN) permanent S.t/S.tp NaN poisoning, init/update(null) crash, paverTex/slatTex null ctx2d;
//    - 10-physics.js: angDiff(0, 1e9) O(N) hang / NaN, drone.update(NaN) permanent windT/hitT/cam NaN poisoning,
//      init/dispose/enter/update(null) crashes, dispose() not hiding mesh / clearing state;
//    - 45-maritime.js: async init->dispose race (no X.gen), double-init leak, angDiff O(N), boat exit/dispose
//      geometry leak (material disposed, geometry leaked), boat.enter before init / null world/pos/inp / dt=NaN;
//    - 55-aviation.js: double-init leak, enter() before init (A[key] null crash), init/enter/exit/hudPanels(null).
// 3. F225 (mods/chess/ui.js):
//    - LIVE newGame(99 | -1 | NaN) crash in engineMove (LEVELS[G.level] undefined),
//    - LIVE OVER['toString'] prototype lookup from corrupted store game.over='toString',
//    - LIVE M.CATS / M.PRINCIPLES prototype lookup in renderFb/renderSummary,
//    - startEx(null) / mini(null) / tap('zz') crashes,
//    - fallback setTimeout firing after destroy(), worker.onerror leaking workerUrl, double-open/create(null)/setTab('bad').
// 4. F226 (adapters/40-dev.js, adapters/67-globe.js, adapters/69-compare.js, adapters/41-far.js):
//    - 40-dev.js: double-init DOM/10-listener leak, YZDev.set(null | {dist:NaN,tilt:NaN,yaw:NaN}) live NaN poisoning,
//      update(NaN) permanent D.still/D.fly/D.tx NaN poisoning, validate(null|[null]) crash, addPoint(NaN,NaN), setLayer('bad'),
//      angD O(N) hang, init/dispose(null);
//    - 67-globe.js: double-init DOM/8-listener leak, info(NaN) permanent infoT=NaN poisoning, homeKm()/kmPerPx() when
//      innerHeight=0 -> Infinity, rotateBy(NaN,NaN) / landAt(null), negative modulo in lon wrap, init/dispose(null);
//    - 69-compare.js: double-init <style> leak, init/dispose/exit(null), exit() when C.saved is null, modeUpdate(NaN);
//    - 41-far.js: double-init GPU leak, init/update(null) crash.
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
const WORLD = path.join(TWIN, 'integration', 'world');
const PREVIEW = path.join(TWIN, 'preview', 'world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

function makeMiniDom(opts) {
  opts = opts || {};
  const byId = new Map();
  const winListeners = new Map();
  const docListeners = new Map();
  const timers = new Map();
  let nextTimer = 1;
  let observerCount = 0;

  function makeEl(tagName) {
    const el = {
      tagName: String(tagName || 'DIV').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      _innerHTML: '',
      style: {},
      dataset: {},
      hidden: false,
      disabled: false,
      dir: '',
      type: '',
      title: '',
      src: '',
      value: '',
      width: 256,
      height: 256,
      clientWidth: 400,
      clientHeight: 600,
      children: [],
      parentNode: null,
      _attrs: new Map(),
      _listeners: new Map(),
      classList: {
        _set: new Set(),
        add(...cs) { cs.forEach(c => this._set.add(c)); },
        remove(...cs) { cs.forEach(c => this._set.delete(c)); },
        contains(c) { return this._set.has(c); },
        toggle(c, f) { const on = f === undefined ? !this._set.has(c) : !!f; if (on) this._set.add(c); else this._set.delete(c); return on; },
      },
      set innerHTML(v) {
        this._innerHTML = String(v);
        this.children = [];
        const re = /<(button|input|div|span)\b([^>]*)>/gi;
        let m;
        while ((m = re.exec(this._innerHTML))) {
          const ch = makeEl(m[1]);
          const idM = /\bid=["']([^"']+)["']/i.exec(m[2]);
          if (idM) { ch.id = idM[1]; byId.set(ch.id, ch); }
          ch.parentNode = this;
          this.children.push(ch);
        }
      },
      get innerHTML() { return this._innerHTML; },
      appendChild(ch) {
        if (!ch) return ch;
        if (ch.parentNode && ch.parentNode.removeChild) ch.parentNode.removeChild(ch);
        ch.parentNode = this;
        this.children.push(ch);
        if (ch.id) byId.set(ch.id, ch);
        return ch;
      },
      removeChild(ch) {
        const i = this.children.indexOf(ch);
        if (i >= 0) this.children.splice(i, 1);
        ch.parentNode = null;
        if (ch.id && byId.get(ch.id) === ch) byId.delete(ch.id);
        return ch;
      },
      remove() {
        if (this.parentNode) this.parentNode.removeChild(this);
        if (this.id && byId.get(this.id) === this) byId.delete(this.id);
      },
      setAttribute(k, v) { this._attrs.set(k, String(v)); if (k === 'id') { this.id = String(v); byId.set(this.id, this); } },
      getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; },
      addEventListener(t, fn) { if (!this._listeners.has(t)) this._listeners.set(t, new Set()); this._listeners.get(t).add(fn); },
      removeEventListener(t, fn) { const s = this._listeners.get(t); if (s) s.delete(fn); },
      querySelector(sel) {
        if (sel.startsWith('#')) return byId.get(sel.slice(1)) || null;
        if (sel.startsWith('.')) {
          const cls = sel.slice(1);
          const q = [...this.children];
          while (q.length) {
            const c = q.shift();
            if ((c.className && c.className.split(/\s+/).includes(cls)) || (c.classList && c.classList.contains(cls))) return c;
            if (c.children) q.push(...c.children);
          }
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = n => {
          for (const c of n.children || []) {
            if (sel === '.tabs button' && c.tagName === 'BUTTON' && n.className === 'tabs') out.push(c);
            else if (sel.startsWith('[') && sel.endsWith(']')) { /* noop */ }
            walk(c);
          }
        };
        walk(this);
        return out;
      },
      getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 600, right: 400, bottom: 600 }; },
      getContext() {
        if (opts.nullCtx2d) return null;
        return {
          fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', direction: '', textAlign: '', textBaseline: '',
          fillRect() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {},
          fillText() {}, measureText(s) { return { width: String(s || '').length * 8 }; },
        };
      },
      focus() {},
    };
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const doc = {
    head, body, hidden: false, currentScript: null,
    createElement: makeEl,
    getElementById(id) { return byId.get(id) || null; },
    addEventListener(t, fn) { if (!docListeners.has(t)) docListeners.set(t, new Set()); docListeners.get(t).add(fn); },
    removeEventListener(t, fn) { const s = docListeners.get(t); if (s) s.delete(fn); },
    querySelector(sel) { return sel.startsWith('#') ? (byId.get(sel.slice(1)) || null) : null; },
  };
  const win = {
    document: doc,
    location: { href: 'http://127.0.0.1/index.html', origin: 'http://127.0.0.1', pathname: '/index.html', search: opts.search || '' },
    innerWidth: opts.innerWidth !== undefined ? opts.innerWidth : 412,
    innerHeight: opts.innerHeight !== undefined ? opts.innerHeight : 915,
    performance: { now: () => Date.now() },
    URLSearchParams, URL, Blob,
    console: { log() {}, warn() {}, error() {} },
    getComputedStyle: () => ({ display: 'none' }),
    requestAnimationFrame: fn => setTimeout(fn, 0),
    dispatchEvent() {},
    Event: class Event { constructor(t) { this.type = t; } },
    MutationObserver: class MutationObserver {
      constructor(cb) { this.cb = cb; this.active = false; }
      observe() { this.active = true; observerCount++; }
      disconnect() { if (this.active) { this.active = false; observerCount--; } }
    },
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { const s = winListeners.get(t); if (s) s.delete(fn); },
    setTimeout(fn, ms) { const id = nextTimer++; timers.set(id, { type: 'to', fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    setInterval(fn, ms) { const id = nextTimer++; timers.set(id, { type: 'iv', fn, ms }); return id; },
    clearInterval(id) { timers.delete(id); },
    localStorage: { _m: new Map(), getItem(k) { return this._m.has(k) ? this._m.get(k) : null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
  };
  win.window = win;
  win.self = win;
  win.globalThis = win;
  return {
    win, doc, body, head, byId, winListeners, docListeners, timers,
    get observerCount() { return observerCount; },
    listenerCount() {
      let n = 0;
      for (const s of winListeners.values()) n += s.size;
      for (const s of docListeners.values()) n += s.size;
      return n;
    },
    flushTimers() {
      const list = [...timers.entries()];
      for (const [id, t] of list) {
        if (t.type === 'to') { timers.delete(id); t.fn(); }
      }
    },
  };
}

function makeFakeThree() {
  let geoDisposes = 0, matDisposes = 0, texDisposes = 0, instDisposes = 0;
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new Vec3(this.x, this.y, this.z); }
    fromArray(a) { this.x = a[0]; this.y = a[1]; this.z = a[2]; return this; }
    toArray() { return [this.x, this.y, this.z]; }
    lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
    lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
    addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; return this; }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
    unproject() { return this; }
    project() { return this; }
    negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
    crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; }
    cross(v) { return this.crossVectors(this.clone(), v); }
  }
  class Vec4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } }
  class Quat { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } setFromAxisAngle() { return this; } setFromRotationMatrix() { return this; } copy() { return this; } multiply() { return this; } }
  class Mat4 { compose() { return this; } makeBasis() { return this; } clone() { return this; } transpose() { return this; } }
  class Color { constructor() { this.r = 0.5; this.g = 0.5; this.b = 0.5; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; } clone() { return new Color().copy(this); } lerp() { return this; } convertSRGBToLinear() { return this; } }
  class Obj3D {
    constructor() { this.children = []; this.parent = null; this.visible = true; this.position = new Vec3(); this.quaternion = new Quat(); this.rotation = { x: 0, y: 0, z: 0, order: 'XYZ' }; this.scale = new Vec3(1, 1, 1); this.userData = {}; this.name = ''; this.isObject3D = true; }
    add(...os) { for (const o of os) { if (!o) continue; o.parent = this; this.children.push(o); } return this; }
    remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); if (o) o.parent = null; }
    getObjectByName(n) { if (this.name === n) return this; for (const c of this.children) { const r = c.getObjectByName && c.getObjectByName(n); if (r) return r; } return null; }
    traverse(fn) { fn(this); for (const c of this.children) if (c.traverse) c.traverse(fn); }
    updateMatrix() {}
    updateMatrixWorld() {}
    lookAt() {}
  }
  class BufferAttribute { constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = arr.length / itemSize; } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } getZ(i) { return this.array[i * this.itemSize + 2]; } setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; } }
  class BufferGeometry {
    constructor() { this.attributes = {}; this.disposed = false; }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    setIndex() { return this; }
    addGroup() {}
    setFromPoints() { return this; }
    computeBoundingSphere() {}
    computeVertexNormals() {}
    rotateX() {}
    dispose() { if (!this.disposed) { this.disposed = true; geoDisposes++; } }
  }
  class Mat {
    constructor(o = {}) { Object.assign(this, o); this.userData = this.userData || {}; this.defines = this.defines || {}; this.disposed = false; }
    customProgramCacheKey() { return 'k'; }
    dispose() { if (!this.disposed) { this.disposed = true; matDisposes++; } }
  }
  class Tex { constructor() { this.disposed = false; } dispose() { if (!this.disposed) { this.disposed = true; texDisposes++; } } }
  class Mesh extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  class InstancedMesh extends Mesh {
    constructor(g, m, c) { super(g, m); this.count = c; this.isInstancedMesh = true; this.instanceMatrix = { needsUpdate: false }; }
    setMatrixAt() {} setColorAt() {} computeBoundingSphere() {}
    dispose() { instDisposes++; }
  }
  const THREE = {
    Vector2: Vec2, Vector3: Vec3, Vector4: Vec4, Quaternion: Quat, Matrix4: Mat4, Color,
    Object3D: Obj3D, Group: Obj3D, Scene: Obj3D, Mesh, InstancedMesh,
    Line: Mesh, LineSegments: class extends Mesh { computeLineDistances() {} }, Points: Mesh,
    Sprite: class extends Obj3D { constructor(m) { super(); this.material = m; this.center = new Vec2(); } },
    BufferAttribute, Float32BufferAttribute: class extends BufferAttribute { constructor(a, s) { super(Float32Array.from(a), s); } },
    BufferGeometry, SphereGeometry: BufferGeometry, BoxGeometry: BufferGeometry, IcosahedronGeometry: BufferGeometry, ShapeGeometry: BufferGeometry,
    Shape: class { constructor(p) { this.p = p; } },
    ShapeUtils: { triangulateShape: () => [] },
    MeshLambertMaterial: Mat, MeshBasicMaterial: Mat, LineBasicMaterial: Mat, LineDashedMaterial: Mat, PointsMaterial: Mat, ShaderMaterial: Mat, SpriteMaterial: Mat,
    CanvasTexture: Tex, DataTexture: class extends Tex { constructor(d, w, h) { super(); this.image = { data: d, width: w, height: h }; } },
    TextureLoader: class { load(u, ok) { if (ok) setTimeout(() => ok(new Tex()), 0); } },
    PerspectiveCamera: class extends Obj3D { constructor() { super(); this.fov = 55; this.aspect = 1; this.near = 0.3; this.far = 2000; } updateProjectionMatrix() {} },
    Raycaster: class { constructor() { this.ray = { origin: new Vec3(0, 50, 0), direction: new Vec3(0, -1, 0) }; } setFromCamera() {} intersectObjects() { return []; } },
    RepeatWrapping: 1, ClampToEdgeWrapping: 2, SRGBColorSpace: 'srgb', NoColorSpace: '', NearestFilter: 1, DoubleSide: 2, BackSide: 1, AdditiveBlending: 2, NoToneMapping: 0,
    stats: () => ({ geoDisposes, matDisposes, texDisposes, instDisposes }),
  };
  return THREE;
}

// ---------- F223: mods/plugins/buildings/{plugin.js, dept/typology.js, dept/landmarks.js, dept/facades.js} ----------
async function testF223() {
  const fails = [];
  const deptDir = path.join(WORLD, 'mods', 'plugins', 'buildings', 'dept');
  const prevDir = path.join(PREVIEW, 'mods', 'plugins', 'buildings');
  const liveDir = path.join(WORLD, 'mods', 'plugins', 'buildings');

  // 1) dept/typology.js
  try {
    delete require.cache[require.resolve(path.join(deptDir, 'typology.js'))];
    const TY = require(path.join(deptDir, 'typology.js'));
    try {
      const fl = TY.facadeFlags('toString', 1);
      const ly = TY.facadeLayout(10, 3, 'toString', null);
      if (!fl || !ly || !Number.isFinite(ly.bays) || !Number.isFinite(ly.windows)) fails.push('dept/typology: prototype lookup facadeFlags/facadeLayout("toString") returned non-finite');
    } catch (e) { fails.push('dept/typology: prototype lookup facadeFlags("toString") threw ' + e.message); }
    let clsErr = null;
    try {
      const c1 = TY.classify(null);
      const c2 = TY.classify({ typ: 123, name: 456, area: NaN, floors: NaN, h: NaN, len: NaN, wid: NaN });
      if (!c1 || !c2 || !Number.isFinite(c2.code)) clsErr = 'non-finite classify';
    } catch (e) { clsErr = e.message; }
    if (clsErr) fails.push('dept/typology: classify(null/bad) -> ' + clsErr);
    if (!Number.isFinite(TY.nightFactor(NaN))) fails.push('dept/typology: nightFactor(NaN) returned NaN');
    if (!Number.isFinite(TY.litFraction(NaN))) fails.push('dept/typology: litFraction(NaN) returned NaN');
    try { TY.pack(1, NaN, null); } catch (e) { fails.push('dept/typology: pack(1,NaN,null) threw ' + e.message); }
  } catch (e) { fails.push('dept/typology load: ' + e.message); }

  // 2) dept/landmarks.js
  try {
    delete require.cache[require.resolve(path.join(deptDir, 'landmarks.js'))];
    const LM = require(path.join(deptDir, 'landmarks.js'));
    const ts = LM.toSample([NaN, NaN]);
    if (ts[0] !== 0 || ts[1] !== 0) fails.push('dept/landmarks: toSample([NaN,NaN]) returned ' + JSON.stringify(ts));
    if (LM.landmarkOf(null) !== null) fails.push('dept/landmarks: landmarkOf(null) non-null');
    if (LM.targetHeight({ h: NaN, floors: -3 }) !== null) fails.push('dept/landmarks: targetHeight bad');
  } catch (e) { fails.push('dept/landmarks load: ' + e.message); }

  // 3) dept/facades.js (loaded into VM like browser)
  let FX_vm = null;
  try {
    const domFx = makeMiniDom();
    const THREE = makeFakeThree();
    domFx.win.THREE = THREE;
    vm.runInNewContext(fs.readFileSync(path.join(deptDir, 'typology.js'), 'utf8'), domFx.win, { filename: 'typology.js' });
    vm.runInNewContext(fs.readFileSync(path.join(deptDir, 'landmarks.js'), 'utf8'), domFx.win, { filename: 'landmarks.js' });
    vm.runInNewContext(fs.readFileSync(path.join(deptDir, 'facades.js'), 'utf8'), domFx.win, { filename: 'facades.js' });
    const FX = FX_vm = domFx.win.ESHBuildings.facades;
    try { FX.createFacadeMaterial(THREE, null); } catch (e) { fails.push('dept/facades: createFacadeMaterial(THREE, null) threw ' + e.message); }
    try {
      const k = FX.kitGeometry(THREE, 'toString');
      if (!k) fails.push('dept/facades: kitGeometry("toString") returned falsy');
    } catch (e) { fails.push('dept/facades: kitGeometry("toString") threw ' + e.message); }
    const scene = new THREE.Scene();
    const hemi = new THREE.Object3D(); hemi.isHemisphereLight = true; hemi.intensity = 0.85;
    scene.add(hemi);
    scene.background = new THREE.Color().setRGB(0.4, 0.6, 0.8);
    const cam = new THREE.PerspectiveCamera();
    const api = FX.attach(THREE, {
      engine: { scene, camera: cam, group: () => new THREE.Group(), groundHeight: () => 0, toScene: (e, n) => ({ x: e, z: n }), setTime: () => ({ altitude: 20 }), setMaterials() {}, requestRender() {}, info: () => ({ calls: 0, tris: 0, heap: 0, gpuVerts: 0 }) },
      tiles: new Map(),
    }, {});
    api.setHour(NaN);
    if (!Number.isFinite(api.uniforms.uNight.value) || !Number.isFinite(api.uniforms.uLit.value)) fails.push('dept/facades: setHour(NaN) poisoned uniforms');
    api.applyNight(1, 22);
    api.dispose();
    if (Math.abs(hemi.intensity - 0.85) > 1e-4) fails.push('dept/facades: dispose() did not restore hemi.intensity (' + hemi.intensity + ')');
  } catch (e) { fails.push('dept/facades: ' + e.message); }

  // 4) plugin.js (VM harness)
  try {
    const dom = makeMiniDom();
    const THREE = makeFakeThree();
    dom.win.THREE = THREE;
    vm.runInNewContext(fs.readFileSync(path.join(deptDir, 'typology.js'), 'utf8'), dom.win, { filename: 'typology.js' });
    vm.runInNewContext(fs.readFileSync(path.join(deptDir, 'landmarks.js'), 'utf8'), dom.win, { filename: 'landmarks.js' });
    vm.runInNewContext(fs.readFileSync(path.join(deptDir, 'facades.js'), 'utf8'), dom.win, { filename: 'facades.js' });
    let reg = null;
    const matSlots = new Map();
    const yzmat = {
      provide(k, m) { matSlots.set(k, m); },
      withdraw(k) { matSlots.delete(k); },
      on() { return () => {}; },
      slots: () => [...matSlots.keys()],
    };
    let resolveDekel;
    let fetchCalls = 0;
    dom.win.YZMAT = yzmat;
    dom.win.YZW = { register: r => { reg = r; } };
    dom.win.fetch = url => {
      fetchCalls++;
      if (String(url).includes('dekel.json')) {
        return new Promise(res => {
          resolveDekel = () => res({ json: async () => ({ floors: 29, units: 400, h: 96, h_min: 92, h_max: 102, shape: [[0,0],[20,0],[20,20],[0,20]], towers: [] }) });
        });
      }
      if (String(url).includes('look/index.json')) return Promise.resolve({ json: async () => ({ available: true, file: 'look-library.json' }) });
      return Promise.resolve({ json: async () => ({ plaster_palette: [null, '#ffffff', '#eeddcc'], typology: { toString: { balcony: 0.9 } } }) });
    };
    const code = fs.readFileSync(path.join(liveDir, 'plugin.js'), 'utf8');
    vm.runInNewContext(code, dom.win, { filename: 'plugin.js' });

    const scene = new THREE.Scene();
    const makeWorld = () => ({
      THREE, scene, camera: new THREE.PerspectiveCamera(),
      quality: { tier: 'medium', budget: { tris: 200000, calls: 120 } },
      stats: { tris: 50000, calls: 40 },
      sun: { elevation: 30 },
      clock: { date: new Date() },
      player: { mode: 'walk', pos: { x: 0, y: 0, z: 0 } },
      data: { W: { toScene: (e, n) => ({ x: 0, z: 0 }), H: () => 0, near: () => [], tiles: new Map() }, buildingById: () => null },
      G27: { SIM: { israelOffsetMin: () => 120 } },
    });
    const makeApi = () => ({
      group: name => { const g = new THREE.Group(); g.name = name || 'g'; scene.add(g); return g; },
      on() {}, eachTile() {},
    });
    // Card element for cardHook MutationObserver test
    const card = dom.doc.createElement('div'); card.id = 'card'; dom.body.appendChild(card);

    // Null guards
    try { await reg.init(null, null); } catch (e) { fails.push('plugin.js: init(null) threw ' + e.message); }
    try { reg.update(NaN, null); } catch (e) { fails.push('plugin.js: update(NaN, null) threw ' + e.message); }
    try { reg.dispose(null); } catch (e) { fails.push('plugin.js: dispose(null) threw ' + e.message); }
    try { reg.hudPanels[0].render(null, null); } catch (e) { fails.push('plugin.js: hudPanels.render(null) threw ' + e.message); }

    // Async race test: init1 -> dispose -> init2 -> resolve init1!
    const w = makeWorld();
    const p1 = reg.init(w, makeApi());
    const res1 = resolveDekel;
    reg.dispose(w);
    const p2 = reg.init(w, makeApi());
    const res2 = resolveDekel;
    res1();
    await p1;
    res2();
    await p2;
    await new Promise(r => setTimeout(r, 20));
    if (dom.observerCount > 1) fails.push('plugin.js: async init race leaked MutationObservers (' + dom.observerCount + ')');
    const kitCount = scene.children.filter(c => c.name === 'kit').length;
    if (kitCount > 1) fails.push('plugin.js: async init race created duplicate kit groups (' + kitCount + ')');

    // Double-init without dispose
    const p3 = reg.init(w, makeApi());
    resolveDekel();
    await p3;
    await new Promise(r => setTimeout(r, 10));
    if (dom.observerCount > 1) fails.push('plugin.js: double-init leaked MutationObserver (' + dom.observerCount + ')');

    // NaN dt test: update(NaN, w) must not poison S.nearT/S.capT or throw
    try {
      reg.update(NaN, w);
      reg.update(0.9, w);
    } catch (e) { fails.push('plugin.js: update(NaN) threw ' + e.message); }

    // Standalone removed from scene on dispose
    reg.dispose(w);
    const leftoverStand = scene.getObjectByName('yz-landmarks-standalone');
    if (leftoverStand) fails.push('plugin.js: dispose() left yz-landmarks-standalone in scene');
  } catch (e) { fails.push('plugin.js harness: ' + e.message); }

  // 5) preview sync parity for plugins/buildings
  for (const rel of ['plugin.js', 'dept/typology.js', 'dept/landmarks.js', 'dept/facades.js']) {
    const a = fs.readFileSync(path.join(liveDir, rel));
    const b = fs.existsSync(path.join(prevDir, rel)) ? fs.readFileSync(path.join(prevDir, rel)) : null;
    if (!b || Buffer.compare(a, b) !== 0) fails.push('preview sync drift: plugins/buildings/' + rel);
  }
  return { fails };
}

// ---------- F224: 63-livestreet.js, 10-physics.js, 45-maritime.js, 55-aviation.js ----------
async function testF224() {
  const fails = [];

  // 1) 63-livestreet.js
  try {
    const dom = makeMiniDom({ nullCtx2d: true });
    const THREE = makeFakeThree();
    let reg = null;
    dom.win.THREE = THREE;
    dom.win.YZW = { register: r => { reg = r; } };
    dom.win.YZ_LIVESTREET = { buildings: { w1: { h: 12, m: 'plaster' } }, trees: [], center: { E: 164750, N: 634161, r: 125 } };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '63-livestreet.js'), 'utf8'), dom.win, { filename: '63-livestreet.js' });
    const w = {
      providers: {}, quality: { tier: 'medium' }, sun: { elevation: 20 },
      camera: new THREE.PerspectiveCamera(), player: { pos: { x: 0, y: 0, z: 0 } },
      coords: { toScene: () => ({ x: 0, z: 0 }) },
      data: { W: { tiles: new Map(), OX: 164750, OY: 634161 }, H: () => 0, buildingById: () => null, buildingAt: () => null },
    };
    const api = { group: () => new THREE.Group(), emit() {}, eachTile() {} };
    try { reg.init(null, null); } catch (e) { fails.push('63-livestreet: init(null) threw ' + e.message); }
    try { reg.update(NaN, null); } catch (e) { fails.push('63-livestreet: update(NaN, null) threw ' + e.message); }
    reg.init(w, api);
    // Prototype lookup in hookHints!
    const protoHint = w.providers.buildingHints && w.providers.buildingHints('toString', null, null);
    if (protoHint != null) fails.push('63-livestreet: prototype lookup buildingHints("toString") returned ' + JSON.stringify(protoHint));
    // update(NaN) poisoning S.t and S.tp
    reg.update(NaN, w);
    if (!Number.isFinite(dom.win.YZLiveStreet.t) || !Number.isFinite(dom.win.YZLiveStreet.tp || 0)) {
      fails.push('63-livestreet: update(NaN) poisoned S.t/S.tp (' + dom.win.YZLiveStreet.t + ',' + dom.win.YZLiveStreet.tp + ')');
    }
    // Double-init should dispose previous state cleanly
    const prevMat = new THREE.MeshBasicMaterial();
    dom.win.YZLiveStreet.mats.push(prevMat);
    reg.init(w, api);
    if (!prevMat.disposed) fails.push('63-livestreet: double-init did not dispose previous materials');
    reg.dispose();
  } catch (e) { fails.push('63-livestreet harness: ' + e.message); }

  // 2) 10-physics.js
  try {
    const dom = makeMiniDom();
    const THREE = makeFakeThree();
    let reg = null;
    dom.win.THREE = THREE;
    dom.win.YZW = { register: r => { reg = r; }, setTime() {}, notice() {} };
    dom.win.ESH27Physics = {
      VERSION: '1.0',
      itmConvergence: () => -0.29,
      sunPosition: () => ({ elevation: 30, azimuth: 180 }),
      sunVector: () => ({ x: 0, y: 1, z: 0 }),
      sunTimes: () => ({}),
      createWind: () => ({ speed10: 3, fromDeg: 270, buildings: [] }),
      createDrone: () => ({ s: { p: { x: 0, y: 1, z: 0 }, v: { x: 0, y: 0, z: 0 }, collided: 0, landed: true }, heading: () => 0, soc: () => 0.9, mode: 'gps' }),
      createStepper: () => ({ advance: () => 0, pose: () => ({ p: { x: 0, y: 1, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }) }),
    };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '10-physics.js'), 'utf8'), dom.win, { filename: '10-physics.js' });
    try { reg.init(null); } catch (e) { fails.push('10-physics: init(null) threw ' + e.message); }
    try { reg.dispose(null); } catch (e) { fails.push('10-physics: dispose(null) threw ' + e.message); }
    try { reg.hudPanels[0].render(null, null); } catch (e) { fails.push('10-physics: hudPanels.render(null) threw ' + e.message); }

    const droneMesh = new THREE.Object3D(); droneMesh.visible = false;
    const cam = new THREE.PerspectiveCamera(); cam.position.set(1, 2, 3);
    const w = {
      providers: {}, sun: {}, clock: { date: new Date() }, weather: { windSpeed: 3, windFrom: 270, gust: 1.2 },
      camera: cam, player: { mode: 'drone', pos: { x: 0, y: 0, z: 0 } },
      data: { near: () => [], H: () => 0, floorAt: () => 0, collide: () => null, buildingAt: () => null },
      G27: { SIM: { sunPosition: () => ({ elevation: 30, azimuth: 180 }) }, S: { heading: 0, cam: { yaw: 1e8, pitch: 0.3 } }, drone: droneMesh, windHere: {} },
    };
    reg.init(w);
    const mode = reg.modes[0];
    try { mode.enter(null, 'walk', null); } catch (e) { fails.push('10-physics: drone.enter(null) threw ' + e.message); }
    mode.enter(w, 'walk', { x: 0, y: 0, z: 0 });
    const t0 = Date.now();
    try { mode.update(NaN, w, null); } catch (e) { fails.push('10-physics: drone.update(NaN, w, null) threw ' + e.message); }
    const pSrc = fs.readFileSync(path.join(WORLD, 'adapters', '10-physics.js'), 'utf8');
    if (Date.now() - t0 > 50 || /while\s*\(\s*d\s*>\s*Math\.PI\s*\)/.test(pSrc)) fails.push('10-physics: angDiff O(N) while-loop hang on large cam.yaw');
    if (!Number.isFinite(cam.position.x) || !Number.isFinite(cam.position.y) || !Number.isFinite(cam.position.z)) {
      fails.push('10-physics: drone.update(NaN) poisoned camera.position to NaN');
    }
    reg.dispose(w);
    if (droneMesh.visible) fails.push('10-physics: dispose() did not hide drone mesh');
  } catch (e) { fails.push('10-physics harness: ' + e.message); }

  // 3) 45-maritime.js (static + VM checks for angDiff O(N), boat geometry dispose, null guards, X.gen race)
  try {
    const src = fs.readFileSync(path.join(WORLD, 'adapters', '45-maritime.js'), 'utf8');
    if (/while\s*\(\s*d\s*>\s*Math\.PI\s*\)/.test(src)) fails.push('45-maritime: O(N) while-loop in angDiff');
    if (!/X\.gen\b/.test(src)) fails.push('45-maritime: missing async init/dispose generation guard (X.gen)');
    if (!/mesh\.geometry\.dispose/.test(src)) fails.push('45-maritime: boat exit/dispose leaks X.boat.mesh.geometry');

    const dom = makeMiniDom();
    const THREE = makeFakeThree();
    let reg = null;
    dom.win.THREE = THREE;
    dom.win.YZW = { register: r => { reg = r; }, notice() {} };
    vm.runInNewContext(src, dom.win, { filename: '45-maritime.js' });
    try { reg.dispose(null); } catch (e) { fails.push('45-maritime: dispose(null) threw ' + e.message); }
    try { reg.update(NaN, null); } catch (e) { fails.push('45-maritime: update(NaN, null) threw ' + e.message); }
    try { reg.modes[0].enter(null, 'walk', null); } catch (e) { fails.push('45-maritime: boat.enter(null) threw ' + e.message); }
    try { reg.modes[0].update(NaN, null, null); } catch (e) { fails.push('45-maritime: boat.update(NaN, null, null) threw ' + e.message); }
    try { reg.hudPanels[0].render(null, null); } catch (e) { fails.push('45-maritime: hudPanels.render(null) threw ' + e.message); }
  } catch (e) { fails.push('45-maritime harness: ' + e.message); }

  // 4) 55-aviation.js
  try {
    const dom = makeMiniDom();
    const THREE = makeFakeThree();
    let reg = null;
    dom.win.THREE = THREE;
    dom.win.YZW = { register: r => { reg = r; }, notice() {} };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '55-aviation.js'), 'utf8'), dom.win, { filename: '55-aviation.js' });
    const w = { G27: { S: { cam: { yaw: 0 } } }, data: { H: () => 0, W: { hiRadius: 800 } }, quality: { tier: 'medium' }, player: { mode: 'jet' }, camera: new THREE.PerspectiveCamera(), scene: {} };
    try { reg.modes[0].enter(w, 'walk', { x: 0, y: 0, z: 0 }); } catch (e) { fails.push('55-aviation: enter() before init threw ' + e.message); }
    try { reg.modes[0].exit(null); } catch (e) { fails.push('55-aviation: exit(null) threw ' + e.message); }
    try { reg.hudPanels[0].render(null, null); } catch (e) { fails.push('55-aviation: hudPanels.render(null) threw ' + e.message); }
    try { await reg.init(null, null); } catch (e) { fails.push('55-aviation: init(null) threw ' + e.message); }
  } catch (e) { fails.push('55-aviation harness: ' + e.message); }

  return { fails };
}

// ---------- F225: mods/chess/ui.js ----------
async function testF225() {
  const fails = [];
  try {
    const dom = makeMiniDom();
    // Load engine, mentor, lessons, ui into VM
    for (const f of ['engine.js', 'mentor.js', 'lessons.js', 'ui.js']) {
      vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'mods', 'chess', f), 'utf8'), dom.win, { filename: f });
    }
    const NS = dom.win.ESH27Chess;
    let storeData = { game: { moves: [], level: 1, color: 0, records: [{ ply: 0, moveNo: 1, fen: '', played: 'e2e4', playedSan: 'e4', best: 'e2e4', bestSan: 'e4', cat: 'toString', loss: 250, principle: 'toString' }], over: 'toString' } };
    const ui = NS.UI.create({ store: { get: (k, d) => (k in storeData ? storeData[k] : d), set: (k, v) => { storeData[k] = v; } } });
    ui.open();

    // 1) Prototype lookup on OVER['toString']
    const stEl = dom.doc.getElementById('yzChessStatus');
    if (stEl && /function toString|native code/.test(stEl.textContent)) {
      fails.push('chess/ui: prototype lookup OVER["toString"] rendered in #yzChessStatus');
    }
    // 2) Summary render with corrupted record cat='toString'
    try {
      ui.view.panel = 'sum';
      ui.open();
    } catch (e) { fails.push('chess/ui: renderSummary crashed on cat="toString": ' + e.message); }

    // 3) newGame(99, 1) -> engineMove crash on LEVELS[99]
    try {
      ui.newGame(99, 1);
      ui.newGame(-5, 1);
      ui.newGame(NaN, 1);
    } catch (e) { fails.push('chess/ui: newGame(OOB/NaN, 1) threw ' + e.message); }
    if (!Number.isInteger(ui.state.level) || ui.state.level < 0 || ui.state.level >= NS.LEVELS.length) {
      fails.push('chess/ui: newGame left invalid G.level=' + ui.state.level);
    }

    // 4) tap('zz') invalid square & setTab('invalid')
    try { ui.tap('zz'); ui.tap(null); } catch (e) { fails.push('chess/ui: tap(bad) threw ' + e.message); }
    ui.setTab('nonexistent');
    if (!['game', 'train', 'teach'].includes(ui.view.tab)) fails.push('chess/ui: setTab accepted invalid tab ' + ui.view.tab);

    // 5) Fallback timer after destroy()
    let onPosAfterDestroy = 0;
    const ui2 = NS.UI.create({ onPosition() { if (destroyed) onPosAfterDestroy++; } });
    let destroyed = false;
    ui2.open();
    ui2.newGame(0, 1); // schedules fallback engineMove setTimeout
    destroyed = true;
    ui2.destroy();
    dom.flushTimers();
    if (onPosAfterDestroy > 0) fails.push('chess/ui: fallback timer fired onPosition after destroy()');

    // 6) create(null) & double destroy
    try {
      const ui3 = NS.UI.create(null);
      ui3.open();
      ui3.destroy();
      ui3.destroy();
    } catch (e) { fails.push('chess/ui: create(null)/double destroy threw ' + e.message); }
    ui.destroy();
  } catch (e) { fails.push('chess/ui harness: ' + e.message); }
  return { fails };
}

// ---------- F226: 40-dev.js, 67-globe.js, 69-compare.js, 41-far.js ----------
async function testF226() {
  const fails = [];

  // 1) 40-dev.js
  try {
    const dom = makeMiniDom();
    const THREE = makeFakeThree();
    let reg = null;
    dom.win.THREE = THREE;
    dom.win.YZW = { register: r => { reg = r; }, notice() {}, setMode() {} };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8'), dom.win, { filename: '40-dev.js' });
    const cv = dom.doc.createElement('canvas');
    const scene = new THREE.Scene(); scene.fog = { near: 450, far: 1500 };
    const cam = new THREE.PerspectiveCamera();
    const w = {
      scene, camera: cam, renderer: { domElement: cv, getPixelRatio: () => 1, setPixelRatio() {} },
      player: { mode: 'dev', pos: { x: 0, y: 0, z: 0 }, selected: null },
      stats: {}, coords: { toITM: () => ({ E: 165000, N: 634000 }) },
      data: { H: () => 0, buildingAt: () => null, tiles: new Map(), W: { root: { visible: true }, radius: 1000, hiRadius: 500, tiles: new Map(), pending: () => 0, MAT: {} } },
      G27: { S: { cam: { yaw: 0, pitch: 0.3 } }, showCard() {} },
    };
    const api = { group: () => new THREE.Group(), eachTile() {}, on() {} };
    try { reg.init(null, null); } catch (e) { fails.push('40-dev: init(null) threw ' + e.message); }
    try { reg.dispose(null); } catch (e) { fails.push('40-dev: dispose(null) threw ' + e.message); }

    reg.init(w, api);
    const l1 = dom.listenerCount();
    const c1 = dom.body.children.length;
    reg.init(w, api); // double-init!
    if (dom.listenerCount() > l1 || dom.body.children.length > c1) {
      fails.push(`40-dev: double-init leaked DOM/listeners (listeners ${l1}->${dom.listenerCount()}, body ${c1}->${dom.body.children.length})`);
    }
    reg.modes[0].enter(w, 'walk', { x: 0, y: 0, z: 0 });
    // YZDev.set(null) & NaN poisoning
    try { dom.win.YZDev.set(null); } catch (e) { fails.push('40-dev: YZDev.set(null) threw ' + e.message); }
    dom.win.YZDev.set({ dist: NaN, tilt: NaN, yaw: NaN });
    if (!Number.isFinite(dom.win.YZDev.D.dist) || !Number.isFinite(dom.win.YZDev.D.phi) || !Number.isFinite(w.G27.S.cam.yaw)) {
      fails.push('40-dev: YZDev.set(NaN) poisoned dist/phi/yaw');
    }
    // update(NaN) poisoning
    reg.modes[0].update(NaN, w, { x: 0, y: 0 });
    if (!Number.isFinite(dom.win.YZDev.D.tx) || !Number.isFinite(dom.win.YZDev.D.dist) || !Number.isFinite(dom.win.YZDev.D.still)) {
      fails.push('40-dev: update(NaN) poisoned tx/dist/still');
    }
    // validate(null) & addPoint(NaN, NaN)
    try { dom.win.YZDev.validate(null, true); dom.win.YZDev.validate([null, { x: NaN, z: 0 }], true); }
    catch (e) { fails.push('40-dev: validate(null/[null]) threw ' + e.message); }
    if (dom.win.YZDev.addPoint(NaN, NaN)) fails.push('40-dev: addPoint(NaN,NaN) accepted NaN point');
    const devSrc = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
    if (/while\s*\(\s*d\s*>\s*Math\.PI\s*\)/.test(devSrc)) fails.push('40-dev: O(N) while-loop in angD');
    reg.dispose(w);
  } catch (e) { fails.push('40-dev harness: ' + e.message); }

  // 2) 67-globe.js
  try {
    const dom = makeMiniDom({ innerWidth: 400, innerHeight: 0 });
    const THREE = makeFakeThree();
    THREE.WebGLRenderer = class { setPixelRatio() {} setSize() {} render() {} dispose() {} forceContextLoss() {} get info() { return { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } }; } };
    let reg = null;
    dom.win.THREE = THREE;
    dom.win.YZW = { register: r => { reg = r; }, notice() {}, setMode() {}, readInput: () => ({}), bus: { on: () => () => {} } };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8'), dom.win, { filename: '67-globe.js' });
    const cv = dom.doc.createElement('canvas');
    const w = { renderer: { domElement: cv, getPixelRatio: () => 1 }, clock: { date: new Date('invalid') }, sun: { elevation: 10 }, quality: { tier: 'low' }, stats: {}, player: { pos: { x: 0, y: 0, z: 0 } }, coords: {}, data: { H: () => 0 } };
    try { reg.init(null); } catch (e) { fails.push('67-globe: init(null) threw ' + e.message); }
    try { reg.dispose(null); } catch (e) { fails.push('67-globe: dispose(null) threw ' + e.message); }
    reg.init(w);
    const l1 = dom.listenerCount(), c1 = dom.body.children.length;
    reg.init(w); // double-init!
    if (dom.listenerCount() > l1 || dom.body.children.length > c1) {
      fails.push(`67-globe: double-init leaked DOM/listeners (listeners ${l1}->${dom.listenerCount()}, body ${c1}->${dom.body.children.length})`);
    }
    try { dom.win.YZGlobe.landAt(null); } catch (e) { fails.push('67-globe: landAt(null) threw ' + e.message); }
    const gSrc = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
    if (/\(\([^)]*\+\s*540\)\s*%\s*360\)\s*-\s*180/.test(gSrc)) fails.push('67-globe: negative modulo bug in longitude wrap');
    if (/innerWidth\s*\/\s*innerHeight\b/.test(gSrc)) fails.push('67-globe: homeKm() divides by raw innerHeight (0 -> Infinity)');
    reg.dispose(w);
  } catch (e) { fails.push('67-globe harness: ' + e.message); }

  // 3) 69-compare.js
  try {
    const dom = makeMiniDom();
    const THREE = makeFakeThree();
    let reg = null;
    dom.win.THREE = THREE;
    dom.win.YZW = { register: r => { reg = r; }, notice() {}, setMode() {}, mode: () => 'walk' };
    dom.win.ComparePose = { DEFAULT_FOV_LONG: 68, EYE_M: 1.65, compassState: () => ({}), headingFromGameYaw: () => 0, norm360: x => x, panes: () => ({}) };
    dom.win.CompareCov = { autoReason: () => null };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '69-compare.js'), 'utf8'), dom.win, { filename: '69-compare.js' });
    const w = { stats: {}, camera: new THREE.PerspectiveCamera(), renderer: { domElement: dom.doc.createElement('canvas'), setSize() {} }, G27: { S: { cam: {} } } };
    const api = { on() {}, store: { get: (k, d) => d, set() {} } };
    try { reg.init(null, null); } catch (e) { fails.push('69-compare: init(null) threw ' + e.message); }
    try { reg.dispose(null); } catch (e) { fails.push('69-compare: dispose(null) threw ' + e.message); }
    reg.init(w, api);
    const h1 = dom.head.children.length;
    reg.init(w, api);
    if (dom.head.children.length > h1) fails.push(`69-compare: double-init leaked <style> (${h1}->${dom.head.children.length})`);
    reg.dispose(w);
  } catch (e) { fails.push('69-compare harness: ' + e.message); }

  // 4) 41-far.js
  try {
    const dom = makeMiniDom();
    const THREE = makeFakeThree();
    let reg = null;
    dom.win.THREE = THREE;
    dom.win.YZW = { register: r => { reg = r; } };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '41-far.js'), 'utf8'), dom.win, { filename: '41-far.js' });
    try { reg.init(null, null); } catch (e) { fails.push('41-far: init(null) threw ' + e.message); }
    try { reg.update(NaN, null); } catch (e) { fails.push('41-far: update(NaN, null) threw ' + e.message); }
    const w = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), player: { mode: 'walk' }, data: { W: { tiles: new Map(), OX: 0, OY: 0, radius: 1000, root: { visible: true } } } };
    const api = { group: () => new THREE.Group(), on() {} };
    reg.init(w, api);
    // Simulate loaded cap/globe then double-init
    const fakeCapGeo = new THREE.BufferGeometry();
    dom.win.YZFar.cap = { geometry: fakeCapGeo, material: new THREE.MeshBasicMaterial() };
    reg.init(w, api);
    if (!fakeCapGeo.disposed) fails.push('41-far: double-init leaked previous cap geometry');
    reg.dispose(w);
  } catch (e) { fails.push('41-far harness: ' + e.message); }

  return { fails };
}

// ---------- LIVE BROWSER PROBE ----------
async function testLiveBrowser() {
  const { server, port } = await startStaticServer(TWIN);
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const res = { faults: -1, bldProtoOk: false, liveStreetProtoOk: false, devSetNanOk: false, chessLevelOk: false, errs: [] };
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => res.errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        res.errs.push('console: ' + m.text().slice(0, 180));
      }
    });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });

    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => window.ESHBuildings && ESHBuildings.typology && window.YZDev, null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(600);

    const probe = await page.evaluate(() => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1, bldProtoOk: false, liveStreetProtoOk: false, devSetNanOk: false, chessLevelOk: false, notes: [] };
      try {
        const TY = window.ESHBuildings && window.ESHBuildings.typology;
        if (TY) {
          const fl = TY.facadeFlags('toString', 1);
          const ly = TY.facadeLayout(10, 3, 'toString', null);
          const cl = TY.classify({ typ: 123, area: NaN, floors: NaN });
          out.bldProtoOk = !!(fl && ly && Number.isFinite(ly.bays) && Number.isFinite(ly.windows) && cl && Number.isFinite(cl.code));
          if (!out.bldProtoOk) out.notes.push('TY.facadeLayout("toString")=' + JSON.stringify(ly));
        } else out.notes.push('no ESHBuildings.typology');
      } catch (e) { out.notes.push('bldProto err: ' + e.message); }

      try {
        const bh = window.YZW && YZW.world && YZW.world.providers && YZW.world.providers.buildingHints;
        if (typeof bh === 'function') {
          const r = bh('toString', null, null);
          out.liveStreetProtoOk = (r == null);
          if (!out.liveStreetProtoOk) out.notes.push('buildingHints("toString")=' + JSON.stringify(r));
        } else out.liveStreetProtoOk = true;
      } catch (e) { out.notes.push('liveStreet err: ' + e.message); }

      try {
        if (window.YZDev && typeof YZDev.set === 'function') {
          const prev = YZDev.get();
          YZDev.set(null);
          YZDev.set({ dist: NaN, tilt: NaN, yaw: NaN });
          const after = YZDev.get();
          out.devSetNanOk = Number.isFinite(after.dist) && Number.isFinite(after.tilt) && Number.isFinite(after.yaw);
          if (!out.devSetNanOk) out.notes.push('YZDev.get after NaN=' + JSON.stringify(after));
          YZDev.set({ dist: prev.dist, tilt: prev.tilt, yaw: prev.yaw });
        }
      } catch (e) { out.notes.push('devSet err: ' + e.message); }

      try {
        if (window.ESH27Chess && window.ESH27Chess.UI) {
          const c = window.ESH27Chess.UI.create({});
          c.newGame(99, 1);
          const lvOk = Number.isInteger(c.state.level) && c.state.level >= 0 && c.state.level < window.ESH27Chess.LEVELS.length;
          c.destroy();
          out.chessLevelOk = lvOk;
          if (!lvOk) out.notes.push('chess level=' + c.state.level);
        } else {
          out.chessLevelOk = true; // lazy-loaded when sitting at chess table
        }
      } catch (e) { out.notes.push('chess err: ' + e.message); }
      return out;
    });
    Object.assign(res, probe);

    if (tag === 'after') {
      await page.screenshot({ path: path.join(SHOTS, `dh47_world_after.jpg`), type: 'jpeg', quality: 65 });
    }
  } finally {
    await browser.close();
    server.close();
  }
  return res;
}

(async () => {
  const f223 = await testF223();
  const f224 = await testF224();
  const f225 = await testF225();
  const f226 = await testF226();
  const live = await testLiveBrowser();

  const findings = [];
  if (f223.fails.length) findings.push({ id: 'F223', count: f223.fails.length, fails: f223.fails });
  if (f224.fails.length) findings.push({ id: 'F224', count: f224.fails.length, fails: f224.fails });
  if (f225.fails.length) findings.push({ id: 'F225', count: f225.fails.length, fails: f225.fails });
  if (f226.fails.length) findings.push({ id: 'F226', count: f226.fails.length, fails: f226.fails });
  if (live.faults !== 0 || !live.bldProtoOk || !live.liveStreetProtoOk || !live.devSetNanOk || !live.chessLevelOk || live.errs.length) {
    findings.push({ id: 'LIVE', live });
  }

  const report = { tag, f223, f224, f225, f226, live, findings };
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R47_RESULTS.json'), JSON.stringify(report, null, 2));
  console.log(`=== DEEP HUNT R47 (${tag}) ===`);
  console.log(`FINDINGS: ${findings.length}`);
  console.log(JSON.stringify(report, null, 2));
  process.exit(tag === 'after' && findings.length ? 1 : 0);
})();
