// פרגולת עץ בחצר פרטית עם פסי לד לבן־קר, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד (קורות ושלבים לא התיישרו עם העמודים).
// ראיה: צילום הלילה של אריאל (night-2026-11-30-2, לד לבן־קר בחצר). כל המידות משוער · המיקום משוער (לא נמדד). בלי מקורות אור אמיתיים – רק זוהר.
(function () {
  'use strict';
  const E = 168125, N = 632725;
  let g = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-haerez-pergola-led', order: 88,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        // כל המידות משוער – מלבן 4×3 מ' ממורכז
        let built = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          const T = THREE, m = new T.Matrix4();
          const wood = track(new T.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 }));
          const led = track(new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: 1.2 }));
          const posts = track(new T.InstancedMesh(track(new T.BoxGeometry(0.12, 2.6, 0.12)), wood, 4));
          [[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]].forEach((p, i) => posts.setMatrixAt(i, m.makeTranslation(p[0], 1.3, p[1])));
          const beams = track(new T.InstancedMesh(track(new T.BoxGeometry(4.2, 0.15, 0.1)), wood, 2));
          beams.setMatrixAt(0, m.makeTranslation(0, 2.6, -1.5)); beams.setMatrixAt(1, m.makeTranslation(0, 2.6, 1.5));
          const slats = track(new T.InstancedMesh(track(new T.BoxGeometry(0.06, 0.08, 3.2)), wood, 9));
          for (let i = 0; i < 9; i++) slats.setMatrixAt(i, m.makeTranslation(-2 + i * 0.5, 2.7, 0));
          const strips = track(new T.InstancedMesh(track(new T.BoxGeometry(4.0, 0.02, 0.02)), led, 2));
          strips.setMatrixAt(0, m.makeTranslation(0, 2.5, -1.5)); strips.setMatrixAt(1, m.makeTranslation(0, 2.5, 1.5));
          const inner = new T.Group(); inner.add(posts, beams, slats, strips);
          built = new T.Group(); built.name = 'lab-haerez-pergola-led'; built.add(inner);
          built.traverse(c => { if (c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
          if (placeFn) placeFn(built, E, N); else world.scene.add(built);
          g = built;
        } catch (_) {
          free(built, owned); g = null;
        }
      },
      dispose() { free(g); g = null; } });
  } catch (_) {}
  function free(root, extra) {
    const seen = new Set();
    const disp = o => {
      if (!o || seen.has(o)) return;
      seen.add(o);
      if (o.map && !seen.has(o.map)) { seen.add(o.map); try { if (typeof o.map.dispose === 'function') o.map.dispose(); } catch (_) {} }
      try { if (typeof o.dispose === 'function') o.dispose(); } catch (_) {}
    };
    if (root) {
      try {
        if (!root.userData) root.userData = {};
        if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
      } catch (_) {}
      try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
      try {
        if (typeof root.traverse === 'function') root.traverse(c => {
          if (!c || !c.isMesh) return;
          if (c.geometry) disp(c.geometry);
          const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
          for (const mat of mats) disp(mat);
          if (c.isInstancedMesh && !seen.has(c)) { seen.add(c); try { if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } catch (_) {} }
        });
      } catch (_) {}
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
})();
