// שתי מכוניות חונות לאורך המדרכה, רחוב הארז – צילומים night-2026-11-30-2.jpg (לבנה) ו-night-2026-11-30-3.jpg (כהה). בלי לוחיות רישוי.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-parked-cars), נבדק ע"י קלוד; תוקן: 5 רשתות (מעל 4), גלגלים שקועים (y=0.11 במקום רדיוס), גלגלי מכונית 2 לא ממורכזים, כותרת משובשת.
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168122, N = 632700; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-parked-cars', order: 91,
    init(world) {
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const xs = [0, 6], cols = [0xeeeeee, 0x2a2d33]; /* משוער */
      const body = new T.InstancedMesh(new T.BoxGeometry(4.4, 0.8, 1.8), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), 2);
      const cabin = new T.InstancedMesh(new T.BoxGeometry(2.3, 0.6, 1.65), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), 2);
      const c = new T.Color();
      xs.forEach((x, i) => {
        body.setMatrixAt(i, m.makeTranslation(x, 0.55, 0)); body.setColorAt(i, c.setHex(cols[i]));
        cabin.setMatrixAt(i, m.makeTranslation(x - 0.2, 1.25, 0)); cabin.setColorAt(i, c.setHex(cols[i]));
      });
      const wg = new T.CylinderGeometry(0.32, 0.32, 0.22, 16); wg.rotateX(Math.PI / 2);
      const wheels = new T.InstancedMesh(wg, new T.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 }), 8);
      let k = 0;
      xs.forEach(x => [-1.4, 1.4].forEach(dx => [-0.8, 0.8].forEach(dz => wheels.setMatrixAt(k++, m.makeTranslation(x + dx, 0.32, dz)))));
      g = new T.Group(); g.name = 'lab-haerez-parked-cars'; g.add(body, cabin, wheels);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
