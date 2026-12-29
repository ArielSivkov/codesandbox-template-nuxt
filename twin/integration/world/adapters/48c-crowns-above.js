/* 48c-crowns-above — צמרות העצים במבט מלמעלה. מעל 700 מ' מצב העין הגדולה מסתיר את כל הצמחייה (40-dev aerialHide), והעיר נראית בלי עץ אחד.
 * כאן: כל העצים של האריחים הטעונים כשכבת THREE.Points אחת (קריאת ציור אחת, אפס משולשים) — עיגול ירוק כהה עמום בגודל הצמרת במטרים.
 * המיקומים, המינים והגבהים באים ממחלקת הצמחייה (veg.plantsNear) ולכן משוערים כמו שם. גם הצבע משוער: צבע העלים של המין,
 * מעומעם בעין לירוק כהה. לא הייתה תמונה מהאוויר להשוואה.
 * נראה רק במצב dev ורק מעל ~600 מ' (מופיע בהדרגה 560→700, במקום שבו כרטיסי העצים נעלמים). כיבוי: ?crowns=0
 */
(function () {
  'use strict';
  const ALT0 = 560, ALT1 = 700, MIN_CROWN = 2.2, KEEP = 0.86;   // KEEP: הצמרת הנראית קצת צרה מתיבת המודל
  const l1 = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const lin = hex => { const n = parseInt(String(hex || '#5a7a3a').replace('#', ''), 16); return Number.isFinite(n) ? [l1((n >> 16 & 255) / 255), l1((n >> 8 & 255) / 255), l1((n & 255) / 255)] : [0.1, 0.19, 0.04]; };
  /** צבע צמרת: צבע העלים של המין, מעומעם לזית כהה (משוער). u = 0..1 שונות בין עצים; leaf = כמות העלווה בחודש (נשירים בחורף: אפור-חום) */
  function crownColor(leafHex, u, leaf) {
    const c = lin(leafHex), M = [0.100, 0.122, 0.055], k = 0.64 + 0.38 * u, f = Number.isFinite(leaf) ? Math.max(0, Math.min(1, leaf)) : 1, B = [0.165, 0.140, 0.100];
    return [0, 1, 2].map(i => { const g = (c[i] * 0.45 + M[i] * 0.65) * k; return B[i] * 0.9 + (g - B[i] * 0.9) * (0.25 + 0.75 * f); });
  }
  /** מידע לכל מין: רוחב צמרת ביחס לגובה + האם מצוירת (גמדיים ודשא — לא) */
  function speciesInfo(species, models) {
    const m = new Map();
    for (let i = 0; i < species.length; i++) { const s = species[i], b = models && models[i]; const H = b && b.H > 0 ? b.H : 8, w = b && b.box && b.box.w > 0 ? b.box.w : H * 0.8; m.set(s.code, { skip: s.arch === 'dwarf' || s.arch === 'tussock', ratio: w / H * KEEP, leafC: s.leaf_c, leaf: s.leaf }); }
    return m;
  }
  /** צמחים של אריח אחד → מערכים שטוחים (x, y, z, קוטר, r, g, b, זרע) */
  function pack(plants, info, bounds, H, month) {
    const out = [];
    for (const p of plants) {
      if (bounds && (p.x < bounds[0] || p.x >= bounds[2] || p.z < bounds[1] || p.z >= bounds[3])) continue;
      const s = info.get(p.code); if (!s || s.skip) continue; const d = p.h * s.ratio; if (!(d >= MIN_CROWN)) continue;
      const u = Math.abs(Math.sin(p.x * 12.9898 + p.z * 78.233) * 43758.5453) % 1, leaf = Array.isArray(s.leaf) ? s.leaf[month] : 1, c = crownColor(s.leafC, u, leaf), g = H ? H(p.x, p.z) : 0;
      out.push(p.x, (Number.isFinite(g) ? Math.max(0, g) : 0) + p.h * 0.62, p.z, d * (0.55 + 0.45 * Math.min(1, leaf + 0.2)), c[0], c[1], c[2], u);
    }
    return new Float32Array(out);
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = Object.freeze({ crownColor, speciesInfo, pack, ALT0, ALT1, MIN_CROWN }); return; }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function' || typeof window === 'undefined') return;

  const VS = `
attribute float aD; attribute vec4 aC; uniform float uPx, uIn; varying vec4 vC; varying float vA, vS;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  float px = aD * 1.4 * uPx * projectionMatrix[1][1] / max(gl_Position.w, 1.0), q = max(px, 2.0);   // 1.4: מקום לצל קטן ליד הצמרת
  gl_PointSize = q; vA = uIn * min(1.0, (px * px) / (q * q) * 1.25); vC = aC; vS = smoothstep(3.0, 10.0, px);
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;
  const FS = `
uniform vec3 uSunV, uSunC, uHemi; uniform float uShade; varying vec4 vC; varying float vA, vS;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = (gl_PointCoord * 2.0 - 1.0) * 1.4; q.y = -q.y;
  float an = atan(q.y, q.x) + vC.a * 6.283, r = length(q) * (1.0 + 0.07 * sin(an * 5.0) + 0.05 * sin(an * 9.0 + 2.0));
  float a = 1.0 - smoothstep(0.80, 1.02, r); vec3 n = vec3(q, sqrt(max(0.05, 1.0 - r * r)));
  vec3 col = vC.rgb * (1.30 - 0.30 * vS) * (uHemi * (0.72 + 0.28 * n.z) + uSunC * max(dot(n, uSunV), 0.0)) * RECIPROCAL_PI;
  float s = (1.0 - smoothstep(0.75, 1.10, length(q + uSunV.xy * 0.42))) * uShade * vS * (1.0 - a);   // צל מגע בצד הנגדי לשמש
  float al = a + s; if (al * vA < 0.02) discard;
  gl_FragColor = vec4(col * (a / max(al, 1e-3)), al * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
  const S = { pts: null, grp: null, mat: null, info: null, tiles: new Map(), fed: new Set(), dirty: false, t: 0, veg: null, on: false, cap: 0, stats: { points: 0, tiles: 0, builds: 0, ms: 0 } };
  try { window.YZCrowns = S; } catch (_) {}
  const size = { v: null };
  function merge() {
    let n = 0; for (const a of S.tiles.values()) n += a.length / 8;
    const g = S.pts.geometry; if (n > S.cap) { g.dispose(); S.cap = Math.ceil(n * 1.3) + 256; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S.cap * 3), 3)); g.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(S.cap), 1)); g.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(S.cap * 4), 4)); }
    if (S.cap) { const P = g.attributes.position, D = g.attributes.aD, C = g.attributes.aC; let k = 0;
      for (const a of S.tiles.values()) for (let i = 0; i < a.length; i += 8, k++) { P.array[k * 3] = a[i]; P.array[k * 3 + 1] = a[i + 1]; P.array[k * 3 + 2] = a[i + 2]; D.array[k] = a[i + 3]; C.array[k * 4] = a[i + 4]; C.array[k * 4 + 1] = a[i + 5]; C.array[k * 4 + 2] = a[i + 6]; C.array[k * 4 + 3] = a[i + 7]; }
      P.needsUpdate = D.needsUpdate = C.needsUpdate = true; }
    g.setDrawRange(0, n); S.stats.points = n; S.stats.tiles = S.tiles.size; S.stats.builds++; S.dirty = false;
  }
  function sync(world, veg, keys, fed, maxTiles) {   // אריחים שנוספו/הוסרו; כמה בכל פריים, כדי לא לעצור את התמונה
    const W = world.data.W; let done = 0;
    for (const k of S.tiles.keys()) if (!keys.has(k) || !W.tiles.has(k)) { S.tiles.delete(k); S.fed.delete(k); S.dirty = true; }
    const month = (veg.date instanceof Date ? veg.date : new Date()).getMonth();
    for (const k of keys) { const f = !!(fed && fed.has(k)); if (S.tiles.has(k) && (!f || S.fed.has(k))) continue; if (done >= maxTiles) return false;   // fed: עצי הרחוב נמסרו לאריח מאוחר (fillSlots) → אורזים רק אותו מחדש
      const p = String(k).split('_').map(Number), x0 = p[0] * 1000 - W.OX, z0 = -((p[1] + 1) * 1000 - W.OY); if (!Number.isFinite(x0) || !Number.isFinite(z0)) continue;
      S.tiles.set(k, pack(veg.plantsNear(x0 + 500, z0 + 500, 708), S.info, [x0, z0, x0 + 1000, z0 + 1000], W.H, month)); if (f) S.fed.add(k); S.dirty = true; done++; }
    return true;
  }
  YZW.register({
    id: 'crowns', name: 'צמרות עצים במבט מלמעלה (מיקום וצבע משוערים)', dept: 'integration (olam)', order: 48.3, late: true, deferBoot: true,
    init(world, api) {
      if (!world || !api || typeof api.group !== 'function' || typeof THREE === 'undefined' || typeof THREE.Points !== 'function') return;
      S.grp = api.group(); S.grp.userData.aerialKeep = true; S.grp.visible = false; size.v = new THREE.Vector2();
      S.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uPx: { value: 400 }, uIn: { value: 0 }, uShade: { value: 0.34 }, uSunV: { value: new THREE.Vector3(0, 0, 1) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uHemi: { value: new THREE.Color(1, 1, 1) } }]) });
      S.pts = new THREE.Points(new THREE.BufferGeometry(), S.mat); S.pts.name = 'crowns-above'; S.pts.frustumCulled = false; S.pts.matrixAutoUpdate = false; S.pts.renderOrder = 1; S.pts.geometry.setDrawRange(0, 0); S.grp.add(S.pts);
    },
    update(dt, world) {
      if (!S.pts || !world) return;
      const v = window.YZFar && window.YZFar.view, V = window.YZVeg, veg = V && V.veg, on = !!(world.player && world.player.mode === 'dev' && v && v.alt > ALT0 && veg && typeof veg.plantsNear === 'function');
      if (!on) { if (S.on) { S.on = false; S.grp.visible = false; } return; }
      const t0 = performance.now(); if (S.veg !== veg) { S.veg = veg; S.info = speciesInfo(veg.species, veg.models); S.tiles.clear(); S.fed.clear(); S.dirty = true; }
      S.t -= Number.isFinite(dt) ? dt : 0.02;
      const all = sync(world, veg, V.keys, V.fed, 2);
      if (S.dirty && (all || S.t <= 0)) { S.t = 0.5; merge(); }
      const root = world.data.W.root; S.on = true; S.grp.visible = !!(root && root.visible) && S.stats.points > 0;
      const U = S.mat.uniforms, h = world.hemi, s = world.sunLight, cam = world.camera; world.renderer.getDrawingBufferSize(size.v); U.uPx.value = size.v.y * 0.5;
      const k = Math.max(0, Math.min(1, (v.alt - ALT0) / (ALT1 - ALT0))); U.uIn.value = k * k * (3 - 2 * k);
      if (h) U.uHemi.value.copy(h.color).lerp(h.groundColor, 0.2).multiplyScalar(h.intensity);
      if (s) { U.uSunC.value.copy(s.color).multiplyScalar(s.visible === false ? 0 : s.intensity); if (s.target) { U.uSunV.value.copy(s.position).sub(s.target.position).normalize().transformDirection(cam.matrixWorldInverse); } }
      S.stats.ms = +(performance.now() - t0).toFixed(2);
    },
    dispose() {
      if (S.pts) { try { S.pts.geometry.dispose(); S.mat.dispose(); if (S.pts.parent) S.pts.parent.remove(S.pts); } catch (_) {} }
      S.pts = S.mat = S.grp = S.veg = S.info = null; S.tiles.clear(); S.fed.clear(); S.cap = 0; S.on = false; S.dirty = false; S.stats.points = 0; S.stats.builds = 0;
    },
  });
})();
