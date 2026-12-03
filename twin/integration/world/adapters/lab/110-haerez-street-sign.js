// עמוד שלט שם רחוב (לבן עם מסגרת כחולה, בלי טקסט) ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-street-sign), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-street-sign', order: 110,
    init(world) {
      const T = THREE, X = 2.0, Z = 28; /* משוער */
      const pole = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.6, 10), new T.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.6, metalness: 0.4 })); /* משוער */
      pole.position.set(X, 1.3, Z); /* משוער */
      const frame = new T.Mesh(new T.BoxGeometry(0.74, 0.29, 0.02), new T.MeshStandardMaterial({ color: 0x1f4e9c, roughness: 0.7 })); /* משוער */
      frame.position.set(X, 2.45, Z - 0.02); /* משוער – מאחורי הלוח הלבן */
      const sign = new T.Mesh(new T.BoxGeometry(0.7, 0.25, 0.02), new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7 })); /* משוער */
      sign.position.set(X, 2.45, Z); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-street-sign'; g.add(pole, frame, sign);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
