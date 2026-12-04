// כבל הארקה של כליא ברק ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-lightning-rod-cable), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-lightning-rod-cable',
    order: 184,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m = new T.Mesh(new T.BoxGeometry(0.01, 6.0, 0.01) /* משוער */, new T.MeshStandardMaterial({ color: 0x9a6b3c, roughness: 0.5, metalness: 0.8 }));
      m.position.set(X + 0.005, 3.0, 3.8); /* משוער */
      g = new T.Group();
      g.name = 'lab-haerez-lightning-rod-cable';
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
