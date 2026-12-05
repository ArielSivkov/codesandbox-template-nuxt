// שלט חניה פרטית כחול על הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-private-parking-sign), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-private-parking-sign',
    order: 201,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.01, 0.3, 0.4) /* משוער */, new T.MeshStandardMaterial({ color: 0x1f4fa8, roughness: 0.5, metalness: 0 }));
      m0.position.set(X + 0.005, 1.7, -0.8); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-private-parking-sign';
      g.add(m0);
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
