// אינטרקום פלדה על עמוד בטון ליד שער ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-intercom), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-intercom', order: 123,
    init(world) {
      const T = THREE, X = -1.6, Z = 3; /* משוער */
      const post = new T.Mesh(new T.BoxGeometry(0.25, 1.5, 0.25), new T.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.95, metalness: 0 })); /* משוער */
      post.position.set(X, 0.75, Z); /* משוער */
      const panel = new T.Mesh(new T.BoxGeometry(0.05, 0.26, 0.14), new T.MeshStandardMaterial({ color: 0xb8b8b4, roughness: 0.35, metalness: 0.7 })); /* משוער – העומק לאורך x */
      panel.position.set(X - 0.125 - 0.025, 1.3, Z); /* משוער – על הפאה -x של העמוד */
      g = new T.Group(); g.name = 'lab-haerez-intercom'; g.add(post, panel);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
