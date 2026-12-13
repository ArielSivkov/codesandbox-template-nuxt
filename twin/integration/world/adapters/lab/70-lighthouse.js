// מגדלור אשדוד, גבעת יונה – טיוטה: qwen2.5-coder בענן; תיקונים: קלוד (פריזמה משולשת אנכית, כיפה, מעקה, משתנה world)
// מידות: גובה 42 מ', חצי תחתון פריזמה משולשת בטון אפור, חצי עליון גליל משובץ אדום-לבן (ויקיפדיה). רוחב הבסיס משוער.
(function () {
  'use strict';
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  const S = { group: null };
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function'
      && typeof T.CylinderGeometry === 'function' && typeof T.TorusGeometry === 'function'
      && typeof T.SphereGeometry === 'function' && typeof T.MeshStandardMaterial === 'function');
  }
  function free(root) {
    if (!root) return;
    try {
      if (!root.userData) root.userData = {};
      if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
    } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const gs = new Set(), ms = new Set(), ts = new Set();
    try {
      if (typeof root.traverse === 'function') {
        root.traverse(o => {
          if (!o) return;
          if (o.geometry) gs.add(o.geometry);
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m) { ms.add(m); if (m.map) ts.add(m.map); } });
        });
      }
    } catch (_) {}
    gs.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
    ts.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
    ms.forEach(x => { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} });
  }
  function checker() {
    const mkFallback = () => {
      if (typeof THREE.DataTexture !== 'function') return null;
      const dt = new THREE.DataTexture(new Uint8Array([200, 38, 43, 255]), 1, 1);
      dt.needsUpdate = true;
      return dt;
    };
    try {
      if (typeof document === 'undefined' || !document || !document.createElement) return mkFallback();
      const c = document.createElement('canvas'); c.width = 256; c.height = 320; const x = c && c.getContext && c.getContext('2d');
      if (!x) return mkFallback();
      for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) { x.fillStyle = (i + j) % 2 ? '#ffffff' : '#c8262b'; x.fillRect(i * 32, j * 32, 32, 32); }
      if (typeof THREE.CanvasTexture !== 'function') return mkFallback();
      const t = new THREE.CanvasTexture(c); t.anisotropy = 4; if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; return t;
    } catch (_) { return mkFallback(); }
  }
  function build() {
    const T = THREE, g = new T.Group(); g.name = 'lab-lighthouse';
    const created = [];
    const track = x => { if (x) created.push(x); return x; };
    try {
      const concrete = track(new T.MeshStandardMaterial({ color: 0x8f8f8a, roughness: 0.9 }));
      const tex = track(checker());
      const paint = track(new T.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
      const glass = track(new T.MeshStandardMaterial({ color: 0x223040, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.7 }));
      const metal = track(new T.MeshStandardMaterial({ color: 0x333333, roughness: 0.5, metalness: 0.6 }));
      const H1 = 21, H2 = 19, side = 7;   // משוער: צלע הבסיס
      const prism = track(new T.CylinderGeometry(side * 0.5, side / Math.sqrt(3), H1, 3));   // פריזמה משולשת מתחדדת מעט
      const m1 = new T.Mesh(prism, concrete); m1.position.y = H1 / 2; g.add(m1);
      const m2 = new T.Mesh(track(new T.CylinderGeometry(2.2, 2.2, H2, 32, 1, true)), paint); m2.position.y = H1 + H2 / 2; g.add(m2);
      const deck = new T.Mesh(track(new T.CylinderGeometry(2.9, 2.9, 0.25, 32)), concrete); deck.position.y = H1 + H2; g.add(deck);
      const rail = new T.Mesh(track(new T.TorusGeometry(2.8, 0.04, 6, 40)), metal); rail.rotation.x = Math.PI / 2; rail.position.y = H1 + H2 + 1.0; g.add(rail);
      const lamp = new T.Mesh(track(new T.CylinderGeometry(1.4, 1.4, 1.6, 24)), glass); lamp.position.y = H1 + H2 + 0.95; g.add(lamp);
      const dome = new T.Mesh(track(new T.SphereGeometry(1.45, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)), metal); dome.position.y = H1 + H2 + 1.75; g.add(dome);
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return g;
    } catch (e) {
      free(g);
      for (const x of created) { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {} }
      throw e;
    }
  }
  function hasBuildingsLighthouse(world) {
    try {
      if (world && world.scene && typeof world.scene.getObjectByName === 'function' && world.scene.getObjectByName('yz-landmarks-standalone')) return true;
      if (typeof window !== 'undefined' && window.ESHBuildings && window.ESHBuildings.landmarks && Array.isArray(window.ESHBuildings.landmarks.STANDALONE) && window.ESHBuildings.landmarks.STANDALONE.some(s => s && s.key === 'light')) return true;
    } catch (_) {}
    return false;
  }
  try {
    YZW.register({ id: 'lab-lighthouse', order: 70,
      init(world) {
        free(S.group); S.group = null;
        if (!world || !world.scene || typeof THREE === 'undefined') return;
        if (hasBuildingsLighthouse(world)) return;   // מחלקת הבניינים כבר בונה את מגדלור גבעת יונה – מונע כפילות חופפת במרחק 5.5 מ'
        const placeFn = getPlaceFn();
        const hasAdd = typeof world.scene.add === 'function';
        if (!hasThree(THREE) || (!placeFn && !hasAdd)) return;
        let built = null;
        try {
          built = build();
          if (placeFn) placeFn(built, 166612, 635819);
          else world.scene.add(built);
          S.group = built;
        } catch (_) {
          free(built); S.group = null;
        }
      },
      update() {},
      dispose() { free(S.group); S.group = null; } });
  } catch (_) {}
})();
