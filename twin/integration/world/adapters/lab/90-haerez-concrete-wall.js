// קיר גבול נמוך מבטון אפור, רחוב הארז – צילום night-2026-11-30-2.jpg (משמאל). טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-concrete-wall), נבדק ע"י קלוד; תוקנה הכותרת (נכתב "חומת ברזל").
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168128, N = 632712; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-concrete-wall', order: 90,
    init(world) {
      // כל המידות משוער
      const T = THREE;
      const wall = new T.Mesh(new T.BoxGeometry(10, 1.2, 0.2), new T.MeshStandardMaterial({ color: 0x8c8a85, roughness: 0.95 })); /* משוער */
      wall.position.y = 0.6;
      const coping = new T.Mesh(new T.BoxGeometry(10, 0.06, 0.25), new T.MeshStandardMaterial({ color: 0x9e9b95, roughness: 0.95 })); /* משוער */
      coping.position.y = 1.23;
      g = new T.Group(); g.name = 'lab-haerez-concrete-wall'; g.add(wall, coping);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
