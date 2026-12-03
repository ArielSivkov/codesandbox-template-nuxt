// מרפסת בקומה השלישית בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-balcony), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-balcony', order: 131,
    init(world) {
      const T = THREE, X = -6.0, ZC = 2.0, YS = 6.0; /* משוער – YS = מרכז רצפת המרפסת */
      const slab = new T.Mesh(new T.BoxGeometry(1.2, 0.15, 4.0), new T.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.9, metalness: 0 })); /* משוער */
      slab.position.set(X + 0.6, YS, ZC); /* משוער – בולטת 1.2 מ' מהקיר */
      const panel = new T.Mesh(new T.BoxGeometry(0.02, 0.9, 4.0), new T.MeshStandardMaterial({ color: 0xbfc7cc, roughness: 0.3, metalness: 0.4 })); /* משוער */
      panel.position.set(X + 1.18, YS + 0.075 + 0.45, ZC); /* משוער – על שפת הרצפה */
      const bar = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 4.0), new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4, metalness: 0.5 })); /* משוער */
      bar.position.set(X + 1.175, YS + 0.075 + 0.9 + 0.025, ZC); /* משוער – מאחז יד על המעקה */
      g = new T.Group(); g.name = 'lab-haerez-balcony'; g.add(slab, panel, bar);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
