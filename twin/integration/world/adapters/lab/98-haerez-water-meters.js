// גומחת מוני מים בקיר עם 4 מונים כחולים, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-water-meters), נבדק ע"י קלוד; נכתב מחדש: T.Quaternion.Euler לא קיים (קריסה) והגומחה שקעה מתחת לקרקע.
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168133, N = 632711;
  let g = null;
  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function hasThree(T) { return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function' && typeof T.InstancedMesh === 'function' && typeof T.BoxGeometry === 'function' && typeof T.CylinderGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function'); }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-water-meters', order: 98,
    init(world) {
      free(g); g = null;
      const placeFn = getPlaceFn();
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
      // כל המידות משוער
      const T = THREE;
      g = new T.Group(); g.name = 'lab-haerez-water-meters';
      try {
        const m = new T.Matrix4();
        const niche = new T.Mesh(new T.BoxGeometry(1.6, 0.9, 0.35), new T.MeshStandardMaterial({ color: 0xb9b4aa, roughness: 0.9 }));
        niche.position.y = 0.45;
        const meters = new T.InstancedMesh(new T.CylinderGeometry(0.07, 0.07, 0.1, 16), new T.MeshStandardMaterial({ color: 0x2f5fa8, roughness: 0.5 }), 4);
        const rot = new T.Matrix4().makeRotationX(Math.PI / 2);
        [-0.5, -0.17, 0.17, 0.5].forEach((x, i) => meters.setMatrixAt(i, m.makeTranslation(x, 0.5, 0.2).multiply(rot)));
        g.add(niche, meters);
        g.traverse(c => { if (c && c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
        if (placeFn) placeFn(g, E, N); else world.scene.add(g);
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
            for (const mat of mats) if (mat) { ms.add(mat); if (mat.map) ts.add(mat.map); }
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
