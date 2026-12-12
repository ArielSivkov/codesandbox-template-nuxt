// מדרגות עץ, גבעת יונה – צילומים 085–096 (שקיעה). טיוטת qwen2.5-coder (מודל ענן, t:lab-givat-yona-wood-stairs), נבדק ע"י קלוד; תוקן: הקורות הצדדיות סובבו סביב הציר הלא נכון ולא ישבו לאורך השיפוע.
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 166570, N = 635780; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-wood-stairs', order: 73,
    init(world) {
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const n = 8, rise = 0.17, run = 0.3, w = 1.6; /* משוער */
      const mat = new T.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
      const steps = new T.InstancedMesh(new T.BoxGeometry(w, rise, run), mat, n);
      for (let i = 0; i < n; i++) steps.setMatrixAt(i, m.makeTranslation(0, rise * (i + 0.5), -run * i));
      const len = Math.hypot(n * rise, n * run), ang = Math.atan2(n * rise, n * run); /* משוער */
      const str = new T.InstancedMesh(new T.BoxGeometry(0.06, 0.25, len), mat, 2);
      const rot = new T.Matrix4().makeRotationX(ang);
      [-(w / 2 + 0.03), w / 2 + 0.03].forEach((x, i) =>
        str.setMatrixAt(i, new T.Matrix4().makeTranslation(x, n * rise / 2, -run * (n - 1) / 2).multiply(rot)));
      g = new T.Group(); g.name = 'lab-givat-yona-wood-stairs'; g.add(steps, str);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
