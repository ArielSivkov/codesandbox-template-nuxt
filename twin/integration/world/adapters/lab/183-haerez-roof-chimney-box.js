// תיבת אוורור מבטון על הגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-chimney-box), נבדק ע"י קלוד: X פחות במקום X פלוס (הגג בתוך קו החזית). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-chimney-box',
    order: 183,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const box = new T.Mesh(new T.BoxGeometry(0.4, 0.8, 0.4) /* משוער */, new T.MeshStandardMaterial({ color: 0xbdb8ad, roughness: 0.9, metalness: 0 }));
      box.position.set(X - 3.0, 6.4, 12.5); /* משוער */
      const grille = new T.Mesh(new T.BoxGeometry(0.42, 0.1, 0.42) /* משוער */, new T.MeshStandardMaterial({ color: 0x6e6e6e, roughness: 0.5, metalness: 0.6 }));
      grille.position.set(X - 3.0, 6.85, 12.5); /* משוער */
      g = new T.Group();
      g.name = 'lab-haerez-roof-chimney-box';
      g.add(box, grille);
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
