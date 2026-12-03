// תמרור עגול "אין חניה" (כחול עם טבעת אדומה) על עמוד אפור ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-no-parking-sign), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-no-parking-sign', order: 118,
    init(world) {
      const T = THREE, X = 2.0, Z = 8; /* משוער */
      const pole = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.4, 10), new T.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.5, metalness: 0.6 })); /* משוער */
      pole.position.set(X, 1.2, Z); /* משוער */
      const ring = new T.Mesh(new T.CylinderGeometry(0.33, 0.33, 0.015, 16), new T.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5, metalness: 0.2 })); /* משוער */
      ring.rotation.x = Math.PI / 2; ring.position.set(X, 2.1, Z - 0.04); /* משוער – פונה ל-z שלילי */
      const disc = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.02, 16), new T.MeshStandardMaterial({ color: 0x1f4e9c, roughness: 0.5, metalness: 0.2 })); /* משוער */
      disc.rotation.x = Math.PI / 2; disc.position.set(X, 2.1, Z - 0.056); /* משוער – לפני הטבעת */
      g = new T.Group(); g.name = 'lab-haerez-no-parking-sign'; g.add(pole, ring, disc);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
