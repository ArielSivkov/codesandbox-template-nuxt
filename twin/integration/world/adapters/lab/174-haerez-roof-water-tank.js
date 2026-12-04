// מכל מים שחור מפלסטיק על הגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-water-tank), תוקן ע"י קלוד: צד הגג (X פחות), שגיאת כתיב בכותרת. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-water-tank',
    order: 174,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const tank = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.9, 16), new T.MeshStandardMaterial({ color: 0x1d1d1d, roughness: 0.7, metalness: 0 }));
      tank.position.set(X - 3.5 /* משוער */, 6.65 /* משוער */, 15.0 /* משוער */);
      const lid = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.05, 12), new T.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.7, metalness: 0 }));
      lid.position.set(X - 3.5 /* משוער */, 7.125 /* משוער */, 15.0 /* משוער */);

      g = new T.Group();
      g.name = 'lab-haerez-roof-water-tank';
      g.add(tank, lid);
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
