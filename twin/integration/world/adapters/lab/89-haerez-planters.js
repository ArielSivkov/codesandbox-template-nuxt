// 5 אדניות בטון מרובעות עם שיח על המדרכה, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן), נכתב מחדש ע"י קלוד (10 במקום 5, כל המופעים נפלו לאותה נקודה).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168110, N = 632716, COUNT = 5, GAP = 3;
  let g = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.SphereGeometry === 'function'
      && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-planters', order: 89,
    init(world) {
      free(g); g = null;
      const placeFn = getPlaceFn();
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
      // כל המידות משוער
      let built = null;
      try {
        const T = THREE, m = new T.Matrix4();
        const box = new T.InstancedMesh(new T.BoxGeometry(0.8, 0.5, 0.8), new T.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.95 }), COUNT);
        const soil = new T.InstancedMesh(new T.BoxGeometry(0.7, 0.02, 0.7), new T.MeshStandardMaterial({ color: 0x3b2b1e, roughness: 1 }), COUNT);
        const shrub = new T.InstancedMesh(new T.SphereGeometry(0.35, 10, 8).scale(1, 0.7, 1), new T.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 1 }), COUNT);
        for (let i = 0; i < COUNT; i++) {
          const x = i * GAP;
          box.setMatrixAt(i, m.makeTranslation(x, 0.25, 0));
          soil.setMatrixAt(i, m.makeTranslation(x, 0.5, 0));
          shrub.setMatrixAt(i, m.makeTranslation(x, 0.75, 0));
        }
        const inner = new T.Group(); inner.add(box, soil, shrub);
        built = new T.Group(); built.name = 'lab-haerez-planters'; built.add(inner);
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
        for (const mat of mats) if (mat) { ms.add(mat); if (mat.map) ts.add(mat.map); }
        try { if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } catch (_) {}
      });
    } catch (_) {}
    gs.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
    ts.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
    ms.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
  }
})();
