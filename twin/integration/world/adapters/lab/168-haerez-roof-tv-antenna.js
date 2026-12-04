// אנטנת טלוויזיה על הגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-tv-antenna), תוקן ע"י קלוד: צד הגג (X פחות), חומר נפרד לכל רשת, שורת כותרת. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-tv-antenna',
    order: 168,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const mast = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 1.5, 8), new T.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.5, metalness: 0.8 }));
      mast.position.set(X - 1.0 /* משוער */, 6.95 /* משוער */, 7.0 /* משוער */);
      const bars = new T.InstancedMesh(new T.BoxGeometry(0.03, 0.03, 0.9), new T.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.5, metalness: 0.8 }), 2);
      const m_bars = new T.Matrix4();
      bars.setMatrixAt(0, m_bars.makeTranslation(X - 1.0 /* משוער */, 7.3 /* משוער */, 7.0 /* משוער */));
      bars.setMatrixAt(1, m_bars.makeTranslation(X - 1.0 /* משוער */, 7.6 /* משוער */, 7.0 /* משוער */));

      g = new T.Group();
      g.name = 'lab-haerez-roof-tv-antenna';
      g.add(mast, bars);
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
