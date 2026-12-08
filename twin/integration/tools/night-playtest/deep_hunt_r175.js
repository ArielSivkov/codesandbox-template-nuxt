'use strict';
// Deep Hunt Round 175 — F735–F738 (present/js/story.js, present/js/geo.js, present/js/present.js, present/js/app.js)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const phase = process.argv.includes('--before') ? 'before' : 'after';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const WORLD = path.join(ROOT, 'twin', 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function makeMiniThree() {
  class V2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new V3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
    project() { this.x = 0; this.y = 0; this.z = 0.5; return this; }
    fromBufferAttribute() { return this; }
    applyMatrix4() { return this; }
  }
  class Color { setHSL() { return this; } getStyle() { return '#ffffff'; } }
  class Attr {
    constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; this.needsUpdate = false; }
    getY(i) { return this.array[i * this.itemSize + 1] || 0; }
    setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; }
  }
  class Geo {
    constructor() { this.attributes = {}; this.disposed = false; }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    setIndex() { return this; }
    computeVertexNormals() { return this; }
    setFromPoints() { return this; }
    rotateX() { return this; }
    translate() { return this; }
    dispose() { this.disposed = true; }
  }
  class Mat {
    constructor(o) { Object.assign(this, o || {}); this.disposed = false; }
    dispose() { this.disposed = true; }
  }
  class Tex {
    constructor() { this.disposed = false; }
    dispose() { this.disposed = true; }
  }
  class Obj {
    constructor() { this.children = []; this.position = new V3(); this.rotation = { x: 0, y: 0, z: 0 }; this.scale = new V3(1, 1, 1); this.visible = true; }
    add(c) { this.children.push(c); c.parent = this; }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); }
    clear() { this.children = []; }
    traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
    lookAt() {}
    updateMatrixWorld() {}
  }
  class Group extends Obj {}
  class Scene extends Obj { constructor() { super(); this.background = null; this.fog = null; } }
  class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }
  class Line extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } computeLineDistances() {} }
  class LineSegments extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  class Sprite extends Obj { constructor(m) { super(); this.material = m; } }
  class PerspectiveCamera extends Obj {
    constructor(fov, aspect, near, far) { super(); this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; }
    setViewOffset() {}
    clearViewOffset() {}
    updateProjectionMatrix() {}
  }
  class DirectionalLight extends Obj {
    constructor() {
      super();
      this.color = new Color();
      this.intensity = 1;
      this.target = new Obj();
      this.shadow = { mapSize: { set() {} }, camera: {}, map: { dispose() { this.disposed = true; } } };
    }
  }
  class HemisphereLight extends Obj {}
  class Fog {}
  class Raycaster { set() {} setFromCamera() {} intersectObjects() { return []; } intersectObject() { return []; } }
  class Shape { constructor() { this.holes = []; } }
  class Path {}
  class ShapeGeometry extends Geo {}
  class EdgesGeometry extends Geo {}
  class Box3 { setFromObject() { this.max = { y: 10 }; return this; } }

  const stats = { rendererDisposed: 0, texDisposed: 0, sharedMatDisposed: 0 };
  class TrackedTex extends Tex {
    dispose() { stats.texDisposed++; super.dispose(); }
  }
  class TrackedMat extends Mat {
    dispose() { stats.sharedMatDisposed++; super.dispose(); }
  }
  class WebGLRenderer {
    constructor() {
      this.shadowMap = {};
      this.capabilities = { maxTextureSize: 2048 };
      this.disposed = false;
    }
    setPixelRatio() {}
    setSize() {}
    setScissorTest() {}
    setViewport() {}
    setScissor() {}
    render() {}
    dispose() { this.disposed = true; stats.rendererDisposed++; }
  }
  return {
    stats,
    THREE: {
      Vector2: V2, Vector3: V3, Color,
      Float32BufferAttribute: Attr, BufferGeometry: Geo, ShapeGeometry, EdgesGeometry,
      MeshLambertMaterial: TrackedMat, MeshPhongMaterial: TrackedMat, MeshBasicMaterial: TrackedMat,
      LineBasicMaterial: TrackedMat, LineDashedMaterial: TrackedMat, SpriteMaterial: TrackedMat,
      CanvasTexture: TrackedTex,
      Group, Scene, Mesh, Line, LineSegments, Sprite,
      PerspectiveCamera, DirectionalLight, HemisphereLight, Fog, Raycaster, Shape, Path, Box3,
      WebGLRenderer,
      SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, PCFShadowMap: 1, DoubleSide: 2, RepeatWrapping: 1000,
      ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
    },
  };
}

