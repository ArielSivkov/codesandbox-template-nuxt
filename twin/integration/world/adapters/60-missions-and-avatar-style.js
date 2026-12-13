(function () {
  'use strict';

  var MOBILE_MAX_TRIANGLES = 15000;

  function safeNum(v) {
    if (typeof v === 'symbol') return NaN;
    try { return Number(v); } catch (_) { return NaN; }
  }
  function deepFreeze(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    Object.freeze(obj);
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) deepFreeze(obj[keys[i]]);
    return obj;
  }

  // Dual-style character presets (Ariel's runtime choice: 'realistic' vs 'stylized')
  var AVATAR_STYLE_PROFILES = deepFreeze({
    realistic: {
      id: 'realistic',
      labelHe: 'מציאותי (MPFB2 CC0 + 100STYLE CC-BY-4.0)',
      license: 'CC0-1.0 + CC-BY-4.0',
      lodTriangles: { lod0: 11800, lod1: 5400, lod2: 1480 },
      lodDistancesM: [18, 55, 140],
      proportions: { heightM: 1.76, headRadius: 0.115, shoulderWidth: 0.44, torsoHeight: 0.56, legLength: 0.86 },
      materials: {
        skin: { color: 0xd8a98a, roughness: 0.68, metalness: 0.02 },
        shirt: { color: 0x243b55, roughness: 0.78, metalness: 0.05 },
        vest: { color: 0xe6a100, roughness: 0.55, metalness: 0.10 },
        pants: { color: 0x2b2d34, roughness: 0.85, metalness: 0.02 },
        helmet: { color: 0xf5f5f0, roughness: 0.32, metalness: 0.12 }
      }
    },
    stylized: {
      id: 'stylized',
      labelHe: 'מצויר (Quaternius + KayKit CC0)',
      license: 'CC0-1.0',
      lodTriangles: { lod0: 3600, lod1: 1850, lod2: 640 },
      lodDistancesM: [22, 65, 160],
      proportions: { heightM: 1.70, headRadius: 0.175, shoulderWidth: 0.48, torsoHeight: 0.50, legLength: 0.72 },
      materials: {
        skin: { color: 0xf4c29f, roughness: 0.48, metalness: 0.0 },
        shirt: { color: 0x1e88e5, roughness: 0.42, metalness: 0.0 },
        vest: { color: 0xffca28, roughness: 0.38, metalness: 0.0 },
        pants: { color: 0x37474f, roughness: 0.50, metalness: 0.0 },
        helmet: { color: 0xffffff, roughness: 0.25, metalness: 0.05 }
      }
    }
  });

  // 10 First Missions anchored in verified Ashdod EPSG:2039 coordinates + Luach HaYazam modules
  var ASHDOD_YAZAM_MISSIONS = deepFreeze([
    { id: 'M01', code: 'haerez4_morning_rollout', title: 'יציאת שחר מהארז 4 וכיול רכב הסיור', e: 166263.8, n: 634919.8, targetE: 166018.5, targetN: 635078.2, radiusM: 4.0, xp: 100, yazamGate: 'anchor_registered' },
    { id: 'M02', code: 'haerez_mapillary_blindspot_scan', title: 'סגירת החור העיוור ברחוב הארז–האורן', e: 166145.0, n: 635010.0, targetE: 166210.0, targetN: 635095.0, radiusM: 12.0, xp: 180, yazamGate: 'batch_scan_4_views' },
    { id: 'M03', code: 'givat_yona_lighthouse_triangulation', title: 'טריאנגולציית קו הרקיע מגבעת יונה (53 מ\')', e: 166617.1, n: 635832.2, targetE: 166611.5, targetN: 635818.8, radiusM: 10.0, xp: 220, yazamGate: 'horizon_3_locks' },
    { id: 'M04', code: 'hadekel_towers_solar_shadow_audit', title: 'בדיקת צל ת"י 5281 במגדלי הדקל', e: 166074.0, n: 634956.0, targetE: 166042.0, targetN: 635006.1, radiusM: 18.0, xp: 260, yazamGate: 'si5281_4h_winter_check' },
    { id: 'M05', code: 'haneviim_pinui_binui_standard21', title: 'פינוי-בינוי הנביאים 16–24: תקן 21 ו-66.67%', e: 166520.0, n: 634680.0, targetE: 166545.0, targetN: 634705.0, radiusM: 20.0, xp: 350, yazamGate: 'std21_17pct_and_66pct_signed' },
    { id: 'M06', code: 'rogozin_chess_club_3tier_boq', title: 'הצעת מחיר תלת-שכבתית במועדון השחמט ורוגוזין', e: 166340.0, n: 634945.0, targetE: 166315.0, targetN: 634910.0, radiusM: 10.0, xp: 280, yazamGate: 'boq_3tier_vat18' },
    { id: 'M07', code: 'ashdod_port_auto_rfq_logistics', title: 'רציף המכולות בנמל אשדוד: Auto-RFQ ומנוף', e: 166700.0, n: 636700.0, targetE: 166790.0, targetN: 636840.0, radiusM: 25.0, xp: 320, yazamGate: 'rfq_3suppliers_crane48h' },
    { id: 'M08', code: 'seaport_lachish_park_market_comp', title: 'בית סי פורט וקריית פארק לכיש תמ"ל/1062', e: 167361.6, n: 635642.2, targetE: 167576.3, targetN: 635957.1, radiusM: 25.0, xp: 300, yazamGate: 'comps_floor_delta_logged' },
    { id: 'M09', code: 'lido_marina_water_damage_insurtech', title: 'שמאות נזקי מים מצולמת בלידו והמרינה', e: 166420.0, n: 636150.0, targetE: 166010.0, targetN: 634120.0, radiusM: 15.0, xp: 340, yazamGate: 'sisi1555_6pct_moisture_6photos' },
    { id: 'M10', code: 'k_towers_dimri_master_syndicate_close', title: 'עסקת העוגן במגדלי K ומגדל דמרי', e: 166042.6, n: 633588.6, targetE: 166028.0, targetN: 633571.1, radiusM: 15.0, xp: 500, yazamGate: 'iron_rule1_25pct_advance' }
  ]);

  function countGeometryTriangles(geom) {
    if (!geom) return 0;
    if (geom.index) {
      var ic = safeNum(geom.index.count);
      return Number.isFinite(ic) && ic > 0 ? Math.floor(ic / 3) : 0;
    }
    var pos = geom.attributes && geom.attributes.position;
    if (!pos) return 0;
    var pc = safeNum(pos.count);
    return Number.isFinite(pc) && pc > 0 ? Math.floor(pc / 3) : 0;
  }

  function countObjectTriangles(root) {
    var total = 0;
    if (!root || typeof root.traverse !== 'function') return 0;
    try {
      root.traverse(function (node) {
        if (!node) return;
        if (node.isInstancedMesh && node.geometry) {
          var cnt = safeNum(node.count);
          total += countGeometryTriangles(node.geometry) * (Number.isFinite(cnt) && cnt > 0 ? cnt : 1);
        } else if (node.isMesh && node.geometry) {
          total += countGeometryTriangles(node.geometry);
        }
      });
    } catch (_) {}
    return total;
  }

  function getStyleProfile(styleKey) {
    if (typeof styleKey === 'string' && Object.prototype.hasOwnProperty.call(AVATAR_STYLE_PROFILES, styleKey)) {
      return AVATAR_STYLE_PROFILES[styleKey];
    }
    return AVATAR_STYLE_PROFILES.realistic;
  }

  // Builds a procedural fallback / proxy rigged character around local (0,0,0)
  // matching the chosen style ('realistic' vs 'stylized') while external CC0 GLB loads.
  function buildProceduralStyleAvatar(THREE, styleKey, includeHardHat) {
    if (!THREE || typeof THREE.Group !== 'function' || typeof THREE.MeshStandardMaterial !== 'function' || typeof THREE.CylinderGeometry !== 'function' || typeof THREE.BoxGeometry !== 'function' || typeof THREE.SphereGeometry !== 'function' || typeof THREE.Mesh !== 'function') return null;
    var profile = getStyleProfile(styleKey);
    var seg = profile.id === 'realistic' ? 14 : 8;
    var p = profile.proportions;
    var avatar = new THREE.Group();
    avatar.name = 'esh27-avatar-' + profile.id;

    var skinMat = new THREE.MeshStandardMaterial(profile.materials.skin);
    var shirtMat = new THREE.MeshStandardMaterial(profile.materials.shirt);
    var vestMat = new THREE.MeshStandardMaterial(profile.materials.vest);
    var pantsMat = new THREE.MeshStandardMaterial(profile.materials.pants);

    // Legs (baked y-offset via translate so pivot sits cleanly)
    var legGeo = new THREE.CylinderGeometry(0.065, 0.052, p.legLength, seg);
    legGeo.translate(0, p.legLength * 0.5, 0);
    var leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.10, 0, 0);
    leftLeg.castShadow = true;
    var rightLeg = new THREE.Mesh(legGeo.clone(), pantsMat);
    rightLeg.position.set(0.10, 0, 0);
    rightLeg.castShadow = true;
    avatar.add(leftLeg, rightLeg);

    // Torso + Yazam safety vest
    var torsoGeo = new THREE.BoxGeometry(p.shoulderWidth * 0.78, p.torsoHeight, 0.22);
    torsoGeo.translate(0, p.legLength + p.torsoHeight * 0.5, 0);
    var torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.castShadow = true;
    avatar.add(torso);

    var vestGeo = new THREE.BoxGeometry(p.shoulderWidth * 0.81, p.torsoHeight * 0.72, 0.235);
    vestGeo.translate(0, p.legLength + p.torsoHeight * 0.54, 0);
    var vest = new THREE.Mesh(vestGeo, vestMat);
    vest.castShadow = true;
    avatar.add(vest);

    // Arms (rotated slightly downward from vertical CylinderGeometry)
    var armLen = p.torsoHeight * 0.92;
    var armGeo = new THREE.CylinderGeometry(0.048, 0.040, armLen, seg);
    armGeo.translate(0, -armLen * 0.5, 0);
    var leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.set(-p.shoulderWidth * 0.5, p.legLength + p.torsoHeight * 0.92, 0);
    leftArm.rotation.z = 0.08;
    leftArm.castShadow = true;

    var rightArm = new THREE.Mesh(armGeo.clone(), shirtMat);
    rightArm.position.set(p.shoulderWidth * 0.5, p.legLength + p.torsoHeight * 0.92, 0);
    rightArm.rotation.z = -0.08;
    rightArm.castShadow = true;
    avatar.add(leftArm, rightArm);

    // Head
    var headY = p.legLength + p.torsoHeight + p.headRadius * 1.15;
    var headGeo = new THREE.SphereGeometry(p.headRadius, seg, Math.max(6, Math.floor(seg * 0.75)));
    headGeo.translate(0, headY, 0);
    var head = new THREE.Mesh(headGeo, skinMat);
    head.castShadow = true;
    avatar.add(head);

    if (includeHardHat !== false) {
      var helmetMat = new THREE.MeshStandardMaterial(profile.materials.helmet);
      var domeGeo = new THREE.SphereGeometry(p.headRadius * 1.08, seg, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
      domeGeo.translate(0, headY + p.headRadius * 0.12, 0);
      var dome = new THREE.Mesh(domeGeo, helmetMat);
      dome.castShadow = true;
      avatar.add(dome);
    }

    var tris = countObjectTriangles(avatar);
    avatar.userData = {
      style: profile.id,
      license: profile.license,
      measuredTriangles: tris,
      withinMobileBudget: tris <= MOBILE_MAX_TRIANGLES,
      limbs: { leftLeg: leftLeg, rightLeg: rightLeg, leftArm: leftArm, rightArm: rightArm }
    };
    return avatar;
  }

  // Deterministic Mission Completion & Metric Uncertainty Evaluator
  function evaluateMissionStep(missionId, telemetry) {
    var m = null;
    for (var i = 0; i < ASHDOD_YAZAM_MISSIONS.length; i++) {
      if (ASHDOD_YAZAM_MISSIONS[i].id === missionId) { m = ASHDOD_YAZAM_MISSIONS[i]; break; }
    }
    if (!m) return { ok: false, reason: 'unknown_mission' };
    if (!telemetry || typeof telemetry !== 'object') return { ok: false, reason: 'missing_telemetry', missionId: m.id, xpAwarded: 0 };
    var te = safeNum(telemetry.e);
    var tn = safeNum(telemetry.n);
    if (!Number.isFinite(te) || !Number.isFinite(tn)) {
      return { ok: false, reason: 'invalid_coordinates', missionId: m.id, distanceToTargetM: 999999, requiredRadiusM: m.radiusM, inRange: false, gatePassed: false, xpAwarded: 0 };
    }
    var dx = te - m.targetE;
    var dn = tn - m.targetN;
    var distM = Math.sqrt(dx * dx + dn * dn);
    var inRange = distM <= m.radiusM;
    var gatePassed = Boolean(telemetry.gates && Object.prototype.hasOwnProperty.call(telemetry.gates, m.yazamGate) && telemetry.gates[m.yazamGate]);
    return {
      ok: inRange && gatePassed,
      missionId: m.id,
      distanceToTargetM: Number(distM.toFixed(2)),
      requiredRadiusM: m.radiusM,
      inRange: inRange,
      gatePassed: gatePassed,
      xpAwarded: (inRange && gatePassed) ? m.xp : 0
    };
  }

  // Propagates metric height & uncertainty from a reference object of known height (never raw VLM guessing!)
  // H_obj = H_ref * (px_obj / px_ref) * cos(tilt_rad)
  function estimateHeightFromReference(params) {
    if (!params || typeof params !== 'object') {
      return { valid: false, reason: 'missing_params' };
    }
    var hRefM = safeNum(params.refHeightM);
    var sigmaRefM = params.refSigmaM === undefined ? 0.01 : safeNum(params.refSigmaM);
    var pxObj = safeNum(params.objectPixelsRectified);
    var pxRef = safeNum(params.refPixelsRectified);
    var sigmaPx = params.pixelSigma === undefined ? 1.5 : safeNum(params.pixelSigma);

    if (!(Number.isFinite(hRefM) && Number.isFinite(pxObj) && Number.isFinite(pxRef) && Number.isFinite(sigmaRefM) && Number.isFinite(sigmaPx) && hRefM > 0 && pxObj > 0 && pxRef > 4 && sigmaRefM >= 0 && sigmaPx >= 0)) {
      return { valid: false, reason: 'insufficient_reference_pixels' };
    }
    var ratio = pxObj / pxRef;
    var estM = hRefM * ratio;
    // First-order Jacobian uncertainty propagation (GUM)
    var relVar = Math.pow(sigmaRefM / hRefM, 2) + Math.pow(sigmaPx / pxObj, 2) + Math.pow(sigmaPx / pxRef, 2);
    var sigmaM = estM * Math.sqrt(relVar);
    if (!Number.isFinite(estM) || !Number.isFinite(sigmaM)) {
      return { valid: false, reason: 'overflow' };
    }
    return {
      valid: true,
      estimatedHeightM: Number(estM.toFixed(2)),
      sigmaM: Number(sigmaM.toFixed(2)),
      provenance: 'משוער ממדידת ייחוס אופטית מיושרת פרספקטיבה (±' + sigmaM.toFixed(2) + ' מ\')'
    };
  }

  function disposeObject3D(root) {
    if (!root || typeof root.traverse !== 'function') return;
    var mats = new Set();
    root.traverse(function (node) {
      if (!node) return;
      try { if (node.geometry && typeof node.geometry.dispose === 'function') node.geometry.dispose(); } catch (_) {}
      try { if (node.isInstancedMesh && typeof node.dispose === 'function') node.dispose(); } catch (_) {}
      if (node.material) {
        if (Array.isArray(node.material)) {
          node.material.forEach(function (m) { if (m && typeof m.dispose === 'function') mats.add(m); });
        } else if (typeof node.material.dispose === 'function') {
          mats.add(node.material);
        }
      }
    });
    mats.forEach(function (m) { try { m.dispose(); } catch (_) {} });
  }

  var S = {
    active: false,
    group: null,
    beaconsMesh: null,
    previewAvatar: null,
    activeStyle: 'realistic',
    completedMissions: {},
    clockSec: 0,
    worldRef: null,
    threeRef: null,
    lastBaseY: null,
    lastTileCount: -1
  };

  // #7 (הרחבת תיקון הקונוס #3): משואה במרחק ≤120 מ' אופקית ופחות מ-40 מ' מתחת למצלמה מוסתרת – ברחוב (view=eye, הליכה)
  // היא עמוד בגובה אדם שמכסה את המבט. מלמעלה (רחפן, עין גדולה) היא נשארת סימון.
  var NEAR_HIDE_M = 120, NEAR_HIDE_DY = 40;
  function beaconHiddenNear(cam, x, y, z) {
    if (!cam || !Number.isFinite(cam.x) || !Number.isFinite(cam.z) || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    var dy = (Number.isFinite(cam.y) ? cam.y : 0) - (Number.isFinite(y) ? y : 0);
    return Math.hypot(cam.x - x, cam.z - z) < NEAR_HIDE_M && dy < NEAR_HIDE_DY;
  }

  function writeBeaconMatrices(THREE) {
    if (!S.beaconsMesh || !S.localPos) return;
    var dummy = new THREE.Object3D();
    for (var i = 0; i < S.localPos.length; i++) {
      var q = S.localPos[i];
      dummy.position.set(q.x, q.y, q.z);
      dummy.scale.setScalar(S.hiddenMask && S.hiddenMask[i] ? 0 : 1);
      dummy.updateMatrix();
      S.beaconsMesh.setMatrixAt(i, dummy.matrix);
    }
    S.beaconsMesh.instanceMatrix.needsUpdate = true;
  }

  function placeMissionBeacons(THREE, world, originE, originN) {
    if (!S.beaconsMesh || !S.group) return;
    var baseY = S.group.position.y || 0;
    var hasH = !!(world && world.data && typeof world.data.H === 'function');
    for (var i = 0; i < ASHDOD_YAZAM_MISSIONS.length; i++) {
      var m = ASHDOD_YAZAM_MISSIONS[i];
      var lx = m.e - originE;
      var lz = -(m.n - originN);
      var ly = 0;
      if (hasH) {
        var wx = S.group.position.x + lx;
        var wz = S.group.position.z + lz;
        try {
          var gy = world.data.H(wx, wz);
          if (Number.isFinite(gy) && gy > 0) ly = gy - baseY;
        } catch (_) {}
      }
      (S.localPos = S.localPos || [])[i] = { x: lx, y: ly, z: lz };
    }
    writeBeaconMatrices(THREE);
    S.lastBaseY = baseY;
    S.lastTileCount = (world && world.data && world.data.tiles) ? world.data.tiles.size : 0;
  }

  var ADAPTER_SPEC = Object.freeze({
    id: 'missions-and-avatar-style',
    order: 60,
    late: true,   // #7: אחרי מצב המצלמה – אחרת ההסתרה מקרוב נמדדת מול מצלמת הפריים הקודם (במצב dev: מצלמת ההולך)
    init: function (world) {
      ADAPTER_SPEC.dispose(S.worldRef || world);
      var THREE = (world && world.THREE) || (typeof window !== 'undefined' ? window.THREE : null);
      if (!THREE || !world || !world.scene || typeof THREE.Group !== 'function' || typeof THREE.CylinderGeometry !== 'function' || typeof THREE.MeshStandardMaterial !== 'function' || typeof THREE.InstancedMesh !== 'function' || typeof THREE.Object3D !== 'function') return;

      S.group = new THREE.Group();
      S.group.name = 'esh27-mission-b-hub';

      // Anchor local origin at HaErez 4 canonical ITM coordinate via window.YZW_placeITM
      var originE = ASHDOD_YAZAM_MISSIONS[0].e;
      var originN = ASHDOD_YAZAM_MISSIONS[0].n;

      // Build all 10 mission beacons as a single InstancedMesh (< 300 triangles total!)
      var beaconGeo = new THREE.CylinderGeometry(0.35, 0.35, 2.2, 8);
      beaconGeo.translate(0, 1.1, 0);
      var beaconMat = new THREE.MeshStandardMaterial({
        color: 0x00bfa5,
        emissive: 0x004d40,
        roughness: 0.35,
        metalness: 0.25
      });
      var inst = new THREE.InstancedMesh(beaconGeo, beaconMat, ASHDOD_YAZAM_MISSIONS.length);
      inst.castShadow = true;
      inst.frustumCulled = false;
      S.beaconsMesh = inst;
      S.group.add(inst);

      // Spawn dual-style avatar at local (1.5, 0, 1.5) near HaErez 4 start point
      var savedStyle = 'realistic';
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          var q = new URLSearchParams(window.location.search || '').get('style');
          savedStyle = q || window.localStorage.getItem('esh27_char_style') || 'realistic';
        }
      } catch (_) {}
      if (!Object.prototype.hasOwnProperty.call(AVATAR_STYLE_PROFILES, savedStyle)) savedStyle = 'realistic';
      S.activeStyle = savedStyle;

      S.previewAvatar = buildProceduralStyleAvatar(THREE, S.activeStyle, true);
      if (S.previewAvatar) {
        S.previewAvatar.position.set(1.5, 0, 1.5);
        S.group.add(S.previewAvatar);
      }

      if (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') {
        try { window.YZW_placeITM(S.group, originE, originN); } catch (_) {}
      }
      S.active = true;
      S.worldRef = world;
      S.threeRef = THREE;
      S.lastBaseY = null;
      S.lastTileCount = -1;
      try { placeMissionBeacons(THREE, world, originE, originN); } catch (_) {}
      if (typeof world.scene.add === 'function') {
        try {
          world.scene.add(S.group);
        } catch (_) {
          ADAPTER_SPEC.dispose(world);
          return;
        }
      }

      if (typeof window !== 'undefined' && !Object.isFrozen(window)) {
        try { window.ESH27_MissionB = ADAPTER_PUBLIC_API(THREE); } catch (_) {}
      }
    },
    update: function (dt, world) {
      if (!S.group) return;
      var w = world || S.worldRef;
      var tc = (w && w.data && w.data.tiles) ? w.data.tiles.size : 0;
      if (S.threeRef && (S.lastBaseY !== S.group.position.y || S.lastTileCount !== tc)) {
        try { placeMissionBeacons(S.threeRef, w, ASHDOD_YAZAM_MISSIONS[0].e, ASHDOD_YAZAM_MISSIONS[0].n); } catch (_) {}
      }
      var cam = w && w.camera && w.camera.position;
      if (cam && S.localPos && S.threeRef) {
        var gp = S.group.position, mask = '', hm = [];
        for (var k = 0; k < S.localPos.length; k++) { var lp = S.localPos[k], hd = beaconHiddenNear(cam, gp.x + lp.x, gp.y + lp.y, gp.z + lp.z); hm.push(hd); mask += hd ? '1' : '0'; }
        if (mask !== S.hiddenKey) { S.hiddenKey = mask; S.hiddenMask = hm; try { writeBeaconMatrices(S.threeRef); } catch (_) {} }
      }
      var safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0.016;
      S.clockSec += safeDt;
      if (S.beaconsMesh && S.beaconsMesh.material) {
        try { S.beaconsMesh.material.emissiveIntensity = 0.55 + 0.35 * Math.sin(S.clockSec * 2.5); } catch (_) {}
      }
      if (S.previewAvatar && S.previewAvatar.userData && S.previewAvatar.userData.limbs) {
        var swing = Math.sin(S.clockSec * 2.0) * 0.06;
        var limbs = S.previewAvatar.userData.limbs;
        try { if (limbs.leftArm && limbs.leftArm.rotation) limbs.leftArm.rotation.x = swing; } catch (_) {}
        try { if (limbs.rightArm && limbs.rightArm.rotation) limbs.rightArm.rotation.x = -swing; } catch (_) {}
      }
    },
    dispose: function (world) {
      var targetWorld = world || S.worldRef;
      S.active = false;
      S.clockSec = 0;
      S.worldRef = null;
      S.threeRef = null;
      S.lastBaseY = null;
      S.lastTileCount = -1;
      S.localPos = null; S.hiddenMask = null; S.hiddenKey = '';
      if (typeof window !== 'undefined' && window.ESH27_MissionB) { try { window.ESH27_MissionB = null; } catch (_) {} }
      if (!S.group) return;
      if (targetWorld && targetWorld.scene && typeof targetWorld.scene.remove === 'function') { try { targetWorld.scene.remove(S.group); } catch (_) {} }
      else if (S.group.parent && typeof S.group.parent.remove === 'function') { try { S.group.parent.remove(S.group); } catch (_) {} }
      try { disposeObject3D(S.group); } catch (_) {}
      S.group = null;
      S.beaconsMesh = null;
      S.previewAvatar = null;
    }
  });

  function ADAPTER_PUBLIC_API(THREE) {
    return Object.freeze({
      MOBILE_MAX_TRIANGLES: MOBILE_MAX_TRIANGLES,
      AVATAR_STYLE_PROFILES: AVATAR_STYLE_PROFILES,
      ASHDOD_YAZAM_MISSIONS: ASHDOD_YAZAM_MISSIONS,
      buildProceduralStyleAvatar: function (styleKey, includeHardHat) {
        return buildProceduralStyleAvatar(THREE, styleKey, includeHardHat);
      },
      setCharacterStyle: function (styleKey) {
        if (!S.active || !S.group) return false;
        if (typeof styleKey !== 'string' || !Object.prototype.hasOwnProperty.call(AVATAR_STYLE_PROFILES, styleKey)) return false;
        S.activeStyle = styleKey;
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem('esh27_char_style', styleKey);
          }
        } catch (_) {}
        if (S.group && THREE) {
          if (S.previewAvatar) {
            try { S.group.remove(S.previewAvatar); } catch (_) {}
            try { disposeObject3D(S.previewAvatar); } catch (_) {}
          }
          S.previewAvatar = buildProceduralStyleAvatar(THREE, styleKey, true);
          if (S.previewAvatar) {
            try { if (S.previewAvatar.position && typeof S.previewAvatar.position.set === 'function') S.previewAvatar.position.set(1.5, 0, 1.5); } catch (_) {}
            try { S.group.add(S.previewAvatar); } catch (_) {}
          }
        }
        return true;
      },
      getActiveStyle: function () { return S.activeStyle; },
      beaconStats: function () { return { placed: S.localPos ? S.localPos.length : 0, hiddenKey: S.hiddenKey || '' }; },
      evaluateMissionStep: evaluateMissionStep,
      estimateHeightFromReference: estimateHeightFromReference,
      countObjectTriangles: countObjectTriangles
    });
  }

  if (typeof window !== 'undefined' && window.YZW && typeof window.YZW.register === 'function') {
    window.YZW.register(ADAPTER_SPEC);
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Object.freeze({
      ADAPTER_SPEC: ADAPTER_SPEC,
      MOBILE_MAX_TRIANGLES: MOBILE_MAX_TRIANGLES,
      AVATAR_STYLE_PROFILES: AVATAR_STYLE_PROFILES,
      ASHDOD_YAZAM_MISSIONS: ASHDOD_YAZAM_MISSIONS,
      buildProceduralStyleAvatar: buildProceduralStyleAvatar,
      evaluateMissionStep: evaluateMissionStep,
      estimateHeightFromReference: estimateHeightFromReference,
      countObjectTriangles: countObjectTriangles,
      beaconHiddenNear: beaconHiddenNear
    });
  }
})();
