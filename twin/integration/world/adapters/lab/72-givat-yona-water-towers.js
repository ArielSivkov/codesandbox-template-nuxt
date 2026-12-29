// שני מגדלי מים בגבעת יונה – טיוטת qwen2.5-coder (מודל ענן), תוקנה ונבדקה ע"י קלוד
(function () {
  'use strict';
  const R = 5, D = 6, H_EST = 14; // גובה משוער – לא נמדד
  const BAND = 1.4, E = 166590, N = 635810;
  function build(track) {
    const T = THREE, g = new T.Group(); g.name = 'lab-water-towers';
    const mC = track(new T.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.9, metalness: 0 }));
    const mB = track(new T.MeshStandardMaterial({ color: 0xa99b85, roughness: 0.9, metalness: 0 }));
    const body = track(new T.CylinderGeometry(R, R, H_EST - BAND, 32)); body.translate(0, (H_EST - BAND) / 2, 0);
    const band = track(new T.CylinderGeometry(R + 0.05, R + 0.05, BAND, 32)); band.translate(0, H_EST - BAND / 2, 0);
    // המפרט: "6 מ' זה מזה" – מרווח בין הקירות; מרכזים 2R+D
    for (const x of [-(R + D / 2), R + D / 2]) {
      const a = new T.Mesh(body, mC), b = new T.Mesh(band, mB);
      a.position.x = b.position.x = x; a.castShadow = b.castShadow = true; a.receiveShadow = true; g.add(a, b);
    }
    return g;
  }
  let grp = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function'
      && typeof T.CylinderGeometry === 'function' && typeof T.MeshStandardMaterial === 'function');
  }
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
        if (typeof root.traverse === 'function') root.traverse(o => {
          if (!o) return;
          if (o.geometry) disp(o.geometry);
          const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          for (const m of ms) disp(m);
          if (o.isInstancedMesh) disp(o);
        });
      } catch (_) {}
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-water-towers', order: 72,
      init(world) {
        free(grp); grp = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        let built = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          built = build(track);
          if (placeFn) placeFn(built, E, N); else world.scene.add(built);
          grp = built;
        } catch (_) {
          free(built, owned); grp = null;
        }
      },
      update() {}, dispose() { free(grp); grp = null; } });
  } catch (_) {}
})();
