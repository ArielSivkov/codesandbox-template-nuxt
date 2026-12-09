// ענן נקודות של כניסת עיריית אשדוד (סריקה 02.12.2026, 19 תמונות רשומות, SfM) – מיקום, כיוון וקנה מידה משוער, לא אומת מול מדידה.
// קנה מידה מדף A4 שעל הרחבה, כיוון מטביעת הבניין בעולם (צלע הכניסה), גובה = קרקע הרחבה. כל המספרים: twin/recon/iriya_align.json.
// הנתונים: data/scans/iriya-2026-12-02.json (נוצר ע"י twin/recon/iriya_align.py) – נקודות בס"מ בצירי הסצנה (x=מזרח, y=למעלה, z=דרום) יחסית לעוגן.
(function () {
  'use strict';
  const E = 165802.21, N = 633399.9;            // עוגן ב-ITM אמיתי (משוער), זהה ל-E0/N0 שבקובץ הנתונים
  const SRC = 'data/scans/iriya-2026-12-02.json';
  let g = null, pts = null, alive = false, gen = 0;

  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function getFetchFn() { try { return (typeof window !== 'undefined' && typeof window.fetch === 'function') ? window.fetch : null; } catch (_) { return null; } }
  function freePts() {
    if (!pts) return;
    const p = pts; pts = null;
    try { if (p.parent && typeof p.parent.remove === 'function') p.parent.remove(p); } catch (_) {}
    try { if (p.geometry && typeof p.geometry.dispose === 'function') p.geometry.dispose(); } catch (_) {}
    try { if (p.material && typeof p.material.dispose === 'function') p.material.dispose(); } catch (_) {}
  }
  function freeAll() {
    freePts();
    if (g) {
      try { g.__disposed = true; } catch (_) {}
      try { if (g.userData && typeof g.userData === 'object') g.userData.__disposed = true; } catch (_) {}
      try { if (g.parent && typeof g.parent.remove === 'function') g.parent.remove(g); } catch (_) {}
      g = null;
    }
  }

  function bytes(b64) {
    if (typeof b64 !== 'string') return null;
    let hasWinAtob = false;
    try { hasWinAtob = typeof window !== 'undefined' && typeof window.atob === 'function'; } catch (_) {}
    if (!hasWinAtob) {
      if (typeof atob !== 'function') return null;
      try { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; } catch (e) { return null; }
    }
    try { const s = window.atob(b64), u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return u;
    } catch (e) { return null; }
  }

  function build(d) {
    if (!d || typeof d !== 'object' || typeof d.n !== 'number') return;
    if (!(d && d.n > 0 && typeof d.xyz === 'string' && typeof d.rgb === 'string')) return;
    if (typeof THREE === 'undefined' || !THREE || typeof THREE.BufferGeometry !== 'function' || typeof THREE.BufferAttribute !== 'function' || typeof THREE.PointsMaterial !== 'function' || typeof THREE.Points !== 'function') return;
    freePts();
    const T = THREE, n = Math.min(200000, Math.floor(d.n));
    if (n <= 0) return;
    const xyzBytes = bytes(d.xyz), rgb = bytes(d.rgb);
    if (!xyzBytes || !rgb || xyzBytes.byteLength < n * 6 || rgb.byteLength < n * 3) return;
    const alignedXyz = (xyzBytes.byteOffset % 2 === 0) ? xyzBytes : xyzBytes.slice();
    const q = new Int16Array(alignedXyz.buffer, alignedXyz.byteOffset, n * 3);
    // אם העוגן בקובץ זז מעט מהקבוע – מזיזים את הנקודות (ס"מ → מ')
    const e0 = (typeof d.E0 === 'number' && Number.isFinite(d.E0)) ? d.E0 : E;
    const n0 = (typeof d.N0 === 'number' && Number.isFinite(d.N0)) ? d.N0 : N;
    const dx = e0 - E, dz = -(n0 - N), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = q[i * 3] / 100 + dx; pos[i * 3 + 1] = q[i * 3 + 1] / 100; pos[i * 3 + 2] = q[i * 3 + 2] / 100 + dz; }
    let geo = null, mat = null;
    try {
      geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.BufferAttribute(rgb.subarray(0, n * 3), 3, true));
      geo.computeBoundingSphere();
      mat = new T.PointsMaterial({ size: 0.12, sizeAttenuation: true, vertexColors: true });
      pts = new T.Points(geo, mat); pts.name = 'iriya-scan-points'; pts.frustumCulled = false;
      if (g && typeof g.add === 'function') g.add(pts); else freePts();
    } catch (_) {
      freePts();
      try { if (geo && typeof geo.dispose === 'function') geo.dispose(); } catch (_) {}
      try { if (mat && typeof mat.dispose === 'function') mat.dispose(); } catch (_) {}
    }
  }

  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-iriya-scan-cloud', order: 93,
      init(world) {
        const myGen = ++gen;
        freeAll();
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !THREE || typeof THREE.Group !== 'function' || (!placeFn && !hasScene)) { alive = false; return; }
        try {
          g = new THREE.Group(); g.name = 'lab-iriya-scan-cloud (משוער)'; alive = true;
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
        } catch (_) { alive = false; freeAll(); return; }
        let f = null;
        try { f = typeof window !== 'undefined' && window.fetch; } catch (_) {}
        if (typeof f !== 'function') return;
        try {
          f.call(window, SRC).then(r => (r && r.ok) ? r.json() : Promise.reject(new Error('HTTP ' + (r ? r.status : 'no-response'))))
            .then(d => { if (alive && g && myGen === gen) build(d); })
            .catch(e => { try { if (typeof console !== 'undefined' && console.warn) console.warn('iriya scan cloud:', e && e.message ? e.message : String(e)); } catch (_) {} });
        } catch (_) {}
      },
      dispose() {
        gen++;
        alive = false;
        freeAll();
      } });
  } catch (_) {}
})();
