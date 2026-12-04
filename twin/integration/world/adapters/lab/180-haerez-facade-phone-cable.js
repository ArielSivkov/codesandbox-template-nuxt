// כבל טלפון אופקי על החזית ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-facade-phone-cable), נבדק ע"י קלוד: metalness של הכבל 0.5→0 לפי המפרט. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-facade-phone-cable',
    order: 180,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const cable = new T.Mesh(new T.BoxGeometry(0.01, 0.01, 6.0) /* משוער */, new T.MeshStandardMaterial({ color: 0x222222, roughness: 0.7, metalness: 0 }));
      cable.position.set(X + 0.03, 5.5, 14.0); /* משוער */
      const clips = new T.InstancedMesh(new T.BoxGeometry(0.03, 0.02, 0.02) /* משוער */, new T.MeshStandardMaterial({ color: 0x777777, roughness: 0.5, metalness: 0.5 }), 2);
      const m = new T.Matrix4();
      clips.setMatrixAt(0, m.makeTranslation(X + 0.015, 5.5, 12.0)); /* משוער */
      clips.setMatrixAt(1, m.makeTranslation(X + 0.015, 5.5, 16.0)); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-facade-phone-cable';
      g.add(cable, clips);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
      else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    }
  });
}());
