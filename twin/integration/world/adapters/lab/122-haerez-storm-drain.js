// רשת ניקוז (תעלת מי גשם) בכביש ליד אבן השפה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-storm-drain), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-storm-drain', order: 122,
    init(world) {
      const T = THREE, X = 1.55, Z = -6; /* משוער */
      const grate = new T.Mesh(new T.BoxGeometry(0.45, 0.03, 0.9), new T.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.8, metalness: 0.5 })); /* משוער – הצד הארוך לאורך אבן השפה */
      grate.position.set(X, 0.015, Z); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-storm-drain'; g.add(grate);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
