#!/usr/bin/env node
/* ציד עומק סבב 60 — deep_hunt_r60.js
 * מטרות (F275–F278):
 *  1) 20-weather.js — בדיקות דור myGen === gen במאזיני weather-mode/env, גידור world.weather ב-init, ותחימת gust>=1/visibility_m/temp_c ב-apply()
 *  2) 30-atmo-lite.js — גידור headless, בדיקות דור A.gen במאזיני env/quality/tile/lamps (מונע דליפת windowMask/grade לאחר dispose), וגידור lampPositions + ניתוק A.root
 *  3) 52-procgen.js — גידור headless (THREE/YZW), frustumCulled=false על שלושת ה-InstancedMesh, בדיקת דור G.gen ב-eachTile/quality, וגידור YZW.bus
 *  4) 60-audio.js — גידור headless (document/location/YZW), בדיקות דור gen === A.gen במאזיני user-gesture/mode/shabbat/env, וגידור NaN ב-stateFn ו-setListenerFromCamera
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם, בדיקת frustumCulled של procgen, בדיקת dispose+env של atmo-lite ללא זליגת mask/grade, ובדיקת צילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R60_RESULTS.json');
const AFTER = process.argv.includes('--after');

const findings = [];
const checks = [];
function addFinding(id, msg, detail) { findings.push({ id, msg, detail }); }
function check(name, cond, detail) {
  checks.push({ name, ok: !!cond, detail });
  if (!cond) addFinding(name, name, detail);
}

function makeThreeStub() {
  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  }
  class V2 {
    constructor(x = 0, y = 0) { this.x = x; this.y = y; }
    copy(v) { if (v) { this.x = v.x; this.y = v.y; } return this; }
  }
  class Color {
    constructor(h = 0) { this.r = 1; this.g = 1; this.b = 1; this.hex = h; }
    set(h) { this.hex = h; return this; }
    setHex(h) { this.hex = h; return this; }
    setScalar(s) { this.r = this.g = this.b = s; return this; }
    lerp() { return this; }
    multiplyScalar() { return this; }
  }
  class Quat { setFromAxisAngle() { return this; } }
  class Mat4 { compose() { return this; } }
  class BufferAttribute {
    constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = arr.length / itemSize; }
    setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; }
  }
  class Geom {
    constructor() { this.attributes = { position: new BufferAttribute(new Float32Array(18), 3), normal: new BufferAttribute(new Float32Array(18), 3) }; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setDrawRange() {}
    computeBoundingSphere() {}
    translate() {}
    rotateX() {}
    toNonIndexed() { return this; }
    dispose() { this._disposed = true; }
  }
  class Mat {
    constructor(o = {}) { Object.assign(this, o); this.emissive = new Color(0); }
    dispose() { this._disposed = true; }
  }
  class Obj3D {
    constructor() { this.children = []; this.parent = null; this.position = new V3(); this.visible = true; this.frustumCulled = true; }
    add(c) { if (c) { c.parent = this; this.children.push(c); } }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); if (c && c.parent === this) c.parent = null; }
  }
  class InstancedMesh extends Obj3D {
    constructor(g, m, max) { super(); this.geometry = g; this.material = m; this.max = max; this.count = max; this.instanceMatrix = {}; this.instanceColor = {}; }
    setMatrixAt() {}
    setColorAt() {}
    computeBoundingSphere() {}
    dispose() { this._disposed = true; }
  }
  class Points extends Obj3D {
    constructor(g, m) { super(); this.geometry = g; this.material = m; }
  }
  class CanvasTexture {
    constructor(c) { this.image = c; this.repeat = new V2(1, 1); this.offset = new V2(0, 0); }
    dispose() { this._disposed = true; }
  }
  return {
    Vector3: V3, Vector2: V2, Color, Quaternion: Quat, Matrix4: Mat4,
    BufferAttribute, BufferGeometry: Geom, PlaneGeometry: Geom, CylinderGeometry: Geom,
    TubeGeometry: Geom, BoxGeometry: Geom, QuadraticBezierCurve3: class {},
    MeshBasicMaterial: Mat, MeshLambertMaterial: Mat, PointsMaterial: Mat,
    Group: Obj3D, InstancedMesh, Points, CanvasTexture,
    AdditiveBlending: 2, SRGBColorSpace: 'srgb',
  };
}

function makeFakeDoc() {
  return {
    createElement(tag) {
      if (tag === 'canvas') {
        return {
          width: 64, height: 64,
          getContext() {
            return {
              createRadialGradient() { return { addColorStop() {} }; },
              fillRect() {}, drawImage() {},
              getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
              putImageData() {},
            };
          },
        };
      }
      return { id: '', className: '', textContent: '', setAttribute() {}, remove() {} };
    },
    getElementById() { return null; },
  };
}

function testWeatherStaticAndGen() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '20-weather.js'), 'utf8');
  const onWx = /api\.on\('weather-mode'[^\n]+/.exec(src);
  const onEnv = /api\.on\('env'[^\n]+/.exec(src);
  const genGuardOk = !!(onWx && /myGen\s*!==\s*gen|myGen\s*===\s*gen/.test(onWx[0]) && onEnv && /myGen\s*!==\s*gen|myGen\s*===\s*gen/.test(onEnv[0]));
  check('F275a_weather_gen_guards', genGuardOk, { onWx: onWx && onWx[0], onEnv: onEnv && onEnv[0] });

  const weatherInitNullGuard = /if\s*\(\s*world\.weather\s*\)\s*\{?\s*(?:world\.weather\.attribution|if\s*\(\/\[\?&\]live=1\/)/.test(src) ||
    (/if\s*\(\s*world\.weather\s*\)\s*world\.weather\.attribution/.test(src) && /world\.weather\s*&&/.test(src.slice(src.indexOf('live=1') - 40, src.indexOf('live=1') + 80)));
  check('F275b_weather_init_null_guard', weatherInitNullGuard, { snippet: src.slice(src.indexOf('live=1') - 20, src.indexOf('ATTRIBUTION') + 20) });

  const gustClampOk = /Math\.max\s*\(\s*1(?:\.0)?\s*,\s*Math\.min\s*\(\s*2\.5/.test(src) &&
    /Number\.isFinite\(s\.visibility_m\)\s*&&\s*s\.visibility_m\s*>\s*0/.test(src);
  check('F275c_weather_apply_sanitize', gustClampOk, { hasGustMax: /Math\.max\s*\(\s*1/.test(src), hasVisFinite: /Number\.isFinite\(s\.visibility_m\)/.test(src) });
}

function testAtmoLite() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '30-atmo-lite.js'), 'utf8');
  let headlessOk = false, headlessErr = null;
  try {
    const ctx = vm.createContext({ console, Math, Number, Object, Array, Float32Array });
    vm.runInContext(src, ctx, { filename: '30-atmo-lite.js' });
    headlessOk = true;
  } catch (e) { headlessErr = String(e && e.message || e); }
  check('F276a_atmo_headless', headlessOk, { headlessErr });

  let postDisposeClean = false, lampNullSafe = false, detail = {};
  try {
    let reg = null;
    const listeners = {};
    const THREE = makeThreeStub();
    const doc = makeFakeDoc();
    const ctx = vm.createContext({
      console, Math, Number, Object, Array, Float32Array, THREE, document: doc,
      YZW: { register(p) { reg = p; } },
    });
    ctx.window = ctx;
    vm.runInContext(src, ctx, { filename: '30-atmo-lite.js' });
    const grp = new THREE.Group();
    const api = {
      group: () => grp,
      on: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    };
    const matWall = { map: { image: { width: 4, height: 4 }, wrapS: 0, wrapT: 0, repeat: new THREE.Vector2(1, 1), offset: new THREE.Vector2(0, 0) }, emissive: new THREE.Color(0), emissiveMap: null, emissiveIntensity: 0 };
    const world = {
      sun: { elevation: -10 },
      weather: { cloud: 0, aqi: 0, visibility: 20000 },
      renderer: { toneMappingExposure: 1.05 },
      data: { MAT: { wall: matWall }, H: () => 5, tiles: new Map() },
      player: { pos: { x: 0, y: 0, z: 0 } },
      camera: { position: new THREE.Vector3(0, 30, 0) },
      scene: { fog: { near: 200, far: 1500, color: new THREE.Color(0) } },
    };
    reg.init(world, api);
    reg.dispose(world);
    world.renderer.toneMappingExposure = 1.05;
    // Emit stale env event AFTER dispose — should be ignored!
    (listeners.env || []).forEach(fn => fn());
    const maskAfter = ctx.YZAtmoLite && ctx.YZAtmoLite.mask;
    const expAfter = world.renderer.toneMappingExposure;
    postDisposeClean = (maskAfter === null) && (expAfter === 1.05) && (matWall.emissiveMap === null);
    detail.postDispose = { maskAfter: !!maskAfter, expAfter, wallEmissiveMap: !!matWall.emissiveMap };

    // Re-init and test lampPositions with missing world.data.tiles
    reg.init(world, api);
    try {
      ctx.YZAtmoLite.rebuild({ player: { pos: { x: 0, y: 0, z: 0 } }, data: { H: () => 0 } });
      lampNullSafe = true;
    } catch (e) { detail.lampNullErr = String(e && e.message || e); }
  } catch (e) { detail.err = String(e && e.message || e); }
  check('F276b_atmo_post_dispose_env_guard', postDisposeClean, detail);
  check('F276c_atmo_lamp_null_guard', lampNullSafe, detail);
}

function testProcgen() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '52-procgen.js'), 'utf8');
  let headlessOk = false, headlessErr = null;
  try {
    const ctx = vm.createContext({ console, Math, Number, Object, Array, Map, Float32Array });
    vm.runInContext(src, ctx, { filename: '52-procgen.js' });
    headlessOk = true;
  } catch (e) { headlessErr = String(e && e.message || e); }
  check('F277a_procgen_headless', headlessOk, { headlessErr });

  const frustumCount = (src.match(/frustumCulled\s*=\s*false/g) || []).length;
  check('F277b_procgen_frustum_culled', frustumCount >= 3, { frustumCount });

  const tileCb = /api\.eachTile\([^\n]+/.exec(src);
  const qualCb = /api\.on\('quality'[^\n]+/.exec(src);
  const genGuardOk = !!(tileCb && /G\.gen\s*!==\s*gen/.test(tileCb[0]) && qualCb && /G\.gen\s*!==\s*gen/.test(qualCb[0]));
  check('F277c_procgen_stale_listeners_gen', genGuardOk, { tileCb: tileCb && tileCb[0], qualCb: qualCb && qualCb[0] });
}

function testAudio() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '60-audio.js'), 'utf8');
  let headlessOk = false, headlessErr = null;
  try {
    const ctx = vm.createContext({ console, Math, Number, Object, Array });
    vm.runInContext(src, ctx, { filename: '60-audio.js' });
    headlessOk = true;
  } catch (e) { headlessErr = String(e && e.message || e); }
  check('F278a_audio_headless', headlessOk, { headlessErr });

  const onMode = /api\.on\('mode'[^\n]+/.exec(src);
  const onShab = /api\.on\('shabbat'[^\n]+/.exec(src);
  const onEnv = /api\.on\('env'[^\n]+/.exec(src);
  const onGest = /api\.on\('user-gesture'[^\n]+/.exec(src);
  const genGuardsOk = !!(
    onGest && /gen\s*!==\s*A\.gen/.test(onGest[0]) &&
    onMode && /gen\s*!==\s*A\.gen/.test(onMode[0]) &&
    onShab && /gen\s*!==\s*A\.gen/.test(onShab[0]) &&
    /if\s*\(\s*gen\s*!==\s*A\.gen\s*\)\s*return\s+null/.test(src)
  );
  check('F278b_audio_gen_guards', genGuardsOk, { onGest: onGest && onGest[0], onMode: onMode && onMode[0] });

  const stateFiniteOk = /Number\.isFinite\(o\.x\)/.test(src) && /Number\.isFinite\(sp\)/.test(src) &&
    /typeof\s+A\.au\.setListenerFromCamera\s*===\s*'function'/.test(src);
  check('F278c_audio_state_finite_and_listener_guard', stateFiniteOk, {
    hasOxFinite: /Number\.isFinite\(o\.x\)/.test(src),
    hasSpFinite: /Number\.isFinite\(sp\)/.test(src),
  });
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) {
    try { return require(p); } catch (e) { /* try next */ }
  }
  throw new Error('playwright not found');
}

