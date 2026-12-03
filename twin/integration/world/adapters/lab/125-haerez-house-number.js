// שלט מספר בית כחול עם מסגרת לבנה על עמוד ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-house-number), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-house-number', order: 125,
    init(world) {
      const T = THREE, X = -1.5, Z = 12; /* משוער */
      const post = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1.9, 12), new T.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.6, metalness: 0.5 })); /* משוער */
      post.position.set(X, 0.95, Z); /* משוער */
      const border = new T.Mesh(new T.BoxGeometry(0.32, 0.22, 0.008), new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4, metalness: 0.1 })); /* משוער */
      border.position.set(X, 1.75, Z + 0.025 + 0.004); /* משוער – צמוד לעמוד */
      const plate = new T.Mesh(new T.BoxGeometry(0.3, 0.2, 0.01), new T.MeshStandardMaterial({ color: 0x1f4e9c, roughness: 0.3, metalness: 0.1 })); /* משוער – אמייל */
      plate.position.set(X, 1.75, Z + 0.025 + 0.008 + 0.005); /* משוער – לפני המסגרת */
      g = new T.Group(); g.name = 'lab-haerez-house-number'; g.add(post, border, plate);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
