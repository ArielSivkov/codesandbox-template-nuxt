// 4 גומות עצים עם שפת בטון, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-tree-guards), נבדק ע"י קלוד (תוקנה הערה משובשת).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-tree-guards', order: 97,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const soil = new T.InstancedMesh(new T.BoxGeometry(1.2, 0.03, 1.2), new T.MeshStandardMaterial({ color: 0x3b2b1e, roughness: 1 }), 4);
      const rim = new T.InstancedMesh(new T.BoxGeometry(1.3, 0.12, 0.08), new T.MeshStandardMaterial({ color: 0xb5b0a6, roughness: 0.9 }), 8);
      for (let i = 0; i < 4; i++) {
        soil.setMatrixAt(i, m.makeTranslation(i * 6, 0.015, 0));
        rim.setMatrixAt(i * 2, m.makeTranslation(i * 6, 0.06, -0.61));
        rim.setMatrixAt(i * 2 + 1, m.makeTranslation(i * 6, 0.06, 0.61));
      }
      g = new T.Group(); g.name = 'lab-haerez-tree-guards'; g.add(soil, rim);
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
