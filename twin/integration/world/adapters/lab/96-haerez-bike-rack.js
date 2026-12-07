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
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-bike-rack', order: 96,
    init(world) {
      free(g); g = null;
      const placeFn = getPlaceFn();
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
      // כל המידות משוער
      let built = null;
      try {
        const T = THREE, m = new T.Matrix4();
        const mat = new T.MeshStandardMaterial({ color: 0x6d7072, metalness: 0.5, roughness: 0.5 });
        const posts = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.8, 0.05), mat, 10);
        const bars = new T.InstancedMesh(new T.BoxGeometry(0.55, 0.05, 0.05), mat.clone(), 5);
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
        free(built); g = null;
      }
    },
    dispose() { free(g); g = null; } });
  function free(root) {
    if (!root) return;
    try {
      if (!root.userData) root.userData = {};
      if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
    } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const gs = new Set(), ms = new Set(), ts = new Set();
    try {
      if (typeof root.traverse === 'function') root.traverse(c => {
        if (!c || !c.isMesh) return;
        if (c.geometry) gs.add(c.geometry);
        const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
        for (const m0 of mats) if (m0) { ms.add(m0); if (m0.map) ts.add(m0.map); }
        try { if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } catch (_) {}
      });
    } catch (_) {}
    gs.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
    ts.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
    ms.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
  }
})();
