// שני מכסי ביוב עגולים מיציקת ברזל, בגובה פני המדרכה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-manholes), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-manholes', order: 111,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const lids = new T.InstancedMesh(new T.CylinderGeometry(0.3, 0.3, 0.02, 16), new T.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.7, metalness: 0.6 }), 2); /* משוער */
      lids.setMatrixAt(0, m.makeTranslation(0.3, 0.13, -20)); /* משוער – על משטח המדרכה (0.12) */
      lids.setMatrixAt(1, m.makeTranslation(0.3, 0.13, 15)); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-manholes'; g.add(lids);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
