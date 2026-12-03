// שני עציצים גדולים משני צדי הכניסה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-entrance-pots), אושר אחרי איחוד למבנה הקבוע. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-entrance-pots', order: 148,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const pots = new T.InstancedMesh(new T.CylinderGeometry(0.25, 0.25, 0.6, 16), new T.MeshStandardMaterial({ color: 0x7a7a76, roughness: 0.9, metalness: 0 }), 2); /* משוער */
      const plants = new T.InstancedMesh(new T.SphereGeometry(0.3, 12, 10), new T.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 0.9, metalness: 0 }), 2); /* משוער */
      const m = new T.Matrix4();
      [4.7, 7.3].forEach((z, i) => {
        pots.setMatrixAt(i, m.makeTranslation(X + 0.4, 0.3, z)); /* משוער */
        plants.setMatrixAt(i, m.makeTranslation(X + 0.4, 0.85, z)); /* משוער */
      });
      g = new T.Group(); g.name = 'lab-haerez-entrance-pots'; g.add(pots, plants);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
