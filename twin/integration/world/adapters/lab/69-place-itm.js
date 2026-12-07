// מיקום עצמים לפי רשת ישראל (ITM) – משותף לכל קבצי המעבדה שכתבו מודלי הענן
// העצם נכנס לסצנה מיד; הגובה מתעדכן כשאריח הקרקע שלו נטען (קודם לכן W.H מחזיר גובה ברירת מחדל ≈1 מ').
(function () {
  'use strict';
  const Q = [], G = []; let scene = null;
  function getW27() { try { return typeof window !== 'undefined' ? window.W27 : null; } catch (_) { return null; } }
  function isDisposed(obj) { try { return !!(obj && obj.userData && obj.userData.__disposed); } catch (_) { return false; } }
  function tileReady(W, x, z) {
    try {
      if (!W || !Number.isFinite(W.OX) || !Number.isFinite(W.OY) || !Number.isFinite(x) || !Number.isFinite(z)) return false;
      const E = x + W.OX, N = W.OY - z, t = W.tiles && typeof W.tiles.get === 'function' && W.tiles.get(Math.floor(E / 1000) + '_' + Math.floor(N / 1000));
      return !!(t && t.hgt);
    } catch (_) { return false; }
  }
  function place(obj, E, N) {
    if (!obj || isDisposed(obj) || !obj.position || typeof obj.position.set !== 'function' || typeof E !== 'number' || !Number.isFinite(E) || typeof N !== 'number' || !Number.isFinite(N) || Math.abs(E) > 1e7 || Math.abs(N) > 1e7) return false;
    const W = getW27(); if (!W || typeof W.toScene !== 'function' || !scene || typeof scene.add !== 'function' || typeof ITM === 'undefined' || !ITM || typeof ITM.itmToSample !== 'function') return false;
    let s, p;
    try { s = ITM.itmToSample(E, N); } catch (_) { return false; }
    if (!s || !Number.isFinite(s.E) || !Number.isFinite(s.N)) return false;
    try { p = W.toScene(s.E, s.N); } catch (_) { return false; }
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
    let h = 0;
    try { h = typeof W.H === 'function' ? W.H(p.x, p.z) : 0; } catch (_) { h = 0; }
    try { obj.position.set(p.x, Number.isFinite(h) ? Math.max(h, 0) : 0, p.z); } catch (_) { return false; }
    try { if (!obj.userData) obj.userData = {}; obj.userData.itm = { E, N }; } catch (_) {}
    try { scene.add(obj); } catch (_) { return false; }
    if (!tileReady(W, p.x, p.z) && G.indexOf(obj) < 0 && G.length < 500) G.push(obj);
    return true;
  }
  if (typeof window !== 'undefined' && window) {
    try {
      window.YZW_placeITM = (obj, E, N) => {
        if (typeof E === 'symbol' || typeof N === 'symbol') return;
        if (!obj || !Number.isFinite(E) || !Number.isFinite(N)) return;
        if (isDisposed(obj)) return;
        if (Math.abs(E) > 1e7 || Math.abs(N) > 1e7) return;
        if (!place(obj, E, N)) {
          const existing = Q.find(q => q[0] === obj);
          if (existing) { existing[1] = E; existing[2] = N; }
          else if (Q.length < 500) Q.push([obj, E, N]);
        }
      };
    } catch (_) {}
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-place-itm', order: 0,
    init(world) { scene = (world && world.scene && typeof world.scene.add === 'function') ? world.scene : null; },
    update() {
      for (let i = Q.length - 1; i >= 0; i--) {
        const q = Q[i];
        if (!q || !q[0] || isDisposed(q[0]) || place(q[0], q[1], q[2])) Q.splice(i, 1);
      }
      const W = getW27(); if (!W) return;
      for (let i = G.length - 1; i >= 0; i--) {
        const o = G[i];
        if (!o || isDisposed(o) || !o.parent || !o.position) { G.splice(i, 1); continue; }
        if (tileReady(W, o.position.x, o.position.z)) {
          if (typeof W.H === 'function') {
            try {
              const h = W.H(o.position.x, o.position.z);
              o.position.y = Number.isFinite(h) ? Math.max(h, 0) : 0;
            } catch (_) {}
          }
          G.splice(i, 1);
        }
      }
    },
    dispose() { scene = null; Q.length = 0; G.length = 0; } });
})();
