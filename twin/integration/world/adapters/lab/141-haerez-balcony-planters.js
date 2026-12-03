// שני עציצי טרקוטה עם צמחים על רצפת המרפסת (lab/131) ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-balcony-planters), אושר כמו שהוא. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-balcony-planters', order: 141,
    init(world) {
      const T = THREE, X = -6.0, ZS = [0.6, 3.4]; /* משוער */
      const pots = new T.InstancedMesh(new T.CylinderGeometry(0.15, 0.15, 0.3, 12), new T.MeshStandardMaterial({ color: 0xa85a3a, roughness: 0.9 }), 2); /* משוער */
      const plants = new T.InstancedMesh(new T.SphereGeometry(0.18, 10, 8), new T.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 0.9 }), 2); /* משוער */
      const m = new T.Matrix4();
      ZS.forEach((z, i) => {
        pots.setMatrixAt(i, m.makeTranslation(X + 0.5, 6.225, z)); /* על רצפת המרפסת (6.075) */
        plants.setMatrixAt(i, m.makeTranslation(X + 0.5, 6.5, z));
      });
      g = new T.Group(); g.name = 'lab-haerez-balcony-planters'; g.add(pots, plants);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
