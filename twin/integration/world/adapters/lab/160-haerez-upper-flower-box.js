// ארגז פרחים מתחת לחלון בקומה השנייה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-upper-flower-box), תוקן ע"י קלוד (let בתוך const – שגיאת תחביר). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-upper-flower-box', order: 160,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const box = new T.Mesh(new T.BoxGeometry(0.2, 0.2, 0.9), new T.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.8, metalness: 0.3 })); /* משוער */
      box.position.set(X + 0.1, 3.75, 8.0); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-upper-flower-box'; g.add(box);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
