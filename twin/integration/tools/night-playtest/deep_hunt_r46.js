// Deep interactive bug hunt Round 46 (lane l029 — Continuous Base Packet 029)
// Targets 4 live world adapter clusters not yet deeply hardened in r1-r45:
// 1. F219 (35-camera.js, 58-npc.js, 70-present.js, 81-lido-railing-itm-fix.js):
//    - 35-camera.js: update(NaN) poisons C.blend & cam.position to NaN, YZCam.view=NaN|99|-1 breaks cycle/view,
//      double-init leaks keydown listener, init/update/dispose(null) & missing target/data crash;
//    - 58-npc.js: async init -> dispose race leaks zombie NPC/listeners & window.G27NPC, double-init leaks
//      pointerdown/pointerup/keydown, update(NaN) passes NaN to npc.update, init/update/dispose(null) crash;
//    - 70-present.js: raw hash interpolation in ovl.innerHTML (DOM/XSS injection), init/enter/update(null) crash;
//    - 81-lido-railing-itm-fix.js: init(42) WeakMap primitive key TypeError, patchLidoRailingAndGovernor primitive prop crash.
// 2. F220 (80-spacex-a27-world-orchestrator.js, 60-missions-and-avatar-style.js, 66-wanted.js):
//    - 80-spacex-a27-world-orchestrator.js: double-init DOM/GPU/keydown leak, setScenario('toString') / XSS in
//      refreshHudDom, computeLiveSnapshot(NaN), dispose missing uavLayer/gfoldLayer/simSec reset;
//    - 60-missions-and-avatar-style.js: LIVE prototype lookup crash buildProceduralStyleAvatar(THREE, 'toString') &
//      setCharacterStyle('toString'), evaluateMissionStep NaN distance, estimateHeightFromReference Infinity/NaN,
//      double-init GPU leak, update(NaN) poisons clockSec, dispose() without world arg leaves group in scene,
//      buildProceduralStyleAvatar(null) crash;
//    - 66-wanted.js: LIVE RangeError in core.stars(-1 | 6 | NaN), core.levelOf(NaN) -> NaN, core.add/tick(null) crash,
//      double-init DOM leak, update(dt, null) / null car crash.
// 3. F221 (01-version-hud.js, 60-account.js):
//    - 01-version-hud.js: LIVE evaluateTelemetryHealth(null) crash & NaN/Infinity metrics/null budgets,
//      double-init DOM/keydown leak, unescaped warnings/quotes in renderPanelHtml, renderPanelHtml(null) crash;
//    - 60-account.js: double-init DOM/interval/keydown leak, gotMe(null)/malformed profiles crash, prototype key
//      injection via act('set', {k:'__proto__'}), missing DOM input checks, async stale callback after dispose.
// 4. F222 (64-map.js):
//    - LIVE negative modulo bug tileURL(15, -1, -1) -> undefined.basemaps.cartocdn.com, lat2y(90) Infinity singularity,
//      zoomAt(NaN)/pan(NaN,NaN)/update(NaN) permanent NaN poisoning, choose(null|{lat:NaN}) crash/NaN,
//      double-init DOM & 5-listener leak, draw() null ctx2d / missing W.G27 crash, open/close before init or after dispose,
//      dangling eye setTimeout after dispose.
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
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const tag = process.argv.includes('--after') ? 'after' : 'before';

