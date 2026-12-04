// פתח יציאה לגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-access-hatch), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-access-hatch',
    order: 176,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const base = new T.Mesh(new T.BoxGeometry(0.9, 0.3, 0.9) /* משוער */, new T.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.9, metalness: 0 }));
      base.position.set(X - 4.5, 6.15, 9.0); /* משוער */
      const lid = new T.Mesh(new T.BoxGeometry(0.8, 0.04, 0.8) /* משוער */, new T.MeshStandardMaterial({ color: 0x7a7a7a, roughness: 0.5, metalness: 0.6 }));
      lid.position.set(X - 4.5, 6.32, 9.0); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-roof-access-hatch';
      g.add(base, lid);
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
