// מצלמת אבטחה קטנה על הקיר ליד הכניסה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-security-camera), אושר כמו שהוא. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-security-camera',
    order: 164,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const bracket = new T.Mesh(new T.BoxGeometry(0.04, 0.06, 0.06), new T.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.5, metalness: 0.5 }));
      bracket.position.set(X + 0.02, 2.7, 4.6); /* משוער */
      const body = new T.Mesh(new T.BoxGeometry(0.18, 0.08, 0.08), new T.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4, metalness: 0.3 }));
      body.position.set(X + 0.13, 2.7, 4.6); /* משוער */
      const lens = new T.Mesh(new T.BoxGeometry(0.01, 0.05, 0.05), new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.1, metalness: 0.5 }));
      lens.position.set(X + 0.225, 2.7, 4.6); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-security-camera';
      g.add(bracket, body, lens);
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
