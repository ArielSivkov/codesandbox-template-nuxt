// אדני אבן מתחת לחלונות הקומה השנייה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-upper-sills), תוקן ע"י קלוד (setPosition הוחלף ב-makeTranslation). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-upper-sills', order: 156,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const sills = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.05, 1.1), new T.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.85, metalness: 0 }), 4); /* משוער */
      const m = new T.Matrix4();
      [8.0, 10.5, 12.5, 15.0].forEach((z, i) => sills.setMatrixAt(i, m.makeTranslation(X + 0.06, 3.975, z))); /* משוער – ראש האדן בתחתית חלונות 144 (4.0) */
      g = new T.Group(); g.name = 'lab-haerez-upper-sills'; g.add(sills);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
