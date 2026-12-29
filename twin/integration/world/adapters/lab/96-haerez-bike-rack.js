// מתקן אופניים: 5 קשתות מתכת, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-bike-rack), נבדק ע"י קלוד (תוקנה הערה משובשת).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168150, N = 632704;
  let g = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-haerez-bike-rack', order: 96,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        // כל המידות משוער
        let built = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          const T = THREE, m = new T.Matrix4();
          const mat = track(new T.MeshStandardMaterial({ color: 0x6d7072, metalness: 0.5, roughness: 0.5 }));
          const posts = track(new T.InstancedMesh(track(new T.BoxGeometry(0.05, 0.8, 0.05)), mat, 10));
          const bars = track(new T.InstancedMesh(track(new T.BoxGeometry(0.55, 0.05, 0.05)), track(mat.clone()), 5));
          for (let k = 0; k < 5; k++) {
            posts.setMatrixAt(k * 2, m.makeTranslation(k * 0.8, 0.4, 0));
            posts.setMatrixAt(k * 2 + 1, m.makeTranslation(k * 0.8 + 0.5, 0.4, 0));
            bars.setMatrixAt(k, m.makeTranslation(k * 0.8 + 0.25, 0.825, 0));
          }
          built = new T.Group(); built.name = 'lab-haerez-bike-rack'; built.add(posts, bars);
          built.traverse(c => { if (c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
          if (placeFn) placeFn(built, E, N); else world.scene.add(built);
          g = built;
        } catch (_) {
          free(built, owned); g = null;
        }
      },
      dispose() { free(g); g = null; } });
  } catch (_) {}
  function free(root, extra) {
    const seen = new Set();
    const disp = o => {
      if (!o || seen.has(o)) return;
      seen.add(o);
      if (o.map && !seen.has(o.map)) { seen.add(o.map); try { if (typeof o.map.dispose === 'function') o.map.dispose(); } catch (_) {} }
      try { if (typeof o.dispose === 'function') o.dispose(); } catch (_) {}
    };
    if (root) {
      try {
        if (!root.userData) root.userData = {};
        if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
      } catch (_) {}
      try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
      try {
        if (typeof root.traverse === 'function') root.traverse(c => {
          if (!c || !c.isMesh) return;
          if (c.geometry) disp(c.geometry);
          const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
          for (const m0 of mats) disp(m0);
          if (c.isInstancedMesh && !seen.has(c)) { seen.add(c); try { if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } catch (_) {} }
        });
      } catch (_) {}
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
})();
