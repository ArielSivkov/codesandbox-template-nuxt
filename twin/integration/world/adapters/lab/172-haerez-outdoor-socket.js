// שקע חשמל חיצוני אפור ליד הכניסה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-outdoor-socket), תוקן ע"י קלוד: שורת כותרת. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-outdoor-socket',
    order: 172,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const box = new T.Mesh(new T.BoxGeometry(0.04, 0.1, 0.08), new T.MeshStandardMaterial({ color: 0x9c9c98, roughness: 0.6, metalness: 0.1 }));
      box.position.set(X + 0.02 /* משוער */, 0.9 /* משוער */, 7.0 /* משוער */);
      const lid = new T.Mesh(new T.BoxGeometry(0.005, 0.08, 0.06), new T.MeshStandardMaterial({ color: 0x444444, roughness: 0.6, metalness: 0.1 }));
      lid.position.set(X + 0.0425 /* משוער */, 0.9 /* משוער */, 7.0 /* משוער */);

      g = new T.Group();
      g.name = 'lab-haerez-outdoor-socket';
      g.add(box, lid);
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
