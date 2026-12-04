// מיקום עצמים לפי רשת ישראל (ITM) – משותף לכל קבצי המעבדה שכתבו מודלי הענן
// העצם נכנס לסצנה מיד; הגובה מתעדכן כשאריח הקרקע שלו נטען (קודם לכן W.H מחזיר גובה ברירת מחדל ≈1 מ').
(function () {
  'use strict';
  const Q = [], G = []; let scene = null;
  function tileReady(W, x, z) { const E = x + W.OX, N = W.OY - z, t = W.tiles && W.tiles.get(Math.floor(E / 1000) + '_' + Math.floor(N / 1000)); return !!(t && t.hgt); }
  function place(obj, E, N) {
    if (!obj || !obj.position || !Number.isFinite(E) || !Number.isFinite(N)) return false;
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
    if (!place(obj, E, N) && !Q.some(q => q[0] === obj) && Q.length < 500) Q.push([obj, E, N]);
  };
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-place-itm', order: 0,
    init(world) { scene = (world && world.scene && typeof world.scene.add === 'function') ? world.scene : null; },
    update() {
      for (let i = Q.length - 1; i >= 0; i--) if (place(...Q[i])) Q.splice(i, 1);
      const W = typeof window !== 'undefined' ? window.W27 : null; if (!W) return;
      for (let i = G.length - 1; i >= 0; i--) {
        const o = G[i];
        if (!o || !o.parent || !o.position) { G.splice(i, 1); continue; }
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