function makeMiniDom() {
  const byId = new Map();
  const winListeners = new Map();
  const docListeners = new Map();
  const timers = new Map();
  let nextTimer = 1;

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
      width: 320,
      height: 128,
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
      },
      setAttribute(k, v) { this._attrs.set(k, String(v)); if (k === 'id') this.id = String(v); },
      getAttribute(k) { return this._attrs.get(k) || null; },
      appendChild(c) {
        if (!c) return c;
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentNode = this;
        this.children.push(c);
        if (c.id) byId.set(c.id, c);
        return c;
      },
      insertBefore(c, ref) { return this.appendChild(c); },
      removeChild(c) {
        const i = this.children.indexOf(c);
        if (i >= 0) this.children.splice(i, 1);
        if (c) { c.parentNode = null; if (c.id && byId.get(c.id) === c) byId.delete(c.id); }
        return c;
      },
      remove() { if (this.parentNode) this.parentNode.removeChild(this); else if (this.id && byId.get(this.id) === this) byId.delete(this.id); },
      get isConnected() { return !!this.parentNode; },
      addEventListener(ev, fn) { if (!this._listeners.has(ev)) this._listeners.set(ev, new Set()); this._listeners.get(ev).add(fn); },
      removeEventListener(ev, fn) { if (this._listeners.has(ev)) this._listeners.get(ev).delete(fn); },
      getContext() {
        return {
          setTransform() {}, fillRect() {}, drawImage() {}, save() {}, restore() {},
          translate() {}, rotate() {}, beginPath() {}, arc() {}, moveTo() {}, lineTo() {},
          closePath() {}, fill() {}, stroke() {}, fillText() {}, clearRect() {},
        };
      },
      querySelector(sel) {
        if (sel.startsWith('#')) {
          const want = sel.slice(1);
          if (byId.has(want)) return byId.get(want);
          // also search children
          const find = n => { for (const ch of n.children) { if (ch.id === want) return ch; const r = find(ch); if (r) return r; } return null; };
          return find(this);
        }
        if (sel.startsWith('.')) {
          const cls = sel.slice(1);
          const find = n => { for (const ch of n.children) { if (ch.className.split(/\s+/).includes(cls) || ch.classList.contains(cls)) return ch; const r = find(ch); if (r) return r; } return null; };
          return find(this);
        }
        const tagU = sel.toUpperCase();
        const find = n => { for (const ch of n.children) { if (ch.tagName === tagU) return ch; const r = find(ch); if (r) return r; } return null; };
        return find(this);
      },
      querySelectorAll() { return []; },
      closest() { return null; },
      setPointerCapture() {},
    };
    Object.defineProperty(el, 'innerHTML', {
      get() { return el._innerHTML; },
      set(v) {
        el._innerHTML = String(v);
        // parse simple child tags with id/class so querySelector works
        el.children = [];
        const re = /<(canvas|div|button|iframe|a|input|span)\b([^>]*)>/gi;
        let m;
        while ((m = re.exec(el._innerHTML))) {
          const ch = makeEl(m[1]);
          const attrs = m[2];
          const idM = /id="([^"]+)"/.exec(attrs);
          if (idM) { ch.id = idM[1]; byId.set(ch.id, ch); }
          const clsM = /class="([^"]+)"/.exec(attrs);
          if (clsM) { ch.className = clsM[1]; clsM[1].split(/\s+/).forEach(c => c && ch.classList.add(c)); }
          ch.parentNode = el;
          el.children.push(ch);
        }
      }
    });
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const top = makeEl('div'); top.id = 'top'; body.appendChild(top);
  const mm = makeEl('div'); mm.id = 'mm'; body.appendChild(mm);

  const document = {
    head,
    body,
    hidden: false,
    createElement: makeEl,
    getElementById(id) { return byId.get(id) || null; },
    querySelectorAll() { return []; },
    addEventListener(ev, fn) { if (!docListeners.has(ev)) docListeners.set(ev, new Set()); docListeners.get(ev).add(fn); },
    removeEventListener(ev, fn) { if (docListeners.has(ev)) docListeners.get(ev).delete(fn); },
  };
  const addEventListener = (ev, fn) => { if (!winListeners.has(ev)) winListeners.set(ev, new Set()); winListeners.get(ev).add(fn); };
  const removeEventListener = (ev, fn) => { if (winListeners.has(ev)) winListeners.get(ev).delete(fn); };
  const setIntervalFn = (fn, ms) => { const id = nextTimer++; timers.set(id, { type: 'iv', fn, ms }); return id; };
  const clearIntervalFn = id => { timers.delete(id); };
  const setTimeoutFn = (fn, ms) => { const id = nextTimer++; timers.set(id, { type: 'to', fn, ms }); return id; };
  const clearTimeoutFn = id => { timers.delete(id); };

  const storage = new Map();
  const localStorage = {
    getItem: k => storage.has(k) ? storage.get(k) : null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k),
  };

  return {
    document, head, body, byId, winListeners, docListeners, timers, localStorage,
    addEventListener, removeEventListener, setInterval: setIntervalFn, clearInterval: clearIntervalFn,
    setTimeout: setTimeoutFn, clearTimeout: clearTimeoutFn,
    getComputedStyle: () => ({ display: 'none' }),
  };
}

function makeFakeThree() {
  const stats = { geos: 0, mats: 0, geoDisposed: 0, matDisposed: 0 };
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new Vec3(this.x, this.y, this.z); }
    lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
  }
  class Geo {
    constructor() { stats.geos++; this.attributes = { position: { count: 24 } }; this.index = null; }
    translate() { return this; }
    clone() { return new Geo(); }
    dispose() { stats.geoDisposed++; }
  }
  class Mat {
    constructor(o = {}) { stats.mats++; Object.assign(this, o); }
    dispose() { stats.matDisposed++; }
  }
  class Obj3D {
    constructor() { this.children = []; this.position = new Vec3(); this.rotation = { x: 0, y: 0, z: 0 }; this.matrix = {}; this.userData = {}; this.name = ''; this.visible = true; this.parent = null; }
    add(...os) { os.forEach(o => { if (!o) return; o.parent = this; this.children.push(o); }); return this; }
    remove(o) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } }
    updateMatrix() {}
    traverse(fn) { fn(this); this.children.forEach(c => c.traverse(fn)); }
    getObjectByName(n) { if (this.name === n) return this; for (const c of this.children) { const r = c.getObjectByName(n); if (r) return r; } return null; }
  }
  class Mesh extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }
  class InstancedMesh extends Mesh {
    constructor(g, m, c) { super(g, m); this.isInstancedMesh = true; this.count = c; this.instanceMatrix = { needsUpdate: false }; }
    setMatrixAt() {}
  }
  return {
    stats,
    THREE: {
      Vector3: Vec3, Object3D: Obj3D, Group: Obj3D, Mesh, InstancedMesh,
      CylinderGeometry: Geo, BoxGeometry: Geo, SphereGeometry: Geo,
      MeshStandardMaterial: Mat,
    }
  };
}

