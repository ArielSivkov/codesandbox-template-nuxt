// מכל מיחזור נייר כחול עם מכסה כהה על ארבעה גלגלים ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-paper-bin), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-paper-bin', order: 117,
    init(world) {
      const T = THREE, X = 2.0, Z = -13; /* משוער */
      const body = new T.Mesh(new T.BoxGeometry(1.3, 1.35, 1.1), new T.MeshStandardMaterial({ color: 0x1f5fa8, roughness: 0.7, metalness: 0.05 })); /* משוער */
      body.position.set(X, 0.12 + 0.675, Z); /* משוער – על הגלגלים */
      const lid = new T.Mesh(new T.BoxGeometry(1.35, 0.06, 1.15), new T.MeshStandardMaterial({ color: 0x173f73, roughness: 0.7, metalness: 0.05 })); /* משוער */
      lid.position.set(X, 1.47 + 0.03, Z); /* משוער */
      const wheels = new T.InstancedMesh(new T.CylinderGeometry(0.08, 0.08, 0.12, 12), new T.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9, metalness: 0 }), 4); /* משוער */
      const m = new T.Matrix4(); let i = 0;
      for (const dx of [-0.55, 0.55]) for (const dz of [-0.45, 0.45]) wheels.setMatrixAt(i++, m.makeTranslation(X + dx, 0.06, Z + dz)); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-paper-bin'; g.add(body, lid, wheels);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
