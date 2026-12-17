/* 47-national-roads.js — כבישים ראשיים לכל ישראל (motorway/trunk/primary) מתוך data/national/israel_roads_v1.json (OSM, ODbL).
 * הנתונים ב-ITM אמיתי; ההצגה מסיטה למסגרת הדגימה דרך world.coords.fromRealITM, כך שהקווים מתיישבים על כבישי האזור/העיר.
 * מצייר קווים דקים בגובה קבוע מעל הקרקע רק בטווח (ברירת מחדל 30 ק"מ מהמצלמה, עד 60 אלף קטעים). כיבוי: ?natroads=0.
 * לוגיקה טהורה מיוצאת ל-Node (tools/roads-coherence/test-national-roads.js). */
(function (root) {
  'use strict';
  const CLASSES = Object.freeze({ motorway: 3, motorway_link: 3, trunk: 3, trunk_link: 3, primary: 2, primary_link: 2, secondary: 1, secondary_link: 1 });
  const COLORS = [0, 0x8a96a8, 0xf3b33d, 0xff7a3d];   // כמו קנבס האזור: אמבר לראשי, כתום למהיר
  const DATA_URL = 'data/national/israel_roads_v1.json';
  /** [[E,N],…] → מערך דלתאות שלמות במטר: [E0,N0,dE,dN,…] */
  function encode(p) { const o = [Math.round(p[0][0]), Math.round(p[0][1])]; let x = o[0], y = o[1]; for (let i = 1; i < p.length; i++) { const X = Math.round(p[i][0]), Y = Math.round(p[i][1]); o.push(X - x, Y - y); x = X; y = Y; } return o; }
  function decode(r) { const p = [[r[0], r[1]]]; let x = r[0], y = r[1]; for (let i = 2; i + 1 < r.length; i += 2) { x += r[i]; y += r[i + 1]; p.push([x, y]); } return p; }
  /** דאגלס־פויקר איטרטיבי (בלי רקורסיה עמוקה) */
  function simplify(p, tol) {
    if (p.length < 3) return p.slice(); const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, l = Math.hypot(dx, dy) || 1e-9;
      for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / l; if (d > md) { md = d; mi = i; } }
      if (mi > 0 && md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
    return p.filter((_, i) => keep[i]);
  }
  /** ITM אמיתי → מסגרת דגימה */
  const toSample = (E, N, off) => [E - off.dE, N - off.dN];
  /** קטעים (זוגות נקודות, מסגרת דגימה) בטווח R מהנקודה (cx,cy), עד max קטעים */
  function segmentsNear(roads, off, cx, cy, R, max) {
    const out = []; for (const r of roads) { const p = decode(r.r);
      for (let i = 0; i < p.length - 1 && out.length < (max || 60000); i++) { const a = toSample(p[i][0], p[i][1], off), b = toSample(p[i + 1][0], p[i + 1][1], off);
        if (Math.min(Math.hypot(a[0] - cx, a[1] - cy), Math.hypot(b[0] - cx, b[1] - cy)) <= R) out.push({ c: r.c, a, b }); } }
    return out;
  }
  const core = { CLASSES, COLORS, encode, decode, simplify, toSample, segmentsNear };
  if (typeof module !== 'undefined' && module.exports) module.exports = { core };
  const bootSearch = (root && root.location && root.location.search) || '';
  if (!root || !root.YZW || typeof root.YZW.register !== 'function' || !root.document || /[?&]natroads=0\b/.test(bootSearch)) return;

  const S = { W: null, data: null, mesh: null, key: '', iv: null, gen: 0, on: true };
  function rebuild() {
    const W = S.W, T = root.THREE; if (!W || !T || !S.data || !S.on || !W.coords || typeof W.coords.fromRealITM !== 'function') return;
    const cam = W.camera; if (!cam) return; const OFF = root.ITM && root.ITM.SAMPLE_OFFSET; if (!OFF) return;
    const c = W.coords.toITM ? W.coords.toITM(cam.position.x, cam.position.z) : null; if (!c) return;   // ITM של המצלמה (מסגרת דגימה)
    const key = Math.round(c.E / 3000) + ',' + Math.round(c.N / 3000) + ',' + S.on; if (key === S.key) return; S.key = key;
    const segs = segmentsNear(S.data.roads, OFF, c.E, c.N, 30000, 60000), pos = [], col = [], tc = new T.Color();
    for (const s of segs) { const A = W.coords.fromRealITM(s.a[0] + OFF.dE, s.a[1] + OFF.dN), B = W.coords.fromRealITM(s.b[0] + OFF.dE, s.b[1] + OFF.dN); tc.setHex(COLORS[s.c] || COLORS[1]);
      pos.push(A.x, 2, A.z, B.x, 2, B.z); col.push(tc.r, tc.g, tc.b, tc.r, tc.g, tc.b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    if (S.mesh) { S.mesh.parent && S.mesh.parent.remove(S.mesh); S.mesh.geometry.dispose(); }
    S.mesh = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })); S.mesh.frustumCulled = false; S.mesh.renderOrder = 3;
    (typeof W.group === 'function' ? W.group('natroads') : W.scene).add(S.mesh);
  }
  root.YZW.register({
    id: 'national-roads', name: 'כבישים ראשיים לכל ישראל (OSM)', dept: 'national (מצב מדינה)', order: 47, late: true, provides: ['national-roads'],
    requires: () => !!(root.THREE && root.YZW && root.document),
    init(world) { if (!world) return; S.W = world; const g = ++S.gen;
      fetch(DATA_URL).then(r => r.ok ? r.json() : Promise.reject(new Error(r.status))).then(d => { if (g !== S.gen) return; S.data = d; rebuild(); S.iv = setInterval(() => { try { rebuild(); } catch (_) {} }, 2000); }).catch(() => { /* אין נתונים = אין שכבה */ }); },
    dispose() { S.gen++; if (S.iv) clearInterval(S.iv); S.iv = null; if (S.mesh) { try { S.mesh.parent && S.mesh.parent.remove(S.mesh); S.mesh.geometry.dispose(); } catch (_) {} S.mesh = null; } S.data = null; S.W = null; S.key = ''; },
  });
})(typeof window !== 'undefined' ? window : globalThis);
