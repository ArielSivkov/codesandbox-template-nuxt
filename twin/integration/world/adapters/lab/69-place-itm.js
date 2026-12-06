// מיקום עצמים לפי רשת ישראל (ITM) – משותף לכל קבצי המעבדה שכתבו מודלי הענן
// העצם נכנס לסצנה מיד; הגובה מתעדכן כשאריח הקרקע שלו נטען (קודם לכן W.H מחזיר גובה ברירת מחדל ≈1 מ').
(function () {
  'use strict';
  const Q = [], G = []; let scene = null;
  function tileReady(W, x, z) {
    if (!W || !Number.isFinite(W.OX) || !Number.isFinite(W.OY) || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    const E = x + W.OX, N = W.OY - z, t = W.tiles && W.tiles.get(Math.floor(E / 1000) + '_' + Math.floor(N / 1000));
    return !!(t && t.hgt);
  }
  function place(obj, E, N) {
    if (!obj || (obj.userData && obj.userData.__disposed) || !obj.position || typeof obj.position.set !== 'function' || !Number.isFinite(E) || !Number.isFinite(N) || Math.abs(E) > 1e7 || Math.abs(N) > 1e7) return false;
    const W = typeof window !== 'undefined' ? window.W27 : null; if (!W || !W.toScene || !scene || typeof ITM === 'undefined' || !ITM.itmToSample) return false;
    const s = ITM.itmToSample(E, N);
    if (!s || !Number.isFinite(s.E) || !Number.isFinite(s.N)) return false;
    const p = W.toScene(s.E, s.N);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
    const h = typeof W.H === 'function' ? W.H(p.x, p.z) : 0;
    obj.position.set(p.x, Number.isFinite(h) ? Math.max(h, 0) : 0, p.z);
    if (!obj.userData) obj.userData = {};
    obj.userData.itm = { E, N }; scene.add(obj);
    if (!tileReady(W, p.x, p.z) && G.indexOf(obj) < 0 && G.length < 500) G.push(obj);
    return true;
  }
  if (typeof window !== 'undefined') window.YZW_placeITM = (obj, E, N) => {
    if (!obj || !Number.isFinite(E) || !Number.isFinite(N)) return;
    if (obj.userData && obj.userData.__disposed) return;
    if (Math.abs(E) > 1e7 || Math.abs(N) > 1e7) return;
    if (!place(obj, E, N)) {
      const existing = Q.find(q => q[0] === obj);
      if (existing) { existing[1] = E; existing[2] = N; }
      else if (Q.length < 500) Q.push([obj, E, N]);
    }
  };
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-place-itm', order: 0,
    init(world) { scene = (world && world.scene && typeof world.scene.add === 'function') ? world.scene : null; },
    update() {
      for (let i = Q.length - 1; i >= 0; i--) {
        const q = Q[i];
        if (!q || !q[0] || (q[0].userData && q[0].userData.__disposed) || place(...q)) Q.splice(i, 1);
      }
      const W = typeof window !== 'undefined' ? window.W27 : null; if (!W) return;
      for (let i = G.length - 1; i >= 0; i--) {
        const o = G[i];
        if (!o || (o.userData && o.userData.__disposed) || !o.parent || !o.position) { G.splice(i, 1); continue; }
        if (tileReady(W, o.position.x, o.position.z)) {
          if (typeof W.H === 'function') {
            const h = W.H(o.position.x, o.position.z);
            o.position.y = Number.isFinite(h) ? Math.max(h, 0) : 0;
          }
          G.splice(i, 1);
        }
      }
    },
    dispose() { scene = null; Q.length = 0; G.length = 0; } });
})();
