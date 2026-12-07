// 4 פחי אשפה ירוקים עירוניים ליד השער ברחוב הארז – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד (גלגלים, InstancedMesh).
// ראיה: פח ירוק בצילום הלילה של אריאל (night-2026-11-30-4). כל המידות משוער · המיקום משוער (ליד השער, לא נמדד).
(function () {
  'use strict';
  const E = 168140, N = 632705, COUNT = 4, GAP = 0.8;
  let g = null;
  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function hasThree(T) { return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function' && typeof T.BoxGeometry === 'function' && typeof T.CylinderGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function'); }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-bins', order: 84,
    init(world) {
      free(g); g = null;
      const placeFn = getPlaceFn();
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || !hasThree(THREE)) return;
      // כל המידות משוער
      const T = THREE;
      g = new T.Group(); g.name = 'lab-haerez-bins';
      try {
        const m = new T.Matrix4();
        const body = new T.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.8 });
        const lid = new T.MeshStandardMaterial({ color: 0x24532d, roughness: 0.8 });
        const black = new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
        const bodies = new T.InstancedMesh(new T.BoxGeometry(0.6, 1.0, 0.7), body, COUNT);
        const lids = new T.InstancedMesh(new T.BoxGeometry(0.64, 0.05, 0.74), lid, COUNT);
        const wheels = new T.InstancedMesh(new T.CylinderGeometry(0.1, 0.1, 0.06, 12).rotateZ(Math.PI / 2), black, COUNT * 2);
        for (let i = 0; i < COUNT; i++) {
          const x = i * GAP;
          bodies.setMatrixAt(i, m.makeTranslation(x, 0.5, 0));
          lids.setMatrixAt(i, m.makeTranslation(x, 1.025, 0));
          wheels.setMatrixAt(i * 2, m.makeTranslation(x - 0.25, 0.1, -0.3));
          wheels.setMatrixAt(i * 2 + 1, m.makeTranslation(x + 0.25, 0.1, -0.3));
        }
        const inner = new T.Group(); inner.add(bodies, lids, wheels);
        g.add(inner);
        g.traverse(c => { if (c && c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
        if (placeFn) placeFn(g, E, N); else if (hasScene) world.scene.add(g);
      } catch (_) { free(g); g = null; }
    },
    dispose() { free(g); g = null; } });
  function free(root) {
    if (!root) return;
    try { if (!root.userData) root.userData = {}; root.userData.__disposed = true; } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const gs = new Set(), ms = new Set(), ts = new Set();
    if (typeof root.traverse === 'function') {
      try {
        root.traverse(c => {
          if (!c) return;
          if (c.isMesh || c.isInstancedMesh) {
            if (c.geometry) gs.add(c.geometry);
            const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
            for (const m of mats) if (m) { ms.add(m); if (m.map) ts.add(m.map); }
          }
          try { if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } catch (_) {}
        });
      } catch (_) {}
    }
    gs.forEach(x => { try { if (x && typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
    ts.forEach(x => { try { if (x && typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
    ms.forEach(x => { try { if (x && typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
  }
})();
