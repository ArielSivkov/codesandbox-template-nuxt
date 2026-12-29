/* אורות העיר הרחוקים בלילה (משוער: לא מיפוי של פנסים או חלונות אמיתיים). כיבוי: ?citylights=0.
 *
 * הבעיה: 30-atmo-lite מצייר פנסים רק עד 520 מ' מהדמות, ומשם העיר חשוכה – בצילומי הדמדומים היא שדה של נקודות אור.
 * מה יש כאן: שכבת THREE.Points אחת (קריאת ציור אחת, 0 משולשים, בלי טקסטורה, בלי אור אמיתי):
 *   · פנסי רחוב – נקודה כל 32 מ' לאורך הכבישים של האריחים הטעונים (הדרך = OSM; מיקום הנקודה, הגובה 8 מ' והמרווח = הנחה).
 *     מתחילות בדיוק היכן שהפנסים הקרובים דועכים (A.edge של atmo-lite, בערך 450 מ').
 *   · חלונות – מעט נקודות בבניינים של 4 קומות ומעלה, מ-650 מ' והלאה (קרוב יותר החזיתות עצמן מאירות). חלק החלונות הדולקים לפי שעה = העקומה של typology.js.
 * צבעים: נדגמו בצילומים של אריאל 23.11.2026 ‏17:09–17:10 ‏(photos/090.jpg, 096.jpg; כ-400 נקודות אור: כ-88% לבן-חם ‎#e3dcc2, השאר כתום ‎#fcd9a1 ולבן).
 * נדלק בהדרגה מגובה שמש ‎−2° ומלא ב-‎−6°; ביום השכבה מוסתרת (0 קריאות). נראה גם מלמעלה (userData.aerialKeep).
 */
