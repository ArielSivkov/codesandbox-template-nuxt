// ספסל ציבורי מעץ עם רגלי מתכת ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-bench), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-bench', order: 114,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const X = 2.0, Z = 20; /* משוער – הצד הארוך לאורך z */
      const woodMat = new T.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.85 }); /* משוער */
      const seat = new T.Mesh(new T.BoxGeometry(0.45, 0.05, 1.8), woodMat); /* משוער – מושב */
      seat.position.set(X, 0.45, Z); /* משוער */
      const back = new T.Mesh(new T.BoxGeometry(0.05, 0.4, 1.8), woodMat); /* משוער – משענת */
      back.rotation.z = -0.1745; back.position.set(X + 0.25, 0.7, Z); /* משוער – הטיה 10° */
      const legs = new T.InstancedMesh(new T.BoxGeometry(0.45, 0.425, 0.06), new T.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.5, metalness: 0.6 }), 2); /* משוער */
      legs.setMatrixAt(0, m.makeTranslation(X, 0.2125, Z - 0.75)); /* משוער */
      legs.setMatrixAt(1, m.makeTranslation(X, 0.2125, Z + 0.75)); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-bench'; g.add(seat, back, legs);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
