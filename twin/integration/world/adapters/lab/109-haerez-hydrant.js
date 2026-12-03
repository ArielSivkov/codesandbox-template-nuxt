// ברז כיבוי אש אדום על המדרכה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-hydrant), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-hydrant', order: 109,
    init(world) {
      const T = THREE, m = new T.Matrix4(), X = 1.9, Z = 12; /* משוער */
      const mat = () => new T.MeshStandardMaterial({ color: 0xc0281e, roughness: 0.6 });
      const body = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.75, 16), mat()); /* משוער */
      body.position.set(X, 0.375, Z); /* משוער */
      const cap = new T.Mesh(new T.SphereGeometry(0.11, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat()); /* משוער */
      cap.position.set(X, 0.75, Z); /* משוער */
      const outlets = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.035, 0.1, 10), mat(), 2); /* משוער */
      const r = new T.Matrix4().makeRotationX(Math.PI / 2);
      outlets.setMatrixAt(0, m.makeTranslation(X, 0.5, Z + 0.12).multiply(r)); /* משוער */
      outlets.setMatrixAt(1, m.makeTranslation(X, 0.5, Z - 0.12).multiply(r)); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-hydrant'; g.add(body, cap, outlets);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
