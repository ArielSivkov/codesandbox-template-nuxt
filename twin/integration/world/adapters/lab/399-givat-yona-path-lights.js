// עמודוני תאורה נמוכים (0.8 מ') · שביל גבעת יונה ליד הפרגולה · כל המידות משוער (E≈163600 N≈635900 משוער).
// טיוטת qwen2.5-coder (t:lab-givat-yona-path-lights-20261209g), נבדק ע"י קלוד.
(function () {
  'use strict';
  const E = 163600, N = 635900; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-jonah-path-lights', order: 102,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const poleMaterial = new T.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.8 });
      const headMaterial = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd27a, emissiveIntensity: 0.3, roughness: 0.2 });
      const poles = new T.InstancedMesh(new T.CylinderGeometry(0.07, 0.07, 0.8, 8), poleMaterial, 10); /* משוער */
      const heads = new T.InstancedMesh(new T.CylinderGeometry(0.11, 0.11, 0.12, 12), headMaterial, 10); /* משוער */
      for (let i = 0; i < 10; i++) {
        const z = -i * 6; /* משוער – מרווח 6 מ' */
        poles.setMatrixAt(i, m.makeTranslation(0, 0.4, z));
        heads.setMatrixAt(i, m.makeTranslation(0, 0.86, z));
      }
      g = new T.Group(); g.name = 'lab-jonah-path-lights'; g.add(poles, heads);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const mats = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); mats.add(c.material); } });
      mats.forEach(x => x.dispose());
      g = null;
    } });
})();
