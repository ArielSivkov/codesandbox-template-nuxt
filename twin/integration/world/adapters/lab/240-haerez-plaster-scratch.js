// שריטה אופקית בטיח ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-plaster-scratch), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-plaster-scratch',
    order: 240,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.005, 0.35) /* משוער */, new T.MeshStandardMaterial({ color: 0xa9a294, roughness: 1, metalness: 0 }));
      m0.position.set(X + 0.001, 1.25, -2.4); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-plaster-scratch';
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
