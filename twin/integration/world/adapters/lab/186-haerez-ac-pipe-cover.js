// תעלת פלסטיק לבנה לצנרת מזגן ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-ac-pipe-cover), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-ac-pipe-cover',
    order: 186,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m = new T.Mesh(new T.BoxGeometry(0.08, 2.5, 0.06) /* משוער */, new T.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.7, metalness: 0 }));
      m.position.set(X + 0.04, 4.4, 18.6); /* משוער */
      g = new T.Group();
      g.name = 'lab-haerez-ac-pipe-cover';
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
