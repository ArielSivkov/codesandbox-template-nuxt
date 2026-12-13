(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  var yzw = null; try { yzw = window.YZW; } catch (_) { return; }
  if (!yzw || typeof yzw.register !== 'function') return;

  var S = {
    group: null,
    disposables: [],
    beacons: null,
    registry: null,
    time: 0,
    world: null
  };

  // Canonical ITM EPSG:2039 anchors in Ashdod synced to A27 Construction Hour 83/100 (Rev 8.3 · 204 STEP/GLB)
  var ECOSYSTEM_NODES = Object.freeze([
    Object.freeze({ id: 'HR-109', kind: 'invention', title: 'גשר מעוגן-כבלים HR-109 (+58 מ׳, שלוחת 96 מ׳)', E: 166410.0, N: 635210.0, h: 58.0, spanM: 96.0, w: 14.0, glb: 'assets/glb_public_twin_world/HR-109-ASM_public_shell.glb', color: 0x38bdf8 }),
    Object.freeze({ id: 'HR-086', kind: 'invention', title: 'מגדל בינה בונה 30 קומות (LRB + סוכות)', E: 166520.0, N: 634680.0, h: 108.0, w: 20.0, glb: 'assets/glb_public_twin_world/HR-086-ASM_public_shell.glb', color: 0x0284c7 }),
    Object.freeze({ id: 'HR-114', kind: 'invention', title: 'מנהרת תשתיות אל-חפירה MUT (1,240 מ׳ + 4 צווארוני גזירה)', E: 166074.0, N: 634956.0, h: 6.4, lengthM: 1240.0, w: 6.0, glb: 'assets/glb_public_twin_world/HR-114-ASM_public_shell.glb', color: 0x10b981 }),
    Object.freeze({ id: 'E27-BOT', kind: 'robotics', title: 'רובוט בינה בונה 68 ס"מ (BOM סדרתי 53,850 ₪)', E: 166263.8, N: 634919.8, h: 1.52, w: 0.68, glb: 'assets/glb_public_twin_world/E27-BOT-ASM_public_shell.glb', color: 0xf97316 }),
    Object.freeze({ id: 'HR-124', kind: 'manufacturing', title: 'תא ייצור D&A Rev 8.3 (204 מכלולי STEP/GLB · OEE 98.68%)', E: 166790.0, N: 635640.0, h: 14.0, assemblies: 204, w: 18.0, glb: 'assets/glb_public_twin_world/HR-124-ASM_public_shell.glb', color: 0xa855f7 }),
    Object.freeze({ id: 'HR-125', kind: 'aerospace', title: 'תורן וקן רחפן D&A 38cc + ממסר ORB-249', E: 166617.1, N: 635832.2, h: 42.0, w: 6.0, glb: 'assets/glb_public_twin_world/HR-125-ASM_public_shell.glb', color: 0xf59e0b }),
    Object.freeze({ id: 'BIZ-LIDO-01', kind: 'business_ad', title: 'מתחם מסעדות ועסקים – טיילת לידו (עולם היזמים)', E: 165695.0, N: 635150.0, h: 4.5, w: 12.0, glb: null, color: 0xec4899 })
  ]);

  var spec = {
    id: 'step-ecosystem-bridge',
    name: 'גשר עולם היזמים ו-204 מכלולי STEP/GLB (A27 Rev 8.3)',
    order: 68,
    late: true,   // #3/#7: ההסתרה מקרוב נמדדת מול המצלמה של הפריים הנוכחי (אחרי מצב המצלמה)
    init: function (world) {
      var T = window.THREE;
      if (!T || typeof T.Group !== 'function' || typeof T.CylinderGeometry !== 'function' || typeof T.MeshStandardMaterial !== 'function' || typeof T.InstancedMesh !== 'function' || typeof T.Object3D !== 'function' || typeof T.Color !== 'function') return;
      if (!world || !world.scene || typeof world.scene.add !== 'function') return;
      if (S.group) spec.dispose(S.world || world);
      S.world = world;
      try {
        S.group = new T.Group();
        S.group.name = 'esh27-step-ecosystem-bridge-rev83';

        // Single InstancedMesh for all 7 ecosystem beacons -> 1 Draw Call total!
        var pinGeo = new T.CylinderGeometry(1.1, 0.25, 4.2, 12);
        S.disposables.push(pinGeo);
        pinGeo.translate(0, 2.1, 0);
        // Basic ולא Standard: המתכתי יצא קונוס שחור בלילה (GAME27_PINGPONG #3, 13.12). צבע המופע נשמר גם בלי תאורה
        var pinMat = typeof T.MeshBasicMaterial === 'function' ? new T.MeshBasicMaterial({ color: 0xffffff }) : new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.45 });
        S.disposables.push(pinMat);

        var inst = new T.InstancedMesh(pinGeo, pinMat, ECOSYSTEM_NODES.length);
        inst.name = 'ecosystem-pins-instanced';
        inst.frustumCulled = false;
        S.beacons = inst;
        var dummy = new T.Object3D();
        var col = new T.Color();
        var W = (world.data && world.data.W) || window.W27;
        S.lowPts = [];

        for (var i = 0; i < ECOSYSTEM_NODES.length; i++) {
          var n = ECOSYSTEM_NODES[i];
          var px = n.E - 166263.8, py = 0, pz = -(n.N - 634919.8);
          if (W && typeof W.toScene === 'function' && window.ITM && typeof window.ITM.itmToSample === 'function') {
            try {
              var smp = window.ITM.itmToSample(n.E, n.N);
              var sc = (smp && Number.isFinite(smp.E) && Number.isFinite(smp.N)) ? W.toScene(smp.E, smp.N) : null;
              if (sc && Number.isFinite(sc.x) && Number.isFinite(sc.z)) {
                px = sc.x; pz = sc.z;
                var hv = typeof W.H === 'function' ? W.H(px, pz) : 0;
                py = Number.isFinite(hv) ? Math.max(hv, 0) : 0;
              }
            } catch (_) { /* keep fallback ITM offset */ }
          }
          dummy.position.set(px, py + n.h + 3.0, pz);
          if (n.h < 10) S.lowPts.push({ x: px, y: py + n.h + 3.0, z: pz });
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          if (typeof inst.setColorAt === 'function') {
            inst.setColorAt(i, col.setHex(n.color));
          }
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        var regCopy = ECOSYSTEM_NODES.map(function (item) { return Object.assign({}, item); });
        inst.userData = { ecosystemNodes: regCopy, rev: '8.3-hour83', assembliesCount: 204 };

        S.registry = regCopy;
        S.group.add(inst);
        world.scene.add(S.group);
        try { if (!Object.isFrozen(world)) world.ecosystemRegistry = regCopy; } catch (_) {}
      } catch (_) {
        spec.dispose(world);
      }
    },
    update: function (dt) {
      if (!S.beacons || !Number.isFinite(dt) || dt <= 0) return;
      S.time = (S.time + Math.min(dt, 0.25)) % (Math.PI * 200);
      if (S.beacons.position && !Object.isFrozen(S.beacons.position)) {
        try { S.beacons.position.y = Math.sin(S.time * 2.2) * 0.45; } catch (_) {}
      }
      // ברמת הרחוב הסיכה הנמוכה (E27-BOT, מעל משואת המשימה M01 בהארז 4) עמדה כקונוס באמצע הרחוב: מסתירים כשהמצלמה קרובה ונמוכה
      try {
        var cam = S.world && S.world.camera, near = false;
        if (cam && cam.position && S.lowPts) for (var k = 0; k < S.lowPts.length; k++) { var q = S.lowPts[k];
          if (Math.hypot(cam.position.x - q.x, cam.position.z - q.z) < 120 && cam.position.y - q.y < 40) { near = true; break; } }
        S.beacons.visible = !near;
      } catch (_) {}
    },
    dispose: function (world) {
      world = world || S.world;
      if (S.group) {
        try {
          S.group.userData = S.group.userData || {};
          if (!Object.isFrozen(S.group.userData)) S.group.userData.__disposed = true;
        } catch (_) {}
      }
      try {
        if (S.group && world && world.scene && typeof world.scene.remove === 'function') {
          world.scene.remove(S.group);
        } else if (S.group && S.group.parent && typeof S.group.parent.remove === 'function') {
          S.group.parent.remove(S.group);
        }
      } catch (_) {}
      if (S.beacons && typeof S.beacons.dispose === 'function') {
        try { S.beacons.dispose(); } catch (_) {}
      }
      for (var i = 0; i < S.disposables.length; i++) {
        if (S.disposables[i] && typeof S.disposables[i].dispose === 'function') {
          try { S.disposables[i].dispose(); } catch (_) {}
        }
      }
      S.disposables = [];
      S.beacons = null;
      S.group = null;
      S.time = 0;
      try { if (world && !Object.isFrozen(world) && world.ecosystemRegistry === S.registry) world.ecosystemRegistry = null; } catch (_) {}
      S.registry = null;
      S.world = null;
    }
  };
  try { yzw.register(spec); } catch (_) {}
})();
