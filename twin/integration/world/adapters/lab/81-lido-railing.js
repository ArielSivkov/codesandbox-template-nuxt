// מעקה טיילת לבן, 40 מ' – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד: ההיסט z=-1 עבר לקבוצה פנימית (placeITM דורס את position), dispose. כל המידות משוער.
(function () {
  'use strict';
  const E = 166420, N = 636150, POSTS = 21;
  let g = null;
  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function hasThree(T) { return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function' && typeof T.InstancedMesh === 'function' && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function'); }
  function free(root) {
    if (!root) return;
    try { if (!root.userData) root.userData = {}; root.userData.__disposed = true; } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const seen = new Set();
    if (typeof root.traverse === 'function') {
      try {
        root.traverse(o => {
          if (!o) return;
          if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); try { if (typeof o.geometry.dispose === 'function') o.geometry.dispose(); } catch (_) {} }
          const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          for (const m of ms) if (m && !seen.has(m)) { seen.add(m); if (m.map && !seen.has(m.map)) { seen.add(m.map); try { if (typeof m.map.dispose === 'function') m.map.dispose(); } catch (_) {} } try { if (typeof m.dispose === 'function') m.dispose(); } catch (_) {} }
          try { if (o.isInstancedMesh && typeof o.dispose === 'function') o.dispose(); } catch (_) {}
        });
      } catch (_) {}
    }
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  try {
    YZW.register({ id: 'lab-lido-railing', order: 81,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        const T = THREE; g = new T.Group(); g.name = 'lab-lido-railing';
        const created = [];
        const track = x => { if (x) created.push(x); return x; };
        try {
          const inner = new T.Group(); inner.position.z = -1; g.add(inner); // מטר אחד לכיוון הים משורת העמודונים
          const mat = track(new T.MeshStandardMaterial({ color: 0xf2f2ee, metalness: 0.3, roughness: 0.5 }));
          const posts = track(new T.InstancedMesh(track(new T.BoxGeometry(0.06, 1.0, 0.06)), mat, POSTS)), m = new T.Matrix4();
          for (let i = 0; i < POSTS; i++) { m.makeTranslation(-20 + i * 2, 0.5, 0); posts.setMatrixAt(i, m); }
          const top = new T.Mesh(track(new T.BoxGeometry(40, 0.06, 0.08)), mat); top.position.y = 1.0;
          const mid = new T.Mesh(track(new T.BoxGeometry(40, 0.04, 0.04)), mat); mid.position.y = 0.5;
          posts.castShadow = top.castShadow = mid.castShadow = true; posts.frustumCulled = false; if (posts.instanceMatrix) posts.instanceMatrix.needsUpdate = true;
          inner.add(posts, top, mid);
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
        } catch (_) {
          free(g); g = null;
          for (const x of created) { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_2) {} }
        }
      },
      update() {},
      dispose() { free(g); g = null; } });
  } catch (_) {}
})();
