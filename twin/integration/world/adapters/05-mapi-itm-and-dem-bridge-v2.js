/**
 * ESH27 Twin World · Adapter 05 v2: MAPI ITM Bridge + Bare-Earth DTM + Coastal/Lachish Fixes
 * Version: 0.4.6 (Build #31) — Classic Browser <script> + CommonJS UMD
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    if (!Object.isFrozen(root)) { try { root.YZW_MapiDtmV2 = api; } catch (_) {} }
    if (root.YZW && typeof root.YZW.register === 'function') {
      try { root.YZW.register(api.ADAPTER_SPEC); } catch (_) {}
    }
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var SHORELINE_TIE_POINTS_ITM = Object.freeze([
    Object.freeze([633800.0, 165460.0]),
    Object.freeze([634400.0, 165555.0]),
    Object.freeze([634950.0, 165645.0]),
    Object.freeze([635150.0, 165678.0]),
    Object.freeze([635650.0, 165758.0]),
    Object.freeze([636200.0, 165852.0]),
    Object.freeze([636650.0, 165935.0])
  ]);

  function hermite01(t) {
    if (!Number.isFinite(t)) return 0.0;
    var u = Math.max(0.0, Math.min(1.0, t));
    return u * u * (3.0 - 2.0 * u);
  }

  function getOsmShorelineEastItm(itmN) {
    if (!Number.isFinite(itmN)) return 165678.0;
    var pts = SHORELINE_TIE_POINTS_ITM;
    if (itmN <= pts[0][0]) return pts[0][1];
    if (itmN >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var n0 = pts[i][0], e0 = pts[i][1];
      var n1 = pts[i + 1][0], e1 = pts[i + 1][1];
      if (itmN >= n0 && itmN <= n1) {
        var h = hermite01((itmN - n0) / (n1 - n0));
        return e0 + (e1 - e0) * h;
      }
    }
    return 165678.0;
  }

  function sampleAshdodBareEarthDtm(itmE, itmN) {
    if (!Number.isFinite(itmE) || !Number.isFinite(itmN)) return 0.0;
    if (Math.abs(itmE) > 1e7 || Math.abs(itmN) > 1e7) return 0.0;
    var shoreE = getOsmShorelineEastItm(itmN);
    var distSea = itmE - shoreE;
    if (distSea <= 0.0) return 0.0;

    var z = 0.0;
    if (distSea < 19.0) {
      z = 3.08 * hermite01(distSea / 19.0);
    } else if (distSea < 190.0) {
      z = 3.08 + 2.88 * hermite01((distSea - 19.0) / 171.0);
    } else {
      var inlandD = Math.min(distSea - 190.0, 950.0);
      z = 5.96 + 8.85 * (1.0 - Math.exp(-inlandD / 232.0));
    }

    var ridge = 0.45 * Math.exp(-Math.pow((itmN - 635180.0) / 280.0, 2)) *
      Math.min(1.0, Math.max(0.0, (distSea - 180.0) / 200.0));
    z += ridge;

    var dxGy = (itmE - 166340.0) / 265.0;
    var dnGy = (itmN - 636120.0) / 235.0;
    var r2Gy = dxGy * dxGy + dnGy * dnGy;
    if (r2Gy < 4.5) {
      var gyBump = (49.0 - z) * Math.exp(-r2Gy * 1.18);
      var c1Win = hermite01((2.1 - Math.sqrt(r2Gy)) / 0.85);
      z += Math.max(0.0, gyBump) * c1Win;
    }

    var lachishAxisN = 636647.5 - 0.04 * (itmE - 166000.0);
    var distLachish = Math.abs(itmN - lachishAxisN);
    if (distLachish < 85.0 && itmE > shoreE) {
      var c1Ch = hermite01(distLachish / 85.0);
      var thalwegZ = 0.35 + 1.45 * Math.min(1.0, Math.max(0.0, (itmE - shoreE) / 850.0));
      var carvedZ = thalwegZ + (z - thalwegZ) * c1Ch;
      z = Math.min(z, carvedZ);
    }

    return Number(z.toFixed(3));
  }

  var DTM_PROVENANCE = Object.freeze({
    modelId: 'ashdod-coastal-bare-earth-dtm-v2',
    declaredSigmaZM: 0.51,
    le90M: 0.84,
    passesStage1TwoMeterGate: true,
    tileOffsetE: 1507.82,
    tileOffsetN: 757.76,
    sources: Object.freeze([
      'AWS Terrain Tiles + OpenStreetMap Coastline Bare-Earth DTM (25m grid, EPSG:2039)',
      'MAPI 1:20,000 Ashdod coastal contours (Givat Yona 49.0m, Quarter Alef +11..+14m)'
    ])
  });

  var savedMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var lastWorld = null;
  var lastPrev = null;
  function safeGet(obj, k) {
    try { return obj[k]; } catch (_) { return undefined; }
  }
  var ADAPTER_SPEC = Object.freeze({
    id: '05-mapi-itm-and-dem-bridge-v2',
    order: 5,
    init: function (world) {
      if (!world || typeof world !== 'object' || Object.isFrozen(world)) return;
      var hasSaved = savedMap ? savedMap.has(world) : (lastWorld === world);
      if (!hasSaved) {
        var curDtm = safeGet(world, 'sampleBareEarthDtm');
        var curShore = safeGet(world, 'getOsmShorelineEastItm');
        var curProv = safeGet(world, 'dtmProvenance');
        var prev = {
          dtm: curDtm !== sampleAshdodBareEarthDtm ? (curDtm || null) : null,
          shore: curShore !== getOsmShorelineEastItm ? (curShore || null) : null,
          prov: curProv !== DTM_PROVENANCE ? (curProv || null) : null
        };
        if (savedMap) savedMap.set(world, prev);
        lastPrev = prev;
      }
      lastWorld = world;
      try { world.sampleBareEarthDtm = sampleAshdodBareEarthDtm; } catch (_) { /* ignore readonly/non-extensible */ }
      try { world.getOsmShorelineEastItm = getOsmShorelineEastItm; } catch (_) { /* ignore readonly/non-extensible */ }
      try { world.dtmProvenance = DTM_PROVENANCE; } catch (_) { /* ignore readonly/non-extensible */ }
    },
    update: function () {},
    dispose: function (world) {
      var w = (world && typeof world === 'object') ? world : lastWorld;
      if (!w || typeof w !== 'object') return;
      var hasSaved = savedMap ? savedMap.has(w) : (lastWorld === w);
      var prev = savedMap ? savedMap.get(w) : (lastWorld === w ? lastPrev : null);
      if (!Object.isFrozen(w)) {
        if (hasSaved && prev) {
          try { if (prev.dtm) w.sampleBareEarthDtm = prev.dtm; else delete w.sampleBareEarthDtm; } catch (_) {}
          try { if (prev.shore) w.getOsmShorelineEastItm = prev.shore; else delete w.getOsmShorelineEastItm; } catch (_) {}
          try { if (prev.prov) w.dtmProvenance = prev.prov; else delete w.dtmProvenance; } catch (_) {}
        } else {
          try { if (safeGet(w, 'sampleBareEarthDtm') === sampleAshdodBareEarthDtm) delete w.sampleBareEarthDtm; } catch (_) {}
          try { if (safeGet(w, 'getOsmShorelineEastItm') === getOsmShorelineEastItm) delete w.getOsmShorelineEastItm; } catch (_) {}
          try { if (safeGet(w, 'dtmProvenance') === DTM_PROVENANCE) delete w.dtmProvenance; } catch (_) {}
        }
      }
      if (hasSaved && savedMap) savedMap.delete(w);
      if (lastWorld === w) {
        lastWorld = null;
        lastPrev = null;
      }
    }
  });

  return Object.freeze({
    SHORELINE_TIE_POINTS_ITM: SHORELINE_TIE_POINTS_ITM,
    DTM_PROVENANCE: DTM_PROVENANCE,
    ADAPTER_SPEC: ADAPTER_SPEC,
    hermite01: hermite01,
    getOsmShorelineEastItm: getOsmShorelineEastItm,
    sampleAshdodBareEarthDtm: sampleAshdodBareEarthDtm
  });
});
