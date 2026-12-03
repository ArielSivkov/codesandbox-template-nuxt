// תמרור עגול (אדום עם עיגול לבן, בלי סמל) על עמוד ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-traffic-sign), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-traffic-sign', order: 115,
    init(world) {
      const T = THREE, X = 2.0, Z = 44; /* משוער */
      const pole = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.4, 10), new T.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.6, metalness: 0.4 })); /* משוער */
      pole.position.set(X, 1.2, Z); /* משוער */
      const red = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.02, 16), new T.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.6 })); /* משוער */
      red.rotation.x = Math.PI / 2; red.position.set(X, 2.1, Z - 0.05); /* משוער – פונה ל-z שלילי */
      const white = new T.Mesh(new T.CylinderGeometry(0.24, 0.24, 0.01, 16), new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 })); /* משוער */
      white.rotation.x = Math.PI / 2; white.position.set(X, 2.1, Z - 0.066); /* משוער – לפני האדום */
      g = new T.Group(); g.name = 'lab-haerez-traffic-sign'; g.add(pole, red, white);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
