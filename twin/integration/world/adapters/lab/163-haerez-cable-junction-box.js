// קופסת חיבורי כבלים קטנה על הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-cable-junction-box), אושר כמו שהוא. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-cable-junction-box',
    order: 163,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const box = new T.Mesh(new T.BoxGeometry(0.08, 0.2, 0.15), new T.MeshStandardMaterial({ color: 0xd9d9d4, roughness: 0.6, metalness: 0.2 }));
      box.position.set(X + 0.04, 2.6, 9.25); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-cable-junction-box';
      g.add(box);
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
