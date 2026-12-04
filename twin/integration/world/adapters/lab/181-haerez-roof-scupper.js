// צינור ניקוז קצר מהגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-scupper), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-scupper',
    order: 181,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m = new T.Mesh(new T.BoxGeometry(0.25, 0.08, 0.12) /* משוער */, new T.MeshStandardMaterial({ color: 0x8c8c8c, roughness: 0.6, metalness: 0.3 }));
      m.position.set(X + 0.125, 5.9, 5.0); /* משוער */
      g = new T.Group();
      g.name = 'lab-haerez-roof-scupper';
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
