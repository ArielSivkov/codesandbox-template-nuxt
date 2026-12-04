// מרזב אופקי בקצה הגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-gutter), תוקן ע"י קלוד: שורת כותרת. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-gutter',
    order: 169,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const gutter = new T.Mesh(new T.BoxGeometry(0.12, 0.1, 14.0), new T.MeshStandardMaterial({ color: 0xd8d6d0, roughness: 0.6, metalness: 0.3 }));
      gutter.position.set(X + 0.06 /* משוער */, 6.05 /* משוער */, 11.0 /* משוער */);

      g = new T.Group();
      g.name = 'lab-haerez-roof-gutter';
      g.add(gutter);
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
