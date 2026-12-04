// דוד שמש על הגג השטוח ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-solar-heater), תוקן ע"י קלוד: צד הגג (X פחות), 3 ארגומנטים ל-BoxGeometry, שורת כותרת. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-solar-heater',
    order: 167,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const tank = new T.Mesh(new T.BoxGeometry(0.6, 0.6, 1.6), new T.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.5, metalness: 0.3 }));
      tank.position.set(X - 2.5 /* משוער */, 6.6 /* משוער */, 12.0 /* משוער */);
      const panel = new T.Mesh(new T.BoxGeometry(1.0, 0.06, 2.0), new T.MeshStandardMaterial({ color: 0x1c2a4a, roughness: 0.3, metalness: 0.4 }));
      panel.position.set(X - 1.6 /* משוער */, 6.45 /* משוער */, 12.0 /* משוער */);
      const legs = new T.InstancedMesh(new T.BoxGeometry(0.04, 0.4, 0.04), new T.MeshStandardMaterial({ color: 0x888888, roughness: 0.5, metalness: 0.7 }), 4);
      const m_legs = new T.Matrix4();
      legs.setMatrixAt(0, m_legs.makeTranslation(X - 2.0 /* משוער */, 6.3 /* משוער */, 11.1 /* משוער */));
      legs.setMatrixAt(1, m_legs.makeTranslation(X - 2.0 /* משוער */, 6.3 /* משוער */, 12.9 /* משוער */));
      legs.setMatrixAt(2, m_legs.makeTranslation(X - 1.2 /* משוער */, 6.3 /* משוער */, 11.1 /* משוער */));
      legs.setMatrixAt(3, m_legs.makeTranslation(X - 1.2 /* משוער */, 6.3 /* משוער */, 12.9 /* משוער */));

      g = new T.Group();
      g.name = 'lab-haerez-roof-solar-heater';
      g.add(tank, panel, legs);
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