// =========================================================================
// F219: 35-camera.js, 58-npc.js, 70-present.js, 81-lido-railing-itm-fix.js
// =========================================================================
async function testF219() {
  const fails = [];

  // 1) 35-camera.js
  {
    const dom = makeMiniDom();
    const { THREE } = makeFakeThree();
    let reg = null;
    const sandbox = {
      ...dom, THREE, innerWidth: 412, innerHeight: 915, console, Math, Number, String, Array, Object,
      YZW: { register: s => { reg = s; }, notice() {}, intro: { on: false }, paused: false },
    };
    sandbox.window = sandbox; sandbox.globalThis = sandbox;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '35-camera.js'), 'utf8'), sandbox);

    const api = { on() {} };
    const cam = { position: new THREE.Vector3(0, 2, 0), fov: 72, near: 0.3, lookAt() {}, updateProjectionMatrix() {} };
    const playerMesh = new THREE.Object3D(); playerMesh.name = 'player';
    const scene = new THREE.Group(); scene.add(playerMesh);
    const world = {
      G27: { S: { started: true, inside: false, t: 1, speed: 2, p: { x: 1, y: 0, z: 2 }, cam: { yaw: 0, pitch: 0.3, dist: 5 }, car: { x: 0, y: 0, z: 0, h: 0 }, heli: { x: 0, y: 0, z: 0, h: 0 } }, drone: { position: new THREE.Vector3() } },
      player: { mode: 'walk' }, camera: cam, scene,
      data: { buildingAt: () => null, H: () => 0 },
    };

    // Double-init listener leak
    try {
      reg.init(world, api);
      reg.init(world, api);
      const kdCount = (dom.winListeners.get('keydown') || new Set()).size;
      if (kdCount !== 1) fails.push('35-camera:double-init keydown listener leak count=' + kdCount);
    } catch (e) { fails.push('35-camera:double-init threw: ' + e.message); }

    // update(NaN) poisons cam.position
    try {
      sandbox.YZCam.view = 0;
      reg.update(0.016, world);
      reg.update(NaN, world);
      if (!Number.isFinite(cam.position.x) || !Number.isFinite(cam.position.y) || !Number.isFinite(cam.position.z)) {
        fails.push('35-camera:update(NaN) poisoned cam.position=' + JSON.stringify(cam.position));
      }
      reg.update(-5, world);
      if (!Number.isFinite(cam.position.x)) fails.push('35-camera:update(-5) poisoned cam.position');
    } catch (e) { fails.push('35-camera:update(NaN) threw: ' + e.message); }

    // YZCam.view = NaN / 99 / -1
    try {
      sandbox.YZCam.view = NaN;
      if (!Number.isInteger(sandbox.YZCam.view) || sandbox.YZCam.view < 0 || sandbox.YZCam.view > 2) {
        fails.push('35-camera:YZCam.view accepted NaN -> ' + sandbox.YZCam.view);
      }
      sandbox.YZCam.view = 99;
      if (sandbox.YZCam.view < 0 || sandbox.YZCam.view > 2) {
        fails.push('35-camera:YZCam.view accepted out-of-range -> ' + sandbox.YZCam.view);
      }
    } catch (e) { fails.push('35-camera:YZCam.view setter threw: ' + e.message); }

    // Null guards
    try {
      reg.init(null, null);
      reg.update(0.016, null);
      reg.dispose(null);
    } catch (e) { fails.push('35-camera:null guard crash: ' + e.message); }
  }

  // 2) 58-npc.js
  {
    const dom = makeMiniDom();
    let reg = null;
    let resolveNpc = null;
    let disposedCount = 0;
    let lastUpdateDt = null;
    const makeNpc = () => ({
      spawnAround() {}, warmup() {}, density: () => 1, talking: false,
      ui: { close() {} }, tap: () => false,
      update(dt) { lastUpdateDt = dt; },
      dispose() { disposedCount++; },
    });
    const sandbox = {
      ...dom, console, Math, Number, String, Array, Object, Promise,
      YZW: { register: s => { reg = s; } },
      NPC: { create: () => new Promise(r => { resolveNpc = () => r(makeNpc()); }) },
    };
    sandbox.window = sandbox; sandbox.globalThis = sandbox;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '58-npc.js'), 'utf8'), sandbox);

    const cv = dom.document.createElement('canvas');
    const world = {
      G27: { S: { car: { h: 0, v: 0 } } },
      player: { pos: { x: 0, y: 0, z: 0 }, mode: 'walk', speed: 0, inside: false },
      camera: {}, renderer: { domElement: cv }, data: { W: {} },
      clock: { date: new Date() }, weather: { rain: 0 }, providers: {},
    };
    const api = { group: () => ({}), on() {} };

    // Async init -> dispose race
    try {
      const p = reg.init(world, api);
      reg.dispose(world);
      resolveNpc();
      await p;
      const kdCount = (dom.winListeners.get('keydown') || new Set()).size;
      if (sandbox.window.G27NPC || kdCount > 0 || disposedCount < 1) {
        fails.push(`58-npc:async init->dispose race leaked zombie (G27NPC=${!!sandbox.window.G27NPC}, kd=${kdCount}, disposed=${disposedCount})`);
      }
    } catch (e) { fails.push('58-npc:async race threw: ' + e.message); }

    // Normal init + update(NaN) + null dispose
    try {
      sandbox.NPC.create = async () => makeNpc();
      await reg.init(world, api);
      await reg.init(world, api);
      const kdCount = (dom.winListeners.get('keydown') || new Set()).size;
      if (kdCount !== 1) fails.push('58-npc:double-init keydown leak count=' + kdCount);
      reg.update(NaN, world);
      if (!Number.isFinite(lastUpdateDt) || lastUpdateDt < 0) {
        fails.push('58-npc:update(NaN) passed non-finite dt=' + lastUpdateDt);
      }
      reg.update(0.016, null);
      reg.dispose(null);
    } catch (e) { fails.push('58-npc:null/NaN guard threw: ' + e.message); }
  }

  // 3) 70-present.js
  {
    const dom = makeMiniDom();
    let reg = null;
    const sandbox = {
      ...dom, console, Math, Number, String, Array, Object, Date, Intl,
      YZW: { register: s => { reg = s; }, setMode() {}, closeSheet() {}, world: {} },
      PGEO: {
        itmToWgs84: () => ({ lat: 31.8, lon: 34.65 }),
        wgs84ToItm: () => ({ E: 166263, N: 634919 }),
        encodeScenario: () => '"><img id="xssProbe" onerror="1">',
      },
    };
    sandbox.window = sandbox; sandbox.globalThis = sandbox;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '70-present.js'), 'utf8'), sandbox);

    try {
      reg.init(null);
      reg.modes[0].enter({ player: { selected: { id: 'b1' }, pos: { x: 0, y: 0, z: 0 } }, clock: { date: new Date() }, data: { buildingAt: () => null } }, 'walk', null);
      const ovl = dom.document.getElementById('yzOverlay');
      if (ovl && /<img\b/i.test(ovl.innerHTML)) {
        fails.push('70-present:raw hash interpolated into ovl.innerHTML (DOM/XSS injection)');
      }
      reg.modes[0].enter(null, 'walk', null);
      reg.modes[0].update(0.016, null);
      reg.dispose(null);
    } catch (e) { fails.push('70-present:edge-case threw: ' + e.message); }
  }

  // 4) 81-lido-railing-itm-fix.js
  {
    const mod = require(path.join(WORLD, 'adapters', '81-lido-railing-itm-fix.js'));
    try {
      mod.ADAPTER_SPEC.init(42);
      mod.ADAPTER_SPEC.dispose(42);
    } catch (e) { fails.push('81-lido:primitive world WeakMap crash: ' + e.message); }
    try {
      mod.patchLidoRailingAndGovernor({ lidoRailing: true, seaLodGovernor: 7 });
    } catch (e) { fails.push('81-lido:primitive sub-prop strict crash: ' + e.message); }
  }

  return { fails };
}

