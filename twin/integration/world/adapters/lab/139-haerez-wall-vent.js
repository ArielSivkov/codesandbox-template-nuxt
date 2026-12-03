// פתח אוורור (סבכה) על חזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-wall-vent), אושר כמעט כמו שהוא. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-wall-vent', order: 139,
    init(world) {
      const T = THREE, X = -6.0, Y = 2.2, Z = -5.5; /* משוער */
      const grille = new T.Mesh(new T.BoxGeometry(0.03, 0.25, 0.25), new T.MeshStandardMaterial({ color: 0xa8a8a4, roughness: 0.5, metalness: 0.4 })); /* משוער */
      grille.position.set(X + 0.015, Y, Z);
      const slots = new T.Mesh(new T.BoxGeometry(0.005, 0.18, 0.18), new T.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.8, metalness: 0.4 })); /* משוער */
      slots.position.set(X + 0.0325, Y, Z); /* לפני הסבכה */
      g = new T.Group(); g.name = 'lab-haerez-wall-vent'; g.add(grille, slots);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
