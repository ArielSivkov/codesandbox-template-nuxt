// זוג עמודי שער מטויחים עם כובע בטון, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-gate-pillars-v2), נכתב מחדש ע"י קלוד
// (הטיוטה הגיעה בשורה אחת, כך שהערות // השביתו את רוב הקוד).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168145, N = 632700;
  let g = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-gate-pillars', order: 92,
    init(world) {
      free(g); g = null;
      const placeFn = getPlaceFn();
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
      // כל המידות משוער
      let built = null;
      try {
        const T = THREE, m = new T.Matrix4();
        const pillars = new T.InstancedMesh(new T.BoxGeometry(0.45, 1.6, 0.45), new T.MeshStandardMaterial({ color: 0xbdbab3, roughness: 0.9 }), 2);
        const caps = new T.InstancedMesh(new T.BoxGeometry(0.55, 0.06, 0.55), new T.MeshStandardMaterial({ color: 0x8c8a85, roughness: 0.9 }), 2);
        [-1.6, 1.6].forEach((x, i) => {
          pillars.setMatrixAt(i, m.makeTranslation(x, 0.8, 0));
          caps.setMatrixAt(i, m.makeTranslation(x, 1.63, 0));
        });
        built = new T.Group(); built.name = 'lab-haerez-gate-pillars'; built.add(pillars, caps);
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