// =========================================================================
// F220: 80-spacex-a27-world-orchestrator.js, 60-missions-and-avatar-style.js, 66-wanted.js
// =========================================================================
function testF220() {
  const fails = [];

  // 1) 80-spacex-a27-world-orchestrator.js
  {
    const dom = makeMiniDom();
    const { THREE } = makeFakeThree();
    let reg = null;
    let leoDisposed = 0;
    const sandbox = {
      ...dom, THREE, console, Math, Number, String, Array, Object, Boolean,
      YZW: { register: s => { reg = s; } },
      TwinStarlinkLeoShell: {
        createConstellationEngine: () => ({}),
        createThreeLeoLayer: () => ({ group: new THREE.Group(), update() {}, dispose() { leoDisposed++; } }),
      },
    };
    sandbox.window = sandbox; sandbox.globalThis = sandbox;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8'), sandbox);

    const world = { scene: new THREE.Group() };
    try {
      reg.init(world, { on() {} });
      reg.init(world, { on() {} });
      const kdCount = (dom.winListeners.get('keydown') || new Set()).size;
      const pills = dom.body.children.filter(c => c.id === 'yzw-spacex-a27-pill').length;
      if (kdCount !== 1 || pills !== 1 || leoDisposed < 1) {
        fails.push(`80-spacex:double-init leak (kd=${kdCount}, pills=${pills}, leoDisposed=${leoDisposed})`);
      }
      const snap = sandbox.TwinSpacexA27Orchestrator.setScenario('toString');
      if (snap.scenario === 'toString') {
        fails.push('80-spacex:setScenario accepted invalid/prototype scenarioKey=toString');
      }
      const snapNaN = sandbox.TwinSpacexA27Orchestrator.computeLiveSnapshot(NaN);
      if (!snapNaN || !Number.isFinite(snapNaN.meshLambda2)) {
        fails.push('80-spacex:computeLiveSnapshot(NaN) failed');
      }
      reg.dispose(world);
    } catch (e) { fails.push('80-spacex:edge-case threw: ' + e.message); }
  }

  // 2) 60-missions-and-avatar-style.js
  {
    const { THREE, stats } = makeFakeThree();
    const mPath = path.join(WORLD, 'adapters', '60-missions-and-avatar-style.js');
    delete require.cache[require.resolve(mPath)];
    const mod = require(mPath);

    try {
      const av = mod.buildProceduralStyleAvatar(THREE, 'toString', true);
      if (!av || !av.userData || av.userData.style !== 'realistic') {
        fails.push('60-missions:buildProceduralStyleAvatar("toString") did not fallback to realistic');
      }
    } catch (e) { fails.push('60-missions:buildProceduralStyleAvatar("toString") prototype crash: ' + e.message); }

    try {
      const avNull = mod.buildProceduralStyleAvatar(null, 'realistic', true);
      if (avNull !== null) fails.push('60-missions:buildProceduralStyleAvatar(null) should return null');
    } catch (e) { fails.push('60-missions:buildProceduralStyleAvatar(null) crashed: ' + e.message); }

    try {
      const ev = mod.evaluateMissionStep('M01', { e: NaN, n: NaN, gates: { anchor_registered: true } });
      if (ev.ok || !Number.isFinite(ev.distanceToTargetM)) {
        fails.push('60-missions:evaluateMissionStep(NaN) returned non-finite distance=' + ev.distanceToTargetM);
      }
    } catch (e) { fails.push('60-missions:evaluateMissionStep(NaN) threw: ' + e.message); }

    try {
      const h1 = mod.estimateHeightFromReference({ refHeightM: Infinity, objectPixelsRectified: 100, refPixelsRectified: 50 });
      const h2 = mod.estimateHeightFromReference({ refHeightM: 2, objectPixelsRectified: 100, refPixelsRectified: 50, refSigmaM: NaN });
      if (h1.valid || h2.valid) {
        fails.push(`60-missions:estimateHeightFromReference accepted Infinity/NaN (h1=${JSON.stringify(h1)}, h2=${JSON.stringify(h2)})`);
      }
    } catch (e) { fails.push('60-missions:estimateHeightFromReference threw: ' + e.message); }

    // Double-init GPU leak + update(NaN) + dispose without world arg
    try {
      const scene = new THREE.Group();
      const world = { THREE, scene, data: { H: () => 5, tiles: new Map() } };
      mod.ADAPTER_SPEC.init(world);
      const geoBefore = stats.geoDisposed;
      mod.ADAPTER_SPEC.init(world);
      if (scene.children.length !== 1 || stats.geoDisposed <= geoBefore) {
        fails.push(`60-missions:double-init GPU/scene leak (sceneChildren=${scene.children.length}, geoDisposedDelta=${stats.geoDisposed - geoBefore})`);
      }
      mod.ADAPTER_SPEC.update(NaN, world);
      const av = scene.children[0].children.find(c => c.userData && c.userData.limbs);
      if (av && !Number.isFinite(av.userData.limbs.leftArm.rotation.x)) {
        fails.push('60-missions:update(NaN) poisoned limb rotation to NaN');
      }
      mod.ADAPTER_SPEC.dispose();
      if (scene.children.length !== 0) {
        fails.push('60-missions:dispose() without world arg left group in scene');
      }
    } catch (e) { fails.push('60-missions:lifecycle threw: ' + e.message); }
  }

  // 3) 66-wanted.js
  {
    const dom = makeMiniDom();
    let reg = null;
    const sandbox = {
      ...dom, console, Math, Number, String, Array, Object, WeakMap,
      location: { search: '' },
      YZW: { register: s => { reg = s; }, notice() {}, bus: { emit() {} } },
    };
    sandbox.window = sandbox; sandbox.globalThis = sandbox;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '66-wanted.js'), 'utf8'), sandbox);
    const core = sandbox.YZWanted.core;

    try {
      const s1 = core.stars(-1), s2 = core.stars(99), s3 = core.stars(NaN);
      if (s1.length !== 5 || s2.length !== 5 || s3.length !== 5) {
        fails.push(`66-wanted:core.stars bad outputs (${s1},${s2},${s3})`);
      }
    } catch (e) { fails.push('66-wanted:core.stars(-1|99|NaN) RangeError: ' + e.message); }

    try {
      if (core.levelOf(NaN) !== 0 || core.levelOf(-50) !== 0) {
        fails.push('66-wanted:core.levelOf(NaN)=' + core.levelOf(NaN));
      }
      core.add(null, 50, 'x');
      core.tick(null, 1, false);
      const w = core.create();
      core.tick(w, Infinity, false);
      if (!Number.isFinite(w.t)) fails.push('66-wanted:core.tick(Infinity) poisoned w.t');
    } catch (e) { fails.push('66-wanted:core null/NaN crash: ' + e.message); }

    try {
      reg.init({}, { on() {} });
      reg.init({}, { on() {} });
      const count = dom.body.children.filter(c => c.id === 'yzWanted').length;
      if (count !== 1) fails.push('66-wanted:double-init DOM leak count=' + count);
      sandbox.YZTraffic = { cars: [null, { crash: 10 }] };
      reg.update(0.016, null);
      reg.update(0.016, { player: { mode: 'walk' } });
      reg.dispose();
    } catch (e) { fails.push('66-wanted:lifecycle/null crash: ' + e.message); }
  }

  return { fails };
}

