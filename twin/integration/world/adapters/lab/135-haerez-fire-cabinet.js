// ארון ברז כיבוי אש אדום בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-fire-cabinet), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-fire-cabinet', order: 135,
    init(world) {
      const T = THREE, X = -6.0; /* משוער */
      const cab = new T.Mesh(new T.BoxGeometry(0.25, 0.8, 0.6), new T.MeshStandardMaterial({ color: 0xb3201c, roughness: 0.5, metalness: 0.3 })); /* משוער */
      cab.position.set(X + 0.125, 1.2, 3.0); /* משוער – צמוד לקיר */
      const label = new T.Mesh(new T.BoxGeometry(0.01, 0.12, 0.4), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0 })); /* משוער */
      label.position.set(X + 0.255, 1.4, 3.0); /* משוער – לפני הדלת, בלי חפיפה */
      g = new T.Group(); g.name = 'lab-haerez-fire-cabinet'; g.add(cab, label);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
