/**
 * ESH27 Twin World · Adapter 81 & 15 Drift Corrections (Build #31) — Classic Browser <script> + UMD
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.YZW_LidoFix = api;
    if (root.YZW && typeof root.YZW.register === 'function' && !root.YZW.__yzLidoFixRegistered) {
      root.YZW.__yzLidoFixRegistered = true;
      root.YZW.register(api.ADAPTER_SPEC);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var LIDO_RAILING_ANCHOR_ITM = Object.freeze({
    itmE: 165695.0,
    itmN: 635150.0,
    elevationM: 3.1,
    azimuthDeg: 9.2,
    lengthM: 180.0
  });

  var UNIFIED_STUDIO_BUDGETS = Object.freeze({
    SCENE_DRAW_CALL_BUDGET: 98,
    STUDIO_RELEASE_GATE_CAP: 120,
    SCENE_TRIANGLE_BUDGET: 250000,
    MOBILE_VRAM_BUDGET_MB: 40.0,
    CSS_BACKDROP_FILTER_BUDGET: 0
  });

  function patchLidoRailingAndGovernor(registry) {
    registry = (registry && typeof registry === 'object') ? registry : {};
    if (registry.lidoRailing && typeof registry.lidoRailing === 'object' && !Object.isFrozen(registry.lidoRailing)) {
      try {
        registry.lidoRailing.itmE = LIDO_RAILING_ANCHOR_ITM.itmE;
        registry.lidoRailing.itmN = LIDO_RAILING_ANCHOR_ITM.itmN;
        registry.lidoRailing.elevationM = LIDO_RAILING_ANCHOR_ITM.elevationM;
      } catch (_) {}
    }
    if (registry.seaLodGovernor && typeof registry.seaLodGovernor === 'object' && !Object.isFrozen(registry.seaLodGovernor)) {
      try {
        registry.seaLodGovernor.SCENE_DRAW_CALL_BUDGET = UNIFIED_STUDIO_BUDGETS.STUDIO_RELEASE_GATE_CAP;
      } catch (_) {}
    }
    return UNIFIED_STUDIO_BUDGETS;
  }

  var savedMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var savedFallback = null;

  var ADAPTER_SPEC = {
    id: '81-lido-railing-itm-fix',
    order: 82,
    init: function (world) {
      if (!world || typeof world !== 'object') return;
      var hasEntry = savedMap ? savedMap.has(world) : (savedFallback && savedFallback.world === world);
      if (!hasEntry) {
        var entry = {
          world: world,
          lido: (world.lidoRailing && typeof world.lidoRailing === 'object') ? { itmE: world.lidoRailing.itmE, itmN: world.lidoRailing.itmN, elevationM: world.lidoRailing.elevationM } : null,
          govBudget: (world.seaLodGovernor && typeof world.seaLodGovernor === 'object') ? world.seaLodGovernor.SCENE_DRAW_CALL_BUDGET : undefined
        };
        if (savedMap) savedMap.set(world, entry);
        savedFallback = entry;
      }
      patchLidoRailingAndGovernor(world);
      var placeFn = typeof world.placeITM === 'function' ? world.placeITM
        : (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null);
      if (placeFn && world.scene && typeof world.scene.traverse === 'function') {
        world.scene.traverse(function (n) {
          if (n && typeof n.name === 'string' && /lido[-_]?railing/i.test(n.name)) {
            try {
              placeFn(n, LIDO_RAILING_ANCHOR_ITM.itmE, LIDO_RAILING_ANCHOR_ITM.itmN, LIDO_RAILING_ANCHOR_ITM.elevationM);
            } catch (_) {}
          }
        });
      }
    },
    update: function () {},
    dispose: function (world) {
      var w = (world && typeof world === 'object') ? world : (savedFallback && savedFallback.world);
      if (!w || typeof w !== 'object') return;
      var entry = savedMap ? savedMap.get(w) : (savedFallback && savedFallback.world === w ? savedFallback : null);
      if (!entry) return;
      if (entry.lido && w.lidoRailing && typeof w.lidoRailing === 'object' && !Object.isFrozen(w.lidoRailing)) {
        try {
          w.lidoRailing.itmE = entry.lido.itmE;
          w.lidoRailing.itmN = entry.lido.itmN;
          w.lidoRailing.elevationM = entry.lido.elevationM;
        } catch (_) {}
      }
      if (entry.govBudget !== undefined && w.seaLodGovernor && typeof w.seaLodGovernor === 'object' && !Object.isFrozen(w.seaLodGovernor)) {
        try {
          w.seaLodGovernor.SCENE_DRAW_CALL_BUDGET = entry.govBudget;
        } catch (_) {}
      }
      if (savedMap) savedMap.delete(w);
      if (savedFallback && savedFallback.world === w) savedFallback = null;
    }
  };

  return {
    LIDO_RAILING_ANCHOR_ITM: LIDO_RAILING_ANCHOR_ITM,
    UNIFIED_STUDIO_BUDGETS: UNIFIED_STUDIO_BUDGETS,
    ADAPTER_SPEC: ADAPTER_SPEC,
    patchLidoRailingAndGovernor: patchLidoRailingAndGovernor
  };
});
