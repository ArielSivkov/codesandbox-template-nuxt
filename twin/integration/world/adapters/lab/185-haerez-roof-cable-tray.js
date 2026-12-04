// תעלת כבלים ממתכת על הגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-cable-tray), נבדק ע"י קלוד: X פחות במקום X פלוס (הגג בתוך קו החזית). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-cable-tray',
    order: 185,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m = new T.Mesh(new T.BoxGeometry(0.3, 0.08, 4.0) /* משוער */, new T.MeshStandardMaterial({ color: 0xa0a0a0, roughness: 0.5, metalness: 0.6 }));
      m.position.set(X - 1.0, 6.09, 13.0); /* משוער */
      g = new T.Group();
      g.name = 'lab-haerez-roof-cable-tray';
      g.add(m);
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
