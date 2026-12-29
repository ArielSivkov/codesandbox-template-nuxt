/* 67-globe.js — קומה 1 של המנוע הגלובלי: כדור הארץ → ישראל → העיר (גדוד בנייה – כדור הארץ, ESH27, 23.11.2026)
 *
 * מה זה: במצב "העין הגדולה", כשמתרחקים מעבר לתקרה (6 ק"מ) וממשיכים להתרחק (גלגלת / צביטה / ▼), או בכפתור "🌍 כדור",
 * עוברים לכדור ארץ עם יום/לילה אמיתי לפי השעון האחד של העולם (world.clock.date → נקודת התת־שמש מ-SIM.sunPosition, NOAA).
 * ישראל ונקודת היציאה (אשדוד) מסומנות. הקשה על ישראל / צביטה פנימה / "🏙 לעיר" → טיסה חלקה חזרה, נחיתה בעין הגדולה.
 * הקשה על נקודה בישראל שבתוך תחום העולם הטעון → נוחתים שם (ולא בנקודת היציאה).
 *
 * בלי לשבור את העולם: מצב 'overlay' של המארח → העולם מושהה ולא מצויר; הכדור הוא סצנה + מצלמה + WebGLRenderer נפרדים על
 * קנבס משלו מעל העולם (render של three מוגדר על המופע ולא על ה-prototype, והעטיפה של המארח מריצה את המודולים שוב כשמושהה –
 * לכן הקשר WebGL שני, קטן, רק כל זמן שהכדור פתוח). ביציאה: dispose לכל הגאומטריות, החומרים והטקסטורות + forceContextLoss
 * והסרת הקנבס. כשהכדור לא בשימוש – אין אובייקט אחד שלו בזיכרון, ועדכון לכל פריים ≈ בדיקה אחת.
 *
 * חוזה קואורדינטות (שלב א' של המנוע הגלובלי: כדור / עיר / רחוב):
 *   WGS84 (lat, lon מעלות) ⇄ כדור: v = R·(cosλcosφ, sinφ, −sinλcosφ) — מסגרת three של SphereGeometry + מרקם equirect.
 *   הכדור עגול (R = 6371 ק"מ, יחידות ק"מ) — לתצוגה בלבד, לא למדידה. מדידה = ITM/WGS84 דרך js/itm.js (הלמרט 7 פרמטרים).
 *   ENU מקומי בנקודה: e = (−sinλ, 0, −cosλ), n = (−sinφcosλ, cosφ, sinφsinλ), u = v/|v|.
 *   רשת ישראל = מתאם: סצנה (x מזרח, z דרום) → toITM (מסגרת הדגימה) → +sampleOffset → ITM אמיתי → itmToWgs84 → כדור. ובחזרה.
 *
 * טקסטורות: mods/globe/ (מקור ורישיון – mods/globe/SOURCE.md). איכות חסכונית → 1k (127KB), אחרת 2k (450KB).
 * ?globe=1 – פותחים ישר בכדור (לבדיקות/צילומים). ?globe=0 – המודול כבוי.
 */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, RE = 6371;   // ק"מ

  // ------------------------------------------------------------------ מתמטיקה טהורה (נבדקת ב-Node: twin/integration/tools/test-globe.js)
  const MATH = Object.freeze({
    RE_KM: RE,
    ll2v(lat, lon, r = 1) { lat = Number.isFinite(lat) ? lat : 0; lon = Number.isFinite(lon) ? lon : 0; r = Number.isFinite(r) ? r : 1; const p = lat * D2R, l = lon * D2R; return [r * Math.cos(l) * Math.cos(p), r * Math.sin(p), -r * Math.sin(l) * Math.cos(p)]; },
    v2ll(x, y, z) { if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return { lat: 0, lon: 0, r: 0 }; const r = Math.hypot(x, y, z); if (!Number.isFinite(r) || r < 1e-12) return { lat: 0, lon: 0, r: 0 }; return { lat: Math.asin(Math.max(-1, Math.min(1, y / r))) * R2D, lon: Math.atan2(-z, x) * R2D, r }; },
    enu(lat, lon) { lat = Number.isFinite(lat) ? lat : 0; lon = Number.isFinite(lon) ? lon : 0; const p = lat * D2R, l = lon * D2R;
      return { e: [-Math.sin(l), 0, -Math.cos(l)], n: [-Math.sin(p) * Math.cos(l), Math.cos(p), Math.sin(p) * Math.sin(l)], u: [Math.cos(l) * Math.cos(p), Math.sin(p), -Math.sin(l) * Math.cos(p)] }; },
    gcKm(a, b) { if (!a || !b || !Number.isFinite(a.lat) || !Number.isFinite(a.lon) || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) return 0; const p1 = a.lat * D2R, p2 = b.lat * D2R, dl = (b.lon - a.lon) * D2R;   // haversine על הכדור העגול
      const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 2 * RE * Math.asin(Math.min(1, Math.sqrt(Math.max(0, h)))); },
    /** נקודת התת־שמש מתוך SIM.sunPosition (NOAA): רוחב = נטיית השמש; אורך = איפה שהשעה הסולרית האמיתית 12:00 */
    subsolar(date, SIM) { const d = (date instanceof Date && Number.isFinite(date.getTime())) ? date : new Date(Date.UTC(2026, 5, 21, 12, 0, 0));
      if (!SIM || typeof SIM.sunPosition !== 'function') return { lat: 0, lon: 0 };
      let s; try { s = SIM.sunPosition(d, 0, 0); } catch (_) { return { lat: 0, lon: 0 }; }
      if (!s || typeof s !== 'object') return { lat: 0, lon: 0 };
      const utcMin = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
      let lon = (720 - utcMin - (Number.isFinite(s.eot) ? s.eot : 0)) / 4; lon = ((lon + 540) % 360 + 360) % 360 - 180; return { lat: Number.isFinite(s.declination) ? s.declination : 0, lon }; },
    /** קרן מול כדור ברדיוס R סביב הראשית → t הקרוב או null */
    raySphere(o, d, R) { if (!o || !d || !Number.isFinite(R) || R <= 0 || !Number.isFinite(o[0]) || !Number.isFinite(o[1]) || !Number.isFinite(o[2]) || !Number.isFinite(d[0]) || !Number.isFinite(d[1]) || !Number.isFinite(d[2])) return null; const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - R * R, h = b * b - c; if (!Number.isFinite(h) || h < 0) return null; const t = -b - Math.sqrt(h); return t > 0 ? t : null; },
    /** האם נקודה על פני הכדור (p) גלויה מעל האופק ממצלמה (cam) ברדיוס R */
    isHorizonVisible(p, cam, R = RE) {
      if (!p || !cam || !Number.isFinite(R) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2]) || !Number.isFinite(cam[0]) || !Number.isFinite(cam[1]) || !Number.isFinite(cam[2])) return false;
      const rp = Math.hypot(p[0], p[1], p[2]), rc = Math.hypot(cam[0], cam[1], cam[2]);
      if (!Number.isFinite(rp) || !Number.isFinite(rc) || rp < 1e-12 || rc < 1e-12) return false;
      const cosAng = (p[0] * cam[0] + p[1] * cam[1] + p[2] * cam[2]) / (rp * rc);
      return cosAng > Math.min(1, R / rc);
    },
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = MATH;
  let _search = '';
  try { _search = root && root.location && typeof root.location.search === 'string' ? root.location.search : ''; } catch (_) { _search = ''; }
  if (!root || !root.YZW || typeof root.YZW.register !== 'function' || /[?&]globe=0\b/.test(_search)) return;

  const qs = (() => { try { return new URLSearchParams(root.location ? root.location.search : ''); } catch (_) { return new URLSearchParams(''); } })();
  const ISRAEL = { lat: 31.4, lon: 35.0 };
  const ENTER_KM = 700, BACK_KM = 650, MIN_KM = 250;   // מרחקים מפני הקרקע (ק"מ); מבט הבית מחושב לפי יחס המסך
  const HOME = { lat: 25, lon: 31 };
  const wrapLon = x => Number.isFinite(x) ? ((((x + 180) % 360) + 360) % 360 - 180) : 0;
  function homeKm() { const w = Math.max(1, innerWidth || 1), hh = Math.max(1, innerHeight || 1), a = w / hh, v = 42 * D2R / 2, h = Math.atan(Math.tan(v) * Math.min(1, a)); return RE / Math.sin(Math.max(1e-3, h * 0.9)) - RE; }   // כל הכדור נכנס ברוחב המסך (טלפון לאורך: ~37 אלף ק"מ)
  const maxKm = () => homeKm() * 1.8;
  const S = { on: false, built: false, buildGen: 0, W: null, scene: null, cam: null, U: null, earth: null, objs: [], tex: [],
    C: { lat: ISRAEL.lat, lon: ISRAEL.lon, dist: 20000 }, fly: null, fade: { a: 0, b: 0, t: 1, dur: 0.3, cb: null },
    origin: null, ptr: new Map(), gest: null, intent: { wheel: 0, wheelT: 0, pinch0: 0, hold: 0 }, ui: {}, stats: { calls: 0, tris: 0, frames: 0, ms: 0, buildMs: 0 }, busy: false, labels: [], ivs: [], tos: [] };
  const $ = id => document.getElementById(id);
  const dev = () => root.YZDev && root.YZDev.D;
  const eio = t => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

  // ------------------------------------------------------------------ סצנה ⇄ WGS84 (רשת ישראל כמתאם)
  function sceneToLL(x, z) { if (!Number.isFinite(x) || !Number.isFinite(z)) return null; const c = S.W && S.W.coords; if (!c || !c.toITM || !c.itmToWgs84) return null; const s = c.toITM(x, z); if (!s || !Number.isFinite(s.E) || !Number.isFinite(s.N)) return null; const o = c.sampleOffset || { dE: 0, dN: 0 }; const ll = c.itmToWgs84(s.E + (Number.isFinite(o.dE) ? o.dE : 0), s.N + (Number.isFinite(o.dN) ? o.dN : 0)); return (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lon)) ? ll : null; }
  function llToScene(lat, lon) { if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null; const c = S.W && S.W.coords; if (!c || !c.wgs84ToItm || !c.fromRealITM) return null; const t = c.wgs84ToItm(lat, lon); if (!t || !Number.isFinite(t.E) || !Number.isFinite(t.N)) return null; return c.fromRealITM(t.E, t.N); }
  function inBounds(p) { const B = S.W && S.W.data && S.W.data.bounds; return !!(p && B && Number.isFinite(p.x) && Number.isFinite(p.z) && p.x >= B.minx && p.x <= B.maxx && p.z >= B.minz && p.z <= B.maxz); }

  // ------------------------------------------------------------------ בנייה (רק כשנכנסים) ושחרור (ביציאה)
  function labelSprite(text, color) {
    const cv = document.createElement('canvas'), dpr = 2, fs = 15 * dpr, ctx = cv.getContext('2d'), font = `700 ${fs}px Heebo,"Noto Sans Hebrew",system-ui,sans-serif`; ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width + 18 * dpr), h = Math.ceil(fs * 1.7); cv.width = w; cv.height = h;
    const c2 = cv.getContext('2d'); c2.font = font; c2.direction = 'rtl'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
    c2.fillStyle = 'rgba(8,12,22,.72)'; const r = h / 2; c2.beginPath(); c2.moveTo(r, 0); c2.lineTo(w - r, 0); c2.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2); c2.lineTo(r, h); c2.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); c2.fill();
    c2.fillStyle = color; c2.fillText(text, w / 2, h / 2 + dpr);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; S.tex.push(t);
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true }));
    m.userData.px = [w / dpr, h / dpr]; m.renderOrder = 5; return m;
  }
  function build(lowTier) {
    const t0 = performance.now(), T = THREE;
    const cv = document.createElement('canvas'); cv.id = 'yzGlobeCv'; cv.setAttribute('aria-label', 'כדור הארץ'); document.body.appendChild(cv);
    const R = new T.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(S.W.renderer.getPixelRatio(), lowTier ? 1 : 1.15)); R.setSize(innerWidth, innerHeight, false); R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.NoToneMapping;
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('wheel', onWheel, { passive: true }); S.R = R; S.cv = cv;
    const scene = new T.Scene(); scene.background = new T.Color(0x02040a);
    const cam = new T.PerspectiveCamera(42, 1, 10, 200000);
    const U = { day: { value: null }, night: { value: null }, sunDir: { value: new T.Vector3(1, 0, 0) }, camPos: { value: new T.Vector3() }, lightsGain: { value: 1.5 } };
    // shader של national-v1 (js/app.js) בלי שכבת הסקירה האזורית: יום/לילה, ברק ים, אורות עיר, רצועת שקיעה, שוליים כחולים, Reinhard
    const mat = new T.ShaderMaterial({ uniforms: U,
      vertexShader: 'varying vec3 vN; varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vN = normalize(position); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform sampler2D day, night; uniform vec3 sunDir, camPos; uniform float lightsGain; varying vec3 vN; varying vec2 vUv; varying vec3 vW;
        vec3 toLin(vec3 c){ return pow(c, vec3(2.2)); }
        void main(){
          vec3 n = normalize(vN); float d = dot(n, sunDir);
          vec3 dc = toLin(texture2D(day, vUv).rgb), nc = toLin(texture2D(night, vUv).rgb);
          float dayF = smoothstep(-0.06, 0.10, d);
          float ocean = smoothstep(0.02, 0.10, dc.b - max(dc.r, dc.g));
          vec3 V = normalize(camPos - vW); vec3 R = reflect(-sunDir, n);
          float spec = pow(max(dot(R, V), 0.0), 60.0) * 0.6 * ocean;
          vec3 lit = dc * (0.03 + 1.15 * max(d, 0.0)) + vec3(1.0, 0.9, 0.75) * spec * dayF;
          float lights = max(nc.r + nc.g - 1.25 * nc.b, 0.0);
          vec3 nightCol = dc * 0.02 + vec3(1.0, 0.70, 0.36) * lights * 3.6 * lightsGain;
          vec3 col = mix(nightCol, lit, dayF);
          col += vec3(1.0, 0.42, 0.16) * 0.028 * exp(-pow(d / 0.025, 2.0)) * (1.0 - dayF * 0.5);
          float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
          col += vec3(0.30, 0.55, 1.0) * rim * 0.35 * smoothstep(-0.25, 0.4, d);
          col = col / (1.0 + col);
          gl_FragColor = vec4(pow(col, vec3(1.0/2.2)), 1.0);
        }` });
    const seg = lowTier ? [64, 32] : [96, 48];
    const earth = new T.Mesh(new T.SphereGeometry(RE, seg[0], seg[1]), mat); scene.add(earth);
    const atmo = new T.Mesh(new T.SphereGeometry(RE * 1.028, 64, 32), new T.ShaderMaterial({ uniforms: { sunDir: U.sunDir, camPos: U.camPos }, side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform vec3 sunDir, camPos; varying vec3 vW;
        void main(){ vec3 V = normalize(vW - camPos); vec3 n = normalize(vW); float b = dot(V, -n);
          float a = pow(clamp(1.0 - abs(b) * 4.0, 0.0, 1.0), 2.2); float s = dot(n, sunDir);
          vec3 c = mix(vec3(1.0, 0.45, 0.2), vec3(0.35, 0.62, 1.0), smoothstep(-0.15, 0.3, s)) * smoothstep(-0.35, 0.05, s);
          gl_FragColor = vec4(c * a * 1.25, 1.0); }` }));
    scene.add(atmo);
    // כוכבים: שדה סינתטי (לא קטלוג!), זרע קבוע – קריאת ציור אחת
    { let sd = 27; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const n = 700, p = new Float32Array(n * 3), c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u), k = 0.25 + 0.75 * rnd() ** 3; p.set([s * Math.cos(th) * 150000, u * 150000, s * Math.sin(th) * 150000], i * 3); c.set([k, k, k * (0.9 + 0.2 * rnd())], i * 3); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3));
      scene.add(new T.Points(g, new T.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }))); }
    // סימונים: ישראל + נקודת היציאה (אשדוד) — נקודות זוהרות + תוויות
    const o = S.origin, ptsG = new T.BufferGeometry();
    ptsG.setAttribute('position', new T.Float32BufferAttribute([...MATH.ll2v(ISRAEL.lat, ISRAEL.lon, RE * 1.002), ...MATH.ll2v(o.lat, o.lon, RE * 1.002)], 3));
    ptsG.setAttribute('color', new T.Float32BufferAttribute([0.55, 0.8, 1.0, 1.0, 0.78, 0.3], 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; { const c = dot.getContext('2d'); c.fillStyle = '#fff'; c.beginPath(); c.arc(16, 16, 11, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 4; c.stroke(); }
    const dt = new T.CanvasTexture(dot); S.tex.push(dt);
    const pts = new T.Points(ptsG, new T.PointsMaterial({ size: 11, sizeAttenuation: false, vertexColors: true, depthWrite: false, transparent: true, map: dt, alphaTest: 0.1 })); pts.renderOrder = 4; scene.add(pts);
    const lI = labelSprite('ישראל', '#cfe3ff'); lI.position.fromArray(MATH.ll2v(ISRAEL.lat + 1.2, ISRAEL.lon + 1.6, RE * 1.01)); lI.center.set(0, 0.5);
    const lA = labelSprite(o.name, '#ffd08a'); lA.position.fromArray(MATH.ll2v(o.lat, o.lon, RE * 1.01)); lA.center.set(1.08, 0.5);
    scene.add(lI, lA); S.labels = [lI, lA];
    // טקסטורות
    const myGen = ++S.buildGen;
    const dir = 'mods/globe/', sz = lowTier ? '1k' : '2k', L = new T.TextureLoader();
    const ld = (k, url) => L.load(url, t => { if (myGen !== S.buildGen || !S.built) { t.dispose(); return; } t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; U[k].value = t; t.needsUpdate = true; }, undefined, () => { if (myGen === S.buildGen && S.built) YZW.notice('🌍 טקסטורת כדור לא נטענה: ' + url, { ms: 3000 }); });
    ld('day', dir + 'earth_day_' + sz + '.jpg'); ld('night', dir + 'earth_night_' + sz + '.jpg');
    S.stats.tex = sz;
    Object.assign(S, { scene, cam, U, earth, built: true }); S.stats.buildMs = Math.round(performance.now() - t0);
  }
  function teardown() {
    S.buildGen++;
    if (!S.built) return;
    try {
      if (S.scene && typeof S.scene.traverse === 'function') {
        S.scene.traverse(n => {
          if (!n) return;
          try { if (n.geometry && typeof n.geometry.dispose === 'function') n.geometry.dispose(); } catch (_) {}
          if (n.material) {
            for (const k of ['map']) { try { if (n.material[k] && typeof n.material[k].dispose === 'function') n.material[k].dispose(); } catch (_) {} }
            try { if (typeof n.material.dispose === 'function') n.material.dispose(); } catch (_) {}
          }
        });
      }
    } catch (_) {}
    if (S.U) for (const k of ['day', 'night']) {
      if (S.U[k] && S.U[k].value) {
        const v = S.U[k].value; S.U[k].value = null;
        try { if (typeof v.dispose === 'function') v.dispose(); } catch (_) {}
      }
    }
    const texList = S.tex; S.tex = []; S.labels = [];
    for (const t of texList) { try { if (t && typeof t.dispose === 'function') t.dispose(); } catch (_) {} }
    if (S.R) {
      const r = S.R, cv = S.cv;
      if (cv) {
        try { cv.removeEventListener('pointerdown', onDown); } catch (_) {}
        try { cv.removeEventListener('wheel', onWheel); } catch (_) {}
      }
      try { if (typeof r.dispose === 'function') r.dispose(); } catch (_) {}
      try { if (typeof r.forceContextLoss === 'function') r.forceContextLoss(); } catch (_) {}
      if (cv) { try { cv.remove(); } catch (_) {} }
    }
    Object.assign(S, { scene: null, cam: null, U: null, earth: null, built: false, R: null, cv: null, size: null });
  }

  // ------------------------------------------------------------------ מצלמה, טיסה, ציור
  function placeCam() {
    const C = S.C, cam = S.cam, w = Math.max(1, innerWidth || 1), h = Math.max(1, innerHeight || 1);
    if (!cam || !S.R) return;
    if (!Number.isFinite(C.dist) || C.dist <= 0) C.dist = ENTER_KM;
    if (S.size !== w + 'x' + h) { S.size = w + 'x' + h; S.R.setSize(w, h, false); }
    const dir = MATH.ll2v(C.lat, C.lon, 1); cam.position.set(dir[0] * (RE + C.dist), dir[1] * (RE + C.dist), dir[2] * (RE + C.dist));
    cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
    cam.aspect = w / h; cam.near = Math.max(1, C.dist * 0.2); cam.far = C.dist + RE * 3 + 160000; cam.updateProjectionMatrix();
    S.U.camPos.value.copy(cam.position);
    const f = 1 / Math.tan(cam.fov * D2R / 2), cp = [cam.position.x, cam.position.y, cam.position.z];
    for (const s of S.labels) { const [pw, ph] = s.userData.px; s.scale.set(pw * 2 / (f * h), ph * 2 / (f * h), 1); s.visible = MATH.isHorizonVisible([s.position.x, s.position.y, s.position.z], cp, RE); }
  }
  function flyTo(b, dur, cb) { const a = { lat: S.C.lat, lon: S.C.lon, dist: S.C.dist }; const dl = wrapLon(b.lon - a.lon); S.fly = { a, b: { lat: b.lat, lon: a.lon + dl, dist: b.dist }, t: 0, dur, cb }; }
  function stepFly(dt) {
    const F = S.fly; if (!F) return; if (!Number.isFinite(dt) || dt < 0) dt = 0; F.t = Math.min(1, F.t + dt / Math.max(1e-3, F.dur)); const e = eio(F.t), la = Math.log(Math.max(1, F.a.dist)), lb = Math.log(Math.max(1, F.b.dist)), zin = lb < la;
    const ep = zin ? 1 - (1 - e) ** 2.2 : e ** 1.6;       // בהתקרבות: "נופלים" אל היעד; בהתרחקות: קודם עולים
    S.C.dist = Math.exp(la + (lb - la) * e); S.C.lat = F.a.lat + (F.b.lat - F.a.lat) * ep; S.C.lon = wrapLon(F.a.lon + (F.b.lon - F.a.lon) * ep);
    if (F.t >= 1) { S.fly = null; F.cb && F.cb(); }
  }
  function fadeTo(b, dur, cb) { const el = S.ui.fade; S.fade = { a: el ? +el.style.opacity || 0 : 0, b, t: 0, t0: performance.now(), dur, cb }; }
  function clearFade() { S.fade = { a: 0, b: 0, t: 1, t0: 0, dur: 0.3, cb: null }; S.busy = false; if (S.ui.fade) { S.ui.fade.style.opacity = '0'; S.ui.fade.style.display = 'none'; } }
  function stepFade(dt) { const F = S.fade; if (F.t >= 1) return; if (!Number.isFinite(dt) || dt < 0) dt = 0; F.t = Math.min(1, F.t0 ? (performance.now() - F.t0) / Math.max(1, F.dur * 1000) : F.t + dt / Math.max(1e-3, F.dur)); const v = F.a + (F.b - F.a) * F.t; if (S.ui.fade) { S.ui.fade.style.opacity = v.toFixed(3); S.ui.fade.style.display = v > 0.002 ? 'block' : 'none'; } if (F.t >= 1 && F.cb) { const cb = F.cb; F.cb = null; cb(); } }
  function draw() {
    const W = S.W, r = S.R, t0 = performance.now();
    if (!W || !r || !S.scene || !S.cam || !S.U) return;
    const ss = MATH.subsolar((W.clock && W.clock.date) || new Date(), W.G27 && W.G27.SIM); S.U.sunDir.value.fromArray(MATH.ll2v(ss.lat, ss.lon, 1)); S.sub = ss;
    placeCam();
    r.render(S.scene, S.cam);
    S.stats.calls = r.info.render.calls; S.stats.tris = r.info.render.triangles; S.stats.geoms = r.info.memory.geometries; S.stats.texs = r.info.memory.textures; S.stats.frames++;
    S.stats.ms += (performance.now() - t0 - S.stats.ms) * 0.1;
  }

  // ------------------------------------------------------------------ מעברים
  function enterGlobe() {
    if (S.busy || S.on) return; const W = S.W, D = dev();
    const x = D && D.on ? D.tx : W.player.pos.x, z = D && D.on ? D.tz : W.player.pos.z, ll = sceneToLL(x, z);
    if (!ll) { YZW.notice('🌍 אין המרת קואורדינטות (itm.js) – הכדור לא זמין', { ms: 2500 }); return; }
    S.origin = { x, z, y: Math.max(0, W.data.H(x, z)), lat: ll.lat, lon: ll.lon, name: 'אשדוד' };
    S.busy = true; fadeTo(1, 0.25, () => { S.busy = false; if (!YZW.setMode('globe', false, { x, y: S.origin.y, z })) fadeTo(0, 0.3); });
  }
  function landAt(p) {   // p = {x,z,lat,lon} בתוך העולם
    if (S.busy || !S.on || !p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return; S.busy = true; S.target = p;
    flyTo({ lat: p.lat, lon: p.lon, dist: ENTER_KM }, 2.6, () => fadeTo(1, 0.3, () => {
      const W = S.W, card = $('card'), cardWas = card && card.style.display === 'block';
      S.busy = false; S.landing = true; try { YZW.setMode('dev', false, { x: p.x, y: Math.max(0, W.data.H(p.x, p.z)), z: p.z }); } finally { S.landing = false; }
      const D = dev(); if (D && D.on) { D.dist = 6000; D.fly = { a: { x: p.x, z: p.z, d: 6000 }, b: { x: p.x, z: p.z, d: 1100 }, t: 0 }; }
      if (card && !cardWas && card.style.display === 'block') card.style.display = 'none';
      fadeTo(0, 0.7);
    }));
  }
  function backToCity() { const o = S.origin; if (o) landAt(o); }

  // ------------------------------------------------------------------ קלט בכדור: גרירה = סיבוב, צביטה/גלגלת = זום, הקשה = בחירה
  function kmPerPx() { const h = Math.max(1, innerHeight || 1); return S.C.dist * 2 * Math.tan(21 * D2R) / h; }
  function rotateBy(dx, dy) { if (!Number.isFinite(dx) || !Number.isFinite(dy)) return; const k = kmPerPx() / 111.2; S.C.lat = Math.max(-80, Math.min(80, S.C.lat + dy * k)); S.C.lon = wrapLon(S.C.lon - dx * k / Math.max(0.2, Math.cos(S.C.lat * D2R))); }
  function zoomBy(f) { if (S.busy || !Number.isFinite(f) || f <= 0) return; S.fly = null; S.C.dist = Math.max(MIN_KM, Math.min(maxKm(), S.C.dist * f)); if (S.C.dist < BACK_KM) backToCity(); }
  function tap(cx, cy) {
    const cv = S.cv, cam = S.cam; if (!cv || !cam || !Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const r = cv.getBoundingClientRect(); if (!r || !(r.width > 0) || !(r.height > 0)) return;
    const v = new THREE.Vector3((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
    const o = cam.position.toArray(), d = v.toArray(), t = MATH.raySphere(o, d, RE); if (t == null) return;
    const ll = MATH.v2ll(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
    const p = llToScene(ll.lat, ll.lon);
    if (p && inBounds(p)) { landAt({ x: p.x, z: p.z, lat: ll.lat, lon: ll.lon }); return; }
    if (MATH.gcKm(ll, S.origin) < 450) { backToCity(); return; }
    YZW.notice('🌍 כאן עדיין אין עולם תלת־ממד — הקישו על ישראל או צבטו פנימה', { kind: 'info', ms: 2400 });
  }
  function onDown(e) { if (!S.on) return; S.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }); if (S.ptr.size === 2) { const [a, b] = [...S.ptr.values()]; S.gest = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: S.C.dist }; } }
  function onMove(e) { if (!S.on) return; const p = S.ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (S.ptr.size === 1 && !S.busy) { S.fly = null; rotateBy(dx, dy); }
    else if (S.ptr.size === 2 && S.gest) { const [a, b] = [...S.ptr.values()], d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)); if (!S.busy) { S.fly = null; S.C.dist = Math.max(MIN_KM, Math.min(maxKm(), S.gest.dist * S.gest.d / d)); if (S.C.dist < BACK_KM) backToCity(); } } }
  function onUp(e) { if (!S.on) return; const p = S.ptr.get(e.pointerId); S.ptr.delete(e.pointerId); if (S.ptr.size < 2) S.gest = null;
    if (p && S.ptr.size === 0 && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 10 && performance.now() - p.t < 450 && !S.busy) tap(e.clientX, e.clientY); }
  function onWheel(e) {
    const D = dev();
    if (S.on) { zoomBy(e.deltaY > 0 ? 1.15 : 0.87); return; }
    if (D && D.on && e.deltaY > 0 && D.dist >= 5900) { const now = performance.now(); S.intent.wheel = now - S.intent.wheelT < 900 ? S.intent.wheel + 1 : 1; S.intent.wheelT = now; if (S.intent.wheel >= 3) { S.intent.wheel = 0; enterGlobe(); } }
  }
  function onTouchMove(e) {   // בעין הגדולה, בתקרה: צביטה החוצה נוספת של 25% → כדור
    const D = dev(); if (S.on || !D || !D.on || e.touches.length !== 2) { S.intent.pinch0 = 0; return; }
    const a = e.touches[0], b = e.touches[1], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (D.dist < 5900) { S.intent.pinch0 = 0; return; } if (!S.intent.pinch0) S.intent.pinch0 = d; else if (d < S.intent.pinch0 * 0.75) { S.intent.pinch0 = 0; enterGlobe(); }
  }
  function onTouchEnd() { S.intent.pinch0 = 0; }

  // ------------------------------------------------------------------ ממשק
  function ui() {
    const st = document.createElement('style'); st.textContent = `#yzGlobeB{position:fixed;z-index:13;left:8px;top:calc(env(safe-area-inset-top) + 180px);font-weight:700;font-size:13px;padding:6px 10px;min-height:36px;display:none}
body[data-yz-mode=dev] #yzGlobeB,body[data-yz-mode=globe] #yzGlobeB{display:block}
#yzGlobeCv{position:fixed;inset:0;width:100vw;height:100vh;z-index:10;display:block;touch-action:none}
#yzGlobeFade{position:fixed;inset:0;z-index:11;background:#02040a;opacity:0;display:none;pointer-events:none}
#yzGlobeInfo{position:fixed;z-index:12;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 10px);max-width:440px;margin:0 auto;background:rgba(10,14,24,.88);border:1px solid #ffffff1f;border-radius:14px;padding:7px 11px;color:#eef3f8;font-size:12px;direction:rtl;display:none}
body[data-yz-mode=globe] #yzGlobeInfo{display:block}
#yzGlobeInfo b{font-size:14px}#yzGlobeInfo .m{color:#9aa6b6;font-size:11px;margin-top:2px}#yzGlobeInfo .a{color:#7d8a9a;font-size:10px;margin-top:3px}
#yzGlobeZ{position:fixed;z-index:12;left:8px;top:calc(env(safe-area-inset-top) + 224px);display:none;flex-direction:column;gap:6px}
body[data-yz-mode=globe] #yzGlobeZ{display:flex}#yzGlobeZ .btn{width:42px;height:42px;padding:0;font-size:20px}`;
    document.head.appendChild(st); S.ui.style = st;
    const b = document.createElement('button'); b.id = 'yzGlobeB'; b.className = 'btn'; b.setAttribute('aria-label', 'כדור הארץ או חזרה לעיר');
    b.onclick = () => { if (S.on) backToCity(); else enterGlobe(); }; document.body.appendChild(b); S.ui.btn = b;
    const f = document.createElement('div'); f.id = 'yzGlobeFade'; document.body.appendChild(f); S.ui.fade = f;
    const i = document.createElement('div'); i.id = 'yzGlobeInfo'; i.setAttribute('role', 'status'); document.body.appendChild(i); S.ui.info = i;
    const z = document.createElement('div'); z.id = 'yzGlobeZ'; z.innerHTML = '<button class="btn" aria-label="התקרבות">＋</button><button class="btn" aria-label="התרחקות">−</button>';
    z.children[0].onclick = () => zoomBy(0.6); z.children[1].onclick = () => zoomBy(1.6); document.body.appendChild(z); S.ui.zoom = z;
    label();
  }
  function label() { if (S.ui.btn) S.ui.btn.textContent = S.on ? '🏙 לעיר' : '🌍 כדור'; }
  let infoT = 0;
  function info(dt) {
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    if (!Number.isFinite(infoT)) infoT = 0;
    infoT -= dt; if (infoT > 0 || !S.ui.info || !S.W) return; infoT = 0.5; const W = S.W, rawD = W.clock && W.clock.date;
    const d = (rawD instanceof Date && Number.isFinite(rawD.getTime())) ? rawD : new Date();
    const hm = d.toLocaleTimeString('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }), el = W.sun ? W.sun.elevation : 0;
    const km = S.C.dist >= 10000 ? Math.round(S.C.dist).toLocaleString('he-IL') : S.C.dist.toFixed(0);
    S.ui.info.innerHTML = `<b>🌍 כדור הארץ</b> · ${hm} בישראל · ${el > 0 ? 'יום' : el > -6 ? 'דמדומים' : 'לילה'} באשדוד · גובה ${km} ק״מ`
      + '<div class="m">גרירה = סיבוב · צביטה = זום · הקשה על ישראל = נחיתה בעיר</div><div class="a">כדור הארץ: תצלומי נאס״א (Blue Marble / Black Marble) · יום/לילה לפי השעון של העולם</div>';
  }

  // ------------------------------------------------------------------ רישום
  try { root.YZGlobe = { S, MATH, enter: enterGlobe, back: backToCity, landAt, stats: () => Object.assign({ on: S.on, dist: S.C.dist, lat: S.C.lat, lon: S.C.lon, sub: S.sub }, S.stats) }; } catch (_) { /* frozen root */ }
  const globeDef = {
    id: 'globe', name: 'כדור הארץ → ישראל → העיר (קומה 1 של המנוע הגלובלי)', dept: 'globe (גדוד בנייה – כדור הארץ)', order: 67, provides: ['globe'],
    requires: () => !!(typeof window !== 'undefined' && window.THREE && THREE.WebGLRenderer && window.YZW),
    init(world) {
      if (!world || !world.renderer || !world.renderer.domElement) return;
      if (S.W || S.ui.btn || S.keyFn) globeDef.dispose(S.W || world);
      S.W = world; ui();
      const cv = world.renderer.domElement;
      addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
      S.keyFn = e => { if (e.code === 'Escape' && S.on && !S.busy) { e._yzHandled = true; e.stopImmediatePropagation(); backToCity(); } }; addEventListener('keydown', S.keyFn, true);
      S.blurFn = () => { S.ptr.clear(); S.gest = null; };
      S.visFn = () => { if (document.hidden) S.blurFn(); };
      addEventListener('blur', S.blurFn); document.addEventListener('visibilitychange', S.visFn);
      cv.addEventListener('wheel', onWheel, { passive: true }); cv.addEventListener('touchmove', onTouchMove, { passive: true }); cv.addEventListener('touchend', onTouchEnd, { passive: true });
      if (YZW.bus && YZW.bus.on) S.unMode = YZW.bus.on('mode', e => { const next = e && (e.id || e.to); if (next && next !== 'globe' && next !== 'dev' && (S.busy || S.fade.t < 1)) clearFade(); });
      if (qs.get('globe') === '1') { const t0 = performance.now(), iv = setInterval(() => { if (!S.W) { clearInterval(iv); return; } if (world.stats.startMs && YZW.mode && YZW.ready) { clearInterval(iv); S.tos.push(setTimeout(() => { if (!S.W) return; if (YZW.mode() !== 'dev') YZW.setMode('dev'); S.tos.push(setTimeout(() => { if (S.W) enterGlobe(); }, 300)); }, 400)); } else if (performance.now() - t0 > 30000) clearInterval(iv); }, 100); S.ivs.push(iv); }
    },
    update(dt, world) {
      try {
        if (!Number.isFinite(dt) || dt < 0) dt = 0;
        stepFade(dt);
        if (S.on && S.built) { stepFly(dt); draw(); info(dt); return; }
        const D = dev(); // ▼ בעין הגדולה כשכבר בתקרה, החזקה של חצי שנייה → כדור
        if (D && D.on && D.dist >= 5950 && !S.busy) { const inp = YZW.readInput(); S.intent.hold = inp && inp.down ? S.intent.hold + dt : 0; if (S.intent.hold > 0.5) { S.intent.hold = 0; enterGlobe(); } }
      } catch (_) {}
    },
    dispose(world) {
      for (const iv of S.ivs) { try { clearInterval(iv); } catch (_) {} } S.ivs = [];
      for (const to of S.tos) { try { clearTimeout(to); } catch (_) {} } S.tos = [];
      const w = world || S.W;
      let cv = null;
      try { cv = w && w.renderer && w.renderer.domElement; } catch (_) { cv = null; }
      if (typeof removeEventListener === 'function') {
        try { removeEventListener('pointermove', onMove); } catch (_) {}
        try { removeEventListener('pointerup', onUp); } catch (_) {}
        try { removeEventListener('pointercancel', onUp); } catch (_) {}
        if (S.keyFn) { try { removeEventListener('keydown', S.keyFn, true); } catch (_) {} }
        if (S.blurFn) { try { removeEventListener('blur', S.blurFn); } catch (_) {} }
      }
      S.keyFn = null; S.blurFn = null;
      if (S.visFn) { try { if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', S.visFn); } catch (_) {} S.visFn = null; }
      if (cv) {
        try { cv.removeEventListener('wheel', onWheel); } catch (_) {}
        try { cv.removeEventListener('touchmove', onTouchMove); } catch (_) {}
        try { cv.removeEventListener('touchend', onTouchEnd); } catch (_) {}
      }
      if (S.unMode) { const um = S.unMode; S.unMode = null; try { um(); } catch (_) {} }
      S.ptr.clear(); S.gest = null;
      clearFade(); S.on = false; S.fly = null; S.origin = null; S.target = null; teardown();
      for (const k of ['btn', 'fade', 'info', 'zoom', 'style']) { try { if (S.ui[k] && typeof S.ui[k].remove === 'function') S.ui[k].remove(); } catch (_) {} }
      S.ui = {}; S.W = null;
    },
    modes: [{
      id: 'globe', name: 'כדור הארץ', icon: '🌍', sub: 'כדור → ישראל → עיר', kind: 'overlay', group: 'dev',
      enter(world, from, pos) {
        if (!S.origin) { const px = pos && Number.isFinite(pos.x) ? pos.x : 0, pz = pos && Number.isFinite(pos.z) ? pos.z : 0, py = pos && Number.isFinite(pos.y) ? pos.y : 0; const ll = sceneToLL(px, pz); if (!ll) throw new Error('אין המרת קואורדינטות'); S.origin = { x: px, z: pz, y: py, lat: ll.lat, lon: ll.lon, name: 'אשדוד' }; }
        build(!!(world && world.quality && world.quality.tier === 'low')); S.on = true; S.ptr.clear(); S.gest = null;
        { const t = $('toast'); if (t) t.style.display = 'none'; document.body.classList.remove('yz-toast-open'); }
        S.C = { lat: S.origin.lat, lon: S.origin.lon, dist: ENTER_KM };
        flyTo({ lat: HOME.lat, lon: HOME.lon, dist: homeKm() }, 2.8);
        fadeTo(0, 0.6); label(); infoT = 0;
      },
      exit() { S.on = false; S.fly = null; S.busy = false; if (!S.landing) clearFade(); teardown(); S.origin = null; label(); },
      update(dt, world) { let o = S.origin; if (!o) { try { o = world && world.player && world.player.pos; } catch (_) { o = null; } } o = o || { x: 0, y: 0, z: 0 }; return { x: Number.isFinite(o.x) ? o.x : 0, y: Number.isFinite(o.y) ? o.y : 0, z: Number.isFinite(o.z) ? o.z : 0, speed: 0 }; },
    }],
  };
  try { root.YZW.register(globeDef); } catch (_) {}
})(typeof window !== 'undefined' ? window : globalThis);
