#!/usr/bin/env node
/* ציד עומק סבב 72 — deep_hunt_r72.js
 * מטרות (F323–F326):
 *  1) aviation/src/camera.js (מסונכרן 2×) — גידור קווטרניון אפס/NaN (x/y/z/w), גידור look/opts לא סופיים/שליליים, וגידור apply() מול ערכים לא סופיים
 *  2) aviation/src/farfield.js (מסונכרן 2×) — יישור byteOffset אי-זוגי ותקרת OOM ב-decodeTerrain, גידור headless/bbox ב-paintGlobe/paintRegion, וגידור fov/aspect/F.R
 *  3) aviation/src/modes.js (מסונכרן 2×) — גידור NaN ב-makeWorld (surface/collide/city.H/runway), גידור inp.edges לא-Set ו-o.vel לא סופי ב-enter, וגידור dispose כפול
 *  4) aviation/src/sun.js + physics/src/sun.js (מסונכרנים 2×) — ברירת מחדל אשדוד כש-frame חסר lat0/lon0, וגידור tzOffsetMinutes/sunTimes לתאריכי קיצון/אזור זמן שגוי
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + בדיקת רינדור ו-0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R72_RESULTS.json');
const AFTER = process.argv.includes('--after');

const findings = [];
const checks = [];
function addFinding(id, msg, detail) { findings.push({ id, msg, detail }); }
function check(name, cond, detail) {
  checks.push({ name, ok: !!cond, detail });
  if (!cond) addFinding(name, name, detail);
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

function makeFakeThree() {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
    normalize() { const l = Math.sqrt(this.lengthSq()); if (l > 0) { this.x /= l; this.y /= l; this.z /= l; } else { this.x = NaN; this.y = NaN; this.z = NaN; } return this; }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
    crossVectors(a, b) {
      const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
      this.x = ay * bz - az * by; this.y = az * bx - ax * bz; this.z = ax * by - ay * bx; return this;
    }
    applyQuaternion(q) {
      const x = this.x, y = this.y, z = this.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
      const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
      this.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
      this.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
      this.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
      return this;
    }
    applyAxisAngle(axis, angle) {
      const q = new Quaternion().setFromAxisAngle(axis, angle);
      return this.applyQuaternion(q);
    }
  }
  class Euler { constructor(x = 0, y = 0, z = 0, order = 'XYZ') { this.x = x; this.y = y; this.z = z; this.order = order; } }
  class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
    set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
    copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
    lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w; }
    normalize() { const l = Math.sqrt(this.lengthSq()); if (l > 0) { this.x /= l; this.y /= l; this.z /= l; this.w /= l; } else { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } return this; }
    invert() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
    slerp(q, t) {
      const l1 = Math.sqrt(this.lengthSq()), l2 = Math.sqrt(q.lengthSq());
      if (l1 === 0 || l2 === 0 || !Number.isFinite(t)) { this.x = NaN; this.y = NaN; this.z = NaN; this.w = NaN; return this; }
      this.x += (q.x - this.x) * t; this.y += (q.y - this.y) * t; this.z += (q.z - this.z) * t; this.w += (q.w - this.w) * t;
      return this;
    }
    setFromAxisAngle(axis, angle) {
      const h = angle / 2, s = Math.sin(h);
      this.x = axis.x * s; this.y = axis.y * s; this.z = axis.z * s; this.w = Math.cos(h); return this;
    }
    setFromEuler(e) {
      const c1 = Math.cos(e.x / 2), s1 = Math.sin(e.x / 2), c2 = Math.cos(e.y / 2), s2 = Math.sin(e.y / 2);
      this.x = s1 * c2; this.y = c1 * s2; this.z = -s1 * s2; this.w = c1 * c2; return this;
    }
    multiply(q) {
      const ax = this.x, ay = this.y, az = this.z, aw = this.w, bx = q.x, by = q.y, bz = q.z, bw = q.w;
      this.x = ax * bw + aw * bx + ay * bz - az * by;
      this.y = ay * bw + aw * by + az * bx - ax * bz;
      this.z = az * bw + aw * bz + ax * by - ay * bx;
      this.w = aw * bw - ax * bx - ay * by - az * bz;
      return this;
    }
    setFromRotationMatrix(m) {
      const e = m.e;
      if (!e || e.some(v => !Number.isFinite(v))) { this.x = NaN; this.y = NaN; this.z = NaN; this.w = NaN; return this; }
      this.x = 0; this.y = 0; this.z = 0; this.w = 1; return this;
    }
  }
  class Matrix4 { makeBasis(x, y, z) { this.e = [x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z]; return this; } }
  return { Vector3, Quaternion, Euler, Matrix4 };
}

async function testCamera() {
  const { CameraRig } = await import(pathToFileURL(path.join(ROOT, 'aviation', 'src', 'camera.js')).href);
  const T = makeFakeThree();

  const rig1 = new CameraRig(T);
  rig1.update(0.016, { pos: { x: 0, y: 100, z: 0 }, q: { x: NaN, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 });
  const rig1b = new CameraRig(T);
  rig1b.update(0.016, { pos: { x: 0, y: 100, z: 0 }, q: { x: 0, y: 0, z: 0, w: 0 } }, { x: 0, y: 1, z: 0 });
  check('F323a_camera_quat_nan_zero_guard',
    Number.isFinite(rig1.pos.x) && Number.isFinite(rig1.q.x) && Number.isFinite(rig1b.pos.x) && Number.isFinite(rig1b.q.w) && rig1b.q.lengthSq() > 0.5,
    { r1p: rig1.pos, r1q: rig1.q, r1bp: rig1b.pos, r1bq: rig1b.q });

  const rig2 = new CameraRig(T);
  rig2.look.yaw = NaN; rig2.look.pitch = Infinity;
  rig2.update(0.016, { pos: { x: 10, y: 50, z: 20 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }, { dist: Infinity, height: NaN, ahead: NaN, stiff: -5, minY: NaN });
  check('F323b_camera_look_and_opts_nan_guard',
    Number.isFinite(rig2.pos.x) && Number.isFinite(rig2.pos.y) && Number.isFinite(rig2.pos.z) && Number.isFinite(rig2.q.w),
    { pos: rig2.pos, q: rig2.q });

  const rig3 = new CameraRig(T);
  rig3.pos.set(NaN, 0, 0);
  const cam = { position: new T.Vector3(1, 2, 3), quaternion: new T.Quaternion(0, 0, 0, 1), updateMatrixWorld() {} };
  rig3.apply(cam);
  check('F323c_camera_apply_nonfinite_guard',
    Number.isFinite(cam.position.x) && cam.position.x === 1,
    { camPos: cam.position });
}

async function testFarField() {
  const ff = await import(pathToFileURL(path.join(ROOT, 'aviation', 'src', 'farfield.js')).href);
  const src = fs.readFileSync(path.join(ROOT, 'aviation', 'src', 'farfield.js'), 'utf8');

  // F324a: odd byteOffset alignment + OOM guard in decodeTerrain
  const hasAlignAndCap = /byteOffset\s*%\s*2/.test(src) && /need\s*>\s*4e6|need\s*<=\s*4e6|4_000_000|4000000/.test(src);
  const oomRes = ff.decodeTerrain({ nx: 50000, ny: 50000, bbox: [30, 27, 39, 36], step: 0.04, data: 'AAAA' });
  check('F324a_farfield_decodeTerrain_align_oom',
    hasAlignAndCap && oomRes && oomRes.nx === 0,
    { hasAlignAndCap, oomNx: oomRes && oomRes.nx });

  // F324b: paintGlobe / paintRegion headless & invalid bbox guard
  let paintSafe = false, paintErr = null;
  try {
    const g = ff.paintGlobe({ land: [] }, 64);
    const r = ff.paintRegion({ bbox: [34, 31, 34, 31], land: [], lakes: [] }, null, 64);
    paintSafe = g && r && g.d instanceof Uint8Array && r.d instanceof Uint8Array;
  } catch (e) { paintErr = String(e && e.message || e); }
  check('F324b_farfield_paint_headless_bbox_guard', paintSafe, { paintErr });

  // F324c: FarField.update fov/aspect guard + surface F.R > 0 guard
  const updBlk = src.slice(src.indexOf('update(camPos, camera)'), src.indexOf('makeSeaMaterial()'));
  const surfBlk = src.slice(src.indexOf('surface(x, z)'), src.indexOf('dispose()'));
  const guardsOk = /Number\.isFinite\(camera\.fov\)/.test(updBlk) && /Number\.isFinite\(camera\.aspect\)/.test(updBlk) && /F\.R\s*>\s*0/.test(surfBlk);
  check('F324c_farfield_update_surface_guards', guardsOk, { guardsOk });
}

async function testModes() {
  const modes = await import(pathToFileURL(path.join(ROOT, 'aviation', 'src', 'modes.js')).href);
  const src = fs.readFileSync(path.join(ROOT, 'aviation', 'src', 'modes.js'), 'utf8');

  const w = modes.makeWorld({
    city: { ready: true, bounds: { minx: -100, maxx: 100, minz: -100, maxz: 100 }, H: () => NaN, collide: () => ({ hit: true }) },
    runway: { x: 0, z: 0, len: 100, wid: 20, y: NaN, heading: NaN },
  });
  const s1 = w.surface(NaN, 0);
  const s2 = w.surface(0, 0);
  const c1 = w.collide(NaN, 10, 0);
  check('F325a_modes_makeWorld_nan_guards',
    Number.isFinite(s1.y) && Number.isFinite(s2.y) && c1 === false,
    { s1, s2, c1 });

  const edgesGuard = /typeof\s+e\.has\s*===\s*'function'|inp\.edges\s*&&\s*typeof\s+inp\.edges\.has\s*===\s*'function'/.test(src);
  const velGuard = /o\.vel\s*&&\s*Number\.isFinite\(o\.vel\.x\)/.test(src);
  check('F325b_modes_edges_and_ship_vel_guard', edgesGuard && velGuard, { edgesGuard, velGuard });

  const dispGuard = /if\s*\(\s*!obj\s*\|\|\s*obj\._yzwDisposed\s*\)|disposed/.test(src) && /typeof\s+scene\.add\s*===\s*'function'/.test(src);
  check('F325c_modes_scene_and_dispose_guard', dispGuard, { dispGuard });
}

async function testSun() {
  const avSun = await import(pathToFileURL(path.join(ROOT, 'aviation', 'src', 'sun.js')).href);
  const phSun = await import(pathToFileURL(path.join(ROOT, 'physics', 'src', 'sun.js')).href);

  // F326a: aviation/src/sun.js empty frame {} must default to Ashdod (31.8, 34.65), NOT (0,0)
  const dt = Date.UTC(2026, 5, 21, 9, 0, 0);
  const ref = avSun.sunLocal(dt, { lat0: 31.8, lon0: 34.65, gamma: 0 });
  const emptyFr = avSun.sunLocal(dt, {});
  const nanFr = avSun.sunLocal(dt, { lat0: NaN, lon0: Infinity, gamma: NaN });
  check('F326a_av_sun_empty_nan_frame_fallback',
    Math.abs(emptyFr.elevation - ref.elevation) < 1e-6 && Math.abs(nanFr.elevation - ref.elevation) < 1e-6 && Number.isFinite(nanFr.dir.x),
    { refEl: ref.elevation, emptyEl: emptyFr.elevation, nanEl: nanFr.elevation });

  // F326b: physics/src/sun.js tzOffsetMinutes invalid timezone & huge epoch never throws
  let tzOk = false, tzErr = null, tz1 = null, tz2 = null;
  try {
    tz1 = phSun.tzOffsetMinutes(Date.UTC(2026, 5, 21, 9, 0, 0), 'Invalid/Timezone_XYZ');
    tz2 = phSun.tzOffsetMinutes(1e20, 'UTC');
    tzOk = Number.isFinite(tz1) && Number.isFinite(tz2);
  } catch (e) { tzErr = String(e && e.message || e); }
  check('F326b_phys_sun_tz_invalid_or_huge_no_throw', tzOk, { tz1, tz2, tzErr });

  // F326c: physics/src/sun.js sunTimes out-of-range year returns valid Date and finite local time
  let stOk = false, stErr = null, stRes = null;
  try {
    stRes = phSun.sunTimes(9999999, 6, 21, 31.8, 34.65);
    stOk = stRes && stRes.solarNoon instanceof Date && Number.isFinite(stRes.solarNoon.getTime()) && typeof stRes.local.solarNoon === 'string' && !/NaN/.test(stRes.local.solarNoon);
  } catch (e) { stErr = String(e && e.message || e); }
  check('F326c_phys_sun_sunTimes_extreme_year_guard', stOk, { stErr, local: stRes && stRes.local });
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
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.player, { timeout: 30000 });
    await page.waitForTimeout(1500);
    live = await page.evaluate(() => {
      const Y = window.YZW;
      return {
        mode: Y.mode ? Y.mode() : null,
        hasJet: Array.isArray(Y.modes) ? Y.modes.includes('jet') : true,
        faults: Array.isArray(Y && Y.faults) ? Y.faults.length : 0,
      };
    });
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh72_world_after.jpg' : 'dh72_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.faults === 0;
  check('LIVE_BROWSER_R72', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  await testCamera();
  await testFarField();
  await testModes();
  await testSun();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 72,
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
  console.log(`R72 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
