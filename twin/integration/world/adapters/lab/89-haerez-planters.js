// 5 אדניות בטון מרובעות עם שיח על המדרכה, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן), נכתב מחדש ע"י קלוד (10 במקום 5, כל המופעים נפלו לאותה נקודה).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168110, N = 632716, COUNT = 5, GAP = 3;
  let g = null;
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-planters', order: 89,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      // כל המידות משוער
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
      g = new T.Group(); g.name = 'lab-haerez-planters'; g.add(inner);
      g.traverse(c => { if (c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
      if (hasPlace) window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (!g.userData) g.userData = {};
      g.userData.__disposed = true;
      if (g.parent) g.parent.remove(g);
      const gs = new Set(), ms = new Set(), ts = new Set();
      g.traverse(c => {
        if (c.isMesh) {
          if (c.geometry) gs.add(c.geometry);
          const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
          for (const mat of mats) if (mat) { ms.add(mat); if (mat.map) ts.add(mat.map); }
          if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose();
        }
      });
      gs.forEach(x => x.dispose && x.dispose());
      ts.forEach(x => x.dispose && x.dispose());
      ms.forEach(x => x.dispose && x.dispose());
      g = null;
    } });
})();
