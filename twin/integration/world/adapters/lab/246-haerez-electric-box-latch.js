// בריח של ארון חשמל ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-electric-box-latch), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-electric-box-latch',
    order: 246,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.015, 0.03, 0.02) /* משוער */, new T.MeshStandardMaterial({ color: 0x7a7d80, roughness: 0.6, metalness: 0.7 }));
      m0.position.set(X + 0.0075, 1.3, 3.3); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-electric-box-latch';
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
