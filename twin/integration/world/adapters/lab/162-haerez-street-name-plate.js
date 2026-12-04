// שלט שם רחוב כחול על הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-street-name-plate), אושר כמו שהוא. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-street-name-plate',
    order: 162,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const plate = new T.Mesh(new T.BoxGeometry(0.02, 0.3, 0.6), new T.MeshStandardMaterial({ color: 0x1f4e9a, roughness: 0.4, metalness: 0.3 }));
      plate.position.set(X + 0.01, 2.8, 16.6); /* משוער */
      const panel = new T.Mesh(new T.BoxGeometry(0.005, 0.22, 0.52), new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5, metalness: 0.1 }));
      panel.position.set(X + 0.0225, 2.8, 16.6); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-street-name-plate';
      g.add(plate, panel);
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
