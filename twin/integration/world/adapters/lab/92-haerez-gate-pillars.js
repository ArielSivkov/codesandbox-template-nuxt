// זוג עמודי שער מטויחים עם כובע בטון, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-gate-pillars-v2), נכתב מחדש ע"י קלוד
// (הטיוטה הגיעה בשורה אחת, כך שהערות // השביתו את רוב הקוד).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168145, N = 632700;
  let g = null;
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-gate-pillars', order: 92,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const pillars = new T.InstancedMesh(new T.BoxGeometry(0.45, 1.6, 0.45), new T.MeshStandardMaterial({ color: 0xbdbab3, roughness: 0.9 }), 2);
      const caps = new T.InstancedMesh(new T.BoxGeometry(0.55, 0.06, 0.55), new T.MeshStandardMaterial({ color: 0x8c8a85, roughness: 0.9 }), 2);
      [-1.6, 1.6].forEach((x, i) => {
        pillars.setMatrixAt(i, m.makeTranslation(x, 0.8, 0));
        caps.setMatrixAt(i, m.makeTranslation(x, 1.63, 0));
      });
      g = new T.Group(); g.name = 'lab-haerez-gate-pillars'; g.add(pillars, caps);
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
