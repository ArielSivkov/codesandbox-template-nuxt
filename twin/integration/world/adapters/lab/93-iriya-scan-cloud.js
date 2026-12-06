// ענן נקודות של כניסת עיריית אשדוד (סריקה 02.12.2026, 19 תמונות רשומות, SfM) – מיקום, כיוון וקנה מידה משוער, לא אומת מול מדידה.
// קנה מידה מדף A4 שעל הרחבה, כיוון מטביעת הבניין בעולם (צלע הכניסה), גובה = קרקע הרחבה. כל המספרים: twin/recon/iriya_align.json.
// הנתונים: data/scans/iriya-2026-12-02.json (נוצר ע"י twin/recon/iriya_align.py) – נקודות בס"מ בצירי הסצנה (x=מזרח, y=למעלה, z=דרום) יחסית לעוגן.
(function () {
  'use strict';
  const E = 165802.21, N = 633399.9;            // עוגן ב-ITM אמיתי (משוער), זהה ל-E0/N0 שבקובץ הנתונים
  const SRC = 'data/scans/iriya-2026-12-02.json';
  let g = null, pts = null, alive = false, gen = 0;

  function bytes(b64) {
    if (typeof window === 'undefined' || typeof window.atob !== 'function') {
      if (typeof atob !== 'function') return null;
      try { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; } catch (e) { return null; }
    }
    try { const s = window.atob(b64), u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return u;
    } catch (e) { return null; }
  }

  function build(d) {
    if (!(d && d.n > 0 && typeof d.xyz === 'string' && typeof d.rgb === 'string')) return;
    if (typeof THREE === 'undefined' || !THREE || typeof THREE.BufferGeometry !== 'function' || typeof THREE.BufferAttribute !== 'function' || typeof THREE.PointsMaterial !== 'function' || typeof THREE.Points !== 'function') return;
    if (pts) { if (pts.parent) pts.parent.remove(pts); pts.geometry.dispose(); pts.material.dispose(); pts = null; }
    const T = THREE, n = Math.min(200000, Math.floor(Number(d.n) || 0));
    if (n <= 0) return;
    const xyzBytes = bytes(d.xyz), rgb = bytes(d.rgb);
    if (!xyzBytes || !rgb || xyzBytes.byteLength < n * 6 || rgb.byteLength < n * 3) return;
    const alignedXyz = (xyzBytes.byteOffset % 2 === 0) ? xyzBytes : xyzBytes.slice();
    const q = new Int16Array(alignedXyz.buffer, alignedXyz.byteOffset, n * 3);
    // אם העוגן בקובץ זז מעט מהקבוע – מזיזים את הנקודות (ס"מ → מ')
    const e0 = Number.isFinite(d.E0) ? d.E0 : E, n0 = Number.isFinite(d.N0) ? d.N0 : N;
    const dx = e0 - E, dz = -(n0 - N), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = q[i * 3] / 100 + dx; pos[i * 3 + 1] = q[i * 3 + 1] / 100; pos[i * 3 + 2] = q[i * 3 + 2] / 100 + dz; }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(rgb.subarray(0, n * 3), 3, true));
    geo.computeBoundingSphere();
    const mat = new T.PointsMaterial({ size: 0.12, sizeAttenuation: true, vertexColors: true });
    pts = new T.Points(geo, mat); pts.name = 'iriya-scan-points'; pts.frustumCulled = false;
    g.add(pts);
  }

  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-iriya-scan-cloud', order: 93,
    init(world) {
      const myGen = ++gen;
      if (pts) { if (pts.parent) pts.parent.remove(pts); pts.geometry.dispose(); pts.material.dispose(); pts = null; }
      if (g) { g.__disposed = true; if (g.parent) g.parent.remove(g); g = null; }
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || !THREE || typeof THREE.Group !== 'function' || (!hasPlace && !hasScene)) { alive = false; return; }
      g = new THREE.Group(); g.name = 'lab-iriya-scan-cloud (משוער)'; alive = true;
      if (hasPlace) window.YZW_placeITM(g, E, N); else world.scene.add(g);
      const f = typeof window !== 'undefined' && window.fetch;
      if (typeof f !== 'function') return;
      f.call(window, SRC).then(r => (r && r.ok) ? r.json() : Promise.reject(new Error('HTTP ' + (r ? r.status : 'no-response'))))
        .then(d => { if (alive && g && myGen === gen) build(d); })
        .catch(e => { if (typeof console !== 'undefined' && console.warn) console.warn('iriya scan cloud:', e && e.message ? e.message : String(e)); });
    },
    dispose() {
      gen++;
      alive = false;
      if (pts) { if (pts.parent) pts.parent.remove(pts); pts.geometry.dispose(); pts.material.dispose(); pts = null; }
      if (g) { g.__disposed = true; if (g.parent) g.parent.remove(g); g = null; }
    } });
})();
