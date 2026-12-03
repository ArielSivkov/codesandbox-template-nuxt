// צלחת לוויין על זרוע בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-sat-dish), תוקן ונבדק ע"י קלוד (הצלחת לא נגעה בזרוע). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-sat-dish', order: 130,
    init(world) {
      const T = THREE, X = -6.0, YB = 4.6, Z = -2.5; /* משוער */
      const arm = new T.Mesh(new T.BoxGeometry(0.4, 0.04, 0.04), new T.MeshStandardMaterial({ color: 0x7a7a7a, roughness: 0.4, metalness: 0.6 })); /* משוער */
      const dish = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.03, 16), new T.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5 })); /* משוער – קוטר 60 ס"מ */
      arm.position.set(X + 0.2, YB, Z);
      dish.position.set(X + 0.415, YB, Z);
      dish.rotation.z = Math.PI / 2;
      g = new T.Group(); g.name = 'lab-haerez-sat-dish'; g.add(arm, dish);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