async function runLiveBrowser() {
  const { chromium } = findPW();
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD, u === '/' ? 'index.html' : u);
    if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'] });
  const errs = [];
  let live = {};
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('console: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && window.YZW.world && window.YZW.world.scene, { timeout: 30000 });
    await page.waitForTimeout(3000);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const w = Y && Y.world;
      const atmo = window.YZAtmoLite;
      // Switch to night so atmo-lite builds window mask
      if (Y && Y.setTime) Y.setTime({ hour: 23, min: 0 });
      const maskBefore = !!(atmo && atmo.mask);
      // Disable atmo-lite -> dispose() -> emit env -> check mask stays null!
      if (Y && Y.enable) Y.enable('atmo-lite', false);
      if (Y && Y.bus && Y.bus.emit) Y.bus.emit('env', {});
      const maskAfterDisposeEnv = !!(atmo && atmo.mask);
      // Re-enable atmo-lite & restore daytime for clean screenshot
      if (Y && Y.enable) Y.enable('atmo-lite', true);
      if (Y && Y.setTime) Y.setTime({ hour: 12, min: 0 });
      // Inspect procgen meshes in scene (any InstancedMesh under plugin:procgen or named procgen)
      let procgenInsts = 0, procgenCulledFalse = 0;
      if (w && w.scene && w.scene.traverse) {
        w.scene.traverse(o => {
          if (o && o.isInstancedMesh && o.parent && /procgen/i.test(o.parent.name || '')) {
            procgenInsts++;
            if (o.frustumCulled === false) procgenCulledFalse++;
          }
        });
      }
      return { maskBefore, maskAfterDisposeEnv, procgenInsts, procgenCulledFalse };
    });
    await page.waitForTimeout(500);
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    const shotPath = path.join(SHOTS, AFTER ? 'dh60_world_after.jpg' : 'dh60_world_before.jpg');
    await page.screenshot({ path: shotPath, type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.maskAfterDisposeEnv === false && (live.procgenInsts === 0 || live.procgenCulledFalse === live.procgenInsts);
  check('LIVE_BROWSER_R60', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testWeatherStaticAndGen();
  testAtmoLite();
  testProcgen();
  testAudio();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 60,
    mode: AFTER ? 'after' : 'before',
    pass: checks.filter(c => c.ok).length,
    total: checks.length,
    findingsCount: findings.length,
    errsCount: errs.length,
    live,
    checks,
    findings,
  };
  fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
  console.log(`R60 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