// =========================================================================
// F221: 01-version-hud.js, 60-account.js
// =========================================================================
function testF221() {
  const fails = [];

  // 1) 01-version-hud.js
  {
    const vPath = path.join(WORLD, 'adapters', '01-version-hud.js');
    delete require.cache[require.resolve(vPath)];
    const mod = require(vPath);

    try {
      const h0 = mod.evaluateTelemetryHealth(null, null);
      const h1 = mod.evaluateTelemetryHealth({ triangles: NaN, drawCalls: Infinity, fps: NaN }, {});
      if (!h0 || h0.status !== 'green' || !h1 || !Array.isArray(h1.warnings)) {
        fails.push('01-version-hud:evaluateTelemetryHealth(null|NaN) bad result');
      }
    } catch (e) { fails.push('01-version-hud:evaluateTelemetryHealth(null) crash: ' + e.message); }

    const dom = makeMiniDom();
    let reg = null;
    const sandbox = {
      ...dom, console, Math, Number, String, Array, Object,
      YZW: { register: s => { reg = s; } },
      YZW_VERSION: { semver: '0.6.0', highlights: 'not-an-array', budgets: { scene_max_triangles: 10, scene_max_draw_calls: 1 } },
    };
    sandbox.window = sandbox; sandbox.globalThis = sandbox;
    vm.runInNewContext(fs.readFileSync(vPath, 'utf8'), sandbox);
    try {
      reg.init({}, { on() {} });
      reg.init({}, { on() {} });
      const badges = dom.body.children.filter(c => c.id === 'yzw-version-badge').length;
      const kd = (dom.winListeners.get('keydown') || new Set()).size;
      if (badges !== 1 || kd !== 1) fails.push(`01-version-hud:double-init leak (badges=${badges}, kd=${kd})`);
      // click badge to render panel with non-array highlights
      const badge = dom.document.getElementById('yzw-version-badge');
      const clickFns = badge && badge._listeners.get('click');
      if (clickFns) clickFns.forEach(fn => fn());
      reg.dispose();
    } catch (e) { fails.push('01-version-hud:init/render crash: ' + e.message); }
  }

  // 2) 60-account.js
  {
    const dom = makeMiniDom();
    let reg = null;
    const sandbox = {
      ...dom, console, Math, Number, String, Array, Object, Date, JSON, URLSearchParams, Uint8Array, Promise,
      location: { search: '', hostname: '127.0.0.1' },
      crypto: { getRandomValues: a => a.fill(7) },
      fetch: () => Promise.reject(new Error('offline')),
      YZW: { register: s => { reg = s; } },
    };
    sandbox.window = sandbox; sandbox.globalThis = sandbox;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '60-account.js'), 'utf8'), sandbox);

    try {
      reg.init({}, { on() {} });
      reg.init({}, { on() {} });
      const panels = dom.body.children.filter(c => c.id === 'yzAcctP').length;
      const kd = (dom.winListeners.get('keydown') || new Set()).size;
      const ivs = [...dom.timers.values()].filter(t => t.type === 'iv').length;
      if (panels !== 1 || kd !== 1 || ivs !== 1) {
        fails.push(`60-account:double-init leak (panels=${panels}, kd=${kd}, ivs=${ivs})`);
      }
      // Malformed A.me with null profiles should not crash on open/render
      sandbox.YZAcct.me = { user: null, profiles: null };
      const btn = dom.document.getElementById('yzAcct');
      if (btn && btn.onclick) btn.onclick();
      // Prototype key injection via input event
      const panel = dom.document.getElementById('yzAcctP');
      const inputFns = panel && panel._listeners.get('input');
      if (inputFns) {
        inputFns.forEach(fn => fn({ target: { dataset: { k: 'pollutedKey' }, value: 'evil' } }));
        inputFns.forEach(fn => fn({ target: { dataset: { k: 'height' }, value: 'not-a-number' } }));
      }
      if (sandbox.YZAcct.edit && Object.prototype.hasOwnProperty.call(sandbox.YZAcct.edit, 'pollutedKey')) {
        fails.push('60-account:arbitrary key injected into A.edit via data-k');
      }
      reg.dispose();
    } catch (e) { fails.push('60-account:edge-case threw: ' + e.message); }
  }

  return { fails };
}

