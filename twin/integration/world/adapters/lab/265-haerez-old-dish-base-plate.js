// פלטת בסיס ישנה של צלחת לוויין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-old-dish-base-plate), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-old-dish-base-plate',
    order: 265,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.01, 0.12, 0.12) /* משוער */, new T.MeshStandardMaterial({ color: 0x7a7a74, roughness: 0.7, metalness: 0.5 }));
      m0.position.set(X + 0.005, 4.6, 1.0); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-old-dish-base-plate';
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