function makeFakeCanvas() {
  const listeners = new Map();
  return {
    listeners,
    getBoundingClientRect: () => ({ width: 800, height: 600, left: 0, top: 0 }),
    addEventListener(ev, fn) { listeners.set(ev, fn); },
    removeEventListener(ev, fn) { if (listeners.get(ev) === fn) listeners.delete(ev); },
    setPointerCapture() { throw new Error('NotFoundError: synthetic pointer'); },
    getContext() { return null; },
  };
}

async function runTests() {
  const storySrc = read('twin/present/js/story.js');
  const geoSrc = read('twin/present/js/geo.js');
  const presentSrc = read('twin/present/js/present.js');
  const appSrc = read('twin/present/js/app.js');

  // --- F735: present/js/story.js ---
  // F735a: frozen root
  try {
    const root = Object.freeze({});
    const sb = { self: root, console, Math, Number, Array, Object, Promise, setTimeout, clearTimeout };
    vm.runInNewContext(storySrc, sb);
    record('F735a_story_frozen_root', true, 'story.js survives frozen root');
  } catch (e) {
    record('F735a_story_frozen_root', false, 'threw on frozen root: ' + e.message);
  }

  // F735b: ctx() when proposal is null or metrics() throws
  try {
    const sb = { self: {}, console, Math, Number, Array, Object, Promise, setTimeout, clearTimeout };
    vm.runInNewContext(storySrc, sb);
    const P = {
      state: { site: 'b1', proposal: null, date: '2026-12-21', hour: 12 },
      world: { byId: new Map(), roads: [], near: () => [] },
      camera: { aspect: 1.5, position: { copy() {} }, lookAt() {} },
      ctl: { target: { copy() {} } },
      S: (x, y, z) => ({ x, y, z }),
      metrics: () => { throw new Error('metrics boom'); },
      stopAnim: () => {}, setFan: () => {}, setHeat: () => {}, setFov: () => {},
      setSun: () => {}, setView: () => {}, select: () => {},
      animate: () => Promise.resolve(true),
    };
    const st = sb.self.ESHStory.createStory(P, {});
    const x = st.ctx();
    const ok = x && Array.isArray(x.c) && Number.isFinite(x.c[0]) && Number.isFinite(x.z0) && Number.isFinite(x.H);
    record('F735b_story_ctx_null_proposal', ok, ok ? 'ctx() safely falls back when proposal is null / metrics throws' : 'bad ctx: ' + JSON.stringify(x));
  } catch (e) {
    record('F735b_story_ctx_null_proposal', false, 'threw: ' + e.message);
  }

  // F735c: go() isolates rejecting sh.run / throwing ui callbacks / stop() isolates throwing P.stopAnim
  try {
    const sb = { self: {}, console, Math, Number, Array, Object, Promise, setTimeout, clearTimeout };
    vm.runInNewContext(storySrc, sb);
    let unhandled = 0;
    const onRej = () => { unhandled++; };
    process.on('unhandledRejection', onRej);
    const P = {
      state: { site: 'b1', proposal: { center: [0, 0], baseZ: 0, height: 30 }, date: '2026-12-21', hour: 12 },
      world: { byId: new Map(), roads: [], near: () => [] },
      camera: { aspect: 1.5, position: { copy() {} }, lookAt() {} },
      ctl: { target: { copy() {} } },
      S: (x, y, z) => ({ x, y, z }),
      metrics: () => ({ proposal: { floors: 10, height: 30, grossArea: 5000 }, existing: { floors: 4, floorsRange: [3, 5], height: 12, sigma: 2, footprintArea: 500 }, neighbors: { medianH: 15, maxH: 30, count: 5, radius: 100, sigmaTypical: 2 } }),
      stopAnim: () => { throw new Error('stopAnim boom'); },
      setFan: () => {}, setHeat: () => {}, setFov: () => {},
      setSun: () => {}, setView: () => {}, select: () => {},
      animate: () => Promise.reject(new Error('anim reject')),
    };
    const ui = {
      onShot: () => { throw new Error('onShot boom'); },
      onState: () => { throw new Error('onState boom'); },
      onEnd: () => { throw new Error('onEnd boom'); },
    };
    const st = sb.self.ESHStory.createStory(P, ui);
    await st.go(0);
    await st.go(99);
    st.stop();
    await new Promise(r => setTimeout(r, 20));
    process.removeListener('unhandledRejection', onRej);
    record('F735c_story_go_run_reject_ui_throw', unhandled === 0, unhandled === 0 ? 'go/stop isolated throwing ui, stopAnim & rejecting run' : 'unhandled=' + unhandled);
  } catch (e) {
    record('F735c_story_go_run_reject_ui_throw', false, 'threw: ' + e.message);
  }

  // --- F736: present/js/geo.js ---
  // F736a: frozen root / strict mode (browser mode)
  try {
    const root = Object.freeze({});
    const sb = { self: root, Math, Number, Array, Object, String, Date, isFinite, parseFloat, encodeURIComponent, decodeURIComponent };
    vm.runInNewContext('"use strict";\n' + geoSrc, sb);
    record('F736a_geo_frozen_root', true, 'geo.js survives frozen root in strict mode');
  } catch (e) {
    record('F736a_geo_frozen_root', false, 'threw on frozen root: ' + e.message);
  }

  // Load geo module cleanly
  const G = (() => {
    const sb = { self: {}, Math, Number, Array, Object, String, Date, isFinite, parseFloat, encodeURIComponent, decodeURIComponent };
    vm.runInNewContext(geoSrc, sb);
    return sb.self.PGEO;
  })();

  // F736b: convexHull duplicate points + huge coords overflow
  try {
    const hDup = G.convexHull([[5, 5], [5, 5], [5, 5]]);
    const hBig = G.convexHull([[0, 0], [1e200, 0], [1e200, 1e200], [0, 1e200]]);
    const okDup = Array.isArray(hDup) && hDup.length === 1 && hDup[0][0] === 5 && hDup[0][1] === 5;
    const okBig = Array.isArray(hBig) && hBig.length === 4 && hBig.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    record('F736b_geo_convexHull_dupes_and_overflow', okDup && okBig, 'dup.len=' + hDup.length + ' big.len=' + hBig.length);
  } catch (e) {
    record('F736b_geo_convexHull_dupes_and_overflow', false, 'threw: ' + e.message);
  }

  // F736c: encodeScenario malformed/Symbol + solarPosition extreme ms
  try {
    const enc = G.encodeScenario({
      site: Symbol('bad'),
      footprint: 'not-an-array',
      setbacks: [null, { fromFloor: 5, inset: 2 }],
      window: { building: 'b1', floor: 3 },
      floors: 12,
    });
    const sp = G.solarPosition(1e20, 31.8, 34.6);
    const spOk = sp && Number.isFinite(sp.azimuth) && Number.isFinite(sp.elevation) && Number.isFinite(sp.apparentElevation) && Number.isFinite(sp.declination) && Number.isFinite(sp.eqTimeMin);
    const encOk = typeof enc === 'string' && enc.includes('fl=12') && enc.includes('sb=5:2');
    record('F736c_geo_encodeScenario_and_solar_extreme', encOk && spOk, 'encOk=' + encOk + ' spOk=' + spOk + ' az=' + (sp && sp.azimuth));
  } catch (e) {
    record('F736c_geo_encodeScenario_and_solar_extreme', false, 'threw: ' + e.message);
  }

  // --- F737: present/js/present.js ---
  // F737a: frozen root
  try {
    const root = Object.freeze({});
    const sb = { self: root, Math, Number, Array, Object, Map, Set, Promise, Int32Array };
    vm.runInNewContext(presentSrc, sb);
    record('F737a_present_frozen_root', true, 'present.js survives frozen root');
  } catch (e) {
    record('F737a_present_frozen_root', false, 'threw on frozen root: ' + e.message);
  }

  // F737b: null world disposes GPU renderer & sky CanvasTexture
  try {
    const mini = makeMiniThree();
    const fakeDoc = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
    const sb = {
      self: { PGEO: G, THREE: mini.THREE },
      window: { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} },
      document: fakeDoc,
      performance: { now: () => 0 },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
      Math, Number, Array, Object, Map, Set, Promise, Int32Array,
    };
    vm.runInNewContext(presentSrc, sb);
    const P = await sb.self.ESHPresent.createPresenter({ canvas: makeFakeCanvas(), THREE: mini.THREE, PGEO: G });
    const ok = P === null && mini.stats.rendererDisposed === 1 && mini.stats.texDisposed >= 1;
    record('F737b_present_null_world_disposes_gpu', ok, 'P=' + P + ' rendererDisposed=' + mini.stats.rendererDisposed + ' texDisposed=' + mini.stats.texDisposed);
  } catch (e) {
    record('F737b_present_null_world_disposes_gpu', false, 'threw: ' + e.message);
  }

  // F737c: dispose() isolates throws & onPD catches setPointerCapture throw
  try {
    const mini = makeMiniThree();
    const fakeCanvas = makeFakeCanvas();
    const fakeDoc = { createElement: () => ({ width: 0, height: 0, getContext: () => null, className: '', style: {}, remove() { throw new Error('el remove boom'); } }) };
    const labelLayer = { appendChild() {} };
    const sb = {
      self: { PGEO: G, THREE: mini.THREE },
      window: { devicePixelRatio: 1, addEventListener() {}, removeEventListener() { throw new Error('win rm boom'); } },
      document: fakeDoc,
      performance: { now: () => 0 },
      requestAnimationFrame: () => 7,
      cancelAnimationFrame: () => { throw new Error('caf boom'); },
      Math, Number, Array, Object, Map, Set, Promise, Int32Array,
    };
    vm.runInNewContext(presentSrc, sb);
    const siteB = { id: 'b1', cx: 0, cy: 0, base: 10, height: 12, sigma: 2, floors: 4, floorsRange: [3, 5], conf: 'm', area: 100, ring: [[0,0],[10,0],[10,10],[0,10]], bb: [0,0,10,10] };
    const world = {
      origin: { E: 165000, N: 631000 },
      SEA: -32768, OUT: -32767,
      terrain: [], roads: [], sea: [],
      buildings: [siteB],
      byId: new Map([['b1', siteB]]),
      ground: () => 10,
      near: () => [siteB],
    };
    const P = await sb.self.ESHPresent.createPresenter({ canvas: fakeCanvas, THREE: mini.THREE, PGEO: G, world, siteId: 'b1', labelLayer });
    P.setLabel('k1', [0, 0, 10], 'hello');
    // Synthetic pointerdown with throwing setPointerCapture
    const onPD = fakeCanvas.listeners.get('pointerdown');
    let pdThrew = false;
    try { onPD({ pointerId: 1, clientX: 10, clientY: 10, button: 0 }); } catch (_) { pdThrew = true; }
    // Force throws inside sun.shadow.map.dispose and city mesh dispose
    const city = P.getCity();
    if (city && city.meshes[0]) city.meshes[0].geometry.dispose = () => { throw new Error('city geo boom'); };
    let dispThrew = false;
    try { P.dispose(); } catch (_) { dispThrew = true; }
    const ok = !pdThrew && !dispThrew && mini.stats.rendererDisposed === 1 && mini.stats.sharedMatDisposed >= 5;
    record('F737c_present_dispose_isolated_and_pointer_capture', ok, 'pdThrew=' + pdThrew + ' dispThrew=' + dispThrew + ' rendDisp=' + mini.stats.rendererDisposed + ' sharedMatDisp=' + mini.stats.sharedMatDisposed);
  } catch (e) {
    record('F737c_present_dispose_isolated_and_pointer_capture', false, 'threw: ' + e.message);
  }

  // --- F738: present/js/app.js ---
  function makeMockAppEnv(opts = {}) {
    const els = new Map();
    const makeEl = id => {
      const classes = new Set();
      const listeners = new Map();
      const el = {
        id, value: '', textContent: '', _innerHTML: '', checked: false,
        dataset: {}, style: {}, children: [],
        classList: {
          toggle(c, f) { if (f === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
          add(c) { classes.add(c); }, remove(c) { classes.delete(c); }, contains(c) { return classes.has(c); },
        },
        addEventListener(ev, fn) { listeners.set(ev, fn); },
        querySelectorAll() { return []; },
        getBoundingClientRect() { return { width: 300, height: 400 }; },
        remove() {}, select() {},
        setPointerCapture() { throw new Error('NotFoundError: synthetic pointer'); },
        _listeners: listeners,
      };
      Object.defineProperty(el, 'innerHTML', {
        get() { return el._innerHTML; },
        set(v) { el._innerHTML = String(v); },
      });
      return el;
    };
    const kn = makeEl('kn');
    const getEl = id => { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); };
    const win = {
      PGEO: G,
      innerWidth: 1024, innerHeight: 768,
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false }),
    };
    if (opts.nonWritableGlobals) {
      Object.defineProperty(win, 'P', { value: null, writable: false, configurable: false });
      Object.defineProperty(win, 'story', { value: null, writable: false, configurable: false });
      Object.defineProperty(win, '__ready', { value: false, writable: false, configurable: false });
    }
    const b1 = { id: 'w552921285', cx: 0, cy: 0, base: 10, height: 12, sigma: 2, floors: 4, floorsRange: [3, 5], conf: 'm', area: 100, ring: [[0,0],[10,0],[10,10],[0,10]] };
    const evilB = { id: 'x"><img src=x>', cx: 20, cy: 0, base: 10, height: 15, sigma: 2, floors: 5, floorsRange: [4, 6], conf: 'm', area: 120, ring: [[20,0],[30,0],[30,10],[20,10]] };
    const evs = {};
    const P = {
      state: { site: b1.id, proposal: { kind: 'massing', spec: { type: 'massing', footprint: 'site', floors: 14, floorHeight: 3.1, groundFloorHeight: 4.5, setbacks: [] }, center: [0, 0], baseZ: 10, height: 45, floors: 14 }, date: '2026-12-21', hour: 12, view: 'after', swipe: 0.5, fan: false },
      world: { byId: new Map([[b1.id, b1], [evilB.id, evilB]]), near: () => [b1, evilB] },
      lastAnalysis: { date: '2026-12-21', per: [{ id: evilB.id, dist: 20, lostMaxH: 2.5, lostMeanH: 1.5, roofLostH: 1 }], affected1h: 1, affectedAny: 1, roofAffected: 1, receivers: 1, radius: 150, method: 'test', ms: 5 },
      on(ev, fn) { (evs[ev] = evs[ev] || []).push(fn); },
      setSite: async () => {},
      setSun() {}, setProposal: async () => {}, setView() {}, setInsets() {}, setLabel() {}, setFan() {}, setHeat() {}, setFov() {}, select() {},
      analyzeShadows: () => P.lastAnalysis,
      metrics: () => ({ proposal: { floors: 14, height: 45, grossArea: 1400, footprintArea: 100 }, existing: { floors: 4, floorsRange: [3, 5], height: 12, sigma: 2, conf: 'm' }, added: { gross: 1000, range: [900, 1100] }, neighbors: { count: 1, radius: 100, medianH: 15, maxH: 15, sigmaTypical: 2 }, heightRatio: 3 }),
      animate: async () => true,
      stopAnim() {}, dispose() {},
    };
    const fakeLoc = opts.throwingLoc
      ? Object.defineProperties({}, {
          hash: { get() { throw new Error('loc hash blocked'); } },
          search: { get() { throw new Error('loc search blocked'); } },
          href: { get() { return 'https://example.test/'; } },
        })
      : { hash: '', search: '', href: 'https://example.test/' };

    let storyUi = null;
    const ESHStory = {
      createStory: (_P, ui) => {
        storyUi = ui;
        return {
          shots: [{ title: 't"><svg>' }],
          index: 0, playing: false,
          play() {}, pause() {}, stop() {}, go() {}, next() {}, prev() {},
        };
      },
    };
    const sb = {
      window: win,
      document: {
        getElementById: getEl,
        querySelector: sel => (sel === '#swipe .kn' ? kn : null),
        body: { classList: { toggle() {}, add() {}, remove() {} } },
        addEventListener() {},
        createElement: () => makeEl('dyn'),
      },
      location: fakeLoc,
      history: { replaceState() {} },
      navigator: { clipboard: { writeText: async () => {} } },
      ESHPresent: { createPresenter: async () => P },
      ESHStory,
      addEventListener() {},
      innerWidth: 1024, innerHeight: 768,
      requestAnimationFrame: fn => fn(),
      setTimeout: (fn) => { fn(); return 1; },
      clearTimeout() {},
      Math, Number, Array, Object, String, Map, Set, Promise, RegExp, console,
    };
    return { sb, els, kn, getStoryUi: () => storyUi };
  }

  // F738a: non-writable window.P/story/__ready & throwing location.hash/search
  try {
    let unhandled = 0;
    const onRej = () => { unhandled++; };
    process.on('unhandledRejection', onRej);
    const { sb } = makeMockAppEnv({ nonWritableGlobals: true, throwingLoc: true });
    vm.runInNewContext(appSrc, sb);
    await new Promise(r => setTimeout(r, 30));
    process.removeListener('unhandledRejection', onRej);
    record('F738a_app_frozen_window_and_location_getter', unhandled === 0, unhandled === 0 ? 'app.js survives non-writable window props & throwing location' : 'unhandled=' + unhandled);
  } catch (e) {
    record('F738a_app_frozen_window_and_location_getter', false, 'threw: ' + e.message);
  }

  // F738b: kn pointerdown survives throwing setPointerCapture
  try {
    const { sb, kn } = makeMockAppEnv();
    vm.runInNewContext(appSrc, sb);
    await new Promise(r => setTimeout(r, 30));
    const pd = kn._listeners.get('pointerdown');
    let threw = false;
    try { pd({ pointerId: 9, stopPropagation() {} }); } catch (_) { threw = true; }
    const ok = !threw && kn.dragging === true;
    record('F738b_app_kn_pointer_capture_safe', ok, 'threw=' + threw + ' dragging=' + kn.dragging);
  } catch (e) {
    record('F738b_app_kn_pointer_capture_safe', false, 'threw: ' + e.message);
  }

  // F738c: HTML-escaped b.id / p.id / s.title in innerHTML
  try {
    const { sb, els, getStoryUi } = makeMockAppEnv();
    vm.runInNewContext(appSrc, sb);
    await new Promise(r => setTimeout(r, 30));
    // Trigger runShadow
    const bShadow = els.get('bShadow');
    if (bShadow && typeof bShadow.onclick === 'function') bShadow.onclick();
    // Trigger onShot
    const ui = getStoryUi();
    if (ui && typeof ui.onShot === 'function') ui.onShot(0, { title: 't"><svg>' }, 'txt');
    const winHtml = (els.get('iWinB') && els.get('iWinB').innerHTML) || '';
    const shHtml = (els.get('shRes') && els.get('shRes').innerHTML) || '';
    const dotsHtml = (els.get('dots') && els.get('dots').innerHTML) || '';
    const okWin = !winHtml.includes('<img') && winHtml.includes('&lt;img');
    const okSh = !shHtml.includes('<img') && shHtml.includes('&lt;img');
    const okDots = !dotsHtml.includes('<svg') && dotsHtml.includes('&lt;svg');
    record('F738c_app_html_escape_ids_and_titles', okWin && okSh && okDots, 'win=' + okWin + ' sh=' + okSh + ' dots=' + okDots);
  } catch (e) {
    record('F738c_app_html_escape_ids_and_titles', false, 'threw: ' + e.message);
  }

  if (phase === 'after') {
    const { chromium } = findPW();
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream' };
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(WORLD, clean === '/' ? 'index.html' : clean);
      if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errs = [];
      page.on('pageerror', e => errs.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
      await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
      await page.screenshot({ path: path.join(SHOTS, 'dh175_world_after.jpg'), type: 'jpeg', quality: 80 });
      record('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const total = results.length;
  console.log(`\n=== DEEP HUNT R175 (${phase}): ${passed}/${total} ===`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R175_RESULTS.json'), JSON.stringify({ round: 175, phase, passed, total, checks: results }, null, 2));
  process.exit(phase === 'after' && passed < total ? 1 : 0);
}

runTests().catch(e => { console.error(e); process.exit(1); });