// =========================================================================
// F222: 64-map.js
// =========================================================================
function testF222() {
  const fails = [];
  const dom = makeMiniDom();
  let reg = null;
  const imgSrcs = [];
  class FakeImage {
    set src(v) { this._src = v; imgSrcs.push(v); }
    get src() { return this._src; }
  }
  const sandbox = {
    ...dom, console, Math, Number, String, Array, Object, Map, Set, URLSearchParams,
    devicePixelRatio: 1,
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 1,
    Image: FakeImage,
    location: { search: '' },
    YZW: { register: s => { reg = s; }, notice() {}, mode: () => 'walk', setMode() {}, placeAt() {} },
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8'), sandbox);
  const M = sandbox.YZMap;

  // close() before init
  try { M.close(); } catch (e) { fails.push('64-map:close() before init crashed: ' + e.message); }

  const world = {
    coords: {
      toITM: (x, z) => ({ E: 166263 + x, N: 634919 - z }),
      itmToWgs84: () => ({ lat: 31.8, lon: 34.65 }),
      wgs84ToItm: () => ({ E: 166263, N: 634919 }),
      toScene: () => ({ x: 0, z: 0 }),
    },
    player: { pos: { x: 0, y: 0, z: 0 } },
    G27: null, // missing G27 should not crash draw()
  };

  // Double-init DOM & listener leak
  try {
    reg.init(world);
    reg.init(world);
    const maps = dom.body.children.filter(c => c.id === 'yzMap').length;
    const kd = (dom.winListeners.get('keydown') || new Set()).size;
    const rz = (dom.winListeners.get('resize') || new Set()).size;
    if (maps !== 1 || kd !== 1 || rz !== 1) {
      fails.push(`64-map:double-init leak (maps=${maps}, kd=${kd}, resize=${rz})`);
    }
  } catch (e) { fails.push('64-map:double-init threw: ' + e.message); }

  // Open + draw with negative tile coords & missing W.G27 & pole lat
  try {
    M.openMap();
    M.z = 2; M.lat = 89.99; M.lon = -179.9;
    // Trigger draw via zoomAt / loop or direct tick
    M.zoomAt(NaN, 100, 100);
    if (!Number.isFinite(M.z) || !Number.isFinite(M.lat) || !Number.isFinite(M.lon)) {
      fails.push(`64-map:zoomAt(NaN) poisoned state z=${M.z}, lat=${M.lat}, lon=${M.lon}`);
    }
    M.z = 2; M.lat = 85; M.lon = -179;
    // Check negative-modulo tileURL via tile load when draw runs on openMap at zoom 2 near lon -179
    // Force a draw by calling openMap with z=2, lat=0, lon=-180
    M.z = 2; M.lat = 0; M.lon = -180;
    // Also call choose(null) and choose({lat:NaN, lon:NaN})
    M.choose(null);
    M.choose({ lat: NaN, lon: NaN });
  } catch (e) { fails.push('64-map:zoomAt/choose/lat2y threw: ' + e.message); }

  // Check tileURL negative modulo directly in source + via negative x tile draw
  const mapSrc = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
  if (/'abcd'\[\(x \+ y\) % 4\]/.test(mapSrc)) {
    fails.push('64-map:tileURL uses unsafe (x + y) % 4 without non-negative wrap');
  }

  // update(NaN) poisons M.acc
  try {
    M.open = true; M.acc = 0; M.dirty = false;
    reg.update(NaN);
    reg.update(0.6);
    if (!M.dirty || !Number.isFinite(M.acc)) {
      fails.push(`64-map:update(NaN) permanently poisoned M.acc=${M.acc}, dirty=${M.dirty}`);
    }
  } catch (e) { fails.push('64-map:update(NaN) threw: ' + e.message); }

  try { reg.dispose(); M.close(); } catch (e) { fails.push('64-map:dispose/close threw: ' + e.message); }

  return { fails };
}

(async () => {
  const f219 = await testF219();
  const f220 = testF220();
  const f221 = testF221();
  const f222 = testF222();

  // Live browser verification on world/index.html
  const { server, port } = await startStaticServer(TWIN);
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  let live = {};
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
        errs.push('console: ' + m.text().slice(0, 180));
      }
    });
    await page.route('**/*', r => {
      const u = r.request().url();
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue();
      return r.abort('blockedbyclient');
    });

    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?auto&tier=medium&nat=0&nointro&t=10:30`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 30000 });
    await page.waitForTimeout(800);

    live = await page.evaluate(() => {
      const res = {
        faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1,
        camOk: false, missionsOk: false, wantedOk: false, spacexOk: false, mapOk: false,
      };
      // 35-camera live check
      if (window.YZCam) {
        try {
          const prev = window.YZCam.view;
          window.YZCam.view = NaN;
          const afterNaN = window.YZCam.view;
          window.YZCam.view = prev;
          res.camOk = Number.isInteger(afterNaN) && afterNaN >= 0 && afterNaN <= 2;
        } catch (e) { res.camErr = e.message; }
      }
      // 60-missions live check ('toString' prototype lookup)
      if (window.ESH27_MissionB) {
        try {
          const av = window.ESH27_MissionB.buildProceduralStyleAvatar('toString', true);
          const ev = window.ESH27_MissionB.evaluateMissionStep('M01', { e: NaN, n: NaN });
          const stOk = window.ESH27_MissionB.setCharacterStyle('toString') === false;
          res.missionsOk = !!(av && av.userData && av.userData.style === 'realistic' && Number.isFinite(ev.distanceToTargetM) && stOk);
        } catch (e) { res.missionsErr = e.message; }
      }
      // 66-wanted live check (stars(-1) RangeError + levelOf(NaN))
      if (window.YZWanted && window.YZWanted.core) {
        try {
          const s = window.YZWanted.core.stars(-1);
          const lv = window.YZWanted.core.levelOf(NaN);
          res.wantedOk = typeof s === 'string' && s.length === 5 && lv === 0;
        } catch (e) { res.wantedErr = e.message; }
      }
      // 80-spacex live check
      if (window.ESH27UnifiedSuite) {
        try {
          const prev = window.ESH27UnifiedSuite.getStatus().scenario;
          const bad = window.ESH27UnifiedSuite.setScenario('toString');
          window.ESH27UnifiedSuite.setScenario(prev);
          res.spacexOk = !!(bad && bad.scenario !== 'toString');
        } catch (e) { res.spacexErr = e.message; }
      }
      // 64-map live check (zoomAt(NaN) + choose(null))
      if (window.YZMap) {
        try {
          const z0 = window.YZMap.z, lat0 = window.YZMap.lat;
          window.YZMap.zoomAt(NaN, 100, 100);
          window.YZMap.choose(null);
          res.mapOk = Number.isFinite(window.YZMap.z) && Number.isFinite(window.YZMap.lat) && window.YZMap.z === z0 && window.YZMap.lat === lat0;
        } catch (e) { res.mapErr = e.message; }
      }
      return res;
    });
    live.errs = errs;
    if (tag === 'after') {
      await page.screenshot({ path: path.join(SHOTS, `dh46_world_after.jpg`), type: 'jpeg', quality: 65 });
    }
  } finally {
    await browser.close();
    server.close();
  }

  const findings = [];
  if (f219.fails.length) findings.push('F219: ' + f219.fails.join('; '));
  if (f220.fails.length) findings.push('F220: ' + f220.fails.join('; '));
  if (f221.fails.length) findings.push('F221: ' + f221.fails.join('; '));
  if (f222.fails.length) findings.push('F222: ' + f222.fails.join('; '));
  if (!live.camOk) findings.push('LIVE:35-camera YZCam.view=NaN ' + (live.camErr || ''));
  if (!live.missionsOk) findings.push('LIVE:60-missions prototype/NaN ' + (live.missionsErr || ''));
  if (!live.wantedOk) findings.push('LIVE:66-wanted stars(-1)/levelOf(NaN) ' + (live.wantedErr || ''));
  if (!live.spacexOk) findings.push('LIVE:80-spacex setScenario(toString) ' + (live.spacexErr || ''));
  if (!live.mapOk) findings.push('LIVE:64-map zoomAt(NaN)/choose(null) ' + (live.mapErr || ''));
  if (live.faults !== 0) findings.push('LIVE:faults=' + live.faults);
  if (live.errs && live.errs.length) findings.push('LIVE:errs=' + live.errs.join(' | '));

  const out = { tag, f219, f220, f221, f222, live, findings };
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R46_RESULTS.json'), JSON.stringify(out, null, 2));
  console.log(`=== DEEP HUNT R46 (${tag}) ===`);
  console.log('FINDINGS:', findings.length);
  console.log(JSON.stringify(out, null, 2));
  process.exit(findings.length ? 1 : 0);
})();
