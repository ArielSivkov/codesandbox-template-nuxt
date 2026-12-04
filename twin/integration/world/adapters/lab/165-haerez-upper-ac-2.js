// מעבה מזגן שני על מדף בקומה השנייה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-upper-ac-2), אושר כמו שהוא. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-upper-ac-2',
    order: 165,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const body = new T.Mesh(new T.BoxGeometry(0.3, 0.55, 0.8), new T.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.6, metalness: 0.2 }));
      body.position.set(X + 0.15, 3.3, 9.25); /* משוער */
      const grille = new T.Mesh(new T.BoxGeometry(0.01, 0.4, 0.4), new T.MeshStandardMaterial({ color: 0x333333, roughness: 0.7, metalness: 0.3 }));
      grille.position.set(X + 0.305, 3.3, 9.05); /* משוער */
      const brackets = new T.InstancedMesh(new T.BoxGeometry(0.35, 0.04, 0.04), new T.MeshStandardMaterial({ color: 0x777777, roughness: 0.5, metalness: 0.7 }), 2);
      const m = new T.Matrix4();
      [8.95, 9.55].forEach((z, i) => brackets.setMatrixAt(i, m.makeTranslation(X + 0.175, 3.0, z))); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-upper-ac-2';
      g.add(body, grille, brackets);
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
