// צינור גז צהוב אנכי על הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-yellow-gas-pipe), תוקן ע"י קלוד: שורת כותרת. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-yellow-gas-pipe',
    order: 173,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const pipe = new T.Mesh(new T.BoxGeometry(0.03, 2.5, 0.03), new T.MeshStandardMaterial({ color: 0xd4b000, roughness: 0.5, metalness: 0.4 }));
      pipe.position.set(X + 0.015 /* משוער */, 1.25 /* משוער */, 17.2 /* משוער */);
      const clips = new T.InstancedMesh(new T.BoxGeometry(0.04, 0.03, 0.06), new T.MeshStandardMaterial({ color: 0x777777, roughness: 0.5, metalness: 0.6 }), 2);
      const m_clips = new T.Matrix4();
      clips.setMatrixAt(0, m_clips.makeTranslation(X + 0.02 /* משוער */, 0.6 /* משוער */, 17.2 /* משוער */));
      clips.setMatrixAt(1, m_clips.makeTranslation(X + 0.02 /* משוער */, 1.9 /* משוער */, 17.2 /* משוער */));

      g = new T.Group();
      g.name = 'lab-haerez-yellow-gas-pipe';
      g.add(pipe, clips);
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
