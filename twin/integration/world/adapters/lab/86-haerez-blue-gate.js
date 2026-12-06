// שער הולכי רגל כחול בין שני עמודי טיח שמנת, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן), נכתב מחדש ע"י קלוד (המסגרת והמוטות היו במקום שגוי, בלי InstancedMesh).
// ראיה: צילום הלילה של אריאל (night-2026-11-30-4). כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168145, N = 632708;
  let g = null;
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-blue-gate', order: 86,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const plaster = new T.MeshStandardMaterial({ color: 0xefe4cc, roughness: 0.9 });
      const blue = new T.MeshStandardMaterial({ color: 0x1f4fa8, metalness: 0.5, roughness: 0.5 });
      const pillars = new T.InstancedMesh(new T.BoxGeometry(0.4, 2.0, 0.4), plaster, 2);
      pillars.setMatrixAt(0, m.makeTranslation(-0.7, 1.0, 0));
      pillars.setMatrixAt(1, m.makeTranslation(0.7, 1.0, 0));
      // כנף: 1.0 רוחב × 1.8 גובה, תחתית 0.05 מ'
      const sides = new T.InstancedMesh(new T.BoxGeometry(0.04, 1.8, 0.04), blue, 2);
      sides.setMatrixAt(0, m.makeTranslation(-0.48, 0.95, 0));
      sides.setMatrixAt(1, m.makeTranslation(0.48, 0.95, 0));
      const rails = new T.InstancedMesh(new T.BoxGeometry(1.0, 0.04, 0.04), blue, 2);
      rails.setMatrixAt(0, m.makeTranslation(0, 0.07, 0));
      rails.setMatrixAt(1, m.makeTranslation(0, 1.83, 0));
      const bars = new T.InstancedMesh(new T.CylinderGeometry(0.012, 0.012, 1.72, 6), blue, 9);
      for (let i = 0; i < 9; i++) bars.setMatrixAt(i, m.makeTranslation(-0.4 + i * 0.1, 0.95, 0));
      const inner = new T.Group(); inner.add(pillars, sides, rails, bars);
      g = new T.Group(); g.name = 'lab-haerez-blue-gate'; g.add(inner);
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
