// לוח הגנה מאלומיניום בתחתית הדלת ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-door-kick-plate), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-door-kick-plate',
    order: 263,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.004, 0.25, 0.9) /* משוער */, new T.MeshStandardMaterial({ color: 0xb8b8b8, roughness: 0.35, metalness: 0.8 }));
      m0.position.set(X + 0.002, 0.125, -4.0); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-door-kick-plate';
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
