// אדני אבן מתחת לשני חלונות הקרקע (lab/133) ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-window-sills), אושר כמו שהוא. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-window-sills', order: 145,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const sills = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.04, 1.1), new T.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.8, metalness: 0 }), 2); /* משוער */
      const m = new T.Matrix4();
      [10.5, 12.5].forEach((z, i) => sills.setMatrixAt(i, m.makeTranslation(X + 0.06, 0.98, z))); /* משוער – ראש האדן בתחתית החלון (1.0) */
      g = new T.Group(); g.name = 'lab-haerez-window-sills'; g.add(sills);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