(function () {
  'use strict';
  const WIN = typeof window !== 'undefined' ? window : globalThis;
  const S = Object.assign({ step: 32, h: 8, near: 450, win: 650, floors: 4, px: 2.7, max: 24000, elOn: -2, elFull: -6 }, WIN.YZCityLights || {});
  Object.assign(S, { pts: null, tiles: new Map(), dirty: false, n: 0, lamps: 0, wins: 0, k: 0, gen: 0 });
  try { WIN.YZCityLights = S; } catch (_) { /* frozen window */ }
  const clamp = (x, a, b) => (!Number.isFinite(x) ? a : x < a ? a : x > b ? b : x), smooth = x => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
  const rng = seed => { let s = (seed >>> 0) || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const LAMP = [[255, 230, 186], [255, 190, 116], [236, 240, 244]], WINC = [[255, 214, 150], [255, 232, 196], [255, 196, 128], [214, 226, 248]];   // תצוגה (sRGB), בלי מיפוי טונים
  // חלק החלונות הדולקים לפי שעה – אותה עקומה כמו mods/plugins/buildings/dept/typology.js (LIT; פרוצדורלי, אין מקור מדוד)
  const LIT = [[0, 0.22], [1, 0.14], [3, 0.07], [5, 0.08], [6, 0.18], [7, 0.20], [8, 0.10], [16, 0.10], [17, 0.25], [18, 0.45], [19, 0.60], [21, 0.65], [22, 0.55], [23, 0.38], [24, 0.22]];
  S.litAt = hour => { const h = clamp(hour, 0, 24); for (let i = 1; i < LIT.length; i++) if (h <= LIT[i][0]) { const [a, u] = LIT[i - 1], [b, v] = LIT[i]; return u + (v - u) * (h - a) / (b - a); } return LIT[0][1]; };
  S.nightAt = el => (Number.isFinite(el) ? smooth((S.elOn - el) / (S.elOn - S.elFull)) : 0);

  /** נקודות של אריח אחד: p = מיקום, c = צבע + סף הדלקה (0 = פנס, תמיד דולק; 1–255 = חלון). דטרמיניסטי לפי מפתח האריח. */
  function tilePoints(t, H) {
    const p = [], c = [], R = rng(hash(String(t.key || ''))); let lamps = 0, wins = 0;
    for (const r of t.roads || []) {
      if (!r || !r.p || r.p.length < 4) continue;
      const q = r.p, off = (Number.isFinite(r.w) ? r.w : 6) / 2 + 1.2; let next = S.step / 2, side = 1;
      for (let i = 0; i < q.length / 2 - 1; i++) {
        const ax = q[i * 2], az = q[i * 2 + 1], dx = q[i * 2 + 2] - ax, dz = q[i * 2 + 3] - az, L = Math.hypot(dx, dz); if (!(L > 0)) continue;
        for (; next <= L; next += S.step) {
          const x = ax + dx * next / L - dz / L * side * off, z = az + dz * next / L + dx / L * side * off, u = R(), k = LAMP[u < 0.82 ? 0 : u < 0.94 ? 1 : 2]; side = -side;
          p.push(x, Math.max(0, H(x, z)) + S.h, z); c.push(k[0], k[1], k[2], 0); lamps++;
        }
        next -= L;
      }
    }
    for (const b of t.blds || []) {
      if (!b || !(b.floors >= S.floors) || b.ind || !b.p || !(b.n >= 3) || !(b.h > 0)) continue;
      const m = clamp(Math.round((b.per || 60) * b.floors / 300), 2, 7), fh = b.h / b.floors;
      for (let j = 0; j < m; j++) {
        const i = Math.min(b.n - 1, Math.floor(R() * b.n)), i2 = (i + 1) % b.n, f = 0.15 + 0.7 * R(), x = b.p[i * 2] + (b.p[i2 * 2] - b.p[i * 2]) * f, z = b.p[i * 2 + 1] + (b.p[i2 * 2 + 1] - b.p[i * 2 + 1]) * f;
        const ox = x - b.cx, oz = z - b.cz, o = Math.hypot(ox, oz) || 1, k = WINC[Math.min(3, Math.floor(R() * 4))];
        p.push(x + ox / o * 0.6, b.base + (Math.floor(R() * b.floors) + 0.55) * fh, z + oz / o * 0.6); c.push(k[0], k[1], k[2], 1 + Math.floor(R() * 254)); wins++;
      }
    }
    return { p: new Float32Array(p), c: new Uint8Array(c), n: c.length / 4, lamps, wins };
  }
  S.tilePoints = tilePoints;   // לבדיקה (integration/tools/test-evening.js)

  const VS = `attribute vec4 aC; uniform vec2 uP; uniform vec3 uR; uniform float uK, uLit, uPx; varying vec4 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = length(mv.xyz), dp = distance(position.xz, uP), w = step(0.002, aC.a);
  float k = uK * mix(smoothstep(uR.x * 0.75, uR.x, dp), smoothstep(uR.y * 0.75, uR.y, d) * (1.0 - smoothstep(uLit - 0.02, uLit + 0.02, aC.a)), w) * (1.0 - smoothstep(uR.z * 0.72, uR.z, dp));
  vC = vec4(aC.rgb, k * mix(0.95, 0.62, w));
  gl_Position = projectionMatrix * mv; gl_PointSize = uPx * mix(1.0, 0.8, w) * clamp(700.0 / d, 0.75, 1.3);
  if (k < 0.01) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);   // כבוי: מחוץ למסך
}`;
  const FS = 'varying vec4 vC; void main() { vec2 p = gl_PointCoord - 0.5; float r = dot(p, p) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC.rgb, vC.a * (1.0 - 0.5 * r)); }';

  function merge() {
    const g = S.pts.geometry, P = g.attributes.position, C = g.attributes.aC, all = [...S.tiles.values()].filter(Boolean); let n = 0;
    const put = (win, room) => {   // פנסים קודם (המרווח ביניהם נשמר), ואז חלונות במקום שנשאר – בדילול אחיד כשאין מקום לכולם
      const sum = all.reduce((a, o) => a + (win ? o.wins : o.lamps), 0), stride = Math.max(1, Math.ceil(sum / Math.max(1, room))), n0 = n; let k = 0;
      for (const o of all) for (let i = win ? o.lamps : 0, e = win ? o.n : o.lamps; i < e; i++) { if (k++ % stride || n >= S.max) continue; P.array.set(o.p.subarray(i * 3, i * 3 + 3), n * 3); C.array.set(o.c.subarray(i * 4, i * 4 + 4), n * 4); n++; }
      return n - n0;
    };
    S.lamps = put(false, S.max); S.wins = put(true, S.max - n);
    P.needsUpdate = C.needsUpdate = true; g.setDrawRange(0, n); S.n = n; S.dirty = false;
  }
  function hourIL(world) { const d = world.clock && world.clock.date; if (!d) return 20; try { const off = world.G27.SIM.israelOffsetMin(d); return (((+d / 60000 + off) / 60) % 24 + 24) % 24; } catch (_) { return d.getHours() + d.getMinutes() / 60; } }
  function free() {
    const p = S.pts; S.pts = null; S.tiles.clear(); S.n = S.lamps = S.wins = 0; S.k = 0; if (!p) return;
    try { if (p.parent) p.parent.remove(p); } catch (_) {} try { p.geometry.dispose(); } catch (_) {} try { p.material.dispose(); } catch (_) {}
  }
  if (typeof YZW === 'undefined' || !YZW.register) return;
  try {
    YZW.register({
      id: 'citylights', name: 'אורות העיר הרחוקים (משוער)', dept: 'integration → atmosphere', order: 31,
      init(world, api) {
        if (!world || !world.data || !api || typeof THREE === 'undefined' || typeof THREE.Points !== 'function' || typeof THREE.ShaderMaterial !== 'function') return;
        free(); const gen = ++S.gen, g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S.max * 3), 3)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(S.max * 4), 4, true)); g.setDrawRange(0, 0);
        const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
          uniforms: { uP: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector3(S.near, S.win, 1000) }, uK: { value: 0 }, uLit: { value: 0.5 }, uPx: { value: S.px } } });
        S.pts = new THREE.Points(g, m); S.pts.name = 'yz-city-lights'; S.pts.frustumCulled = false; S.pts.renderOrder = 2; S.pts.visible = false; S.pts.userData.aerialKeep = true;
        const root = api.group(); root.userData.aerialKeep = true; root.add(S.pts);
        api.eachTile((t, kind) => { if (gen !== S.gen || !t || !t.key || kind === 'lod') return; if (kind === 'remove') S.tiles.delete(t.key); else S.tiles.set(t.key, null); S.dirty = true; });
      },
      update(dt, world) {
        const o = S.pts; if (!o || !world || !world.sun) return;
        S.k = S.nightAt(world.sun.elevation); if (S.k <= 0.01) { o.visible = false; return; }
        if (S.dirty) {   // נבנה רק בלילה, עד 3 אריחים בפריים
          let left = 3; for (const [key, v] of S.tiles) if (!v) { if (!left--) break; const t = world.data.tiles.get(key); S.tiles.set(key, t && (t.roads || t.blds) ? tilePoints(t, world.data.H) : { p: new Float32Array(0), c: new Uint8Array(0), n: 0, lamps: 0, wins: 0 }); }
          if (left >= 0) merge();
        }
        const U = o.material.uniforms, P = world.player && world.player.pos, A = WIN.YZAtmoLite, on = !!(A && A.root && A.root.visible && A.lamps && A.lamps.visible && A.cnt), W = world.data.W;
        if (P) U.uP.value.set(P.x, P.z);
        const fog = world.scene && world.scene.fog, haze = fog && Number.isFinite(fog.far) ? fog.far * 1.8 : 1e6;   // אור נראה רחוק יותר מבניין, אבל לא דרך ערפל כבד
        U.uR.value.set(on ? Math.min(S.near + 70, A.edge || S.near) : 1, S.win, Math.min(haze, Math.max(600, W && Number.isFinite(W.radius) ? W.radius : 1000)));   // הפנסים הקרובים מוסתרים מלמעלה (מעל 700 מ') – אז הנקודות מתחילות מאפס
        U.uK.value = S.k; U.uLit.value = S.litAt(hourIL(world)); U.uPx.value = S.px * (world.renderer && world.renderer.getPixelRatio ? world.renderer.getPixelRatio() : 1);
        o.visible = S.n > 0;
      },
      dispose() { S.gen++; free(); },
    });
  } catch (_) {}
})();
