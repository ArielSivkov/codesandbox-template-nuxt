// מרזב (צינור ניקוז גג) אפור על חזית בניין ברחוב הארז, עם יציאה למדרכה.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-downpipe), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-downpipe', order: 126,
    init(world) {
      const T = THREE, X = -6.0, Z = -7; /* משוער – החזית ב-x=-6, החוץ לכיוון +x */
      const pipe = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 6.0, 12), new T.MeshStandardMaterial({ color: 0x8c8c88, roughness: 0.6 })); /* משוער – קוטר 10 ס"מ, גובה 6 מ' */
      pipe.position.set(X + 0.06, 3.0, Z);
      const shoe = new T.Mesh(new T.BoxGeometry(0.3, 0.08, 0.1), new T.MeshStandardMaterial({ color: 0x8c8c88, roughness: 0.6 })); /* משוער – יציאה בתחתית */
      shoe.position.set(X + 0.2, 0.04, Z);
      g = new T.Group(); g.name = 'lab-haerez-downpipe'; g.add(pipe, shoe);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
