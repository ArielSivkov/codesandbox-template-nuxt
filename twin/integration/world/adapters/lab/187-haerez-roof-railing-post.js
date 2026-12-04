// עמודי בטיחות ממתכת על הגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-railing-post), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-railing-post',
    order: 187,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m = new T.InstancedMesh(new T.CylinderGeometry(0.025, 0.025, 1.0, 10) /* משוער */, new T.MeshStandardMaterial({ color: 0x555555, roughness: 0.5, metalness: 0.7 }), 2);
      const M = new T.Matrix4();
      m.setMatrixAt(0, M.makeTranslation(X - 0.5, 6.55, 7.0)); /* משוער */
      m.setMatrixAt(1, M.makeTranslation(X - 0.5, 6.55, 8.0)); /* משוער */
      g = new T.Group();
      g.name = 'lab-haerez-roof-railing-post';
      g.add(m);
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
