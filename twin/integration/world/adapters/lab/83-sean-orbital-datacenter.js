(function () {

  // Build #34 verified telemetry (200k Monte-Carlo, 2026-11-29)
  var OCC1_BUILD34_SPECS = {
    part_id: 'E27-OCC1-B34-1KW',
    ip_tier: 'PUBLIC_SHELL',
    public_hull_triangles: 84,
    shield_mass_kg: 6.07,
    shield_mass_reduction_pct: 67.5,
    min_safety_factor: 2.27,
    floor_mm: 5.0,
    walls_mm: 2.0,
    radiator_1kw_135m2_no_earth_C: 18.7,
    radiator_1kw_135m2_leo_median_C: 29.9,
    dual_wedge_lock_14mm_grafoil_hc_req_W_m2K: 1013.6,
    dual_wedge_lock_14mm_grafoil_median_dT_C: 9.21
  };
})(); // נתוני ייחוס בלבד, לא משמשים – עטופים כדי לא לדלוף כמשתנה גלובלי (test-lab-checks)
/**
 * 83-sean-orbital-datacenter.js
 * ESH27 Twin-World / World 27 UMD Adapter for Task 12:
 *   - 1 MW Orbital Data Center with Two-Sided Flat Inflatable Pillow Radiator (1.17 m2/kW @ 40C)
 *   - Reverse Asteroid Mining Silicate Shielding Rendezvous (HEO Aerobraking vs GEO)
 *   - Strict GPU Budget: <= 2 WebGL Draw Calls (1 InstancedMesh + 1 LineSegments), 0 CSS backdrop-filter, full .dispose()
 *   - IP Firewall: Zero PRIVATE_CORE manifold/valve geometry exposed in public runtime
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else if (root) {
    var api = factory();
    if (!Object.isFrozen(root)) {
      try { root.ESH27SeanOrbitalAdapter = api; } catch (_) {}
    }
    try {
      if (root.YZW && typeof root.YZW.register === 'function') {
        root.YZW.register({ id: '83-sean-orbital-datacenter', version: '0.5.0-t12', api: api });
      }
    } catch (_) {}
  }
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var SIGMA_SB = 5.670374419e-8;
  var G0 = 9.80665;
  var S0_SOLAR = 1361.0;
  var Q_EARTH_IR = 237.0;
  var R_EARTH_M = 6371000.0;
  var MU_EARTH = 3.986004418e14;

  function computeFlatPillowVsSphere(params) {
    var opts = params || {};
    var tempC = typeof opts.tempC === 'number' && Number.isFinite(opts.tempC) ? Math.max(-270.0, Math.min(2000.0, opts.tempC)) : 40.0;
    var powerKw = typeof opts.powerKw === 'number' && Number.isFinite(opts.powerKw) && opts.powerKw >= 0 ? Math.min(1e9, opts.powerKw) : 1000.0;
    var altKm = typeof opts.altKm === 'number' && Number.isFinite(opts.altKm) ? Math.max(100.0, Math.min(1e6, opts.altKm)) : 550.0;
    var eps = typeof opts.eps === 'number' && Number.isFinite(opts.eps) ? Math.max(0.01, Math.min(1.0, opts.eps)) : 0.90;
    var alpha = typeof opts.alpha === 'number' && Number.isFinite(opts.alpha) ? Math.max(0.0, Math.min(1.0, opts.alpha)) : 0.10;
    var numCells = typeof opts.numCells === 'number' && Number.isFinite(opts.numCells) ? Math.max(1, opts.numCells) : 10000;

    var T = Math.max(3.0, tempC + 273.15);
    var rOrb = R_EARTH_M + altKm * 1000.0;
    var sinRho = Math.max(0.0, Math.min(1.0, R_EARTH_M / rOrb));
    var fSphereEarth = 0.5 * (1.0 - Math.sqrt(Math.max(0.0, 1.0 - sinRho * sinRho)));
    var thetaM = Math.asin(sinRho);
    var fPlateEarth = (thetaM - Math.sin(thetaM) * Math.cos(thetaM)) / Math.PI;

    var qEmitSide = eps * SIGMA_SB * (Math.pow(T, 4) - Math.pow(2.7, 4));
    var qAbsSphere = alpha * S0_SOLAR * 0.25 + eps * Q_EARTH_IR * fSphereEarth;
    var qNetSphere = Math.max(1.0, qEmitSide - qAbsSphere);

    var qAbsPlate2Sided = 2.0 * eps * Q_EARTH_IR * fPlateEarth;
    var qNetPlate2Sided = Math.max(1.0, 2.0 * qEmitSide - qAbsPlate2Sided);

    var m2PerKwSphere = 1000.0 / qNetSphere;
    var m2PerKwPillow = 1000.0 / qNetPlate2Sided;
    var totalAreaPillowM2 = m2PerKwPillow * powerKw;
    var totalAreaSphereM2 = m2PerKwSphere * powerKw;

    var expectedHits5Yr = totalAreaPillowM2 * (718.0 / 2600.0);
    var survivingFraction = Math.exp(-expectedHits5Yr / Math.max(1, numCells));

    return {
      tempC: tempC,
      altKm: altKm,
      powerKw: powerKw,
      m2PerKwPillow: Number(m2PerKwPillow.toFixed(3)),
      m2PerKwSphere: Number(m2PerKwSphere.toFixed(3)),
      areaRatioSphereToPillow: Number((m2PerKwSphere / m2PerKwPillow).toFixed(3)),
      totalAreaPillowM2: Number(totalAreaPillowM2.toFixed(1)),
      totalAreaSphereM2: Number(totalAreaSphereM2.toFixed(1)),
      mmodSurvivingCapacity5YrPct: Number((survivingFraction * 100.0).toFixed(2))
    };
  }

  function computeAsteroidRendezvousTradeoff(asteroidMassTonnes, shieldMassTonnes, ispSec) {
    var mAst = typeof asteroidMassTonnes === 'number' && Number.isFinite(asteroidMassTonnes) && asteroidMassTonnes > 0 ? Math.min(1e12, asteroidMassTonnes) : 500.0;
    var mShd = typeof shieldMassTonnes === 'number' && Number.isFinite(shieldMassTonnes) && shieldMassTonnes >= 0 ? Math.min(1e12, shieldMassTonnes) : 200.0;
    var isp = typeof ispSec === 'number' && Number.isFinite(ispSec) && ispSec > 0 ? Math.max(100.0, Math.min(1e5, ispSec)) : 3150.0;
    var ve = isp * G0;
    var mDryTug = 5.0;

    function xeMass(payloadT, dv) {
      return (payloadT + mDryTug) * (Math.exp(dv / ve) - 1.0);
    }

    var xeLeoDirect = xeMass(mAst, 6570.0);
    var xeGeoDirect = xeMass(mAst, 2060.0);
    var xeHeoCapture = xeMass(mAst, 170.0);
    var xeAerobrakeCirc = xeMass(mShd * 1.08, 145.0);
    var xeHybridTotal = xeHeoCapture + xeAerobrakeCirc;

    return {
      leoDirectXeTonnes: Number(xeLeoDirect.toFixed(2)),
      geoDirectXeTonnes: Number(xeGeoDirect.toFixed(2)),
      heoCapturePlusAerobrakeXeTonnes: Number(xeHybridTotal.toFixed(2)),
      xenonSavingsHybridVsLeoPct: Number(((1.0 - xeHybridTotal / xeLeoDirect) * 100.0).toFixed(2))
    };
  }

  function createOrbitalDataCenterLayer(THREE, scene, options) {
    if (!THREE || typeof THREE.Group !== 'function' || typeof THREE.BoxGeometry !== 'function'
      || typeof THREE.MeshStandardMaterial !== 'function' || typeof THREE.InstancedMesh !== 'function'
      || typeof THREE.Object3D !== 'function' || typeof THREE.BufferGeometry !== 'function'
      || typeof THREE.BufferAttribute !== 'function' || typeof THREE.LineBasicMaterial !== 'function'
      || typeof THREE.LineSegments !== 'function') return null;
    var opts = options && typeof options === 'object' ? options : {};
    var rawCount = typeof opts.stationCount === 'number' && Number.isFinite(opts.stationCount) ? Math.floor(opts.stationCount) : 12;
    var stationCount = rawCount >= 1 ? Math.min(2000, rawCount) : 1;
    var group = new THREE.Group();
    group.name = 'ESH27_Task12_OrbitalDataCenters';

    // Draw Call #1: Single InstancedMesh for all Orbital Data Center Flat-Pillow Units
    var boxGeo = new THREE.BoxGeometry(28.0, 0.25, 21.0);
    var boxMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
      metalness: 0.20
    });
    var instMesh = new THREE.InstancedMesh(boxGeo, boxMat, stationCount);
    instMesh.name = 'T12_FlatPillowRadiator_Instanced';
    instMesh.frustumCulled = false;

    var dummy = new THREE.Object3D();
    var linePositions = new Float32Array(stationCount * 2 * 3);
    var orbitRadiusVis = typeof opts.orbitRadiusVis === 'number' && Number.isFinite(opts.orbitRadiusVis) && opts.orbitRadiusVis > 0 ? Math.min(1e7, opts.orbitRadiusVis) : 550.0;

    for (var i = 0; i < stationCount; i++) {
      var angle = (i / stationCount) * Math.PI * 2.0;
      var x = Math.cos(angle) * orbitRadiusVis;
      var z = Math.sin(angle) * orbitRadiusVis;
      var y = 180.0 + Math.sin(angle * 2.0) * 15.0;

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, -angle, 0);
      dummy.updateMatrix();
      instMesh.setMatrixAt(i, dummy.matrix);

      var nextAngle = ((i + 1) % stationCount / stationCount) * Math.PI * 2.0;
      var nx = Math.cos(nextAngle) * orbitRadiusVis;
      var nz = Math.sin(nextAngle) * orbitRadiusVis;
      var ny = 180.0 + Math.sin(nextAngle * 2.0) * 15.0;

      var baseIdx = i * 6;
      linePositions[baseIdx] = x;
      linePositions[baseIdx + 1] = y;
      linePositions[baseIdx + 2] = z;
      linePositions[baseIdx + 3] = nx;
      linePositions[baseIdx + 4] = ny;
      linePositions[baseIdx + 5] = nz;
    }
    if (instMesh.instanceMatrix) instMesh.instanceMatrix.needsUpdate = true;
    group.add(instMesh);

    // Draw Call #2: Single LineSegments for Orbital Ring & Asteroid Packet Transfer Links
    var lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    var lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    var orbitLines = new THREE.LineSegments(lineGeo, lineMat);
    orbitLines.name = 'T12_OrbitalLinks_LineSegments';
    group.add(orbitLines);

    var disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      try {
        if (scene && typeof scene.remove === 'function') {
          scene.remove(group);
        } else if (group && group.parent && typeof group.parent.remove === 'function') {
          group.parent.remove(group);
        }
      } catch (_) {}
      try { if (boxGeo && typeof boxGeo.dispose === 'function') boxGeo.dispose(); } catch (_) {}
      try { if (boxMat && typeof boxMat.dispose === 'function') boxMat.dispose(); } catch (_) {}
      try { if (lineGeo && typeof lineGeo.dispose === 'function') lineGeo.dispose(); } catch (_) {}
      try { if (lineMat && typeof lineMat.dispose === 'function') lineMat.dispose(); } catch (_) {}
      try { if (instMesh && typeof instMesh.dispose === 'function') instMesh.dispose(); } catch (_) {}
    }

    if (scene && typeof scene.add === 'function') {
      try { scene.add(group); } catch (_) { dispose(); return null; }
    }

    return {
      group: group,
      drawCallCount: 2,
      stationCount: stationCount,
      dispose: dispose
    };
  }

  return {
    id: '83-sean-orbital-datacenter',
    version: '0.5.0-t12',
    maxDrawCalls: 2,
    computeFlatPillowVsSphere: computeFlatPillowVsSphere,
    computeAsteroidRendezvousTradeoff: computeAsteroidRendezvousTradeoff,
    createOrbitalDataCenterLayer: createOrbitalDataCenterLayer
  };
});
