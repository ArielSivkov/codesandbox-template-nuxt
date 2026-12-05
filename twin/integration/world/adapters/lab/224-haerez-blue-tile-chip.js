// שבר אריח כחול בטיח ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-blue-tile-chip), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-blue-tile-chip',
    order: 224,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.004, 0.05, 0.05) /* משוער */, new T.MeshStandardMaterial({ color: 0x2f6fa8, roughness: 0.3, metalness: 0 }));
      m0.position.set(X + 0.002, 0.6, -4.2); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-blue-tile-chip';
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
